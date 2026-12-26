package cn.he.desk

import okhttp3.Headers
import okio.Buffer
import okio.buffer
import okio.source
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import java.io.IOException
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketException
import java.net.URI
import java.util.Base64
import java.util.concurrent.ConcurrentLinkedQueue
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit
import kotlin.concurrent.thread

class PhoneAiClientTest {
    private val key = "private-test-key"
    private val photos = listOf(byteArrayOf(-1, -40, -1, 1), byteArrayOf(-1, -40, -1, 2))
    private val png64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII="
    private val png = Base64.getDecoder().decode(png64)
    private val server = ServerSocket(0, 8, InetAddress.getByName("127.0.0.1"))
    private val base = "http://127.0.0.1:${server.localPort}/proxy/v1/"
    private data class Call(val method: String, val uri: URI, val headers: Headers, val body: ByteArray)
    private data class Reply(val text: String, val status: Int = 200, val headers: Map<String, String> = emptyMap(), val chunked: Boolean = false)
    private val calls = CopyOnWriteArrayList<Call>()
    private val replies = ConcurrentLinkedQueue<Reply>()

    private val worker = FutureTask<Unit> {
        while (!server.isClosed) {
            val socket = try { server.accept() } catch (e: SocketException) {
                if (server.isClosed) break else throw e
            }
            socket.use { serve(it) }
        }
    }

    @Before fun start() {
        thread(isDaemon = true, name = "phone-ai-loopback") { worker.run() }
    }

    @After fun stop() {
        server.close()
        worker.get(5, TimeUnit.SECONDS)
    }

    private fun serve(socket: Socket) {
        socket.soTimeout = 3000
        val input = socket.getInputStream().source().buffer()
        val (method, path) = input.readUtf8LineStrict().split(' ')
        val headers = Headers.Builder().apply {
            while (true) {
                val line = input.readUtf8LineStrict()
                if (line.isEmpty()) break
                add(line.substringBefore(':'), line.substringAfter(':').trim())
            }
        }.build()
        val length = headers["Content-Length"]?.toLong() ?: 0L
        calls.add(Call(method, URI(path), headers, input.readByteArray(length)))
        val reply = replies.poll() ?: Reply("unexpected request", 500)
        if (reply.status == 0) return // Drop the connection before sending any response.
        val bytes = reply.text.toByteArray()
        val response = Buffer().writeUtf8("HTTP/1.1 ${reply.status} Test\r\nConnection: close\r\n")
        for ((header, value) in reply.headers) response.writeUtf8("$header: $value\r\n")
        if (reply.chunked) {
            response.writeUtf8("Transfer-Encoding: chunked\r\n\r\n${bytes.size.toString(16)}\r\n")
                .write(bytes).writeUtf8("\r\n0\r\n\r\n")
        } else {
            response.writeUtf8("Content-Length: ${bytes.size}\r\n\r\n").write(bytes)
        }
        socket.getOutputStream().write(response.readByteArray())
    }

    private fun config(format: String) = JSONObject().put("format", format).put("baseURL", base).put("apiKey", key)
        .put("model", if (format == "gemini") "models/test" else "test")

    @Test fun validatesCustomEndpointsAndOptionalCredentialsWithoutConnecting() {
        for (address in listOf(base, "http://example.invalid:8000/gateway", "https://[::1]/v1beta")) {
            PhoneAiClient.validate(JSONObject().put("baseURL", address))
        }
        for (address in listOf("", "file:///x", "https:///v1", "http://$key@example.invalid", "$base?key=$key", "$base#frag", "${base}a b")) {
            val error = assertThrows(IllegalArgumentException::class.java) { PhoneAiClient.validate(config("openai").put("baseURL", address)) }
            assertFalse(error.stackTraceToString().contains(key))
        }
        assertThrows(IllegalArgumentException::class.java) { PhoneAiClient.validate(config("gemini").put("model", "../other")) }
        assertThrows(IllegalArgumentException::class.java) { PhoneAiClient.validate(config("openai").put("apiKey", "$key\r\nX: 1")) }
        assertThrows(IllegalArgumentException::class.java) { PhoneAiClient.recognize(config("openai").put("model", ""), "test", photos) }
        assertThrows(IllegalArgumentException::class.java) { PhoneAiClient.enhance(config("anthropic"), "test", png) }
        assertTrue(calls.isEmpty())
    }

    @Test fun visionProtocolsPreservePreviewOrderAndDecodeMarkdown() {
        val text = JSONObject.quote("```JSON\n{\"name\":\"童书\"}\n```")
        replies.add(Reply("""{"choices":[{"message":{"content":$text}}]}"""))
        replies.add(Reply("""{"output":[{"type":"reasoning"},{"content":[{"type":"output_text","text":$text}]}]}"""))
        replies.add(Reply("""{"content":[{"type":"thinking","text":"ignore"},{"type":"text","text":$text}]}"""))
        replies.add(Reply("""{"candidates":[{"content":{"parts":[{"thought":true,"text":"ignore"},{"text":$text}]}}]}"""))
        val paths = mapOf("openai" to "chat/completions", "responses" to "responses", "anthropic" to "messages", "gemini" to "models/test:generateContent")
        for ((format, path) in paths) {
            val result = PhoneAiClient.recognize(config(format), "封面、目录", photos)
            assertEquals("童书", result.getString("name"))
            val call = calls.last()
            assertEquals("POST", call.method)
            assertEquals("/proxy/v1/$path", call.uri.toString())
            assertFalse(call.body.decodeToString().contains(key))
            val body = JSONObject(call.body.decodeToString())
            if (format != "gemini") assertEquals("test", body.getString("model"))
            when (format) {
                "gemini" -> {
                    assertEquals(key, call.headers["x-goog-api-key"])
                    assertEquals("application/json", body.getJSONObject("generationConfig").getString("responseMimeType"))
                }
                "anthropic" -> {
                    assertEquals(key, call.headers["x-api-key"])
                    assertEquals("2023-06-01", call.headers["anthropic-version"])
                    assertTrue(body.getInt("max_tokens") > 0)
                }
                else -> assertEquals("Bearer $key", call.headers["Authorization"])
            }
            if (format == "responses") assertFalse(body.getBoolean("store"))
            val field = when (format) { "gemini" -> "contents"; "responses" -> "input"; else -> "messages" }
            val message = body.getJSONArray(field).getJSONObject(0)
            val parts = message.getJSONArray(if (format == "gemini") "parts" else "content")
            assertEquals(3, parts.length())
            assertEquals("封面、目录", parts.getJSONObject(0).getString("text"))
            for ((index, photo) in photos.withIndex()) {
                val part = parts.getJSONObject(index + 1)
                val data = Base64.getEncoder().encodeToString(photo)
                val url = "data:image/jpeg;base64,$data"
                when (format) {
                    "openai" -> assertEquals(url, part.getJSONObject("image_url").getString("url"))
                    "responses" -> assertEquals(url, part.getString("image_url"))
                    else -> {
                        val image = part.getJSONObject(if (format == "gemini") "inlineData" else "source")
                        assertEquals("image/jpeg", image.getString(if (format == "gemini") "mimeType" else "media_type"))
                        assertEquals(data, image.getString("data"))
                    }
                }
            }
        }
        assertEquals(4, calls.size)
    }

    @Test fun editsOnePngAndDecodesOnlyInlineImages() {
        replies.add(Reply("""{"data":[{"b64_json":"$png64"}]}"""))
        replies.add(Reply("""{"candidates":[{"content":{"parts":[{"thought":true,"inlineData":{"data":"ignore"}},{"inline_data":{"mime_type":"image/png","data":"$png64"}}]}}]}"""))
        for (format in listOf("openai", "gemini")) {
            assertArrayEquals(png, PhoneAiClient.enhance(config(format), "保留轮廓", png))
        }
        val upload = calls.first()
        assertEquals("/proxy/v1/images/edits", upload.uri.path)
        assertTrue(upload.headers["Content-Type"].orEmpty().startsWith("multipart/form-data;"))
        val multipart = String(upload.body, Charsets.ISO_8859_1)
        assertTrue(multipart.contains("name=\"model\""))
        assertTrue(multipart.contains("name=\"image\"; filename=\"garment.png\""))
        assertTrue(multipart.contains("Content-Type: image/png"))
        assertTrue(multipart.contains(String(png, Charsets.ISO_8859_1)))
        assertTrue(upload.body.decodeToString().contains("保留轮廓"))
        val body = JSONObject(calls.last().body.decodeToString())
        assertEquals("""["TEXT","IMAGE"]""", body.getJSONObject("generationConfig").getJSONArray("responseModalities").toString())
        val parts = body.getJSONArray("contents").getJSONObject(0).getJSONArray("parts")
        assertEquals(2, parts.length())
        assertEquals("image/png", parts.getJSONObject(1).getJSONObject("inlineData").getString("mimeType"))
        assertEquals(png64, parts.getJSONObject(1).getJSONObject("inlineData").getString("data"))

        replies.add(Reply("""{"data":[{"url":"data:image/png;base64,$png64"}]}"""))
        assertArrayEquals(png, PhoneAiClient.enhance(config("openai"), "编辑", png))
        for (url in listOf("${base}download", "data:image/jpeg;base64,$png64", "data:image/png;base64,AAAA")) {
            replies.add(Reply("""{"data":[{"url":"$url"}]}"""))
            assertThrows(IOException::class.java) { PhoneAiClient.enhance(config("openai"), "编辑", png) }
        }
        assertEquals(6, calls.size)
    }

    @Test fun redrawUsesOnlyRecognizedAppearanceAndOneCutoutPerView() {
        val hints = JSONObject().put("name", "灰绒长袖").put("template", "long-sleeve").put("category", "上装")
            .put("color", "浅灰色").put("material", "摇粒绒").put("pattern", "胸口小熊").put("weight", "薄")
            .put("size", "secret-size").put("label", "secret-label").put("notes", "secret-notes").put("photo", "secret-photo")
        val fields = JSONObject().put("fabricMatch", "same").put("fabricPalette", JSONArray()
            .put("#AABBcc").put("#aabbcc").put("#a12345 secret").put(123456).put("#abcd").put("#12345678")
            .put("#334455").put("#224466").put("#001122").put("#999999"))
        val fabric = PhoneFabric.from(fields)
        val back = fabric.withFront(IntArray(1024) { 0xff969696.toInt() }, 32)
        for (format in listOf("openai", "gemini")) for (side in listOf("front", "back")) {
            val label = if (side == "front") "正面" else "背面"
            replies.add(Reply(if (format == "openai") """{"data":[{"b64_json":"$png64"}]}"""
                else """{"candidates":[{"content":{"parts":[{"inlineData":{"mimeType":"image/png","data":"$png64"}}]}}]}"""))
            assertArrayEquals(png, PhoneAiClient.redraw(config(format), side, hints, png, if (side == "back") back else fabric))
            val body = calls.last().body.decodeToString()
            for (text in listOf(label, "还原重绘", "棚拍商品图", "重新构图", "自然向下", "口袋数量", "灰绒长袖", "long-sleeve", "浅灰色", "摇粒绒", "透明背景",
                "#aabbcc, #334455, #224466, #001122", "正背主面料相同")) {
                assertTrue(text, text in body)
            }
            assertEquals(side == "front", "胸口小熊" in body)
            assertEquals(side == "back", "正面实测色组 #969696" in body && "织纹局部明暗对比轻微" in body)
            if (side == "back") assertTrue("禁止移植正面独有" in body && "背面实拍" in body)
            assertFalse("secret" in body || key in body || "#999999" in body || "#12345678" in body)
            if (format == "openai") assertEquals(1, body.split("name=\"image\"").size - 1)
            else assertEquals(2, JSONObject(body).getJSONArray("contents").getJSONObject(0).getJSONArray("parts").length())
        }
        for (invalid in listOf(JSONObject().put("size", "110"), JSONObject().put("name", "姓名 电话 123456789"))) {
            assertThrows(IllegalArgumentException::class.java) { PhoneAiClient.redraw(config("openai"), "front", invalid, png) }
        }
        assertEquals(4, calls.size)
    }

    @Test fun contrastingPanelsAndUntrustedFabricHintsCannotForceAnIdenticalPalette() {
        val raw = JSONObject().put("fabricPalette", JSONArray().put("#abc123"))
        val pixels = IntArray(1024) { 0xff646464.toInt() }
        val different = PhoneFabric.from(raw.put("fabricMatch", "different")).withFront(pixels, 32)
        val guide = different.guidance("back")
        assertTrue("有意异色" in guide)
        assertFalse("#abc123" in guide || "#646464" in guide || "织纹局部明暗" in guide)
        val invalid = PhoneFabric.from(raw.put("fabricMatch", "same secret"))
        assertEquals("unknown", invalid.match)
        assertFalse("secret" in invalid.guidance("front") || "#abc123" in invalid.guidance("front"))
        val unstructured = PhoneFabric.from(raw.put("fabricMatch", "same").put("fabricPalette", "#abc123 secret"))
        assertFalse("#abc123" in unstructured.guidance("front"))
    }

    @Test fun coverEditsSendOneJpegAndOnlyPublicBibliographicFields() {
        val fields = JSONObject().put("name", "月亮船").put("author", "林一").put("publisher", "星星出版社")
            .put("isbn", "private-isbn").put("notes", "private-notes").put("toc", "private-toc")
            .put("copyrightPhoto", "private-photo").put("translator", "private-translator")
        replies.add(Reply("""{"data":[{"b64_json":"$png64"}]}"""))
        replies.add(Reply("""{"candidates":[{"content":{"parts":[{"inlineData":{"mimeType":"image/png","data":"$png64"}}]}}]}"""))
        var checked = 0
        for (format in listOf("openai", "gemini")) {
            assertArrayEquals(png, PhoneAiClient.redrawCover(config(format), photos.first(), fields) {
                assertEquals(checked++, calls.size)
            })
            val body = calls.last().body.decodeToString()
            for (word in listOf("月亮船", "林一", "星星出版社", "正面封面", "占满画幅", "原色", "插画")) assertTrue(word, word in body)
            assertFalse("private" in body || "garment" in body)
        }
        assertEquals(2, checked)
        assertEquals(2, calls.size)
        val openAi = calls.first()
        assertEquals("/proxy/v1/images/edits", openAi.uri.path)
        val upload = String(openAi.body, Charsets.ISO_8859_1)
        assertEquals(1, Regex("filename=").findAll(upload).count())
        assertTrue("filename=\"cover.jpg\"" in upload && "Content-Type: image/jpeg" in upload)
        assertTrue(String(photos.first(), Charsets.ISO_8859_1) in upload)
        assertEquals("/proxy/v1/models/test:generateContent", calls.last().uri.path)
        val gemini = JSONObject(calls.last().body.decodeToString())
        assertTrue("IMAGE" in gemini.getJSONObject("generationConfig").getJSONArray("responseModalities").toString())
        val parts = gemini.getJSONArray("contents").getJSONObject(0).getJSONArray("parts")
        assertEquals(2, parts.length())
        val inline = parts.getJSONObject(1).getJSONObject("inlineData")
        assertEquals("image/jpeg", inline.getString("mimeType"))
        assertArrayEquals(photos.first(), Base64.getDecoder().decode(inline.getString("data")))
    }

    @Test fun coverFiltersContactInformationAndHonorsLastMinuteCancellation() {
        val fields = JSONObject().put("name", "月亮船").put("author", "private@example.org").put("publisher", "private 123-456-7890")
        for (format in listOf("openai", "gemini")) {
            val stopped = assertThrows(IllegalStateException::class.java) {
                PhoneAiClient.redrawCover(config(format), photos.first(), fields) { error("revoked") }
            }
            assertEquals("revoked", stopped.message)
            assertThrows(IllegalArgumentException::class.java) { PhoneAiClient.redrawCover(config(format), png, fields) { error("unexpected") } }
        }
        assertTrue(calls.isEmpty())
        replies.add(Reply("""{"data":[{"b64_json":"$png64"}]}"""))
        PhoneAiClient.redrawCover(config("openai"), photos.first(), fields) {}
        assertFalse("private" in calls.single().body.decodeToString())
    }

    @Test fun httpSuccessMustNotHideProviderErrorsOrRepeatPaidRequests() {
        for (text in listOf("""{"error":{"message":"$key"},"data":[{"b64_json":"$png64"}]}""",
            """{"status":"failed","data":[{"b64_json":"$png64"}]}""", """{"data":[]} """)) {
            replies.add(Reply(text))
            val error = assertThrows(IOException::class.java) { PhoneAiClient.enhance(config("openai"), "重绘", png) }
            assertFalse(key in error.stackTraceToString())
        }
        replies.add(Reply("""{"output_text":"{\"name\":\"$key\"}"}"""))
        assertThrows(IOException::class.java) { PhoneAiClient.recognize(config("responses"), "识图", photos) }
        assertEquals(4, calls.size)
    }

    @Test fun modelDiscoveryPaginatesAndFiltersUnsafeIds() {
        replies.add(Reply("""{"data":[{"id":" test "},{"id":"test"},{"id":"bad\nname"},{"id":42}]}"""))
        assertEquals(listOf("test"), PhoneAiClient.models(JSONObject().put("baseURL", base)))
        assertNull(calls.first().headers["Authorization"])
        replies.add(Reply("""{"data":[{"id":"first"}],"has_more":true,"last_id":"a&b"}"""))
        replies.add(Reply("""{"data":[{"id":"second"}],"has_more":true,"last_id":"a&b"}"""))
        assertEquals(listOf("first", "second"), PhoneAiClient.models(config("anthropic")))
        assertEquals("after_id=a%26b", calls.last().uri.rawQuery)
        replies.add(Reply("""{"models":[{"name":"models/m-1"},{"name":"models/../other"},{"name":"models/$key"}],"nextPageToken":"a+b"}"""))
        replies.add(Reply("""{"models":[{"name":"models/m-2"}],"nextPageToken":"$key"}"""))
        assertEquals(listOf("m-1", "m-2"), PhoneAiClient.models(config("gemini").put("model", "")))
        assertEquals("pageToken=a%2Bb", calls.last().uri.rawQuery)
        assertEquals(5, calls.size)
        assertTrue(calls.all { it.method == "GET" && it.uri.path == "/proxy/v1/models" && !it.uri.toString().contains(key) })
    }

    @Test fun rejectsRedirectsRetriesAndLeakingUpstreamErrors() {
        replies.add(Reply(key, 302, mapOf("Location" to "${base}private")))
        val redirect = assertThrows(IOException::class.java) { PhoneAiClient.models(config("anthropic")) }
        assertTrue(redirect.message.orEmpty().contains("重定向"))
        assertEquals(1, calls.size)
        val cases = listOf(
            Reply("", 0) to "网络",
            Reply(key, 302, mapOf("Location" to "${base}private")) to "302",
            Reply(key, 503, mapOf("Retry-After" to "0")) to "503",
            Reply(key, 401) to "401",
            Reply("{private $key") to "格式",
            Reply("""{"output_text":"[]"}""") to "格式",
            Reply("""{"output_text":"{} trailing"}""") to "格式",
            Reply("x".repeat(65537)) to "过大",
            Reply("x".repeat(65537), chunked = true) to "过大"
        )
        for ((reply, hint) in cases) {
            replies.add(reply)
            val error = assertThrows(IOException::class.java) { PhoneAiClient.recognize(config("responses"), "识别", photos) }
            assertTrue(error.message.orEmpty().contains(hint))
            assertFalse(error.stackTraceToString().contains(key))
            assertNull(error.cause)
        }
        assertEquals(cases.size + 1, calls.size)
    }
}
