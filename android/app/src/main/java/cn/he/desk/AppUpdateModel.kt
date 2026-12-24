package cn.he.desk

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.work.ExistingWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import androidx.work.workDataOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.UUID

internal fun shouldAutoCheck(last: Long, now: Long, enabled: Boolean, idle: Boolean): Boolean =
    enabled && idle && (last <= 0 || now < last || now - last >= 6 * 60 * 60 * 1000L)

// A canceled installer must not come back on every foreground check, even if Android
// has since evicted its cached APK. A deliberate manual retry is always available.
internal fun shouldStartDownload(code: Int, lastInstaller: Int, readyCode: Int, auto: Boolean, enabled: Boolean) =
    code > readyCode && (!auto || enabled && code > lastInstaller)

internal class AppUpdateModel(private val app: Application) : AndroidViewModel(app) {
    private val prefs = app.getSharedPreferences("release-updates", 0)
    private val manager = WorkManager.getInstance(app)
    var automatic by mutableStateOf(prefs.getBoolean("automatic", true))
        private set
    var configured by mutableStateOf(AppUpdateToken.configured(app))
        private set
    var release by mutableStateOf<AppRelease?>(null)
        private set
    var ready by mutableStateOf(false)
        private set
    var progress by mutableStateOf<Int?>(null)
        private set
    var checking by mutableStateOf(false)
        private set
    var status by mutableStateOf("")
        private set
    var error by mutableStateOf("")
        private set
    var notice by mutableStateOf("")
        private set
    var installFile by mutableStateOf<File?>(null)
        private set
    private var processing by mutableStateOf(false)
    val busy get() = processing || checking || progress != null || installFile != null

    init {
        val previous = prefs.getString("release", null)?.let { runCatching { AppRelease.decode(it) }.getOrNull() }
        val id = runCatching { UUID.fromString(prefs.getString("work", "")) }.getOrNull()
        if (previous != null && previous.code > BuildConfig.VERSION_CODE &&
            prefs.getString("repo", "") == BuildConfig.UPDATE_REPOSITORY && id != null) {
            release = previous
            monitor(id)
        } else if (previous != null) {
            forgetDownload()
            if (previous.code <= BuildConfig.VERSION_CODE) viewModelScope.launch(Dispatchers.IO) {
                File(app.cacheDir, "apk_updates/${previous.sha256}.apk").delete()
            }
        }
    }

    fun changeAutomatic(enabled: Boolean) {
        automatic = enabled
        prefs.edit().putBoolean("automatic", enabled).apply()
        if (enabled) foreground()
    }

    fun foreground() {
        // A verified package awaiting a manual retry must not hide a newer release.
        if (shouldAutoCheck(prefs.getLong("checked", 0), System.currentTimeMillis(), automatic, !busy))
            checkVersion(auto = true)
    }

    fun checkVersion(auto: Boolean = false) {
        if (busy) return
        checking = true
        error = ""
        status = "正在检查 GitHub 稳定版…"
        val started = System.currentTimeMillis()
        prefs.edit().putLong("checked", started).apply()
        viewModelScope.launch {
            var start = false
            try {
                val next = withContext(Dispatchers.IO) {
                    AppUpdateSource(BuildConfig.UPDATE_REPOSITORY, AppUpdateToken.read(app)).check(BuildConfig.VERSION_CODE)
                }
                if (auto && !automatic) {
                    status = "已关闭自动检查。"
                    return@launch
                }
                val readyCode = if (ready) release?.code ?: 0 else 0
                start = next != null && shouldStartDownload(next.code, prefs.getInt("lastInstaller", 0),
                    readyCode, auto, automatic)
                if (next != release) {
                    forgetDownload()
                    release = next
                }
                status = when {
                    next == null -> "应用已是最新稳定版。"
                    ready -> "安装包已下载，可继续安装。"
                    else -> "发现新版本 ${next.version}。"
                }
            } catch (failure: Exception) {
                ensureActive()
                error = updateError(failure)
                status = ""
            } finally {
                checking = false
            }
            if (start) download()
        }
    }

    fun clearNotice() { notice = "" }

    fun saveToken(value: String?) {
        if (busy) return
        processing = true
        error = ""
        viewModelScope.launch {
            try {
                withContext(Dispatchers.IO) { AppUpdateToken.save(app, value) }
                prefs.edit().remove("checked").apply()
                status = if (value == null) "令牌已移除。" else "已在本机加密保存令牌。"
            } catch (failure: Exception) {
                ensureActive()
                error = "无法更新加密令牌，请检查本机密钥存储或移除旧令牌。"
            } finally {
                configured = AppUpdateToken.configured(app)
                processing = false
            }
            if (value != null && error.isEmpty()) checkVersion()
        }
    }

    private fun forgetDownload() {
        ready = false
        prefs.edit().remove("repo").remove("release").remove("work").remove("installOnce").apply()
    }

    fun download() {
        val target = release ?: return
        if (busy || ready) return
        notice = "正在下载小鲸成长屋 ${target.version}，完成后请在系统中确认安装。"
        val request = OneTimeWorkRequestBuilder<AppUpdateDownload>().setInputData(workDataOf(
            "repo" to BuildConfig.UPDATE_REPOSITORY, "release" to target.encode())).build()
        prefs.edit().putString("repo", BuildConfig.UPDATE_REPOSITORY).putString("release", target.encode())
            .putString("work", request.id.toString()).putBoolean("installOnce", true).apply()
        monitor(request.id) {
            manager.enqueueUniqueWork(APP_UPDATE_WORK, ExistingWorkPolicy.KEEP, request).result.get()
        }
    }

    private fun monitor(id: UUID, enqueue: (() -> Unit)? = null) {
        error = ""
        progress = 0
        status = "正在准备下载…"
        viewModelScope.launch {
            try {
                if (enqueue != null) withContext(Dispatchers.IO) { enqueue() }
                val result = manager.getWorkInfoByIdFlow(id).first { work ->
                    if (work == null || work.state.isFinished) return@first true
                    progress = work.progress.getInt("progress", 0)
                    status = when {
                        progress == 100 -> "正在校验安装包…"
                        work.state == WorkInfo.State.RUNNING -> "正在下载安装包 $progress%"
                        else -> "等待系统执行下载任务…"
                    }
                    false
                }
                if (result == null && enqueue == null) {
                    // WorkManager may prune a completed job before the user retries installation.
                    val previous = checkNotNull(release)
                    withContext(Dispatchers.IO) { previous.verifiedFile(app) }
                } else if (result?.state != WorkInfo.State.SUCCEEDED) {
                    throw AppUpdateFailure(result?.outputData?.getString("error") ?: "下载任务未完成，请重试。")
                }
                ready = true
                status = "安装包已下载，可继续安装。"
            } catch (failure: Exception) {
                ensureActive()
                forgetDownload()
                status = ""
                error = updateError(failure)
                notice = error
            } finally {
                progress = null
            }
            if (ready && prefs.getBoolean("installOnce", false)) prepareInstall()
        }
    }

    fun prepareInstall() {
        val target = release ?: return
        if (busy || !ready) return
        processing = true
        error = ""
        status = "正在复核安装包与本机签名…"
        viewModelScope.launch {
            try {
                installFile = withContext(Dispatchers.IO) { target.verifiedFile(app) }
                status = "校验通过，等待在前台安装。"
            } catch (failure: Exception) {
                ensureActive()
                forgetDownload()
                error = updateError(failure)
                notice = error
                status = ""
            } finally {
                processing = false
            }
        }
    }

    fun consumeInstall() {
        installFile = null
        prefs.edit().remove("installOnce").putInt("lastInstaller", release?.code ?: 0).apply()
        notice = ""
        status = "请在系统界面确认安装。"
    }

    fun permissionReturned(granted: Boolean) {
        if (!granted) return stopped("未获得安装授权。允许此来源后可继续安装。")
        if (progress != null) prefs.edit().putBoolean("installOnce", true).apply() else prepareInstall()
    }

    fun stopped(reason: String) {
        consumeInstall()
        status = ""
        error = reason
        notice = reason
    }
}
