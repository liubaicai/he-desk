package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import coil.compose.AsyncImage
import org.json.*
import java.time.*

private val china = ZoneId.of("Asia/Shanghai")
internal fun JSONArray?.records()=List(this?.length()?:0){this?.optJSONObject(it)}.filterNotNull()
private fun JSONObject.templateId():String {
    (opt("model") as? String)?.takeIf { it.isNotBlank() }?.let { return it }
    val chosen=(optJSONObject("modelVersion")?:optJSONObject("model"))?.optString("template")
    return chosen?.takeIf{it.isNotBlank()} ?: optString("template").ifBlank {when(optString("category")){
        "连衣裙","连体衣"->if(libName.contains("长袖")) "long-dress" else "dress"
        "裙子","半身裙"->"skirt"
        "裤子","下装"->when { "裙" in libName -> "skirt"; "短裤" in libName -> "shorts"; else -> "trousers" }
        "外套"->if("开衫" in libName) "cardigan" else "puffer"
        "袜子"->"ankle-socks"
        "鞋","鞋子","鞋袜"->if("袜" in libName) "ankle-socks" else "canvas-sneaker"
        "帽子"->"daisy-hat"
        else->if("长袖" in libName) "long-sleeve" else "short-sleeve"
    }}
}
private fun dressed(row:JSONObject)=JSONObject(row.toString()).apply {
    put("template",row.templateId())
    if(!has("modelVersion") && !has("model")) {
        if(!isNull("photo"))put("front",optString("photo"))
        if(!isNull("back"))put("back",optString("back"))
    }
}
private val samplePhotos = mapOf("cardigan" to "cardigan-blue", "floral-skirt" to "dress-floral",
    "mary-jane" to "shoes-mary-jane", "long-sleeve" to "sweater-oat", "trousers" to "trousers-sage",
    "puffer" to "jacket-beige", "short-sleeve" to "tshirt-peach", "knit-beanie" to "hat-blue")
private fun example(key:String)=JSONObject().put("id","sample-$key").put("template",key)
    .put("photo", "/assets/samples/garments/sample-garment-${samplePhotos[key] ?: key}-thumb.webp")
private val starter=listOf("cardigan","floral-skirt","mary-jane")
private fun Desk.todayOutfit():List<JSONObject>{
    val day=LocalDate.now(china).toString()
    val ids=rows("wear").firstOrNull{it.optString("date")==day && it.lib("childId").ifBlank{childId}==childId && !it.optBoolean("deleted")}?.optJSONArray("garmentIds")?.strings().orEmpty()
    return usable().filter{it.optString("id") in ids}.map(::dressed)
}
internal fun Desk.previewIds() = rows("local_tryon").firstOrNull {
    it.libId == childId && it.lib("date") == LocalDate.now(china).toString()
}?.optJSONArray("items")?.strings().orEmpty()

internal fun homePicks(garments: List<JSONObject>): List<JSONObject> {
    val ready = garments.filter { it.libWearable }.groupBy { it.lib("category") }
    val onePiece = "连体衣" in ready && ("上装" !in ready || "下装" !in ready)
    val base = if (onePiece) listOf("连体衣") else listOf("上装", "下装")
    val chosen = (base + "鞋袜").mapNotNull { ready[it]?.firstOrNull() }
    return chosen.ifEmpty { listOf("外套", "袜子", "帽子").mapNotNull { ready[it]?.firstOrNull() } }
}

/** Keep the home thumbnails, stage and initial fitting-room selection in sync. */
internal fun Desk.homeLook(): List<JSONObject> {
    val garments = usable()
    val byId = garments.associateBy { it.libId }
    val preview = previewIds().mapNotNull { key ->
        byId[key]?.let(::dressed) ?: if(key.startsWith("sample-")) example(key.removePrefix("sample-")) else null
    }
    if (preview.isNotEmpty()) return preview
    val worn = todayOutfit()
    if (worn.isNotEmpty()) return worn
    val picks = todayWeatherOutfit(this) ?: homePicks(garments)
    return if (picks.isEmpty() && garments.none { it.libWearable }) starter.map(::example) else picks.map(::dressed)
}
@Composable private fun Room(items:List<JSONObject>,modifier:Modifier){
    Box(modifier.background(Color(0xfff5e3cf))) {
        val room = "/assets/backgrounds/bg-nursery-room-mobile.webp"
        AsyncImage(updatedFile(androidx.compose.ui.platform.LocalContext.current,room) ?: "file:///android_asset$room",null,Modifier.fillMaxSize(),contentScale=ContentScale.Crop)
        BabyStage(items,Modifier.fillMaxSize())
        Text("拖动旋转",Modifier.align(Alignment.BottomStart).padding(12.dp,20.dp).background(logMilk.copy(alpha=.88f),RoundedCornerShape(16.dp)).padding(8.dp,5.dp),fontSize=12.sp)
    }
}
internal class FittingSelection(personal: List<JSONObject>, samples: List<JSONObject>, ids: List<String>) {
    val worn = personal.filter { it.libId in ids }
    private val preview = samples.filter { it.libId in ids }
    val demo = worn.isEmpty() && (personal.isEmpty() || preview.isNotEmpty())
    val pool = if (demo) samples else personal
    val chosen = if (demo) preview else worn
    val remaining = pool.size - chosen.size
}

@Composable internal fun TryOn(ui:Desk,id:String){
    val catalog=remember{JSONObject(resourceBytes(ui.context,STAGE_DIR+"manifest.json").decodeToString()).getJSONObject("templates")}
    val personal=ui.usable().map(::dressed)
    val stock=remember{catalog.keys().asSequence().map{example(it).put("name",catalog.getJSONObject(it).getString("name"))}.toList()}
    fun slot(g:JSONObject)=catalog.optJSONObject(g.templateId())?.optString("slot").orEmpty()
    val sets=ui.rows("outfits").filter {it.liveRecord && it.lib("childId").ifBlank{ui.childId}==ui.childId}
    val initialSet=sets.find {id=="set/${it.libId}"}
    val initial=initialSet?.libIds() ?: if(id.isNotBlank())id.split(',') else ui.homeLook().map { it.libId }
    var selected by rememberSaveable(ui.childId) {mutableStateOf(initial.toList())}
    var setId by rememberSaveable {mutableStateOf(initialSet?.libId.orEmpty())}
    fun choose(ids:List<String>) {
        selected=ids.toList()
        setId=""
        runCatching { ui.store.save("local_tryon",JSONObject().put("id",ui.childId).put("date",LocalDate.now(china).toString()).put("items",JSONArray(ids))) }
            .onFailure { ui.message(it.message.orEmpty()) }
    }
    val selection = FittingSelection(personal, stock, selected)
    val chosen = selection.chosen
    val worn = selection.worn
    var opened by rememberSaveable(ui.childId,id) {mutableStateOf(false)}
    LaunchedEffect(ui.childId,id) {
        if(!opened && id.isNotBlank() && worn.isNotEmpty()) {
            choose(worn.map { it.libId })
            setId=initialSet?.libId.orEmpty()
        }
        opened=true
    }
    val snapshot=remember(chosen.toString()){chosen}
    fun toggle(g:JSONObject) {
        val group=slot(g)
        val rest=chosen.filter{ (it in stock)==(g in stock) && slot(it)!=group && !(group=="dress"&&slot(it) in listOf("top","bottom")) && !(group in listOf("top","bottom")&&slot(it)=="dress")}.map{it.libId}
        choose(if(g.libId in selected)rest else rest+g.libId)
    }
    val demo = selection.demo
    val pool = selection.pool
    val labels=mapOf("top" to "上装","bottom" to "下装","dress" to "连体","outer" to "外套","shoes" to "鞋袜","socks" to "袜子","headwear" to "帽子")
    val groups=pool.groupBy(::slot).toList().sortedBy {labels.keys.indexOf(it.first)}
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState())) {
        Room(snapshot,Modifier.fillMaxWidth().aspectRatio(1.28f))
        Surface(Modifier.fillMaxWidth().padding(horizontal=10.dp).offset(y=(-12).dp),color=logMilk,shape=RoundedCornerShape(22.dp),shadowElevation=4.dp) {
            Column(Modifier.padding(12.dp),verticalArrangement=Arrangement.spacedBy(8.dp)) {
                Box(Modifier.align(Alignment.CenterHorizontally).size(36.dp,4.dp).background(Color(0xffddc7b4),RoundedCornerShape(2.dp)))
                Row(verticalAlignment=Alignment.CenterVertically) {
                    when {
                        sets.isNotEmpty() -> Text("我的搭配",Modifier.weight(1f),fontWeight=FontWeight.Bold)
                        demo || ui.readOnly -> JournalCaption("我的衣柜 ${personal.size} 件",Modifier.weight(1f))
                        else -> JournalCaption("选好单品后可收藏搭配",Modifier.weight(1f))
                    }
                    TextButton({ui.go("garments/outfits/")},border=BorderStroke(1.dp,logEdge)){Text("搭配列表 ›",fontSize=12.sp)}
                }
                if(sets.isNotEmpty()) LazyRow(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                    items(sets){set->
                        val ids=set.libIds().filter { k -> personal.any{it.libId==k} }
                        Surface(onClick={ if(ids.isEmpty()) ui.go("garments/outfitDetail/${set.libId}") else {choose(ids);setId=set.libId} },color=if(setId==set.libId)Color(0xffecf5f8) else Color.White,shape=RoundedCornerShape(12.dp),border=BorderStroke(1.dp,logEdge)) {
                            Column(Modifier.padding(12.dp,8.dp)) {
                                Text(set.libName,fontSize=15.sp,fontWeight=FontWeight.Bold)
                                JournalCaption(when {ids.isEmpty()->"查看替代";setId==set.libId->"${ids.size} 件 · 已穿上";else->"${ids.size} 件 · 一键换装"})
                            }
                        }
                    }
                }
                Row(verticalAlignment=Alignment.CenterVertically) {
                    Text(if(demo) "内置示例 ${pool.size} 件" else "衣柜单品 ${pool.size} 件",Modifier.weight(1f),fontWeight=FontWeight.Bold)
                    JournalCaption("已选 ${chosen.size} 件 · 未选 ${selection.remaining} 件")
                }
                if(demo) JournalCaption(if (sets.isEmpty()) "示例仅供试穿，不计入衣柜。" else "我的衣柜 ${personal.size} 件 · 示例仅供试穿，不计入衣柜。")
                groups.chunked(2).forEach { pair ->
                    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        pair.forEach { (group,options) ->
                            val cur=chosen.find {slot(it)==group}
                            Row(Modifier.weight(1f),verticalAlignment=Alignment.CenterVertically) {
                                JournalCaption(labels[group]?:"配饰",Modifier.padding(end=4.dp))
                                JournalSelect(cur?.libName?:"不穿戴",listOf("" to "不穿戴")+options.map {it.libId to it.libName},Modifier.weight(1f),cur!=null) { key ->
                                    if(key.isBlank() && cur!=null) choose(selected-cur.libId)
                                    else options.find {it.libId==key && it!=cur}?.let(::toggle)
                                }
                            }
                        }
                        if(pair.size==1) Spacer(Modifier.weight(1f))
                    }
                }
                val pending=worn.firstOrNull{!it.libWearable}
                if(!ui.readOnly && pending!=null) {
                    JournalCaption("「${pending.libName}」合身或洗护待确认，确认后即可保存搭配")
                    JournalButton("去核对 ›") {ui.go("garments/detail/${pending.libId}")}
                } else if(!ui.readOnly && worn.isNotEmpty() && worn.size==chosen.size) {
                    val ids=worn.joinToString(","){it.libId}
                    Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        JournalButton("记录穿着",Modifier.weight(1f),true) {ui.go(if(setId.isBlank())"garments/wear/new:$ids" else "garments/wear/outfit:$setId")}
                        JournalButton("保存为搭配",Modifier.weight(1f)) {ui.go("garments/outfit/new:$ids")}
                    }
                }
                if(chosen.isNotEmpty()) Row(horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                    chosen.forEach {g->LibThumb(g,false,Modifier.weight(1f).height(64.dp).clickable { if(g in worn)ui.go("garments/detail/${g.libId}") else toggle(g) })}
                }
                if(demo && personal.isNotEmpty()) JournalButton("从我的衣柜选择"){choose(emptyList())}
                if(personal.isEmpty() && !ui.readOnly) JournalButton("拍照录入",Modifier.fillMaxWidth(),true){ui.go("capture/garments")}
                JournalFold("内置 ${stock.size} 件",start=personal.isEmpty()) {
                    if(!demo) JournalCaption("选择示例会切换到示例试穿，不计入衣柜。")
                    LazyRow(horizontalArrangement=Arrangement.spacedBy(6.dp)) {
                        items(stock){g->Column(Modifier.width(98.dp).clickable {toggle(g)},horizontalAlignment=Alignment.CenterHorizontally){
                            LibThumb(g,false,Modifier.size(58.dp));JournalCaption(g.libName+if(g.libId in selected)" ×" else "")
                        }}
                    }
                }
                if(chosen.isNotEmpty()) TextButton({choose(emptyList())}){Text("清空")}
            }
        }
    }
}
