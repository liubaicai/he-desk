package cn.he.desk

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import androidx.exifinterface.media.ExifInterface
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.After
import org.junit.Assume.assumeTrue
import org.junit.Test
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.UUID

class PhoneGarmentTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val phone = PhoneGarment(context)
    private val photos = File(context.filesDir, "photos").apply { mkdirs() }
    private val id = UUID.randomUUID().toString()
    private val fixtures = mutableListOf<File>()
    private fun outputs() = photos.listFiles().orEmpty().filter { it.name.startsWith("phone-$id-") }

    @After fun cleanup() {
        (fixtures + outputs()).forEach { it.delete() }
    }

    private fun shirt(color: Int, print: Boolean = true): File {
        val file = File.createTempFile("shirt-", ".png", photos)
        fixtures.add(file)
        val image = Bitmap.createBitmap(160, 160, Bitmap.Config.ARGB_8888)
        val paint = Paint().apply { this.color = color }
        Canvas(image).apply {
            drawColor(Color.WHITE)
            drawRect(16f, 16f, 144f, 55f, paint)
            drawRect(40f, 16f, 120f, 144f, paint)
            paint.color = Color.WHITE
            if (print) drawCircle(80f, 80f, 10f, paint)
        }
        file.outputStream().use { check(image.compress(Bitmap.CompressFormat.PNG, 100, it)) }
        image.recycle()
        return file
    }

    private fun read(model: JSONObject, side: String): Bitmap {
        val file = File(model.getString(side))
        check(file.parentFile == photos && file.isAbsolute && file.extension == "png")
        return requireNotNull(BitmapFactory.decodeFile(file.path)).also { check(it.getPixel(0, 0) == 0) }
    }

    @Test fun singlePhotoKeepsPrintOnlyOnFrontAndProjectsBothTextures() {
        val original = shirt(Color.BLUE)
        val input = original.readBytes()
        val row = JSONObject().put("category", "上装").put("name", "短袖").put("photo", original.path).put("back", JSONObject.NULL)
        val calls = mutableListOf<String>()
        val blue = Color.rgb(10, 15, 240)
        val restored = shirt(blue).readBytes()
        val model = phone.build(row, JSONObject().put("color", "蓝色"), id) { side, bytes, _ ->
            calls.add(side)
            val image = requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size))
            check(image.hasAlpha() && image.getPixel(0, 0) == 0 && image.width < 160)
            image.recycle()
            restored
        }
        check(calls == listOf("front") && model.getBoolean("inferBack"))
        check(!model.has("fabricCalibrated") && !model.has("fabricMatch"))
        check(model.getString("id") == id && model.getString("category") == "上装")
        check(model.getString("template") == "short-sleeve" && model.getString("color") == "#0a0ff0")
        check(model.getBoolean("texture") && model.getBoolean("available"))
        val front = read(model, "front")
        val back = read(model, "back")
        check(front.getPixel(front.width / 2, front.height / 2) == Color.WHITE)
        check(back.getPixel(back.width / 2, back.height / 2) == blue)
        front.recycle(); back.recycle()
        check(input.contentEquals(original.readBytes()) && outputs().size == 2)

        val manifest = JSONObject(resourceBytes(context, STAGE_DIR + "manifest.json").decodeToString())
        val item = stageOutfit(manifest, listOf(row.put("modelVersion", model))).single()
        val glb = resourceBytes(context, STAGE_DIR + item.spec.getString("file"))
        var missing = false
        val result = StageGarment(glb).build(context, item) { missing = true }
        check(!missing && result.size > glb.size)
    }

    @Test fun bothPhotosUseTheRedrawnOutlineAndIgnoreUnverifiedHexColor() {
        val row = JSONObject().put("photo", shirt(Color.RED, false).path).put("back", shirt(Color.BLUE, false).path)
        val hints = JSONObject().put("category", "连体衣").put("template", "long-dress").put("color", "#AabbCC")
        check("long-dress" in phone.templates() && "连体衣" in phone.templates())
        val calls = mutableListOf<String>()
        val model = phone.build(row, hints, id) { side, bytes, _ ->
            calls.add(side)
            val image = requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size))
            val color = if (side == "front") Color.RED else Color.BLUE
            check(image.getPixel(image.width / 2, image.height / 2) == color)
            image.recycle()
            val edit = Bitmap.createBitmap(100, 100, Bitmap.Config.ARGB_8888)
            val paint = Paint().apply { this.color = color }
            Canvas(edit).apply {
                if (side == "front") drawColor(Color.WHITE)
                drawRect(10f, 10f, 90f, 38f, paint)
                drawRect(20f, 10f, 80f, 90f, paint)
            }
            ByteArrayOutputStream().use {
                check(edit.compress(Bitmap.CompressFormat.PNG, 100, it))
                edit.recycle()
                it.toByteArray()
            }
        }
        check(calls == listOf("front", "back") && !model.getBoolean("inferBack"))
        check(model.getBoolean("fabricCalibrated") && !model.has("fabricMatch"))
        check(model.getString("template") == "long-dress" && model.getString("color") == "#ff0000")
        check(model.getBoolean("redrawn"))
        val front = read(model, "front"); val back = read(model, "back")
        check(front.width == 84 && back.width == 84)
        check(front.getPixel(13, 50) == Color.RED && back.getPixel(13, 50) == Color.BLUE)
        check(front.getPixel(8, 50) == 0 && back.getPixel(8, 50) == 0)
        front.recycle(); back.recycle()
    }

    @Test fun colorCalibrationRespectsRealContrastAndNeverTouchesOriginalPhotos() {
        val frontGray = Color.rgb(160, 160, 160)
        val backGray = Color.rgb(142, 142, 142)
        val source = shirt(backGray, false)
        val original = source.readBytes()
        val row = JSONObject().put("photo", shirt(frontGray).path).put("back", source.path)
        for (match in listOf("different", "same", "unknown")) {
            val fabric = PhoneFabric.from(JSONObject().put("fabricMatch", match))
            val model = phone.build(row, JSONObject(), id, fabric, null)
            check(model.getBoolean("fabricCalibrated") && model.optString("fabricMatch", "unknown") == match)
            val front = read(model, "front")
            val back = read(model, "back")
            check(front.getPixel(front.width / 2, front.height / 2) == Color.WHITE)
            check(back.getPixel(back.width / 2, back.height / 2) == if (match == "different") backGray else frontGray)
            front.recycle(); back.recycle()
        }
        check(original.contentEquals(source.readBytes()))
    }

    @Test fun flatFillCannotReplaceAPrintedFront() {
        val row = JSONObject().put("category", "上装").put("photo", shirt(Color.BLUE).path)
        val flat = shirt(Color.BLUE, print = false).readBytes()
        val failure = runCatching { phone.build(row, JSONObject(), id) { _, _, _ -> flat } }.exceptionOrNull()
        check(failure?.message.orEmpty().contains("丢失了衣物细节") && outputs().isEmpty())
    }

    @Test fun grayFleeceRejectsRedOrEmptyRedrawBeforeRequestingTheBack() {
        val original = shirt(Color.rgb(146, 145, 148)).path
        val row = JSONObject().put("photo", original).put("back", original)
        val hints = JSONObject().put("name", "灰色摇粒绒衣").put("template", "long-sleeve").put("color", "灰色")
        for (color in listOf(Color.RED, Color.rgb(193, 61, 63), Color.WHITE)) {
            val bad = shirt(color).readBytes()
            val calls = mutableListOf<String>()
            val failure = runCatching { phone.build(row, hints, id) { side, _, _ -> calls.add(side); bad } }.exceptionOrNull()
            check(failure != null && calls == listOf("front") && outputs().isEmpty())
            if (color != Color.WHITE) check(failure.message.orEmpty().contains("偏色"))
        }
        val echo = runCatching { phone.build(row, hints, id) { _, png, _ -> png } }.exceptionOrNull()
        check(echo?.message.orEmpty().contains("原样") && outputs().isEmpty())
        val result = phone.build(row, hints, id) { _, _, _ -> shirt(Color.rgb(145, 146, 149)).readBytes() }
        check(result.lib("template") == "long-sleeve" && result.lib("color") == "#919295")
    }

    @Test fun lightFleeceRetainsTrimButtonsAndPocketsWithoutBackgroundClutter() {
        fun coat(redrawn: Boolean, lowered: Boolean = false): File {
            val file = File.createTempFile("coat-", ".png", photos)
            fixtures.add(file)
            val image = Bitmap.createBitmap(384, 216, Bitmap.Config.ARGB_8888)
            val paint = Paint()
            Canvas(image).apply {
                if (!redrawn) {
                    drawColor(Color.rgb(204, 198, 192))
                    paint.color = Color.DKGRAY
                    drawRect(30f, 0f, 114f, 13f, paint)
                }
                paint.color = if (redrawn) Color.rgb(190, 191, 192) else Color.rgb(188, 189, 190)
                if (lowered) {
                    drawRect(92f, 50f, 112f, 187f, paint)
                    drawRect(272f, 50f, 292f, 187f, paint)
                } else drawRect(1f, 50f, 383f, 108f, paint)
                drawRect(102f, 38f, 282f, 200f, paint)
                paint.color = Color.rgb(208, 141, 186)
                drawRect(189f, 38f, 195f, 200f, paint)
                paint.color = Color.rgb(239, 219, 187)
                for (left in listOf(118f, 224f)) drawRect(left, 133f, left + 42, 178f, paint)
                paint.color = Color.BLACK
                for (y in 60..180 step 40) drawCircle(192f, y.toFloat(), 4f, paint)
            }
            file.outputStream().use { check(image.compress(Bitmap.CompressFormat.PNG, 100, it)) }
            image.recycle()
            return file
        }
        val row = JSONObject().put("photo", coat(false).path)
        val hints = JSONObject().put("template", "long-sleeve")
        val spread = runCatching { phone.build(row, hints, id) { _, _, _ -> coat(true).readBytes() } }
        check(spread.exceptionOrNull()?.message?.contains("横向摊开") == true && outputs().isEmpty())
        val model = phone.build(row, hints, id) { _, bytes, _ ->
            val source = BitmapFactory.decodeByteArray(bytes, 0, bytes.size)
            check(source.width == 386 && source.height == 166 && source.getPixel(8, 30) == Color.rgb(188, 189, 190))
            source.recycle()
            coat(true, lowered = true).readBytes()
        }
        val front = read(model, "front")
        check(front.width == 204 && front.height == 166 && model.lib("color") == "#bebfc0")
        check(front.getPixel(6, 140) == Color.rgb(190, 191, 192) && front.getPixel(197, 140) == Color.rgb(190, 191, 192))
        check(front.getPixel(102, 24) == Color.BLACK && front.getPixel(102, 40) == Color.rgb(208, 141, 186))
        for (x in listOf(49, 155)) check(front.getPixel(x, 120) == Color.rgb(239, 219, 187))
        // PhoneCaptures marks the version local when admitting it to the wardrobe.
        check(row.put("modelVersion", model.put("phone", true)).wardrobeImage() == model.lib("front"))
        front.recycle()
    }

    @Test fun invalidEditDoesNotLeavePartialTexturesOrOverwriteEarlierResults() {
        val row = JSONObject().put("category", "下装").put("name", "夏季短裤")
            .put("photo", shirt(Color.RED).path).put("back", shirt(Color.GREEN).path)
        val hints = JSONObject().put("template", "../../invalid")
        val initial = phone.build(row, hints, id, redraw = null)
        check(initial.getString("template") == "shorts")
        val previous = outputs().associateWith { it.readBytes() }
        val restored = shirt(Color.rgb(247, 8, 12)).readBytes()
        for (bad in listOf(byteArrayOf(1, 2, 3), restored.copyOf(restored.size - 12),
            restored.copyOf().apply { this[lastIndex] = 0 })) {
            val failure = runCatching {
                phone.build(row, hints, id) { side, _, _ -> if (side == "back") bad else restored }
            }
            check(failure.isFailure && outputs().toSet() == previous.keys)
            check(previous.all { (file, bytes) -> bytes.contentEquals(file.readBytes()) })
        }
    }

    @Test fun previewRotatesDownsamplesAndRemovesMetadata() {
        val file = File.createTempFile("orientation-", ".jpg", photos)
        fixtures.add(file)
        val raw = Bitmap.createBitmap(2048, 1024, Bitmap.Config.ARGB_8888)
        file.outputStream().use { check(raw.compress(Bitmap.CompressFormat.JPEG, 90, it)) }
        raw.recycle()
        ExifInterface(file).apply {
            setAttribute(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_ROTATE_90.toString())
            setAttribute(ExifInterface.TAG_ARTIST, "private")
            saveAttributes()
        }
        val bytes = phone.preview(file.path)
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        check(bounds.outMimeType == "image/jpeg" && bounds.outWidth < bounds.outHeight && bounds.outHeight <= 1080)
        val exif = ExifInterface(bytes.inputStream())
        check(exif.rotationDegrees == 0 && exif.getAttribute(ExifInterface.TAG_ARTIST) == null)
    }

    @Test fun readsOnlyDirectPhotosAndCachedMedia() {
        val file = shirt(Color.BLUE)
        val outside = File.createTempFile("private-", ".png", context.filesDir)
        fixtures.add(outside)
        file.copyTo(outside, overwrite = true)
        val path = "/api/media/$id/preview"
        for (invalid in listOf(outside.path, File(photos, "../${outside.name}").path, path,
            "/api/models/$id/texture/$id/front", "/assets/samples/garments/sample-garment-dress-floral.png")) {
            check(runCatching { phone.preview(invalid) }.isFailure)
        }
        val cache = SyncMedia(context).file(path)
        assumeTrue(SyncStore(context).cacheFile(path) == cache)
        check(requireNotNull(cache.parentFile).mkdirs())
        try {
            file.copyTo(cache)
            check(phone.preview(path).isNotEmpty())
            check(runCatching { phone.preview(cache.absolutePath) }.isFailure)
        } finally {
            cache.delete()
            cache.parentFile?.delete()
        }
    }
}
