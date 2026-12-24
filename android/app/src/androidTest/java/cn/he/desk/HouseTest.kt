package cn.he.desk

import androidx.test.platform.app.InstrumentationRegistry
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import org.junit.*
import org.junit.Assert.*
import kotlinx.coroutines.runBlocking
import org.json.JSONObject

class HouseTest {
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    @Test fun offlinePages() {
        listOf("衣柜","书架","成长","花费","今日").forEach {
            rule.onAllNodesWithText(it).onLast().performClick()
            rule.waitForIdle()
        }
        rule.onNodeWithText("今天，也在好好长大。").assertExists()
        rule.onNodeWithText("今晚一起读").assertExists()
        rule.onAllNodesWithText("拍照录入").onFirst().performScrollTo().performClick()
        rule.onNodeWithText("拍图书").assertExists()
        rule.onNodeWithText("拍衣物").assertExists()
        rule.waitUntil(15000) { rule.onAllNodesWithText("3D 示例").fetchSemanticsNodes().isNotEmpty() }
        rule.onNodeWithText("3D 示例").performScrollTo().performClick()
        rule.onNodeWithText("内置 16 件").performScrollTo()
        rule.onNodeWithText("短袖连衣裙").performScrollTo().performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick)
        rule.onNodeWithText("短袖连衣裙 ×").assertExists()
        rule.onNodeWithContentDescription("返回").performClick()
        rule.onNodeWithText("更换穿搭").performScrollTo().performClick()
        rule.onNodeWithText("短袖连衣裙 ×").assertExists()
        rule.onNodeWithContentDescription("返回").performClick()
        rule.onNodeWithContentDescription("设置").performClick()
        listOf("宝宝资料","家庭成员","偏好与提醒","隐私与 AI 授权","衣物与图书 · AI 服务","导出与备份","照片与模型","后台任务").forEach {
            rule.onNodeWithText(it).performScrollTo().performClick()
            rule.waitForIdle()
            rule.onAllNodesWithContentDescription("返回").onFirst().performClick()
        }
    }

    // Requires a dedicated emulator and an empty in-memory server via adb reverse.
    @Test fun disconnectedAndConcurrentEdits() {
        Assume.assumeTrue(InstrumentationRegistry.getArguments().getString("isolated")=="true")
        val ctx=rule.activity.applicationContext
        val store=SyncStore(ctx)
        val prefs=ctx.getSharedPreferences("desk",0)
        check(store.addresses().isEmpty() && store.pending()==0 && store.rows("settings").isEmpty())
        val row=JSONObject().put("id","home").put("city","杭州")
        store.save("settings",row)
        assertEquals(1,SyncStore(ctx).pending())
        runBlocking {
            assertTrue(store.sync().contains("本机"))
            prefs.edit().putBoolean("background",false).putString("lan","http://127.0.0.1:1").putString("remote","http://127.0.0.1:23874").commit()
            val status=store.sync()
            assertEquals(status,0,store.pending())
            val first=store.rows("settings").single()
            assertEquals(1,first.getInt("_rev"))
            store.save("settings",JSONObject(first.toString()).put("city","厦门"))
            store.request("/api/records/settings/home","PUT",first.put("city","苏州"),mapOf("If-Match" to "\"1\""))
            val result=store.sync()
            assertEquals(result,1,store.conflicts().size)
            val pair=store.conflicts().single()
            assertEquals("厦门",pair.getJSONObject("local").getString("city"))
            assertEquals("苏州",pair.getJSONObject("remote").getString("city"))
            store.resolve("settings","home",true)
            assertEquals(store.sync(),0,store.pending())
            assertEquals("厦门",store.rows("settings").single().getString("city"))
            assertEquals(3,store.rows("settings").single().getInt("_rev"))
            val plan=checkAssets(ctx,store)
            assertTrue(plan.files.size>800)
            assertEquals("内置资源和服务器不一致",0,plan.pending.size)
            val dir=java.io.File(ctx.filesDir,"photos").apply { mkdirs() }
            val photo=java.io.File(dir,"whale.jpg")
            ctx.assets.open("assets/brand/app-icon-512.png").use { input ->
                val bitmap=android.graphics.BitmapFactory.decodeStream(input)!!
                photo.outputStream().use { bitmap.compress(android.graphics.Bitmap.CompressFormat.JPEG,90,it) }
                bitmap.recycle()
            }
            prefs.edit().putBoolean("wifiOnly",false).commit()
            for (book in listOf(false,true)) {
                val kind=if(book) "books" else "garments"
                val item=JSONObject().put("id","test-$kind").put("name","鲸鱼").put("photo",photo.absolutePath)
                normalizeEntry(item,book,true)
                store.save(kind,manualEntry(item,book,"home"))
                assertEquals("鲸鱼",store.rows(kind).single().getString("name"))
                assertEquals(store.sync()+store.conflicts().toString(),0,store.pending())
                val remote=store.rows(kind).single().getString("photo")
                assertTrue(remote.startsWith("/api/media/"))
                assertTrue(store.cacheFile(remote).length()>0)
            }
            val wear=JSONObject("""{"id":"outfit-1","wearEntry":1,"wearToday":true,"childId":"home","name":"测试穿着","garmentIds":["test-garments"]}""")
            wear.put("date",java.time.LocalDate.now(java.time.ZoneId.of("Asia/Shanghai")).toString())
            store.save("wear",wear)
            assertEquals(store.sync()+store.conflicts().toString(),0,store.pending())
            assertEquals("outfit-1",store.rows("wear").single().getString("id"))
        }
    }
}
