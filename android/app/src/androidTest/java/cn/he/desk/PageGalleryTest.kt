package cn.he.desk

import android.graphics.Bitmap
import android.os.Build
import android.os.SystemClock
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import java.io.File
import org.json.JSONObject
import org.junit.*

/** Opt-in visual audit. Use an empty, unconnected test emulator. No household API is configured. */
class PageGalleryTest {
    private val rule=createAndroidComposeRule<MainActivity>()
    private val emptyStore=object : org.junit.rules.ExternalResource() {
        override fun before() {
            val prefs=InstrumentationRegistry.getInstrumentation().targetContext.getSharedPreferences("desk",0)
            check(prefs.edit().putBoolean("starterSeeded",true).commit())
        }
    }
    @get:Rule val rules=org.junit.rules.RuleChain.outerRule(emptyStore).around(rule)

    private fun fixture(store:SyncStore) {
        val today=LibraryRules.today()
        store.save("settings",JSONObject("""{"id":"home","avatarPreset":"whale","household":"小鲸的家","nickname":"小鲸"}"""))
        val pieces=listOf("蜜桃短袖/上装/tshirt-peach","蓝色开衫/外套/cardigan-blue","燕麦毛衣/上装/sweater-oat","花朵连衣裙/连体衣/dress-floral","小鲸鱼长裤/下装/trousers-sage","小花鞋/鞋袜/shoes-mary-jane","小白鞋/鞋袜/canvas-sneaker","小蓝帽/帽子/hat-blue","雏菊帽/帽子/daisy-hat","保暖外套/外套/jacket-beige")
        pieces.forEachIndexed { i,spec ->
            val (name,category,file)=spec.split('/')
            val piece=JSONObject().put("name",name).put("id","g$i").put("category",category).put("fit","合身").put("size","100").put("season","春秋").put("care",if(i==9)"待洗" else "可穿").put("photo","/assets/samples/garments/sample-garment-$file-thumb.webp")
            if(i==9) piece.put("modelVersion",JSONObject("""{"id":"ver1","tag":"v1","base":"atelier-v3","color":"#d6ba99","available":true,"template":"puffer"}"""))
            store.save("garments",piece)
        }
        listOf("小鲸鱼的一天/ocean-whale","月亮船/moon-boat","小兔刷牙/bunny-brushing","动物朋友/animal-friends","四季/four-seasons","小火车/train-adventure","森林音乐会/forest-music","小猫学颜色/color-kitten").forEachIndexed{i,s->
            val cover="/assets/samples/books/sample-book-${s.substringAfter('/')}-thumb.webp"
            store.save("books",JSONObject().put("name",s.substringBefore('/')).put("id","b$i").put("cover",cover).put("photo",cover).put("format","single").put("tag",if(i>4)"语言" else "认知").libStates("在家",if(i==1)"常读" else "未读"))
        }
        store.save("books",JSONObject("""{"id":"set","format":"set","name":"启蒙绘本套装","members":[{"name":"第一册"},{"name":"第二册"}]}"""))
        store.save("outfits",JSONObject("""{"id":"o1","name":"春日散步","garmentIds":["g0","g4","g5"]}"""))
        store.save("outfits",JSONObject("""{"id":"o2","name":"居家","garmentIds":["g0"]}"""))
        store.save("wear",JSONObject("""{"id":"w1","name":"今天这套衣服","date":"$today","garmentIds":["g0","g4","g5"]}"""))
        store.save("editions",JSONObject("""{"id":"e1","name":"海边的故事","author":"小鲸鱼","tag":"认知"}"""))
        store.save("purchases",JSONObject("""{"id":"p1","name":"蜜桃短袖","date":"$today","category":"衣物","amount":3900,"garmentId":"g0"}"""))
        store.save(captureCache,JSONObject("""{"id":"task","kind":"garments","type":"garment-ai","name":"保暖外套","status":"succeeded","target":"g9","recognize":true}"""))
    }

    private fun emptyEmulator(): SyncStore {
        val args=InstrumentationRegistry.getArguments()
        Assume.assumeTrue(args.getString("pageFixture")=="true" && Build.MODEL.contains("sdk",true))
        val store=SyncStore(rule.activity.applicationContext)
        check(store.addresses().isEmpty() && store.pending()==0 && listOf("settings","books","garments","purchases","local_tryon").all { store.rows(it).isEmpty() })
        return store
    }

    @Test fun outfitRoundTrip() {
        val store=emptyEmulator()
        fixture(store)
        rule.runOnIdle { rule.activity.desk.refresh() }
        fun click(text:String) = rule.onAllNodesWithText(text).onFirst().performClick()
        click("衣柜")
        rule.onNodeWithText("去试穿").assertIsDisplayed()
        click("搭配收藏")
        click("新建")
        rule.onNodeWithText("保存后试穿").assertIsDisplayed()
        rule.onNode(hasSetTextAction()).performTextInput("春游")
        rule.activityRule.scenario.onActivity { it.currentFocus?.clearFocus() }
        rule.onAllNodesWithText("＋ 选择").onFirst().performScrollTo().performClick()
        rule.onNodeWithText("蜜桃短袖").performScrollTo().performClick()
        click("保存后试穿")
        rule.onNodeWithText("我的搭配").assertExists()
        rule.runOnIdle { check(rule.activity.desk.previewIds()==listOf("g0")) }
        rule.onNodeWithContentDescription("返回").performClick()
        rule.onNodeWithText("春游").assertExists()
        click("春游")
        rule.onNodeWithText("搭配详情").assertExists()
        click("衣柜")
        rule.onNodeWithText("宝贝的衣柜").assertIsDisplayed()
        check(store.rows("outfits").count { it.libName=="春游" }==1)
    }

    @Test fun screens() {
        val args=InstrumentationRegistry.getArguments()
        val activity=rule.activity
        val store=emptyEmulator()
        if(args.getString("empty")!="true") fixture(store)
        val alternate=args.getString("variant")=="edit"
        if(alternate) {
            val now=System.currentTimeMillis()
            val date=weatherTime(now).toLocalDate().toString()
            val hours=(0..23).map { WeatherHour(it.toString().padStart(2,'0')+":00",16.0-kotlin.math.abs(it-14)*.6,"晴",5) }
            val day=WeatherDay("北京",date,"模拟数据",now,hours)
            activity.getSharedPreferences("weather",0).edit().putString("$date/北京",day.encode()).apply()
            store.save("settings",store.rows("settings").first { it.libId=="home" }.put("city","北京"))
        }
        rule.runOnIdle { activity.desk.refresh() }
        val output=File(activity.getExternalFilesDir(null),"pages").also {it.mkdirs()}
        val routes=listOf("today","tryon","books","growth","costs","settings/login","settings/onboarding","garments","garments/items/","capture/garments","capture/garments/manual","garments/detail/g0","tasks/job/task","garments/outfits/","garments/outfit/new:","garments/outfitDetail/o1","garments/wearHistory/","weather/now","garments/reminders/","books/items/","capture/books","capture/books/isbn/9787111128069","capture/books/manual","books/detail/b0","books/detail/set","books/check/","books/compare/","books/recommend/","books/history/","books/reading/new:","growth/nodes/语言","growth/observations/new","growth/timeline","costs","costs/new/books/b1","costs/detail/p1","costs","settings","profile","settings/garment-ai","settings/family","settings/invite","preferences","privacy","settings/data","settings/assets","tasks/jobs","archive","settings/account","settings/help","not-found","tasks/drafts","books/wish/","books/catalog/e1","model/g9")
        check(routes.size==55)
        val wanted=args.getString("pages")?.split(',')?.map(String::toInt)
        routes.forEachIndexed {index,normal ->
            val number=index+1
            if(wanted!=null && number !in wanted) return@forEachIndexed
            val route=if(alternate) when(number) {
                11 -> "garments/edit/g0"
                23 -> "books/edit/b0"
                else -> normal
            } else normal
            val code="M"+number.toString().padStart(2,'0')
            android.util.Log.i("PageGallery", "$code $route")
            rule.runOnIdle { activity.desk.go("today") }
            rule.runOnIdle { activity.desk.go(route) }
            rule.waitForIdle()
            if(number==34)rule.onNodeWithText("导出").performClick()
            if(number==37)rule.onAllNodesWithText("待补价格",substring=true).onFirst().performScrollTo().performClick()
            rule.waitForIdle()
            // Coil and the Filament surface finish outside the Compose test clock.
            SystemClock.sleep(if(number in listOf(1,2,55)) 1800L else 900L)
            if (number != 1) rule.onAllNodesWithContentDescription("返回").onFirst().assertIsDisplayed()
            rule.waitForIdle()
            val shot=checkNotNull(InstrumentationRegistry.getInstrumentation().uiAutomation.takeScreenshot())
            File(output,"$code.png").outputStream().use {check(shot.compress(Bitmap.CompressFormat.PNG,100,it))}
            shot.recycle()
        }
    }
}
