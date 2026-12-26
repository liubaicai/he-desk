package cn.he.desk

import android.app.Activity
import android.app.Instrumentation
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.net.Uri
import android.provider.MediaStore
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.core.content.FileProvider
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.runBlocking
import okio.buffer
import okio.source
import org.json.JSONArray
import org.json.JSONObject
import org.junit.*
import org.junit.rules.ExternalResource
import org.junit.rules.RuleChain
import java.io.ByteArrayOutputStream
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.util.Base64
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

    private fun shirt(fabric: Int, restored: Boolean = false): ByteArray {
        val image = Bitmap.createBitmap(320, 320, Bitmap.Config.ARGB_8888)
        Canvas(image).apply {
            if (!restored) drawColor(Color.WHITE)
            val paint = Paint().apply { color = fabric }
            drawRect(30f, 40f, 290f, 120f, paint)
            drawRect(80f, 40f, 240f, 290f, paint)
        }
        val bytes = ByteArrayOutputStream()
        check(image.compress(if (restored) Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG, 95, bytes))
        image.recycle()
        return bytes.toByteArray()
    }
    private fun draft(fabric: Int = Color.BLUE): JSONObject {
        val file = File.createTempFile("shirt-", ".jpg", File(context.filesDir, "photos").apply { mkdirs() })
        file.writeBytes(shirt(fabric))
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

    private fun respond(server: ServerSocket, fields: JSONObject, fabric: Int?, cover: ByteArray? = null, retryCover: Boolean = false,
                        visionOnly: Boolean = false, back: Int? = null): FutureTask<List<String>> {
        server.soTimeout = 20000
        val vision = JSONObject().put("choices", JSONArray().put(JSONObject().put("message", JSONObject().put("content", fields.toString()))))
        val rendered = cover ?: fabric?.let { shirt(it, true) }
        fun image(bytes: ByteArray?) = if (bytes == null) JSONObject().put("error", "private server details") else
            JSONObject().put("data", JSONArray().put(JSONObject().put("b64_json", Base64.getEncoder().encodeToString(bytes))))
        val requests = FutureTask {
            listOfNotNull(if (retryCover) null else "chat/completions" to vision, if (visionOnly) null else "images/edits" to image(rendered),
                back?.let { "images/edits" to image(shirt(it, true)) }).map { (path, answer) ->
                server.accept().use { socket ->
                    socket.soTimeout = 5000
                    val source = socket.getInputStream().source().buffer()
                    check(source.readUtf8LineStrict().startsWith("POST /v1/$path "))
                    val lines = generateSequence { source.readUtf8LineStrict() }.takeWhile { it.isNotEmpty() }.toList()
                    check("Authorization: Bearer only-local-test" in lines)
                    val body = source.readUtf8(lines.first { it.startsWith("Content-Length:") }.substringAfter(": ").toLong())
                    socket.getOutputStream().write("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n$answer".encodeToByteArray())
                    body.replace("\\/", "/")
                }
            }
        }
        Thread(requests).start()
        return requests
    }

    private fun bookPhoto(restored: Boolean): ByteArray {
        val image = Bitmap.createBitmap(256, 320, Bitmap.Config.ARGB_8888)
        Canvas(image).apply {
            drawColor(Color.LTGRAY)
            val paint = Paint().apply { color = Color.rgb(50, 107, 160) }
            val edge = if (restored) 0f else 13f
            drawRect(edge, edge, 256f-edge, 320f-edge, paint)
            paint.color = Color.YELLOW
            drawCircle(130f, 177f, 55f, paint)
            paint.color = Color.WHITE; paint.textSize = 27f
            drawText("月亮小船", 70f, 65f, paint)
        }
        val bytes = ByteArrayOutputStream()
        check(image.compress(Bitmap.CompressFormat.JPEG, 95, bytes)); image.recycle()
        return bytes.toByteArray()
    }
    private fun bookDraft(): JSONObject {
        val photo = File.createTempFile("book-", ".jpg", File(context.filesDir, "photos").apply { mkdirs() })
        photo.writeBytes(bookPhoto(false))
        val row = JSONObject().put("id", newCaptureId()).put("kind", "books").put("photo", photo.path)
            .put("androidCaptureId", newCaptureId()).put("updated", LibraryRules.today())
        store.save("drafts", row)
        return store.rows("drafts").single()
    }
    private fun reviewBook(original: Boolean) {
        val row = bookDraft()
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            ai.save(JSONObject().put("vision", service(server.localPort).put("intake", false)).put("image", service(server.localPort)))
            val fields = JSONObject().put("name", "月亮小船").put("author", "小鲸").put("notes", "never-send").put("toc", "private-toc")
            val received = respond(server, fields, null, bookPhoto(true))
            screen.runOnIdle { screen.activity.desk.apply { refresh(); openCapture(this, "books", row.libId) } }
            screen.onNodeWithText("拍好后自动识别书目并重绘封面").assertDoesNotExist()
            click("识别书目并重绘封面")
            screen.waitForIdle()
            check(store.rows(phoneJobs).isNotEmpty()) { screen.onRoot().printToString(maxDepth = 6) }
            screen.waitUntil(12000) { received.isDone || store.rows(phoneJobs).single().lib("status") == "failed" }
            check(received.isDone) { store.rows(phoneJobs).single().lib("step") }
            val (vision, image) = received.get(20, TimeUnit.SECONDS)
            check("书目信息" in vision && "月亮小船" in image && "private-toc" !in image && "never-send" !in image)
            screen.waitUntil(10000) { store.rows(phoneJobs).single().lib("status") in setOf("needs_review", "failed") }
            val job = store.rows(phoneJobs).single()
            check(job.lib("coverStatus") == "redrawn") { job.lib("step") }
            check(store.rows("drafts").single().lib("photo") == row.lib("photo"))
            click("去确认 ›"); click("对照封面并确认书目"); click("使用建议并继续核对")
            screen.onNodeWithText("上架使用重绘封面").assertExists()
            if (original) { click("改用实拍封面"); screen.onNodeWithText("上架使用实拍封面").assertExists() }
            click("确认加入书架"); screen.onNodeWithText("确认入库").performClick()
            screen.waitUntil(10000) { store.rows("books").any { it.libId == row.libId } }
            val book = store.rows("books").first { it.libId == row.libId }
            val selected = if (original) row.lib("photo") else job.lib("cover")
            check(book.libName == "月亮小船" && book.lib("photo") == selected && File(selected).isFile && !book.has("notes"))
            check(store.rows("drafts").isEmpty() && store.rows(phoneJobs).single().lib("status") == "succeeded")
            if (!original) {
                family(); runBlocking { store.sync() }
                val remote = store.rows("books").first { it.libId == row.libId }
                check(remote.lib("photo").startsWith("/api/media/")) { store.conflicts().toString() }
                check(store.download(remote.lib("photo").removeSuffix("preview") + "source").readBytes().contentEquals(File(selected).readBytes()))
            }
        }
    }
    @Test fun admitRestoredBookAndSync() = reviewBook(false)
    @Test fun choosePhotographedBookInstead() = reviewBook(true)

    @Test fun bookIsbnMismatchStopsBeforeRedrawAndPreviousCoverIsNotInput() {
        val row = bookDraft()
        val original = row.lib("photo")
        val previous = File.createTempFile("previous-", ".jpg", File(context.filesDir, "photos"))
        previous.writeBytes(bookPhoto(true))
        row.put("bookOriginal", original).put("photo", previous.path).put("isbn", "9787533256739")
        store.save("drafts", row)
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            ai.save(JSONObject().put("vision", service(server.localPort)).put("image", service(server.localPort)))
            val fields = JSONObject().put("isbn", "9780306406157").put("name", "另一本书")
            val received = respond(server, fields, null, visionOnly = true)
            store.enqueuePhoneCapture(row, false, "book-cover", ai.status().lib("revision"))
            runBlocking { store.sync() }
            val job = store.rows(phoneJobs).single()
            check(job.lib("status") == "failed" && "ISBN" in job.lib("step") && !job.has("coverStatus"))
            check(Base64.getEncoder().encodeToString(PhoneGarment(context).preview(original)) in received.get().single())
            check(store.rows("drafts").single().lib("photo") == previous.path)
        }
    }

    @Test fun legacyBooksNeverGenerateAndRetryOnlyRedraws() {
        val row = bookDraft()
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            ai.save(JSONObject().put("vision", service(server.localPort)).put("image", service(server.localPort)))
            val fields = JSONObject().put("name", "月亮小船")
            val legacy = respond(server, fields, null, visionOnly = true)
            store.enqueuePhoneCapture(row, false, "book", ai.status().lib("revision"))
            runBlocking { store.sync() }
            check(legacy.get().size == 1 && store.rows(phoneJobs).single().lib("status") == "needs_review")
            val bad = respond(server, fields, null)
            val id = store.enqueuePhoneCapture(row, false, "book-cover", ai.status().lib("revision"))
            fun job() = store.rows(phoneJobs).first { it.libId == id }
            runBlocking { store.sync() }
            check(bad.get().size == 2 && job().lib("status") == "failed" && job().lib("coverStatus") == "failed" && !job().has("cover"))
            val retry = respond(server, fields, null, bookPhoto(true), retryCover = true)
            store.phoneAction(id, "retry"); runBlocking { store.sync() }
            check(retry.get().size == 1 && job().lib("coverStatus") == "redrawn")
            store.save("drafts", row.put("photo", "new-photo"))
            check(runCatching { store.admitPhoneEntry("books", manualEntry(row, true, "home"), row, id) }.isFailure)
        }
    }

    // Feed the real camera/gallery result handlers a synthetic photo without launching another app.
    private fun importPhoto(camera: Boolean, book: Boolean = false) {
        val runner = InstrumentationRegistry.getInstrumentation()
        val monitor = object : Instrumentation.ActivityMonitor() {
            override fun onStartActivity(intent: Intent): Instrumentation.ActivityResult? {
                val reply = Intent()
                val uri = if (camera) {
                    check(intent.action == MediaStore.ACTION_IMAGE_CAPTURE)
                    @Suppress("DEPRECATION")
                    checkNotNull(intent.getParcelableExtra<Uri>(MediaStore.EXTRA_OUTPUT))
                } else {
                    check(intent.action == Intent.ACTION_GET_CONTENT)
                    val file = File.createTempFile("album-", ".jpg", File(context.filesDir, "photos").apply { mkdirs() })
                    FileProvider.getUriForFile(context, "${context.packageName}.files", file).also { reply.data = it }
                }
                checkNotNull(context.contentResolver.openOutputStream(uri)).use { it.write(if (book) bookPhoto(false) else shirt(Color.BLUE)) }
                return Instrumentation.ActivityResult(Activity.RESULT_OK, reply)
            }
        }
        runner.addMonitor(monitor)
        try { click(if (camera) "拍照" else if (book) "从相册选" else "从相册选择") } finally { runner.removeMonitor(monitor) }
        screen.waitUntil(5000) { screen.onAllNodesWithText("放大查看").fetchSemanticsNodes().isNotEmpty() }
    }

    private fun assertWaitingForSubmit(button: String) {
        screen.waitUntil(5000) { screen.onAllNodesWithText(button).fetchSemanticsNodes().isNotEmpty() }
        screen.onNodeWithText("秒后自动提交", substring = true).assertDoesNotExist()
        screen.onNodeWithText("拍好后自动", substring = true).assertDoesNotExist()
        screen.mainClock.advanceTimeBy(9000)
        screen.onNodeWithText(button).assertIsEnabled()
        check(store.rows("drafts").isEmpty() && store.rows(phoneJobs).isEmpty() && store.rows(captureQueue).isEmpty())
    }

    @Test fun newBookCoverWaitsForManualSubmit() {
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            ai.save(JSONObject().put("vision", service(server.localPort)).put("image", service(server.localPort)))
            screen.runOnIdle { screen.activity.desk.go("capture/books") }
            importPhoto(camera = false, book = true)
            assertWaitingForSubmit("识别书目并重绘封面")
            val received = respond(server, JSONObject().put("name", "月亮小船"), null, bookPhoto(true))
            click("识别书目并重绘封面")
            screen.waitUntil(12000) { store.rows(phoneJobs).singleOrNull()?.lib("status") in listOf("needs_review", "failed") }
            val job = store.rows(phoneJobs).single()
            check(job.lib("coverStatus") == "redrawn" && job.lib("status") == "needs_review") { job.lib("step") }
            check(received.get(5, TimeUnit.SECONDS).size == 2)
        }
    }

    @Test fun newGarmentCameraUndoAndGalleryWaitForManualSubmit() {
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            ai.save(JSONObject().put("vision", service(server.localPort)).put("image", service(server.localPort)))
            screen.runOnIdle { screen.activity.desk.go("capture/garments") }
            screen.onNodeWithText("拍好后自动识别、重绘并生成 3D").assertDoesNotExist()
            screen.onNodeWithText("先识图，再按原色", substring = true).assertDoesNotExist()
            importPhoto(camera = true)
            assertWaitingForSubmit("识别重绘并生成 3D")
            click("移除正面")
            click("撤回移除")
            assertWaitingForSubmit("识别重绘并生成 3D")
            click("移除正面")
            importPhoto(camera = false)
            assertWaitingForSubmit("识别重绘并生成 3D")
            screen.onNodeWithText("仅识别衣物资料").assertIsEnabled()
            screen.onNodeWithText("仅核对照片").assertIsEnabled()
            val fields = JSONObject().put("name", "蓝色短袖").put("category", "上装").put("template", "short-sleeve")
            val received = respond(server, fields, Color.rgb(9, 12, 246))
            click("识别重绘并生成 3D")
            screen.waitUntil(16000) { store.rows(phoneJobs).singleOrNull()?.lib("status") in listOf("needs_review", "failed") }
            val job = store.rows(phoneJobs).single()
            check(job.lib("status") == "needs_review") { job.lib("step") }
            check(job.lib("mode") == "both" && job.optJSONObject("model")?.optBoolean("redrawn") == true)
            check(received.get(5, TimeUnit.SECONDS).size == 2)
        }
    }

    @Test fun cachedFamilySettingsQueueOnlyOnClickWithOriginalRevision() {
        check(prefs.edit().putString("lan", "http://127.0.0.1:1").commit())
        store.save(captureOptions, JSONObject().put("id", "status").put("revision", "saved")
            .put("vision", true).put("image", true).put("intake", true))
        screen.runOnIdle { screen.activity.desk.go("capture/garments") }
        importPhoto(camera = true)
        screen.onNodeWithText("使用上次设置", substring = true).assertDoesNotExist()
        assertWaitingForSubmit("识别重绘并生成 3D")
        click("识别重绘并生成 3D")
        screen.waitUntil(13000) { store.rows(captureQueue).isNotEmpty() }
        val task = store.rows(captureQueue).single()
        check(task.lib("revision") == "saved" && task.lib("mode") == "both")
        check(store.rows(phoneJobs).isEmpty())
    }

    @Test fun inventoryBackPhotoStaysManual() {
        val draft = draft()
        val item = manualEntry(draft, false, "home").put("name", "短袖").put("category", "上装")
        store.admitPhoneEntry("garments", item, draft, null)
        ai.save(JSONObject().put("vision", service(1)).put("image", service(1)))
        screen.runOnIdle { screen.activity.desk.apply { refresh(); openCapture(this, "garments", item.libId, inventory = true, slot = "back") } }
        importPhoto(camera = true)
        screen.onNodeWithText("保存补拍").assertIsEnabled()
        screen.onNodeWithText("秒后自动提交", substring = true).assertDoesNotExist()
        click("保存补拍")
        screen.waitForIdle()
        check(store.rows("garments").single().lib("back").isNotBlank())
        check(store.rows(phoneJobs).isEmpty())
    }

    @Test fun directVisionReviewAndAdmission() {
        val row = draft()
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            ai.save(JSONObject().put("vision", service(server.localPort)).put("image", service(server.localPort)))
            val fields = JSONObject().put("name", "蓝色短袖").put("category", "上装").put("template", "short-sleeve")
                .put("photo", "invalid").put("notes", "private-label").put("material", "蓝色针织布")
            val received = respond(server, fields, Color.rgb(9, 12, 246))
            screen.runOnIdle { screen.activity.desk.apply { refresh(); openCapture(this, "garments", row.libId) } }
            screen.waitForIdle()
            screen.onNodeWithText("秒后自动提交", substring = true).assertDoesNotExist()
            click("识别重绘并生成 3D")
            screen.waitForIdle()
            check(store.rows(phoneJobs).isNotEmpty()) { screen.onRoot().printToString(maxDepth = 4) }
            screen.waitUntil(8000) { received.isDone || store.rows(phoneJobs).first().lib("status") == "failed" }
            check(received.isDone) { store.rows(phoneJobs).toString() }
            val (payload, edit) = received.get(20, TimeUnit.SECONDS)
            check("data:image/jpeg;base64," in payload && row.lib("photo") !in payload && "only-local-test" !in payload)
            check("蓝色针织布" in edit && "short-sleeve" in edit && "image/png" in edit && "private-label" !in edit)
            screen.waitUntil(15000) { store.rows(phoneJobs).firstOrNull()?.lib("status") == "needs_review" }
            val job = store.rows(phoneJobs).single()
            check(!job.getJSONObject("suggestions").has("photo") && !job.toString().contains("only-local-test"))
            click("去确认 ›")
            click("查看 3D 并确认入库")
            click("使用建议并继续核对")
            click("确认 3D 并入库")
            screen.onNodeWithText("确认入库").performClick()
            screen.waitUntil(10000) { store.rows("garments").isNotEmpty() }
            val item = store.rows("garments").single()
            check(item.libName == "蓝色短袖" && item.lib("photo") == row.lib("photo"))
            val model = item.getJSONObject("modelVersion")
            check(model.libId == job.libId && model.optBoolean("inferBack") && model.optBoolean("redrawn"))
            check(item.wardrobeImage() == model.lib("front") && model.lib("color") == "#090cf6")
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

    @Test fun pairedGarmentMeasuresVerifiedFrontWithoutLeakingLabelOrSavingRenderingHints() {
        val row = draft(Color.rgb(150, 150, 150))
        fun photo(color: Int) = File.createTempFile("panel-", ".jpg", File(context.filesDir, "photos")).apply { writeBytes(shirt(color)) }.path
        row.put("back", photo(Color.rgb(132, 132, 132))).put("label", photo(Color.GREEN))
        store.save("drafts", row)
        ServerSocket(0, 4, InetAddress.getByName("127.0.0.1")).use { server ->
            ai.save(JSONObject().put("vision", service(server.localPort)).put("image", service(server.localPort)))
            val fields = JSONObject().put("name", "灰色短袖").put("template", "short-sleeve").put("pattern", "胸口小熊")
                .put("fabricMatch", "same").put("fabricPalette", JSONArray().put("#A3A3A3").put("private-label"))
                .put("label", "private-label").put("fabricCalibrated", false)
            val gray = Color.rgb(160, 160, 160)
            val requests = respond(server, fields, gray, back = Color.rgb(124, 124, 124))
            val id = store.enqueuePhoneCapture(row, false, "both", ai.status().lib("revision"))
            runBlocking { store.sync() }
            val job = store.rows(phoneJobs).single { it.libId == id }
            check(job.lib("status") == "needs_review") { job.lib("step") }
            val bodies = requests.get(5, TimeUnit.SECONDS)
            check(bodies.size == 3)
            val (vision, front, back) = bodies
            check("fabricMatch" in vision && "fabricPalette" in vision && "正面, 背面, 标签" in vision)
            for (edit in listOf(front, back)) {
                check("#a3a3a3" in edit && "private-label" !in edit && "image/jpeg" !in edit)
                check(edit.split("name=\"image\"").size == 2)
            }
            check("胸口小熊" in front && "#a0a0a0" !in front)
            check("胸口小熊" !in back && "正面实测色组 #a0a0a0" in back && "织纹局部明暗对比轻微" in back)
            val model = job.getJSONObject("model")
            check(model.lib("fabricMatch") == "same" && model.getBoolean("fabricCalibrated") && !model.has("fabricPalette"))
            val saved = checkNotNull(BitmapFactory.decodeFile(model.lib("back")))
            check(saved.getPixel(saved.width / 2, saved.height / 2) == gray && saved.getPixel(0, 0) == 0)
            saved.recycle()
            for (data in listOf(job.getJSONObject("suggestions"), store.rows("drafts").single())) {
                check(!data.has("fabricMatch") && !data.has("fabricPalette") && !data.has("fabricCalibrated"))
            }
        }
    }

    @Test fun inventoryRedrawRejectsRedFleeceAndServiceFailureWithoutReplacingApprovedTexture() {
        val draft = draft(Color.rgb(145, 145, 145))
        val item = manualEntry(draft, false, "home").put("name", "旧资料").put("category", "上装").put("notes", "private-edit")
        store.admitPhoneEntry("garments", item, draft, null)
        ServerSocket(0, 4, InetAddress.getByName("127.0.0.1")).use { server ->
            ai.save(JSONObject().put("vision", service(server.localPort)).put("image", service(server.localPort)))
            val fields = JSONObject().put("name", "灰色绒衣").put("color", "灰色").put("template", "long-sleeve").put("material", "摇粒绒")
            fun rebuild(color: Int?): JSONObject {
                val requests = respond(server, fields, color)
                val id = store.enqueuePhoneCapture(item, true, "both", ai.status().lib("revision"))
                runBlocking { store.sync() }
                val job = store.rows(phoneJobs).single { it.libId == id }
                val edit = requests.get(5, TimeUnit.SECONDS).last()
                check("灰色绒衣" in edit && "摇粒绒" in edit && "private-edit" !in edit && "旧资料" !in edit)
                return job
            }
            val gray = Color.rgb(148, 148, 150)
            val valid = rebuild(gray)
            check(valid.lib("status") == "needs_review" && valid.getJSONObject("model").lib("template") == "long-sleeve")
            store.phoneAction(valid.libId, "activate")
            val front = store.rows("garments").single().wardrobeImage()
            check(front == valid.getJSONObject("model").lib("front"))
            val png = checkNotNull(BitmapFactory.decodeFile(front))
            check(png.getPixel(0, 0) == 0 && png.getPixel(png.width / 2, png.height / 2) == gray)
            png.recycle()
            val red = rebuild(Color.RED)
            check(red.lib("status") == "failed" && "偏色" in red.lib("step") && !red.has("model"))
            val failed = rebuild(null)
            check(failed.lib("status") == "failed" && !failed.has("model") && "private server details" !in failed.toString())
            check(store.rows("garments").single().wardrobeImage() == front && File(front).isFile)
        }
    }

    @Test fun missingPermissionOrServiceDoesNotSpendAndManualBuildNeverSends() {
        val row = draft()
        ServerSocket(0, 4, InetAddress.getByName("127.0.0.1")).use { server ->
            fun run(mode: String): JSONObject {
                val id = store.enqueuePhoneCapture(row, false, mode, ai.status().lib("revision"))
                runBlocking { store.sync() }
                return store.rows(phoneJobs).single { it.libId == id }
            }
            // A connection, even without a complete HTTP request, is an unexpected disclosure.
            val attempted = FutureTask { server.accept().use { true } }
            Thread(attempted).start()
            ai.save(JSONObject().put("vision", service(server.localPort)))
            check(run("both").lib("status") == "failed")
            ai.save(JSONObject().put("vision", service(server.localPort).put("intake", false)).put("image", service(server.localPort)))
            check(run("both").lib("status") == "failed")
            ai.save(JSONObject().put("vision", service(server.localPort)))
            val local = run("build")
            check(local.lib("status") == "needs_review" && !local.getJSONObject("model").getBoolean("redrawn"))
            check(!attempted.isDone)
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
