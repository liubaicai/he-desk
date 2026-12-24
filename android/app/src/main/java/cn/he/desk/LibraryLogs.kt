package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.sp
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject

@Composable
internal fun LibraryNav.CareActions(x: JSONObject) {
    Text("洗护状态", fontWeight = FontWeight.Bold)
    LibRow {
        LibraryRules.care.forEach { state ->
            FilterChip(x.lib("care") == state, {
                if (x.lib("care") != state) save(kind, x.libCopy().put("care", state), false)
            }, { Text(state) })
        }
    }
    Text("合身复查  ${x.lib("fitCheckedAt")}", style = MaterialTheme.typography.labelLarge)
    LibRow {
        LibraryRules.fits.forEach { fit ->
            FilterChip(x.lib("fit") == fit, {
                save(kind, x.libCopy().put("fit", fit).put("fitCheckedAt", LibraryRules.today().takeUnless { fit == "待复查" }), false)
            }, { Text(fit) })
        }
    }
}

@Composable
internal fun LibraryNav.WardrobeLogs() {
    if(page=="outfits") return OutfitList()
    if(page=="wearHistory") return WearTimeline()
    var filter by rememberSaveable {mutableStateOf("")}
    var query by rememberSaveable {mutableStateOf("")}
    val all=rows()
    LibArt("m08-wash-stat-original", "待洗 ${all.count { it.lib("care") == "待洗" }} 件", "晾晒 ${all.count { it.lib("care") == "晾晒" }} 件  ·  待复查 ${all.count { it.lib("fit") == "待复查" }} 件")
    LibField("搜索衣物",query){query=it}
    LibChoice(LibraryRules.care + LibraryRules.fits,filter){filter=it}
    LibPages(all.filter {it.libMatches(query) && (filter.isBlank()||it.lib("care")==filter||it.lib("fit")==filter)}){group->group.forEach { x->
        LibPanel {
            LibItem(x,false,x.libLine("size","fit","care")){open("detail",x.libId)}
            if(writable)CareActions(x)
        }
    }}
}

@Composable
internal fun LibraryNav.WearEditor() {
    val outfit = page == "outfit"
    val type = if (outfit) "outfits" else "wear"
    val source = if (id.startsWith("outfit:")) item("outfits", id.substringAfter(':')) ?: return Text("原搭配已移除") else null
    val original = if (id.isEmpty() || id.startsWith("new:") || source!=null) null else item(type) ?: return Text("原记录已移除")
    val start = original ?: JSONObject().put("name", source?.libName ?: if (outfit) "" else "今天这套衣服").put("childId", child)
    if (original == null && !outfit) start.put("date", LibraryRules.today())
    if (source != null) start.put("sourceOutfitId", source.libId).put("sourceOutfitName", source.libName).put("scene", source.lib("scene"))
    val form = libForm(start)
    val clothing = rows().associateBy { it.libId }
    var selected by rememberSaveable { mutableStateOf(ArrayList(original?.libIds() ?: source?.libIds() ?: id.substringAfter(':').split(',').filter(String::isNotBlank))) }
    var wash by rememberSaveable { mutableStateOf(arrayListOf<String>()) }
    var q by rememberSaveable { mutableStateOf("") }
    val locked = original != null && !outfit
    val snapshots = (original ?: source)?.libArray("items").orEmpty().associateBy { it.libId }
    val removed = selected.filterNot { it in clothing }
    val preview=selected.mapNotNull { clothing[it] ?: snapshots[it] }
    if (!writable) {
        Page("") {
            Text(start.libName,fontWeight=FontWeight.Bold)
            OutfitDisplay(preview,Modifier.fillMaxWidth().height(172.dp))
            JournalCaption(start.libLine("date","season","scene","feedback","notes"))
            preview.forEach {piece->LibItem(piece,false,piece.lib("category")){open("detail",piece.libId)}}
        }
        return
    }
    var picking by rememberSaveable {mutableStateOf("")}
    var extra by rememberSaveable {mutableStateOf(false)}
    Column(Modifier.fillMaxSize().padding(horizontal=10.dp)) {
        Column(Modifier.weight(1f).verticalScroll(rememberScrollState()).padding(vertical=8.dp),verticalArrangement=Arrangement.spacedBy(6.dp)) {
            if (!outfit) {
                WebTitle(if(locked) "穿着记录与反馈" else "记录穿着")
                LibPanel {
                    form.field("name", "穿着标题", 80)
                    form.field("date", "穿着日期 YYYY-MM-DD", 10)
                    if(form["sourceOutfitName"].isNotBlank())JournalCaption("来自搭配 · "+form["sourceOutfitName"])
                }
            } else {
                Row(verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    Text("搭配名称",fontWeight=FontWeight.Bold)
                    OutlinedTextField(form["name"],{form["name"]=it.take(80)},Modifier.weight(1f),placeholder={Text("给这套搭配起个名字",fontSize=14.sp)},shape=RoundedCornerShape(16.dp),singleLine=true)
                }
                Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    JournalSelect(form["season"].ifBlank{"季节不限"},listOf("" to "季节不限")+LibraryRules.seasons.map{it to it},Modifier.width(122.dp)){form["season"]=it}
                    JournalButton(form["scene"].ifBlank{"添加场景"}){extra=!extra}
                }
                if(extra)form.field("scene","场景",40)
            }
            Box(Modifier.fillMaxWidth().height(168.dp).clip(RoundedCornerShape(22.dp)).background(Color(0xfff2d1ad)).border(5.dp,Color(0xffdeb384),RoundedCornerShape(22.dp)),contentAlignment=Alignment.Center) {
                coil.compose.AsyncImage("file:///android_asset/assets/backgrounds/bg-wardrobe-real-grain.webp",null,Modifier.matchParentSize().padding(5.dp).clip(RoundedCornerShape(17.dp)),contentScale=androidx.compose.ui.layout.ContentScale.FillBounds,alpha=.5f)
                if(preview.isEmpty()) Text("选好衣物，就能在这里预览搭配",fontSize=14.sp,fontWeight=FontWeight.Bold,color=Color(0xff845535))
                else OutfitDisplay(preview,Modifier.fillMaxSize().padding(14.dp))
                JournalCaption(if(selected.isEmpty())"还没选择" else "已选 ${selected.size} 件",Modifier.align(Alignment.TopStart).padding(10.dp).background(logMilk,RoundedCornerShape(8.dp)).padding(5.dp))
            }
            if(!locked) {
                Text("从家中真实衣物选择",Modifier.align(Alignment.CenterHorizontally),fontWeight=FontWeight.Bold,color=Color(0xff93552e))
                @Composable fun slot(category:String) {
                    val cur=preview.filter {it.lib("category")==category}
                    Surface(shape=RoundedCornerShape(14.dp),shadowElevation=2.dp,color=logMilk) {
                        Row(Modifier.fillMaxWidth().padding(horizontal=7.dp,vertical=2.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                            if(cur.isNotEmpty())LibThumb(cur.first(),false,Modifier.size(38.dp))
                            else Picture("/assets/icons/"+when(category){"上装"->"top";"下装"->"trousers";"鞋袜"->"shoes";"帽子"->"hat";else->"coat"}+"-96x96.png",Modifier.size(30.dp))
                            JournalCaption(category)
                            Column(Modifier.weight(1f)) {
                                Text(cur.joinToString("、"){it.libName}.ifBlank{"未选择"},fontWeight=FontWeight.Bold,maxLines=2)
                                JournalCaption(if(cur.isEmpty())"从衣柜选择" else "点击更换或移除")
                            }
                            JournalButton(if(cur.isEmpty())"＋ 选择" else "更换",primary=true){q="";picking=category}
                        }
                    }
                }
                listOf("上装","下装","鞋袜").forEach {slot(it)}
                JournalFold("连体与外套 · "+preview.filter{it.lib("category") !in listOf("上装","下装","鞋袜")}.joinToString("、"){it.libName}.ifEmpty{"未选择"}) {
                    listOf("连体衣","外套","帽子","袜子").forEach {slot(it)}
                }
                if(picking.isNotEmpty()) AlertDialog(onDismissRequest={picking=""},title={Text("选择$picking")},text={
                    Column(Modifier.verticalScroll(rememberScrollState())) {
                        LibField("搜索衣物",q){q=it}
                        val candidates=clothing.values.filter{it.lib("category")==picking && it.libMatches(q)}
                        if(candidates.isEmpty())Text("暂无符合条件的衣物")
                        candidates.forEach {g->
                            LibItem(g,false,g.libLine("season","size","fit","care")){
                                if(!g.libWearable && outfit) ui.message("请先在衣柜核对合身和洗护状态") else {
                                    val conflicts=when(picking){"连体衣"->listOf("上装","下装");"上装","下装"->listOf("连体衣");else->emptyList()}
                                    selected=ArrayList(selected.filter {clothing[it]?.lib("category") !in conflicts+picking}+g.libId)
                                    wash=ArrayList(wash.intersect(selected.toSet()));picking=""
                                }
                            }
                        }
                    }
                },confirmButton={TextButton({picking=""}){Text("关闭")}},dismissButton={TextButton({selected=ArrayList(selected.filterNot{clothing[it]?.lib("category")==picking});wash=ArrayList(wash.intersect(selected.toSet()));picking=""}){Text("移除")}})
                removed.forEach {gid-> TextButton({selected=ArrayList(selected-gid)}) {Text("移除失效单品 · ${snapshots[gid]?.libName.orEmpty()}")} }
            }
            if (!outfit) {
                LibPanel {
                    form.pick("feedback","穿着感受",listOf("有点冷","刚刚好","有点热"))
                    Text("穿后标为待洗",fontWeight=FontWeight.Bold)
                    selected.mapNotNull {clothing[it]}.forEach {g->
                        Row(verticalAlignment=Alignment.CenterVertically) {
                            Checkbox(g.libId in wash,{wash=ArrayList(if(it)wash+g.libId else wash-g.libId)})
                            Text(g.libName)
                        }
                    }
                }
            }
            JournalFold("场景与备注",start=!outfit) {
                if(!extra)form.field("scene","场景",40)
                form.field("notes","备注",500,2)
            }
        }
        fun submit(tryAfter:Boolean) {
            val row = form.result()
            if (selected.isEmpty() || row.lib("name").isBlank()) return ui.message("请填写标题并选择衣物")
            if (!locked && original == null && removed.isNotEmpty()) return ui.message("请先移除已失效的单品")
            if (outfit && selected.any { gid -> gid !in original?.libIds().orEmpty() && clothing[gid]?.let { it.libWearable && it.lib("category") in LibraryRules.categories.dropLast(1) } != true }) return ui.message("搭配中有当前不可穿的衣物")
            row.put("garmentIds", JSONArray(selected))
            val pieces = selected.mapNotNull { gid ->
                val piece = (if (original != null) snapshots[gid] else null) ?: clothing[gid] ?: return@mapNotNull null
                JSONObject().put("id", gid).put("name", piece.libName).put("category", piece.lib("category")).put("photo", piece.lib("photo"))
            }
            row.put("items", JSONArray(pieces))
            if (outfit) row.put("composer", 1)
            else {
                if (!LibraryRules.validDate(row.lib("date")) || row.lib("date") > LibraryRules.today()) return ui.message("日期应为今天或更早（北京时间）")
                val laundry = JSONArray()
                for (gid in wash) {
                    val g = clothing[gid] ?: return ui.message("衣物有变化，请核对洗护")
                    laundry.put(JSONObject().put("id", gid).put("revision", g.optInt("_rev", if (g.optBoolean("demo")) 0 else 1)))
                }
                row.put("wearEntry", 1).put("laundry", laundry)
            }
            if(save(type,row) && tryAfter) ui.go("tryon/set/${row.libId}")
        }
        Row(Modifier.fillMaxWidth().padding(vertical=8.dp),horizontalArrangement=Arrangement.spacedBy(8.dp)) {
            JournalButton(if(outfit)"保存搭配" else "保存穿着",Modifier.weight(1f),true){submit(false)}
            if(outfit)JournalButton("保存后试穿",Modifier.weight(1f)){submit(true)}
        }
    }
}
