package cn.he.desk

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class FittingSelectionTest {
    private fun garment(id: String) = JSONObject().put("id", id)
    private val samples = List(16) { garment("sample-$it") }

    @Test fun twelveUnselectedTemplatesDoNotBecomeWardrobeItems() {
        val personal = emptyList<JSONObject>()
        val picks = samples.take(4).map { it.libId }
        val selection = FittingSelection(personal, samples, picks + "sample-0" + "removed")
        assertTrue(selection.demo)
        assertEquals(16, selection.pool.size)
        assertEquals(picks, selection.chosen.map { it.libId })
        assertEquals(12, selection.remaining)
        assertTrue(selection.worn.isEmpty())
    }

    @Test fun switchingToRealClothesExcludesExamplesAndExpiredSelections() {
        val personal = listOf(garment("tee"), garment("skirt"))
        val demo = FittingSelection(personal, samples, listOf("sample-0"))
        assertTrue(demo.demo)
        assertTrue(demo.worn.isEmpty())
        val actual = FittingSelection(personal, samples, listOf("tee", "sample-0", "gone"))
        assertFalse(actual.demo)
        assertEquals(personal, actual.pool)
        assertEquals(listOf("tee"), actual.chosen.map { it.libId })
        assertEquals(actual.chosen, actual.worn)
        assertEquals(1, actual.remaining)
        assertFalse(FittingSelection(personal, samples, emptyList()).demo)
        assertTrue(FittingSelection(emptyList(), samples, emptyList()).demo)
    }

    @Test fun sharedInventoryIncludesLaundryButExcludesOtherChildrenAndRetiredItems() {
        val rows = listOf(garment("shared"), garment("wash").put("assignedChildId", "a").put("care", "待洗"),
            garment("other").put("assignedChildId", "b"), garment("hidden").put("archived", true),
            garment("gone").put("deleted", true), garment("returned").put("lifecycle", "已退货"))
        assertEquals(listOf("shared", "wash"), rows.wardrobeFor("a").map { it.libId })
        assertEquals(listOf("shared", "other"), rows.wardrobeFor("b").map { it.libId })
        assertEquals(listOf("shared", "wash", "hidden", "returned"), rows.wardrobeFor("a", archived = true).map { it.libId })
    }
}
