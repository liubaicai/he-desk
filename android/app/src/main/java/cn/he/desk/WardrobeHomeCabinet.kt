package cn.he.desk

import android.graphics.BitmapFactory
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.graphics.vector.PathParser
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.*
import androidx.compose.ui.zIndex
import coil.compose.AsyncImagePainter
import coil.compose.rememberAsyncImagePainter
import coil.request.ImageRequest
import coil.size.Scale
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import kotlin.math.roundToInt

private val glyphPaths = mapOf(
    "上装" to "M8 5 4 7l-2 5 5 2 1-2v8h8v-8l1 2 5-2-2-5-4-2a4 4 0 0 1-8 0Z",
    "裤裙" to "M7 3h10l2 17h-5l-2-11-2 11H5L7 3Zm0 3h10",
    "鞋袜" to "M7 3h5v10l6 3a3 3 0 0 1-1 5H7a3 3 0 0 1-3-3v-2l3-3V3Zm0 3h5",
    "配饰" to "M4 13h16a2 2 0 0 1 0 4H4a2 2 0 0 1 0-4Zm2-1V9a6 6 0 1 1 12 0v3m-8 5v4h4v-4",
    "衣架" to "M10 7a2 2 0 1 1 4 0l-2 2v2M12 11 3 17a1 1 0 0 0 1 2h16a1 1 0 0 0 1-2l-9-6Z"
)
private fun svgPath(value: String) = PathParser().parsePathString(value).toPath()

@Composable internal fun CabinetGlyph(name: String, tint: Color) {
    val path = remember(name) { svgPath(glyphPaths.getValue(name)) }
    Canvas(Modifier.size(22.dp)) {
        scale(size.width / 24f, size.height / 24f, Offset.Zero) {
            drawPath(path, tint, style = Stroke(1.55f, cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }
}

private data class Wood(val grain: ImageBitmap, val beam: ImageBitmap, val back: ImageBitmap, val drawers: ImageBitmap)

@Composable private fun woodImages(): Wood? {
    val context = LocalContext.current
    var art by remember(context) { mutableStateOf<Wood?>(null) }
    LaunchedEffect(context) {
        art = withContext(Dispatchers.IO) {
            fun image(name: String): ImageBitmap {
                val bytes = resourceBytes(context, "/assets/$name.webp")
                return BitmapFactory.decodeByteArray(bytes, 0, bytes.size).asImageBitmap()
            }
            val prefix = "backgrounds/bg-wardrobe-real-"
            runCatching { Wood(image(prefix + "grain"), image(prefix + "beam"), image(prefix + "back"), image("furniture/furniture-wardrobe-mobile")) }.getOrNull()
        }
    }
    return art
}

private fun DrawScope.wood(art: Wood?, outside: Boolean, upper: Boolean = false) {
    val w = size.width.roundToInt()
    val h = size.height.roundToInt()
    drawRect(if (outside) Color(0xFFE8BB8D) else Color(0xFFD8A671))
    if (art != null) {
        val tile = (if (outside) 66.dp else 94.dp).roundToPx()
        var left = if (outside) 0 else ((w - tile) / 2) % tile - tile
        while (left < w) {
            drawImage(art.grain, dstOffset = IntOffset(left, 0), dstSize = IntSize(tile, h))
            left += tile
        }
        if (outside) {
            drawImage(art.beam, dstSize = IntSize(w, 10.dp.roundToPx()))
            drawImage(art.beam, dstOffset = IntOffset(0, h - 8.dp.roundToPx()), dstSize = IntSize(w, 8.dp.roundToPx()))
        } else if (upper) drawImage(art.back, dstSize = IntSize(w, 12.dp.roundToPx()))
    }
    if (!outside) {
        drawRect(if (upper) Brush.verticalGradient(0f to Color(0x70553112), .38f to Color(0x55613810), 1f to Color(0x2EAD7234))
            else Brush.verticalGradient(0f to Color(0x8C744013), .4f to Color(0x6561310B), 1f to Color(0x3BB97842)))
        drawRect(Brush.verticalGradient(listOf(Color(0x66573019), Color.Transparent), endY = 10.dp.toPx()))
        drawRect(Brush.horizontalGradient(listOf(Color(0x45573019), Color.Transparent), endX = 8.dp.toPx()))
    }
}

@Composable internal fun WardrobeCabinet(width: Dp, rackScale: Float, visible: List<JSONObject>, browse: (String) -> Unit, detail: (String) -> Unit) {
    val art = woodImages()
    val shape = RoundedCornerShape(19.dp)
    val bays = visible.groupBy { wardrobeBay(it) }
    Box(Modifier.fillMaxWidth()) {
        Column(Modifier.fillMaxWidth().shadow(7.dp, shape).drawBehind { wood(art, true) }.border(1.dp, Color(0xFFC99567), shape)
            .padding(start = 9.dp, top = 10.dp, end = 9.dp, bottom = 8.dp)) {
            wardrobeBays.forEach { (bay, limit) ->
                val garments = bays[bay].orEmpty()
                CabinetBay(art, width, rackScale, bay, garments, limit, { browse(bay) }, detail)
                Spacer(Modifier.fillMaxWidth().height(6.dp).background(Color(0xFFC18B57)))
            }
            val handle = RoundedCornerShape(9.dp)
            Row(Modifier.fillMaxWidth().padding(top = 5.dp, start = 1.dp, end = 1.dp).heightIn(min = 45.dp).shadow(2.dp, handle)
                .background(Brush.verticalGradient(listOf(Color(0xFFF8E4C8), Color(0xFFE4BD93))))
                .border(1.dp, Color(0xFFCD9C6E), handle).clickable { browse("") },
                horizontalArrangement = Arrangement.spacedBy(7.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically) {
                CabinetGlyph("衣架", Color(0xFF63442E))
                Text("查看全部 ›", style = HouseStyle.type(14, true), color = HouseStyle.ink)
            }
        }
        Picture("/assets/decorations/m08-vine-original.webp", Modifier.offset((-11).dp, (-13).dp).width((width * .18f).coerceIn(52.dp, 76.dp)).aspectRatio(195f / 407f))
        Picture("/assets/decorations/m08-rabbit-original.webp", Modifier.align(Alignment.BottomStart).offset((-9).dp, (-1).dp).width((width * .11f).coerceIn(35.dp, 47.dp)).aspectRatio(115f / 245f))
    }
}

@Composable private fun CabinetBay(art: Wood?, width: Dp, rackScale: Float, bay: String, garments: List<JSONObject>, limit: Int, more: () -> Unit, detail: (String) -> Unit) {
    val rail = bay == "上装" || bay == "裤裙"
    val narrow = width <= 345.dp
    val overflow = garments.size - limit
    val labelShape = RoundedCornerShape(11.dp)
    val labelWidth = (width * .20f).coerceIn(64.dp, 93.dp)
    val ink = Color(0xFF4B3B32)
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min)) {
        Column(Modifier.width(labelWidth).fillMaxHeight().padding(horizontal = if (narrow) 3.dp else 5.dp, vertical = 7.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
            Column(Modifier.fillMaxWidth().heightIn(min = 51.dp).shadow(3.dp, labelShape).background(Color(0xFFFFF6E9))
                .border(1.dp, Color(0xFFE7C6A2), labelShape).clickable(onClick = more).padding(vertical = 5.dp),
                verticalArrangement = Arrangement.spacedBy(2.dp, Alignment.CenterVertically), horizontalAlignment = Alignment.CenterHorizontally) {
                CabinetGlyph(bay, ink)
                Row(horizontalArrangement = Arrangement.spacedBy(3.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(bay, fontSize = 12.sp, color = ink, fontWeight = FontWeight.ExtraBold, lineHeight = 15.sp)
                    Box(Modifier.defaultMinSize(19.dp, 19.dp).background(Color(0xFF497D93), RoundedCornerShape(12.dp)).padding(horizontal = 3.dp), contentAlignment = Alignment.Center) {
                        Text(garments.size.toString(), color = Color.White, fontWeight = FontWeight.Bold, fontSize = 11.sp, lineHeight = 14.sp)
                    }
                }
            }
            if (narrow && overflow > 0) MoreGarments(overflow, more)
        }
        Spacer(Modifier.width(4.dp).fillMaxHeight().background(Color(0xFFC68C57)))
        Column(Modifier.weight(1f).fillMaxHeight().heightIn(min = (if (bay == "上装") 112.dp else 73.dp) * rackScale).clipToBounds()
            .drawBehind {
                wood(art, false, bay == "上装")
                if (rail) {
                    val top = 10.dp.toPx()
                    val bar = Size(size.width - 10.dp.toPx(), 5.dp.toPx())
                    drawRoundRect(Color(0x505A341B), Offset(5.dp.toPx(), top + 2.dp.toPx()), bar, CornerRadius(3.dp.toPx()))
                    drawRoundRect(Brush.verticalGradient(listOf(Color(0xFFFFE2B5), Color(0xFF92633D)), top, top + bar.height),
                        Offset(5.dp.toPx(), top), bar, CornerRadius(3.dp.toPx()))
                }
            }.padding(start = 5.dp, end = 5.dp, top = if (rail) 7.dp else 8.dp, bottom = 4.dp),
            horizontalAlignment = Alignment.End, verticalArrangement = if (rail) Arrangement.Top else Arrangement.Bottom) {
            if (garments.isEmpty()) {
                if (rail) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceEvenly) {
                    val span = (width * .15f).coerceIn(40.dp, 72.dp)
                    repeat(3) { Hanger(bay == "裤裙", Modifier.size(span, span * .34f)) }
                } else if (bay == "鞋袜") Spacer(Modifier.height(42.dp * rackScale))
            } else {
                val side = wardrobeInset(width)
                val rackWidth = width - side * 2 - 18.dp - labelWidth - 14.dp
                Rack(garments.take(limit), bay, width, rackWidth, rackScale, rail, detail)
            }
            if (bay == "鞋袜") Canvas(Modifier.fillMaxWidth().aspectRatio(384f / (82f * rackScale))) {
                if (art != null) drawImage(art.drawers, srcOffset = IntOffset(48, 348), srcSize = IntSize(384, 82),
                    dstSize = IntSize(size.width.roundToInt(), size.height.roundToInt()))
            }
            if (!narrow && overflow > 0) MoreGarments(overflow, more)
        }
    }
}

@Composable private fun MoreGarments(count: Int, more: () -> Unit) {
    Box(Modifier.heightIn(min = 44.dp).clickable(onClick = more).padding(horizontal = 3.dp), contentAlignment = Alignment.Center) {
        Text("还有 $count 件 ›", fontSize = 11.sp, lineHeight = 14.sp, fontWeight = FontWeight.Bold, color = Color(0xFF503629), textDecoration = TextDecoration.Underline)
    }
}

private val swing = listOf(-3f, 1f, 4f, -2f, 1f, 3f)
private val turn = listOf(45f, 49f, 42f, 47f, 43f, 49f)

@Composable private fun Rack(items: List<JSONObject>, bay: String, width: Dp, rackWidth: Dp, rackScale: Float, rail: Boolean, detail: (String) -> Unit) {
    val unit = if (rail) rackWidth * .83f else rackWidth
    val height = (when (bay) {
        "上装" -> unit * .54f
        "裤裙" -> unit * .48f
        else -> (width * .11f).coerceIn(48.dp, 56.dp)
    } * rackScale).coerceAtLeast(40.dp)
    val slot = unit * minOf(if (rail) .21f else .32f, 1f / items.size)
    Row(Modifier.fillMaxWidth().height(height).clipToBounds().padding(start = if (rail) rackWidth * .03f else 0.dp),
        horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.Bottom) {
        items.forEachIndexed { i, x -> key(x.libId) {
            val source = remember { MutableInteractionSource() }
            val pressed by source.collectIsPressedAsState()
            val yaw = when {
                pressed && i == 0 && items.size > 1 -> 42f
                pressed && i == items.lastIndex && items.size > 1 -> 46f
                pressed -> 14f
                items.size == 1 -> 26f
                else -> turn[i]
            }
            val pivot = Modifier.graphicsLayer {
                transformOrigin = TransformOrigin(.5f, 0f)
                rotationZ = if (pressed) 0f else swing[i]
                rotationY = yaw
                cameraDistance = 650.dp.toPx()
            }
            Box(Modifier.width(slot).fillMaxHeight().zIndex(if (pressed) 7f else 6f - i)
                .semantics { contentDescription = x.libName }.clickable(source, indication = null) { detail(x.libId) },
                contentAlignment = if (rail) Alignment.TopCenter else Alignment.BottomCenter) {
                val path = x.wardrobeImage()
                val photo = wardrobePainter(path, bay)
                if (photo.state is AsyncImagePainter.State.Success) {
                    if (rail) {
                        Hanger(bay == "裤裙", Modifier.requiredSize(unit * .31f, unit * .1054f).then(pivot))
                        Image(photo, null, Modifier.offset(y = unit * .07f).requiredSize(unit * .54f, height - unit * .1f).then(pivot),
                            alpha = if (x.optJSONObject("modelVersion")?.optBoolean("texture") == true && path != x.lib("photo")) .94f else 1f,
                            alignment = Alignment.TopCenter, contentScale = ContentScale.Fit)
                    } else {
                        Image(photo, null, Modifier.padding(horizontal = if (bay == "鞋袜") 3.dp else 0.dp).fillMaxWidth(.8f)
                            .height((width * .11f).coerceIn(36.dp, 56.dp)), alignment = Alignment.BottomCenter, contentScale = ContentScale.Fit)
                    }
                } else if (photo.state is AsyncImagePainter.State.Error || path.isBlank()) {
                    Column(Modifier.align(Alignment.Center).fillMaxWidth().padding(1.dp).background(Color(0xC9FFF1DC), RoundedCornerShape(8.dp))
                        .border(1.dp, Color(0xFFC38F66), RoundedCornerShape(8.dp)).padding(vertical = 3.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                        CabinetGlyph(bay, Color(0xFF6A4833))
                        Text(x.lib("category").ifEmpty { "衣物" }, color = Color(0xFF6A4833), fontSize = 10.sp, lineHeight = 13.sp, maxLines = 1)
                    }
                }
            }
        } }
    }
}

@Composable internal fun wardrobePainter(path: String, bay: String): AsyncImagePainter {
    val context = LocalContext.current
    val revision by SyncStore.changes.collectAsState()
    val model = remember(path, bay, if (path.startsWith("/api/")) revision else 0L) {
        runCatching {
            val src = resourceSource(context, path)
            ImageRequest.Builder(context).data(src).size(480).scale(Scale.FIT).allowHardware(false)
                .transformations(WardrobePhoto(path.startsWith("/assets/samples/garments/"), bay == "上装"))
                .apply { if (src is File) memoryCacheKey("wardrobe:$bay:$path:${src.lastModified()}") }.build()
        }.getOrNull()
    }
    return rememberAsyncImagePainter(model)
}

@Composable internal fun Hanger(clips: Boolean, modifier: Modifier) {
    val hook = remember { svgPath("M44 8a6 6 0 1 1 9 5q-3 2-3 7") }
    val board = remember { svgPath("M45 19Q49 15 55 19L97 31Q99 35 93 34L50 25 6 34Q1 34 4 30Z") }
    val sheen = remember { svgPath("M7 30 48 19 55 20 93 30") }
    Canvas(modifier.zIndex(if (clips) 1f else 0f)) {
        scale(size.width / 100f, size.height / 34f, Offset.Zero) {
            drawPath(hook, Color(0xFF60442F), style = Stroke(2.6f, cap = StrokeCap.Round))
            if (clips) {
                drawRoundRect(Color(0xFFDCA565), Offset(3f, 18f), Size(94f, 6f), CornerRadius(3f))
                drawRoundRect(Color(0xFF805337), Offset(3f, 18f), Size(94f, 6f), CornerRadius(3f), style = Stroke(1f))
                for (x in listOf(15f, 85f)) drawLine(Color(0xFF725340), Offset(x, 19f), Offset(x, 33f), 7f)
            } else {
                drawPath(board, Color(0xFFE5B073))
                drawPath(board, Color(0xFF84502C), style = Stroke(1.6f))
                drawPath(sheen, Color(0xFFFFE1A9), style = Stroke(2f))
            }
        }
    }
}
