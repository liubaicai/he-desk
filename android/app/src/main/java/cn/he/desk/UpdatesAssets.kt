package cn.he.desk

import android.content.Context
import android.util.AtomicFile
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.security.MessageDigest
import java.util.concurrent.TimeUnit

private val art = Regex("/assets/(backgrounds|brand|decorations|furniture|icons|illustrations|placeholders|textures|ui)/[a-zA-Z0-9_-]+\\.(svg|webp|png|jpg)")
private val model = Regex("/assets/models/try-on/atelier-v3/(manifest\\.json|[a-z0-9-]+\\.glb)")
private val digestPattern = Regex("[a-f0-9]{64}")
private val http = OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
    .callTimeout(90, TimeUnit.SECONDS).build()

private fun folder(context: Context) = File(context.noBackupFilesDir, "public-updates")
private fun index(context: Context) = AtomicFile(File(folder(context), "active.json"))

// The index only points to fully verified immutable blobs. One atomic switch
// keeps the scene and its templates together if a transfer is interrupted.
private object Installed {
    private var active: Map<String,String>? = null

    @Synchronized fun current(context: Context): Map<String,String> {
        active?.let { return it }
        val saved = runCatching {
            val json = JSONObject(index(context).readFully().decodeToString())
            json.keys().asSequence().associateWith { json.getString(it) }.filterValues { digestPattern.matches(it) }
        }.getOrDefault(emptyMap())
        active = saved
        return saved
    }

    @Synchronized fun publish(context: Context, next: Map<String,String>) {
        val file = index(context)
        val stream = file.startWrite()
        try {
            stream.write(JSONObject(next).toString().encodeToByteArray())
            file.finishWrite(stream)
        } catch (error: Exception) {
            file.failWrite(stream)
            throw error
        }
        active = next
    }
}

// An existing installation may still point to a pre-V4.3 base downloaded
// from a previous LAN server. Keep its compatible clothes and other assets.
internal fun legacyAvatar(path: String, digest: String) = path == "/${STAGE_DIR}base.glb" &&
    digest.take(8) in setOf("716e0fd4", "2c2a2853", "1635b156", "89405d08")

fun updatedFile(context: Context, path: String): File? {
    if (!art.matches(path) && !model.matches(path)) return null
    val digest = Installed.current(context)[path] ?: return null
    if (legacyAvatar(path, digest)) return null
    return File(folder(context), digest).takeIf { it.isFile }
}

internal data class PublicAsset(val path: String, val size: Long, val sha256: String)
internal data class AssetPlan(val app: JSONObject?, val files: List<PublicAsset>, val pending: List<PublicAsset>,
    val overrides: Map<String,String>, val changed: Boolean)

internal fun PublicAsset.verify(input: InputStream, output: OutputStream? = null): Boolean {
    val digest = MessageDigest.getInstance("SHA-256")
    val buffer = ByteArray(32768)
    var count = 0L
    while (true) {
        val length = input.read(buffer)
        if (length == -1) break
        count += length
        if (count > size) return false
        digest.update(buffer, 0, length)
        output?.write(buffer, 0, length)
    }
    return count == size && digest.digest().joinToString("") { (it.toInt() and 255).toString(16).padStart(2,'0') } == sha256
}

private fun PublicAsset.cached(context: Context): Boolean {
    val file = File(folder(context), sha256)
    return file.isFile && file.length() == size && file.inputStream().use { verify(it) }
}

private fun PublicAsset.bundled(context: Context): Boolean = try {
    context.assets.open(path.drop(1)).use { verify(it) }
} catch (_: IOException) { false }

internal fun checkAssets(context: Context, store: SyncStore): AssetPlan {
    val manifest = JSONObject(store.request("/api/android/updates"))
    val rows = manifest.getJSONArray("files")
    require(rows.length() in 1..5000) { "资源清单数量异常" }
    val files = List(rows.length()) { i ->
        val row = rows.getJSONObject(i)
        val item = PublicAsset(row.getString("path"), row.getLong("size"), row.getString("sha256"))
        require((model.matches(item.path) || art.matches(item.path)) && digestPattern.matches(item.sha256)
            && item.size in 1L..67108864L) { "资源清单格式异常" }
        item
    }
    require(files.sumOf { it.size } <= 268435456L && files.distinctBy { it.path }.size == files.size) { "资源清单异常" }
    val pending = mutableListOf<PublicAsset>()
    val overrides = mutableMapOf<String,String>()
    for (item in files) {
        if (legacyAvatar(item.path, item.sha256)) continue
        if (!item.cached(context)) {
            if (item.bundled(context)) continue
            pending.add(item)
        }
        overrides[item.path] = item.sha256
    }
    return AssetPlan(manifest.optJSONObject("app"), files, pending.distinctBy { it.sha256 }, overrides,
        pending.isNotEmpty() || overrides != Installed.current(context))
}

internal fun publicBytes(context: Context) = folder(context).listFiles()?.filter { it.name != "active.json" }?.sumOf { it.length() } ?: 0L

private fun PublicAsset.download(context: Context, addresses: List<String>): String {
    val dir = folder(context)
    val tmp = File.createTempFile("part-", ".tmp", dir)
    try {
        for (address in addresses) {
            val url = address.toHttpUrl().newBuilder().addPathSegments(path.drop(1)).addQueryParameter("v", sha256).build()
            val request = Request.Builder().url(url).header("Accept-Encoding", "identity").build()
            try {
                http.newCall(request).execute().use { response ->
                    val body = response.body ?: throw IOException("无资源内容")
                    if (response.code != 200 || body.contentLength() !in listOf(-1L, size)) throw IOException("资源长度不符")
                    if (!tmp.outputStream().buffered().use { verify(body.byteStream(), it) }) throw IOException("资源校验失败")
                }
            } catch (_: IOException) { continue }
            check(tmp.renameTo(File(dir, sha256))) { "保存资源失败，请检查存储空间" }
            return address
        }
        throw IOException("下载或校验失败 · ${path.substringAfterLast('/')}")
    } finally { tmp.delete() }
}

class UpdatesWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val context = applicationContext
        val dir = folder(context)
        try {
            check(dir.isDirectory || dir.mkdirs()) { "无法创建资源目录" }
            val clear = inputData.getBoolean("clear", false)
            val next = if (clear) emptyMap() else {
                val store = SyncStore(context)
                val plan = checkAssets(context, store)
                var addresses = store.addresses()
                plan.pending.forEachIndexed { i, item ->
                    ensureActive()
                    if (i % 10 == 0 || i == plan.pending.lastIndex) setProgress(workDataOf("status" to "更新资源 ${i+1} / ${plan.pending.size}"))
                    val working = item.download(context, addresses)
                    if (working != addresses.first()) addresses = listOf(working) + (addresses - working)
                }
                plan.overrides
            }
            ensureActive()
            Installed.publish(context, next)
            val keep = next.values.toSet()
            dir.listFiles()?.filter { it.name != "active.json" && it.name !in keep }?.forEach { it.delete() }
            Result.success(workDataOf("status" to if (clear) "已恢复内置资源" else "资源已更新 · ${next.size} 项使用本地更新"))
        } catch (e: Exception) {
            ensureActive()
            Result.failure(workDataOf("status" to (e.message ?: "更新未完成").take(160)))
        }
    }
}
