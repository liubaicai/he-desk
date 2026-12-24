package cn.he.desk

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.scale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*

internal val prefInk = Color(0xff252a2e)
internal val prefSea = Color(0xff105671)
internal val prefHint = Color(0xff69554b)
internal val prefLine = Color(0xffead8cd)
internal val prefPaper = Color(0xfffffaf7)
internal val prefIce = Color(0xffe4edf0)
internal val prefPeach = Color(0xfffae4dd)
internal val prefBack = Brush.verticalGradient(listOf(Color(0xfffff9f1), Color(0xfffcf2eb)))
internal val Desk.accountInfo get() = store.session().optJSONObject("account")
internal val Desk.localFamily get() = store.addresses().isEmpty() || store.session().optString("mode") == "local"
internal val Desk.canManageFamily get(): Boolean {
    val auth = SyncNetwork(context).auth
    if (auth.contains("binding") && (!auth.contains("session") || !auth.getBoolean("verified", false))) return false
    return accountInfo?.lib("role") == "admin" || (localFamily && accountInfo == null && !auth.contains("binding"))
}
internal fun roleName(value: String) = when(value) {
    "admin" -> "管理员"
    "editor" -> "编辑成员"
    "viewer" -> "查看成员"
    "remove" -> "移出家庭"
    else -> "家长"
}
internal fun Desk.householdName() = (if (localFamily) home().lib("household") else "").ifBlank {
    accountInfo?.lib("name").orEmpty().ifBlank { if(localFamily) "本机小屋" else "当前家庭" }
}

// Same 24-unit stroke paths as the settings list in the web client.
private val marks = mapOf(
    "home" to "m2 11 10-8 10 8m-3-1v10H5V10m5 10v-6h4v6",
    "identity" to "M4.5 5h15q2 0 2 2v10q0 2-2 2h-15q-2 0-2-2V7q0-2 2-2ZM6.3 10a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0-3.4 0M5 16c.1-2.6 5.9-2.6 6 0m3-6h4m-4 4h4",
    "family" to "M9.3 7a2.7 2.7 0 1 0 5.4 0a2.7 2.7 0 1 0-5.4 0M7 20v-2.5a5 5 0 0 1 10 0V20M4 11a2 2 0 1 0 0-4m16 4a2 2 0 1 1 0-4M2 19v-2a3 3 0 0 1 3-3m17 5v-2a3 3 0 0 0-3-3",
    "heart" to "M12 20.2 4.1 12A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 7.9 5Z",
    "bell" to "M4 17h16l-2-2v-4a6 6 0 0 0-5-5.9V4a1 1 0 0 0-2 0v1.1A6 6 0 0 0 6 11v4zm5.8 2.5a2.2 2.2 0 0 0 4.4 0",
    "shield" to "M12 2.8c3.1 2 6 3 8 3.5v5.2c0 4.8-3.4 8-8 10-4.6-2-8-5.2-8-10V6.3c2-.5 4.9-1.5 8-3.5zM8.7 12l2.2 2.2 4.4-4.4",
    "database" to "M4 5.2a8 3 0 1 0 16 0a8 3 0 1 0-16 0M4 5.2v13.6c0 1.7 3.6 3 8 3s8-1.3 8-3V5.2M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3",
    "download" to "M12 3v13m-5-5 5 5 5-5M4 15v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5",
    "photo" to "M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM14.4 9.2a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0-2.8 0M4 17l5.4-5.1L15 18m-2.5-2 2-1.8L20 19",
    "settings" to "M10 3h4l.5 2.3 1.5.9 2.3-.7 2 3.4-1.7 1.7v1.9l1.7 1.7-2 3.4-2.3-.7-1.5.9-.5 2.3h-4l-.5-2.3-1.5-.9-2.3.7-2-3.4 1.7-1.7v-1.9L3.7 8.9l2-3.4 2.3.7 1.5-.9zM9 11.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0",
    "book" to "M12 5.5C9.2 4 6.1 3.8 3 4.5v14c3.1-.7 6.2-.5 9 1 2.8-1.5 5.9-1.7 9-1v-14c-3.1-.7-6.2-.5-9 1zm0 0v14",
    "draft" to "M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm8 .5V8h4m-9 4h5m-5 4h5",
    "next" to "m9 4 8 8-8 8", "down" to "m4 9 8 8 8-8", "up" to "m4 15 8-8 8 8"
)

@Composable internal fun PrefIcon(name: String, side: Dp = 22.dp) {
    val path = remember(name) { androidx.compose.ui.graphics.vector.PathParser().parsePathString(marks.getValue(name)).toPath() }
    val color = when (name) {
        "heart", "home" -> Color(0xffb6524e)
        "next", "down", "up" -> Color(0xff89766f)
        else -> Color(0xff176581)
    }
    Canvas(Modifier.size(side)) {
        scale(size.width / 24f, pivot = androidx.compose.ui.geometry.Offset.Zero) {
            drawPath(path, color, style = Stroke(1.6f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }
}

@Composable internal fun PrefPhoto(path: String, size: Dp) {
    Picture(path, Modifier.size(size).clip(CircleShape).background(Color(0xffdcecf0)).border(2.dp, Color.White, CircleShape).padding(2.dp))
}
@Composable internal fun PrefArt(name: String, modifier: Modifier) = Picture("/assets/decorations/$name.webp", modifier)
@Composable internal fun PrefSmall(label: String) = Text(label, fontSize = 13.sp, lineHeight = 19.sp, color = prefHint)
@Composable internal fun PrefHeading(label: String, icon: String = "book") {
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        PrefIcon(icon, 20.dp)
        Text(label, fontSize = 17.sp, lineHeight = 22.sp, fontWeight = FontWeight.Bold, color = prefSea)
    }
}
@Composable internal fun PrefCard(padding: Dp = 13.dp, content: @Composable ColumnScope.() -> Unit) {
    Surface(Modifier.fillMaxWidth(), shape = RoundedCornerShape(15.dp), color = prefPaper, contentColor = prefInk,
        border = BorderStroke(1.dp, prefLine), shadowElevation = 1.dp) {
        Column(Modifier.padding(padding), verticalArrangement = Arrangement.spacedBy(if(padding == 0.dp) 0.dp else 9.dp), content = content)
    }
}
@Composable internal fun PrefPage(ui: Desk, title: String, content: @Composable ColumnScope.() -> Unit) {
    WebTitle(title)
    BackHandler { ui.back() }
    val spacing = if (title == "设置") 7.dp else 12.dp
    Column(Modifier.fillMaxSize().background(prefBack).imePadding().verticalScroll(rememberScrollState()).padding(horizontal = 10.dp, vertical = spacing),
        verticalArrangement = Arrangement.spacedBy(spacing)) {
        content()
        Spacer(Modifier.height(10.dp))
    }
}
@Composable internal fun PrefLink(label: String, icon: String = "next", hint: String = "", compact: Boolean = false, click: () -> Unit) {
    Row(Modifier.fillMaxWidth().clickable(onClick = click).heightIn(min = if(compact) 40.dp else 44.dp).padding(horizontal = 12.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(14.dp)) {
        if(icon != "next") PrefIcon(icon, 23.dp)
        Text(label, Modifier.weight(1f), fontSize = 17.sp, lineHeight = 22.sp, fontWeight = FontWeight.Bold, color = prefInk)
        if(hint.isNotBlank()) PrefSmall(hint)
        PrefIcon("next", 15.dp)
    }
}
@Composable internal fun PrefFold(label: String, icon: String = "book", hint: String = "", initial: Boolean = false, content: @Composable ColumnScope.() -> Unit) {
    var expanded by rememberSaveable { mutableStateOf(initial) }
    PrefCard(0.dp) {
        Row(Modifier.fillMaxWidth().padding(4.dp).clip(RoundedCornerShape(11.dp))
            .background(if(expanded) prefIce else Color(0xfff8eee4)).clickable { expanded = !expanded }.heightIn(min = 44.dp).padding(horizontal = 9.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(9.dp)) {
            PrefIcon(icon)
            Row(Modifier.weight(1f),verticalAlignment = Alignment.CenterVertically,horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                Text(label, Modifier.weight(1f,false), fontWeight = FontWeight.Bold, fontSize = 17.sp, color = prefInk)
                if(hint.isNotEmpty()) PrefSmall(hint)
            }
            PrefIcon(if(expanded) "up" else "down", 16.dp)
        }
        if(expanded) Column(Modifier.padding(horizontal = 13.dp).padding(bottom = 10.dp), verticalArrangement = Arrangement.spacedBy(6.dp), content = content)
    }
}
@Composable internal fun PrefSelect(label: String, items: Map<String,String>, selected: String, set: (String) -> Unit) {
    var pop by remember { mutableStateOf(false) }
    Box {
        Row(Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).background(Color.White).border(1.dp, prefLine, RoundedCornerShape(12.dp))
            .clickable { pop = true }.heightIn(min = 46.dp).padding(horizontal = 12.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if(label.isNotEmpty()) Text(label, Modifier.weight(1f), color = prefInk)
            Text(items[selected] ?: selected, if(label.isEmpty()) Modifier.weight(1f) else Modifier.widthIn(max = 175.dp), color = prefSea, maxLines = 2, overflow = TextOverflow.Ellipsis)
            PrefIcon("down", 15.dp)
        }
        DropdownMenu(pop, { pop = false }, modifier = Modifier.heightIn(max = 320.dp)) {
            items.forEach { (value, text) -> DropdownMenuItem({ Text(text) }, { pop = false; set(value) }) }
        }
    }
}
@Composable internal fun PrefButton(label: String, enabled: Boolean = true, action: () -> Unit) {
    Button(action, Modifier.fillMaxWidth().heightIn(min = 46.dp), enabled = enabled, colors = ButtonDefaults.buttonColors(containerColor = Color(0xff306c80))) {
        Text(label, fontSize = 16.sp, fontWeight = FontWeight.Bold)
    }
}
@Composable internal fun PrefConfirm(question: String, body: String, cancel: () -> Unit, confirm: () -> Unit) {
    AlertDialog(onDismissRequest = cancel, title = { Text(question) }, text = { Text(body) },
        confirmButton = { TextButton(confirm) { Text("确认") } }, dismissButton = { TextButton(cancel) { Text("取消") } })
}

@Composable private fun FamilyBanner(ui: Desk) {
    val home = ui.home()
    val parent = ui.accountInfo
    val shape = RoundedCornerShape(16.dp)
    Box(Modifier.fillMaxWidth().heightIn(min = 90.dp).clip(shape).border(1.dp, Color(0xffebcfb9), shape)
        .background(Brush.linearGradient(listOf(Color(0xfff6e4d2), Color(0xfffff9f2), Color(0xfff5d6ae))))) {
        PrefArt("m38-family-frame-original", Modifier.align(Alignment.TopEnd).fillMaxWidth(.27f))
        PrefArt("m38-family-whale-original", Modifier.align(Alignment.BottomEnd).fillMaxWidth(.22f))
        PrefArt("m38-family-wave-original", Modifier.align(Alignment.BottomStart).fillMaxWidth(.52f))
        Row(Modifier.fillMaxWidth().align(Alignment.Center).padding(horizontal = 12.dp, vertical = 13.dp), verticalAlignment = Alignment.CenterVertically) {
            Row(Modifier.weight(1.13f).clickable { ui.go("settings/account") }.heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Image(androidx.compose.ui.res.painterResource(R.drawable.whale), null,
                    Modifier.size(42.dp).clip(CircleShape).border(2.dp, Color.White, CircleShape))
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(ui.householdName(), Modifier.weight(1f, false), fontSize = 17.sp, lineHeight = 20.sp, fontWeight = FontWeight.Bold, color = Color(0xff163a49))
                        PrefIcon("home", 14.dp)
                    }
                    Text(if(ui.localFamily) "独立模式 · 本机资料" else if(parent == null) "未登录" else "家长：${parent.lib("nickname").ifBlank { parent.lib("email") }} · ${roleName(parent.lib("role"))}",
                        color = prefHint, fontSize = 12.sp, lineHeight = 15.sp)
                }
            }
            VerticalDivider(Modifier.padding(start = 9.dp).height(50.dp), color = Color(0xffddc7b7))
            Column(Modifier.weight(1f).clickable { ui.go("profile") }.heightIn(min = 48.dp).padding(start = 10.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("当前孩子", fontSize = 12.sp, lineHeight = 16.sp, color = prefHint)
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    PrefPhoto(avatarPath(if(ui.readOnly) "" else home.lib("avatarPreset")), 28.dp)
                    Text(home.lib("nickname").ifBlank { "未设置昵称" }, fontSize = 17.sp, lineHeight = 21.sp, fontWeight = FontWeight.Bold, color = Color(0xff163a49))
                }
            }
        }
    }
}

@Composable internal fun SettingsHome(ui: Desk) = PrefPage(ui, "设置") {
    val admin = ui.canManageFamily
    FamilyBanner(ui)
    @Composable fun links(vararg rows: Triple<String, String, String>?) {
        PrefCard(0.dp) {
            rows.filterNotNull().forEachIndexed { index, (label, icon, route) ->
                if(index > 0) HorizontalDivider(Modifier.padding(horizontal = 12.dp), thickness = Dp.Hairline, color = Color(0xffece0d7))
                PrefLink(label, icon, compact = true) { ui.go(route) }
            }
        }
    }
    @Composable fun group(name: String, icon: String, tint: Color, body: @Composable () -> Unit) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Box(Modifier.background(tint, CircleShape).padding(horizontal = 12.dp, vertical = 3.dp)) { PrefHeading(name, icon) }
            body()
        }
    }
    group("宝宝与家庭", "family", Color(0xffedf0ec)) {
        links(Triple("宝宝资料", "identity", "profile"), Triple("家庭成员", "family", "family"))
    }
    group("使用偏好", "heart", prefPeach) {
        links(Triple("偏好与提醒", "bell", "preferences"), Triple("隐私与 AI 授权", "shield", "privacy"),
            if(admin) Triple("衣物与图书 · AI 服务", "photo", "settings/garment-ai") else null)
    }
    group("数据管理", "database", prefIce) {
        links(if(admin) Triple("导出与备份", "download", "settings/data") else null,
            if(admin) Triple("照片与模型", "photo", "settings/assets") else null, Triple("后台任务", "settings", "tasks/jobs"))
    }
    var more by rememberSaveable { mutableStateOf(false) }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Row(Modifier.fillMaxWidth().clip(CircleShape).background(prefIce).clickable { more = !more }.heightIn(min = 44.dp).padding(horizontal = 12.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
            PrefHeading("归档与帮助")
            PrefIcon(if(more) "up" else "down", 15.dp)
        }
        if(more) links(Triple("成长收藏箱与归档", "book", "archive"), if(!ui.readOnly) Triple("录入草稿", "draft", "tasks/drafts") else null,
            Triple("家长账号与安全", "identity", "settings/account"), Triple("帮助与产品说明", "book", "settings/help"))
    }
    PrefCard(0.dp) {
        PrefLink("检查更新", "download", "v${BuildConfig.VERSION_NAME}") { ui.go("updates") }
    }
    if(ui.home().optBoolean("demo", false)) Text("演示数据", Modifier.align(Alignment.CenterHorizontally), color = prefHint, fontSize = 12.sp)
}
