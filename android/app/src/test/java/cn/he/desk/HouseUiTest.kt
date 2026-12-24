package cn.he.desk

import org.junit.Assert.*
import org.junit.Test

class HouseUiTest {
    @Test fun filterSummaryRespectsSource() {
        val filters = BookFilters("18", "自然", "中文", "35.50")
        assertEquals("18 个月 · 自然 · 中文 · 35.50 元以内", filters.summary(true))
        assertEquals("18 个月 · 自然 · 中文", filters.summary(false))
        assertEquals("", BookFilters().summary(true))
    }

    @Test fun filterLimits() {
        for (m in listOf("", "0", "216")) assertFalse(BookFilters(month = m).invalidMonth)
        for (m in listOf("-1", "217", "1.2")) assertTrue(BookFilters(month = m).invalidMonth)
        for (p in listOf("", "0", "10.5", "9999999.99")) assertFalse(BookFilters(budget = p).invalidBudget)
        for (p in listOf("-1", "1.234", "10000000")) assertTrue(BookFilters(budget = p).invalidBudget)
    }

    @Test fun displayForecastWithoutFloatingPointArtifacts() {
        assertEquals("10.6", 10.600000000000001.forecastLabel())
        assertEquals("-3.2", (-3.15).forecastLabel())
        assertEquals("0", (-0.01).forecastLabel())
        assertEquals("20", 20.0.forecastLabel())
    }
}
