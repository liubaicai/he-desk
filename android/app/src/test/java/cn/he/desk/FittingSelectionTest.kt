package cn.he.desk

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class FittingSelectionTest {
    private fun garment(id: String) = JSONObject().put("id", id)

    @Test fun selectionIgnoresMissingIdsAndTracksRemaining() {
        val personal = List(16) { garment("starter-$it") }
        val picks = personal.take(4).map { it.libId }
        val selection = FittingSelection(personal, picks + "starter-0" + "removed")
        assertEquals(16, selection.pool.size)
        assertEquals(picks, selection.chosen.map { it.libId })
        assertEquals(12, selection.remaining)
    }

    @Test fun emptyWardrobeAndEmptySelectionStayConsistent() {
        val personal = listOf(garment("tee"), garment("skirt"))
        val actual = FittingSelection(personal, listOf("tee", "gone"))
        assertEquals(personal, actual.pool)
        assertEquals(listOf("tee"), actual.chosen.map { it.libId })
        assertEquals(1, actual.remaining)
        assertTrue(FittingSelection(personal, emptyList()).chosen.isEmpty())
        assertTrue(FittingSelection(emptyList(), listOf("tee")).pool.isEmpty())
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
