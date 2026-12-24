package cn.he.desk

import android.content.Intent
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.*
import kotlinx.coroutines.*
import org.json.JSONArray
import org.json.JSONObject
import java.time.YearMonth

private fun payload(vararg entries: Pair<String,Any>) = JSONObject().apply { entries.forEach { (k,v) -> put(k,v) } }
private val familyRoles = mapOf("admin" to "管理员", "editor" to "编辑成员", "viewer" to "查看成员", "remove" to "移出家庭")
private fun familyTime(time: Long) = java.text.SimpleDateFormat("yyyy-MM-dd HH:mm", java.util.Locale.CHINA).format(java.util.Date(time))

private class FamilyController(val ui: Desk, val scope: CoroutineScope) {
    var session by mutableStateOf(ui.store.session())
    val account get() = session.optJSONObject("account")
    val local get() = ui.localFamily
    val offline get() = ui.store.addresses().isEmpty()
    var members by mutableStateOf(JSONObject())
    var devices by mutableStateOf(JSONObject())
    var invite by mutableStateOf(JSONObject())
    var link by mutableStateOf("")
    var busy by mutableStateOf(false)
    var status by mutableStateOf("")
    var question by mutableStateOf("")
    var onConfirm: () -> Unit = {}
    fun confirm(title: String, action: () -> Unit) { question = title; onConfirm = action }
    fun request(path: String, body: JSONObject? = null, done: (JSONObject) -> Unit = {}) {
        if (busy) return
        val user = account
        val headers = buildMap<String,String> {
            if (!local && user != null) {
                val uid = user.lib("id")
                if(body != null) put("x-he-account-context",uid)
                if(path.startsWith("invite/") || path == "accept") put("x-he-invite-account",uid)
                if(path in listOf("new-invite","revoke-invite")) put("x-he-invite-scope",JSONArray(listOf(uid,user.lib("home"))).toString())
                if(path in listOf("rename","member","leave")) put("x-he-household-action-scope", JSONArray(listOf(uid,user.lib("home"),user.lib("role"))).toString())
            }
        }
        busy = true; status = "正在连接…"
        scope.launch {
            try {
                val result = withContext(Dispatchers.IO) {
                    JSONObject(ui.store.request("/api/family/$path", if(body == null) "GET" else "POST",body,headers))
                }
                session = ui.store.session(); ui.refresh()
                status = when(path) {
                    "code" -> "验证码已发送，请查看邮箱"
                    "devices" -> { devices = result; "" }
                    "members" -> { members = result; "" }
                    "logout" -> "已退出，本机资料已锁定"
                    else -> if(body != null) "已更新" else ""
                }
                busy = false
                if(status.isNotBlank()) ui.message(status)
                done(result)
            } catch (e: CancellationException) { throw e }
            catch (e: Exception) {
                busy = false; status = e.message ?: "连接失败，请重试"; session = ui.store.session(); ui.refresh(); ui.message(status)
            }
        }
    }
}

@Composable internal fun SettingsFamily(ui: Desk) {
    val scope = rememberCoroutineScope()
    val f = remember(ui.route) { FamilyController(ui,scope) }
    val route = ui.route
    val account = f.account
    val screen = when {
        route == "settings/invite" -> "接受家庭邀请"
        route == "settings/onboarding" && account?.lib("home").isNullOrBlank() -> "建立小屋"
        route == "settings/login" && (account == null || f.local) -> "家长登录"
        route == "settings/account" -> "家长账号"
        else -> "家庭成员"
    }
    LaunchedEffect(route) {
        if(!f.offline) f.request("session") {
            if(f.account != null) {
                if(screen == "家庭成员") f.request("members")
                if(screen == "家长账号" && !f.local) f.request("devices")
            }
        }
    }
    PrefPage(ui,screen) {
        if(f.busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        if(f.status.isNotEmpty()) PrefSmall(f.status)
        when {
            screen == "接受家庭邀请" -> AcceptInvite(f)
            screen == "家长登录" -> FamilyLogin(f)
            screen == "建立小屋" && (f.local || account != null) -> SetupHome(f)
            screen == "家长账号" -> AccountPanel(f)
            else -> MembersPanel(f)
        }
        if(!f.local && account == null && screen != "家长登录") PrefButton("邮箱登录",!f.busy) { ui.go("settings/login") }
        if(!f.local && account != null && account.isNull("home") && screen != "建立小屋") {
            PrefButton("建立小屋") { ui.go("settings/onboarding") }
            if(screen != "接受家庭邀请") PrefLink("我有家庭邀请", "family") { ui.go("settings/invite") }
        }
        if(screen != "建立小屋") {
            PrefCard(0.dp) {
                PrefLink("服务器与同步", "database") { ui.go("sync") }
                if(f.offline && screen != "家长登录") PrefLink("家长登录", "identity") { ui.go("settings/login") }
                if(screen == "家庭成员") PrefLink("家长账号与安全", "shield") { ui.go("settings/account") }
            }
        }
    }
    if(f.question.isNotEmpty()) PrefConfirm(f.question,"请核对当前家庭和账号，确认后将立即生效。",{ f.question = "" }) {
        f.question = ""; f.onConfirm()
    }
}

@Composable private fun MembersPanel(f: FamilyController) {
    val ui = f.ui
    val account = f.account
    val admin = account?.lib("role") == "admin"
    val name = f.members.lib("name").ifBlank { ui.householdName() }
    var editing by rememberSaveable { mutableStateOf(false) }
    var draft by rememberSaveable(name) { mutableStateOf(name) }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.Center) {
        PrefArt("m41-home-left-original",Modifier.size(78.dp,55.dp))
        Text(name,Modifier.weight(1f,false), style = HouseStyle.type(22, true), color = prefSea)
        if(admin || f.local) HouseButton("编辑", compact = true) { editing = !editing }
        PrefArt("m41-home-right-original",Modifier.size(76.dp,55.dp))
    }
    if(editing && (admin || f.local)) PrefCard {
        PrefInput("小屋名称",draft) { draft = it.take(40) }
        PrefButton("保存名称",!f.busy && draft.isNotBlank()) {
            if(f.offline) { ui.save("settings",JSONObject(ui.home().toString()).put("household",draft.trim())); editing = false }
            else f.request("rename",payload("name" to draft.trim())) { editing = false; f.request("members") }
        }
    }
    if(f.local && (if(f.offline) ui.home().lib("household").isEmpty() else account?.isNull("home") == true)) {
        PrefLink("设置小屋","home") { ui.go("settings/onboarding") }
    }
    val members = if(f.offline) listOf(payload("nickname" to "本机家长","role" to "admin","id" to "local")) else f.members.optJSONArray("members").records()
    PrefCard {
        Box(Modifier.fillMaxWidth().background(prefIce,RoundedCornerShape(HouseStyle.control)).padding(HouseStyle.gap)) { PrefHeading("已加入（${members.size}）","family") }
        for(person in members) key(person.lib("id")) {
            val id = person.lib("id"); val role = person.lib("role"); val self = f.local || id == account?.lib("id")
            Row(verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                PrefPhoto("/assets/brand/mark-light.svg",38.dp)
                Column(Modifier.weight(1f)) {
                    Text(person.lib("nickname") + if(self) "（我）" else "", style = HouseStyle.type(16, true))
                    PrefSmall(when(role) { "admin" -> "可管理家庭、成员与邀请"; "editor" -> "可查看、添加与编辑家庭内容"; else -> "仅可查看共享内容，不能编辑" })
                }
                PrefSmall(roleName(role))
            }
            if(admin && !f.local && !self) PrefSelect("管理成员",familyRoles,role) { next ->
                if(role != next) f.confirm("将${person.lib("nickname")}的权限改为${roleName(next)}？") {
                    f.request("member",payload("id" to id,"role" to next,"expectedRole" to role)) { f.request("members") }
                }
            }
        }
        if(!f.offline && account != null) HouseButton("刷新成员", compact = true, enabled = !f.busy) { f.request("members") }
    }
    if(f.local) HouseCard(color = Color(0xffffeed7)) { PrefSmall("目前只供此设备使用。家庭邀请需要启用邮箱登录。") }
    else if(admin) InvitePanel(f) else if(account != null) PrefSmall("仅家庭管理员可查看完整成员及管理邀请。")
    Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.SpaceBetween,verticalAlignment = Alignment.CenterVertically) {
        PrefArt("m41-footer-books-original",Modifier.size(78.dp,44.dp))
        if(!f.local && !account?.lib("home").isNullOrBlank()) HouseButton("退出此家庭", compact = true) {
            f.confirm("退出此家庭？") { f.request("leave",JSONObject()) { ui.go("settings/account") } }
        }
        PrefArt("m41-footer-whale-original",Modifier.size(84.dp,44.dp))
    }
}

@Composable private fun InvitePanel(f: FamilyController) {
    var role by rememberSaveable { mutableStateOf("editor") }
    var days by rememberSaveable { mutableStateOf("7") }
    var email by rememberSaveable { mutableStateOf("") }
    val invites = f.members.optJSONArray("invites").records()
    PrefCard {
        PrefHeading("待接受邀请（${invites.size}）","family")
        for(i in invites) Row(verticalAlignment = Alignment.CenterVertically) {
            Text(roleName(i.lib("role"))+" · "+familyTime(i.optLong("expires")),Modifier.weight(1f), style = HouseStyle.type(13))
            HouseButton("撤销邀请", compact = true) {
                f.confirm("撤销这条邀请？") { f.request("revoke-invite",payload("id" to i.lib("id"))) { f.link = ""; f.request("members") } }
            }
        }
    }
    PrefCard {
        PrefHeading("邀请新成员","family")
        PrefSelect("选择成员角色",mapOf("editor" to "编辑成员","viewer" to "查看成员"),role) { role = it }
        PrefFold("有效期与指定邮箱","bell") {
            PrefInput("指定接收邮箱（选填）",email) { email = it.take(254) }
            PrefSelect("有效期",mapOf("1" to "1 天","3" to "3 天","7" to "7 天"),days) { days = it }
        }
        PrefButton("生成邀请链接",!f.busy) {
            f.request("new-invite",payload("role" to role,"days" to days,"email" to email.trim())) {
                f.link = f.ui.store.addresses().first() + it.getString("path"); f.request("members")
            }
        }
        PrefSmall("链接需手动分享，不会自动发送。至少保留一位管理员。")
        if(f.link.isNotBlank()) {
            OutlinedTextField(f.link,{},Modifier.fillMaxWidth(),readOnly = true,label = { Text("邀请链接") }, shape = RoundedCornerShape(HouseStyle.control))
            HouseButton("分享邀请链接", compact = true) {
                val send = Intent(Intent.ACTION_SEND).apply { type="text/plain"; putExtra(Intent.EXTRA_TEXT,f.link) }
                f.ui.context.startActivity(Intent.createChooser(send,"分享邀请").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
        }
    }
}

@Composable private fun FamilyLogin(f: FamilyController) {
    val ui = f.ui
    Picture("/assets/backgrounds/bg-login-house-art.webp",Modifier.fillMaxWidth().height(132.dp))
    Column(Modifier.fillMaxWidth().padding(horizontal=HouseStyle.inset),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(HouseStyle.section)) {
        Text("欢迎回到小鲸成长屋", style = HouseStyle.type(28, true), color = prefInk)
        Text("用邮箱，安心开启家庭小屋", style = HouseStyle.type(15, true), color = prefHint)
        if(f.local) {
            HouseCard(color = Color(0xffffefd6)) {
                Text("当前是本机模式", style = HouseStyle.type(16, true), color = prefInk)
                PrefSmall("不用邮箱，资料只保存在当前设备。")
            }
            val hasHouse = if(f.offline) ui.home().lib("household").isNotBlank() else !f.account?.lib("home").isNullOrBlank()
            PrefButton(if(hasHouse) "进入我的小屋" else "建立本机小屋") { ui.go(if(hasHouse) "today" else "settings/onboarding") }
            if(!hasHouse) PrefLink("先看看演示") { ui.go("today") }
            PrefSmall("使用邮箱前，请在服务器与同步中配置已启用邮箱登录的家庭服务。")
        } else {
            var email by rememberSaveable { mutableStateOf("") }
            var code by remember { mutableStateOf("") }
            var agreed by rememberSaveable { mutableStateOf(false) }
            PrefInput("家长邮箱",email) { email = it.trim().take(254); code = "" }
            PrefInput("验证码",code) { code = it.filter(Char::isDigit).take(6) }
            HouseButton("发送验证码", enabled = !f.busy && email.contains('@')) { f.request("code",payload("email" to email)) }
            PrefButton("验证并登录", agreed && !f.busy && code.length == 6 && email.contains('@')) {
                f.request("verify",payload("email" to email,"code" to code)) {
                    code = ""; ui.go(if(f.account?.isNull("home") == true) "settings/onboarding" else "family")
                }
            }
            PrefSmall("首次验证将创建家长账号")
            Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(agreed,{ agreed = it }); Text("我已阅读并同意") }
        }
        HouseActionRow {
            HouseButton("《隐私政策》", actionCell(), compact = true) { ui.go("settings/help/privacy") }
            HouseButton("《服务条款》", actionCell(), compact = true) { ui.go("settings/help/terms") }
        }
    }
    Picture("/assets/backgrounds/bg-login-original-footer.webp",Modifier.fillMaxWidth().height(78.dp))
}

@Composable private fun AcceptInvite(f: FamilyController) {
    var token by remember { mutableStateOf("") }
    PrefCard {
        PrefArt("m42-brand-original",Modifier.fillMaxWidth().height(45.dp))
        PrefHeading("加入家庭小屋","family")
        PrefInput("邀请链接",token) { token = it.trim().substringAfterLast('/'); f.invite = JSONObject() }
        PrefButton("核对邀请", token.matches(Regex("[a-zA-Z0-9_-]{43}")) && !f.busy && !f.offline) {
            val checked = token
            f.request("invite/$checked") { if(token == checked) f.invite = it }
        }
        val result = f.invite
        when(result.lib("status")) {
            "valid" -> {
                Text("${result.lib("inviter")} 邀请你加入 ${result.lib("name")} · ${roleName(result.lib("role"))}")
                PrefSmall("有效至 ${familyTime(result.optLong("expires"))}")
                PrefButton("加入家庭", !f.busy && !f.local && f.account != null) { f.request("accept",payload("token" to token)) { f.ui.go("family") } }
            }
            "member" -> PrefLink("已加入，查看家庭成员") { f.ui.go("family") }
            "" -> PrefSmall("请使用邀请所属的家庭服务和家长邮箱。")
            else -> Text("邀请已失效、已使用或当前账号不匹配，请联系邀请人。")
        }
    }
}

@Composable private fun SetupHome(f: FamilyController) {
    val ui = f.ui
    var step by rememberSaveable { mutableIntStateOf(0) }
    var draft by rememberSaveable { mutableStateOf((f.session.optJSONObject("draft") ?: JSONObject()).toString()) }
    val d = remember(draft) { JSONObject(draft) }
    fun put(k:String,v:String) { draft = JSONObject(draft).put(k,v).toString() }
    BackHandler(step > 0) { step-- }
    PrefCard {
        Text("1  家庭      2  宝贝      3  偏好",color = prefSea)
        PrefHeading(listOf("给小屋起个名字","先认识一下小宝贝","让小屋更顺手")[step],"home")
        when(step) {
            0 -> {
                PrefInput("家庭名称",d.lib("name")) { put("name",it.take(40)) }
                PrefSmall("这是家人加入后看到的名字。")
            }
            1 -> {
                val preset = d.lib("avatarPreset").ifBlank { "toddler" }
                PrefPhoto(avatarPath(preset),62.dp)
                PrefSelect("预设头像",mapOf("whale" to "小鲸玩偶","toddler" to "卡通宝宝"),preset) { put("avatarPreset",it) }
                PrefInput("昵称",d.lib("nickname")) { put("nickname",it.take(24)) }
                PrefInput("出生月份 · YYYY-MM",d.lib("birth")) { put("birth",it.take(7)) }
                PrefFold("身高体重 · 选填","draft") {
                    PrefInput("身高（厘米）",d.lib("height")) { put("height",it) }
                    PrefInput("体重（公斤）",d.lib("weight")) { put("weight",it) }
                }
            }
            2 -> {
                PrefInput("所在城市（选填）",d.lib("city")) { put("city",it.take(32)) }
                PrefSelect("字体",mapOf("normal" to "标准","large" to "大字"),d.lib("displayScale").ifBlank { "normal" }) { put("displayScale",it) }
                PrefSelect("动态效果",mapOf("normal" to "标准","reduce" to "减少动态"),d.lib("motion").ifBlank { "normal" }) { put("motion",it) }
            }
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
            PrefArt("prop-house-lamp-thumb",Modifier.size(54.dp)); Text(d.lib("name").ifBlank { "我的小屋" }, Modifier.weight(1f)); PrefArt("prop-whale-plush",Modifier.size(48.dp))
        }
        PrefButton(listOf("继续，认识宝贝 →","继续，设置偏好 →","完成，进入小屋 →")[step],!f.busy) {
            runCatching {
                require(d.lib("name").isNotBlank()) { "请填写家庭名称" }
                if(step > 0) {
                    val month = runCatching { YearMonth.parse(d.lib("birth")) }.getOrNull()
                    require(d.lib("nickname").isNotBlank() && month != null && month.year >= 1900 && month <= YearMonth.from(profileToday())) { "请核对昵称和出生月份" }
                    for(field in profileDimensions.take(2)) {
                        val value = d.lib(field.key)
                        require(value.isBlank() || value.toDoubleOrNull()?.let { it in field.range } == true) { "请核对${field.label}" }
                    }
                }
                val input = JSONObject(draft).put("finish",step == 2).put("avatarPreset",d.lib("avatarPreset").ifBlank { "toddler" })
                if(!f.offline) f.request("setup",input) { if(step < 2) step++ else { ui.store.schedule(); ui.go("today") } }
                else if(step < 2) step++ else {
                    check(!ui.readOnly) { "当前账号仅可查看" }
                    val row = JSONObject(ui.home().toString()).put("household",d.lib("name").trim()).put("demo",false)
                    for(k in listOf("nickname","birth","avatarPreset","city","displayScale","motion")) if(input.has(k)) row.put(k,input.lib(k))
                    for(k in listOf("height","weight")) d.lib(k).toDoubleOrNull()?.let { row.put(k,it) }
                    ui.store.save("settings",row); ui.refresh(); ui.go("today")
                }
            }.onFailure { ui.message(it.message ?: "请检查输入") }
        }
        if(step > 0) HouseButton("上一步", compact = true, enabled = !f.busy) { step-- }
        PrefLink("我有家庭邀请","family") { ui.go("settings/invite") }
    }
}

@Composable private fun AccountPanel(f: FamilyController) {
    val ui = f.ui; val user = f.account; val signed = !f.local && user != null
    val email = user?.lib("email").orEmpty()
    Row(Modifier.fillMaxWidth().houseCard(Color(0xffffedd9)).padding(HouseStyle.inset),
        verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
        PrefPhoto("/assets/brand/mark-light.svg",60.dp)
        Column(Modifier.weight(1f)) {
            Text(user?.lib("nickname").orEmpty().ifBlank { if(f.local) "本机家长" else "家长" }, style = HouseStyle.type(20, true))
            PrefSmall(email.ifBlank { "无邮箱会话" }); PrefSmall(if(f.local) "本机使用" else if(signed) "已验证" else "未登录")
        }
        PrefArt(if(f.local) "prop-whale-plush" else "m49-account-original",Modifier.size(63.dp))
    }
    PrefCard {
        PrefHeading("账号信息","identity")
        if(signed) {
            var nick by rememberSaveable(user?.lib("id")) { mutableStateOf(user?.lib("nickname").orEmpty()) }
            PrefFold("家长昵称","identity") {
                PrefInput("家长昵称",nick) { nick = it.take(32) }
                PrefButton("保存昵称",!f.busy && nick.isNotBlank()) { f.request("nickname",payload("nickname" to nick)) }
            }
        }
        Text("登录邮箱    " + email.ifBlank { if(f.local) "本机模式 · 无邮箱会话" else "未登录" })
        if(signed) PrefFold("更换邮箱","shield") { AccountVerify(f,true) }
        HorizontalDivider(color = prefLine)
        PrefLink("所属家庭", "family", if(f.local) ui.householdName() else user?.lib("name").orEmpty().ifBlank { "未加入" }) { ui.go("family") }
    }
    PrefCard {
        PrefHeading("登录设备","settings")
        if(f.local) PrefSmall("当前仅在本机使用，没有可远程退出的登录设备。")
        if(signed) {
            val devices = f.devices.optJSONArray("devices").records()
            val current = devices.firstOrNull { it.optBoolean("current") }
            val others = devices.filterNot { it.optBoolean("current") }
            devices.sortedByDescending { it.optBoolean("current") }.forEach { d ->
                Text(d.lib("device") + if(d.optBoolean("current")) " · 当前设备" else "")
                PrefSmall("登录于 ${familyTime(d.optLong("created"))}")
            }
            if(current != null && others.isNotEmpty()) HouseButton("退出其他设备", compact = true) {
                f.confirm("退出其他设备？") {
                    f.request("revoke-devices",payload("currentId" to current.lib("id"), "deviceIds" to JSONArray(others.map { it.lib("id") }))) { f.request("devices") }
                }
            }
            HouseButton("刷新登录设备", compact = true, enabled = !f.busy) { f.request("devices") }
        }
    }
    if(signed) HouseButton("退出登录", Modifier.fillMaxWidth()) {
        f.confirm("退出登录并锁定本机资料？") { f.request("logout",JSONObject()) { ui.go("settings/login") } }
    }
    PrefCard {
        PrefHeading("注销账号","shield")
        PrefSmall(if(f.local) "本机模式未创建邮箱账号。" else "若是唯一管理员，请先交接家庭管理权。")
        PrefFold("查看注销说明","shield") {
            PrefSmall("注销本人账号不会删除共享家庭数据。唯一管理员需先交接管理权。")
            if(signed) AccountVerify(f,false)
        }
    }
    if(ui.canManageFamily) PrefLink("导出记录","download") { ui.go("settings/data") }
}

@Composable private fun AccountVerify(f: FamilyController, change: Boolean) {
    var email by remember { mutableStateOf("") }; var code by remember { mutableStateOf("") }; var next by remember { mutableStateOf("") }
    PrefInput("原邮箱验证码",code) { code = it.filter(Char::isDigit).take(6) }
    HouseButton("发送原邮箱验证码", compact = true, enabled = !f.busy) { f.request("code",payload("purpose" to "confirm")) }
    if(change) {
        PrefInput("新邮箱",email) { email = it.trim(); next = "" }
        PrefInput("新邮箱验证码",next) { next = it.filter(Char::isDigit).take(6) }
        HouseButton("发送新邮箱验证码", compact = true, enabled = !f.busy) { f.request("code",payload("purpose" to "change","email" to email)) }
    }
    PrefButton(if(change) "确认更换邮箱" else "验证并注销本人账号", !f.busy && code.length == 6 && (!change || next.length == 6)) {
        f.confirm(if(change) "更换登录邮箱并退出其他设备？" else "永久注销本人账号？") {
            if(change) f.request("change-email",payload("code" to code,"email" to email,"newCode" to next)) {
                code = ""; next = ""; email = ""; f.request("devices")
            } else f.request("delete-account",payload("code" to code)) { f.ui.go("settings/login") }
        }
    }
}
