package cn.he.desk

import android.content.Context
import android.graphics.*
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.*

internal const val STAGE_DIR = "assets/models/try-on/atelier-v3/"
internal fun JSONArray.strings() = List(length()) { getString(it) }
private fun JSONArray.objects() = List(length()) { getJSONObject(it) }
internal data class StageItem(val id: String, val spec: JSONObject, val color: String,
    val front: String, val back: String, val width: Float, val length: Float,
    val calibrate: Boolean = false, val blend: Boolean = false)

internal fun stageOutfit(manifest: JSONObject, clothes: List<JSONObject>): List<StageItem> {
    val templates = manifest.getJSONObject("templates")
    val slots = mutableMapOf<String, StageItem>()
    for (g in clothes) {
        val v = g.optJSONObject("modelVersion") ?: g.optJSONObject("model") ?: g
        val id = v.optString("template").ifBlank { g.optString("model") }
        val spec = templates.optJSONObject(id) ?: continue
        val garment = g.optString("garment", g.optString("id"))
        val version = v.optString("version", v.optString("id"))
        val root = "/api/models/$garment/texture/$version/"
        fun side(name: String): String {
            val local = v.optString(name)
            if (local.startsWith('/')) return local
            return if (v.optBoolean("texture") && listOf(garment, version).all { it.matches(Regex("[a-zA-Z0-9_-]{1,100}")) }) root + name else ""
        }
        fun fit(key: String) = (v.optJSONObject("fit")?.optDouble(key, 1.0) ?: 1.0)
            .takeIf { it.isFinite() }?.coerceIn(.9, 1.1)?.toFloat() ?: 1f
        slots[spec.getString("slot")] = StageItem(id, spec, v.optString("color").takeIf {
            it.matches(Regex("#[0-9a-fA-F]{6}"))
        }.orEmpty(), side("front"), side("back"), fit("width"), fit("length"),
            v.needsFabricCalibration(), v.optBoolean("texture") && v.optString("fabricMatch") != "different")
    }
    val hidden = mutableSetOf<String>()
    return manifest.getJSONArray("slots").strings().asReversed().mapNotNull { slot ->
        slots[slot]?.takeUnless { slot in hidden }?.also { item ->
            hidden.addAll(item.spec.optJSONArray("hideSlots")?.strings().orEmpty())
        }
    }.asReversed()
}

private fun photo(context: Context, path: String): Bitmap {
    val data = resourceBytes(context, path)
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(data, 0, data.size, options)
    options.inJustDecodeBounds = false
    while (max(options.outWidth, options.outHeight) / options.inSampleSize.coerceAtLeast(1) > 1280) {
        options.inSampleSize = options.inSampleSize.coerceAtLeast(1) * 2
    }
    return requireNotNull(BitmapFactory.decodeByteArray(data, 0, data.size, options))
}

// Only private display copies are altered. In particular Coil may share its
// input with other views, and the original photo must remain suitable for sync.
internal fun calibratedBack(front: Bitmap, back: Bitmap): Bitmap {
    fun Bitmap.rgba() = IntArray(width*height).also { getPixels(it,0,width,0,0,width,height) }
    val pixels = back.rgba()
    if (!FabricColors.align(front.rgba(),pixels)) return back
    return Bitmap.createBitmap(pixels,back.width,back.height,Bitmap.Config.ARGB_8888)
}

// Match the web shader's narrow transition at the UV folds. The rear atlas
// is mirrored when encoded, so the left sleeve meets the opposite image edge.
internal fun softenFabricSeams(front: Bitmap, back: Bitmap) {
    for ((edge, direction) in listOf(6 to 1, 249 to -1, 262 to 1, 761 to -1, 774 to 1, 1017 to -1)) {
        val width = if (edge in 256..767) 18 else 9
        val left = if (direction > 0) edge else edge-width+1
        val right = front.width-left-width
        val a = IntArray(width*front.height); val b = IntArray(a.size)
        front.getPixels(a,0,width,left,0,width,front.height)
        back.getPixels(b,0,width,right,0,width,back.height)
        for (i in a.indices) {
            val x = i%width
            val j = i-x+width-1-x
            val p = a[i]; val q = b[j]
            if (Color.alpha(p) != 255 || Color.alpha(q) != 255) continue
            val r = Color.red(q)-Color.red(p); val g = Color.green(q)-Color.green(p); val blue = Color.blue(q)-Color.blue(p)
            // Keep local prints and strongly contrasting material boundaries.
            if (maxOf(abs(r),abs(g),abs(blue)) > 48 || maxOf(r,g,blue)-minOf(r,g,blue) > 24) continue
            val w = .5f*(1-smooth(0f,width.toFloat(),abs(left+x-edge).toFloat()))
            val dr = (w*r).roundToInt(); val dg = (w*g).roundToInt(); val db = (w*blue).roundToInt()
            a[i] = Color.rgb(Color.red(p)+dr,Color.green(p)+dg,Color.blue(p)+db)
            b[j] = Color.rgb(Color.red(q)-dr,Color.green(q)-dg,Color.blue(q)-db)
        }
        front.setPixels(a,0,width,left,0,width,front.height)
        back.setPixels(b,0,width,right,0,width,back.height)
    }
}

private fun atlasImage(atlas: IntArray) = Bitmap.createBitmap(1024,512,Bitmap.Config.ARGB_8888).apply {
    setPixels(atlas,0,width,0,0,width,height)
}

private data class ClothRow(val y: Int, var a: Int, var b: Int)

// The two legs overlap the seat in the bind pose. Pack the seat above the
// two cuffs, keeping each leg in its own half even when the hems are uneven.
private fun trouserAtlas(image: Bitmap, split: Float): Bitmap? {
    val w = image.width; val h = image.height
    val src = IntArray(w*h).also { image.getPixels(it,0,w,0,0,w,h) }
    val lines = mutableListOf<List<ClothRow>>()
    for (y in 0 until h) {
        val runs = mutableListOf<ClothRow>()
        var x = 0
        while (x < w) {
            if (src[y*w+x] ushr 24 <= 160) { x++; continue }
            val a = x++
            while (x < w && src[y*w+x] ushr 24 > 160) x++
            if (x-a >= max(3,w/32)) runs.add(ClothRow(y,a,x-1))
        }
        if (runs.isNotEmpty()) lines.add(runs.sortedByDescending { it.b-it.a }.take(2).sortedBy { it.a })
    }
    if (lines.size < 16) return null
    val span = lines.maxOf { it.last().b-it.first().a }
    val rows = lines.filter { it.last().b-it.first().a >= span*.18 }
    fun paired(r: List<ClothRow>) = r.size == 2 && r.all { it.b-it.a >= span*.1 }
    // Require a sustained opening so a hole in a waistband cannot start a leg.
    val crotch = (rows.size/6 until rows.size-2).firstOrNull { i -> (i..i+2).all { paired(rows[it]) } }
        ?: (rows.size*split).roundToInt()
    val seat = rows.take(crotch).map { it.maxBy { run -> run.b-run.a } }.filter { it.b-it.a >= span*.48 }
    if (seat.size < 3) return null
    val legs = List(2) { mutableListOf<ClothRow>() }
    val mid = (seat.last().a+seat.last().b)/2
    for (r in rows.drop(crotch)) {
        if (paired(r)) {
            legs[0].add(r[0]); legs[1].add(r[1])
        } else {
            val run = r.maxBy { it.b-it.a }
            // Touching legs, or a single cuff below the other one.
            if (min(mid-run.a,run.b-mid) > span*.1) {
                legs[0].add(run.copy(b=mid)); legs[1].add(run.copy(a=mid))
            } else legs[if (run.a+run.b < 2*mid) 0 else 1].add(run)
        }
    }
    if (legs.any { it.size < 2 }) return null
    val dst = IntArray(512*1024)
    fun paint(lines: List<ClothRow>, x0: Int, y0: Int, width: Int, height: Int) {
        for (y in 0 until height) {
            val row = lines[((lines.size-1)*y.toDouble()/(height-1)).roundToInt()]
            for (x in 0 until width) {
                val u = row.a + ((row.b-row.a)*x.toFloat()/(width-1)).roundToInt()
                dst[(y+y0)*512+x+x0] = src[row.y*w+u] or Color.BLACK
            }
        }
    }
    val cut = (split*1024).roundToInt()
    paint(seat,0,0,512,cut)
    for (i in 0..1) paint(legs[i],i*256,cut,256,1024-cut)
    return Bitmap.createBitmap(dst,512,1024,Bitmap.Config.ARGB_8888)
}

// In a studio pose the cuffs reach the hem. Follow each opaque run separately.
// Above the armpit the runs merge, so continue the measured side seams upwards.
private fun hangingPanels(pixels: IntArray, w: Int, rows: List<Int>, left: IntArray, right: IntArray,
                          start: Int, end: Int): Bitmap? {
    fun solid(x: Int, y: Int) = pixels[y*w+x] ushr 24 > 160
    val mid = (start+end+1)/2
    val span = end-start
    val body = mutableListOf<ClothRow>()
    val seams = mutableListOf<Int>()
    for (y in rows) {
        if (!solid(mid,y)) continue
        var a = mid; var b = mid
        while (a > 0 && solid(a-1,y)) a--
        while (b < w-1 && solid(b+1,y)) b++
        if (min(mid-a,b-mid) < span*.07) continue
        body.add(ClothRow(y,a,b))
        if (y > rows.first()+rows.size*.5) {
            if (a-left[y] > span*.05) seams.add(mid-a)
            if (right[y]-b > span*.05) seams.add(b-mid)
        }
    }
    if (body.size < rows.size*.55 || body.none { min(mid-it.a,it.b-mid) > span*.14 }) return null
    // When the sleeves touch throughout, use a centre panel 60% of the flat width.
    val half = (seams.sorted().getOrNull(seams.size/2)?.toDouble() ?: span*.30).coerceIn(span*.19,span*.39)
    val arms = List(2) { mutableListOf<ClothRow>() }
    for (row in body) for (i in 0..1) {
        val dir = 2*i-1
        val outer = if (i == 0) left[row.y] else right[row.y]
        val edge = if (i == 0) row.a else row.b
        if ((outer-mid)*dir <= half+span*.035) continue
        var inner = outer
        while ((inner-edge)*dir > 0 && solid(inner-dir,row.y)) inner -= dir
        if (inner == edge) {
            inner = (mid+dir*half).roundToInt()
            if (i == 0) row.a = inner else row.b = inner
        }
        if (abs(inner-outer) >= span*.02) arms[i].add(ClothRow(row.y,min(inner,outer),max(inner,outer)))
    }
    val atlas = IntArray(1024*512)
    fun paint(lines: List<ClothRow>, offset: Int, width: Int) {
        for (y in 0..511) {
            val row = lines[((lines.size-1)*(.01+.98*y/511)).roundToInt()]
            for (x in 0 until width) {
                val t = .02+.96*x/(width-1)
                // Keep the placket vertical even with asymmetric sleeves.
                val u = if (lines !== body) row.a+t*(row.b-row.a)
                    else mid+(2*t-1)*(if (t < .5) mid-row.a else row.b-mid)
                atlas[y*1024+offset+x] = pixels[row.y*w+u.roundToInt()] or Color.BLACK
            }
        }
    }
    paint(body,256,512)
    for (i in 0..1) {
        // Start at the first broad shoulder row. Keep narrow cuffs intact.
        val arm = arms[i]
        val first = arm.indexOfFirst { it.b-it.a >= span*.09 }
        if (first in 1..arm.size/3) arm.subList(0,first).clear()
        paint(arm.ifEmpty { body },i*768,256)
    }
    return atlasImage(atlas)
}

// Keep the horizontal-sleeve layout for older flat lays. The private atlas
// holds left sleeve, torso and right sleeve, all running shoulder to hem.
private fun tailor(image: Bitmap): Bitmap? {
    val w = image.width
    val h = image.height
    val pixels = IntArray(w * h)
    image.getPixels(pixels, 0, w, 0, 0, w, h)
    val top = IntArray(w) { h }; val bottom = IntArray(w) { -1 }
    val left = IntArray(h) { w }; val right = IntArray(h) { -1 }
    for (y in 0 until h) for (x in 0 until w) if (pixels[y*w+x] ushr 24 > 160) {
        top[x] = min(top[x], y); bottom[x] = y; left[y] = min(left[y], x); right[y] = x
    }
    val rows = left.indices.filter { right[it] - left[it] > w*.16 }
    val cols = top.indices.filter { bottom[it] - top[it] > h*.05 }
    if (rows.size < max(10.0, h*.25) || cols.size < w*.35) return null
    val hem = rows.subList((rows.size*.81).toInt(), (rows.size*.94).toInt())
    val l = hem.map { left[it] }.sorted()[hem.size/2]
    val r = hem.map { right[it] }.sorted()[hem.size/2]
    val span = cols.last()-cols.first()
    if (r-l <= span*.22 || l-cols.first() <= span*.08 || cols.last()-r <= span*.08) {
        if (rows.all { left[it] == cols.first() && right[it] == cols.last() }) return null
        return hangingPanels(pixels,w,rows,left,right,cols.first(),cols.last())
    }
    val atlas = IntArray(1024*512)
    for (i in 0..511) for (side in -1..1) {
        val t = i/511.0
        val seam = if (side < 0) l else r
        val cuff = if (side < 0) cols.first() else cols.last()
        var x = (if (side == 0) l+(r-l)*(.045+.91*t) else seam+(cuff-seam)*(.06+.89*t)).roundToInt()
        if (bottom[x]-top[x] < h*.05) x = cols.minBy { abs(it-x) }
        val n = if (side == 0) 512 else 256
        for (j in 0 until n) {
            val y = top[x] + ((bottom[x]-top[x])*(.025+.95*j/(n-1))).roundToInt()
            val dst = when (side) { -1 -> i*1024+j; 1 -> i*1024+1023-j; else -> j*1024+256+i }
            atlas[dst] = pixels[y*w+x]
        }
    }
    return atlasImage(atlas)
}

private fun Bitmap.fabricImage(color: Int, mirror: Boolean): ByteArray {
    val opaque = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
    Canvas(opaque).apply {
        drawColor(color)
        if (mirror) scale(-1f, 1f, width*.5f, 0f)
        drawBitmap(this@fabricImage, 0f, 0f, null)
    }
    return ByteArrayOutputStream().use {
        check(opaque.compress(Bitmap.CompressFormat.JPEG, 94, it))
        opaque.recycle()
        it.toByteArray()
    }
}

private fun smooth(a: Float, b: Float, value: Float): Float {
    val t = ((value-a)/(b-a)).coerceIn(0f, 1f)
    return t*t*(3-2*t)
}

private fun StageItem.fit(p: FloatArray, v: Float, height: Float) {
    val dx = width-1; val dy = (length-1)*height
    val x = p[0]
    when (spec.getString("slot")) {
        "socks" -> return
        "dress" -> {
            val skirt = smooth(.45f, 1f, v)
            p[0] *= 1+dx*.5f*skirt; p[1] -= dy*.32f*skirt
        }
        "headwear" -> {
            val crown = smooth(.1f, .85f, 1-v)
            p[0] *= 1+max(0f, dx)*.36f*crown; p[1] += max(0f, dy)*.48f*crown
        }
        "shoes" -> {
            p[0] += (x-sign(x)*.065f)*dx*.32f; p[2] += (p[2]+.045f)*(length-1)*.24f
        }
        "bottom" -> {
            val hem = smooth(.18f, .95f, v)
            val leg = if (height > .35f) sign(x)*.064f else 0f
            p[0] += (x-leg)*dx*hem*(if (leg == 0f) .78f else .3f)
            p[1] -= dy*hem*(if (leg == 0f) .72f else .26f)
        }
        else -> {
            val drape = smooth(.08f, .74f, v)*(1-smooth(.136f, .20f, abs(x)))
            p[0] *= 1+dx*.45f*drape; p[1] -= dy*.44f*drape*v
        }
    }
}

// Atelier U runs around each tube, V follows its length. Fold at the two
// side seams and return signed depth local to each panel, including the arms.
private fun panels(points: Array<FloatArray>, indices: IntArray, name: String, buf: ByteBuffer, uv: Int,
                   trouserSplit: Float?): FloatArray {
    val depth = FloatArray(points.size)
    val parent = IntArray(points.size) { it }
    fun root(index: Int): Int {
        var i = index
        while (parent[i] != i) { parent[i] = parent[parent[i]]; i = parent[i] }
        return i
    }
    for (i in indices.indices step 3) {
        val a = root(indices[i]); parent[root(indices[i+1])] = a; parent[root(indices[i+2])] = a
    }
    for (group in points.indices.groupBy(::root).values) {
        if (trouserSplit != null) {
            // Inner thigh vertices can cross X=0. Classify the entire connected tube.
            val center = (group.minOf { points[it][0] }+group.maxOf { points[it][0] })*.5f
            val side = if (abs(center)<.01f) 0 else sign(center).toInt()
            for (i in group) {
                val p = points[i]; val u = buf.getFloat(uv+8*i)
                val arc = when { u < .25f -> -4*u; u < .75f -> 4*u-2; else -> 4-4*u }
                // Use the same angle on overlapping hip and thigh surfaces. A
                // flat X projection would stretch the print at either side.
                val seat = atan2(p[0],abs(p[2]))*(2f/PI.toFloat())
                val leg = .5f+side*.25f+arc*.24f
                val t = if (side == 0) 0f else smooth(trouserSplit*.60f,trouserSplit,p[4])
                p[3] = (.5f+.48f*seat)*(1-t)+leg*t
                p[4] = p[4].coerceIn(.006f,.994f)
                depth[i] = 1-4*abs(u-.5f)
            }
            continue
        }
        val side = when { group.all { points[it][0] > 0 } -> 1; group.all { points[it][0] < 0 } -> -1; else -> 0 }
        val h = group.maxOf { points[it][1] } - group.minOf { points[it][1] }
        val collar = side == 0 && h < .08f
        val forward = side == 0 && !collar && (name == "Dune" || name == "Cables")
        for (i in group) {
            val p = points[i]
            if (name == "Garter" || name == "Pocket") {
                // Cardigan trim is attached to the front, not a pair of sleeves.
                p[3] = .5f+.49f*atan2(p[0],p[2])/PI.toFloat()
                p[4] = (.73f-p[1])/.35f
                depth[i] = 1f
                continue
            }
            val u = buf.getFloat(uv+8*i); val v = buf.getFloat(uv+8*i+4)
            val arc = when { u < .25f -> 4*u; u < .75f -> 2-4*u; else -> 4*u-4 }
            // Both sleeves have their outer edge at U=.75 (arc=-1).
            // The underarm fold at U=.25 must stay next to the torso.
            val x = arc * when { side != 0 -> -side; forward -> 1; else -> -1 }
            depth[i] = (4*abs(u-.5f)-1)*(if (forward) 1 else -1)
            p[3] = if (side != 0) .5f+side*.375f+x*.119f else .5f+x*.244f
            p[4] = when {
                collar -> .008f+.125f*v
                forward && name == "Dune" -> .115f+.877f*v
                else -> .008f+.984f*v
            }
        }
    }
    return depth
}

// Only called for bundled, tightly packed Atelier GLBs. Keep the original
// weights, joints and inverse bind matrices, appending private data in memory.
internal class StageGarment(private val bytes: ByteArray) {
    private val buf = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN)
    init {
        require(buf.getInt(0) == 0x46546c67 && buf.getInt(4) == 2 && buf.getInt(8) == bytes.size)
        require(buf.getInt(12) in 1..(bytes.size-28) && buf.getInt(16) == 0x4e4f534a)
    }
    private val json = JSONObject(String(bytes, 20, buf.getInt(12), Charsets.UTF_8))
    private val start = 28+buf.getInt(12)
    private val views = json.getJSONArray("bufferViews")
    private val accessors = json.getJSONArray("accessors")
    private val materials = json.getJSONArray("materials")
    private val extra = ByteArrayOutputStream()
    private fun offset(a: JSONObject) = start + views.getJSONObject(a.getInt("bufferView")).optInt("byteOffset") + a.optInt("byteOffset")
    // Atelier v3 has a separate 63 by 33 inner lip surface. Compress it and
    // the matching edges of the portrait together, preserving the smile arc.
    // Only touch our in-memory copy, after the resource integrity check.
    fun softenSmile(): Boolean {
        val meshes = json.getJSONArray("meshes").objects()
        fun positions(name: String, count: Int): JSONObject? {
            val mesh = meshes.singleOrNull { it.optString("name") == name } ?: return null
            val prim = mesh.getJSONArray("primitives").objects().singleOrNull() ?: return null
            val a = accessors.getJSONObject(prim.getJSONObject("attributes").getInt("POSITION"))
            if (a.optInt("count") != count || a.optInt("componentType") != 5126 ||
                a.optString("type") != "VEC3" || !a.has("bufferView") || a.has("sparse")) return null
            val view = views.getJSONObject(a.getInt("bufferView"))
            if (view.optInt("byteStride", 12) != 12 || offset(a) !in start..bytes.size-count*12) return null
            return a
        }
        val face = positions("Body_Face", 56941) ?: return false
        val mouth = positions("Smile", 63*33) ?: return false
        val first = offset(mouth)
        val gap = buf.getFloat(first+31*12+4) - buf.getFloat(first+(32*63+31)*12+4)
        if (gap !in .019f.. .022f || abs(buf.getFloat(first+31*12+4)-.795f) > .001f) return false

        for (a in listOf(face, mouth)) {
            val base = offset(a)
            for (i in 0 until a.getInt("count")) {
                val p = base + 12*i
                val x = buf.getFloat(p)
                val y = buf.getFloat(p+4)
                val z = buf.getFloat(p+8)
                // Fade to zero before the nose, chin and cheeks. Move in depth
                // along the facial slope so the two lips also meet in profile.
                if (z > .085f && abs(x) < .045f) {
                    val dy = y - (.7845f + 5f*x*x)
                    val side = ((.045f-abs(x))/.013f).coerceIn(0f,1f)
                    val height = ((.023f-abs(dy))/.012f).coerceIn(0f,1f)
                    val shift = -.50f*dy*side*height
                    buf.putFloat(p+4, y+shift)
                    buf.putFloat(p+8, z+.34f*shift)
                }
            }
        }
        // The new vertices stay within the original bounds. Keep the original
        // GLB header byte-for-byte so Filament can resolve embedded texture MIME types.
        return true
    }

    // Reject incompatible partial updates before attaching a foreign skin.
    fun rig(): Pair<List<String>, FloatArray> {
        val nodes = json.getJSONArray("nodes")
        val skin = json.getJSONArray("skins").getJSONObject(0)
        val joints = skin.getJSONArray("joints")
        val names = List(joints.length()) { nodes.getJSONObject(joints.getInt(it)).getString("name") }
        val matrix = accessors.getJSONObject(skin.getInt("inverseBindMatrices"))
        require(matrix.getString("type") == "MAT4" && matrix.getInt("componentType") == 5126 && matrix.getInt("count") == names.size)
        val begin = offset(matrix)
        return names to FloatArray(names.size*16) { buf.getFloat(begin+it*4) }
    }
    private fun append(data: ByteArray): Int {
        views.put(JSONObject().put("buffer",0).put("byteOffset", bytes.size-start+extra.size()).put("byteLength",data.size))
        extra.write(data)
        while (extra.size()%4 != 0) extra.write(0)
        return views.length()-1
    }
    private fun texture(data: ByteArray): Int {
        fun array(key: String) = json.optJSONArray(key) ?: JSONArray().also { json.put(key, it) }
        val images = array("images").put(JSONObject().put("bufferView", append(data)).put("mimeType", "image/jpeg"))
        return array("textures").put(JSONObject().put("source", images.length()-1)).length()-1
    }
    fun build(context: Context, item: StageItem, onMissing: () -> Unit): ByteArray {
        val color = if (item.color.isEmpty()) Color.WHITE else Color.parseColor(item.color)
        val fabric = item.spec.optJSONArray("fabricParts")?.strings().orEmpty()+item.spec.getString("fabric")
        val names = materials.objects().map { it.getString("name") }
        val ids = names.indices.filter { names[it] in fabric }
        // Seat bottom as a fraction of the two atelier meshes' full height.
        val trouserSplit = when (item.id) { "trousers" -> .45f; "shorts" -> .86f; else -> null }
        val photos = if (item.front.isEmpty() || item.back.isEmpty()) null else runCatching {
            val front = photo(context, item.front)
            val originalBack = photo(context, item.back)
            val back = if (item.calibrate) calibratedBack(front,originalBack) else originalBack
            if (back !== originalBack) originalBack.recycle()
            val sleeves = item.id in listOf("short-sleeve","long-sleeve","cardigan","puffer")
            fun atlas(photo: Bitmap) = when {
                trouserSplit != null -> trouserAtlas(photo,trouserSplit)
                sleeves -> tailor(photo)
                else -> null
            }
            val f = atlas(front)
            val b = if (f != null) atlas(back) else null
            if (sleeves && item.blend && f != null && b != null) softenFabricSeams(f,b)
            val sides = if (f != null && b != null) listOf(f,b) else listOf(front,back)
            val textures = sides.mapIndexed { i, image -> texture(image.fabricImage(color, i == 1)) }
            listOfNotNull(f,b,front,back).forEach { it.recycle() }
            textures to (b != null)
        }.onFailure { onMissing() }.getOrNull()
        if (photos == null && item.color.isEmpty() && item.width == 1f && item.length == 1f) return bytes
        val linear = JSONArray()
        for (shift in listOf(16,8,0)) {
            val c = ((color shr shift) and 255)/255.0
            linear.put(if (c <= .04045) c/12.92 else ((c+.055)/1.055).pow(2.4))
        }
        linear.put(1)
        val backMats = mutableMapOf<Int, Int>()
        for (id in ids) {
            val mat = materials.getJSONObject(id)
            val pbr = mat.getJSONObject("pbrMetallicRoughness")
            if (photos == null) {
                if (item.color.isNotEmpty()) pbr.put("baseColorFactor", linear)
            } else {
                mat.remove("emissiveFactor"); mat.remove("emissiveTexture")
                pbr.remove("baseColorFactor")
                pbr.put("baseColorTexture", JSONObject().put("index", photos.first[0]))
                val back = JSONObject(mat.toString())
                back.getJSONObject("pbrMetallicRoughness").getJSONObject("baseColorTexture").put("index", photos.first[1])
                backMats[id] = materials.put(back).length()-1
            }
        }
        if (photos == null && item.width == 1f && item.length == 1f) return encode()
        val mesh = json.getJSONArray("meshes").getJSONObject(0)
        val all = mesh.getJSONArray("primitives").objects()
        fun attr(p: JSONObject, key: String) = accessors.getJSONObject(p.getJSONObject("attributes").getInt(key))
        val bounds = all.filter { it.getInt("material") in ids }.map { attr(it,"POSITION") }
        val lo = FloatArray(3) { i -> bounds.minOf { it.getJSONArray("min").getDouble(i) }.toFloat() }
        val hi = FloatArray(3) { i -> bounds.maxOf { it.getJSONArray("max").getDouble(i) }.toFloat() }
        val height = hi[1]-lo[1]
        val output = JSONArray()
        val seen = mutableSetOf<Int>()
        for (prim in all) {
            val id = prim.getInt("material")
            if (item.id == "puffer" && photos?.second == true && names[id] == "Ecru") continue
            val pos = attr(prim,"POSITION"); val base = offset(pos)
            val uv = offset(attr(prim,"TEXCOORD_0"))
            val indices = accessors.getJSONObject(prim.getInt("indices"))
            val first = offset(indices)
            val triangles = IntArray(indices.getInt("count")) { buf.getShort(first+2*it).toInt() and 65535 }
            val points = Array(pos.getInt("count")) { i ->
                val p = FloatArray(5)
                for (k in 0..2) p[k] = buf.getFloat(base+12*i+4*k)
                p[3] = (p[0]-lo[0])/(hi[0]-lo[0]); p[4] = (hi[1]-p[1])/height
                p
            }
            if (seen.add(base)) {
                points.forEachIndexed { i,p ->
                    item.fit(p,p[4],height)
                    for (k in 0..2) buf.putFloat(base+12*i+4*k,p[k])
                }
                for (k in 0..2) {
                    pos.getJSONArray("min").put(k,points.minOf { it[k] }.toDouble())
                    pos.getJSONArray("max").put(k,points.maxOf { it[k] }.toDouble())
                }
            }
            if (photos == null || id !in ids) { output.put(prim); continue }
            val depth = if (photos.second) panels(points,triangles,names[id],buf,uv,trouserSplit)
                else FloatArray(points.size) { points[it][2]-(lo[2]+hi[2])*.5f }
            points.forEachIndexed { i,p -> buf.putFloat(uv+8*i,p[3]); buf.putFloat(uv+8*i+4,p[4]) }
            // Split index lists at the side seam so no UV interpolates between photos.
            val sides = List(2) { ByteBuffer.allocate(triangles.size*2).order(ByteOrder.LITTLE_ENDIAN) }
            for (i in triangles.indices step 3) {
                val z = depth[triangles[i]]+depth[triangles[i+1]]+depth[triangles[i+2]]
                val dst = sides[if (z >= 0) 0 else 1]
                for (j in i..i+2) dst.putShort(triangles[j].toShort())
            }
            sides.forEachIndexed { side, data ->
                if (data.position() > 0) {
                    val view = append(data.array().copyOf(data.position()))
                    val a = JSONObject().put("bufferView",view).put("componentType",5123).put("type","SCALAR").put("count",data.position()/2)
                    output.put(JSONObject(prim.toString()).put("indices",accessors.put(a).length()-1)
                        .put("material", if (side == 0) id else backMats.getValue(id)))
                }
            }
        }
        mesh.put("primitives",output)
        return encode()
    }
    private fun encode(): ByteArray {
        val size = bytes.size-start+extra.size()
        json.getJSONArray("buffers").getJSONObject(0).put("byteLength",size)
        // Android escapes '/' even in image MIME types. Filament's cgltf reads
        // raw tokens and looks up image/jpeg and image/png verbatim.
        val header = json.toString().replace("\\/", "/").toByteArray(Charsets.UTF_8)
        val padded = (header.size+3) and -4
        val result = ByteBuffer.allocate(28+padded+size).order(ByteOrder.LITTLE_ENDIAN)
        result.putInt(0x46546c67).putInt(2).putInt(result.capacity()).putInt(padded).putInt(0x4e4f534a).put(header)
        repeat(padded-header.size) { result.put(32.toByte()) }
        result.putInt(size).putInt(0x004e4942).put(bytes,start,bytes.size-start).put(extra.toByteArray())
        return result.array()
    }
}
