package cn.he.desk

import android.content.ClipData
import android.content.ClipboardManager
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import kotlinx.coroutines.*
import org.json.JSONObject

@Composable internal fun SettingsPrivacy(ui: Desk) {
    val connected = ui.store.addresses().isNotEmpty()
    var status by remember { mutableStateOf<JSONObject?>(null) }
    var confirm by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    LaunchedEffect(connected) {
        if (connected) runCatching { withContext(Dispatchers.IO) { JSONObject(ui.store.request("/api/garment-ai/status")) } }
            .onSuccess { status = it }.onFailure { error = "无法读取家庭服务授权状态，请检查连接。" }
    }
    val vision = status?.optBoolean("vision") == true
    val image = status?.optBoolean("image") == true
    val unknown = connected && status == null
    PrefPage(ui,"隐私与 AI 授权") {
        Row(Modifier.fillMaxWidth().background(if(vision || image) prefPeach else prefIce,RoundedCornerShape(14.dp)).padding(start = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            PrefIcon("shield")
            Column(Modifier.weight(1f).padding(start=8.dp)) {
                Text(when { unknown -> "授权状态待确认"; vision || image -> "已开启外部增强"; else -> "未开启外部增强" },fontSize = 17.sp,fontWeight = FontWeight.Bold)
                PrefSmall(listOfNotNull(if(vision) "识图" else null,if(image) "图像生成" else null).joinToString("、").ifBlank { if(unknown) error else "本地处理" })
            }
            PrefArt("m44-privacy-original",Modifier.size(127.dp,66.dp))
        }
        listOf("衣物照片识别","图书照片识别","衣物 3D 生成").forEachIndexed { i,label ->
            val enabled = if(i == 2) image else vision
            PrefCard(8.dp) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
                    Picture("/assets/"+listOf("samples/garments/sample-garment-cardigan-blue-thumb.webp","samples/books/sample-book-animal-friends-thumb.webp","decorations/decoration-little-book.svg")[i], Modifier.size(47.dp))
                    Column(Modifier.weight(1f)) {
                        Text(label,fontWeight = FontWeight.Bold)
                        PrefSmall(listOf("发送  衣物抠图和录入预览","发送  图书照片预览","发送  衣物抠图")[i])
                        PrefSmall(listOf("用途  衣物资料、版型和主色","用途  识别书目和生成封面","用途  增强纹理")[i])
                    }
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Switch(enabled,null,enabled = false,modifier = Modifier.height(29.dp))
                        PrefSmall(if(unknown) "未知" else if(enabled) "已启用" else "未启用")
                    }
                }
                PrefFold("查看处理规则","shield") {
                    PrefSmall(listOf("启用识图后，建模时发送去背景的衣物正背图。录入识图开启时还会发送含背景的照片预览。",
                        "识图时按录入页选择发送封面、版权页或目录等预览。生成封面需另行开启生图并确认。",
                        "默认使用本机模板。开启增强后会发送去背景的衣物图，请避开人脸与私人信息。")[i])
                    if(!ui.readOnly) PrefLink(listOf("录入衣物","录入图书","查看试穿")[i]) { ui.go(listOf("capture/garments","capture/books","tryon")[i]) }
                }
            }
        }
        PrefCard {
            Text("已启用的外部查询",fontWeight = FontWeight.Bold)
            PrefSmall("打开本页不会发起天气查询。")
            PrefFold("逐时天气 · Open-Meteo","bell") { PrefSmall("按手动填写的城市和日期查询，可能通过家庭服务或直接请求天气服务。不会读取设备精确定位。") }
            Text("撤回与已提交任务",fontWeight = FontWeight.Bold)
            PrefSmall("管理员可在衣物与图书 · AI 服务中分别关闭识图和图像生成。关闭后停止新的发送，已发出的图片无法撤回，留存时间由相应服务商决定。")
        }
        Row(Modifier.fillMaxWidth(),horizontalArrangement = Arrangement.SpaceBetween) {
            if(ui.canManageFamily) OutlinedButton({ ui.go("settings/assets") }, contentPadding = PaddingValues(8.dp)) { Text("管理素材") }
            OutlinedButton({ ui.go("tasks/jobs") },contentPadding = PaddingValues(8.dp)) { Text("查看任务") }
            OutlinedButton({ ui.go("settings/account") },contentPadding = PaddingValues(8.dp)) { Text("账号和注销") }
        }
        if(ui.canManageFamily) PrefButton("衣物与图书 · AI 服务") { ui.go("settings/garment-ai") }
        PrefLink("查看隐私说明","shield") { ui.go("settings/help/privacy") }
        PrefFold("本机数据管理","database") {
            PrefSmall("更换家庭前，请先同步或导出本机记录。")
            TextButton({ confirm = true }) { Text("清除本机数据",color = MaterialTheme.colorScheme.error) }
        }
    }
    if(confirm) PrefConfirm("清除本机数据？","将永久清除本机记录、照片、登录信息及 ${ui.store.pending()} 条待同步变更。不会删除家庭服务器数据。", { confirm = false }) {
        confirm = false
        runCatching { ui.store.resetLocal(); ui.refresh(); ui.go("today") }.onFailure { ui.message(it.message ?: "清除失败") }
    }
}

private data class HelpEntry(val id:String,val title:String,val body:String,val search:String = "")
private val helpTopics = listOf(
    HelpEntry("photo","衣服正反面怎么拍？","衣物正面、背面与洗标分开拍。图书先拍封面，可选补拍版权页、目录或套装外盒。光线均匀，物品铺平，避免拍进孩子、姓名或住址。读不到条码也可手工录入。","拍照 扫条码 ISBN 录入识别"),
    HelpEntry("photo-format","相册里的 HEIC 照片为什么打不开？","照片格式支持取决于系统解码能力。无法读取时，可另存为 JPEG 或 PNG 再选，也可手动录入。","HEIF 上传失败"),
    HelpEntry("photo-task","图书照片核对会自动录入吗？","不会。先保存草稿，之后从后台任务或录入草稿继续确认书名、ISBN 和版本，再提交入库。","任务 草稿"),
    HelpEntry("label-size","怎么从衣物标签读尺码？","先补拍并保存标签，再对照实物核对候选尺码，读不清时可手动填写。","OCR 尺码"),
    HelpEntry("try-on","3D 试穿说明","试穿只用模板展示外观和搭配，不判断实际合身。内置模型不需要宝宝照片。","换装 穿搭 模特 三维"),
    HelpEntry("spending","套装图书怎么记账？","套装按一笔实际购买记录，子册不重复记账。退款按实际到账日期记录。礼物、待补价格与实付 0 元是不同状态。","支出 账本 退钱 买书"),
    HelpEntry("growth","读完一本书会点亮什么？","共读记录表示接触过的主题，家长观察与动手尝试分别记录，不用一次共读推断孩子掌握了技能。","亲子阅读 成长"),
    HelpEntry("weather","天气预报与手填有什么不同？","天气预报按城市中心和日期查询。临时外出或体感不同时，可在天气详情手动填写温度和降雨情况。","Open-Meteo 城市 缓存 出行 穿衣"),
    HelpEntry("install","怎么把小屋放到手机桌面？","在 Android 桌面长按空白处，选择小组件并添加小鲸成长屋，即可查看今日记录和快捷入口。","安装应用 桌面图标"),
    HelpEntry("preview-safety","手机在家庭内网能保存新记录吗？","可以。只在可信内网使用 HTTP 地址。切换服务前，请核对待同步记录并备份照片。","局域网 HTTPS 安全地址 保存失败"),
    HelpEntry("restore","怎样导出家庭资料？","管理员可从设置中的导出与备份生成 JSON、CSV 或照片包，用于查阅和留存。恢复整库需部署管理员在隔离环境核对版本与范围。","下载照片 备份"),
    HelpEntry("ledger-export","怎样只导出当前筛选的账本？","先在花费账本选择日期范围和分类，再点导出。当前范围的流水文件不会附带家长观察和照片。","流水导出 分类导出"),
    HelpEntry("children","可以新增或切换宝宝吗？","当前版本只记录一个宝宝。修改昵称和出生月份后，原来的测量和记录仍归当前宝宝。家庭成员指登录的家长。","多宝宝 更换宝宝"),
    HelpEntry("privacy","隐私政策","家庭记录和照片保存在本机。连接后可同步到小屋服务，按角色访问。管理员启用外部增强后，生成时可能发送图片。天气预报按城市和日期请求。邀请链接由家长手动分享。","隐私 权限 保存位置"),
    HelpEntry("terms","服务条款","请只添加你有权保存和分享的记录或图片。小屋用于家庭记录与搭配示意，不提供医疗、教育测评或尺寸保证。请妥善保管验证码和邀请链接。","使用协议"),
    HelpEntry("feedback","版本与反馈","可复制不含个人资料的诊断摘要，不会自动发送。","版本说明 反馈问题 软件版本 报错 排查")
)

@Composable internal fun SettingsHelp(ui: Desk, article: String) = PrefPage(ui,"使用帮助") {
    val id = if(article == "version") "feedback" else article.ifBlank { "photo" }
    var query by rememberSaveable { mutableStateOf("") }
    val terms = query.trim().lowercase().split(Regex("\\s+")).filter(String::isNotEmpty)
    Row(Modifier.fillMaxWidth().background(prefPeach,RoundedCornerShape(15.dp)).padding(start = 10.dp),verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            PrefSmall("小鲸成长屋")
            Text("一起把小屋用得更顺手。",fontWeight = FontWeight.Bold,fontSize = 18.sp)
            PrefSmall("拍照、换装、记账、共读和数据说明。")
        }
        PrefArt("m50-help-whale-original",Modifier.size(130.dp,110.dp))
    }
    PrefInput("搜索使用问题",query) { query = it.take(70) }
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        listOf("photo","try-on").forEachIndexed { n,link ->
            Row(Modifier.weight(1f).background(if(n == 0) prefIce else prefPeach,RoundedCornerShape(12.dp)).clickable { ui.go("settings/help/$link") }.padding(6.dp),verticalAlignment = Alignment.CenterVertically) {
                PrefArt(if(n == 0) "m50-help-camera-original" else "m50-help-tryon-original",Modifier.size(44.dp,60.dp))
                Column { Text(if(n == 0) "拍照小技巧" else "3D 试穿说明", fontWeight = FontWeight.Bold,fontSize = 14.sp); PrefSmall(if(n == 0) "衣物、图书拍摄更清晰" else "直观地看模板搭配") }
            }
        }
    }
    val list = helpTopics.filter { topic -> if(terms.isEmpty()) topic.id == id || topic.id in listOf("photo","label-size","spending","growth","install","restore")
        else terms.all { it in (topic.title + topic.body + topic.search).lowercase() } }.sortedByDescending { it.id == id }
    Text(if(terms.isEmpty()) "常见问题" else "搜索结果 · ${list.size} 条",fontSize = 18.sp,fontWeight = FontWeight.Bold)
    if(list.isEmpty()) PrefLink("没有找到匹配的问题，查看全部帮助") { query = "" }
    for(topic in list) key(topic.id,terms.isEmpty()) {
        PrefFold(topic.title,if(topic.id.startsWith("photo")) "photo" else "book",initial = topic.id == id || terms.isNotEmpty()) {
            if(topic.id == "photo") Row(Modifier.fillMaxWidth(),verticalAlignment = Alignment.CenterVertically) {
                listOf("","-back").forEach { side -> Picture("/assets/samples/garments/sample-garment-cardigan-blue$side-thumb.webp",Modifier.weight(1f).height(90.dp)) }
                Column(Modifier.weight(1f)) { PrefArt("m50-photo-tip-original",Modifier.size(24.dp)); PrefSmall("单件平铺，正背面分别拍摄。") }
            }
            Text(topic.body,color = prefHint,fontSize = 14.sp,lineHeight = 21.sp)
            if(topic.id == "feedback") {
                val version = ui.context.packageManager.getPackageInfo(ui.context.packageName,0).versionName.orEmpty()
                Text("应用版本 $version")
                PrefButton("复制诊断摘要") {
                    ui.context.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText("诊断摘要","小鲸成长屋 $version · Android ${android.os.Build.VERSION.RELEASE}")); ui.message("已复制诊断摘要")
                }
            }
        }
    }
    Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        mapOf("privacy" to "隐私政策","terms" to "服务条款","version" to "版本说明","feedback" to "反馈问题").forEach { (link,label) ->
            Column(Modifier.weight(1f).background(prefIce,RoundedCornerShape(12.dp)).clickable { ui.go("settings/help/$link") }.padding(vertical = 8.dp),horizontalAlignment = Alignment.CenterHorizontally) {
                PrefArt("m50-footer-$link-original",Modifier.size(21.dp)); Text(label,fontSize = 13.sp,color = prefSea)
            }
        }
    }
    PrefLink("版本与公共资源","download") { ui.go("updates") }
    PrefLink("服务器与同步","database") { ui.go("sync") }
}
