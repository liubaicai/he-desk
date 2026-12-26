package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject

// Keep the destination bound to the editor that collected the credentials.
// Never retry a phone request through a newly configured family server.
private class ServiceTarget(private val ui: Desk, private val addresses: List<String>, private val account: String?) {
    private val phone = if (addresses.isEmpty()) PhoneAiSettings(ui.context) else null
    val local get() = phone != null

    private fun checkTarget() {
        check(addresses == ui.store.addresses() && (local || account == ui.accountInfo?.lib("id"))) {
            "服务器或账号已变更，请重新打开外部服务。"
        }
    }

    fun request(action: String, body: JSONObject? = null): JSONObject {
        checkTarget()
        if (phone == null) {
            return JSONObject(ui.store.request("/api/garment-ai/$action", if (body == null) "GET" else "POST", body))
        }
        return when (action) {
            "settings" -> if (body == null) phone.settings() else phone.save(body)
            "models" -> JSONObject().put("models", JSONArray(phone.models(requireNotNull(body))))
            else -> error("本机不支持该操作。")
        }
    }

    fun clear() {
        checkTarget()
        checkNotNull(phone).clear()
    }
}

@Composable internal fun ExternalServices(ui: Desk) = PrefPage(ui,"外部服务") {
    val addresses = ui.store.addresses()
    val account = ui.accountInfo?.lib("id")
    HouseCard(color = prefIce) {
        PrefHeading("衣物与图书 AI", "shield")
        if (addresses.isEmpty()) {
            PrefSmall("手机直连下方模型服务，可识别衣物和图书资料。生图仅用于衣物贴图。设置和密钥加密保存在这台手机，不随家庭同步或导出。")
        }
        PrefSmall("识图和生图可以分别开启。关闭并保存后停止新的发送，已发送的内容无法撤回。")
    }
    key(addresses, account) {
        val target = remember { ServiceTarget(ui, addresses, account) }
        var data by remember { mutableStateOf<JSONObject?>(null) }
        var error by remember { mutableStateOf("") }
        var load by remember { mutableIntStateOf(0) }
        var confirmClear by remember { mutableStateOf(false) }
        var reset by remember { mutableStateOf(false) }
        LaunchedEffect(load) {
            error = ""
            try {
                val clear = reset
                reset = false
                data = withContext(Dispatchers.IO) {
                    if (clear) target.clear()
                    target.request("settings")
                }
            }
            catch (e: CancellationException) { throw e }
            catch (e: java.io.IOException) { error = if (target.local) "无法读取本机 AI 设置。" else "无法读取 AI 设置，请检查服务器连接后重试。" }
            catch (e: Exception) { error = e.message ?: "无法读取设置" }
        }
        val current = data
        if (current == null) PrefCard {
            Text(error.ifBlank { "正在读取设置…" })
            if (error.isNotBlank()) {
                HouseButton("重新读取", compact = true) { load++ }
                if (target.local) HouseButton("清除本机 AI 设置", compact = true) { confirmClear = true }
            }
            if (confirmClear) PrefConfirm("清除本机 AI 设置？", "这台手机的识图、生图配置和密钥将永久删除。", { confirmClear = false }) {
                confirmClear = false
                reset = true
                load++
            }
        } else {
            for (kind in listOf("vision", "image")) key(kind) {
                ServiceEditor(target, kind, current) { data = it }
            }
        }
    }
}

@Composable private fun ServiceScope(vision: Boolean, local: Boolean) {
    PrefSmall(if (local && vision) "识图会发送可能含背景的照片预览。衣物拍照录入由下方开关控制。选择图书识别时，手机提取书目，若同时开启生图并拍了正封面，还会重绘封面。"
        else if (local) "图书重绘需要识图，生图服务会收到正封面预览、书名、作者和出版社。衣物重绘还需开启拍照录入衣物时识图，手机会发送衣物抠图和识别出的外观信息。"
        else if (vision) "识别时发送图书照片预览或去背景的衣物正背图。"
        else "衣物重绘需同时开启识图，生图会发送衣物抠图和识别出的外观信息。生成封面时发送封面预览和书目信息。")
}

@Composable private fun ServiceEditor(target: ServiceTarget, kind: String, data: JSONObject, savedSettings: (JSONObject) -> Unit) {
    val vision = kind == "vision"
    val formats = if(vision) mapOf("openai" to "OpenAI · Chat Completions", "responses" to "OpenAI · Responses", "anthropic" to "Anthropic · Messages", "gemini" to "Google · Gemini")
        else mapOf("openai" to "OpenAI · Images Edits", "gemini" to "Google · Gemini")
    val scope = rememberCoroutineScope()
    val initial = data.optJSONObject(kind) ?: JSONObject()
    var enabled by remember { mutableStateOf(initial.optBoolean("enabled")) }
    var intake by remember { mutableStateOf(initial.optBoolean("intake",true)) }
    var format by remember { mutableStateOf(initial.lib("format").ifBlank { "openai" }) }
    var url by remember { mutableStateOf(initial.lib("baseURL")) }
    val hasKey = initial.optBoolean("hasKey") && url.trim() == initial.lib("baseURL")
    var secret by remember { mutableStateOf("") }
    var clear by remember { mutableStateOf(false) }
    var model by remember { mutableStateOf(initial.lib("model")) }
    var names by remember { mutableStateOf(emptyList<String>()) }
    var filter by remember { mutableStateOf("") }
    var progress by remember { mutableStateOf("") }
    var info by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var revision by remember { mutableIntStateOf(0) }
    fun query() = JSONObject().put("actor",data.lib("actor")).put("kind",kind).put("format",format).put("baseURL",url.trim())
    fun changed() { revision++; names = emptyList(); progress = ""; filter = "" }
    fun request(save: Boolean) {
        if(busy) return
        if(clear && secret.isNotBlank()) { progress = "请仅选择删除或更换密钥。"; return }
        if(save && enabled && (url.isBlank() || model.isBlank())) { progress = "启用前请填写基础地址和模型名称。"; return }
        if(!save && url.isBlank()) { progress = "请先填写基础地址。"; return }
        val dropKey = clear || (secret.isBlank() && url.trim() != initial.lib("baseURL"))
        val args = query().put("apiKey",secret.trim()).put("clearKey",dropKey)
        val body = if(save) {
            args.remove("actor"); args.remove("kind")
            args.put("enabled",enabled).put("model",model.trim())
            if(vision) args.put("intake",intake)
            JSONObject().put("actor",data.lib("actor")).put(kind,args)
        } else args
        val version = revision
        busy = true; progress = if(save) "正在保存…" else "正在获取模型列表…"
        scope.launch {
            try {
                val result = withContext(Dispatchers.IO) { target.request(if(save) "settings" else "models", body) }
                if(save) savedSettings(result)
                if(version == revision) {
                    if(save) {
                        val saved = result.getJSONObject(kind)
                        clear = false; secret = ""; model = saved.lib("model"); url = saved.lib("baseURL")
                        progress = if(saved.optBoolean("enabled")) "已保存并启用。" else "已保存并关闭。"
                    } else {
                        val list = result.getJSONArray("models")
                        names = List(list.length()) { list.optString(it) }
                        progress = if(names.isEmpty()) "未返回可用模型，可手动填写。" else "可用模型 ${names.size} 项"
                    }
                }
            } catch(e: CancellationException) { throw e }
            catch(e: Exception) { if(version == revision) progress = (e.message ?: "无法访问服务") + if(save) " 请核对保存结果。" else " 可手动填写模型 ID。" }
            finally { busy = false }
        }
    }
    LaunchedEffect(model,url,format) {
        info = ""
        if(!target.local && model.isNotBlank() && url.isNotBlank()) {
            delay(500)
            val body = query().put("model",model.trim())
            try {
                val result = withContext(Dispatchers.IO) { target.request("metadata", body) }
                val meta = result.optJSONObject("info")
                info = if(meta == null) "模型参数不可用，仍可保存。" else buildString {
                    append(meta.lib("name") + " · " + meta.lib("provider"))
                    meta.optJSONObject("modalities")?.let { append("\n输入 ${it.lib("input")} → 输出 ${it.lib("output")}") }
                    meta.optJSONObject("limit")?.let { append("\n上下文 ${it.lib("context")} · 最大输出 ${it.lib("output")} tokens") }
                    meta.optJSONObject("cost")?.let { append("\n每百万 tokens 参考价（美元） 输入 ${it.lib("input")} · 输出 ${it.lib("output")}") }
                    if(meta.lib("status") == "deprecated") append("\n目录已标记弃用，请核对服务可用性。")
                }
            } catch(e: CancellationException) { throw e } catch(_: Exception) { info = "模型参数不可用，仍可保存。" }
        }
    }
    PrefCard {
        PrefToggle(if(vision) "AI 识图" else "AI 生图", enabled) { enabled = it; revision++; progress = "保存后生效" }
        ServiceScope(vision, target.local)
        if(vision && enabled) {
            PrefToggle("拍照录入衣物时识图", intake) { intake = it; revision++; progress = "保存后生效" }
            if(intake) PrefSmall("同时开启生图后，新拍或选取衣物正面照会在 8 秒后自动提交，可取消。识图会发送含背景的正面、背面和标签预览，请避开人脸和隐私信息。外部服务可能收费。")
        }
        PrefSelect("API 格式", formats, format) { format = it; changed() }
        PrefSmall("地址需包含版本路径，建议使用 HTTPS。HTTP 明文传输图片和密钥，更换地址会清除旧密钥。")
        PrefInput("基础地址",url) { url = it.take(512); secret = ""; clear = false; changed() }
        OutlinedTextField(secret, { secret = it.take(2048); changed() }, Modifier.fillMaxWidth(), label = { Text("API 密钥（可选）") },
            shape = RoundedCornerShape(HouseStyle.control),
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
            placeholder = { Text(if(hasKey && !clear) "已保存，留空保留" else "请输入密钥") },visualTransformation = PasswordVisualTransformation(),singleLine = true)
        if(hasKey) Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(clear,{ clear = it; changed() }); Text("删除已保存的密钥") }
        if(names.isNotEmpty()) {
            PrefInput("筛选可用模型",filter) { filter = it }
            PrefSelect("可用模型",names.filter { it.contains(filter,true) }.take(100).associateWith { it },model.ifBlank { "可手动填写模型 ID" }) { model = it; revision++ }
        }
        HouseButton("获取模型列表", compact = true, enabled = !busy) { request(false) }
        PrefInput("模型 ID（可手动填写）",model) { model = it.take(160); revision++ }
        if(info.isNotEmpty()) PrefSmall(info)
        if(progress.isNotEmpty()) PrefSmall(progress)
        PrefButton(if(vision) "保存识图设置" else "保存生图设置",!busy) { request(true) }
    }
}
