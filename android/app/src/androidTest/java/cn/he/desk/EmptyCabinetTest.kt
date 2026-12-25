package cn.he.desk

import android.os.Build
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.ExternalResource
import org.junit.rules.RuleChain

class EmptyCabinetTest {
    private val rule = createAndroidComposeRule<MainActivity>()
    private val emptyStore = object : ExternalResource() {
        override fun before() {
            val prefs = InstrumentationRegistry.getInstrumentation().targetContext.getSharedPreferences("desk", 0)
            check(prefs.edit().putBoolean("starterSeeded", true).commit())
        }
    }
    @get:Rule val rules: RuleChain = RuleChain.outerRule(emptyStore).around(rule)

    @Test fun emptyFurnitureKeepsZeroCountsWithoutSampleData() {
        assumeTrue(Build.MODEL.contains("sdk", true) && InstrumentationRegistry.getArguments().getString("pageFixture") == "true")
        val store = SyncStore(rule.activity.applicationContext)
        check(store.addresses().isEmpty() && store.pending() == 0 &&
            listOf("settings", "garments", "books", "local_tryon", "outfits").all { store.rows(it).isEmpty() })
        rule.onNodeWithText("还没录入衣物").assertExists()
        rule.onNodeWithText("衣柜").performClick()
        for (label in listOf("上装", "裤裙", "鞋袜", "配饰", "查看全部 ›", "拍照录入", "衣物管理")) {
            rule.onNodeWithText(label).assertExists()
        }
        rule.onNodeWithText("去试穿").performScrollTo().performClick()
        rule.onNodeWithText("我的衣柜 0 件").assertExists()
        rule.onNodeWithText("衣柜单品 0 件").assertExists()
        rule.onNodeWithText("保存为搭配").assertDoesNotExist()
        rule.onNodeWithText("书架").performClick()
        rule.onNodeWithContentDescription("空书架").assertIsDisplayed()
        rule.onNodeWithText("录入一本书").assertHasClickAction()
        rule.onNodeWithText("买前查一查").assertHasClickAction()
        check(store.rows("garments").isEmpty() && store.rows("books").isEmpty() && store.pending() == 0)
    }
}
