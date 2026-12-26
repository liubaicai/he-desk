package cn.he.desk

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.runBlocking
import okio.buffer
import okio.source
import org.json.JSONArray
import org.json.JSONObject
import org.junit.*
import org.junit.rules.ExternalResource
import org.junit.rules.RuleChain
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit

/** Dedicated blank emulator only. Family fixture uses the same in-memory server as HouseTest. */
class PhoneCaptureTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val prefs = context.getSharedPreferences("desk", 0)
    private val store = SyncStore(context)
    private val ai = PhoneAiSettings(context)
    private val screen = createAndroidComposeRule<MainActivity>()
    private val isolated = object : ExternalResource() {
        override fun before() {
            Assume.assumeTrue(InstrumentationRegistry.getArguments().getString("phoneIsolated") == "true")
            check(store.pending() == 0 && store.rows("garments").isEmpty() && store.rows("drafts").isEmpty())
            check(!ai.status().optBoolean("vision") && !ai.status().optBoolean("image"))
            check(prefs.edit().putString("lan", "").putString("remote", "").putBoolean("background", false)
                .putBoolean("starterSeeded", true).putBoolean("wifiOnly", true).commit())
        }
        override fun after() { store.resetLocal() }
    }
    @get:Rule val rules = RuleChain.outerRule(isolated).around(screen)

    private fun draft(): JSONObject {
        val file = File.createTempFile("shirt-", ".jpg", File(context.filesDir, "photos").apply { mkdirs() })
        val image = Bitmap.createBitmap(320, 320, Bitmap.Config.ARGB_8888)
        Canvas(image).apply {
            drawColor(Color.WHITE)
            val paint = Paint().apply { color = Color.BLUE }
            drawRect(30f, 40f, 290f, 120f, paint)
            drawRect(80f, 40f, 240f, 290f, paint)
        }
        file.outputStream().use { check(image.compress(Bitmap.CompressFormat.JPEG, 95, it)) }
        image.recycle()
        val row = JSONObject().put("id", newCaptureId()).put("kind", "garments").put("childId", "home")
            .put("photo", file.path).put("androidCaptureId", newCaptureId()).put("updated", LibraryRules.today())
        store.save("drafts", row)
        return store.rows("drafts").first { it.libId == row.libId }
    }
    private fun service(port: Int) = JSONObject().put("enabled", true).put("intake", true).put("model", "shirt")
        .put("format", "openai").put("baseURL", "http://127.0.0.1:$port/v1").put("apiKey", "only-local-test")
    private fun click(text: String) {
        screen.waitUntil(15000) { screen.onAllNodesWithText(text).fetchSemanticsNodes().isNotEmpty() }
        screen.onNodeWithText(text).performScrollTo().performClick()
    }
    private fun family() = check(prefs.edit().putString("lan", "http://127.0.0.1:23874").commit())

    @Test fun directVisionReviewAndAdmission() {
        val row = draft()
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            server.soTimeout = 20000
            ai.save(JSONObject().put("vision", service(server.localPort)))
            val received = FutureTask {
                server.accept().use { socket ->
                    socket.soTimeout = 5000
                    val source = socket.getInputStream().source().buffer()
                    check(source.readUtf8LineStrict().startsWith("POST /v1/chat/completions "))
                    val lines = generateSequence { source.readUtf8LineStrict() }.takeWhile { it.isNotEmpty() }.toList()
                    check("Authorization: Bearer only-local-test" in lines)
                    val body = source.readUtf8(lines.first { it.startsWith("Content-Length:") }.substringAfter(": ").toLong())
                    val fields = JSONObject().put("name", "蓝色短袖").put("category", "上装").put("template", "short-sleeve").put("photo", "invalid")
                    val answer = JSONObject().put("choices", JSONArray().put(JSONObject().put("message", JSONObject().put("content", fields.toString()))))
                    socket.getOutputStream().write("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n$answer".encodeToByteArray())
                    body
                }
            }
            Thread(received).start()
            screen.runOnIdle { screen.activity.desk.apply { refresh(); openCapture(this, "garments", row.libId) } }
            click("立即识别并生成 3D")
            screen.waitForIdle()
            check(store.rows(phoneJobs).isNotEmpty()) { screen.onRoot().printToString(maxDepth = 4) }
            screen.waitUntil(8000) { received.isDone || store.rows(phoneJobs).first().lib("status") == "failed" }
            check(received.isDone) { store.rows(phoneJobs).toString() }
            val payload = received.get(20, TimeUnit.SECONDS).replace("\\/", "/")
            check("data:image/jpeg;base64," in payload && row.lib("photo") !in payload && "only-local-test" !in payload)
            screen.waitUntil(15000) { store.rows(phoneJobs).firstOrNull()?.lib("status") == "needs_review" }
            val job = store.rows(phoneJobs).single()
            check(!job.getJSONObject("suggestions").has("photo") && !job.toString().contains("only-local-test"))
            click("去确认 ›")
            click("查看 3D 并确认入库")
            click("使用建议并继续核对")
            click("入库时启用此贴图")
            click("✓  确认保存")
            screen.onNodeWithText("确认入库").performClick()
            screen.waitUntil(10000) { store.rows("garments").isNotEmpty() }
            val item = store.rows("garments").single()
            check(item.libName == "蓝色短袖" && item.lib("photo") == row.lib("photo"))
            val model = item.getJSONObject("modelVersion")
            check(model.libId == job.libId && model.optBoolean("inferBack"))
            check(store.cacheFile(model.lib("front")).isFile && store.cacheFile(model.lib("back")).isFile)
            check(store.rows("drafts").isEmpty() && store.rows(captureQueue).isEmpty())
            store.save("garments", item.put("notes", "本机改动"))
            check(!SyncDatabase.get(context).rows("garments").single().has("modelVersion"))
            family()
            val summary = runBlocking { store.sync() }
            check(store.pending() == 0) { "$summary ${store.conflicts()}" }
            val remote = store.rows("garments").single { it.libId == row.libId }
            check(remote.lib("photo").startsWith("/api/media/"))
            check(!store.request("/api/records").contains("phone-${job.libId}"))
        }
    }

    @Test fun oldFamilyJobUploadsAndSubmits() {
        val row = draft()
        family()
        runBlocking {
            val revision = JSONObject(store.request("/api/garment-ai/status")).getString("revision")
            store.save(captureQueue, JSONObject().put("id", row.libId).put("mode", "build").put("intent", newCaptureId())
                .put("inventory", false).put("stamp", row.lib("androidCaptureId")).put("expectedRev", 1).put("revision", revision))
            val summary = SyncStore(context).sync()
            check(store.pending() == 0 && store.rows(captureQueue).isEmpty()) { "$summary ${store.rows(captureQueue)} ${store.conflicts()}" }
            val job = store.rows(captureCache).single()
            check(job.lib("target") == row.libId && job.optBoolean("build"))
            val photo = store.rows("drafts").first { it.libId == row.libId }.lib("photo")
            check(photo.startsWith("/api/media/") && store.cacheFile(photo).isFile)
            val path = photo.removeSuffix("preview") + "source"
            val original = File(row.lib("photo")).readBytes()
            val cached = store.cacheFile(path)
            check(cached.canonicalFile.toPath().startsWith(File(context.filesDir, "sync-media/media").canonicalFile.toPath()))
            check(cached.name == "source" && cached.delete())
            check(store.download(path).readBytes().contentEquals(original))
        }
    }

    @Test fun inventoryVersionOnlyChangesOnApproval() {
        val draft = draft()
        val item = manualEntry(draft, false, "home").put("name", "短袖").put("category", "上装")
        store.admitPhoneEntry("garments", item, draft, null)
        fun version() = store.rows("garments").single().optJSONObject("modelVersion")?.libId
        fun build(): String {
            val job = store.enqueuePhoneCapture(item, true, "build", ai.status().lib("revision"))
            runBlocking { store.sync() }
            check(store.rows(phoneJobs).first { it.libId == job }.lib("status") == "needs_review")
            return job
        }
        val first = build()
        check(version() == null)
        store.phoneAction(first, "activate")
        check(version() == first)
        val second = build()
        check(version() == first)
        store.phoneAction(second, "keep")
        check(version() == first)
    }

    @Test fun noReplayAfterSettingsChangeOrInterruption() {
        val row = draft()
        ai.save(JSONObject().put("vision", service(1)))
        val revision = ai.status().lib("revision")
        val id = store.enqueuePhoneCapture(row, false, "both", revision)
        ai.save(JSONObject().put("vision", JSONObject().put("enabled", false)))
        fun job() = store.rows(phoneJobs).first { it.libId == id }
        runBlocking { store.sync() }
        check(job().lib("status") == "failed" && job().lib("step").contains("设置"))
        store.phoneAction(id, "cancel")
        val next = store.enqueuePhoneCapture(row, false, "build", ai.status().lib("revision"))
        fun latest() = store.rows(phoneJobs).first { it.libId == next }
        store.save(phoneJobs, latest().put("status", "running"))
        runBlocking { store.sync() }
        check(latest().lib("status") == "failed" && latest().lib("step").contains("中断"))
        store.phoneAction(next, "retry")
        runBlocking { store.sync() }
        check(latest().lib("status") == "needs_review" && job().lib("status") == "cancelled")
        store.save("drafts", row.put("photo", "changed"))
        check(!latest().phoneDetail(row).optBoolean("inputsCurrent"))
        check(runCatching { store.admitPhoneEntry("garments", manualEntry(row, false, "home"), row, next) }.isFailure)
        check(store.rows("garments").isEmpty())
    }
}
