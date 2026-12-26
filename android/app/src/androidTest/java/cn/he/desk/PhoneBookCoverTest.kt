package cn.he.desk

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import androidx.exifinterface.media.ExifInterface
import androidx.test.platform.app.InstrumentationRegistry
import okio.buffer
import okio.source
import org.json.JSONObject
import org.junit.After
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.util.Base64
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit

class PhoneBookCoverTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val photos = File(context.filesDir, "photos")
    private val generated = mutableListOf<File>()
    private val service = PhoneBookCover(context)
    private val fields = JSONObject().put("name", "蓝鲸").put("author", "林一").put("notes", "private-note")

    @After fun cleanup() = generated.forEach { it.delete() }

    private fun cover(color: Int = Color.BLUE, table: Boolean = false, title: Boolean = true, margin: Int = 0): ByteArray {
        val image = Bitmap.createBitmap(200 + margin * 2, 300 + margin * 2, Bitmap.Config.ARGB_8888)
        val paint = Paint().apply { this.color = color }
        Canvas(image).apply {
            if (table) drawColor(Color.DKGRAY)
            translate(margin.toFloat(), margin.toFloat())
            drawRect(0f, 0f, 200f, 300f, paint)
            if (title) {
                paint.color = Color.WHITE
                drawRect(35f, 30f, 165f, 60f, paint)
                paint.color = Color.YELLOW
                drawCircle(100f, 180f, 38f, paint)
            }
        }
        val bytes = ByteArrayOutputStream()
        check(image.compress(if (table) Bitmap.CompressFormat.JPEG else Bitmap.CompressFormat.PNG, 94, bytes))
        image.recycle()
        return bytes.toByteArray()
    }

    private fun redraw(preview: ByteArray, response: ByteArray): File {
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            server.soTimeout = 5000
            val config = JSONObject().put("format", "openai").put("model", "cover-test")
                .put("baseURL", "http://127.0.0.1:${server.localPort}/v1")
            val request = FutureTask {
                server.accept().use { socket ->
                    socket.soTimeout = 5000
                    val source = socket.getInputStream().source().buffer()
                    check(source.readUtf8LineStrict().startsWith("POST /v1/images/edits "))
                    val headers = generateSequence { source.readUtf8LineStrict() }.takeWhile { it.isNotEmpty() }
                        .associate { it.substringBefore(": ") to it.substringAfter(": ") }
                    val body = source.readUtf8(headers.getValue("Content-Length").toLong())
                    val data = Base64.getEncoder().encodeToString(response)
                    val answer = """{"data":[{"b64_json":"$data"}]}"""
                    socket.getOutputStream().write("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n$answer".encodeToByteArray())
                    body
                }
            }
            Thread(request).start()
            var sent = 0
            val result = runCatching { service.redraw(config, preview, fields) { sent++ }.also { generated.add(it) } }
            check(sent == 1)
            val body = request.get(6, TimeUnit.SECONDS)
            check("image/jpeg" in body && "cover.jpg" in body && "蓝鲸" in body && "private-note" !in body)
            return result.getOrThrow()
        }
    }

    @Test fun outputsUniquePrivateSyncCompatibleJpegWithoutTableOrTransparentPadding() {
        val preview = cover(table = true, margin = 40)
        val first = redraw(preview, cover(margin = 12))
        val second = redraw(preview, cover())
        check(first != second && first.isFile && second.isFile)
        for (file in generated) {
            check(file.parentFile == photos && file.extension == "jpg" && file.length() in 1L..2L * 1024 * 1024)
            val media = SyncMedia(context)
            check(media.file(file.absolutePath) == file.canonicalFile && media.preview(file).isNotEmpty())
            val bounds = BitmapFactory.Options()
            val image = requireNotNull(BitmapFactory.decodeFile(file.path, bounds))
            check(bounds.outMimeType == "image/jpeg" && image.width == 200 && image.height == 300)
            check(Color.blue(image.getPixel(0, 0)) > 220 && Color.red(image.getPixel(0, 0)) < 30)
            check(Color.red(image.getPixel(100, 180)) > 220 && Color.green(image.getPixel(100, 180)) > 220)
            image.recycle()
            check(ExifInterface(file).getAttribute(ExifInterface.TAG_ARTIST) == null)
        }
    }

    @Test fun rejectsEchoBlankWrongColorAndTruncatedOutputWithoutFiles() {
        val source = cover(table = true, margin = 24)
        val snapshot = photos.list()?.toSet().orEmpty()
        val png = cover()
        for ((bytes, message) in listOf(source to "原样", cover(Color.WHITE, title = false) to "空白",
            cover(Color.RED) to "偏色", cover(Color.TRANSPARENT, title = false) to "为空", png.copyOf(png.size - 6) to "不完整")) {
            val error = runCatching { redraw(source, bytes) }.exceptionOrNull()
            check(error is IllegalArgumentException && message in error.message.orEmpty()) { "Expected $message, got $error" }
            check(photos.list()?.toSet().orEmpty() == snapshot)
        }
        val decoded = requireNotNull(BitmapFactory.decodeByteArray(source, 0, source.size))
        val recoded = ByteArrayOutputStream()
        check(decoded.compress(Bitmap.CompressFormat.PNG, 100, recoded))
        decoded.recycle()
        val echo = runCatching { redraw(source, recoded.toByteArray()) }.exceptionOrNull()
        check(echo?.message.orEmpty().contains("原样") && photos.list()?.toSet().orEmpty() == snapshot)
    }

    @Test fun invalidInputDoesNotCallProviderOrCreateFiles() {
        val config = JSONObject().put("baseURL", "http://127.0.0.1:1/v1").put("model", "cover-test")
        var sent = false
        val jpeg = cover(table = true)
        for (invalid in listOf(cover(), byteArrayOf(), jpeg.copyOf(jpeg.size - 1))) {
            val error = runCatching { service.redraw(config, invalid, fields) { sent = true } }.exceptionOrNull()
            check(error is IllegalArgumentException && !sent)
        }
    }
}
