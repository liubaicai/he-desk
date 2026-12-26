package cn.he.desk

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import org.json.JSONObject
import java.io.File
import java.io.FileNotFoundException
import java.security.KeyStore
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

// Authenticate the endpoint, credentials and revision together. The UI and the
// worker use different instances, so serialize read/modify/write across both.
internal class PhoneAiSettings(context: Context) {
    private val file = AtomicFile(File(context.noBackupFilesDir, "phone-ai-v1"))
    private val alias = "${context.packageName}.phone-ai.v1"

    private companion object {
        val lock = Any()
        val kinds = listOf("vision", "image")
        const val provider = "AndroidKeyStore"
        const val algorithm = "AES/GCM/NoPadding"
        const val stale = "本机 AI 设置已更改，请重新打开后重试。"
    }

    private fun keys() = KeyStore.getInstance(provider).apply { load(null) }

    private fun read(): JSONObject {
        try {
            val bytes = try { file.readFully() } catch (e: FileNotFoundException) {
                if (file.baseFile.exists()) throw e
                return JSONObject().put("revision", "phone-empty")
            }
            val cipher = Cipher.getInstance(algorithm)
            cipher.init(Cipher.DECRYPT_MODE, keys().getKey(alias, null) as SecretKey, GCMParameterSpec(128, bytes, 0, 12))
            return JSONObject(cipher.doFinal(bytes, 12, bytes.size - 12).decodeToString())
        } catch (_: Exception) {
            error("无法读取本机 AI 设置，请重试或清除后重新配置。")
        }
    }

    private fun write(data: JSONObject) {
        try {
            val key = keys().getKey(alias, null) as? SecretKey ?: KeyGenerator.getInstance("AES", provider).run {
                init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256).build())
                generateKey()
            }
            val cipher = Cipher.getInstance(algorithm)
            cipher.init(Cipher.ENCRYPT_MODE, key)
            check(cipher.iv.size == 12)
            val bytes = cipher.iv + cipher.doFinal(data.toString().encodeToByteArray())
            val output = file.startWrite()
            try {
                output.write(bytes)
                file.finishWrite(output)
            } catch (e: Exception) {
                file.failWrite(output)
                throw e
            }
        } catch (_: Exception) {
            error("无法加密保存本机 AI 设置，请重试。")
        }
    }

    fun clear() = synchronized(lock) {
        file.delete()
        check(!file.baseFile.exists()) { "无法清除本机 AI 设置。" }
        keys().deleteEntry(alias)
    }

    fun status(): JSONObject = synchronized(lock) {
        val data = read()
        val vision = data.optJSONObject("vision")
        val enabled = vision?.optBoolean("enabled") == true
        JSONObject().put("id", "status").put("revision", data.getString("revision"))
            .put("vision", enabled).put("intake", enabled && vision?.optBoolean("intake") == true)
            .put("image", data.optJSONObject("image")?.optBoolean("enabled") == true)
    }

    fun service(kind: String, revision: String): JSONObject? = synchronized(lock) {
        require(kind in kinds)
        val data = read()
        check(data.getString("revision") == revision) { stale }
        val item = data.optJSONObject(kind) ?: return@synchronized null
        if (!item.getBoolean("enabled")) return@synchronized null
        item.remove("enabled")
        item.remove("intake")
        item
    }

    private fun publicSettings(data: JSONObject): JSONObject {
        val result = JSONObject().put("actor", data.getString("revision"))
        for (kind in kinds) {
            val item = data.optJSONObject(kind) ?: JSONObject()
            val hasKey = item.lib("apiKey").isNotEmpty()
            item.remove("apiKey")
            result.put(kind, item.put("hasKey", hasKey))
        }
        return result
    }

    fun settings(): JSONObject = synchronized(lock) { publicSettings(read()) }

    private fun config(kind: String, old: JSONObject, input: JSONObject, listing: Boolean): JSONObject {
        require(kind in kinds)
        val format = input.optString("format", old.optString("format", "openai"))
        require(format == "openai" || format == "gemini" || kind == "vision" && format in listOf("responses", "anthropic")) {
            "请选择支持的 API 格式。"
        }
        val url = input.optString("baseURL", old.lib("baseURL")).trim()
        val secret = input.lib("apiKey").trim()
        val clear = input.optBoolean("clearKey")
        require(!clear || secret.isEmpty()) { "请仅选择删除或更换密钥。" }
        val key = when {
            secret.isNotEmpty() -> secret
            clear || url != old.lib("baseURL") -> ""
            else -> old.lib("apiKey")
        }
        val config = JSONObject().put("format", format).put("baseURL", url).put("apiKey", key)
        if (!listing) {
            val enabled = input.optBoolean("enabled", old.optBoolean("enabled"))
            val name = input.optString("model", old.lib("model")).trim()
            val model = if (format == "gemini") name.removePrefix("models/") else name
            require(!enabled || url.isNotEmpty() && model.isNotEmpty()) { "启用前请填写基础地址和模型名称。" }
            config.put("model", model).put("enabled", enabled)
            if (kind == "vision") config.put("intake", input.optBoolean("intake", old.optBoolean("intake", true)))
        }
        require(url.isNotEmpty() || !listing && key.isEmpty()) { "请先填写基础地址。" }
        if (url.isNotEmpty()) PhoneAiClient.validate(config)
        return config
    }

    fun save(body: JSONObject): JSONObject = synchronized(lock) {
        val data = read()
        check(!body.has("actor") || body.lib("actor") == data.getString("revision")) { stale }
        require(kinds.any { body.has(it) }) { "请选择需要保存的 AI 服务。" }
        var changed = false
        for (kind in kinds) {
            if (!body.has(kind)) continue
            val old = data.optJSONObject(kind) ?: JSONObject()
            val next = config(kind, old, body.getJSONObject(kind), listing = false)
            if (!SyncProtocol.same(old, next)) {
                data.put(kind, next)
                changed = true
            }
        }
        if (changed) write(data.put("revision", "phone-${UUID.randomUUID()}"))
        publicSettings(data)
    }

    fun models(body: JSONObject): List<String> {
        val request = synchronized(lock) {
            val data = read()
            check(body.lib("actor") == data.getString("revision")) { stale }
            val kind = body.getString("kind")
            config(kind, data.optJSONObject(kind) ?: JSONObject(), body, listing = true)
        }
        return PhoneAiClient.models(request)
    }
}
