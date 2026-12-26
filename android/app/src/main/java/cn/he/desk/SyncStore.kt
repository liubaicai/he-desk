package cn.he.desk

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.concurrent.TimeUnit
import java.util.concurrent.locks.ReentrantReadWriteLock
import kotlin.concurrent.read
import kotlin.concurrent.write

class SyncStore(context: Context) {
    private val app = context.applicationContext
    private val db = SyncDatabase.get(app)
    private val network = SyncNetwork(app)
    private val media = SyncMedia(app)
    private val options = app.getSharedPreferences("desk", 0)
    private val privatePrefs = network.auth
    private val locked get() = privatePrefs.contains("binding") &&
        (!privatePrefs.contains("session") || !privatePrefs.getBoolean("verified", false))
    private var retry = false

    companion object {
        val changes = MutableStateFlow(0L)
        private val syncLock = Mutex()
        private val lifetime = ReentrantReadWriteLock()
        private val credentials = ReentrantReadWriteLock()
        private const val NOW = "he-desk-sync"
        private const val PERIODIC = "he-desk-periodic"
    }

    private fun changed(widget: Boolean = true) {
        changes.update { it + 1 }
        if (widget) DeskWidget.refresh(app)
    }

    fun addresses(): List<String> = network.addresses()
    fun session(): JSONObject = network.session()
    fun status(): String = privatePrefs.getString("status", null) ?: "本机保存，尚未同步"
    fun rows(kind: String): List<JSONObject> = lifetime.read {
        if (locked) return@read emptyList()
        val result = db.rows(kind)
        if (kind == "garments") {
            val versions = db.rows(phoneModels).associateBy { it.libId }
            for (row in result) {
                val local = versions[row.libId] ?: continue
                if (row.isNull("modelVersion") || addresses().isEmpty()) row.put("modelVersion", local.getJSONObject("version"))
            }
        }
        result
    }
    fun pending(): Int = db.pending()
    fun pendingCount(kind: String, id: String): Int = db.pendingCount(kind, id)
    fun isPending(kind: String, id: String): Boolean = db.pending(kind, id)
    fun conflicts(): List<JSONObject> = lifetime.read { if (locked) emptyList() else db.conflicts() }

    private fun modify(kind: String, action: () -> Unit) {
        lifetime.read {
            check(!locked) { "请先重新验证原同步身份" }
            action()
        }
        val local = kind.startsWith("local_")
        changed(!local)
        if (!local) schedule()
    }

    fun save(kind: String, row: JSONObject) = modify(kind) { db.edit(kind, row.getString("id"), row) }
    internal fun phoneEdit(kind: String = phoneJobs, block: SyncDatabase.() -> Unit) = modify(kind) {
        check(addresses().isEmpty() && session().optJSONObject("account")?.lib("role") != "viewer") { "请在可编辑的本机模式下操作" }
        val sql = db.writableDatabase
        sql.beginTransaction()
        try {
            db.block()
            sql.setTransactionSuccessful()
        } finally { sql.endTransaction() }
    }
    internal fun seedStarter(context: Context) {
        if (options.getBoolean("starterSeeded", false)) return
        if (session().optJSONObject("account")?.optString("role") == "viewer") return
        val catalog = runCatching {
            JSONObject(resourceBytes(context, STAGE_DIR + "manifest.json").decodeToString()).getJSONObject("templates")
        }.getOrNull() ?: return
        val garments = starterGarments(catalog)
        val books = starterBooks()
        var inserted = false
        lifetime.read {
            if (locked) return
            val existingGarments = db.rows("garments").map { it.libId }.toSet()
            val existingBooks = db.rows("books")
            val existingBookIds = existingBooks.map { it.libId }.toSet()
            val existingBookNames = existingBooks.map { it.libName }.toSet()
            val sql = db.writableDatabase
            sql.beginTransaction()
            try {
                // Insert in reverse order so ORDER BY rowid DESC surfaces lead items first.
                for (g in garments.asReversed()) {
                    if (g.libId !in existingGarments) {
                        db.edit("garments", g.libId, g)
                        inserted = true
                    }
                }
                for (b in books.asReversed()) {
                    if (b.libId !in existingBookIds && b.libName !in existingBookNames) {
                        db.edit("books", b.libId, b)
                        inserted = true
                    }
                }
                for (preview in db.rows("local_tryon")) {
                    val items = preview.optJSONArray("items")?.strings().orEmpty()
                    if (items.any { it.startsWith("sample-") }) {
                        val migrated = items.map { if (it.startsWith("sample-")) "starter-" + it.removePrefix("sample-") else it }
                        db.edit("local_tryon", preview.libId, JSONObject(preview.toString()).put("items", org.json.JSONArray(migrated)))
                    }
                }
                sql.setTransactionSuccessful()
            } finally {
                sql.endTransaction()
            }
        }
        options.edit().putBoolean("starterSeeded", true).apply()
        if (inserted) {
            changed()
            schedule()
        }
    }
    internal fun saveCostBatch(rows: List<JSONObject>) = modify("purchases") {
        check(session().optJSONObject("account")?.optString("role") != "viewer") { "当前仅可查看" }
        val sql = db.writableDatabase
        sql.beginTransaction()
        try {
            rows.forEach { db.edit("purchases", it.getString("id"), it) }
            sql.setTransactionSuccessful()
        } finally {
            sql.endTransaction()
        }
    }
    fun remove(kind: String, id: String) = modify(kind) { db.edit(kind, id, null) }
    fun saveProfile(row: JSONObject, patch: JSONObject) = modify("settings") {
        db.edit("settings", "home", row, profile = patch)
    }
    fun refund(order: JSONObject, key: String, body: JSONObject?) = modify("purchases") {
        db.edit("purchases", order.getString("id"), body, key, order)
    }
    fun resolve(kind: String, id: String, keepLocal: Boolean, expected: JSONObject) = modify(kind) {
        check(syncLock.tryLock()) { "同步中，请完成后重新核对" }
        try { db.resolve(kind, id, keepLocal, expected) } finally { syncLock.unlock() }
    }

    fun resetLocal() {
        check(syncLock.tryLock()) { "同步中，稍后再清除本机资料" }
        try {
            credentials.write {
                lifetime.write {
                    PhoneAiSettings(app).clear()
                    media.reset()
                    db.reset()
                    check(privatePrefs.edit().clear().commit())
                }
            }
            changed()
        } finally { syncLock.unlock() }
    }

    fun cacheFile(path: String): File = if (locked) File(app.cacheDir, "locked-media") else media.file(path)

    fun download(path: String): File = credentials.read {
        check(!locked) { "请先重新验证原同步身份" }
        val target = media.file(path)
        if (target.isFile) target else media.download(network.connect(), path).also { changed(false) }
    }

    fun request(path: String, method: String = "GET", body: JSONObject? = null,
                headers: Map<String, String> = emptyMap()): String {
        val family = path.startsWith("/api/family/")
        if (family && method != "GET") {
            check(syncLock.tryLock()) { "同步中，请稍后重试" }
            // Keep the local database readable during slow login requests.
            return try { credentials.write { network.request(path, method, body, headers) } }
            finally { syncLock.unlock(); changed() }
        }
        return credentials.read { network.request(path, method, body, headers) }
    }

    internal fun backgroundEnabled() = options.getBoolean("background", true) &&
        (addresses().isNotEmpty() || rows(phoneJobs).any { it.lib("status") in setOf("queued", "running") })

    fun schedule() {
        val work = WorkManager.getInstance(app)
        if (!backgroundEnabled()) {
            work.cancelUniqueWork(NOW)
            work.cancelUniqueWork(PERIODIC)
            return
        }
        if (addresses().isEmpty()) work.cancelUniqueWork(PERIODIC)
        else work.enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.UPDATE,
            PeriodicWorkRequestBuilder<SyncWorker>(30, TimeUnit.MINUTES).setInitialDelay(30, TimeUnit.MINUTES).build())
        // A local server can be reachable via a VPN even without validated Internet.
        work.enqueueUniqueWork(NOW, ExistingWorkPolicy.KEEP,
            OneTimeWorkRequestBuilder<SyncWorker>().setInitialDelay(2, TimeUnit.SECONDS).build())
    }

    private fun snapshot(connection: SyncNetwork.Connection): Map<Pair<String, String>, JSONObject> {
        val root = JSONObject(connection.text("/api/records"))
        require(root.keys().asSequence().all { it in SyncProtocol.kinds || it == "draftLastSaved" }) { "服务返回了未知记录类型" }
        return buildMap {
            for (kind in SyncProtocol.kinds) {
                if (!root.has(kind)) continue
                val list = root.getJSONArray(kind)
                for (i in 0 until list.length()) {
                    val row = list.getJSONObject(i)
                    val id = row.getString("id")
                    require(id.matches(SyncProtocol.id) && !containsKey(kind to id)) { "服务返回了无效或重复的记录编号" }
                    SyncProtocol.photos(row) { path ->
                        if (path.startsWith("/data/") || path.startsWith("file:")) "" else path
                    }
                    put(kind to id, row)
                }
            }
            if (session().optJSONObject("account")?.optString("role") == "editor") {
                val home = "settings" to "home"
                put(home, pullProfile(connection, getValue(home)))
            }
        }
    }

    private suspend fun push(connection: SyncNetwork.Connection) {
        val cutoff = db.cutoff()
        val uploaded = mutableMapOf<String, String>()
        var cursor = 0L
        var retried = -1L
        while (cursor < cutoff) {
            currentCoroutineContext().ensureActive()
            val op = db.next(cursor, cutoff) ?: break
            cursor = op.seq
            try {
                val body = op.payload?.let { JSONObject(it.toString()) }
                if (op.kind == "settings" && body != null && !body.has("_childPatch") &&
                    session().optJSONObject("account")?.optString("role") == "editor") {
                    val form = body.captureSubset(listOf("city", "activity", "layerFeeling", "readingLanguage", "readingTheme", "fitReviewDays", "readingBudget"))
                        .put("childId", profileChild(body)).put("revision", op.rev)
                    listOf("上装","下装","连体衣","外套","鞋袜","帽子","其他","袜子").forEachIndexed { i, category ->
                        form.put("threshold_$i",body.optJSONObject("thresholds")?.opt(category))
                    }
                    val updated = JSONObject(connection.text("/api/records/child/preferences", "POST", form))
                    require(updated.getLong("_rev") == op.rev + 1)
                    db.accepted(op, body.put("_rev", op.rev + 1))
                    continue
                }
                if (op.kind == "settings" && body?.has("_childPatch") == true) {
                    val home = pushProfile(connection, op)
                    require(home.getString("id") == "home" && home.getLong("_rev") > 0)
                    db.accepted(op, home)
                    continue
                }
                if (body != null && op.refund == null) {
                    body.put("_rev", op.rev)
                    if (op.kind == "purchases") body.remove("refunds") // server keeps refund history via its own route
                    media.prepare(connection, body, uploaded)
                }
                val response = JSONObject(connection.text(op.path, if (body == null) "DELETE" else "PUT", body,
                    mapOf("If-Match" to "\"${op.rev}\"")))
                if (op.deleteRecord) require(response.getBoolean("ok"))
                else require(response.getString("id") == op.id && response.getLong("_rev") > 0)
                db.accepted(op, response.takeUnless { op.deleteRecord })
            } catch (e: IllegalArgumentException) {
                // A missing local photo or malformed row must not starve other records.
                db.reject(op, snapshot(connection)[op.kind to op.id], e.message ?: "请核对本机资料")
            } catch (e: SyncHttpException) {
                if (e.code !in setOf(400, 404, 409, 412, 413, 415, 422)) throw e
                val remote = snapshot(connection)[op.kind to op.id]
                if (op.deleteRecord && remote == null) db.accepted(op, null)
                else if ((e.code == 409 || e.code == 412) && remote != null &&
                    (session().optString("mode") == "local" || session().optJSONObject("account")?.optString("role") == "admin") &&
                    db.reconcile(op, remote, retried != op.seq)) {
                    // Re-read the rebased queue entry. If it was already identical it is gone.
                    retried = op.seq
                    cursor = op.seq - 1
                }
                else db.reject(op, remote, e.message ?: "请核对记录")
            }
        }
    }

    private suspend fun cache(connection: SyncNetwork.Connection, rows: Collection<JSONObject>): Int {
        val paths = linkedSetOf<String>()
        for (row in rows) {
            SyncProtocol.photos(row) { path ->
                if (SyncProtocol.asset.matches(path)) paths.add(path)
                path
            }
            val model = row.optJSONObject("modelVersion") ?: continue
            if (model.optBoolean("texture") && model.optBoolean("available")) {
                for (side in listOf("front", "back")) {
                    val path = "/api/models/${row.getString("id")}/texture/${model.optString("id")}/$side"
                    if (SyncProtocol.asset.matches(path)) paths.add(path)
                }
            }
        }
        var missing = 0
        for (path in paths) {
            currentCoroutineContext().ensureActive()
            try { media.download(connection, path) }
            catch (e: SyncHttpException) {
                if (e.code != 404 && e.code != 403) throw e
                missing++
            }
        }
        return missing
    }

    suspend fun sync(): String = withContext(Dispatchers.IO) {
        syncLock.withLock {
            retry = false
            val summary = try {
                if (addresses().isEmpty()) submitPhoneCaptures(app, this@SyncStore) else syncFamily()
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) {
                retry = e is IOException && (e !is SyncHttpException || e.code == 429 || e.code >= 500)
                "同步未完成，资料保留在本机 · ${e.message ?: "服务不可用"}"
            }
            privatePrefs.edit().putString("status", summary).apply()
            changed()
            summary
        }
    }

    private suspend fun syncFamily(): String {
        val connection = network.connect()
        push(connection)
        var captureError: IOException? = null
        try { submitCaptures(this) } catch (e: IOException) { captureError = e }
        val snapshot = snapshot(connection)
        db.replaceClean(snapshot)
        changed()
        val missing = cache(connection, snapshot.values)
        captureError?.let { throw it }
        val conflicts = db.conflicts().size
        retry = pending() > 0 && conflicts == 0
        return buildString {
            append("已同步 ${snapshot.size} 条 · ${connection.base}")
            if (conflicts > 0) append(" · $conflicts 条需核对")
            if (missing > 0) append(" · $missing 份素材不可用")
        }
    }

    internal fun needsRetry() = retry
}

class SyncWorker(context: Context, parameters: WorkerParameters) : CoroutineWorker(context, parameters) {
    override suspend fun doWork(): Result {
        val store = SyncStore(applicationContext)
        if (!store.backgroundEnabled()) return Result.success()
        store.sync()
        return if (store.needsRetry() && runAttemptCount < 5) Result.retry() else Result.success()
    }
}
