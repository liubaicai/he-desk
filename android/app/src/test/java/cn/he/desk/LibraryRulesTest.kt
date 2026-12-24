package cn.he.desk

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class LibraryRulesTest {
    @Test fun normalizesValidEditionsAndRejectsBadChecksums() {
        assertEquals("9780306406157", LibraryRules.isbn("0-306-40615-2"))
        assertEquals("9780804429573", LibraryRules.isbn("0-8044-2957-x"))
        assertEquals("9780306406157", LibraryRules.isbn("９７８０３０６４０６１５７"))
        for (bad in listOf("9780306406156", "030640615X", "9790000000001", "abc", "")) assertEquals("", LibraryRules.isbn(bad))
    }

    @Test fun wishIdsMatchWebForIsbnCatalogAndManualEntries() {
        assertEquals("wish-b4e25867f4a0b9537a4e411d", LibraryRules.wishId("", "", "0-306-40615-2", "abc"))
        assertEquals("wish-e5da26fbdbf450337f674abd", LibraryRules.wishId("月光", "", "", "abc"))
        assertEquals("wish-ba81d924486fd9bcd2f239ef", LibraryRules.wishId(" 月・光 ", "Ada", "", ""))
    }

    @Test fun custodyPreservesReadingStateAndSourceRecord() {
        val old = JSONObject().put("status", "常读")
        val loan = old.libCopy().libStates("借出")
        assertEquals("在家", old.libStock)
        assertEquals("借出", loan.libStock)
        assertEquals("借出", loan.lib("status"))
        assertEquals("常读", loan.libReading)
        assertEquals("常读", loan.libStates("在家").lib("status"))
        val legacy = JSONObject().put("status", "借出")
        assertEquals("", legacy.libReading)
        assertEquals("", legacy.libStates("在家").libReading)
    }

    @Test fun onlyFittingCleanActiveItemsAreWearable() {
        val row = JSONObject().put("care", "可穿").put("fit", "合身")
        assertTrue(row.libWearable)
        assertFalse(row.libCopy().put("care", "待洗").libWearable)
        assertFalse(row.libCopy().put("fit", "待复查").libWearable)
        assertFalse(row.libCopy().put("lifecycle", "转赠").libWearable)
        assertFalse(row.libCopy().put("archived", true).libWearable)
        assertTrue(LibraryRules.conflict("上装", "连体衣"))
        assertTrue(LibraryRules.conflict("连体衣", "下装"))
        assertFalse(LibraryRules.conflict("外套", "连体衣"))
    }

    @Test fun datesAndContentsFollowWebConventions() {
        assertTrue(LibraryRules.validDate("2024-02-29"))
        assertFalse(LibraryRules.validDate("2025-02-29"))
        assertFalse(LibraryRules.validDate("2026-1-01"))
        assertEquals(setOf("月光", "a b"), LibraryRules.contents("1、月光；2. A  B\n月光").keys)
    }

    @Test fun remindersUseServerConditionRevisionsAndCategoryOrder() {
        val prefs = JSONObject().put("thresholds", JSONObject().put("袜子", 1)).put("fitReviewDays", 7)
        val sock = JSONObject().put("id", "g").put("category", "袜子").put("care", "待洗").put("fit", "合身")
            .put("fitCheckedAt", "2026-01-01").put("_rev", 5).put("_alertInventoryRevision", 3)
        val alerts = libraryReminders(listOf(sock), prefs, "2026-01-08").associateBy { it.key }
        assertEquals("v2:[1,\"g:合身:待洗:3\"]", alerts["temporary-7"]?.fingerprint)
        assertEquals("v2:[7,\"g:合身:2026-01-01:5\"]", alerts["fit-7"]?.fingerprint)
        assertTrue(libraryReminders(listOf(sock.put("care", "可穿")), prefs, "2026-01-07").isEmpty())
    }
}
