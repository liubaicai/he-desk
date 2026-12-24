package cn.he.desk

import okhttp3.HttpUrl
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.ResponseBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

// Only messages created locally are safe to display or put in WorkManager output.
internal class AppUpdateFailure(message: String) : IOException(message)

internal fun updateError(error: Exception): String = when (error) {
    is AppUpdateFailure -> error.message.orEmpty()
    is IOException -> "连接 GitHub 或读写安装包失败，请检查网络和存储空间后重试。"
    else -> "更新信息无效或无法校验，请重新检查版本。"
}

internal data class AppRelease(val version: String, val asset: Long, val size: Long, val sha256: String) {
    val code = versionCodeOf(version)
    val filename = "WhaleHouse-$version.apk"

    init {
        require(asset > 0 && size in 1..MAX_APK && sha256.matches(hashPattern))
    }

    fun encode(): String = JSONObject().put("version", version).put("asset", asset)
        .put("size", size).put("sha256", sha256).toString()

    companion object {
        fun decode(value: String) = with(JSONObject(value)) {
            AppRelease(getString("version"), getLong("asset"), getLong("size"), getString("sha256"))
        }
    }
}

private const val MAX_APK = 512L * 1024 * 1024
private const val MAX_SUMS = 64L * 1024
private val hashPattern = Regex("[a-f0-9]{64}")
private val stableVersion = Regex("1\\.0\\.(0|[1-9][0-9]{0,9})")

internal fun versionCodeOf(version: String): Int {
    require(version.matches(stableVersion))
    val patch = version.substringAfterLast('.').toLong()
    require(patch < 2_100_000_000L)
    return patch.toInt() + 1
}

private fun JSONArray.objects() = List(length()) { getJSONObject(it) }

internal fun selectAppRelease(releases: JSONArray, currentCode: Int, sums: (Long) -> String): AppRelease? {
    val target = releases.objects().mapNotNull { release ->
        if (release.optBoolean("draft") || release.optBoolean("prerelease")) return@mapNotNull null
        val tag = release.optString("tag_name")
        if (!tag.startsWith("android-v")) return@mapNotNull null
        val version = tag.removePrefix("android-v")
        if (!version.matches(stableVersion)) return@mapNotNull null
        version to release
    }.maxByOrNull { versionCodeOf(it.first) }
        ?: throw AppUpdateFailure("当前仓库还没有发布 Android 稳定版。")
    val version = target.first
    if (versionCodeOf(version) <= currentCode) return null
    val assets = target.second.getJSONArray("assets").objects()
    val filename = "WhaleHouse-$version.apk"
    val apk = assets.singleOrNull { it.optString("name").endsWith(".apk", ignoreCase = true) }
        ?.takeIf { it.optString("name") == filename && it.optString("state") == "uploaded" }
        ?: throw AppUpdateFailure("该版本没有唯一的完整安装包，请稍后再试。")
    val digest = if (apk.isNull("digest")) "" else apk.getString("digest")
    val hash = when {
        digest.isEmpty() -> {
            val file = assets.singleOrNull { it.optString("name") == "SHA256SUMS" }
                ?.takeIf { it.optString("state") == "uploaded" && it.optLong("size") in 1..MAX_SUMS }
                ?: throw AppUpdateFailure("该版本未提供 SHA-256 校验值，已停止更新。")
            val row = Regex("^([a-fA-F0-9]{64})[ \\t]+\\*?${Regex.escape(filename)}$")
            sums(file.getLong("id")).lineSequence().mapNotNull { row.matchEntire(it)?.groupValues?.get(1) }
                .singleOrNull()?.lowercase() ?: throw AppUpdateFailure("校验清单中找不到唯一匹配的安装包。")
        }
        digest.startsWith("sha256:") -> digest.removePrefix("sha256:").lowercase()
        else -> throw AppUpdateFailure("GitHub 返回的校验格式不受支持。")
    }
    return AppRelease(version, apk.getLong("id"), apk.getLong("size"), hash)
}

internal fun githubRequest(repository: String, assetId: Long?, token: String?): Request {
    require(repository.matches(Regex("[A-Za-z0-9-]+/[A-Za-z0-9_.-]+")))
    require(repository.substringAfter('/') !in setOf(".", ".."))
    val url = HttpUrl.Builder().scheme("https").host("api.github.com")
        .addPathSegments("repos/$repository/releases")
    if (assetId == null) url.addQueryParameter("per_page", "100")
    else {
        require(assetId > 0)
        url.addPathSegments("assets/$assetId")
    }
    return Request.Builder().url(url.build()).header("User-Agent", "WhaleHouse-Android")
        .header("Accept", if (assetId == null) "application/vnd.github+json" else "application/octet-stream")
        .header("X-GitHub-Api-Version", "2022-11-28")
        .apply { if (token != null) header("Authorization", "Bearer $token") }.build()
}

// Never reuse the API request with a new URL. Signed download links must be treated as secrets too.
internal fun githubAssetRedirect(from: HttpUrl, location: String): Request {
    val url = from.resolve(location) ?: throw AppUpdateFailure("下载地址无效。")
    if (!url.isHttps || url.port != 443 || url.username.isNotEmpty() || url.password.isNotEmpty() ||
        url.host !in setOf("release-assets.githubusercontent.com", "objects.githubusercontent.com", "github-releases.githubusercontent.com")) {
        throw AppUpdateFailure("下载地址不属于受信任的 GitHub 资源服务。")
    }
    return Request.Builder().url(url).header("Accept", "application/octet-stream").build()
}

private val githubClient = OkHttpClient.Builder().followRedirects(false).followSslRedirects(false)
    .connectTimeout(12, TimeUnit.SECONDS).readTimeout(35, TimeUnit.SECONDS)
    .callTimeout(8, TimeUnit.MINUTES).build()

private fun ResponseBody.smallText(max: Long): String {
    val input = source()
    if (contentLength() > max || input.request(max + 1)) throw AppUpdateFailure("GitHub 返回的更新信息过大。")
    return input.readUtf8()
}

internal class AppUpdateSource(private val repository: String, private val token: String?) {
    fun check(currentCode: Int): AppRelease? {
        val list = request(null) { JSONArray(it.smallText(4L * 1024 * 1024)) }
        return selectAppRelease(list, currentCode) { id -> request(id) { it.smallText(MAX_SUMS) } }
    }

    fun <T> request(assetId: Long?, read: (ResponseBody) -> T): T {
        var request = githubRequest(repository, assetId, token)
        repeat(4) {
            githubClient.newCall(request).execute().use { response ->
                when (response.code) {
                    200 -> return read(response.body ?: throw AppUpdateFailure("GitHub 返回了空内容。"))
                    301, 302, 303, 307, 308 -> {
                        if (assetId == null) throw AppUpdateFailure("仓库地址已变更，请确认更新来源。")
                        request = githubAssetRedirect(request.url, response.header("Location").orEmpty())
                    }
                    401, 403, 404 -> throw AppUpdateFailure(if (response.header("X-RateLimit-Remaining") == "0")
                        "GitHub 访问次数已达上限，请稍后重试。" else
                        "无法访问仓库或发布文件。私有仓库需要有效的只读令牌及 Contents 读取权限。")
                    429 -> throw AppUpdateFailure("GitHub 请求过于频繁，请稍后再试。")
                    else -> throw AppUpdateFailure("GitHub 请求失败（HTTP ${response.code}），请稍后重试。")
                }
            }
        }
        throw AppUpdateFailure("GitHub 下载地址重定向过多。")
    }
}
