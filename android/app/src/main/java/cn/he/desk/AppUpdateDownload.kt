package cn.he.desk

import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.FileProvider
import androidx.core.content.pm.PackageInfoCompat
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FilterInputStream
import java.io.InputStream

class AppUpdateProvider : FileProvider()

internal const val APP_UPDATE_WORK = "github-release-apk"

internal fun validateArchive(
    release: AppRelease, expectedPackage: String, currentCode: Long, installedSigners: Set<String>,
    packageName: String?, versionName: String?, code: Long, signers: Set<String>
) {
    if (packageName != expectedPackage) throw AppUpdateFailure("安装包的包名不匹配，已停止更新。")
    if (code <= currentCode || code != release.code.toLong() || versionName != release.version)
        throw AppUpdateFailure("安装包版本与发布版本不符，或不是升级版本。")
    if (installedSigners.isEmpty() || signers != installedSigners)
        throw AppUpdateFailure("安装包签名与当前应用不同，无法覆盖安装。请联系发布者，不要卸载应用。")
}

@Suppress("DEPRECATION")
private fun PackageInfo.signers(): Set<String> {
    val certificates = if (Build.VERSION.SDK_INT >= 28) signingInfo?.apkContentsSigners else signatures
    return certificates.orEmpty().map { it.toCharsString() }.toSet()
}

@SuppressLint("PackageManagerGetSignatures") // API 26–27 requires GET_SIGNATURES. Compare every current signer.
@Suppress("DEPRECATION")
private fun AppRelease.verifyArchive(context: Context, file: File) {
    val flags = if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES
    val manager = context.packageManager
    val local = manager.getPackageInfo(context.packageName, flags)
    val archive = manager.getPackageArchiveInfo(file.absolutePath, flags)
        ?: throw AppUpdateFailure("无法读取安装包或签名，请重新下载。")
    validateArchive(this, context.packageName, PackageInfoCompat.getLongVersionCode(local), local.signers(),
        archive.packageName, archive.versionName, PackageInfoCompat.getLongVersionCode(archive), archive.signers())
}

private fun AppRelease.blob() = PublicAsset(filename, size, sha256)
private fun updateDirectory(context: Context) = File(context.cacheDir, "apk_updates")
private fun AppRelease.cachedFile(context: Context) = File(updateDirectory(context), "$sha256.apk")

// WorkManager may have finished in another process lifetime. Never trust a stale READY flag.
internal fun AppRelease.verifiedFile(context: Context): File {
    val file = cachedFile(context)
    if (!file.isFile || file.length() != size || !file.inputStream().use { blob().verify(it) }) {
        throw AppUpdateFailure("安装包缓存已失效，请重新下载。")
    }
    verifyArchive(context, file)
    return file
}

private class DownloadStream(input: InputStream, val progress: (Long) -> Unit) : FilterInputStream(input) {
    var count = 0L
    override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
        val bytes = super.read(buffer, offset, length)
        if (bytes > 0) {
            count += bytes
            progress(count)
        }
        return bytes
    }
}

class AppUpdateDownload(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        val context = applicationContext
        try {
            val release = AppRelease.decode(checkNotNull(inputData.getString("release")))
            check(release.code > BuildConfig.VERSION_CODE && inputData.getString("repo") == BuildConfig.UPDATE_REPOSITORY)
            val directory = updateDirectory(context)
            if (!directory.isDirectory && !directory.mkdirs() || directory.usableSpace < release.size + 8L * 1024 * 1024)
                throw AppUpdateFailure("安装包缓存空间不足，请释放存储空间后重试。")
            val source = AppUpdateSource(BuildConfig.UPDATE_REPOSITORY, AppUpdateToken.read(context))
            val part = File.createTempFile("download-", ".apk", directory)
            try {
                source.request(release.asset) { body ->
                    if (body.contentLength() !in listOf(-1L, release.size)) throw AppUpdateFailure("安装包长度不匹配。")
                    var last = -1
                    val input = DownloadStream(body.byteStream()) { bytes ->
                        ensureActive()
                        val percent = (bytes * 100 / release.size).coerceAtMost(100).toInt()
                        if (percent > last) {
                            setProgressAsync(workDataOf("progress" to percent))
                            last = percent
                        }
                    }
                    val verified = part.outputStream().buffered().use { release.blob().verify(input, it) }
                    if (!verified) throw AppUpdateFailure("安装包长度或 SHA-256 校验失败，请重新检查版本。")
                }
                ensureActive()
                release.verifyArchive(context, part)
                ensureActive()
                val apk = release.cachedFile(context)
                if (!part.renameTo(apk)) throw AppUpdateFailure("保存安装包失败，请检查存储空间。")
                directory.listFiles()?.filter { it != apk && it.extension == "apk" }?.forEach { it.delete() }
                Result.success()
            } finally {
                part.delete()
            }
        } catch (error: Exception) {
            ensureActive()
            Result.failure(workDataOf("error" to updateError(error)))
        }
    }
}
