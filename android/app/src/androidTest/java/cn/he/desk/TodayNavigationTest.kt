package cn.he.desk

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test

/** Run with -e todayFixture true on a disposable emulator with an empty store. */
class TodayNavigationTest {
    private val rule = createAndroidComposeRule<MainActivity>()
    private val emptyStore = object : org.junit.rules.ExternalResource() {
        override fun before() {
            val prefs = InstrumentationRegistry.getInstrumentation().targetContext.getSharedPreferences("desk", 0)
            check(prefs.edit().putBoolean("starterSeeded", true).commit())
        }
    }
    @get:Rule val rules = org.junit.rules.RuleChain.outerRule(emptyStore).around(rule)

    @Test fun populatedHomeOpensTheSelectedRecords() {
        assumeTrue(InstrumentationRegistry.getArguments().getString("todayFixture") == "true")
        val store = SyncStore(rule.activity.applicationContext)
        check(store.addresses().isEmpty() && store.pending() == 0 &&
            listOf("garments", "books", "local_tryon", "settings").all { store.rows(it).isEmpty() })
        rule.onNodeWithText("选择城市").performClick()
        rule.onNodeWithText("常用城市").assertExists()
        rule.onNodeWithContentDescription("返回").performClick()
        store.save("garments", JSONObject().put("id", "fixture-tee").put("category", "上装")
            .put("name", "蜜桃短袖").put("care", "可穿").put("fit", "合身").put("template", "short-sleeve"))
        store.save("books", JSONObject().put("id", "fixture-book").put("name", "小鲸鱼的一天"))
        rule.waitUntil(5000) { rule.onAllNodesWithText("记录共读").fetchSemanticsNodes().isNotEmpty() }
        fun goBack() {
            rule.onAllNodesWithContentDescription("返回").onFirst().performClick()
            rule.onNodeWithText("今晚一起读").assertExists()
        }
        rule.onNodeWithContentDescription("蜜桃短袖").performScrollTo().performClick()
        rule.onNodeWithText("衣物详情").assertExists()
        goBack()
        rule.onNodeWithText("《小鲸鱼的一天》").performScrollTo().performClick()
        rule.onNodeWithText("图书详情").assertExists()
        goBack()
        rule.onNodeWithText("记录共读").performScrollTo().performClick()
        rule.onNodeWithText("记录这次共读").assertExists()
        rule.onNodeWithText("今晚一起读").assertDoesNotExist()
        goBack()
        rule.onNodeWithText("库存待核对", substring = true).performScrollTo().performClick()
        rule.onNodeWithText("提醒中心").assertExists()
        goBack()
        rule.onNodeWithText("本月净投入").performScrollTo().performClick()
        rule.onNodeWithText("今晚一起读").assertDoesNotExist()
    }
}
