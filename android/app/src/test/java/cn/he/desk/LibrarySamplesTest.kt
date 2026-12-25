package cn.he.desk

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.File

class LibrarySamplesTest {
    private val root = File("../../public")

    @Test fun starterGarmentsAreRealWearableRecordsWithValidAssets() {
        val catalog = JSONObject(File(root, STAGE_DIR + "manifest.json").readText()).getJSONObject("templates")
        val garments = starterGarments(catalog)
        assertEquals(catalog.length(), garments.size)
        assertEquals(garments.size, garments.distinctBy { it.libId }.size)
        assertEquals(listOf("starter-cardigan", "starter-floral-skirt", "starter-mary-jane"), garments.take(3).map { it.libId })
        assertEquals(listOf("starter-cardigan", "starter-floral-skirt", "starter-mary-jane"), homePicks(garments).map { it.libId })
        for (item in garments) {
            assertTrue(item.libId.matches(SyncProtocol.id))
            assertFalse(item.optBoolean("demo"))
            assertTrue(File(root, item.lib("photo").trimStart('/')).isFile)
            assertTrue(item.lib("category") in LibraryRules.categories)
            assertTrue(item.lib("season") in LibraryRules.seasons)
            assertTrue(item.libWearable)
            assertTrue(catalog.has(item.lib("model")))
            val selection = FittingSelection(garments, listOf(item.libId))
            assertEquals(item.libId, selection.chosen.single().libId)
        }
    }

    @Test fun starterBooksAreRealAvailableCopiesWithLocalCovers() {
        val books = starterBooks()
        assertEquals(LibraryRules.themes.toSet(), books.map { it.lib("tag") }.toSet())
        assertEquals(books.size, books.distinctBy { it.libId }.size)
        for (book in books) {
            assertTrue(book.libId.matches(SyncProtocol.id))
            assertFalse(book.optBoolean("demo"))
            assertFalse(book.optBoolean("exclude"))
            assertTrue(File(root, book.lib("photo").trimStart('/')).isFile)
            assertTrue(book.lib("summary").isNotBlank())
            assertTrue(book.availableCopy)
            assertEquals("未读", book.libReading)
            assertEquals("在家", book.libStock)
        }
    }

    @Test fun stageActionsHaveDistinctChineseLabelsAndPositiveDurations() {
        val actions = StageAction.entries
        assertTrue(actions.size >= 4)
        assertEquals(actions.size, actions.map { it.label }.distinct().size)
        assertTrue(actions.all { it.label.isNotBlank() && it.duration > 0f })
    }
}
