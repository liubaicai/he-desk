package cn.he.desk

import android.content.Context
import okhttp3.Cookie
import okhttp3.HttpUrl.Companion.toHttpUrl
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.concurrent.TimeUnit

internal class SyncNetwork(context: Context) {
    private val options = context.getSharedPreferences("desk", 0)
    val auth = context.getSharedPreferences("sync-private", 0)
    private val sessionPath = "/api/family/session"
    private val loginPath = "/api/family/verify"
    private val logoutPath = "/api/family/logout"

    fun addresses() = SyncProtocol.addresses(options.getString("lan", null),
        options.getString("remote", null), options.getBoolean("lanFirst", true), options.getBoolean("auto", true))

    fun session() = JSONObject(auth.getString("session", "{}") ?: "{}")

    inner class Connection(val base: String, val cookie: String?, private val profile: JSONObject?) {
        fun open(path: String, method: String = "GET", body: RequestBody? = null,
                 headers: Map<String, String> = emptyMap()): Response {
            require(path.startsWith("/api/") && !path.contains('\\'))
            val url = (base + path).toHttpUrl()
            require(url.encodedPath.startsWith("/api/") && url.fragment == null)
            val builder = Request.Builder().url(url).header("User-Agent", "HeDesk Android")
                .header("Origin", base).header("Cache-Control", "no-store")
            for ((key, value) in headers) {
                require(key.equals("If-Match", true) || key.startsWith("x-he-", true))
                builder.header(key, value)
            }
            if (!cookie.isNullOrEmpty()) builder.header("Cookie", "he_session=$cookie")
            val account = profile?.optJSONObject("account")
            if (account != null) {
                val mode = profile.getString("mode")
                val uid = account.getString("id")
                val home = if (mode == "local") JSONObject.NULL else account.opt("home") ?: JSONObject.NULL
                val capture = JSONArray(listOf(mode, uid, home)).toString()
                builder.header("x-he-capture-scope", capture).header("x-he-outfit-scope", capture)
                    .header("x-he-export-scope", JSONArray(listOf(uid, home)).toString())
                if (mode == "mail" && home != JSONObject.NULL) {
                    builder.header("x-he-record-scope", JSONArray(listOf(uid, home, account.getString("role"))).toString())
                }
            }
            // A stale LAN keep-alive may be closed by Node between requests. Only replay reads.
            val transport = if (method == "GET") readClient else client
            val response = transport.newCall(builder.method(method, body).build()).execute()
            if (!response.isSuccessful) response.use { throw SyncHttpException(it.code, it.peekBody(128 * 1024L).string()) }
            return response
        }

        fun text(path: String, method: String = "GET", body: JSONObject? = null,
                 headers: Map<String, String> = emptyMap()): String {
            val payload = if (body == null && method !in setOf("POST", "PUT", "PATCH")) null
                else (body ?: JSONObject()).toString().toRequestBody("application/json".toMediaType())
            return open(path, method, payload, headers).use { response ->
                // Decode explicitly: CSV exports retain the UTF-8 byte order mark.
                val text = response.body!!.bytes().toString(Charsets.UTF_8)
                if (path == loginPath) {
                    val token = Cookie.parseAll(response.request.url, response.headers).firstOrNull {
                        it.name == "he_session" && it.value.matches(Regex("[A-Za-z0-9_-]{43}"))
                    } ?: throw IOException("未收到服务器登录凭据")
                    check(!token.secure || response.request.url.isHttps) { "请通过 HTTPS 登录" }
                    check(auth.edit().putString("token", token.value).putBoolean("secure", token.secure)
                        .putLong("expires", token.expiresAt).putString("issuer", base)
                        .putStringSet("trustedRoutes", addresses().toSet())
                        .putString("instance", profile?.optString("instanceId")).remove("session").commit())
                }
                if (path == logoutPath) check(auth.edit().remove("token").remove("session").commit())
                text
            }
        }
    }

    // Probe with a safe GET before choosing a route. Never replay a failed POST
    // on another server: the original request may already have committed.
    fun connect(familyOnly: Boolean = false, requiredBase: String? = null): Connection {
        var failure: IOException = IOException("请先设置服务器地址")
        var unauthorized = false
        val routes = if (requiredBase != null) listOf(requiredBase) else addresses()
        for (base in routes) {
            try {
                val token = auth.getString("token", null)?.takeIf {
                    auth.getLong("expires", 0L) > System.currentTimeMillis() &&
                        (!auth.getBoolean("secure", false) || base.startsWith("https://"))
                }
                val issuer = auth.getString("issuer", null)
                val anonymous = if (token == null || issuer != base)
                    JSONObject(Connection(base, null, null).text(sessionPath)) else null
                val instance = auth.getString("instance", null)
                val allowed = base == issuer || (auth.getStringSet("trustedRoutes", null)?.contains(base) == true &&
                    !instance.isNullOrEmpty() && instance != "null" &&
                    anonymous?.optString("instanceId") == instance)
                val cookie = token?.takeIf { allowed }
                val profile = if (cookie == null && anonymous != null) anonymous
                    else JSONObject(Connection(base, cookie, null).text(sessionPath))
                val account = profile.optJSONObject("account")
                val hasHome = account != null && (profile.optString("mode") == "local" || !account.isNull("home"))
                if (!hasHome && (cookie != null || issuer == base)) unauthorized = true
                if (!hasHome && issuer != null && cookie == null && auth.contains("token") && issuer in routes && issuer != base) continue
                if (!familyOnly || hasHome) {
                    val identity = SyncProtocol.identity(profile, base)
                    synchronized(bindingLock) {
                        val bound = auth.getString("binding", null)
                        if (bound != null && bound != identity) throw IOException("服务器或同步身份已变化，已暂停同步以保护本机资料")
                        if (bound == null) check(auth.edit().putString("binding", identity).commit())
                    }
                }
                auth.edit().putString("session", profile.toString()).putBoolean("verified", hasHome).apply()
                return Connection(base, cookie, profile)
            } catch (e: IOException) {
                failure = e
            } catch (_: org.json.JSONException) {
                failure = IOException("地址未返回有效的服务器信息")
            }
        }
        if (unauthorized) auth.edit().remove("session").putBoolean("verified", false).apply()
        throw failure
    }

    fun request(path: String, method: String, body: JSONObject?, headers: Map<String, String>): String {
        val family = path.startsWith("/api/family/")
        val connection = connect(family)
        if (path == sessionPath) return session().toString()
        val result = connection.text(path, method, body, headers)
        if (family && method == "POST" && path != logoutPath && path != "/api/family/code") connect(true, connection.base)
        return result
    }

    companion object {
        private val bindingLock = Any()
        private val client = OkHttpClient.Builder().connectTimeout(4, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS).writeTimeout(50, TimeUnit.SECONDS)
            .callTimeout(90, TimeUnit.SECONDS).retryOnConnectionFailure(false)
            .followRedirects(false).followSslRedirects(false).build()
        private val readClient = client.newBuilder().retryOnConnectionFailure(true).build()
    }
}
