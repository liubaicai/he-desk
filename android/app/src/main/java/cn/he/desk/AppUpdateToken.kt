package cn.he.desk

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal fun validUpdateToken(value: String) = value.matches(Regex("github_pat_[A-Za-z0-9_]{20,240}"))

// The repository is authenticated with the ciphertext. A future build targeting a different
// repository cannot silently reuse a user's private read token.
internal object AppUpdateToken {
    private const val alias = "cn.he.desk.release-token.v1"
    private const val provider = "AndroidKeyStore"
    private const val algorithm = "AES/GCM/NoPadding"
    private fun file(context: Context) = AtomicFile(File(context.noBackupFilesDir, "github-release-token"))
    private fun keys() = KeyStore.getInstance(provider).apply { load(null) }

    fun configured(context: Context) = file(context).baseFile.isFile

    @Synchronized fun save(context: Context, token: String?) {
        val target = file(context)
        if (token == null) {
            target.delete()
            check(!configured(context))
            keys().deleteEntry(alias)
            return
        }
        require(validUpdateToken(token))
        val key = keys().getKey(alias, null) as? SecretKey ?: KeyGenerator.getInstance("AES", provider).run {
            init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build())
            generateKey()
        }
        val cipher = Cipher.getInstance(algorithm)
        cipher.init(Cipher.ENCRYPT_MODE, key)
        cipher.updateAAD(BuildConfig.UPDATE_REPOSITORY.encodeToByteArray())
        check(cipher.iv.size == 12)
        val bytes = cipher.iv + cipher.doFinal(token.encodeToByteArray())
        val output = target.startWrite()
        try {
            output.write(bytes)
            target.finishWrite(output)
        } catch (error: Exception) {
            target.failWrite(output)
            throw error
        }
    }

    @Synchronized fun read(context: Context): String? {
        if (!configured(context)) return null
        try {
            val bytes = file(context).readFully()
            val cipher = Cipher.getInstance(algorithm)
            val key = keys().getKey(alias, null) as SecretKey
            cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, bytes, 0, 12))
            cipher.updateAAD(BuildConfig.UPDATE_REPOSITORY.encodeToByteArray())
            return cipher.doFinal(bytes, 12, bytes.size - 12).decodeToString().also { require(validUpdateToken(it)) }
        } catch (_: Exception) {
            throw AppUpdateFailure("无法读取加密令牌，请在更新页移除后重新配置。")
        }
    }
}
