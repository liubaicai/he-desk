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
import androidx.compose.ui.unit.*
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
    HelpEntry("restore","怎样导出家庭资料？","从设置中的导出与备份可以生成 JSON、CSV 或照片包，用于查阅和留存。恢复整库需在隔离环境核对版本与范围。","下载照片 备份"),
    HelpEntry("ledger-export","怎样只导出当前筛选的账本？","先在花费账本选择日期范围和分类，再点导出。当前范围的流水文件不会附带家长观察和照片。","流水导出 分类导出"),
    HelpEntry("children","可以新增或切换宝宝吗？","当前版本只记录一个宝宝。修改昵称和出生月份后，原来的测量和记录仍归当前宝宝。","多宝宝 更换宝宝"),
    HelpEntry("privacy","隐私政策","家庭记录和照片保存在本机。连接后可同步到服务器。启用外部服务后，生成时可能发送图片。天气预报按城市和日期请求。","隐私 权限 保存位置"),
    HelpEntry("terms","服务条款","请只添加你有权保存和分享的记录或图片。小屋用于家庭记录与搭配示意，不提供医疗、教育测评或尺寸保证。请仅在可信网络中使用。","使用协议"),
    HelpEntry("feedback","版本与反馈","可复制不含个人资料的诊断摘要，不会自动发送。","版本说明 反馈问题 软件版本 报错 排查")
)

@Composable internal fun SettingsHelp(ui: Desk, article: String) = PrefPage(ui,"使用帮助") {
    var id by rememberSaveable(article) { mutableStateOf(if(article == "version") "feedback" else article.ifBlank { "photo" }) }
    var query by rememberSaveable { mutableStateOf("") }
    val terms = query.trim().lowercase().split(Regex("\\s+")).filter(String::isNotEmpty)
    Row(Modifier.fillMaxWidth().houseCard(prefPeach).padding(start = HouseStyle.inset),verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            PrefSmall("小鲸成长屋")
            Text("一起把小屋用得更顺手。", style = HouseStyle.type(18, true))
            PrefSmall("拍照、换装、记账、共读和数据说明。")
        }
        PrefArt("m50-help-whale-original",Modifier.size(130.dp,110.dp))
    }
    PrefInput("搜索使用问题",query) { query = it.take(70) }
    Row(horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
        listOf("photo","try-on").forEachIndexed { n,link ->
            Row(Modifier.weight(1f).houseCard(if(n == 0) prefIce else prefPeach).clickable { query = ""; id = link }.padding(HouseStyle.gap),verticalAlignment = Alignment.CenterVertically) {
                PrefArt(if(n == 0) "m50-help-camera-original" else "m50-help-tryon-original",Modifier.size(44.dp,60.dp))
                Column { Text(if(n == 0) "拍照小技巧" else "3D 试穿说明", style = HouseStyle.type(14, true)); PrefSmall(if(n == 0) "衣物、图书拍摄更清晰" else "直观地看模板搭配") }
            }
        }
    }
    val list = helpTopics.filter { topic -> terms.all { it in (topic.title + topic.body + topic.search).lowercase() } }.sortedByDescending { it.id == id }
    Text(if(terms.isEmpty()) "常见问题" else "搜索结果 · ${list.size} 条", style = HouseStyle.type(18, true))
    if(list.isEmpty()) PrefLink("没有找到匹配的问题，查看全部帮助") { query = "" }
    for(topic in list) key(topic.id,terms.isEmpty(),id) {
        PrefFold(topic.title,if(topic.id.startsWith("photo")) "photo" else "book",initial = topic.id == id || terms.isNotEmpty()) {
            if(topic.id == "photo") Row(Modifier.fillMaxWidth(),verticalAlignment = Alignment.CenterVertically) {
                listOf("","-back").forEach { side -> Picture("/assets/samples/garments/sample-garment-cardigan-blue$side-thumb.webp",Modifier.weight(1f).height(90.dp)) }
                Column(Modifier.weight(1f)) { PrefArt("m50-photo-tip-original",Modifier.size(24.dp)); PrefSmall("单件平铺，正背面分别拍摄。") }
            }
            Text(topic.body,color = prefHint, style = HouseStyle.type(14))
            if(topic.id == "feedback") {
                val version = ui.context.packageManager.getPackageInfo(ui.context.packageName,0).versionName.orEmpty()
                Text("应用版本 $version")
                PrefButton("复制诊断摘要") {
                    ui.context.getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText("诊断摘要","小鲸成长屋 $version · Android ${android.os.Build.VERSION.RELEASE}")); ui.message("已复制诊断摘要")
                }
            }
        }
    }

}
