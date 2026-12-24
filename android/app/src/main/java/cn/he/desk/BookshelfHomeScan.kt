package cn.he.desk

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Rect
import android.graphics.RectF
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import kotlinx.coroutines.*
import org.json.JSONObject
import java.io.File
import kotlin.math.sqrt

// Match the local cover comparison in cover-similarity.mjs. A match only suggests a record to inspect.
private fun coverSamples(bytes:ByteArray, query:Boolean):List<DoubleArray> {
    val bounds=BitmapFactory.Options().apply { inJustDecodeBounds=true; inSampleSize=1 }
    BitmapFactory.decodeByteArray(bytes,0,bytes.size,bounds)
    if(minOf(bounds.outHeight,bounds.outWidth)<25) return emptyList()
    bounds.inJustDecodeBounds=false
    while(maxOf(bounds.outHeight,bounds.outWidth)/bounds.inSampleSize>840) bounds.inSampleSize*=2
    val source=BitmapFactory.decodeByteArray(bytes,0,bytes.size,bounds) ?: return emptyList()
    val tile=Bitmap.createBitmap(18,18,Bitmap.Config.ARGB_8888)
    val samples=mutableListOf<DoubleArray>()
    val canvas=Canvas(tile);val paint=Paint(Paint.FILTER_BITMAP_FLAG)
    val pixels=IntArray(324)
    try {
        for(angle in if(query) listOf(-8,-4,0,4,8) else listOf(0)) {
            for(trim in if(query) listOf(.04f,.08f,.12f,.16f) else listOf(.08f)) {
                canvas.drawColor(0xFFAAA49C.toInt());canvas.save()
                canvas.scale(18f/source.width,18f/source.height)
                val x=source.width*.5f;val y=source.height*.5f;val zoom=1f/(1-2*trim)
                canvas.scale(zoom,zoom,x,y);canvas.rotate(angle.toFloat(),x,y)
                canvas.drawBitmap(source,Rect(0,0,source.width,source.height),RectF(0f,0f,2*x,2*y),paint)
                canvas.restore();tile.getPixels(pixels,0,18,0,0,18,18)
                val v=DoubleArray(972);var sum=0.0;var squares=0.0
                pixels.forEachIndexed { i,c ->
                    val r=c shr 16 and 255;val g=c shr 8 and 255;val b=c and 255
                    val l=(r+2*g+b)/4.0;sum+=l;squares+=l*l
                    v[i*3]=l;v[i*3+1]=(r-g)/180.0;v[i*3+2]=(b-g)/180.0
                }
                val mean=sum/324;val sd=sqrt((squares/324-mean*mean).coerceAtLeast(0.0))
                if(sd<10) continue
                for(i in v.indices step 3) v[i]=((v[i]-mean)/maxOf(30.0,sd)).coerceIn(-2.0,2.0)
                samples.add(v)
            }
        }
    } finally { tile.recycle();source.recycle() }
    return samples
}

internal suspend fun compareCovers(context:Context,file:File,books:List<JSONObject>):Pair<String,String> {
    val groups=books.filter { it.lib("photo").isNotBlank() }.groupBy { it.lib("photo") }
    if(groups.isEmpty()) return "当前书库没有可比较的封面。" to ""
    val samples=coverSamples(file.readBytes(),true)
    if(samples.isEmpty()) return "没找到足够相似的清晰封面，不代表没有这本书。" to ""
    val store=SyncStore(context)
    val ranked=mutableListOf<Pair<Double,List<JSONObject>>>()
    for((path,records) in groups.entries.take(24)) {
        currentCoroutineContext().ensureActive()
        val sample=runCatching {
            val bytes=if(path.startsWith("/assets/samples/books/") && path.endsWith(".webp")) resourceBytes(context,path)
                else store.cacheFile(path).takeIf { it.length() in 1..20L*1024*1024 }?.readBytes()
            bytes?.let { coverSamples(it,false).firstOrNull() }
        }.getOrNull() ?: continue
        val score=samples.minOf { v -> sqrt(v.indices.sumOf { i ->
            val d=v[i]-sample[i]; d*d*(if(i%3==0) .68 else .16)
        }/324) }
        ranked.add(score to records)
    }
    ranked.sortBy { it.first }
    val best=ranked.firstOrNull() ?: return "暂时读不到已存的封面。" to ""
    val second=ranked.getOrNull(1)
    val coverage=" 已比较 ${ranked.size} / ${groups.size} 张可比封面。"
    return when {
        best.first>(if(second==null) .18 else .30) -> "没找到足够相似的清晰封面，不代表没有这本书。$coverage" to ""
        best.second.size!=1 || second!=null && second.first-best.first<.10 -> "仅凭封面无法区分，请核对书名或扫 ISBN。$coverage" to ""
        else -> "发现一张相似封面，只作核对线索，不代表同版。$coverage" to best.second.single().libId
    }
}

@Composable internal fun LibraryNav.ShelfScanner(cover:Boolean,dismiss:()->Unit,scan:(String)->Unit) {
    val context=LocalContext.current;val scope=rememberCoroutineScope()
    val folder=File(context.filesDir,"photos").apply { mkdirs() }
    var pending by rememberSaveable { mutableStateOf("") }
    var status by rememberSaveable { mutableStateOf("") }
    var candidate by rememberSaveable { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var typed by rememberSaveable { mutableStateOf("") }
    fun receive(file:File,uri:Uri?=null) {
        val pool=rows();busy=true;status="";candidate=""
        scope.launch {
            try {
                val result=withContext(Dispatchers.IO) {
                    try {
                        val limit=20*1024*1024
                        if(uri!=null) {
                            require(uri.scheme=="content") { "请选择相册中的照片" }
                            context.contentResolver.openInputStream(uri)?.use { input ->
                                file.outputStream().use { output ->
                                    val buffer=ByteArray(32768);var count=0
                                    while(true) {
                                        val read=input.read(buffer);if(read<0) break
                                        count+=read;require(count<=limit){"请选择 20 MB 以内的图片"};output.write(buffer,0,read)
                                    }
                                }
                            } ?: error("无法读取这张照片")
                        }
                        require(file.length()<=limit) { "请选择 20 MB 以内的图片" }
                        if(!cover) importCapture(context,file,true) to ""
                        else {
                            val rotated=File(importCapture(context,file))
                            check(rotated.parentFile==folder && rotated!=file)
                            try { compareCovers(context,rotated,pool) } finally { rotated.delete() }
                        }
                    } finally { if(file.parentFile==folder && file.name.startsWith("check-")) file.delete() }
                }
                if(cover) {status=result.first;candidate=result.second} else scan(result.first)
            } catch(e:CancellationException) { throw e }
            catch(e:Exception) { status=e.message ?: "未能读到这张图片，请重拍" }
            finally { busy=false }
        }
    }
    val camera=rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val file=File(pending);pending=""
        if(file.parentFile==folder && file.name.startsWith("check-")) { if(ok) receive(file) else file.delete() }
    }
    val gallery=rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if(uri!=null) receive(File(folder,"check-${newCaptureId()}.jpg"),uri)
    }
    AlertDialog(onDismissRequest=dismiss,title={BookText(if(cover) "对比本机已存封面" else "扫 ISBN",18,true)},
        text={Column(Modifier.verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(10.dp)) {
            BookText(if(cover) "把封面拍正、拍完整。只在此设备比较已有封面，不上传照片，也不能确认同一 ISBN 或版本。" else "对准书背完整的 ISBN 条码拍摄，或从相册选择条码照片。")
            if(busy) BookText(if(cover) "正在此设备比较封面…" else "正在读取条码…")
            else Row(horizontalArrangement=Arrangement.spacedBy(7.dp)) {
                BookButton(if(cover) "拍封面" else "拍条码",Modifier.weight(1f),true) {
                    runCatching {
                        val target=File(folder,"check-${newCaptureId()}.jpg");pending=target.path
                        camera.launch(FileProvider.getUriForFile(context,"${context.packageName}.files",target))
                    }.onFailure { status="无法打开相机，请选择相册" }
                }
                BookButton("选相册",Modifier.weight(1f)) { runCatching { gallery.launch("image/*") }.onFailure { status="无法打开相册" } }
            }
            if(status.isNotBlank()) BookText(status)
            if(candidate.isNotBlank()) poolBook(candidate)?.let { b -> BookButton("查看藏书《${b.libName}》"){dismiss();open("detail",candidate)} }
            if(!cover) {
                LibField("手填 ISBN",typed,25) { typed=it }
                BookButton("查重",Modifier.fillMaxWidth(),true) { val value=LibraryRules.isbn(typed);if(value.isBlank()) status="请核对 ISBN" else scan(value) }
            } else if(writable) BookButton("转到图书录入") { dismiss();ui.go("capture/books") }
        }}, confirmButton={BookButton("关闭",onClick=dismiss)})
}

private fun LibraryNav.poolBook(key:String)=rows().firstOrNull { it.libId==key }
