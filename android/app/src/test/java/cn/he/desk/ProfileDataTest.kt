package cn.he.desk

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Test
import java.time.LocalDate

class ProfileDataTest {
    private val today = LocalDate.of(2025, 3, 1)
    private val home = JSONObject().put("id", "home").put("childId", "baby").put("birth", "2023-04")
        .put("household", "小屋").put("_rev", 6)
    private fun sample(id: String = "measurement-1") = JSONObject().put("action", "measurement")
        .put("measurementId", id).put("date", "2024-02-29").put("height", "80.5")
    private fun details() = JSONObject().put("action", "profile").put("nickname", " 小鲸 ")
        .put("birth", "2023-04").put("avatarPreset", "toddler")

    @Test fun profileChangesOnlyChildFieldsAndKeepsBaseRevision() {
        val result = profileEdit(home, details(), today)
        assertEquals("小鲸", result.home.getString("nickname"))
        assertEquals("小屋", result.home.getString("household"))
        assertEquals(6, result.home.getInt("_rev"))
        assertEquals("baby", result.patch.getString("childId"))
        assertFalse(result.patch.has("household"))
        assertFalse(home.has("nickname"))
        assertEquals("home", profileEdit(JSONObject(), details(), today).patch.getString("childId"))
    }

    @Test fun reviseOnlySelectedSameDayEntryAndAllowClearingAField() {
        val first = profileEdit(home, sample().put("foot", "12"), today)
        val second = profileEdit(first.home, sample("measurement-2"), today)
        val fixed = profileEdit(second.home, sample().put("action", "measurement-revise").put("height", "81"), today)
        val rows = profileHistory(fixed.home)
        assertEquals(listOf("measurement-2", "measurement-1"), rows.map { it.getString("id") })
        assertEquals(80.5, rows[0].getDouble("height"), 0.0)
        assertEquals(81, rows[1].getInt("height"))
        assertFalse(rows[1].has("foot"))
        assertFalse(fixed.patch.has("measurements"))
        assertEquals("measurement-1", fixed.patch.getString("measurementId"))
        assertThrows(IllegalArgumentException::class.java) { profileEdit(home, fixed.patch, today) }
        assertThrows(IllegalArgumentException::class.java) { profileEdit(first.home, sample(), today) }
    }

    @Test fun validateDateNumbersAndBirthAgainstExistingHistory() {
        for (date in listOf("2023-03-31", "2025-03-02", "2025-02-29")) {
            assertThrows(IllegalArgumentException::class.java) { profileEdit(home, sample().put("date", date), today) }
        }
        for (height in listOf("", "19.9", "230.1", "90.22", "9e1")) {
            assertThrows(IllegalArgumentException::class.java) { profileEdit(home, sample().put("height", height), today) }
        }
        val measured = profileEdit(home, sample().put("weight", "0.4"), today).home
        assertThrows(IllegalArgumentException::class.java) { profileEdit(measured, details().put("birth", "2024-03"), today) }
        assertThrows(IllegalArgumentException::class.java) { profileEdit(home, details().put("nickname", "鲸".repeat(25)), today) }
        assertThrows(IllegalArgumentException::class.java) { profileEdit(home, details().put("avatarPreset", "custom"), today) }
    }

    @Test fun mergePrivateHistoryWithoutReplacingHouseholdSettings() {
        val response = details().put("id", "baby").put("history", JSONArray()).put("revision", 8)
            .put("height", "").put("weight", "")
        val merged = mergeProfile(home, response)
        assertEquals("home", merged.getString("id"))
        assertEquals("小屋", merged.getString("household"))
        assertEquals(8, merged.getInt("_rev"))
        assertEquals(0, merged.getJSONArray("measurements").length())
        assertThrows(IllegalArgumentException::class.java) { mergeProfile(home, response.put("id", "other")) }
    }
}
