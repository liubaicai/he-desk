package cn.he.desk

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test

class BookDiscoveryUiTest {
    @get:Rule val rule = createAndroidComposeRule<MainActivity>()

    @Test fun filterDraftAndDetailActions() {
        rule.runOnIdle { rule.activity.desk.go("books/recommend/discover") }
        fun button(text: String) = rule.onNode(hasText(text) and hasClickAction())
        fun click(text: String) = button(text).performClick()
        fun await(text: String) = rule.waitUntil(15000) {
            rule.onAllNodesWithText(text).fetchSemanticsNodes().isNotEmpty()
        }
        button("发现新书").assertIsSelected()
        click("筛选")
        click("自然")
        rule.onNodeWithContentDescription("取消筛选").performClick()
        click("筛选")
        button("全部").assertIsSelected()
        val month = rule.onAllNodes(hasSetTextAction() and hasText("月龄")).onFirst()
        month.performTextReplacement("217")
        button("应用筛选").assertIsNotEnabled()
        month.performTextReplacement("18")
        button("应用筛选").assertIsEnabled().performClick()
        await("18 个月")
        rule.onNode(hasText("简体精选") and isSelectable()).performClick()
        rule.onNode(hasSetTextAction()).performTextReplacement("9787533256739")
        await("1 条 · 离线可查")
        button("详情").performScrollTo().performClick()
        await("童书详情")
        await("加入想读")
        val check = button("买前查重").performScrollTo().assertHeightIsAtLeast(48.dp).getUnclippedBoundsInRoot()
        val wish = button("加入想读").assertHeightIsAtLeast(48.dp).getUnclippedBoundsInRoot()
        assertEquals(check.top, wish.top)
        assertEquals(check.bottom, wish.bottom)
        assertEquals((check.right - check.left).value, (wish.right - wish.left).value, 1f)
    }
}
