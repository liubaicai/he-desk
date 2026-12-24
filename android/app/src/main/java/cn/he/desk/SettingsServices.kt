package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.*
import kotlinx.coroutines.*
import org.json.JSONObject

@Composable private fun RemoteSettings(ui: Desk, section: String, body: @Composable (JSONObject) -> Unit) {
    var data by remember { mutableStateOf<JSONObject?>(null) }
    var error by remember { mutableStateOf("") }
    var load by remember { mutableIntStateOf(0) }
    val connected = ui.store.addresses().isNotEmpty()
    LaunchedEffect(connected,load) {
        if(connected) {
            error = ""
            try { data = withContext(Dispatchers.IO) { JSONObject(ui.store.request("/api/$section/settings")) } }
            catch(e: Exception) { error = e.message ?: "无法读取设置" }
        }
    }
    val current = data
    if(current != null && connected) body(current)
    else PrefCard {
        Text(when { !connected -> "当前使用本机资料。连接家庭服务后可管理此项设置。"; error.isNotEmpty() -> error; else -> "正在读取设置…" })
        if(error.isNotEmpty()) TextButton({ load++ }) { Text("重新读取") }
        PrefLink("服务器与同步","database") { ui.go("sync") }
        PrefLink("家长账号与安全","identity") { ui.go("settings/account") }
    }
}

@Composable internal fun SettingsAI(ui: Desk) = PrefPage(ui,"衣物与图书 · AI 服务") {
    Box(Modifier.fillMaxWidth().background(prefIce,RoundedCornerShape(14.dp)).padding(12.dp)) {
        Text("全家共用识图与生图服务，按需单独开启。未启用时仅在本地处理。",color = prefSea,fontWeight = FontWeight.Bold)
    }
    PrefFold("查看传输范围、安全与模型目录说明","shield") {
        PrefSmall("衣物建模发送去背景的正背面。图书识别发送所选照片预览，生成封面会发送封面预览和书目信息。请核对服务商的收费与留存规则。")
        PrefSmall("基础地址需包含版本路径。建议使用 HTTPS，内网 HTTP 会明文传输图片和密钥。更换地址将清除旧密钥。刷新模型列表不会发送家庭照片。")
    }
    RemoteSettings(ui,"garment-ai") { data ->
        listOf("vision","image").forEach { kind -> key(kind) { ServiceEditor(ui,kind,data) } }
    }
    PrefLink("隐私与 AI 授权","shield") { ui.go("privacy") }
    PrefLink("资源加速 · CDN","download") { ui.go("settings/cdn") }
}

@Composable private fun ServiceEditor(ui: Desk, kind: String, data: JSONObject) {
    val vision = kind == "vision"
    val formats = if(vision) mapOf("openai" to "OpenAI · Chat Completions", "responses" to "OpenAI · Responses", "anthropic" to "Anthropic · Messages", "gemini" to "Google · Gemini")
        else mapOf("openai" to "OpenAI · Images Edits", "gemini" to "Google · Gemini")
    val scope = rememberCoroutineScope()
    val initial = data.optJSONObject(kind) ?: JSONObject()
    var enabled by remember { mutableStateOf(initial.optBoolean("enabled")) }
    var intake by remember { mutableStateOf(initial.optBoolean("intake",true)) }
    var format by remember { mutableStateOf(initial.lib("format").ifBlank { "openai" }) }
    var url by remember { mutableStateOf(initial.lib("baseURL")) }
    var hasKey by remember { mutableStateOf(initial.optBoolean("hasKey")) }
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
        val args = query().put("apiKey",secret.trim()).put("clearKey",clear)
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
                val result = withContext(Dispatchers.IO) { JSONObject(ui.store.request("/api/garment-ai/" + if(save) "settings" else "models", "POST",body)) }
                if(version == revision) {
                    if(save) {
                        val saved = result.getJSONObject(kind)
                        hasKey = saved.optBoolean("hasKey"); clear = false; secret = ""; model = saved.lib("model"); url = saved.lib("baseURL")
                        progress = if(saved.optBoolean("enabled")) "已保存并启用。" else "已保存并关闭。"
                    } else {
                        val list = result.getJSONArray("models")
                        names = List(list.length()) { list.optString(it) }
                        progress = if(names.isEmpty()) "未返回可用模型，可手动填写。" else "可用模型 ${names.size} 项"
                    }
                }
            } catch(e: Exception) { if(version == revision) progress = (e.message ?: "无法访问服务") + if(save) "，请核对保存结果。" else "，可手动填写模型 ID。" }
            finally { busy = false }
        }
    }
    LaunchedEffect(Unit) { if(url.isNotBlank()) request(false) }
    LaunchedEffect(model,url,format) {
        info = ""
        if(model.isNotBlank() && url.isNotBlank()) {
            delay(500)
            val body = query().put("model",model.trim())
            try {
                val result = withContext(Dispatchers.IO) { JSONObject(ui.store.request("/api/garment-ai/metadata","POST",body)) }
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
        Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(enabled,{ enabled = it; revision++ })
            Text(if(vision) "启用识图 · 衣物与图书" else "启用生图 · 衣物贴图与图书封面",Modifier.weight(1f),fontWeight = FontWeight.Bold)
            PrefSmall(if(enabled) "已启用" else "未启用")
        }
        if(vision) {
            Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(intake,{ intake = it; revision++ }); Text("衣物录入时也使用识图模型") }
            PrefSmall("开启后，拍照录入会发送所选正面、背面和标签预览（含背景），请避开人脸与隐私信息。")
        }
        PrefSelect("API 格式", formats, format) { format = it; changed() }
        PrefInput("基础地址",url) { url = it.take(512); secret = ""; changed() }
        OutlinedTextField(secret, { secret = it.take(2048); changed() }, Modifier.fillMaxWidth(), label = { Text("API 密钥（可选）") },
            placeholder = { Text(if(hasKey) "已保存，留空保留" else "请输入密钥") },visualTransformation = PasswordVisualTransformation(),singleLine = true)
        if(hasKey) Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(clear,{ clear = it; changed() }); Text("删除已保存的密钥") }
        if(names.isNotEmpty()) {
            PrefInput("筛选可用模型",filter) { filter = it }
            PrefSelect("可用模型",names.filter { it.contains(filter,true) }.take(100).associateWith { it },model.ifBlank { "可手动填写模型 ID" }) { model = it; revision++ }
        }
        OutlinedButton({ request(false) },enabled = !busy) { Text("刷新列表") }
        PrefInput("模型 ID（可手动填写）",model) { model = it.take(160); revision++ }
        if(info.isNotEmpty()) PrefSmall(info)
        if(progress.isNotEmpty()) PrefSmall(progress)
        PrefButton(if(vision) "保存识图设置" else "保存生图设置",!busy) { request(true) }
    }
}

@Composable internal fun SettingsCDN(ui: Desk) = PrefPage(ui,"资源加速 · CDN") {
    PrefCard {
        PrefHeading("公共资源加速","download")
        PrefSmall("管理家庭网页版的公共模型、图片与引擎。安卓应用优先使用内置文件和已校验的本机更新。")
        PrefLink("版本与公共资源","settings") { ui.go("updates") }
    }
    RemoteSettings(ui,"cdn") { data ->
        var enabled by remember { mutableStateOf(data.optBoolean("enabled")) }
        var url by remember { mutableStateOf(data.lib("baseURL")) }
        var models by remember { mutableStateOf(data.optBoolean("models")) }
        var images by remember { mutableStateOf(data.optBoolean("images")) }
        var engine by remember { mutableStateOf(data.optBoolean("engine")) }
        var local by remember { mutableStateOf(data.optBoolean("lanFirst")) }
        var strategy by remember { mutableStateOf(data.lib("strategy")) }
        var busy by remember { mutableStateOf(false) }
        var status by remember { mutableStateOf("") }
        val scope = rememberCoroutineScope()
        PrefCard {
            PrefToggle("启用 CDN",enabled) { enabled = it }
            PrefInput("HTTPS 资源地址",url) { url = it.trim().take(512) }
            PrefToggle("公共模型",models) { models = it }; PrefToggle("公共图片",images) { images = it }
            PrefToggle("网页引擎",engine) { engine = it }; PrefToggle("局域网优先",local) { local = it }
            PrefSelect("加载策略", mapOf("auto" to "自动","local" to "本地优先","cdn" to "CDN 优先"),strategy) { strategy = it }
            PrefButton("保存加速设置",!busy) {
                val body = JSONObject().put("actor",data.lib("actor")).put("enabled",enabled).put("baseURL",url).put("models",models)
                    .put("images",images).put("engine",engine).put("lanFirst",local).put("strategy",strategy)
                busy = true; status = "正在保存…"
                scope.launch {
                    status = runCatching { withContext(Dispatchers.IO) { ui.store.request("/api/cdn/settings","POST",body) }; "已保存" }.getOrElse { it.message ?: "保存失败" }
                    busy = false
                }
            }
            if(status.isNotEmpty()) PrefSmall(status)
        }
    }
}
