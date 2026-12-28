package cn.he.desk

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayOutputStream

class UpdatesTest {
    @Test fun oldAvatarCannotReplaceBundledV43OrBlockWardrobeUpdates() {
        val previous = "716e0fd4fbe97e8643f93347db654723163ce7e04dbd05cb5f0d216c7328210f"
        val current = "54721451cf2b19e9b4599fc99928c70f69405f55ef60206387b07239bfe65b17"
        assertTrue(legacyAvatar("/${STAGE_DIR}base.glb", previous))
        assertFalse(legacyAvatar("/${STAGE_DIR}base.glb", current))
        assertFalse(legacyAvatar("/${STAGE_DIR}cardigan.glb", previous))
    }

    @Test fun countsAreScopedAndDeduplicated() {
        val rows = mapOf(
            "settings" to listOf(JSONObject("""{"id":"home","childId":"a"}""")),
            "wear" to listOf(
                JSONObject("""{"childId":"a","date":"2026-10-01","garmentIds":["shirt","pants"]}"""),
                JSONObject("""{"childId":"a","date":"2026-10-01","garmentIds":["shirt"]}"""),
                JSONObject("""{"childId":"b","date":"2026-10-01","garmentIds":["dress"]}""")),
            "reading" to listOf(
                JSONObject("""{"childId":"a","date":"2026-10-01"}"""),
                JSONObject("""{"childId":"a","date":"2026-09-30"}"""),
                JSONObject("""{"childId":"a","date":"2026-10-01","deleted":true}""")),
            "garments" to listOf(
                JSONObject("""{"assignedChildId":"a","care":"待洗"}"""),
                JSONObject("""{"assignedChildId":"b","care":"待洗"}"""),
                JSONObject("""{"assignedChildId":"a","care":"待洗","archived":true}"""))
        )
        assertEquals(WidgetCounts(2,1,1), widgetCounts("2026-10-01") { rows[it].orEmpty() })
    }

    @Test fun transferMustMatchLengthAndHash() {
        val item = PublicAsset("/assets/icons/test.svg", 3L,
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad")
        val output = ByteArrayOutputStream()
        assertTrue(item.verify("abc".byteInputStream(), output))
        assertEquals("abc", output.toString("UTF-8"))
        for (invalid in listOf("ab", "abcd", "abd")) assertFalse(item.verify(invalid.byteInputStream()))
    }
}
