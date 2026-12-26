package cn.he.desk

import org.junit.Assert.*
import org.junit.Test

class FabricColorsTest {
    private fun grey(x: Int) = (255 shl 24) or (x*0x010101)

    @Test fun referencePairsIncludeNeutralAndHueWrap() {
        assertEquals(2.0425, FabricColors.deltaE00(doubleArrayOf(50.0,2.6772,-79.7751),doubleArrayOf(50.0,0.0,-82.7485)),.0001)
        assertEquals(2.3669, FabricColors.deltaE00(doubleArrayOf(50.0,0.0,0.0),doubleArrayOf(50.0,-1.0,2.0)),.0001)
        assertEquals(7.2195, FabricColors.deltaE00(doubleArrayOf(50.0,2.49,-.001),doubleArrayOf(50.0,-2.49,.0011)),.0001)
    }

    @Test fun greyCoatPreservesWeavePocketsTransparencyAndFront() {
        val face = IntArray(1024) { if (it < 100) 0xffd5b999.toInt() else grey(175 + it%3 - 1) }
        val original = face.copyOf()
        fun back(v: Int) = IntArray(1024) { when {
            it < 30 -> 0xffee694b.toInt()
            it < 60 -> 0x002a530f
            it < 90 -> 0x4c000000 or (v*0x010101)
            else -> grey(v + it%3 - 1)
        } }
        val rear = back(155)
        assertEquals(listOf("#afafaf","#d5b999"),FabricColors.palette(face))
        assertTrue(FabricColors.align(face,rear))
        assertArrayEquals(original,face)
        assertArrayEquals(back(175),rear)
        assertFalse(FabricColors.align(face,rear))
    }

    @Test fun largeOffsetPreservesSmoothTonalRamp() {
        val rear = IntArray(1024) { grey(if (it < 180) 50+it else 140) }
        val face = IntArray(1024) { grey(if (it < 180) 75+it else 180) }
        assertTrue(FabricColors.align(face,rear,"same"))
        for (i in 1 until 180) assertTrue((rear[i] and 255)-(rear[i-1] and 255) in 0..2)
    }

    @Test fun twoToneFabricMatchesSeparatelyAndRespectsContrast() {
        val face = IntArray(1024) { if (it%2 == 1) 0xff5486b5.toInt() else grey(248) }
        val rear = IntArray(1024) { if (it%2 == 1) 0xff4374a2.toInt() else 0xffece7d6.toInt() }
        assertTrue(FabricColors.align(face,rear))
        assertArrayEquals(face,rear)
        fun verify(v: Int, match: String, apply: Boolean) {
            val pixels = IntArray(256) { grey(v) }
            assertEquals(apply,FabricColors.align(IntArray(512) { grey(175) },pixels,match))
            assertTrue(pixels.all { it == grey(if (apply) 175 else v) })
        }
        verify(173,"same",false); verify(155,"different",false); verify(134,"unknown",false)
        verify(134,"same",true); verify(40,"same",false)
    }
}
