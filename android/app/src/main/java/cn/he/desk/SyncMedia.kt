package cn.he.desk

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.exifinterface.media.ExifInterface
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.RequestBody
import okio.BufferedSink
import okio.source
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream

internal class SyncMedia(private val context: Context) {
    private val photos = File(context.filesDir, "photos")
    private val cache = File(context.filesDir, "sync-media")
    private val preferences = context.getSharedPreferences("desk", 0)

    fun originalAllowed(): Boolean {
        if (!preferences.getBoolean("wifiOnly", true)) return true
        val cm = context.getSystemService(ConnectivityManager::class.java) ?: return false
        return cm.getNetworkCapabilities(cm.activeNetwork)?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true
    }

    fun file(path: String): File {
        if (path.startsWith(photos.absolutePath + "/")) return localPhoto(path)
        require(SyncProtocol.asset.matches(path)) { "无效的私有素材地址" }
        return File(cache, path.removePrefix("/api/"))
    }

    private fun localPhoto(path: String): File {
        val source = File(path).canonicalFile
        require(source.parentFile == photos.canonicalFile) { "照片不属于本机照片目录" }
        return source
    }

    private fun cacheBytes(target: File, input: InputStream, limit: Long) {
        val parent = requireNotNull(target.parentFile)
        parent.mkdirs()
        val temp = File.createTempFile("sync", ".part", parent)
        try {
            temp.outputStream().use { output ->
                val buffer = ByteArray(32768)
                var total = 0L
                while (true) {
                    val n = input.read(buffer)
                    if (n < 0) break
                    total += n
                    if (total > limit) throw IOException("素材超出大小限制")
                    output.write(buffer, 0, n)
                }
                if (total == 0L) throw IOException("素材为空")
            }
            if (!temp.renameTo(target)) throw IOException("无法缓存素材")
        } finally { temp.delete() }
    }

    fun download(connection: SyncNetwork.Connection, path: String): File {
        val target = file(path)
        if (target.isFile) return target
        require(SyncProtocol.asset.matches(path))
        if (path.endsWith("/source") && !originalAllowed()) throw WaitForWifi()
        connection.open(path).use { response ->
            val body = response.body ?: throw IOException("没有收到照片")
            if (body.contentType()?.type != "image") throw IOException("服务没有返回图片")
            cacheBytes(target, body.byteStream(), 20L * 1024 * 1024)
        }
        return target
    }

    private fun preview(source: File): ByteArray {
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true; inSampleSize = 1 }
        BitmapFactory.decodeFile(source.path, options)
        require(options.outWidth > 0 && options.outHeight > 0) { "无法识别照片" }
        while (maxOf(options.outWidth, options.outHeight) / options.inSampleSize > 1080) options.inSampleSize *= 2
        options.inJustDecodeBounds = false
        val raw = BitmapFactory.decodeFile(source.path, options) ?: throw IOException("无法生成预览")
        try {
            val exif = ExifInterface(source)
            val matrix = Matrix().apply {
                if (exif.isFlipped) setScale(-1f, 1f)
                postRotate(exif.rotationDegrees.toFloat())
            }
            val image = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, matrix, true)
            try {
                val result = ByteArrayOutputStream()
                check(image.compress(Bitmap.CompressFormat.JPEG, 84, result)) { "照片预览压缩失败" }
                return result.toByteArray()
            } finally { if (image !== raw) image.recycle() }
        } finally { raw.recycle() }
    }

    fun prepare(connection: SyncNetwork.Connection, row: JSONObject, uploaded: MutableMap<String, String>) {
        SyncProtocol.photos(row) { path ->
            if (!path.startsWith(context.filesDir.absolutePath + "/")) path
            else uploaded.getOrPut(path) { upload(connection, localPhoto(path)) }
        }
        require(!row.toString().replace("\\/", "/").contains(context.filesDir.absolutePath + "/")) { "仍有未处理的本机照片路径" }
    }

    private fun upload(connection: SyncNetwork.Connection, source: File): String {
        if (!originalAllowed()) throw WaitForWifi()
        require(source.isFile && source.length() in 1L..20L * 1024 * 1024) { "原图缺失或超过 20 MB" }
        val thumbnail = preview(source)
        val payload = object : RequestBody() {
            override fun contentType() = "application/octet-stream".toMediaType()
            override fun contentLength() = 4L + thumbnail.size + source.length()
            override fun writeTo(sink: BufferedSink) {
                if (!originalAllowed()) throw WaitForWifi()
                sink.writeInt(thumbnail.size).write(thumbnail)
                source.source().use { sink.writeAll(it) }
            }
        }
        val path = connection.open("/api/media", "POST", payload).use { JSONObject(it.body!!.string()).getString("preview") }
        require(path.endsWith("/preview") && SyncProtocol.asset.matches(path))
        cacheBytes(file(path), thumbnail.inputStream(), 2L * 1024 * 1024)
        source.inputStream().use { cacheBytes(file(path.removeSuffix("preview") + "source"), it, 20L * 1024 * 1024) }
        return path
    }

    fun reset() {
        check(cache.deleteRecursively() && photos.deleteRecursively()) { "无法清除本机照片" }
    }

    class WaitForWifi : IOException("原图等待 Wi-Fi")
}
