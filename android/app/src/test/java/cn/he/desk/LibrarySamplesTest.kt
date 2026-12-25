package cn.he.desk

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.File

class LibrarySamplesTest {
    private val root = File("../../public")

    @Test fun allFittingTemplatesCanOpenFromTheCabinet() {
        val catalog = JSONObject(File(root, STAGE_DIR + "manifest.json").readText()).getJSONObject("templates")
        val stock = fittingStock(catalog)
        val garments = wardrobeSamples(catalog)
        assertEquals(catalog.length(), garments.size)
        assertEquals(garments.size, garments.distinctBy { it.libId }.size)
        for (item in garments) {
            assertTrue(File(root, item.lib("photo").trimStart('/')).isFile)
            assertTrue(item.lib("category") in LibraryRules.categories)
            assertTrue(item.lib("season") in LibraryRules.seasons)
            assertFalse(item.libWearable)
            val selection = FittingSelection(listOf(JSONObject().put("id", "mine")), stock, listOf(item.libId))
            assertTrue(selection.demo)
            assertEquals(item.libId, selection.chosen.single().libId)
        }
    }

    @Test fun sampleBooksHaveLocalCoversAndPromptsButAreNotAvailableCopies() {
        val books = sampleBooks()
        assertEquals(LibraryRules.themes.toSet(), books.map { it.lib("tag") }.toSet())
        assertEquals(books.size, books.distinctBy { it.libId }.size)
        for (book in books) {
            assertTrue(File(root, book.lib("photo").trimStart('/')).isFile)
            assertTrue(book.lib("prompt").isNotBlank())
            assertFalse(book.availableCopy)
        }
    }
}
