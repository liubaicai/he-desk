package cn.he.desk

import android.content.Context
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import okio.Buffer
import okio.BufferedSource
import okio.GzipSource
import okio.buffer
import okio.source
import org.json.JSONObject
import java.io.DataOutputStream
import java.io.File
import java.io.IOException
import java.nio.file.Files
import java.nio.file.StandardCopyOption.ATOMIC_MOVE
import java.nio.file.StandardCopyOption.REPLACE_EXISTING
import java.util.concurrent.TimeUnit

// Shared snapshots are read-only. Copy the selected fields when adding a book to family data.
internal data class KidsSnapshot(val books: List<JSONObject>, val version: Int, val status: String)

private const val MANIFEST = "manifest.json"
private const val BOOKS = "books.json.gz"
private const val MAX_MANIFEST = 4096
private const val MAX_DOWNLOAD = 4 * 1024 * 1024
private const val MAX_JSON = 12 * 1024 * 1024
private const val MAX_BOOKS = 20_000
private const val CHECK_INTERVAL = 86_400_000L

private fun BufferedSource.limited(max: Int): ByteArray {
    require(!request(max + 1L))
    return readByteArray()
}

internal object KidsCatalog {
    private val client by lazy {
        OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
            .connectTimeout(6, TimeUnit.SECONDS).readTimeout(12, TimeUnit.SECONDS)
            .callTimeout(25, TimeUnit.SECONDS).build()
    }

    // BuildConfig.UPDATE_REPOSITORY is validated when building the app. Neither URL comes from metadata.
    private fun download(file: String, limit: Int): ByteArray {
        require(file == MANIFEST || file == BOOKS)
        val request = Request.Builder()
            .url("https://raw.githubusercontent.com/${BuildConfig.UPDATE_REPOSITORY}/main/catalog/$file")
            .header("Accept-Encoding", "identity").build()
        client.newCall(request).execute().use { response ->
            if (response.code != 200) throw IOException()
            val body = response.body ?: throw IOException()
            require(body.contentLength() <= limit)
            return body.source().limited(limit)
        }
    }

    private var instance: KidsStore? = null
    suspend fun load(context: Context, check: Boolean = false, force: Boolean = false): KidsSnapshot =
        withContext(Dispatchers.IO) {
            val store = synchronized(this@KidsCatalog) {
                instance ?: run {
                    val app = context.applicationContext
                    KidsStore(app.noBackupFilesDir, { file, limit ->
                        val asset = if (file == BOOKS) "books.bin" else MANIFEST
                        app.assets.open("catalog/$asset").source().buffer().use { it.limited(limit) }
                    }, ::download).also { instance = it }
                }
            }
            store.load(check, force)
        }
}

// The update lock never guards ordinary reads. Only initial local decoding and writers serialize.
internal class KidsStore(
    private val directory: File,
    private val asset: (String, Int) -> ByteArray,
    private val fetch: (String, Int) -> ByteArray,
    private val clock: () -> Long = System::currentTimeMillis
) {
    private val cache = File(directory, "kids-catalog.bin")
    private val checked = File(directory, "kids-last-check")
    private val updates = Mutex()
    @Volatile private var active: KidsSnapshot? = null

    private fun offline(): KidsSnapshot {
        val bundled = try { KidsManifest.parse(asset(MANIFEST, MAX_MANIFEST)) } catch (_: Exception) { null }
        if (cache.isFile) try {
            cache.source().buffer().use { source ->
                val length = source.readInt()
                require(length in 1..MAX_MANIFEST)
                val saved = KidsManifest.parse(source.readByteArray(length.toLong()))
                if (saved.version > (bundled?.version ?: 0)) {
                    return saved.decode(source.limited(saved.size), "使用已下载的书库")
                }
            }
        } catch (_: Exception) {
            // A corrupt or truncated cache must not prevent using the shipped catalog.
        }
        return try {
            requireNotNull(bundled).decode(asset(BOOKS, bundled.size), "使用内置书库")
        } catch (_: Exception) {
            KidsSnapshot(emptyList(), 0, "本机书库暂不可用，请检查书库更新。")
        }
    }

    // The manifest and gzip stream share one atomically replaced file, so no generation can be mixed.
    private fun replace(target: File, write: (DataOutputStream) -> Unit) {
        val temp = File.createTempFile(target.name, ".tmp", directory)
        try {
            temp.outputStream().use { out ->
                write(DataOutputStream(out))
                out.fd.sync()
            }
            Files.move(temp.toPath(), target.toPath(), ATOMIC_MOVE, REPLACE_EXISTING)
        } finally {
            temp.delete()
        }
    }

    suspend fun load(check: Boolean = false, force: Boolean = false): KidsSnapshot {
        val local = active ?: synchronized(this) { active ?: offline().also { active = it } }
        if (!check && !force) return local
        return updates.withLock {
            val current = active ?: local
            val next = try {
                val now = clock()
                val last = if (checked.length() == 8L) checked.source().buffer().use { it.readLong() } else 0L
                if (!force && last in 1..now && now - last < CHECK_INTERVAL) return@withLock current
                // Persist the attempt before fetching, including attempts made while offline.
                replace(checked) { it.writeLong(now) }
                val bytes = fetch(MANIFEST, MAX_MANIFEST)
                val offered = KidsManifest.parse(bytes)
                when {
                    offered.version < current.version -> current.copy(status = "远端书库版本较旧，已保留本机书库。")
                    offered.version == current.version -> current.copy(status = "书库已是最新版本。")
                    else -> {
                        val gzip = fetch(BOOKS, offered.size)
                        val verified = offered.decode(gzip, "书库更新成功")
                        replace(cache) { it.writeInt(bytes.size); it.write(bytes); it.write(gzip) }
                        verified
                    }
                }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val reason = if (e is IOException) "书库下载或存储失败" else "书库校验失败"
                current.copy(status = if (current.version > 0) "$reason，继续使用本机书库。" else "$reason，请稍后重试。")
            }
            next.also { active = it }
        }
    }
}

private data class KidsManifest(val version: Int, val size: Int, val count: Int, val sha256: String) {
    companion object {
        fun parse(bytes: ByteArray): KidsManifest {
            require(bytes.size in 1..MAX_MANIFEST)
            val json = KidsJson(bytes)
            val fields = json.fields { key ->
                when (key) {
                    "schema", "version", "size", "count" -> json.integer()
                    "sha256" -> json.string()
                    else -> error("Unknown manifest field")
                }
            }
            json.finish()
            require(fields.getInt("schema") == 1)
            return KidsManifest(fields.getInt("version"), fields.getInt("size"), fields.getInt("count"),
                fields.getString("sha256")).also {
                require(it.version > 0 && it.size in 1..MAX_DOWNLOAD && it.count in 1..MAX_BOOKS)
                require(it.sha256.matches(Regex("[a-f0-9]{64}")))
            }
        }
    }

    fun decode(gzip: ByteArray, status: String): KidsSnapshot {
        require(gzip.size == size)
        val compressed = Buffer().write(gzip)
        require(compressed.sha256().hex() == sha256)
        val json = GzipSource(compressed).buffer().use { KidsJson(it.limited(MAX_JSON)) }
        val books = ArrayList<JSONObject>(count)
        val ids = HashSet<String>()
        val header = json.fields { key ->
            when (key) {
                "schema", "version" -> json.integer()
                "books" -> {
                    json.array {
                        require(books.size < count)
                        val book = json.book()
                        require(ids.add(book.getString("id")))
                        books.add(book)
                    }
                    books.size
                }
                else -> error("Unknown catalog field")
            }
        }
        json.finish()
        require(header.getInt("schema") == 1 && header.getInt("version") == version && books.size == count)
        return KidsSnapshot(books, version, status)
    }
}

private val textFields = setOf("id", "source", "name", "author", "language", "tag", "ageLabel", "ranges",
    "original", "topic", "year", "translator", "publisher", "isbn", "tip", "award")
private val languages = setOf("中文", "英文", "双语", "其他")
private val tags = setOf("语言", "认知", "情绪", "感官", "生活", "艺术", "睡前", "自然", "综合")
private val bookId = Regex("(moe|nlpi|cn)_[a-z0-9_-]+")
private val ageRange = Regex("(0|[1-9][0-9]{0,2})-(0|[1-9][0-9]{0,2})")

// Android's JSONObject(String) accepts comments, duplicate keys and type coercion. Only read
// the schema's fixed nesting, unsigned integers and double-quoted strings, without recursion.
private class KidsJson(bytes: ByteArray) {
    private val text = bytes.decodeToString(throwOnInvalidSequence = true)
    private var at = 0

    private fun skipSpace() {
        while (at < text.length && text[at] in " \r\n\t") at++
    }

    private fun take(c: Char): Boolean {
        skipSpace()
        if (text.getOrNull(at) != c) return false
        at++
        return true
    }

    fun finish() { skipSpace(); require(at == text.length) }

    fun fields(value: (String) -> Any): JSONObject {
        require(take('{'))
        val result = JSONObject()
        do {
            val name = string()
            require(!result.has(name) && take(':'))
            result.put(name, value(name))
        } while (take(','))
        require(take('}'))
        return result
    }

    fun array(read: () -> Unit) {
        require(take('['))
        do { read() } while (take(','))
        require(take(']'))
    }

    fun integer(): Int {
        skipSpace()
        val start = at
        while (at < text.length && text[at] in '0'..'9') {
            at++
            require(at - start <= 10)
        }
        require(at > start && (at - start == 1 || text[start] != '0'))
        return text.substring(start, at).toInt()
    }

    fun string(): String {
        require(take('"'))
        val result = StringBuilder()
        while (true) {
            val c = text[at++]
            if (c == '"') break
            val decoded = if (c != '\\') c else when (val escape = text[at++]) {
                '"', '\\', '/' -> escape
                'u' -> {
                    val hex = text.substring(at, at + 4)
                    require(hex.all { it in "0123456789abcdefABCDEF" })
                    at += 4
                    hex.toInt(16).toChar()
                }
                else -> error("Invalid or control escape")
            }
            require(!decoded.isISOControl() && result.length < 640)
            require(decoded.isLowSurrogate() == (result.lastOrNull()?.isHighSurrogate() == true))
            result.append(decoded)
        }
        require(result.lastOrNull()?.isHighSurrogate() != true && result.codePointCount(0, result.length) <= 320)
        return result.toString()
    }

    fun book(): JSONObject {
        val row = fields { key ->
            when (key) {
                in textFields -> string()
                "minMonths", "maxMonths" -> integer()
                else -> error("Unknown book field")
            }
        }
        val id = row.getString("id")
        require(id.length <= 48 && id.matches(bookId) && id.substringBefore('_') == row.getString("source"))
        require(row.getString("name").isNotBlank() && row.has("author") && row.has("ageLabel"))
        require(row.getString("language") in languages && row.getString("tag") in tags)
        val isbn = row.optString("isbn")
        require(isbn.isEmpty() || LibraryRules.isbn(isbn).isNotEmpty())
        val min = row.optInt("minMonths", 0)
        val max = row.optInt("maxMonths", 216)
        require(min in 0..216 && max in min..216)
        if (row.has("ranges")) {
            // The legacy month pair describes only the first span, not the enclosing interval.
            var last = -1
            for (part in row.getString("ranges").split(',')) {
                val (lo, hi) = requireNotNull(ageRange.matchEntire(part)).destructured
                val start = lo.toInt()
                val end = hi.toInt()
                require(start > last && end in start..216)
                if (last < 0) {
                    require(!row.has("minMonths") || min == start)
                    require(!row.has("maxMonths") || max == end)
                }
                last = end
            }
        }
        return row
    }
}
