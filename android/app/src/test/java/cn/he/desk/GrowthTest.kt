package cn.he.desk

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class GrowthTest {
    private fun order() = JSONObject("""{"id":"o","name":"动物套装","category":"图书","date":"2024-02-29","amount":1000,"channel":"ＡＢＣ","lines":[{"kind":"books","id":"s","name":"森林","amount":800}],"refunds":[{"key":"r","lineId":"books:s","date":"2024-03-02","amount":300}]}""")

    @Test fun amountsRequireIntegerCentsAndRealDates() {
        assertEquals(5L, parseYuan("0.05"))
        assertEquals(9999999999999L, parseYuan("99999999999.99"))
        assertEquals("-0.05", (-5L).priceInput())
        for (bad in listOf("", "1.", "-1", "12.345", "1e4", "1,000", "100000000000")) assertNull(parseYuan(bad))
        assertTrue("2024-02-29".isHouseDate())
        assertFalse("2023-02-29".isHouseDate())
        assertFalse(CostFilter(from = "2024-01-02", to = "2024-01-01").valid)
    }

    @Test fun growthRespectsChildAndExplicitOptOut() {
        val rows = listOf(
            JSONObject("""{"id":"a","bookId":"b","childId":"one","date":"2025-03-02"}"""),
            JSONObject("""{"id":"b","bookId":"b","childId":"one","growthTheme":"","date":"2025-03-01"}"""),
            JSONObject("""{"id":"c","childId":"two"}"""), JSONObject("""{"id":"d"}"""),
            JSONObject("""{"id":"e","childId":"one","archived":true}""")
        )
        val notes = listOf(JSONObject("""{"id":"o","tag":"感官","observationFocus":"自然观察","evidence":"tried","date":"2025-03-04"}"""))
        val events = growthEvents(rows + rows.first(), notes, listOf(JSONObject("""{"id":"b","tag":"语言"}""")), "one")
        assertEquals(listOf("o", "a", "b"), events.map { it.row.gId })
        assertEquals(listOf("感官", "语言", ""), events.map { it.tag })
        assertEquals("自然观察", events.first().topic)
        assertEquals("尝试过", events.first().status)
    }

    @Test fun refundsUseTheirOwnDateAndNeverDoubleCountAllocatedLines() {
        val orders = listOf(order())
        val march = CostFilter(from = "2024-03-01", to = "2024-03-31", query = "abc")
        assertEquals(-300L, costEntries(orders, march).single().amount)
        assertEquals(700L, costEntries(orders, CostFilter(query = "森林")).sumOf { it.amount ?: 0L })
        assertTrue(costEntries(orders, march.copy(type = "付款")).isEmpty())
        assertTrue(costEntries(orders, march.copy(category = "衣物")).isEmpty())
        assertEquals(200L, unallocated(orders.first()))
    }

    @Test fun refundsRespectEachAllocationAndReleaseTheEditedAmount() {
        val p = order()
        val original = p.refundRows().single()
        assertNull(p.refundIssue())
        assertEquals(500L, refundBudgets(p, null).single().limit)
        assertEquals(800L, refundBudgets(p, original).single().limit)
        val more = JSONObject(original.toString()).put("key", "r2").put("amount", 501)
        assertNotNull(p.refundIssue(listOf(original, more)))
        assertNull(p.refundIssue(listOf(original, more.put("amount", 500))))
        assertNotNull(p.refundIssue(listOf(original, original)))
        assertNotNull(p.refundIssue(listOf(more.put("lineId", JSONObject.NULL).put("amount", 1001))))
        p.getJSONArray("lines").getJSONObject(0).put("amount", 100)
        assertEquals("付款", costEntries(listOf(p), CostFilter()).single().type)
    }

    @Test fun legacyRefundAndUnknownPriceStayVisibleInTheRightFilters() {
        val p = order().apply { remove("refunds"); remove("lines"); put("refund", 100); put("refundDate", "2024-03-03") }
        assertEquals("legacy", p.refundRows().single().gText("key"))
        assertEquals(900L, refundBudgets(p, null).single().limit)
        val gift = JSONObject("""{"id":"g","category":"衣物","gift":true}""")
        val unknown = JSONObject("""{"id":"u","category":"图书","amount":null}""")
        assertEquals("价格待补", costEntries(listOf(gift, unknown), CostFilter(type = "付款")).single().type)
        assertEquals("礼物", costEntries(listOf(gift, unknown), CostFilter(type = "礼物")).single().type)
        assertTrue(costEntries(listOf(gift, unknown), CostFilter(from = "2020-01-01")).isEmpty())
    }

    @Test fun setAndMemberCannotBothBeClaimed() {
        val set = JSONObject("""{"id":"s","format":"set","members":[{"bookId":"m"}]}""")
        val inventory = mapOf("books" to listOf(set, JSONObject().put("id", "m")))
        assertTrue(costCandidates(inventory, listOf(order()), "").isEmpty())
        assertEquals("s", costCandidates(inventory, listOf(order()), "o").single().gId)
        val old = JSONObject("""{"id":"other","bookId":"m"}""")
        assertTrue(costCandidates(inventory, listOf(old), "").isEmpty())
    }
}
