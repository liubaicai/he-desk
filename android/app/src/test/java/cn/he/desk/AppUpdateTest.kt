package cn.he.desk

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.IOException

class AppUpdateTest {
    private val hash = "a4".repeat(32)
    private val repo = "owner/house"
    private val release = AppRelease("1.0.9", 13L, 1024L, hash)

    private fun published(version: String = "1.0.9") = JSONObject().apply {
        put("tag_name", "android-v$version")
        put("draft", false)
        put("prerelease", false)
        put("assets", JSONArray().put(JSONObject().put("name", "WhaleHouse-$version.apk").put("state", "uploaded")
            .put("id", 13L).put("size", 1024L).put("digest", "sha256:$hash")))
    }

    private fun choose(row: JSONObject) = selectAppRelease(JSONArray().put(row), 1) { error("unexpected request") }

    @Test fun highestStableVersionIgnoresDraftsPreviewsAndOtherProducts() {
        val list = JSONArray().put(published("1.0.11").put("draft", true))
            .put(published("1.0.12").put("prerelease", true)).put(published("1.0.12-rc1"))
            .put(published("1.0.13").put("tag_name", "web-v1.0.13"))
            .put(published("1.0.9")).put(published("1.0.10")).put(published("1.0.0"))
        assertEquals(11, selectAppRelease(list, 10) { error("unused") }!!.code)
        assertNull(selectAppRelease(list, 11) { error("unused") })
        assertNull(selectAppRelease(list, 12) { error("unused") })
        assertThrows(AppUpdateFailure::class.java) { choose(published("1.0.001")) }
        assertThrows(IllegalArgumentException::class.java) { versionCodeOf("1.0.2100000000") }
        assertEquals(1, versionCodeOf("1.0.0"))
    }

    @Test fun exactApkAndValidDigestAreRequired() {
        assertEquals(release, choose(published()))
        assertEquals(release, AppRelease.decode(release.encode()))
        listOf("name" to "other.apk", "state" to "new", "digest" to "md5:$hash", "digest" to "sha256:bad",
            "id" to -1, "size" to 0, "size" to Long.MAX_VALUE).forEach { (key, value) ->
            val row = published()
            row.getJSONArray("assets").getJSONObject(0).put(key, value)
            assertThrows(Exception::class.java) { choose(row) }
        }
        val duplicate = published()
        duplicate.getJSONArray("assets").put(JSONObject().put("name", "second.apk"))
        assertThrows(AppUpdateFailure::class.java) { choose(duplicate) }
    }

    @Test fun missingDigestRequiresMatchingChecksumFromThisRelease() {
        val row = published()
        val assets = row.getJSONArray("assets")
        assets.getJSONObject(0).put("digest", JSONObject.NULL)
        assertThrows(AppUpdateFailure::class.java) { choose(row) }
        assets.put(JSONObject().put("id", 987).put("name", "SHA256SUMS").put("state", "uploaded").put("size", 256))
        val list = JSONArray().put(row)
        val sum = "$hash  ${release.filename}"
        assertEquals(release, selectAppRelease(list, 1) { id ->
            assertEquals(987L, id)
            "$hash  docs.zip\r\n$sum\r\n"
        })
        assertEquals(release, selectAppRelease(list, 1) { "$hash *${release.filename}" })
        for (bad in listOf("$hash  foo.apk", "$sum\n$sum", "$hash  ../${release.filename}", "$sum.bak")) {
            assertThrows(AppUpdateFailure::class.java) { selectAppRelease(list, 1) { bad } }
        }
        assets.getJSONObject(0).put("digest", "sha256:bad")
        assertThrows(IllegalArgumentException::class.java) { selectAppRelease(list, 1) { sum } }
    }

    @Test fun privateCredentialsOnlyReachRepositoryApi() {
        val token = "github_pat_" + "x".repeat(40)
        assertTrue(validUpdateToken(token))
        assertFalse(validUpdateToken("ghp_" + "x".repeat(40)))
        assertFalse(validUpdateToken(token + "\n"))
        assertNull(githubRequest(repo, null, null).header("Authorization"))
        val api = githubRequest(repo, 17L, token)
        assertEquals("https://api.github.com/repos/owner/house/releases/assets/17", api.url.toString())
        assertEquals("application/octet-stream", api.header("Accept"))
        assertEquals("Bearer $token", api.header("Authorization"))
        val redirected = githubAssetRedirect(api.url, "https://release-assets.githubusercontent.com/abc?sig=test")
        assertNull(redirected.header("Authorization"))
        assertFalse(redirected.url.toString().contains(token))
        for (bad in listOf("abc/..", "../house", "owner/house?x", "owner/house/releases", "user@host/house")) {
            assertThrows(IllegalArgumentException::class.java) { githubRequest(bad, null, token) }
        }
        assertFalse(updateError(IOException("https://github.com?token=$token")).contains(token))
    }

    @Test fun rejectsUnknownOrInsecureDownloadRedirects() {
        val from = githubRequest(repo, 2L, null).url
        for (bad in listOf("http://objects.githubusercontent.com/a", "https://objects.githubusercontent.com.evil.example/",
            "https://objects.githubusercontent.com:444/a", "https://user@objects.githubusercontent.com/a",
            "https://example.com/abc", "/repos/other/house/releases/assets/1")) {
            assertThrows(AppUpdateFailure::class.java) { githubAssetRedirect(from, bad) }
        }
    }

    @Test fun exactPackageVersionAndAllCurrentSignersMustMatch() {
        fun validate(name: String = "cn.he.desk", version: String = "1.0.9", code: Long = 10,
                     signers: Set<String> = setOf("B", "A"), current: Long = 1) =
            validateArchive(release, "cn.he.desk", current, setOf("A", "B"), name, version, code, signers)
        validate()
        assertThrows(AppUpdateFailure::class.java) { validate(name = "cn.he.other") }
        assertThrows(AppUpdateFailure::class.java) { validate(version = "1.0.8") }
        assertThrows(AppUpdateFailure::class.java) { validate(code = 11) }
        assertThrows(AppUpdateFailure::class.java) { validate(current = 10) }
        assertThrows(AppUpdateFailure::class.java) { validate(signers = emptySet()) }
        assertThrows(AppUpdateFailure::class.java) { validate(signers = setOf("A")) }
        assertThrows(AppUpdateFailure::class.java) { validate(signers = setOf("A", "C")) }
    }

    @Test fun foregroundChecksAreThrottled() {
        assertTrue(shouldAutoCheck(0, 10, true, true))
        assertFalse(shouldAutoCheck(0, 10, false, true))
        assertFalse(shouldAutoCheck(0, 10, true, false))
        assertFalse(shouldAutoCheck(1, 10, true, true))
        assertTrue(shouldAutoCheck(1, 6 * 60 * 60 * 1000L + 1, true, true))
    }

    @Test fun downloadStartsImmediatelyForAutomaticAndManualChecks() {
        assertTrue(shouldStartDownload(4, 0, 0, auto = true, enabled = true))
        assertTrue(shouldStartDownload(4, 0, 0, auto = false, enabled = false))
        assertFalse(shouldStartDownload(4, 0, 0, auto = true, enabled = false))
    }

    @Test fun declinedInstallDoesNotRepeatOrBlockNewerVersions() {
        assertFalse(shouldStartDownload(4, 4, 4, auto = true, enabled = true))
        assertFalse(shouldStartDownload(4, 4, 4, auto = false, enabled = true))
        assertFalse(shouldStartDownload(4, 4, 0, auto = true, enabled = true))
        assertTrue(shouldStartDownload(4, 4, 0, auto = false, enabled = false))
        assertTrue(shouldStartDownload(5, 4, 4, auto = true, enabled = true))
        assertTrue(shouldStartDownload(5, 4, 4, auto = false, enabled = false))
    }
}
