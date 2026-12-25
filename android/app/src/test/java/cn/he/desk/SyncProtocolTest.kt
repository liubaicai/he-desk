package cn.he.desk

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.IOException

class SyncProtocolTest {
    @Test fun equalRowsIgnoreOnlyTheRootRevisionAndKeyOrder() {
        val local = JSONObject("""{"id":"home","_rev":1,"nested":[{"x":1,"b":null}]}""")
        val remote = JSONObject("""{"nested":[{"b":null,"x":1.0}],"_rev":2,"id":"home"}""")
        val op = SyncMutation(1, "settings", "home", 1, null, local)
        assertEquals(remote, SyncProtocol.merge(op, remote))
        remote.getJSONArray("nested").getJSONObject(0).remove("b")
        assertNull(SyncProtocol.merge(op, remote))
        assertFalse(SyncProtocol.same(JSONArray("[1,2]"), JSONArray("[2,1]")))
        assertFalse(SyncProtocol.same("1", 1))
    }

    @Test fun threeWayMergeKeepsBothEditsWithoutMutatingInputs() {
        val base = JSONObject("""{"id":"home","_rev":2,"city":"杭州","activity":"室内","readingTheme":"动物"}""")
        val local = JSONObject(base.toString()).put("city", "苏州").apply { remove("readingTheme") }
        val remote = JSONObject(base.toString()).put("activity", "户外").put("_rev", 4)
        val op = SyncMutation(1, "settings", "home", 2, null, local, base)
        val merged = requireNotNull(SyncProtocol.merge(op, remote))
        assertEquals("苏州", merged.getString("city"))
        assertFalse(merged.has("readingTheme"))
        assertEquals("户外", merged.getString("activity"))
        assertEquals(4, merged.getInt("_rev"))
        assertEquals("杭州", remote.getString("city"))
        assertEquals("室内", local.getString("activity"))
        assertNull(SyncProtocol.merge(op.copy(base = null), remote))
        assertNull(SyncProtocol.merge(op.copy(payload = null), remote))
        assertNull(SyncProtocol.merge(op.copy(refund = "r"), remote))
        assertNull(SyncProtocol.merge(op, JSONObject(remote.toString()).put("_rev", 2)))
        assertNull(SyncProtocol.merge(op, JSONObject(remote.toString()).put("childId", "other")))
        assertNull(SyncProtocol.merge(op, remote.put("city", "厦门")))
    }

    @Test fun overlappingNestedPreferencesAndProfileOperationsNeedReview() {
        val base = JSONObject("""{"id":"home","_rev":1,"thresholds":{"a":1,"b":2}}""")
        val local = JSONObject(base.toString()).put("thresholds", JSONObject("""{"a":3,"b":2}"""))
        val remote = JSONObject(base.toString()).put("_rev", 2).put("thresholds", JSONObject("""{"a":1,"b":4}"""))
        val op = SyncMutation(1, "settings", "home", 1, null, local, base)
        assertNull(SyncProtocol.merge(op, remote))
        assertNull(SyncProtocol.merge(op.copy(payload = local.put("_childPatch", JSONObject())), remote))
    }

    @Test fun onlyUnconfiguredInstallsUseTheBuiltInServer() {
        val default = listOf("http://192.168.2.229:4173")
        assertEquals(default, SyncProtocol.addresses(null, null, true, true))
        assertEquals(default, SyncProtocol.addresses(null, null, false, false))
        val custom = "https://desk.example.org"
        assertEquals(listOf(custom), SyncProtocol.addresses(custom, null, true, true))
        assertEquals(listOf(custom), SyncProtocol.addresses(null, custom, true, true))
        assertEquals(emptyList<String>(), SyncProtocol.addresses("", null, true, true))
    }

    @Test fun routesHonorPreferenceAndSwitching() {
        val lan = "http://192.168.0.10:8090"
        val remote = "https://desk.example.org"
        assertEquals(listOf(lan, remote), SyncProtocol.addresses(" $lan/", remote, true, true))
        assertEquals(listOf(remote), SyncProtocol.addresses(lan, remote, false, false))
        assertEquals(listOf(remote), SyncProtocol.addresses("", remote, true, false))
        assertEquals(emptyList<String>(), SyncProtocol.addresses("", "", true, true))
        assertThrows(IllegalArgumentException::class.java) { SyncProtocol.addresses("https://user@desk.example.org", "", true, true) }
    }

    @Test fun familyBindingRequiresSameInstanceAndMembership() {
        fun session(mode: String, home: String, role: String, instance: String?) = JSONObject()
            .put("mode", mode).put("instanceId", instance)
            .put("account", JSONObject().put("home", home).put("id", "user").put("role", role))
        val local = session("local", "local-device", "admin", "one")
        assertEquals(SyncProtocol.identity(local, "lan"), SyncProtocol.identity(local, "remote"))
        val legacy = session("local", "local-device", "admin", null)
        assertNotEquals(SyncProtocol.identity(legacy, "lan"), SyncProtocol.identity(legacy, "remote"))
        val alice = SyncProtocol.identity(session("mail", "A", "admin", "one"), "lan")
        for (other in listOf(session("mail", "B", "admin", "one"), session("mail", "A", "viewer", "one"),
            session("mail", "A", "admin", "two"))) assertNotEquals(alice, SyncProtocol.identity(other, "lan"))
        assertThrows(IOException::class.java) { SyncProtocol.identity(JSONObject(), "lan") }
    }

    @Test fun offlineRefundsPreserveLegacyHistoryAndIntent() {
        val order = JSONObject().put("id", "order").put("refund", 400).put("refundDate", "2025-04-02").put("_rev", 3)
        val add = JSONObject().put("amount", 25).put("date", "2025-04-03")
        val updated = SyncProtocol.refund(order, "another", add)
        assertEquals("new", add.getString("intent"))
        assertTrue(add.isNull("lineId"))
        assertFalse(updated.has("refund"))
        assertEquals(2, updated.getJSONArray("refunds").length())
        val edit = JSONObject().put("amount", 26).put("date", "2025-04-03")
        val edited = SyncProtocol.refund(updated, "another", edit)
        assertEquals("edit", edit.getString("intent"))
        val final = SyncProtocol.refund(edited, "legacy", null)
        assertEquals(26, final.getJSONArray("refunds").getJSONObject(0).getInt("amount"))
        assertEquals(3L, SyncProtocol.revision(final))
        assertEquals(0L, SyncProtocol.revision(null))
    }

    @Test fun privateMediaOnlyMatchesKnownRoutesAndPhotoFields() {
        val path = "/api/media/00000000-0000-0000-0000-000000000001/preview"
        assertTrue(SyncProtocol.asset.matches(path))
        assertTrue(SyncProtocol.asset.matches("/api/models/shirt/texture/version-3/back"))
        assertFalse(SyncProtocol.asset.matches("/api/models/../texture/version-3/front"))
        val row = JSONObject().put("notes", path).put("items", JSONArray().put(JSONObject().put("photo", path)))
        SyncProtocol.photos(row) { "mapped" }
        assertEquals(path, row.getString("notes"))
        assertEquals("mapped", row.getJSONArray("items").getJSONObject(0).getString("photo"))
    }
}
