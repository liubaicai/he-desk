package cn.he.desk

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import androidx.exifinterface.media.ExifInterface
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import androidx.core.content.FileProvider
import com.google.zxing.BarcodeFormat
import com.google.zxing.BinaryBitmap
import com.google.zxing.DecodeHintType
import com.google.zxing.MultiFormatReader
import com.google.zxing.RGBLuminanceSource
import com.google.zxing.common.HybridBinarizer
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File

private fun photoFile(context: Context) = File(File(context.filesDir, "photos").apply { mkdirs() }, "${newCaptureId()}.jpg")

private fun scanIsbn(image: Bitmap): String {
    val hints = mapOf(DecodeHintType.TRY_HARDER to true, DecodeHintType.POSSIBLE_FORMATS to listOf(BarcodeFormat.EAN_13))
    val pixels = IntArray(image.width * image.height)
    image.getPixels(pixels, 0, image.width, 0, 0, image.width, image.height)
    val reader = MultiFormatReader()
    for (turn in 0..1) {
        val w = if (turn == 0) image.width else image.height
        val h = pixels.size / w
        val oriented = if (turn == 0) pixels else IntArray(pixels.size) { pixels[(w - 1 - it % w) * h + it / w] }
        val bitmap = BinaryBitmap(HybridBinarizer(RGBLuminanceSource(w, h, oriented)))
        val code = runCatching { reader.decode(bitmap, hints).text }.getOrNull() ?: continue
        captureIsbn(code).takeIf { it.isNotEmpty() }?.let { return it }
    }
    error("未读到图书条码，请对准完整条码重拍，或手填 ISBN")
}

// Decode with a bounded allocation. Re-encoding also removes GPS metadata before sync.
internal fun importCapture(context: Context, input: File, barcode: Boolean = false): String {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true; inSampleSize = 1 }
    BitmapFactory.decodeFile(input.path, bounds)
    require(bounds.outWidth > 0 && bounds.outHeight > 0) { "该图片无法读取，请改用 JPEG 或 PNG" }
    bounds.inJustDecodeBounds = false
    while (maxOf(bounds.outWidth, bounds.outHeight) / bounds.inSampleSize > 2560) bounds.inSampleSize *= 2
    val bitmap = BitmapFactory.decodeFile(input.path, bounds) ?: error("图片内容损坏")
    try {
        if (barcode) return scanIsbn(bitmap)
        val orientation = runCatching { ExifInterface(input.path).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1) }.getOrDefault(1)
        val matrix = Matrix().apply {
            if (orientation in listOf(2, 4, 5, 7)) setScale(-1f, 1f)
            postRotate(when (orientation) { 3, 4 -> 180f; 5, 8 -> -90f; 6, 7 -> 90f; else -> 0f })
        }
        val corrected = Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
        val output = photoFile(context)
        try {
            output.outputStream().use { check(corrected.compress(Bitmap.CompressFormat.JPEG, 94, it)) }
            return output.absolutePath
        } catch (e: Exception) {
            output.delete()
            throw e
        } finally {
            if (corrected !== bitmap) corrected.recycle()
        }
    } finally { bitmap.recycle() }
}

@Composable
internal fun CapturePhotos(ui: Desk, book: Boolean, row: JSONObject, slot: String, select: (String) -> Unit,
                           manual: () -> Unit, importing: (Boolean) -> Unit, countdown: Int, cancelAuto: () -> Unit,
                           change: (key: String, value: String, imported: Boolean) -> Unit) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val slots = if (book) bookPhotos else clothesPhotos
    val scanning = book && slot == "isbn"
    var more by rememberSaveable { mutableStateOf(book && slot != "photo" && !scanning) }
    var originals by rememberSaveable { mutableStateOf("{}") }
    var destination by rememberSaveable { mutableStateOf("") }
    var pending by rememberSaveable { mutableStateOf("") }
    var zoom by remember { mutableStateOf(false) }
    var busy by remember { mutableStateOf(false) }
    val currentChange by rememberUpdatedState(change)
    val latest by rememberUpdatedState(row)
    fun receive(file: File, uri: Uri? = null) {
        val target = destination
        busy = true
        importing(true)
        scope.launch {
            try {
                val value = withContext(Dispatchers.IO) {
                    try {
                        if (uri != null) {
                            require(uri.scheme == "content") { "请选择相册中的照片" }
                            context.contentResolver.openInputStream(uri)?.use { input ->
                                file.outputStream().use { output ->
                                    val bytes = ByteArray(32768)
                                    var total = 0
                                    while (true) {
                                        val count = input.read(bytes)
                                        if (count < 0) break
                                        total += count
                                        require(total <= 40 * 1024 * 1024) { "请选择不超过 40 MB 的图片" }
                                        output.write(bytes, 0, count)
                                    }
                                }
                            } ?: error("无法读取所选照片")
                        }
                        importCapture(context, file, target == "isbn")
                    } finally { file.delete() }
                }
                if (target == "isbn" && listOf("chosenFrom", "editionId", "wishlistId").any { latest.captureText(it).isNotBlank() } &&
                    captureIsbn(latest.captureText("isbn")) != value) {
                    ui.message("条码与关联书目不一致，请先核对已有书目。")
                    return@launch
                }
                if (target != "isbn") originals = JSONObject(originals).put(target, latest.captureText(target)).toString()
                currentChange(target, value, true)
                if (target == "isbn") ui.message("已读到 ISBN $value")
            } catch (e: Exception) { ui.message(e.message ?: "照片导入失败") }
            finally { busy = false; importing(false) }
        }
    }
    val camera = rememberLauncherForActivityResult(ActivityResultContracts.TakePicture()) { ok ->
        val file = File(pending)
        pending = ""
        if (file.parentFile == File(context.filesDir, "photos")) {
            if (ok) receive(file) else file.delete()
        }
    }
    val album = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri -> if (uri != null) receive(photoFile(context), uri) }
    fun launch(target: String, take: Boolean) {
        cancelAuto()
        destination = target
        runCatching {
            if (take) {
                val file = photoFile(context)
                pending = file.path
                camera.launch(FileProvider.getUriForFile(context, "${context.packageName}.files", file))
            } else album.launch("image/*")
        }.onFailure { ui.message("无法打开${if (take) "相机" else "相册"}，请检查设备设置") }
    }
    val photo = if (scanning) "" else row.captureText(slot)
    if (book) HouseActionRow {
        val icons = androidx.compose.ui.platform.LocalConfiguration.current.screenWidthDp >= 360 * androidx.compose.ui.platform.LocalDensity.current.fontScale
        CaptureButton(if (row.captureText("photo").isNotEmpty()) "拍封面 ✓" else "拍封面", actionCell(if (icons) 1.18f else 1f), slot == "photo", Icons.Outlined.PhotoCamera.takeIf { icons }, !busy, small = true) { select("photo") }
        CaptureButton("扫ISBN", actionCell(), scanning, Icons.Outlined.QrCodeScanner.takeIf { icons }, !busy, small = true) { select("isbn") }
        CaptureButton("手动输入", actionCell(1.02f), icon = Icons.Outlined.Edit.takeIf { icons }, enabled = !busy, small = true, action = manual)
    } else Box(Modifier.fillMaxWidth(), contentAlignment = Alignment.Center) {
        HorizontalDivider(Modifier.fillMaxWidth(.75f), color = Color(0xffd4b7a5))
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceAround) {
            slots.entries.forEachIndexed { index, (key, title) ->
                val filled = row.captureText(key).isNotBlank()
                Row(Modifier.clip(RoundedCornerShape(HouseStyle.control)).background(if (slot == key) capTint else capPaper)
                    .clickable(enabled = !busy) { select(key) }.heightIn(min = HouseStyle.compact).padding(horizontal = HouseStyle.inset),
                    verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    Box(Modifier.size(20.dp).background(if (filled) Color(0xff55938f) else Color(0xffbd9480), CircleShape), contentAlignment = Alignment.Center) {
                        Text(if (filled) "✓" else "${index + 1}", style = HouseStyle.type(12), color = Color.White)
                    }
                    Text(title, color = if (slot == key) capBlue else capInk, style = HouseStyle.type(14, true))
                }
            }
        }
    }
    val shape = RoundedCornerShape(20.dp)
    val frame = if (book) Brush.radialGradient(listOf(Color(0xfffffbf5), Color(0xffecd9c5)))
        else Brush.linearGradient(listOf(Color(0xffefcda8), Color(0xffefd6b6), Color(0xffdeb791)))
    Box(Modifier.fillMaxWidth().aspectRatio(when { scanning -> 2.2f; book -> 1.3f; else -> 1.7f })
        .clip(shape).background(frame).border(1.dp, if (book) Color.White else Color(0xffdcad81), shape)
        .clickable(enabled = photo.isNotBlank() && !busy) { zoom = true }, contentAlignment = Alignment.Center) {
        if (!book) {
            Canvas(Modifier.matchParentSize()) {
                repeat(12) { i ->
                    val y = size.height * i / 11
                    drawLine(Color(0x15ae713d), Offset(0f, y), Offset(size.width, y + 10.dp.toPx()), 1.4.dp.toPx())
                    drawLine(Color(0x2bfff7eb), Offset(0f, y + 4.dp.toPx()), Offset(size.width, y + 14.dp.toPx()), 5.dp.toPx())
                }
            }
            Box(Modifier.matchParentSize().border(5.dp, Color(0xfff9e4c8), shape).padding(5.dp).border(3.dp, Color(0x4fac7950), RoundedCornerShape(15.dp)))
        }
        when {
            busy -> CircularProgressIndicator()
            photo.isNotEmpty() -> Picture(photo, Modifier.fillMaxSize().padding(11.dp))
            book -> {
                Canvas(Modifier.fillMaxWidth(if (scanning) .86f else .64f).fillMaxHeight(.75f).offset(y = (-12).dp)) {
                    for (x in listOf(0f, size.width)) for (y in listOf(0f, size.height)) {
                        drawLine(Color.White, Offset(x,y), Offset(x + (if (x == 0f) 22 else -22).dp.toPx(),y), 3.dp.toPx())
                        drawLine(Color.White, Offset(x,y), Offset(x,y + (if (y == 0f) 22 else -22).dp.toPx()), 3.dp.toPx())
                    }
                }
                Column(Modifier.padding(bottom = 35.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Icon(if (scanning) Icons.Outlined.QrCodeScanner else Icons.Outlined.MenuBook, null, Modifier.size(42.dp), tint = capBlue)
                    CaptureLabel(if (scanning) "ISBN 条码" else slots.getValue(slot))
                    if (!scanning) CaptureNote("拍照或从相册选一张")
                }
                val prompt = when (slot) {
                    "isbn" -> "对准书背完整条码，保持清晰"
                    "copyrightPhoto" -> "拍清版权、版次及 ISBN"
                    "tocPhoto" -> "请拍清目录文字"
                    "boxPhoto" -> "拍清套装外盒名称和册数"
                    else -> "拍清书名与封面，保持完整入镜"
                }
                Row(Modifier.align(Alignment.BottomCenter).padding(bottom = 9.dp).background(Color(0xeefff3e7), CircleShape).padding(horizontal = 13.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Outlined.PhotoCamera, null, Modifier.size(18.dp), tint = capBrown)
                    Text("  $prompt", color = capBrown, style = HouseStyle.type(13, true))
                }
            }
            else -> Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Icon(if (slot == "label") Icons.Outlined.Sell else Icons.Outlined.Checkroom, null, Modifier.size(45.dp), tint = capBrown)
                CaptureLabel(if (slot == "label") "拍清尺码和洗护标签" else "平铺拍摄，整件入镜", color = capBrown)
                CaptureNote(if (slot == "photo") "先拍正面，背面可稍后补拍" else "请使用同一件衣服", color = capBrown)
            }
        }
    }
    if (photo.isNotBlank() || JSONObject(originals).has(slot)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
            if (photo.isNotBlank()) {
                TextButton({ zoom = true }) { Text("放大查看") }
                TextButton({ originals = JSONObject(originals).put(slot, photo).toString(); change(slot, "", false) }, enabled = !busy) { Text("移除${slots[slot]}") }
            }
            if (JSONObject(originals).has(slot)) TextButton({
                val old = JSONObject(originals)
                change(slot, old.captureText(slot), false); old.remove(slot); originals = old.toString()
            }, enabled = !busy) { Text(if (photo.isBlank()) "撤回移除" else "撤回新照片") }
        }
    }
    if (!book) CaptureCard(color = Color(0xfffff4e8), padding = HouseStyle.gap) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            Picture("/assets/decorations/m10-capture-whale-original.webp", Modifier.size(46.dp, 36.dp))
            VerticalDivider(Modifier.height(22.dp), color = capEdge)
            if (countdown > 0) {
                CaptureNote("${countdown} 秒后自动提交", Modifier.weight(1f), color = capBlue)
                TextButton(onClick = cancelAuto) { Text("取消") }
            } else CaptureNote("✓  三张请拍同一件，背面和标签可稍后补拍", color = capBrown)
        }
    } else if (!scanning) CaptureCard(color = Color(0xfff9f0e6), padding = HouseStyle.gap) {
        Row(Modifier.fillMaxWidth().clickable { more = !more }, verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            Icon(Icons.Outlined.LibraryBooks, null, tint = capBlue)
            Column(Modifier.weight(1f)) {
                CaptureLabel("补充资料 · 选填")
                CaptureNote("版权页、目录、套装外盒，无需上传整本书。")
                val added = slots.entries.drop(1).filter { row.captureText(it.key).isNotBlank() }
                if (added.isNotEmpty()) CaptureNote("已添加${added.joinToString("、") { it.value }}", color = capBlue)
            }
            Icon(if (more) Icons.Outlined.KeyboardArrowUp else Icons.Outlined.KeyboardArrowDown, null, tint = capInk)
        }
        if (more) HouseActionRow {
            slots.entries.drop(1).forEach { (key, title) ->
                HouseChip(title + if (row.captureText(key).isNotEmpty()) " ✓" else "", key == slot, actionCell(), enabled = !busy) { select(key) }
            }
        }
    }
    HouseActionRow {
        CaptureButton(if (scanning) "拍条码" else if (photo.isBlank()) "拍照" else "重拍", actionCell(), !book, Icons.Outlined.PhotoCamera, !busy) { launch(slot, true) }
        CaptureButton(if (scanning) "从相册读条码" else if (book) "从相册选" else "从相册选择", actionCell(), icon = Icons.Outlined.PhotoLibrary, enabled = !busy) { launch(slot, false) }
    }
    if (zoom && photo.isNotBlank()) CaptureZoom(photo) { zoom = false }
}

@Composable internal fun CaptureZoom(photo: String, close: () -> Unit) {
    var zoom by remember(photo) { mutableFloatStateOf(1f) }
    var pan by remember(photo) { mutableStateOf(Offset.Zero) }
    Dialog(onDismissRequest = close, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        Box(Modifier.fillMaxSize().background(Color(0xff181819))) {
            Picture(photo, Modifier.fillMaxSize().pointerInput(photo) {
                detectTransformGestures { _, delta, scale, _ ->
                    zoom = (zoom * scale).coerceIn(1f, 5f)
                    val dx = size.width * (zoom - 1) / 2
                    val dy = size.height * (zoom - 1) / 2
                    pan = Offset((pan.x + delta.x).coerceIn(-dx, dx), (pan.y + delta.y).coerceIn(-dy, dy))
                }
            }.graphicsLayer { scaleX = zoom; scaleY = zoom; translationX = pan.x; translationY = pan.y })
            CaptureButton("关闭", Modifier.align(Alignment.TopEnd).padding(14.dp), small = true, action = close)
        }
    }
}
