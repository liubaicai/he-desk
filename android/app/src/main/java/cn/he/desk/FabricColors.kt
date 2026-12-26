package cn.he.desk

import kotlin.math.*

// D65 sRGB. Thresholds and sampling match app/fabric-colors.mjs. No Android
// dependencies here so both implementations can use the same test vectors.
internal object FabricColors {
    private val linear = DoubleArray(256) {
        val x = it / 255.0
        if (x <= .04045) x / 12.92 else ((x + .055) / 1.055).pow(2.4)
    }
    private fun lab(rgb: IntArray): DoubleArray {
        val r = linear[rgb[0]]; val g = linear[rgb[1]]; val b = linear[rgb[2]]
        fun f(t: Double) = if (t > 216.0 / 24389) Math.cbrt(t) else (24389.0 / 27 * t + 16) / 116
        val x = f((.4124564*r + .3575761*g + .1804375*b) / .95047)
        val y = f(.2126729*r + .7151522*g + .072175*b)
        val z = f((.0193339*r + .119192*g + .9503041*b) / 1.08883)
        return doubleArrayOf(116*y - 16, 500*(x-y), 200*(y-z))
    }

    // CIEDE2000, unit parametric factors, hue in degrees.
    internal fun deltaE00(first: DoubleArray, second: DoubleArray): Double {
        val (l, a, b) = first
        val (l2, a2, b2) = second
        val rad = PI / 180
        fun ratio(c: Double) = sqrt(c.pow(7) / (c.pow(7) + 25.0.pow(7)))
        val scale = 1 + .5 * (1 - ratio((hypot(a,b) + hypot(a2,b2))/2))
        val c = hypot(a*scale,b); val c2 = hypot(a2*scale,b2); val mean = (c+c2)/2
        fun hue(x: Double, y: Double) = (atan2(y,x*scale)/rad + 360) % 360
        val h = hue(a,b); val h2 = hue(a2,b2); val wrap = abs(h2-h) > 180
        val dh = if (c*c2 == 0.0) 0.0 else h2-h + when { !wrap -> 0; h2 > h -> -360; else -> 360 }
        val m = if (c*c2 == 0.0) h+h2 else (h+h2 + when { !wrap -> 0; h+h2 < 360 -> 360; else -> -360 })/2
        val t = 1 - .17*cos((m-30)*rad) + .24*cos(2*m*rad) + .32*cos((3*m+6)*rad) - .20*cos((4*m-63)*rad)
        val k = ((l+l2)/2 - 50).pow(2)
        val dl = (l2-l)/(1 + .015*k/sqrt(20+k))
        val dc = (c2-c)/(1 + .045*mean)
        val dH = 2*sqrt(c*c2)*sin(dh*rad/2)/(1 + .015*mean*t)
        val rt = -2*ratio(mean)*sin(60*rad*exp(-((m-275)/25).pow(2)))
        return sqrt(dl*dl + dc*dc + dH*dH + rt*dc*dH)
    }

    private class Bin {
        var n = 0
        var r = 0; var g = 0; var b = 0
        fun rgb() = intArrayOf((r+n/2)/n, (g+n/2)/n, (b+n/2)/n)
    }
    private class Group(val rgb: IntArray, val share: Double) {
        val color = lab(rgb)
        fun distance(other: Group) = deltaE00(color,other.color)
    }
    private fun groups(pixels: IntArray): List<Group> {
        val bins = linkedMapOf<Int,Bin>()
        val samples = min(pixels.size, 32768)
        var count = 0
        // Break stride alignment with repeated stripes.
        for (i in 0 until samples) {
            val index = ((i + (i*40503 % 65536)/65536.0) * pixels.size / samples).toInt()
            val p = pixels[index]
            if (p ushr 24 < 224) continue
            val r = p shr 16 and 255; val g = p shr 8 and 255; val b = p and 255
            val bin = bins.getOrPut((r/16)*256 + (g/16)*16 + b/16) { Bin() }
            bin.n++; bin.r += r; bin.g += g; bin.b += b; count++
        }
        if (count < 32) return emptyList()
        val peaks = bins.values.sortedByDescending { it.n }.map { it to lab(it.rgb()) }
        val out = mutableListOf<Group>()
        // Merge noise in the weave, allowing more variation in lightness than hue.
        for ((peak, color) in peaks) {
            if (peak.n == 0) continue
            val group = Bin()
            for ((bin, other) in peaks) {
                if (bin.n == 0) continue
                val dl = .6*(color[0]-other[0]); val da = color[1]-other[1]; val db = color[2]-other[2]
                if (dl*dl + da*da + db*db > 121) continue
                group.n += bin.n; group.r += bin.r; group.g += bin.g; group.b += bin.b; bin.n = 0
            }
            if (group.n >= count*.08) out.add(Group(group.rgb(), group.n.toDouble()/count))
            if (out.size == 4) break
        }
        return out.sortedByDescending { it.share }
    }
    fun palette(pixels: IntArray): List<String> = groups(pixels).map {
        "#%02x%02x%02x".format(it.rgb[0],it.rgb[1],it.rgb[2])
    }

    private class Shift(val base: IntArray, val diff: IntArray) {
        // Large translations need a wider falloff to avoid reversing a tonal ramp.
        val fade = max(36.0,1.5*diff.maxOf { abs(it) })
    }
    private fun matches(front: IntArray, back: IntArray, match: String): List<Shift> {
        if (match == "different") return emptyList()
        val f = groups(front); val b = groups(back)
        val confirmed = match == "same"
        return b.mapNotNull { x ->
            val y = f.minByOrNull { x.distance(it) } ?: return@mapNotNull null
            val d = x.distance(y)
            if (d <= 3 || d > (if (confirmed) 20 else 10) || min(x.share,y.share) < .12 || abs(x.share-y.share) > .35) return@mapNotNull null
            // Require an unambiguous match in both directions. A hue change is
            // more likely to be intentional than a large exposure change.
            if (f.any { it !== y && x.distance(it) < d+2 } || b.any { it !== x && y.distance(it) < d+2 }) return@mapNotNull null
            val diff = IntArray(3) { y.rgb[it]-x.rgb[it] }
            if (diff.max()-diff.min() > (if (confirmed) 40 else 25)) return@mapNotNull null
            Shift(x.rgb,diff)
        }
    }

    // Translate each matched colour, tapering off toward folds, prints and trim.
    // Only back is modified. Keep its original alpha even along antialiased edges.
    fun align(front: IntArray, back: IntArray, match: String = "unknown"): Boolean {
        val shifts = matches(front,back,match)
        if (shifts.isEmpty()) return false
        for (i in back.indices) {
            val p = back[i]
            if (p ushr 24 == 0) continue
            val red = p shr 16 and 255; val green = p shr 8 and 255; val blue = p and 255
            var weight = 0.0; var dr = 0.0; var dg = 0.0; var db = 0.0
            for (j in shifts.indices) {
                val shift = shifts[j]
                val r = red-shift.base[0]; val g = green-shift.base[1]; val b = blue-shift.base[2]
                val brightness = (r+2*g+b)/4.0
                val tint = maxOf(r,g,b)-minOf(r,g,b)
                val w = minOf(1.0,1-(abs(brightness)-24)/shift.fade,1.5*(1-tint*tint/625.0))
                if (w <= 0) continue
                weight += w; dr += w*shift.diff[0]; dg += w*shift.diff[1]; db += w*shift.diff[2]
            }
            if (weight == 0.0) continue
            val divisor = max(1.0,weight)
            val r = (red + dr/divisor).roundToInt().coerceIn(0,255)
            val g = (green + dg/divisor).roundToInt().coerceIn(0,255)
            val b = (blue + db/divisor).roundToInt().coerceIn(0,255)
            back[i] = (p and -0x1000000) or (r shl 16) or (g shl 8) or b
        }
        return true
    }
}
