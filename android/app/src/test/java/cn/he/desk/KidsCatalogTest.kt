package cn.he.desk

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.zip.GZIPOutputStream

class KidsCatalogTest {
    @get:Rule val dir = TemporaryFolder()

    private fun book() = JSONObject().put("id", "moe_123").put("source", "moe").put("name", "好高，好高！")
        .put("author", "").put("language", "中文").put("tag", "综合").put("ageLabel", "")

    private fun data(version: Int, vararg books: JSONObject) = JSONObject().put("schema", 1)
        .put("version", version).put("books", JSONArray(books.toList())).toString().toByteArray()

    private class Release(version: Int, bytes: ByteArray, count: Int = 1) {
        var gzip = ByteArrayOutputStream().apply { GZIPOutputStream(this).use { it.write(bytes) } }.toByteArray()
        val manifest = JSONObject().put("schema", 1).put("version", version).put("count", count)
            .put("size", gzip.size).put("sha256", MessageDigest.getInstance("SHA-256").digest(gzip)
                .joinToString("") { "%02x".format(it) })
        fun read(name: String, max: Int): ByteArray = when (name) {
            "manifest.json" -> manifest.toString().toByteArray()
            "books.json.gz" -> gzip
            else -> error("Unexpected filename")
        }.also { require(it.size <= max) }
    }

    private val bundled = Release(1, data(1, book()))
    private fun published(version: Int) = Release(version, data(version, book().put("name", "新版$version")))

    @Test fun offlineFirstUpdateThenRestartAndBundledUpgrade() = runBlocking {
        val remote = published(2)
        val calls = mutableListOf<String>()
        val store = KidsStore(dir.root, bundled::read, { file, limit ->
            calls.add(file)
            remote.read(file, limit)
        })
        val local = store.load()
        assertEquals(1, local.version)
        assertFalse(local.books.single().has("minMonths"))
        assertSame(local, store.load())
        assertTrue(calls.isEmpty())
        val downloaded = store.load(check = true)
        assertEquals("新版2", downloaded.books.single().getString("name"))
        assertEquals(listOf("manifest.json", "books.json.gz"), calls)
        val restart = KidsStore(dir.root, bundled::read, bundled::read)
        assertEquals(2, restart.load().version)
        assertEquals(2, restart.load(force = true).version)
        assertEquals(3, KidsStore(dir.root, published(3)::read, remote::read).load().version)
        File(dir.root, "kids-catalog.bin").writeBytes(byteArrayOf(0, 1))
        assertEquals(1, KidsStore(dir.root, bundled::read, remote::read).load().version)
    }

    @Test fun attemptsPersistAcrossRestartsAndOnlyNewerVersionsFetchBooks() = runBlocking {
        var now = 123456789L
        val calls = mutableListOf<String>()
        var failure = true
        fun fresh() = KidsStore(dir.root, bundled::read, { name, limit ->
            calls.add(name)
            if (failure) throw IOException("untrusted message")
            bundled.read(name, limit)
        }, { now })
        val failed = fresh().load(check = true)
        assertTrue(failed.status.contains("本机"))
        assertFalse(failed.status.contains("untrusted"))
        failure = false
        now += 86_399_999L
        fresh().load(check = true)
        assertEquals(1, calls.size)
        now++
        val store = fresh()
        store.load(check = true)
        store.load(check = true)
        store.load(force = true)
        assertEquals(List(3) { "manifest.json" }, calls)
    }

    @Test fun readsDoNotWaitForAnInFlightDownload() = runBlocking {
        val started = CountDownLatch(1)
        val done = CountDownLatch(1)
        val remote = published(2)
        val store = KidsStore(dir.root, bundled::read, { name, limit ->
            if (name == "books.json.gz") {
                started.countDown()
                check(done.await(5, TimeUnit.SECONDS))
            }
            remote.read(name, limit)
        })
        val update = async(Dispatchers.IO) { store.load(check = true) }
        try {
            assertTrue(started.await(5, TimeUnit.SECONDS))
            assertEquals(1, store.load().version)
        } finally {
            done.countDown()
        }
        assertEquals(2, update.await().version)
        assertEquals(2, store.load().version)
    }

    @Test fun malformedReleasesNeverReplaceAValidatedCache() = runBlocking {
        var remote = published(2)
        val store = KidsStore(dir.root, bundled::read, { name, limit -> remote.read(name, limit) })
        val good = store.load(force = true)
        assertEquals(2, good.version)
        val bad = listOf(
            published(3).apply { gzip[gzip.lastIndex] = 1 },
            published(3).apply { manifest.put("size", gzip.size + 1) },
            published(3).apply { manifest.put("version", "3") },
            published(3).apply { manifest.put("schema", 2) },
            published(3).apply { manifest.put("count", 20_001) },
            published(3).apply { manifest.put("sha256", "F".repeat(64)) },
            published(3).apply { manifest.put("size", 4 * 1024 * 1024 + 1) },
            published(3).apply { manifest.put("url", "https://example.org/") },
            Release(3, data(4, book())), Release(3, data(3, book()), 2),
            Release(3, data(3, book(), book()), 2),
            Release(3, data(3, book()) + byteArrayOf(0x20, 0x7b)),
            Release(3, data(3, book()).decodeToString().replaceFirst("{", "{\"schema\":1,").toByteArray()),
            Release(3, data(3, book()).decodeToString().replace("好", "\u0000").toByteArray()),
            Release(3, data(3, book()).also { it[3] = -1 }),
            Release(3, data(3, book()) + ByteArray(12 * 1024 * 1024) { 32 })
        )
        bad.forEachIndexed { i, candidate ->
            remote = candidate
            val rejected = store.load(force = true)
            assertSame("candidate $i", good.books, rejected.books)
            assertTrue(rejected.status.contains("失败"))
        }
        assertEquals(2, KidsStore(dir.root, bundled::read, bundled::read).load().version)
    }

    @Test fun strictBookFieldsAndNonContiguousMonthRanges() = runBlocking {
        val valid = book().put("ranges", "0-35,72-107").put("minMonths", 0).put("maxMonths", 35)
            .put("tip", "《书》\"引号\"与鲸鱼🐋").put("isbn", "9787533274269")
        val first = Release(1, data(1, valid))
        var candidate = published(2)
        val store = KidsStore(dir.root, first::read, { name, limit -> candidate.read(name, limit) })
        val base = store.load().books.single()
        assertEquals(valid.getString("tip"), base.getString("tip"))
        assertEquals("0-35,72-107", base.getString("ranges"))
        val invalid = listOf("photo" to "https://example.org/a", "id" to "cn_1", "source" to "unknown",
            "id" to "moe_../", "id" to "moe_" + "a".repeat(45), "author" to JSONObject.NULL,
            "name" to " ", "name" to "书".repeat(321), "name" to "书\n书", "topic" to JSONArray(),
            "year" to 2024, "language" to "english", "tag" to "其他", "isbn" to "9787533274260",
            "minMonths" to -1, "maxMonths" to 217, "minMonths" to "0", "maxMonths" to 2.5,
            "ranges" to "0-35,70-217", "ranges" to "0-35,35-36", "ranges" to "0-35,72-36",
            "ranges" to "0-36,72-107", "ranges" to "0-35,", "ranges" to "0-35, 72-107")
        invalid.forEach { (key, value) ->
            candidate = Release(2, data(2, JSONObject(valid.toString()).put(key, value)))
            assertEquals("$key=$value", 1, store.load(force = true).version)
        }
        for (key in listOf("source", "id", "author", "language", "ageLabel", "name", "tag")) {
            candidate = Release(2, data(2, book().apply { remove(key) }))
            assertEquals(key, 1, store.load(force = true).version)
        }
    }
}
