package cn.he.desk

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import coil.size.Size
import coil.transform.Transformation
import org.json.JSONObject
import java.io.File
import kotlin.math.*

// Use the same approved PNG as the stage. Never replace the input photo in a sync payload.
internal fun JSONObject.wardrobeImage(rear: Boolean = false): String {
    val version = optJSONObject("modelVersion")
    if (version == null || !version.optBoolean("available") || !version.optBoolean("texture")) {
        return lib(if (rear) "back" else "photo")
    }
    val side = if (rear) "back" else "front"
    if (version.optBoolean("phone")) return version.lib(side)
    val path = "/api/models/$libId/texture/${version.libId}/$side"
    return path.takeIf { SyncProtocol.asset.matches(it) }.orEmpty()
}

internal fun JSONObject.needsFabricCalibration(): Boolean =
    optBoolean("texture") && !optBoolean("fabricCalibrated") && lib("fabricMatch") != "different" &&
        (!optBoolean("inferBack") || "image" in optJSONArray("enhanced")?.strings().orEmpty())

// Only pass a reference for a displayed texture pair. An unavailable version falls back to camera photos.
internal fun JSONObject.backColorReference(front: String, back: String): String? {
    if (!optBoolean("available") || !needsFabricCalibration() || front.isBlank() || back.isBlank() || front == back) return null
    if (optBoolean("phone")) return front.takeIf { it.endsWith(".png") && back.endsWith(".png") }
    // Review uses API paths, while the capture preview has already resolved them to private cache files.
    return front.takeIf { it.endsWith("/texture/$libId/front") && back == it.removeSuffix("front") + "back" }
}

/** Coil runs this off the UI thread. Only the privately decoded reference belongs to this transformation. */
internal class BackTextureColor(private val front: File) : Transformation {
    override val cacheKey = "fabric:${front.path}:${front.lastModified()}"

    override suspend fun transform(input: Bitmap, size: Size): Bitmap {
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true; inSampleSize = 1 }
        BitmapFactory.decodeFile(front.path, options)
        while (max(options.outWidth, options.outHeight) / options.inSampleSize > 1280) options.inSampleSize *= 2
        options.inJustDecodeBounds = false
        val reference = BitmapFactory.decodeFile(front.path, options) ?: return input
        return try { calibratedBack(reference, input) } finally { reference.recycle() }
    }
}

/** Display copy only. Mirrors the web cabinet's alpha trim and sleeve placement. */
internal class WardrobePhoto(private val sample: Boolean, private val top: Boolean) : Transformation {
    override val cacheKey = "wardrobe:trim-v2:$sample:$top"
    override suspend fun transform(input: Bitmap, size: Size): Bitmap {
        val w = input.width
        val h = input.height
        val pixels = IntArray(w * h)
        input.getPixels(pixels, 0, w, 0, 0, w, h)
        // Only the bundled sample art may have connected white paper at the edge.
        if (sample && pixels[0] ushr 24 == 255) clearPaper(pixels, w, h)
        val columns = IntArray(w)
        val rows = IntArray(h)
        val hem = IntArray(w)
        var cleared = 0
        for (i in pixels.indices) {
            val a = pixels[i] ushr 24
            if (a == 0 || sample && a < 32) {
                pixels[i] = 0
                cleared++
                continue
            }
            // Generated edges carry real fractional coverage, particularly on fleece and lace.
            val alpha = if (sample) min(255, (a - 32) * 4) else a
            pixels[i] = (pixels[i] and 0xffffff) or (alpha shl 24)
            if (alpha >= 128) {
                columns[i % w]++
                rows[i / w]++
                hem[i % w] = i / w + 1
            }
        }
        if (cleared < .02 * w * h) return input
        val left = columns.indexOfFirst { it > h * .025 }
        val width = columns.indexOfLast { it > h * .025 } - left + 1
        var y = rows.indexOfFirst { it > w * .025 }
        val bottom = rows.indexOfLast { it > w * .025 }
        if (left < 0 || y < 0 || width < 4) return input
        if (top) while (y < bottom && rows[y] < width * .08) y++
        val height = bottom - y + 1
        if (height < 4) return input
        val trimmed = Bitmap.createBitmap(pixels, y * w + left, w, width, height, Bitmap.Config.ARGB_8888)
        if (!top || width <= height * 1.48 || columns[(width * .15).toInt() + left] >= height * .66 ||
            columns[(width * .85).toInt() + left] >= height * .66) return trimmed
        // Keep the centre panel intact and lower the cuffs of outstretched sleeves.
        val sleeve = width * .31
        val shoulder = width / 2.0 - sleeve
        val fold = .63
        val dstW = (2 * (shoulder + sleeve * fold)).roundToInt()
        fun drop(distance: Double) = height * .31 * (max(0.0, distance - shoulder) / sleeve).pow(1.3)
        val dstH = (0 until width).maxOf { ceil(hem[left + it] - 1 - y + drop(abs(it - width / 2.0))).toInt() }.coerceAtLeast(height)
        val out = Bitmap.createBitmap(dstW, dstH, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        val brush = Paint(Paint.FILTER_BITMAP_FLAG)
        val dst = RectF()
        for (x in 0 until dstW) {
            val dx = x - dstW * .5
            val edge = max(0.0, abs(dx) - shoulder)
            val offset = dx + sign(dx) * edge * (1.0 / fold - 1.0)
            val scale = if (edge > 0) fold else 1.0
            val start = (x - (width / 2.0 + offset) * scale).toFloat()
            val shift = drop(abs(offset)).toFloat()
            dst.set(start, shift, start + (width * scale).toFloat(), shift + height)
            canvas.save()
            canvas.clipRect(x, 0, x + 1, dstH)
            canvas.drawBitmap(trimmed, null, dst, brush)
            canvas.restore()
        }
        return out
    }

    private fun clearPaper(pixels: IntArray, w: Int, h: Int) {
        val stack = IntArray(pixels.size)
        var count = 0
        fun visit(index: Int) {
            val p = pixels[index]
            if (p ushr 24 == 0 || (p shr 16 and 255) < 228 || (p shr 8 and 255) < 228 || (p and 255) < 228) return
            pixels[index] = 0
            stack[count++] = index
        }
        for (x in 0 until w) { visit(x); visit((h - 1) * w + x) }
        for (y in 0 until h) { visit(y * w); visit(y * w + w - 1) }
        while (count > 0) {
            val i = stack[--count]
            if (i % w > 0) visit(i - 1)
            if (i % w < w - 1) visit(i + 1)
            if (i >= w) visit(i - w)
            if (i < w * (h - 1)) visit(i + w)
        }
    }
}
