package cn.he.desk

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.text.format.Formatter
import androidx.activity.ComponentActivity
import androidx.activity.compose.LocalActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.window.DialogProperties
import androidx.compose.ui.window.SecureFlagPolicy
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.currentStateAsState

@Composable private fun updateModel(): AppUpdateModel {
    val activity = LocalActivity.current as ComponentActivity
    return remember(activity) { ViewModelProvider(activity)[AppUpdateModel::class.java] }
}

@Suppress("DEPRECATION")
@Composable internal fun AppUpdateHost(ui: Desk) {
    val model = updateModel()
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val state by lifecycle.currentStateAsState()
    val resumed = state == Lifecycle.State.RESUMED
    fun allowed() = runCatching { ui.context.packageManager.canRequestPackageInstalls() }.getOrDefault(false)
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        model.permissionReturned(allowed())
    }
    val installer = rememberLauncherForActivityResult(ActivityResultContracts.StartActivityForResult()) {
        if (it.resultCode != Activity.RESULT_OK) model.stopped("安装已取消或未完成，可在更新页继续安装。")
    }
    LaunchedEffect(resumed, model.progress != null) {
        if (resumed && model.progress == null) model.foreground()
    }
    if (!resumed) return
    LaunchedEffect(model.notice) {
        if (model.notice.isNotEmpty()) {
            if (ui.route != "updates") ui.message(model.notice)
            model.clearNotice()
        }
    }
    val apk = model.installFile ?: return
    if (!allowed()) {
        fun decline() = model.permissionReturned(false)
        AlertDialog(onDismissRequest = ::decline,
            title = { Text("允许小鲸成长屋安装更新？") },
            text = { Text("系统需要开启“允许来自此来源的应用”。授权返回后会再次校验安装包，并由系统询问是否安装。") },
            confirmButton = { HouseButton("去授权", primary = true, compact = true) {
                model.consumeInstall()
                try {
                    permission.launch(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.fromParts("package", ui.context.packageName, null)))
                } catch (_: Exception) {
                    model.stopped("无法打开授权页，请在系统设置中允许小鲸成长屋安装未知应用。")
                }
            } },
            dismissButton = { HouseButton("稍后", compact = true, onClick = ::decline) })
        return
    }
    LaunchedEffect(apk) {
        if (lifecycle.currentState != Lifecycle.State.RESUMED || model.installFile != apk) return@LaunchedEffect
        model.consumeInstall()
        try {
            val uri = FileProvider.getUriForFile(ui.context, "${ui.context.packageName}.apkupdates", apk)
            installer.launch(Intent(Intent.ACTION_INSTALL_PACKAGE, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION).putExtra(Intent.EXTRA_RETURN_RESULT, true))
        } catch (_: Exception) {
            model.stopped("无法启动系统安装器，请检查应用安装权限。")
        }
    }
}

@Composable internal fun AppUpdatePanel() {
    val model = updateModel()
    val context = LocalContext.current
    var tokenDialog by remember { mutableStateOf(false) }
    PrefCard {
        PrefHeading("应用更新", "download")
        Text("当前版本 ${BuildConfig.VERSION_NAME} · ${BuildConfig.VERSION_CODE}")
        PrefSmall("GitHub Releases · ${BuildConfig.UPDATE_REPOSITORY}")
        PrefToggle("自动检查并下载新版", model.automatic, model::changeAutomatic)
        PrefSmall("开启后，进入前台时每 6 小时最多自动检查一次。手动和自动检查发现新版都会立即下载，安装时需在系统中确认。")
        if (model.status.isNotBlank()) Text(model.status)
        if (model.error.isNotBlank()) Text(model.error, color = HouseStyle.danger)
        if (model.checking) LinearProgressIndicator(Modifier.fillMaxWidth())
        model.progress?.let { percent ->
            LinearProgressIndicator(progress = { percent / 100f }, modifier = Modifier.fillMaxWidth())
            PrefSmall("下载可在后台继续，回到小鲸成长屋后确认安装。")
        }
        model.release?.let { target ->
            PrefSmall("${target.filename} · ${Formatter.formatFileSize(context, target.size)}")
            if (!model.busy) PrefButton(if (model.ready) "继续安装" else "重新下载并安装") {
                if (model.ready) model.prepareInstall() else model.download()
            }
        }
        HouseButton("检查应用更新", Modifier.fillMaxWidth(), enabled = !model.busy) { model.checkVersion() }
        HorizontalDivider(color = prefLine)
        PrefSmall(if (model.configured) "已配置只读令牌，保存在本机加密存储。" else "公开仓库无需令牌。私有仓库可配置只读访问。")
        HouseActionRow {
            HouseButton(if (model.configured) "更换令牌" else "配置只读令牌", actionCell(), compact = true, enabled = !model.busy) { tokenDialog = true }
            if (model.configured) HouseButton("移除令牌", actionCell(), compact = true, enabled = !model.busy) { model.saveToken(null) }
        }
    }
    if (tokenDialog) {
        // Deliberately exclude the password from saved instance state and the back stack.
        var token by remember { mutableStateOf("") }
        val valid = validUpdateToken(token)
        AlertDialog(onDismissRequest = { tokenDialog = false }, properties = DialogProperties(securePolicy = SecureFlagPolicy.SecureOn),
            title = { Text("GitHub 只读令牌") },
            text = {
                Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
                    Text("请创建仅限 ${BuildConfig.UPDATE_REPOSITORY} 的细粒度令牌，Contents 选择 Read-only。令牌仅发往该仓库的 GitHub API，不参与家庭同步或备份。")
                    OutlinedTextField(value = token, onValueChange = { token = it.trim() }, label = { Text("github_pat_…") },
                        shape = RoundedCornerShape(HouseStyle.control), singleLine = true, isError = token.isNotEmpty() && !valid,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        visualTransformation = PasswordVisualTransformation())
                }
            },
            confirmButton = { HouseButton("保存并检查", primary = true, compact = true, enabled = valid && !model.busy) {
                model.saveToken(token)
                token = ""
                tokenDialog = false
            } },
            dismissButton = { HouseButton("取消", compact = true) { tokenDialog = false } })
    }
}
