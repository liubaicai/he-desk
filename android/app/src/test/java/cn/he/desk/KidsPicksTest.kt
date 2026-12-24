package cn.he.desk

import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File

class KidsPicksTest {
    @get:Rule val directory = TemporaryFolder()
    private val isbn = "9787533258634"
    private fun book(name: String = "月下看猫头鹰", tag: String = "自然") = JSONObject()
        .put("id", "cn_$name").put("tag", tag).put("source", "cn").put("name", name)
        .put("author", "Jane Yolen").put("minMonths", 36).put("maxMonths", 83).put("language", "中文")

    private fun picks(vararg entries: KidsEntry, filters: KidsFilter = KidsFilter(), owned: List<JSONObject> = emptyList(),
                      liked: Set<String> = emptySet(), wishes: List<JSONObject> = emptyList(), hidden: Set<String> = emptySet()) =
        rankKids(entries.toList(), owned, wishes, liked, hidden, filters, "2026-12-24")

    @Test fun shippedCatalogWorksWithActualReader() = runBlocking {
        val root = File("../../catalog")
        val snapshot = KidsStore(directory.root, { file, _ -> File(root, file).readBytes() }, { _, _ -> error("Unexpected network") }).load()
        val manifest = JSONObject(File(root, "manifest.json").readText())
        assertEquals(manifest.getInt("version"), snapshot.version)
        assertEquals(manifest.getInt("count"), snapshot.books.size)
        val entries = snapshot.books.map { KidsEntry(it) }
        assertTrue(entries.any { it.code == isbn })
        assertTrue(rankKids(entries, emptyList(), emptyList(), emptySet(), emptySet(), KidsFilter(0), "today").isNotEmpty())
        assertEquals(setOf("moe", "nlpi", "cn"), entries.map { it.book.lib("source") }.toSet())
    }

    @Test fun monthsAreInclusiveAndDoNotFillGaps() {
        val e = KidsEntry(book().put("ranges", "36-83,120-155"))
        for (i in listOf(36, 83, 120, 155)) assertEquals(e, picks(e, filters=KidsFilter(i)).single().entry)
        for (i in listOf(0, 35, 84, 119, 156)) assertTrue(picks(e, filters=KidsFilter(i)).isEmpty())
    }

    @Test fun duplicateEditionAndPaidAndHiddenAndSetAreExcludedButSimilarEditionsRemain() {
        val cn = KidsEntry(book().put("isbn", isbn))
        val old = book().put("isbn", "7-5332-5863-0")
        assertTrue(picks(cn, owned=listOf(old)).isEmpty())
        assertTrue(picks(cn, owned=listOf(book().put("format", "set").put("members", JSONArray().put(old)))).isEmpty())
        assertTrue(picks(cn, owned=listOf(book())).isEmpty())
        assertTrue(picks(cn, wishes=listOf(old.put("status", "已购买"))).isEmpty())
        assertTrue(picks(cn, hidden=setOf(cn.key)).isEmpty())
        assertTrue(picks(cn, owned=listOf(book().put("isbn", "9787533274252"))).single().overlap)
        assertTrue(picks(cn, owned=listOf(book().put("author", "另一作者"))).single().overlap)
        assertTrue(kidsWished(cn.book, listOf(old)))
        assertFalse(kidsWished(cn.book, listOf(book().put("isbn", "9787533274252"))))
    }

    @Test fun interestsAndGapsAndBudget() {
        val e = KidsEntry(book())
        val other = KidsEntry(book("睡吧", "睡前"))
        val manual = KidsEntry(book("星星").put("referencePrice", 3210), true)
        val owned = listOf(book("小松鼠"))
        assertEquals(other, picks(e, other, owned=owned).first().entry)
        assertEquals(e, picks(e, other, owned=owned, liked=setOf("自然")).first().entry)
        assertEquals(other, picks(e, other, owned=owned, filters=KidsFilter(collection="gap")).single().entry)
        assertEquals(e, picks(manual, e, filters=KidsFilter(cents=3209.toBigDecimal())).single().entry)
        assertEquals(manual, picks(manual, e, filters=KidsFilter(cents=3210.toBigDecimal())).first().entry)
        assertTrue(picks(e, filters=KidsFilter(language="英文")).isEmpty())
        assertTrue(picks(e, filters=KidsFilter(theme="感官")).isEmpty())
    }

    @Test fun searchBothScriptsAndIsbnAndBoundedOutboundLinks() {
        val e = KidsEntry(book().put("isbn", isbn).put("original", "月下看貓頭鷹").put("award", "凯迪克"))
        for (term in listOf("猫头鹰", "貓頭鷹", "jane yolen", "7533258630", "凯迪克")) {
            assertSame(e, picks(e, filters=KidsFilter(text=term, collection="award")).single().entry)
        }
        val links = kidsLinks(e.book)
        assertEquals(4, links.size)
        assertTrue(links.values.all { it.startsWith("https://") && isbn in it && "Jane" !in it })
        assertTrue(kidsLinks(book("A & B?家").put("notes", "private")).values.all { "A%20%26%20B%3F" in it && "private" !in it })
    }
}
