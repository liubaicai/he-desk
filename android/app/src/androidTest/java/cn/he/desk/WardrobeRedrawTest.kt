package cn.he.desk

import android.graphics.Bitmap
import android.graphics.Color
import coil.size.Size
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Test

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
