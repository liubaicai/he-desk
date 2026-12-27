package cn.he.desk

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.view.TextureView
import android.view.View
import android.view.ViewGroup
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import org.json.JSONObject
import org.junit.After
import org.junit.Rule
import org.junit.Test
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

class StageTextureTest {
    @get:Rule val screen = createAndroidComposeRule<MainActivity>()
    private val files = mutableListOf<File>()

    @After fun cleanup() = files.forEach { it.delete() }

    private fun save(image: Bitmap): String {
        val file = File.createTempFile("stage-", ".png", screen.activity.filesDir)
        files.add(file)
        file.outputStream().use { check(image.compress(Bitmap.CompressFormat.PNG, 100, it)) }
        image.recycle()
        return file.absolutePath
    }

    private fun swatch(color: Int) = save(Bitmap.createBitmap(64,64,Bitmap.Config.ARGB_8888).apply { eraseColor(color) })

    private fun studio(back: Boolean): String {
        val image = Bitmap.createBitmap(256,256,Bitmap.Config.ARGB_8888)
        val canvas = Canvas(image)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        // Front cuffs separated from the hem, back touching the body.
        paint.color = if (back) Color.CYAN else Color.MAGENTA
        for (sign in listOf(-1f,1f)) {
            canvas.save()
            canvas.translate(128f,0f)
            canvas.scale(sign,1f)
            canvas.drawPath(Path().apply {
                moveTo(42f,65f); lineTo(79f,82f); lineTo(117f,202f)
                lineTo(if (back) 56f else 80f,212f); lineTo(50f,122f); close()
            }, paint)
            canvas.restore()
        }
        paint.color = if (back) Color.BLUE else Color.RED
        canvas.drawPath(Path().apply {
            moveTo(96f,44f); lineTo(160f,44f); lineTo(164f,64f); lineTo(184f,74f)
            lineTo(196f,214f); lineTo(60f,214f); lineTo(72f,74f); lineTo(92f,64f); close()
        }, paint)
        return save(image)
    }

    // A red fallback must never turn either opaque photo red.
    private fun garment(template: String) = JSONObject().put("template", template).put("color", "#ff0000")
        .put("texture", true).put("front", swatch(Color.BLUE)).put("back", swatch(Color.GREEN))

    @Test fun oldTexturesAreCorrectedInMemoryAndSeamsMeetTheMirroredBack() {
        fun cloth(v: Int) = Bitmap.createBitmap(1024,512,Bitmap.Config.ARGB_8888).apply { eraseColor(Color.rgb(v,v,v)) }
        val front = cloth(175); val back = cloth(155)
        val aligned = calibratedBack(front,back)
        check(Color.red(aligned.getPixel(0,0)) == 175 && Color.red(back.getPixel(0,0)) == 155)
        back.setPixel(1023-262,2,Color.BLUE)
        front.setPixel(6,3,Color.argb(100,175,175,175))
        softenFabricSeams(front,back)
        check(Color.alpha(front.getPixel(6,3)) == 100 && Color.red(back.getPixel(1017,3)) == 155)
        for (x in listOf(6,249,262,761,774,1017)) {
            check(Color.red(front.getPixel(x,0)) == 165 && Color.red(back.getPixel(1023-x,0)) == 165)
        }
        check(back.getPixel(1023-262,2) == Color.BLUE && Color.red(front.getPixel(262,2)) == 175)
        check(Color.red(front.getPixel(512,0)) == 175 && Color.red(back.getPixel(512,0)) == 155)
        front.recycle(); back.recycle(); aligned.recycle()
    }

    @Test fun embeddedMimeTypesAreReadableWithoutJsonUnescaping() {
        val context = screen.activity.applicationContext
        val manifest = JSONObject(resourceBytes(context, STAGE_DIR + "manifest.json").decodeToString())
        val item = stageOutfit(manifest, listOf(JSONObject().put("modelVersion", garment("short-sleeve")))).single()
        val source = resourceBytes(context, STAGE_DIR + item.spec.getString("file"))
        val glb = StageGarment(source).build(context, item) { error("Missing swatch") }
        val size = ByteBuffer.wrap(glb).order(ByteOrder.LITTLE_ENDIAN).getInt(12)
        val header = String(glb, 20, size, Charsets.UTF_8)
        check("image/png" in header && "image/jpeg" in header && "image\\/" !in header)
    }

    private fun View.textureView(): TextureView? {
        if (this is TextureView) return this
        if (this is ViewGroup) for (i in 0 until childCount) {
            getChildAt(i).textureView()?.let { return it }
        }
        return null
    }

    private fun mount(coat: JSONObject): (Int) -> Unit {
        val clothes = listOf(coat)
        val angle = mutableIntStateOf(0)
        val activity = screen.activity
        screen.runOnIdle {
            activity.setContentView(ComposeView(activity).apply {
                setContent { WithStageSession { BabyStage(clothes, angle = angle.intValue, isolated = true) } }
            })
        }
        return { next -> screen.runOnIdle { angle.intValue = next } }
    }

    @Test fun innerSleeveShadowsStayInsideAndLightingIsEvenThroughATurn() {
        // A neutral coat with a dark fold along each armpit, never on the outer arm.
        val shirt = save(Bitmap.createBitmap(512,512,Bitmap.Config.ARGB_8888).apply {
            val c = Canvas(this)
            val p = Paint().apply { color = Color.rgb(162,162,162) }
            c.drawRect(130f,40f,382f,480f,p)
            c.drawRect(32f,90f,480f,150f,p)
            c.drawRect(32f,90f,112f,460f,p)
            c.drawRect(400f,90f,480f,460f,p)
            p.color = Color.rgb(38,38,38)
            c.drawRect(96f,170f,112f,410f,p)
            c.drawRect(400f,170f,416f,410f,p)
        })
        val turn = mount(JSONObject().put("template","puffer").put("texture",true)
            .put("front",shirt).put("back",shirt))
        val activity = screen.activity
        val levels = mutableListOf<Int>()
        var previous = IntArray(256*512)
        var worstStripe = 0.0
        for (angle in 0 until 360 step 15) {
            turn(angle)
            val pixels = IntArray(previous.size)
            screen.waitUntil(timeoutMillis = 15_000) {
                val frame = screen.runOnUiThread { activity.window.decorView.textureView()?.getBitmap(256,512) }
                    ?: return@waitUntil false
                frame.getPixels(pixels,0,256,0,0,256,512); frame.recycle()
                // Wait for a changed silhouette on the renderer thread, not just a recomposition.
                pixels.indices.count { (pixels[it] xor previous[it]) < 0 } > 45 &&
                    pixels.count { Color.alpha(it) > 220 } > 600
            }
            previous = pixels
            val values = pixels.filter { Color.alpha(it) > 220 }.map { Color.green(it) }.sorted()
            levels.add(values[values.size/2])
            if (angle%180 == 90) worstStripe = maxOf(worstStripe,values.count { it < 80 }.toDouble()/values.size)
        }
        check(worstStripe < .02) { "Dark inner edge visible on outer arm: $worstStripe" }
        check(levels.max()-levels.min() <= 12) { "Rotation changed grey coat brightness: $levels" }
    }

    // Offset cutouts with different waist heights, leg gaps and uneven cuffs.
    private fun pantsPhoto(back: Boolean): String {
        val image = Bitmap.createBitmap(640,800,Bitmap.Config.ARGB_8888)
        val c = Canvas(image)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)
        val waist = if (back) 95f else 42f
        val crotch = if (back) 335f else 302f
        val mid = if (back) 300f else 346f
        val gap = if (back) 64f else 34f
        val cut = Path().apply {
            moveTo(mid-132,waist); lineTo(mid+132,waist); lineTo(mid+173,crotch)
            lineTo(mid+178,743f); lineTo(mid+gap,743f); lineTo(mid,crotch)
            lineTo(mid-gap,723f); lineTo(mid-170,723f); lineTo(mid-165,crotch); close()
        }
        c.clipPath(cut)
        c.drawColor(if (back) Color.BLUE else Color.RED)
        paint.color = if (back) Color.CYAN else Color.MAGENTA
        c.drawRect(0f,crotch,mid,800f,paint)
        paint.color = Color.WHITE
        c.drawRect(0f,waist,640f,waist+24f,paint)
        c.drawRect(0f,690f,640f,750f,paint)
        return save(image)
    }

    @Test fun trouserLegsWrapWithoutSamplingPaddingOrCrotchGap() {
        val turn = mount(JSONObject().put("template","trousers").put("texture",true)
            .put("color","#00ff00").put("front",pantsPhoto(false)).put("back",pantsPhoto(true)))
        val activity = screen.activity
        var previous = IntArray(256*512)
        for (angle in listOf(0,35,90,180,270)) {
            turn(angle)
            val pixels = IntArray(previous.size)
            screen.waitUntil(timeoutMillis = 20_000) {
                val frame = screen.runOnUiThread { activity.window.decorView.textureView()?.getBitmap(256,512) }
                    ?: return@waitUntil false
                frame.getPixels(pixels,0,256,0,0,256,512); frame.recycle()
                pixels.indices.count { (pixels[it] xor previous[it]) < 0 } > 100 && pixels.count { Color.alpha(it)>220 } > 1500
            }
            previous = pixels
            var area = 0; var bare = 0; var marked = 0; var wrong = 0
            var waist = 0; var cuffs = 0
            val top = pixels.indexOfFirst { Color.alpha(it)>220 }/256
            val bottom = pixels.indexOfLast { Color.alpha(it)>220 }/256
            for ((i,p) in pixels.withIndex()) if (Color.alpha(p)>220) {
                val r = Color.red(p); val g = Color.green(p); val b = Color.blue(p)
                area++
                if (g > maxOf(r,b)+40) bare++
                if (minOf(r,g,b)>150) {
                    if (i/256 < top+(bottom-top)/10) waist++
                    if (i/256 > bottom-(bottom-top)/10) cuffs++
                }
                if ((angle == 0 && minOf(r,b)>g+40) || (angle == 180 && minOf(g,b)>r+40)) {
                    marked++
                    if (i%256 >= 128) wrong++
                }
            }
            check(bare < area*.01) { "Exposed fallback at $angle: $bare/$area" }
            check(minOf(waist,cuffs) > area*.01) { "Missing waistband or cuffs at $angle: $waist, $cuffs" }
            if (angle == 0 || angle == 180) check(marked > area*.12 && wrong < marked*.05)
        }
    }

    @Test fun filamentWrapsHangingSleevesAroundBothSides() {
        val turn = mount(JSONObject().put("template","puffer").put("color","#00ff00")
            .put("texture",true).put("front",studio(false)).put("back",studio(true)))
        val activity = screen.activity
        val pixels = IntArray(192*192)
        for (angle in listOf(0,90,180,-90)) {
            turn(angle)
            screen.waitUntil(timeoutMillis = 20_000) {
                val frame = screen.runOnUiThread {
                    activity.window.decorView.textureView()?.getBitmap(192,192)
                } ?: return@waitUntil false
                frame.getPixels(pixels,0,192,0,0,192,192); frame.recycle()
                var area = 0; var bare = 0; var magenta = 0; var cyan = 0; var red = 0; var blue = 0
                for (p in pixels) if (Color.alpha(p) > 180) {
                    val r = Color.red(p); val g = Color.green(p); val b = Color.blue(p)
                    area++
                    if (g > maxOf(r,b)+40) bare++
                    if (minOf(r,b) > g+40) magenta++
                    if (minOf(g,b) > r+40) cyan++
                    if (r > maxOf(g,b)+40) red++
                    if (b > maxOf(r,g)+40) blue++
                }
                area > 300 && bare < area*.01 && when (angle) {
                    0 -> red > area*.25 && magenta > area*.08
                    180 -> blue > area*.25 && cyan > area*.08
                    else -> minOf(magenta,cyan) > area*.05
                }
            }
        }
    }

    @Test fun filamentShowsBlueFrontAndGreenBackInsteadOfRedFallback() {
        val turn = mount(garment("puffer"))
        val activity = screen.activity
        // Sample the actual GPU surface, not the JPEG or a sibling preview image.
        fun expectSide(blue: Boolean) {
            screen.waitUntil(timeoutMillis = 20_000) {
                val frame = screen.runOnUiThread {
                    activity.window.decorView.textureView()?.getBitmap(96, 96)
                } ?: return@waitUntil false
                val pixels = IntArray(96 * 96)
                frame.getPixels(pixels, 0, 96, 0, 0, 96, 96)
                frame.recycle()
                pixels.count { pixel ->
                    val expected = if (blue) Color.blue(pixel) else Color.green(pixel)
                    val opposite = if (blue) Color.green(pixel) else Color.blue(pixel)
                    Color.alpha(pixel) > 180 && expected > maxOf(opposite, Color.red(pixel)) + 30
                } > 100
            }
        }
        expectSide(blue = true)
        turn(180)
        expectSide(blue = false)
    }
}
