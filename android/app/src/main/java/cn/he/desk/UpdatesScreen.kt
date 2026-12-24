package cn.he.desk

import android.text.format.Formatter
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.work.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val workName = "public-resource-update"

@Composable
fun UpdatesScreen(ui: Desk) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val manager = remember { WorkManager.getInstance(context) }
    val jobs by remember { manager.getWorkInfosForUniqueWorkFlow(workName) }.collectAsState(initial = emptyList())
    val job = jobs.firstOrNull { !it.state.isFinished } ?: jobs.firstOrNull()
    var checking by remember { mutableStateOf(false) }
    var plan by remember { mutableStateOf<AssetPlan?>(null) }
    var confirmClear by remember { mutableStateOf(false) }
    var bytes by remember { mutableLongStateOf(0L) }
    var error by remember { mutableStateOf("") }
    val busy = checking || job?.state?.isFinished == false
    fun size(value: Long) = Formatter.formatFileSize(context, value)
    fun enqueue(clear: Boolean) {
        plan = null
        error = ""
        val request = OneTimeWorkRequestBuilder<UpdatesWorker>().setInputData(workDataOf("clear" to clear)).build()
        manager.enqueueUniqueWork(workName, ExistingWorkPolicy.KEEP, request)
    }
    LaunchedEffect(job?.state) {
        bytes = withContext(Dispatchers.IO) { publicBytes(context) }
    }
    PrefPage(ui, "版本与公共资源") {
        AppUpdatePanel()
        PrefHeading("公共资源", "database")
        Button(enabled = !busy, onClick = {
            checking = true
            plan = null
            error = ""
            scope.launch {
                try {
                    plan = withContext(Dispatchers.IO) { checkAssets(context, ui.store) }
                } catch (e: Exception) {
                    error = e.message ?: "无法检查更新，请确认服务地址"
                } finally { checking = false }
            }
        }) { Text(if (checking) "正在检查…" else "检查公共资源更新") }
        if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
        if (error.isNotEmpty()) Text(error, color = MaterialTheme.colorScheme.error)
        PrefCard(0.dp) {
            Column(Modifier.padding(16.dp)) {
                Text("公共资源 · 本地更新 ${size(bytes)}", style = MaterialTheme.typography.titleMedium)
                Text("包含试穿模型与界面图片。仅下载有变化的文件，校验长度和 SHA-256 后一起启用。")
                plan?.let { result ->
                    val models = result.files.count { it.path.startsWith("/assets/models/") }
                    Text("模型及清单 $models 项 · 图片 ${result.files.size-models} 项")
                    if (result.changed) {
                        Text("需下载 ${result.pending.size} 项 · ${size(result.pending.sumOf { it.size })}")
                        Button(enabled = !busy, onClick = { enqueue(false) }) { Text("更新资源") }
                    } else Text("公共资源已是最新版本")
                }
                if (plan == null && !checking && job != null) {
                    Text(if (job.state.isFinished) job.outputData.getString("status") ?: "任务已结束"
                        else job.progress.getString("status") ?: "正在准备资源…")
                }
                TextButton(enabled = !busy && bytes > 0, onClick = { confirmClear = true }) { Text("恢复内置资源") }
            }
        }
        if (ui.canManageFamily) PrefLink("资源加速 · CDN", "download") { ui.go("settings/cdn") }
        PrefLink("服务器与同步", "database") { ui.go("sync") }
        PrefSmall("在桌面长按空白处，选择小组件，添加小鲸成长屋即可查看今日记录和快捷入口。")
    }
    if (confirmClear) AlertDialog(onDismissRequest = { confirmClear = false },
        title = { Text("恢复内置资源？") },
        text = { Text("将移除下载的公共图片和模型，保留家庭照片、记录和待同步数据。") },
        confirmButton = { TextButton(onClick = { confirmClear = false; enqueue(true) }) { Text("恢复") } },
        dismissButton = { TextButton(onClick = { confirmClear = false }) { Text("取消") } })
}
