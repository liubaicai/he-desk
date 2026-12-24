package cn.he.desk

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class CaptureQueueTest {
    private val draft = JSONObject().put("kind", "garments").put("id", "d1").put("_rev", 4).put("androidCaptureId", "abc")
        .put("photo", "/api/media/id/preview").put("childId", "baby")
    private val task = JSONObject().put("id", "d1").put("inventory", false).put("expectedRev", 4).put("stamp", "abc").put("revision", "config1")

    @Test fun isbnMatchesServerChecksumsAndPrefixes() {
        assertEquals("9780306406157", captureIsbn("0-306-40615-2"))
        assertEquals("9780804429573", captureIsbn("0 8044 2957 x"))
        assertEquals("9780306406157", captureIsbn("９７８０３０６４０６１５７"))
        assertEquals("", captureIsbn("9780306406158"))
        assertEquals("", captureIsbn("9790000000001"))
        assertEquals("", captureIsbn("4006381333931"))
        assertEquals("", captureIsbn("0306406153"))
    }

    @Test fun rejectsReplacedOrDeletedPhotos() {
        assertTrue(captureMatches(task, draft))
        assertFalse(captureMatches(task, draft.put("_rev", 5)))
        assertFalse(captureMatches(task, draft.put("_rev", 4).put("androidCaptureId", "def")))
        assertFalse(captureMatches(task, draft.put("androidCaptureId", "abc").put("deleted", true)))
    }

    @Test fun generationPinsSettingsAndDraftWithoutRepeatedRegeneration() {
        task.put("mode", "both").put("regenerate", true)
        assertTrue(runCatching { captureJob(draft, task, "other") }.isFailure)
        val job = captureJob(draft, task, "config1")
        assertEquals("photo-check", job.getString("type"))
        assertEquals("drafts", job.getString("kind"))
        assertEquals(4, job.getInt("draftRev"))
        assertTrue(job.getBoolean("recognize") && job.getBoolean("build") && job.getBoolean("regenerate"))
        assertFalse(captureJob(draft, task.put("attempted", true), "config1").has("regenerate"))
        val existing = captureJob(draft, task.put("inventory", true).put("mode", "build"), "config1")
        assertEquals("garment-ai", existing.getString("type"))
        assertEquals("garments", existing.getString("kind"))
        assertFalse(existing.has("draftRev"))
    }

    @Test fun bookConsentIsSeparateFromLookup() {
        val job = captureJob(draft.put("kind", "books"), task.put("mode", "book"), "config1")
        assertTrue(job.getBoolean("bookAI"))
        assertFalse(job.getBoolean("lookup"))
        assertFalse(job.has("build"))
        val local = captureJob(draft, task.put("mode", "check"), "")
        assertFalse(local.has("bookAI"))
        assertFalse(local.has("revision"))
    }

    @Test fun bookConfirmationKeepsPurchaseAndDuplicateTokenOutOfFields() {
        draft.put("kind", "books")
        val fields = JSONObject().put("format", "set").put("name", "套装").put("members", JSONArray().put(JSONObject().put("name", "第一册")))
            .put("editorPurchase", JSONObject().put("source", "gift")).put("photo", "/data/local.jpg")
        val data = captureConfirmation(draft, task.put("fields", fields).put("original", true).put("duplicate", "verified"))
        assertTrue(data.getBoolean("useOriginal"))
        assertEquals(4, data.getInt("revision"))
        assertEquals("verified", data.getString("duplicate"))
        assertEquals("gift", data.getJSONObject("purchase").getString("source"))
        assertEquals(1, data.getJSONArray("members").length())
        assertEquals(2, data.getJSONObject("fields").length())
    }

    @Test fun publishUsesSyncedMediaAndExplicitPreview() {
        val fields = JSONObject().put("name", "外套").put("photo", "/data/local.jpg").put("childId", "other")
        val data = captureConfirmation(draft, task.put("fields", fields).put("previewJob", "v1"))
        assertEquals("baby", data.getString("assignedChildId"))
        assertEquals("/api/media/id/preview", data.getString("photo"))
        assertEquals("v1", data.getString("previewJob"))
        assertEquals(4, data.getInt("previewDraftRev"))
        assertEquals(0, data.getInt("_rev"))
        assertFalse(data.has("androidCaptureId"))
        assertFalse(data.has("childId"))
    }
}
