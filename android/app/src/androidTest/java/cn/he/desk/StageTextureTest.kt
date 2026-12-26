package cn.he.desk

import android.graphics.Bitmap
import android.graphics.Color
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

    private fun swatch(color: Int): String {
        val file = File.createTempFile("stage-", ".png", screen.activity.filesDir)
        files.add(file)
        val image = Bitmap.createBitmap(64, 64, Bitmap.Config.ARGB_8888)
        image.eraseColor(color)
        file.outputStream().use { check(image.compress(Bitmap.CompressFormat.PNG, 100, it)) }
        image.recycle()
        return file.absolutePath
    }

    // A red fallback must never turn either opaque photo red.
    private fun garment(template: String) = JSONObject().put("template", template).put("color", "#ff0000")
        .put("texture", true).put("front", swatch(Color.BLUE)).put("back", swatch(Color.GREEN))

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

    @Test fun filamentShowsBlueFrontAndGreenBackInsteadOfRedFallback() {
        val clothes = listOf(garment("puffer"))
        val angle = mutableIntStateOf(0)
        val activity = screen.activity
        screen.runOnIdle {
            activity.setContentView(ComposeView(activity).apply {
                setContent { WithStageSession { BabyStage(clothes, angle = angle.intValue, isolated = true) } }
            })
        }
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
        screen.runOnIdle { angle.intValue = 180 }
        expectSide(blue = false)
    }
}
