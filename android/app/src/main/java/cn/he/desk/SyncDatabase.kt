package cn.he.desk

import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONObject

internal data class SyncMutation(val seq: Long, val kind: String, val id: String, val rev: Long,
                                 val refund: String?, val payload: JSONObject?, val base: JSONObject? = null) {
    val path get() = "/api/records/$kind/$id" + (refund?.let { "/refunds/$it" } ?: "")
    val deleteRecord get() = payload == null && refund == null
}

internal class SyncDatabase private constructor(context: Context) : SQLiteOpenHelper(context, "sync.db", null, 2) {
    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE records(kind TEXT,id TEXT,data TEXT NOT NULL,removed INTEGER NOT NULL,PRIMARY KEY(kind,id))")
        db.execSQL("""CREATE TABLE queue(seq INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT,id TEXT,
            rev INTEGER NOT NULL,refund TEXT,payload TEXT,error TEXT,remote TEXT,sent INTEGER NOT NULL DEFAULT 0,base TEXT)""")
        db.execSQL("CREATE INDEX by_record ON queue(kind,id,seq)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        // Existing pending edits have no provable baseline. Keep them for review.
        if (oldVersion < 2) db.execSQL("ALTER TABLE queue ADD COLUMN base TEXT")
    }

    private inline fun <T> transaction(action: SQLiteDatabase.() -> T): T = writableDatabase.run {
        beginTransaction()
        try { action().also { setTransactionSuccessful() } } finally { endTransaction() }
    }

    private fun SQLiteDatabase.record(kind: String, id: String): JSONObject? =
        rawQuery("SELECT data FROM records WHERE kind=? AND id=?", arrayOf(kind, id)).use {
            if (it.moveToFirst()) JSONObject(it.getString(0)) else null
        }

    private fun SQLiteDatabase.putRow(kind: String, id: String, row: JSONObject?, removed: Boolean = false) {
        if (row == null) delete("records", "kind=? AND id=?", arrayOf(kind, id))
        else execSQL("INSERT OR REPLACE INTO records VALUES(?,?,?,?)", arrayOf(kind, id, row.toString(), if (removed) 1 else 0))
    }

    fun rows(kind: String): List<JSONObject> = readableDatabase.rawQuery(
        "SELECT data FROM records WHERE kind=? AND removed=0 ORDER BY rowid DESC", arrayOf(kind)
    ).use { buildList { while (it.moveToNext()) add(JSONObject(it.getString(0))) } }

    fun pending() = readableDatabase.rawQuery("SELECT COUNT(*) FROM queue", null).use { it.moveToFirst(); it.getInt(0) }
    fun pendingCount(kind: String, id: String) = readableDatabase.rawQuery(
        "SELECT COUNT(*) FROM queue WHERE kind=? AND id=?", arrayOf(kind, id)).use { it.moveToFirst(); it.getInt(0) }
    fun pending(kind: String, id: String) = readableDatabase.rawQuery(
        "SELECT 1 FROM queue WHERE kind=? AND id=? LIMIT 1", arrayOf(kind, id)).use { it.moveToFirst() }

    fun edit(kind: String, id: String, value: JSONObject?, refund: String? = null, order: JSONObject? = null,
             profile: JSONObject? = null) = transaction {
        val local = kind.startsWith("local_")
        require(id.isNotBlank() && (local || kind in SyncProtocol.kinds && id.matches(SyncProtocol.id))) { "记录类型或编号无效" }
        if (local) {
            putRow(kind, id, value)
            return@transaction
        }
        val old = record(kind, id)
        if (value == null && refund == null && old == null) return@transaction
        val payload = value?.let { JSONObject(it.toString()) }
        // Device textures are a display overlay. Never queue their private filesystem paths.
        if (kind == "garments" && payload?.optJSONObject("modelVersion")?.optBoolean("phone") == true) {
            payload.put("modelVersion", old?.optJSONObject("modelVersion"))
        }
        if (kind == "garments" && value == null) putRow(phoneModels, id, null)
        val base = order ?: value
        val rev = if (base?.has("_rev") == true) base.getLong("_rev") else SyncProtocol.revision(old)
        val row = if (refund != null) SyncProtocol.refund(requireNotNull(old) { "未找到购买记录" }, refund, payload)
            else payload?.put("_rev", rev)
        // Only compact consecutive unsent full edits. Never use the previous
        // unsynced payload as a server baseline, even after process restart.
        val previous = rawQuery("SELECT seq,kind,id,rev,refund,payload,base,sent,error FROM queue WHERE kind=? AND id=? ORDER BY seq DESC LIMIT 1",
            arrayOf(kind, id)).use { c ->
            if (!c.moveToFirst()) null else c.mutation() to (c.getInt(7) == 0 && c.isNull(8))
        }
        var original = if (previous == null && SyncProtocol.revision(old) == rev) old else null
        if (kind != "purchases" && profile == null && previous != null && previous.second &&
            previous.first.rev == rev && previous.first.payload?.has("_childPatch") != true) {
            original = previous.first.base
            delete("queue", "seq=?", arrayOf(previous.first.seq.toString()))
            if (row == null && rev == 0L && !pending(kind, id)) {
                putRow(kind, id, null)
                return@transaction
            }
        }
        putRow(kind, id, row ?: old, row == null)
        val operation = if (profile == null) payload else JSONObject().put("_childPatch", profile).put("home", row)
        execSQL("INSERT INTO queue(kind,id,rev,refund,payload,base) VALUES(?,?,?,?,?,?)",
            arrayOf(kind, id, rev, refund, operation?.toString(), original?.toString()))
    }

    private fun Cursor.mutation() = SyncMutation(getLong(0), getString(1), getString(2), getLong(3),
        getString(4), getString(5)?.let { JSONObject(it) }, getString(6)?.let { JSONObject(it) })

    fun cutoff() = readableDatabase.rawQuery("SELECT MAX(seq) FROM queue", null).use { it.moveToFirst(); it.getLong(0) }

    // Only the oldest mutation of each row may be sent. A deferred photo or a
    // conflict must not block unrelated records, or let later edits jump ahead.
    fun next(after: Long, through: Long): SyncMutation? = transaction {
        val next = rawQuery("""
        SELECT seq,kind,id,rev,refund,payload,base FROM queue q WHERE seq>? AND seq<=? AND error IS NULL
        AND NOT EXISTS(SELECT 1 FROM queue prev WHERE prev.kind=q.kind AND prev.id=q.id AND prev.seq<q.seq)
        ORDER BY seq LIMIT 1""", arrayOf(after.toString(), through.toString())
        ).use { if (it.moveToFirst()) it.mutation() else null }
        if (next != null) execSQL("UPDATE queue SET sent=1 WHERE seq=?", arrayOf(next.seq))
        next
    }

    fun accepted(op: SyncMutation, remote: JSONObject?) = transaction {
        if (delete("queue", "seq=?", arrayOf(op.seq.toString())) == 0) return@transaction
        if (!pending(op.kind, op.id)) putRow(op.kind, op.id, remote)
        else {
            val rev = SyncProtocol.revision(remote)
            // A stale form saved while a rebased PUT was in flight still carries
            // its old revision. Advancing it would overwrite the other device's edit.
            val stale = rawQuery("SELECT seq FROM queue WHERE kind=? AND id=? AND rev<>? ORDER BY seq LIMIT 1",
                arrayOf(op.kind, op.id, op.rev.toString())).use { it.moveToFirst() }
            if (stale) {
                execSQL("UPDATE queue SET error=?,remote=? WHERE seq=(SELECT MIN(seq) FROM queue WHERE kind=? AND id=?)",
                    arrayOf("同步期间又保存了旧版本，请核对修改", remote?.toString(), op.kind, op.id))
                return@transaction
            }
            execSQL("UPDATE queue SET rev=?,base=NULL WHERE kind=? AND id=?", arrayOf(rev, op.kind, op.id))
            record(op.kind, op.id)?.let {
                execSQL("UPDATE records SET data=? WHERE kind=? AND id=?",
                    arrayOf(it.put("_rev", rev).toString(), op.kind, op.id))
            }
        }
    }

    // An edit may have arrived during the network request. Never advance a
    // following operation to the merged revision behind the user's back.
    fun reconcile(op: SyncMutation, remote: JSONObject, retryAllowed: Boolean): Boolean = transaction {
        val merged = SyncProtocol.merge(op, remote) ?: return@transaction false
        if (pendingCount(op.kind, op.id) != 1) return@transaction false
        if (SyncProtocol.same(merged, remote)) {
            accepted(op, remote)
        } else {
            if (!retryAllowed) return@transaction false
            execSQL("UPDATE queue SET rev=?,payload=?,base=? WHERE seq=?",
                arrayOf(SyncProtocol.revision(remote), merged.toString(), remote.toString(), op.seq))
            putRow(op.kind, op.id, merged)
        }
        true
    }

    fun reject(op: SyncMutation, remote: JSONObject?, reason: String) {
        writableDatabase.execSQL("UPDATE queue SET remote=?,error=? WHERE seq=?", arrayOf(remote?.toString(), reason, op.seq))
    }

    fun conflicts(): List<JSONObject> = readableDatabase.rawQuery("""
        SELECT q.kind,q.id,r.data,r.removed,q.remote,q.error,q.seq,
        (SELECT MAX(seq) FROM queue WHERE kind=q.kind AND id=q.id) FROM queue q JOIN records r USING(kind,id)
        WHERE q.error IS NOT NULL ORDER BY q.seq""", null).use { c ->
        buildList {
            while (c.moveToNext()) add(JSONObject().put("kind", c.getString(0)).put("id", c.getString(1))
                .put("local", JSONObject(c.getString(2))).put("deleted", c.getInt(3) != 0)
                .put("firstSeq", c.getLong(6)).put("lastSeq", c.getLong(7))
                .put("remote", c.getString(4)?.let { JSONObject(it) } ?: JSONObject.NULL).put("error", c.getString(5)))
        }
    }

    fun resolve(kind: String, id: String, keepLocal: Boolean, expected: JSONObject) = transaction {
        val selection = arrayOf(kind, id)
        val current = conflicts().firstOrNull { it.getString("kind") == kind && it.getString("id") == id }
        check(current != null && SyncProtocol.same(expected, current)) { "记录已变化，请重新核对后再选择" }
        val remote = current.optJSONObject("remote")
        if (keepLocal) {
            if (kind !in setOf("settings", "purchases")) {
                execSQL("DELETE FROM queue WHERE kind=? AND id=? AND seq < (SELECT MAX(seq) FROM queue WHERE kind=? AND id=?)",
                    arrayOf(kind, id, kind, id))
            }
            execSQL("UPDATE queue SET error=NULL,remote=NULL,base=NULL,rev=? WHERE kind=? AND id=?",
                arrayOf(SyncProtocol.revision(remote), kind, id))
        } else {
            delete("queue", "kind=? AND id=?", selection)
            putRow(kind, id, remote)
        }
    }

    fun replaceClean(snapshot: Map<Pair<String, String>, JSONObject>) = transaction {
        for (conflict in conflicts()) {
            val key = conflict.getString("kind") to conflict.getString("id")
            execSQL("UPDATE queue SET remote=? WHERE seq=?", arrayOf(snapshot[key]?.toString(), conflict.getLong("firstSeq")))
        }
        execSQL("""DELETE FROM records WHERE kind NOT GLOB 'local_*' AND NOT EXISTS
            (SELECT 1 FROM queue q WHERE q.kind=records.kind AND q.id=records.id)""")
        for ((key, row) in snapshot.entries.reversed()) {
            val (kind, id) = key
            if (!pending(kind, id)) putRow(kind, id, row)
        }
    }

    fun reset() = transaction {
        delete("queue", null, null)
        delete("records", null, null)
        Unit
    }

    companion object {
        private var instance: SyncDatabase? = null
        @Synchronized fun get(context: Context) = instance ?: SyncDatabase(context.applicationContext).also { instance = it }
    }
}
