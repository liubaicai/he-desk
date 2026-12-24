package cn.he.desk

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.*
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import coil.compose.AsyncImage
import coil.decode.SvgDecoder
import coil.request.ImageRequest
import kotlinx.coroutines.*
import org.json.JSONObject
import java.io.File
import java.util.UUID

private val tabs = listOf("today", "garments", "books", "growth", "costs")
private val tabLabels = listOf("今日", "衣柜", "书架", "成长", "花费")
private val tabIcons = listOf("today", "wardrobe", "bookshelf", "growth", "spending")
private val sea = Color(0xff266b7d)
private val ink = Color(0xff253f4d)
private val milk = Color(0xfffff9f1)
private val colors = lightColorScheme(primary=sea, secondary=Color(0xff955238), background=milk,
    primaryContainer=Color(0xffdaedf0), onPrimaryContainer=ink, onBackground=ink, onSurface=ink,
    surface=Color(0xfffffcf7), surfaceVariant=Color(0xfff7ebdd), surfaceContainer=Color(0xfffcf1e5),
    surfaceContainerHighest=Color(0xfff5ebdd), secondaryContainer=Color(0xffdceff0), onSecondaryContainer=sea,
    outline=Color(0xff8d9494), outlineVariant=Color(0xffe6d8c7))

internal fun resourceSource(context: Context, path: String): Any {
    val key = "/" + path.trimStart('/')
    require(!key.contains("..") && !key.contains('\\'))
    if (key.startsWith("/assets/")) return updatedFile(context,key) ?: "file:///android_asset$key"
    if (key.startsWith("/api/")) return SyncStore(context).cacheFile(key)
    val file=File(path).canonicalFile
    require(file.path.startsWith(context.filesDir.canonicalPath + "/"))
    return file
}
fun resourceBytes(context: Context, path: String): ByteArray = when(val src=resourceSource(context,path)) {
    is File -> src.readBytes()
    else -> context.assets.open(path.trimStart('/')).use { it.readBytes() }
}

@Composable fun Picture(path:String, modifier:Modifier=Modifier) {
    val context=LocalContext.current
    val version by SyncStore.changes.collectAsState()
    val model=remember(path, if(path.startsWith("/api/")) version else 0L) {
        runCatching {
            val source=resourceSource(context,path)
            ImageRequest.Builder(context).data(source).apply {
                if(path.endsWith(".svg")) decoderFactory(SvgDecoder.Factory())
                if(source is File) memoryCacheKey("$path:${source.lastModified()}")
            }.build()
        }.getOrNull()
    }
    AsyncImage(model,null,modifier,contentScale=ContentScale.Fit)
}

@Composable fun Page(title:String, content:@Composable ColumnScope.()->Unit) {
    if(title.isNotBlank()) WebTitle(title)
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal=12.dp,vertical=8.dp),
        verticalArrangement=Arrangement.spacedBy(10.dp)) {
        content()
        Spacer(Modifier.height(16.dp))
    }
}

class Desk(val context:Context, private val stack: MutableList<String>) {
    val store=SyncStore(context)
    val prefs=context.getSharedPreferences("desk",0)
    private var change by mutableLongStateOf(0L)
    private val cache=mutableMapOf<String,List<JSONObject>>()
    val route get()=stack.last()
    val keys get()=stack.mapIndexed { i, name -> "$i:$name" }
    var reset by mutableIntStateOf(0)
        private set
    fun switchTab(tab:String) {
        if (route == tab && tab != "today") reset++ else go(tab)
    }
    var scrollHome by mutableIntStateOf(0)
        private set
    val readOnly get()=store.session().optJSONObject("account")?.optString("role")=="viewer"
    val childId get()=home().optString("childId").ifBlank{"home"}
    fun rows(kind:String):List<JSONObject> {
        change
        return cache.getOrPut(kind) { store.rows(kind) }
    }
    fun home()=rows("settings").firstOrNull { it.optString("id")=="home" } ?: JSONObject().put("id","home")
    fun refresh(){ cache.clear(); change++ }
    fun message(text:String){Toast.makeText(context,text,Toast.LENGTH_SHORT).show()}
    fun go(route:String){
        if(route=="today" && route==this.route) scrollHome++
        if(route==this.route) return
        if(route in tabs) stack.clear()
        stack.add(route)
    }
    fun back(){ if(stack.size>1) stack.removeAt(stack.lastIndex) else go("today") }
    private fun write(block:()->Unit): Boolean {
        if(readOnly) {message("当前账号仅可查看");return false}
        return runCatching { block();refresh() }.onFailure {message(it.message?:"保存失败，请重试")}.isSuccess
    }
    fun save(kind:String,row:JSONObject)=write {
        if(row.optString("id").isBlank()) row.put("id",UUID.randomUUID().toString())
        store.save(kind,row)
    }
    fun remove(kind:String,id:String)=write{store.remove(kind,id)}
    fun refund(order:JSONObject,key:String,body:JSONObject?)=write{store.refund(order,key,body)}
}

internal val LocalReduceMotion = staticCompositionLocalOf { false }

class MainActivity : ComponentActivity() {
    internal lateinit var desk: Desk
        private set
    private var destination by mutableStateOf<String?>(null)
    override fun onNewIntent(intent: Intent) {super.onNewIntent(intent);destination=intent.getStringExtra("route")}
    override fun onStop() { super.onStop();DeskWidget.refresh(applicationContext) }
    override fun onCreate(savedInstanceState:Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        if(savedInstanceState==null) destination=intent.getStringExtra("route")
        setContent {
            val stack=rememberSaveable(saver=listSaver(save={it.toList()},restore={it.toMutableStateList()})) {mutableStateListOf("today")}
            val ui=remember { Desk(applicationContext,stack) }
            SideEffect { desk=ui }
            LaunchedEffect(destination) {
                destination?.takeIf {it in tabs || it in listOf("capture/garments","capture/books","tryon","tasks","settings")}?.let(ui::go)
                destination=null
            }
            LaunchedEffect(ui){ SyncStore.changes.collect{ ui.refresh() } }
            LaunchedEffect(Unit){ withContext(Dispatchers.IO) {ui.store.schedule()} }
            val density=LocalDensity.current
            val uid=ui.store.session().optJSONObject("account")?.optString("id").orEmpty()
            val large=ui.prefs.getString("displayScale.$uid",ui.home().optString("displayScale"))=="large"
            val reduce=ui.prefs.getString("motion.$uid",ui.home().optString("motion"))=="reduce"
            CompositionLocalProvider(LocalReduceMotion provides reduce,LocalDensity provides Density(density.density,density.fontScale*if(large) 1.12f else 1f)) {
                MaterialTheme(colorScheme=colors) { WithStageSession { House(ui) } }
            }
        }
    }
}
private class Header {
    var title by mutableStateOf("")
    var action by mutableStateOf<Pair<String, () -> Unit>?>(null)
    var secondary by mutableStateOf<Pair<String, () -> Unit>?>(null)
}
private val LocalHeader = staticCompositionLocalOf<Header?> { null }

@Composable internal fun WebTitle(title:String) {
    val header = LocalHeader.current ?: return
    DisposableEffect(header,title) {
        header.title = title
        onDispose { if (header.title == title) header.title = "" }
    }
}

@Composable internal fun WebAction(label:String, onClick:()->Unit) = WebAction(label,false,onClick)

@Composable internal fun WebAction(label:String, secondary:Boolean, onClick:()->Unit) {
    val header = LocalHeader.current ?: return
    val click by rememberUpdatedState(onClick)
    DisposableEffect(header,label,secondary) {
        val entry = label to { click() }
        if (secondary) header.secondary = entry else header.action = entry
        onDispose {
            if (header.action === entry) header.action = null
            if (header.secondary === entry) header.secondary = null
        }
    }
}

private fun activeTab(route:String) = when (val root=route.substringBefore('/')) {
    "model", "tryon", "capture" -> if(route.startsWith("capture/books")) "books" else "garments"
    "garments" -> if(route.startsWith("garments/reminders")) "today" else root
    "books", "growth", "costs" -> root
    else -> "today"
}

@Composable private fun PageHeader(ui:Desk, header:Header, export:()->Unit) {
    val dispatcher=LocalOnBackPressedDispatcherOwner.current?.onBackPressedDispatcher
    val root=ui.route.substringBefore('/')
    val title=header.title.ifBlank { when(root) {
        "growth" -> "宝贝的成长树"
        "costs" -> "花费账本"
        "tryon" -> "试穿"
        "model" -> "3D 衣物验收"
        "tasks" -> "任务中心"
        "profile" -> "宝宝资料"
        else -> "设置"
    } }
    val action=header.action ?: when {
        root=="costs" && title=="花费账本" && ui.canExportCosts() -> "导出" to export
        root=="tryon" -> "我的衣柜" to {ui.go("garments")}
        else -> null
    }
    Box(Modifier.fillMaxWidth().statusBarsPadding().padding(horizontal=10.dp)) {
        Surface(Modifier.fillMaxWidth(),shape=RoundedCornerShape(bottomStart=14.dp,bottomEnd=14.dp),color=Color(0xfffffaf2),shadowElevation=2.dp) {
            Row(Modifier.heightIn(min=56.dp).padding(horizontal=5.dp), verticalAlignment=Alignment.CenterVertically) {
                IconButton({dispatcher?.onBackPressed()},Modifier.semantics{contentDescription="返回"}) {
                    Picture("/assets/icons/back-96x96.png",Modifier.size(21.dp))
                }
                Text(title,Modifier.weight(1f).padding(horizontal=3.dp),fontSize=19.sp,fontWeight=FontWeight.Bold,color=ink,maxLines=2,lineHeight=22.sp,overflow=androidx.compose.ui.text.style.TextOverflow.Ellipsis)
                if(action!=null) {
                    val primary=action.first in listOf("新建","新记录","多选")
                    Surface(onClick=action.second,shape=CircleShape,border=if(primary) null else BorderStroke(1.dp,Color(0xffebc9ad)),color=if(primary) Color(0xff397a92) else milk,shadowElevation=if(primary) 3.dp else 0.dp) {
                        Row(Modifier.heightIn(min=41.dp).padding(horizontal=11.dp),horizontalArrangement=Arrangement.spacedBy(5.dp),verticalAlignment=Alignment.CenterVertically) {
                            if(action.first=="录入") Picture("/assets/icons/camera-96x96.png",Modifier.size(18.dp))
                            if(action.first=="导出") Picture("/assets/icons/upload-96x96.png",Modifier.size(16.dp))
                            if(primary && action.first!="多选") Text("＋",color=Color.White,fontSize=16.sp)
                            Text(action.first,color=if(primary) Color.White else ink,fontSize=13.sp,fontWeight=FontWeight.Bold)
                        }
                    }
                }
                header.secondary?.let { (label,click) ->
                    TextButton(click,contentPadding=PaddingValues(horizontal=6.dp)) { Text(label,color=ink,fontSize=13.sp,fontWeight=FontWeight.Bold) }
                }
                val avatar=if(ui.home().lib("avatarPreset")=="whale") "decorations/prop-whale-plush.webp" else "samples/avatars/sample-avatar-toddler-thumb.webp"
                IconButton({ui.go("settings")},Modifier.semantics{contentDescription="设置"}) {
                    Picture("/assets/$avatar",Modifier.size(38.dp).clip(CircleShape).border(2.dp,Color(0xfff4dbc7),CircleShape))
                }
            }
        }
    }
}

@Composable private fun House(ui:Desk) {
    AppUpdateHost(ui)
    val route=ui.route
    val header=remember(route,ui.reset){ Header() }
    val holder=rememberSaveableStateHolder()
    val keys=ui.keys
    var previous by rememberSaveable {mutableStateOf(keys)}
    SideEffect {
        (previous - keys.toSet()).forEach(holder::removeState)
        previous=keys
    }
    var export by remember(route) {mutableIntStateOf(0)}
    BackHandler(route!="today") {ui.back()}
    Scaffold(topBar={
        if(route=="today") TodayHeader(ui) else PageHeader(ui,header){export++}
    },bottomBar={
        Surface(color=milk,shadowElevation=6.dp) {
            Row(Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal=8.dp,vertical=4.dp),horizontalArrangement=Arrangement.spacedBy(3.dp)) {
                tabs.forEachIndexed { i,tab ->
                    val active=if(header.title in listOf("提醒中心","成长收藏箱")) tab=="today" else activeTab(route)==tab
                    Column(Modifier.weight(1f).clip(RoundedCornerShape(14.dp)).background(if(active) Color(0xffdeedf1) else Color.Transparent).clickable{ui.switchTab(tab)}.padding(vertical=7.dp),horizontalAlignment=Alignment.CenterHorizontally) {
                        Picture("/assets/icons/nav-${tabIcons[i]}-${if(active) "active" else "outline"}-96x96.png",Modifier.size(23.dp))
                        Text(tabLabels[i],color=if(active) Color(0xff316e84) else Color(0xff745139),fontSize=12.sp,lineHeight=18.sp,fontWeight=if(active) FontWeight.Bold else FontWeight.Medium)
                    }
                }
            }
        }
    }) { padding ->
        val bg=androidx.compose.ui.graphics.Brush.verticalGradient(listOf(milk,Color(0xfffff8f1),Color(0xfff6e9da)))
        Box(Modifier.padding(padding).fillMaxSize().background(bg).imePadding()) {
            CompositionLocalProvider(LocalHeader provides header) {
                holder.SaveableStateProvider(keys.last()) { key(ui.reset) {
                    val page=route.substringAfter('/',"")
                    when(val section=route.substringBefore('/')) {
                        "today" -> TodayScreen(ui)
                        "garments","books" -> LibraryScreen(ui,section,page.ifBlank{"home/"})
                        "growth" -> GrowthScreen(ui)
                        "costs" -> if (ui.readOnly) Page("花费账本"){AccessNotice(ui,true)} else CostsScreen(ui,export)
                        "tasks" -> TasksScreen(ui,page)
                        "capture" -> CaptureScreen(ui,page)
                        "tryon" -> TryOn(ui,page)
                        "weather" -> WeatherScreen(ui,page)
                        "model" -> ModelReview(ui,page)
                        "archive" -> Page("成长收藏箱"){ArchiveBody(ui,page)}
                        "offline","forbidden","not-found" -> Page("访问提示"){AccessNotice(ui)}
                        "updates" -> UpdatesScreen(ui)
                        "profile" -> ProfileScreen(ui)
                        "settings","family","privacy","sync","preferences","conflicts" -> PreferencesScreen(ui)
                        else -> Page("访问提示"){AccessNotice(ui)}
                    }
                } }
            }
        }
    }
}
