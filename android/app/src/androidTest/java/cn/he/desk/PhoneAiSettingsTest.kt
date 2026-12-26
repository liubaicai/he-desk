package cn.he.desk

import android.content.ContextWrapper
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Test
import java.io.File
import java.net.InetAddress
import java.net.ServerSocket
import java.util.UUID
import java.util.concurrent.FutureTask
import java.util.concurrent.TimeUnit

class PhoneAiSettingsTest {
    // Isolate both the file and the Keystore alias from the installed app.
    private val app = InstrumentationRegistry.getInstrumentation().targetContext
    private val id = "phone-ai-test-${UUID.randomUUID()}"
    private val folder = File(app.noBackupFilesDir, id)
    private val context = object : ContextWrapper(app) {
        override fun getNoBackupFilesDir() = folder
        override fun getPackageName() = "${app.packageName}.$id"
    }
    private val settings = PhoneAiSettings(context)
    private val key = "example-private-key"
    private val address = "https://example.invalid/v1"
    private fun config(url: String = address) = JSONObject().put("enabled", true).put("intake", true)
        .put("baseURL", url).put("format", "openai").put("model", "example-model").put("apiKey", key)

    @After fun cleanUp() {
        settings.clear()
        folder.delete()
    }

    @Test fun encryptedSettingsAreRedactedAndBoundToRevisionAndService() {
        val empty = settings.status()
        assertEquals("status", empty.getString("id"))
        assertFalse(empty.getBoolean("intake"))
        assertNull(settings.service("vision", empty.getString("revision")))
        val saved = settings.save(JSONObject().put("vision", config()).put("image", config().put("apiKey", "other-secret")))
        assertTrue(saved.getJSONObject("vision").getBoolean("hasKey"))
        assertFalse(saved.toString().contains("apiKey"))
        assertFalse(folder.listFiles()!!.single().readBytes().decodeToString().contains(key))
        val worker = PhoneAiSettings(context)
        val status = worker.status()
        assertTrue(status.getBoolean("vision") && status.getBoolean("image") && status.getBoolean("intake"))
        assertFalse(status.toString().contains(key))
        val rev = status.getString("revision")
        assertTrue(rev.startsWith("phone-"))
        assertEquals(key, worker.service("vision", rev)!!.getString("apiKey"))
        assertEquals("other-secret", worker.service("image", rev)!!.getString("apiKey"))

        settings.save(JSONObject().put("vision", JSONObject().put("intake", false)))
        assertFalse(worker.status().getBoolean("intake"))
        assertTrue(runCatching { worker.service("vision", rev) }.isFailure)
        assertTrue(runCatching { settings.save(saved) }.isFailure)
        settings.save(JSONObject().put("vision", JSONObject().put("enabled", false).put("intake", true)))
        val disabled = worker.status()
        assertFalse(disabled.getBoolean("intake"))
        assertNull(worker.service("vision", disabled.getString("revision")))
        assertTrue(disabled.getBoolean("image"))
        settings.clear()
        assertFalse(worker.status().getBoolean("image"))
        assertTrue(runCatching { worker.service("image", disabled.getString("revision")) }.isFailure)
    }

    @Test fun changingPathDropsKeyForModelLookupAndSave() {
        ServerSocket(0, 1, InetAddress.getByName("127.0.0.1")).use { server ->
            server.soTimeout = 5000
            val url = "http://127.0.0.1:${server.localPort}/v1"
            val saved = settings.save(JSONObject().put("vision", config(url)))
            val headers = FutureTask {
                server.accept().use { socket ->
                    socket.soTimeout = 5000
                    val lines = socket.getInputStream().bufferedReader().lineSequence().takeWhile { it.isNotEmpty() }.toList()
                    socket.getOutputStream().write("HTTP/1.1 200 OK\r\nConnection: close\r\n\r\n{\"data\":[{\"id\":\"available\"}]}".encodeToByteArray())
                    lines
                }
            }
            Thread(headers).start()
            val next = JSONObject().put("baseURL", "$url/new").put("apiKey", "").put("format", "openai")
            val models = settings.models(next.put("kind", "vision").put("actor", saved.getString("actor")))
            assertEquals(listOf("available"), models)
            val request = headers.get(5, TimeUnit.SECONDS)
            assertTrue(request.first().startsWith("GET /v1/new/models "))
            assertFalse(request.any { it.contains(key) || it.startsWith("Authorization:", true) })
            val changed = settings.save(JSONObject().put("vision", next))
            assertFalse(changed.getJSONObject("vision").getBoolean("hasKey"))
            assertEquals("", settings.service("vision", settings.status().getString("revision"))!!.getString("apiKey"))
        }
    }

    @Test fun rejectedChangesAndDamagedCiphertextFailClosed() {
        settings.save(JSONObject().put("vision", config()))
        val rev = settings.status().getString("revision")
        val invalid = JSONObject().put("vision", JSONObject().put("clearKey", true)).put("image", config().put("format", "anthropic"))
        assertTrue(runCatching { settings.save(invalid) }.isFailure)
        assertEquals(key, settings.service("vision", rev)!!.getString("apiKey"))
        val file = folder.listFiles()!!.single()
        val bytes = file.readBytes()
        bytes[0] = (bytes[0].toInt() xor 1).toByte()
        file.writeBytes(bytes)
        assertTrue(runCatching { settings.service("vision", rev) }.isFailure)
        assertTrue(runCatching { settings.settings() }.isFailure)
    }
}
