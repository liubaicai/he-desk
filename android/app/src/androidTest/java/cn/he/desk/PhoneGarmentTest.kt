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
        val model = phone.build(row, JSONObject().put("color", "蓝色"), id) { side, bytes ->
            calls.add(side)
            val image = requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size))
            check(image.hasAlpha() && image.getPixel(0, 0) == 0 && image.width < 160)
            image.recycle()
            bytes
        }
        check(calls == listOf("front") && model.getBoolean("inferBack"))
        check(model.getString("id") == id && model.getString("category") == "上装")
        check(model.getString("template") == "short-sleeve" && model.getString("color") == "#0000ff")
        check(model.getBoolean("texture") && model.getBoolean("available"))
        val front = read(model, "front")
        val back = read(model, "back")
        check(front.getPixel(front.width / 2, front.height / 2) == Color.WHITE)
        check(back.getPixel(back.width / 2, back.height / 2) == Color.BLUE)
        front.recycle(); back.recycle()
        check(input.contentEquals(original.readBytes()) && outputs().size == 2)

        val manifest = JSONObject(resourceBytes(context, STAGE_DIR + "manifest.json").decodeToString())
        val item = stageOutfit(manifest, listOf(row.put("modelVersion", model))).single()
        val glb = resourceBytes(context, STAGE_DIR + item.spec.getString("file"))
        var missing = false
        val result = StageGarment(glb).build(context, item) { missing = true }
        check(!missing && result.size > glb.size)
    }

    @Test fun bothPhotosUseManifestChoiceAndPreserveMaskOnOpaqueEdits() {
        val row = JSONObject().put("photo", shirt(Color.RED, false).path).put("back", shirt(Color.BLUE, false).path)
        val hints = JSONObject().put("category", "连体衣").put("template", "long-dress").put("color", "#AabbCC")
        check("long-dress" in phone.templates() && "连体衣" in phone.templates())
        val calls = mutableListOf<String>()
        val model = phone.build(row, hints, id) { side, bytes ->
            calls.add(side)
            val image = requireNotNull(BitmapFactory.decodeByteArray(bytes, 0, bytes.size))
            val color = if (side == "front") Color.RED else Color.BLUE
            check(image.getPixel(image.width / 2, image.height / 2) == color)
            image.recycle()
            val edit = Bitmap.createBitmap(80, 80, Bitmap.Config.ARGB_8888)
            edit.eraseColor(if (side == "front") Color.GREEN else Color.YELLOW)
            ByteArrayOutputStream().use {
                check(edit.compress(Bitmap.CompressFormat.PNG, 100, it))
                edit.recycle()
                it.toByteArray()
            }
        }
        check(calls == listOf("front", "back") && !model.getBoolean("inferBack"))
        check(model.getString("template") == "long-dress" && model.getString("color") == "#aabbcc")
        val front = read(model, "front"); val back = read(model, "back")
        check(front.getPixel(50, 50) == Color.GREEN && back.getPixel(50, 50) == Color.YELLOW)
        front.recycle(); back.recycle()
    }

    @Test fun invalidEditDoesNotLeavePartialTexturesOrOverwriteEarlierResults() {
        val row = JSONObject().put("category", "下装").put("name", "夏季短裤")
            .put("photo", shirt(Color.RED).path).put("back", shirt(Color.GREEN).path)
        val hints = JSONObject().put("template", "../../invalid")
        val initial = phone.build(row, hints, id, null)
        check(initial.getString("template") == "shorts")
        val previous = outputs().associateWith { it.readBytes() }
        for (bad in listOf(byteArrayOf(1, 2, 3), previous.values.first().let { it.copyOf(it.size - 12) })) {
            val failure = runCatching {
                phone.build(row, hints, id) { side, bytes -> if (side == "back") bad else bytes }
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
