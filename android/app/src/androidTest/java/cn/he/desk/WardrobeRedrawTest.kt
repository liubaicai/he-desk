package cn.he.desk

import android.graphics.Bitmap
import android.graphics.Color
import androidx.test.platform.app.InstrumentationRegistry
import coil.size.Size
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Test
import java.io.File

class WardrobeRedrawTest {
    @Test fun wardrobeTracksTheActiveVersionAndKeepsTheInputPhoto() {
        val g = JSONObject().put("id", "coat").put("photo", "original.jpg")
        check(g.wardrobeImage() == "original.jpg")
        val v = JSONObject().put("id", "v1").put("available", true)
        g.put("modelVersion", v)
        check(g.wardrobeImage() == "original.jpg")
        v.put("texture", true)
        check(g.wardrobeImage() == "/api/models/coat/texture/v1/front")
        v.put("id", "v2")
        check(g.wardrobeImage(true) == "/api/models/coat/texture/v2/back")
        v.put("phone", true).put("front", "/private/phone-front.png")
        check(g.wardrobeImage() == "/private/phone-front.png")
        check(g.lib("photo") == "original.jpg")
        v.put("available", false)
        check(g.wardrobeImage() == "original.jpg")
    }

    @Test fun onlyLegacyTexturePairsUseTheFrontForDisplay() {
        val v = JSONObject().put("id", "v1").put("available", true).put("texture", true)
        val g = JSONObject().put("id", "coat").put("modelVersion", v).put("photo", "camera.jpg").put("back", "back.jpg")
        fun reference() = v.backColorReference(g.wardrobeImage(), g.wardrobeImage(true))
        check(reference() == "/api/models/coat/texture/v1/front")
        val media = SyncMedia(InstrumentationRegistry.getInstrumentation().targetContext)
        val front = media.file(g.wardrobeImage()).absolutePath
        val back = media.file(g.wardrobeImage(true)).absolutePath
        check(v.backColorReference(front, back) == front)
        check(v.backColorReference(front, back.replace("/v1/", "/v2/")) == null)
        v.put("phone", true).put("front", "/private/phone-front.png").put("back", "/private/phone-back.png")
        check(reference() == v.lib("front"))
        check(v.backColorReference(g.lib("photo"), g.lib("back")) == null)
        v.put("available", false)
        check(reference() == null)
        v.put("available", true).put("texture", false)
        check(!v.needsFabricCalibration())
        v.put("texture", true).put("fabricCalibrated", true)
        check(reference() == null)
        v.put("fabricCalibrated", false).put("fabricMatch", "different")
        check(reference() == null)
        v.put("fabricMatch", "unknown").put("inferBack", true)
        check(reference() == null)
        v.put("enhanced", JSONArray().put("image"))
        check(reference() == v.lib("front"))
    }

    @Test fun legacyBackCorrectionKeepsOriginalsAndSkipsAlreadyAlignedPixels() = runBlocking {
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val file = File.createTempFile("fabric-front-", ".png", context.cacheDir)
        val front = Bitmap.createBitmap(40, 40, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.rgb(164, 164, 164)) }
        val back = Bitmap.createBitmap(40, 40, Bitmap.Config.ARGB_8888).apply { eraseColor(Color.rgb(148, 148, 148)) }
        try {
            file.outputStream().use { check(front.compress(Bitmap.CompressFormat.PNG, 100, it)) }
            val transform = BackTextureColor(file)
            val copy = transform.transform(back, Size(160, 160))
            check(copy !== back && copy.sameAs(front))
            check(back.getPixel(10, 10) == Color.rgb(148, 148, 148))
            check(transform.transform(copy, Size.ORIGINAL) === copy)
            check(transform.transform(back, Size.ORIGINAL).sameAs(copy))
            copy.recycle()
        } finally {
            front.recycle()
            back.recycle()
            file.delete()
        }
    }

    @Test fun displayCopyPreservesPartialAlphaAndGreyFabric() = runBlocking {
        val src = Bitmap.createBitmap(40, 40, Bitmap.Config.ARGB_8888)
        for (y in 5..34) for (x in 5..34) src.setPixel(x, y, Color.LTGRAY)
        src.setPixel(6, 6, Color.argb(70, 215, 140, 183))
        src.setPixel(8, 8, Color.TRANSPARENT)
        val result = WardrobePhoto(false, true).transform(src, Size.ORIGINAL)
        check(result.width == 30 && Color.alpha(result.getPixel(1, 1)) == 70)
        check(Color.alpha(result.getPixel(3, 3)) == 0 && result.getPixel(15, 15) == Color.LTGRAY)
        result.recycle()
        src.recycle()
    }

    @Test fun automaticRedrawRequiresBothProvidersAndCorrectAuthorization() {
        for (vision in listOf(false, true)) for (image in listOf(false, true)) for (intake in listOf(false, true)) {
            val flags = JSONObject().put("vision", vision).put("image", image).put("intake", intake && vision)
            for (saved in listOf(false, true)) {
                val phone = GarmentBuild(flags, phone = true, inventory = saved)
                val family = GarmentBuild(flags, phone = false, inventory = saved)
                check(phone.redraw == (vision && intake && image))
                check(phone.mode == if (phone.redraw) "both" else "build")
                check(family.redraw == (vision && image))
                check(family.mode == if (vision && intake && !saved) "both" else "build")
            }
        }
    }
}
