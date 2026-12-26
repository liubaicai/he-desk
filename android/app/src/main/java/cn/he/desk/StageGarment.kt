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
    val front: String, val back: String, val width: Float, val length: Float)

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
        }.orEmpty(), side("front"), side("back"), fit("width"), fit("length"))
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

// Use the mask's lower hem to separate sleeves. Each column follows the cutout
// from shoulder to cuff so transparent pixels don't wash away the print.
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
    val rows = left.indices.filter { right[it] - left[it] > w*.2 }
    val cols = top.indices.filter { bottom[it] - top[it] > h*.09 }
    if (rows.size < max(10.0, h*.4) || cols.size < w*.65) return null
    val hem = rows.subList((rows.size*.81).toInt(), (rows.size*.94).toInt())
    val l = hem.map { left[it] }.sorted()[hem.size/2]
    val r = hem.map { right[it] }.sorted()[hem.size/2]
    if (r-l < w*.22 || l-cols.first() < w*.08 || cols.last()-r < w*.08) return null
    val atlas = IntArray(1024*512)
    for (i in 0..511) for (side in -1..1) {
        val t = i/511.0
        val seam = if (side < 0) l else r
        val cuff = if (side < 0) cols.first() else cols.last()
        var x = (if (side == 0) l+(r-l)*(.045+.91*t) else seam+(cuff-seam)*(.06+.89*t)).roundToInt()
        if (bottom[x]-top[x] < h*.09) x = cols.minBy { abs(it-x) }
        val n = if (side == 0) 512 else 256
        for (j in 0 until n) {
            val y = top[x] + ((bottom[x]-top[x])*(.025+.95*j/(n-1))).roundToInt()
            val dst = when (side) { -1 -> i*1024+j; 1 -> i*1024+1023-j; else -> j*1024+256+i }
            atlas[dst] = pixels[y*w+x]
        }
    }
    return Bitmap.createBitmap(atlas, 1024, 512, Bitmap.Config.ARGB_8888)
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

// Sleeves can overlap the torso in X. Determine their connected components
// before projecting along the slant of the arm in bind space.
private fun panels(points: Array<FloatArray>, indices: IntArray) {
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
        val side = when { group.all { points[it][0] > 0 } -> 1; group.all { points[it][0] < 0 } -> -1; else -> 0 }
        val slope = side*.4f
        for (i in group) with(points[i]) { this[3] = this[0]-slope*this[1]; this[4] = slope*this[0]-this[1] }
        val l = group.minOf { points[it][3] }; val t = group.minOf { points[it][4] }
        val w = max(1e-7f, group.maxOf { points[it][3] }-l)
        val h = max(1e-7f, group.maxOf { points[it][4] }-t)
        val collar = side == 0 && h < .08f
        for (i in group) {
            val p = points[i]; val x = (p[3]-l)/w; val y = (p[4]-t)/h
            p[3] = when { side < 0 -> .01f+.23f*x; side > 0 -> .76f+.23f*x; collar -> .4f+.2f*x; else -> .26f+.48f*x }
            p[4] = .01f+y*(if (collar) .085f else .98f)
        }
    }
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
        val photos = if (item.front.isEmpty() || item.back.isEmpty()) null else runCatching {
            val front = photo(context, item.front)
            val back = photo(context, item.back)
            val sleeves = item.id in listOf("short-sleeve","long-sleeve","cardigan","puffer")
            val f = if (sleeves) tailor(front) else null
            val b = if (f != null) tailor(back) else null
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
            if (photos.second) panels(points, triangles)
            points.forEachIndexed { i,p -> buf.putFloat(uv+8*i,p[3]); buf.putFloat(uv+8*i+4,p[4]) }
            // Split index lists at the side seam so no UV interpolates between photos.
            val sides = List(2) { ByteBuffer.allocate(triangles.size*2).order(ByteOrder.LITTLE_ENDIAN) }
            for (i in triangles.indices step 3) {
                val z = points[triangles[i]][2]+points[triangles[i+1]][2]+points[triangles[i+2]][2]
                val dst = sides[if (z >= (lo[2]+hi[2])*1.5f) 0 else 1]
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
