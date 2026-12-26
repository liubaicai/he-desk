package cn.he.desk

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import androidx.exifinterface.media.ExifInterface
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.zip.CRC32
import kotlin.math.abs

/** Runs on the caller's worker thread. Only the optional callback can contact an image service. */
internal class PhoneGarment(private val context: Context) {
    private val photos = File(context.filesDir, "photos")
    private val media = SyncMedia(context)
    private val categories = mapOf("top" to "上装", "bottom" to "下装", "dress" to "连体衣",
        "outer" to "外套", "shoes" to "鞋袜", "socks" to "袜子", "headwear" to "帽子")
    private val catalog by lazy {
        val specs = JSONObject(resourceBytes(context, STAGE_DIR + "manifest.json").decodeToString()).getJSONObject("templates")
        specs.keys().asSequence().mapNotNull { id ->
            val spec = specs.getJSONObject(id)
            val category = categories[spec.getString("slot")] ?: return@mapNotNull null
            id to Template(id, category, spec.getString("name"))
        }.toMap()
    }
    private data class Template(val id: String, val category: String, val name: String)

    fun templates(): String = catalog.values.groupBy { it.category }.entries.joinToString("；") { (category, items) ->
        category + "=" + items.joinToString("、") { "${it.id}(${it.name})" }
    }

    fun knownTemplate(id: String) = id in catalog

    private fun choose(row: JSONObject, hints: JSONObject, front: Panel): Template {
        val suggested = catalog[hints.lib("template").trim()]
        val saved = catalog[row.lib("template")] ?: catalog[row.lib("model")]
        val category = suggested?.category ?: hints.lib("category").takeIf { it in categories.values }
            ?: row.lib("category").takeIf { it in categories.values } ?: saved?.category
        val name = "${hints.lib("name")} ${row.lib("name")}"
        val styles = listOf(
            "long-dress" to "长袖.*(连衣裙|连体衣)|(连衣裙|连体衣).*长袖", "dress" to "连衣裙|连体衣|公主裙",
            "shorts" to "短裤|五分裤", "trousers" to "裤", "floral-skirt" to "花.*裙", "skirt" to "裙",
            "knee-socks" to "长袜|长筒|中筒|及膝|过膝", "ankle-socks" to "袜",
            "mary-jane" to "玛丽珍", "canvas-sneaker" to "鞋", "knit-beanie" to "针织帽|毛线帽", "daisy-hat" to "帽",
            "cardigan" to "开衫|开襟", "long-sleeve" to "长袖|毛衣|卫衣|针织衫|绒衣|摇粒绒",
            "puffer" to "羽绒|棉服|棉衣|外套|大衣|夹克", "short-sleeve" to "短袖|[tT]恤"
        )
        val choices = catalog.values.filter { category == null || it.category == category }.associateBy { it.id }
        val named = styles.firstOrNull { (id, pattern) -> id in choices && Regex(pattern).containsMatchIn(name) }
        val fallback = when (category) {
            "连体衣" -> if ("长袖" in name) "long-dress" else "dress"
            "下装" -> front.bottomStyle()
            "袜子" -> if (front.height > front.width * 1.4) "knee-socks" else "ankle-socks"
            "鞋袜" -> "canvas-sneaker"
            "帽子" -> "daisy-hat"
            "外套" -> "puffer"
            else -> if (front.width > front.height * 1.5) "long-sleeve" else "short-sleeve"
        }
        return choices[suggested?.id] ?: choices[saved?.id] ?: choices[named?.first]
            ?: choices[fallback] ?: choices.values.firstOrNull() ?: error("没有可用的衣物版型")
    }

    private fun source(path: String): File {
        val root = context.filesDir.canonicalFile
        val file = when {
            path.startsWith("/api/media/") && SyncProtocol.asset.matches(path) -> {
                val cached = SyncStore(context).cacheFile(path).canonicalFile
                require(cached == File(root, "sync-media/" + path.removePrefix("/api/"))) { "无法访问缓存照片" }
                val original = File(cached.parentFile, "source")
                if (cached.name == "preview" && original.isFile && original.canonicalFile == original) original else cached
            }
            File(path).parentFile == photos -> media.file(path).also {
                require(it.parentFile == File(root, "photos")) { "照片不属于本机照片目录" }
            }
            else -> error("仅支持本机照片或已缓存的家庭照片")
        }
        require(file.isFile && file.length() in 1L..20L * 1024 * 1024) { "照片未缓存、已丢失或超过 20 MB" }
        return file
    }

    private fun decode(file: File): Bitmap = decode(16384, { ExifInterface(file) }) { BitmapFactory.decodeFile(file.path, it) }

    // BitmapFactory can decode partial files or silently take the first frame of an animation.
    private fun completeStill(bytes: ByteArray): Boolean {
        if (bytes.size !in 24..12 * 1024 * 1024) return false
        val buffer = ByteBuffer.wrap(bytes)
        fun tag(index: Int) = String(bytes, index, 4, Charsets.US_ASCII)
        if (tag(0) == "RIFF") return tag(8) == "WEBP" && buffer.order(ByteOrder.LITTLE_ENDIAN).getInt(4) == bytes.size - 8 &&
            (tag(12) != "VP8X" || bytes[20].toInt() and 2 == 0)
        if (buffer.getShort(0).toInt() and 0xffff == 0xffd8) return buffer.getShort(bytes.size - 2).toInt() and 0xffff == 0xffd9
        if (buffer.getInt(0) != 0x89504e47.toInt()) return false
        var i = 8
        while (i <= bytes.size - 12) {
            val size = buffer.getInt(i)
            if (size !in 0..bytes.size - i - 12) return false
            val crc = CRC32().apply { update(bytes, i + 4, size + 4) }
            if (crc.value.toInt() != buffer.getInt(i + 8 + size)) return false
            when (tag(i + 4)) {
                "acTL" -> return false
                "IEND" -> return size == 0 && i + 12 == bytes.size
            }
            i += size + 12
        }
        return false
    }

    // Read dimensions before allocating pixels, including for untrusted enhancement responses.
    private fun decode(limit: Int, exif: () -> ExifInterface, read: (BitmapFactory.Options) -> Bitmap?): Bitmap {
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true; inSampleSize = 1 }
        read(options)
        with(options) {
            require(outMimeType in listOf("image/jpeg", "image/png", "image/webp") &&
                outWidth in 16..limit && outHeight in 16..limit && outWidth.toLong() * outHeight <= 64_000_000) {
                "图片格式或尺寸无效，请使用清晰的 JPEG、PNG 或 WebP"
            }
            while (maxOf(outWidth, outHeight) > 1536 * inSampleSize) inSampleSize *= 2
            inJustDecodeBounds = false
            inPreferredConfig = Bitmap.Config.ARGB_8888
        }
        val metadata = exif()
        val raw = requireNotNull(read(options)) { "图片内容损坏" }
        val matrix = Matrix().apply {
            if (metadata.isFlipped) setScale(-1f, 1f)
            postRotate(metadata.rotationDegrees.toFloat())
            val scale = minOf(1f, 1024f / maxOf(raw.width, raw.height))
            postScale(scale, scale)
        }
        val image = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, matrix, true)
        if (image !== raw) raw.recycle()
        return image
    }

    private fun Panel.png(): ByteArray {
        val bitmap = bitmap()
        ByteArrayOutputStream().use {
            try {
                check(bitmap.compress(Bitmap.CompressFormat.PNG, 100, it)) { "贴图压缩失败" }
                return it.toByteArray()
            } finally { bitmap.recycle() }
        }
    }

    fun preview(path: String): ByteArray = media.preview(source(path))

    private fun cutout(image: Bitmap): Panel {
        val w = image.width
        val h = image.height
        val pixels = IntArray(w * h)
        image.getPixels(pixels, 0, w, 0, 0, w, h)
        image.recycle()
        val edge = IntArray(2 * (w + h)) { i -> when {
            i < w -> i
            i < 2 * w -> pixels.size - 2 * w + i
            else -> (i - 2 * w) / 2 * w + (i % 2) * (w - 1)
        } }
        if (edge.count { pixels[it] ushr 24 < 32 } < edge.size / 2) {
            // Flood only from the outside so a white print on a dark shirt survives a white backdrop.
            fun median(shift: Int) = edge.map { pixels[it] shr shift and 255 }.sorted()[edge.size / 2]
            val red = median(16); val green = median(8); val blue = median(0)
            fun distance(p: Int) = maxOf(abs(Color.red(p) - red), abs(Color.green(p) - green), abs(Color.blue(p) - blue))
            // A sleeve or a prop touching an edge must not set the tolerance for light grey fleece.
            val threshold = (edge.map { distance(pixels[it]) }.sorted()[edge.size / 2] * 2 + 9).coerceIn(12, 42)
            val queue = IntArray(pixels.size)
            var count = 0
            fun clear(i: Int) {
                val p = pixels[i]
                if (p == 0 || distance(p) > threshold) return
                pixels[i] = 0
                queue[count++] = i
            }
            edge.forEach(::clear)
            var next = 0
            while (next < count) {
                val i = queue[next++]
                if (i >= w) clear(i - w)
                if (i < pixels.size - w) clear(i + w)
                if (i % w != 0) clear(i - 1)
                if (i % w != w - 1) clear(i + 1)
            }
        }
        val rows = IntArray(h); val cols = IntArray(w)
        for (i in pixels.indices) {
            if (pixels[i] ushr 24 < 32) pixels[i] = 0
            if (pixels[i] ushr 24 >= 128) { rows[i / w]++; cols[i % w]++ }
        }
        // Discard a small detached strip of clutter at the top of a flat lay, separated
        // by a clear gap. Keep side by side pieces (e.g. socks) and the garment trim.
        val total = rows.sum()
        var above = 0
        var gap = 0
        for (y in 0 until h / 3) {
            above += rows[y]
            if (above > total * .08) break
            gap = if (rows[y] == 0) gap + 1 else 0
            if (above > 0 && gap >= maxOf(3, h / 40)) {
                for (i in 0 until (y + 1) * w) {
                    if (pixels[i] ushr 24 >= 128) cols[i % w]--
                    pixels[i] = 0
                }
                rows.fill(0, 0, y + 1)
                break
            }
        }
        val left = cols.indexOfFirst { it > h * .015 }; val right = cols.indexOfLast { it > h * .015 }
        val top = rows.indexOfFirst { it > w * .015 }; val bottom = rows.indexOfLast { it > w * .015 }
        require(right - left >= 7 && bottom - top >= 7 && rows.sum().toDouble() in pixels.size * .005..pixels.size * .99) {
            "无法分离衣物，请平铺在反差明显的纯色背景上，四周留空后重拍"
        }
        val width = right - left + 5
        val height = bottom - top + 5
        val trimmed = IntArray(width * height)
        for (y in top..bottom) pixels.copyInto(trimmed, (y - top + 2) * width + 2, y * w + left, y * w + right + 1)
        return Panel(width, height, trimmed)
    }

    private class Panel(val width: Int, val height: Int, val pixels: IntArray) {
        fun bitmap() = Bitmap.createBitmap(pixels, width, height, Bitmap.Config.ARGB_8888)

        fun bottomStyle(): String {
            fun span(y: Int) = (0 until width).count { x -> pixels[y * width + x] ushr 24 >= 128 }
            val hem = height * 4 / 5
            val split = pixels[hem * width + width / 2] ushr 24 < 128
            if (!split && span(hem) > span(height / 5) * 1.25) return "skirt"
            return if (height > width) "trousers" else "shorts"
        }

        // Compare the fabric independently of pose. Lowering the cuffs can halve the width.
        fun checkRedraw(result: Panel, template: String) {
            require(result.width != width || result.height != height || !result.pixels.contentEquals(pixels)) {
                "生图服务原样返回了输入图，未完成重绘"
            }
            require(result.width >= 32 && result.height >= 32 && result.pixels.count { it ushr 24 >= 128 } >= result.pixels.size * .1) {
                "重绘图片过小或缺少完整的衣物轮廓，请核对生图服务"
            }
            if (template in setOf("long-sleeve", "cardigan", "puffer")) {
                require(result.width - 4 <= (result.height - 4) * 1.65) { "长袖仍然横向摊开，请重试商品图重绘" }
            }
            val source = colors()
            val target = result.colors()
            // Opponent channels tolerate a shared change in exposure. Red coverage also catches
            // a new red body panel when a large white print dilutes the average colour shift.
            val dr = target.r - source.r
            val dg = target.g - source.g
            val db = target.b - source.b
            require(maxOf(dr, dg, db) - minOf(dr, dg, db) < 60 && abs(dr + dg + db) < 225 &&
                target.redArea - source.redArea < .25) { "重绘衣物明显偏色，已停止建模，请核对实拍照片和生图服务" }
            require(source.variance <= 400 || target.variance >= source.variance * .04) { "重绘图丢失了衣物细节，请核对生图服务" }
        }

        private data class Colors(val r: Double, val g: Double, val b: Double, val redArea: Double, val variance: Double)

        private fun colors(): Colors {
            var red = 0
            var green = 0
            var blue = 0
            var redArea = 0
            var interior = 0
            var sum = 0.0
            var square = 0.0
            var count = 0
            // JPEG halos at the cutout edge can make a plain garment look patterned.
            val inset = maxOf(2, minOf(width, height) / 40)
            val stride = inset * width
            for ((i, pixel) in pixels.withIndex()) if (pixel ushr 24 >= 128) {
                val r = Color.red(pixel)
                val g = Color.green(pixel)
                val b = Color.blue(pixel)
                if (i in stride until pixels.size - stride && i % width in inset until width - inset &&
                    pixels[i - inset] ushr 24 >= 128 && pixels[i + inset] ushr 24 >= 128 &&
                    pixels[i - stride] ushr 24 >= 128 && pixels[i + stride] ushr 24 >= 128) {
                    val luma = (r + 2 * g + b) / 4.0
                    interior++
                    sum += luma
                    square += luma * luma
                }
                if (r - maxOf(g, b) > 45) redArea++
                red += r
                green += g
                blue += b
                count++
            }
            require(count > 0) { "图片缺少可用的衣物像素" }
            val n = count.toDouble()
            val mean = sum / maxOf(1, interior)
            return Colors(red / n, green / n, blue / n, redArea / n, square / maxOf(1, interior) - mean * mean)
        }
    }

    private fun dominant(panels: List<Panel>): Int {
        val bins = IntArray(512)
        val red = IntArray(512); val green = IntArray(512); val blue = IntArray(512)
        for (panel in panels) for (p in panel.pixels) if (p ushr 24 >= 128) {
            val r = Color.red(p); val g = Color.green(p); val b = Color.blue(p)
            val i = (r / 32) * 64 + (g / 32) * 8 + b / 32
            bins[i]++; red[i] += r; green[i] += g; blue[i] += b
        }
        val main = bins.indices.maxBy { bins[it] }
        val n = bins[main]
        require(n > 0) { "没有可用的衣物像素" }
        return Color.rgb(red[main] / n, green[main] / n, blue[main] / n)
    }

    fun build(row: JSONObject, hints: JSONObject, id: String, fabric: PhoneFabric = PhoneFabric.from(),
              redraw: ((String, ByteArray, PhoneFabric) -> ByteArray)?): JSONObject {
        require(id.matches(Regex("[a-zA-Z0-9_-]{1,100}"))) { "衣物版本编号无效" }
        val originalFront = cutout(decode(source(row.lib("photo"))))
        val originalBack = row.lib("back").takeIf { it.isNotBlank() }?.let { cutout(decode(source(it))) }
        // The fallback for sleeve length uses the span before the cuffs are lowered.
        val template = choose(row, hints, originalFront)
        fun render(side: String, reference: Panel, verifiedFront: Panel? = null): Panel {
            if (redraw == null) return reference
            val guidance = verifiedFront?.let { fabric.withFront(it.pixels, it.width) } ?: fabric
            val bytes = redraw(side, reference.png(), guidance)
            require(completeStill(bytes)) { "重绘结果需为不超过 12 MB 的完整静态图片" }
            val image = decode(4096, { bytes.inputStream().use { ExifInterface(it) } }) {
                BitmapFactory.decodeByteArray(bytes, 0, bytes.size, it)
            }
            // Both wardrobe and stage use the redraw's own pixels, outline and proportions.
            val result = cutout(image)
            reference.checkRedraw(result, template.id)
            return result
        }
        val front = render("front", originalFront)
        val back = originalBack?.let { render("back", it, front) }
        val color = dominant(listOf(front))
        val model = JSONObject().put("id", id).put("template", template.id).put("category", template.category)
            .put("color", "#%06x".format(color and 0xffffff)).put("texture", true).put("available", true)
            .put("inferBack", back == null).put("redrawn", redraw != null)
        if (back != null) {
            FabricColors.align(front.pixels, back.pixels, fabric.match)
            if (fabric.match != "unknown") model.put("fabricMatch", fabric.match)
            // Mark all checked pairs, including intentionally different colours, to skip reprocessing.
            model.put("fabricCalibrated", true)
        }
        val created = mutableListOf<File>()
        fun save(side: String, panel: Panel) {
            photos.mkdirs()
            check(photos.canonicalFile == File(context.filesDir.canonicalFile, "photos")) { "本机照片目录无效" }
            val output = File.createTempFile("phone-$id-$side-", ".png", photos)
            created.add(output)
            output.writeBytes(panel.png())
            model.put(side, output.absolutePath)
        }
        try {
            save("front", front)
            // Never repeat a front print on an unobserved back. Stage mirrors the back during projection.
            if (back == null) for (i in front.pixels.indices) {
                val alpha = front.pixels[i] ushr 24
                if (alpha > 0) front.pixels[i] = (alpha shl 24) or (color and 0xffffff)
            }
            save("back", back ?: front)
            return model
        } catch (e: Throwable) {
            created.forEach { it.delete() }
            throw e
        }
    }
}
