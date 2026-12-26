package cn.he.desk

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Rect
import androidx.exifinterface.media.ExifInterface
import org.json.JSONObject
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.zip.CRC32
import kotlin.math.abs
import kotlin.math.roundToInt

/** Worker-thread only. Input is the metadata-free JPEG from SyncMedia.preview. */
internal class PhoneBookCover(private val context: Context) {
    fun redraw(config: JSONObject, preview: ByteArray, suggestions: JSONObject, beforeSend: () -> Unit): File {
        require(preview.size in 24..2 * 1024 * 1024) { "封面预览为空或过大" }
        val original = decode(preview, preview = true)
        val reference = try { sample(original) } finally { original.recycle() }
        val bytes = PhoneAiClient.redrawCover(config, preview, suggestions, beforeSend)
        require(!preview.contentEquals(bytes)) { "生图服务原样返回了实拍封面，请核对生图模型" }
        val image = decode(bytes, preview = false)
        val cover = try { flatten(image) } finally { image.recycle() }
        try {
            verify(reference, sample(cover))
            val dir = File(context.filesDir, "photos")
            dir.mkdirs()
            check(dir.canonicalFile == File(context.filesDir.canonicalFile, "photos")) { "本机照片目录无效" }
            val file = File.createTempFile("phone-cover-", ".jpg", dir)
            try {
                for (quality in listOf(94, 86, 76)) {
                    file.outputStream().use { check(cover.compress(Bitmap.CompressFormat.JPEG, quality, it)) { "封面保存失败" } }
                    if (file.length() in 1L..2L * 1024 * 1024) return file
                }
                error("重绘封面超过大小限制")
            } catch (e: Throwable) {
                file.delete()
                throw e
            }
        } finally { cover.recycle() }
    }

    // BitmapFactory accepts truncated streams and the first frame of some animations.
    private fun completeImage(bytes: ByteArray, preview: Boolean): Boolean {
        if (bytes.size !in 24..12 * 1024 * 1024) return false
        val input = ByteBuffer.wrap(bytes)
        if (input.getShort(0).toInt() and 0xffff == 0xffd8) return input.getShort(bytes.size - 2).toInt() and 0xffff == 0xffd9
        if (preview) return false
        fun tag(at: Int) = String(bytes, at, 4, Charsets.US_ASCII)
        if (tag(0) == "RIFF") return tag(8) == "WEBP" && input.order(ByteOrder.LITTLE_ENDIAN).getInt(4) == bytes.size - 8 &&
            (tag(12) != "VP8X" || bytes[20].toInt() and 2 == 0)
        if (input.getInt(0) != 0x89504e47.toInt()) return false
        var at = 8
        while (at <= bytes.size - 12) {
            val n = input.getInt(at)
            if (n !in 0..bytes.size - at - 12) return false
            val crc = CRC32().apply { update(bytes, at + 4, n + 4) }
            if (crc.value.toInt() != input.getInt(at + 8 + n)) return false
            when (tag(at + 4)) {
                "acTL" -> return false
                "IEND" -> return n == 0 && at + 12 == bytes.size
            }
            at += n + 12
        }
        return false
    }

    private fun decode(bytes: ByteArray, preview: Boolean): Bitmap {
        require(completeImage(bytes, preview)) { "封面格式不符或图片不完整" }
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
        val range = if (preview) 16..1080 else 96..4096
        with(options) {
            require(outWidth in range && outHeight in range && outMimeType in setOf("image/jpeg", "image/png", "image/webp")) {
                "封面尺寸或格式无效，请检查照片和生图设置"
            }
            inSampleSize = if (maxOf(outWidth, outHeight) > 2048) 2 else 1
            inPreferredConfig = Bitmap.Config.ARGB_8888
            inJustDecodeBounds = false
        }
        val exif = bytes.inputStream().use { ExifInterface(it) }
        val raw = requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)) { "无法读取封面图片" }
        if (!exif.isFlipped && exif.rotationDegrees == 0) return raw
        val matrix = Matrix().apply {
            if (exif.isFlipped) setScale(-1f, 1f)
            postRotate(exif.rotationDegrees.toFloat())
        }
        val rotated = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, matrix, true)
        if (rotated !== raw) raw.recycle()
        return rotated
    }

    // Use the corrected book's aspect ratio. The original photo may include a wide tabletop.
    private fun flatten(image: Bitmap): Bitmap {
        val area = Rect(0, 0, image.width, image.height)
        if (image.hasAlpha()) {
            val row = IntArray(image.width)
            area.setEmpty()
            var opaque = 0
            for (y in 0 until image.height) {
                image.getPixels(row, 0, row.size, 0, y, row.size, 1)
                val left = row.indexOfFirst { Color.alpha(it) >= 128 }
                if (left < 0) continue
                area.union(left, y, row.indexOfLast { Color.alpha(it) >= 128 } + 1, y + 1)
                opaque += row.count { Color.alpha(it) >= 192 }
            }
            require(opaque >= area.width() * area.height() * .94) { "重绘结果缺少完整的矩形封面" }
        }
        val long = maxOf(area.width(), area.height())
        val short = minOf(area.width(), area.height())
        require(short >= 96 && long <= short * 4) { "重绘封面为空、过小或比例异常" }
        val scale = minOf(1f, 1600f / long)
        val output = Bitmap.createBitmap((area.width() * scale).roundToInt(), (area.height() * scale).roundToInt(), Bitmap.Config.ARGB_8888)
        Canvas(output).apply {
            drawColor(Color.WHITE)
            drawBitmap(image, area, Rect(0, 0, output.width, output.height), Paint(Paint.FILTER_BITMAP_FLAG))
        }
        return output
    }

    private fun sample(bitmap: Bitmap): IntArray {
        val small = Bitmap.createScaledBitmap(bitmap, 64, 64, true)
        val pixels = IntArray(64 * 64)
        small.getPixels(pixels, 0, 64, 0, 0, 64, 64)
        if (small !== bitmap) small.recycle()
        return pixels
    }

    private fun verify(source: IntArray, result: IntArray) {
        val channels = intArrayOf(16, 8, 0)
        fun channel(pixel: Int, shift: Int) = pixel ushr shift and 255
        fun mean(pixels: IntArray, shift: Int) = pixels.sumOf { channel(it, shift) }.toDouble() / pixels.size
        val target = channels.map { mean(result, it) }
        var difference = 0L
        var variance = 0.0
        for (i in result.indices) for ((k, shift) in channels.withIndex()) {
            val v = channel(result[i], shift)
            difference += abs(v - channel(source[i], shift))
            variance += (v - target[k]) * (v - target[k])
        }
        require(variance > result.size * 3 * 25) { "重绘封面空白或缺少细节" }
        require(difference > result.size * 3) { "生图服务原样返回了实拍封面，请核对生图模型" }
        fun matches(pixels: IntArray): Boolean {
            val delta = channels.mapIndexed { k, shift -> target[k] - mean(pixels, shift) }
            return delta.max() - delta.min() < 75 && abs(delta.average()) < 85
        }
        // A coloured table around the book may shift the mean of the whole photo.
        require(matches(source) || matches(IntArray(40 * 40) { source[(it / 40 + 12) * 64 + it % 40 + 12] })) {
            "重绘封面与实拍明显偏色，请核对照片和生图模型"
        }
    }
}
