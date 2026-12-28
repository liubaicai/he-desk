package cn.he.desk

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import java.io.File

class StageHairTest {
    private val root = File("../../public")

    @Test fun savedChoicesUseStableIdsAndUnknownIdsKeepOriginalHair() {
        assertEquals(listOf("short", "bob", "twins", "buns"), StageHair.entries.map { it.id })
        assertEquals(listOf("原生短发", "齐刘海", "双马尾", "双丸子"), StageHair.entries.map { it.label })
        for (style in StageHair.entries) assertEquals(style, StageHair.fromId(style.id))
        assertEquals(StageHair.SHORT, StageHair.fromId(null))
        assertEquals(StageHair.SHORT, StageHair.fromId("../unknown"))
        assertNull(StageHair.SHORT.model(false))
    }

    @Test fun hairstylesFitThePublicRigAndRejectIncompatibleBindings() {
        val rig = StageGarment(File(root, STAGE_DIR + "base.glb").readBytes()).rig()
        assertEquals(37, rig.first.size)
        for (style in StageHair.entries.filterNot { it == StageHair.SHORT }) {
            val path = requireNotNull(style.model(false))
            assertEquals(STAGE_DIR + "hair-${style.id}.glb", path)
            val hair = StageGarment(File(root, path).readBytes())
            hair.checkRig(rig)
            val wrong = rig.second.copyOf().apply { this[0] += 1f }
            assertTrue(runCatching { hair.checkRig(rig.first to wrong) }.isFailure)
            assertTrue(runCatching { hair.checkRig(rig.first.reversed() to rig.second) }.isFailure)
        }
    }

    @Test fun hatsTemporarilyUseOriginalHairAndHideBow() {
        val manifest = JSONObject(File(root, STAGE_DIR + "manifest.json").readText())
        for (template in listOf("daisy-hat", "knit-beanie")) {
            val outfit = stageOutfit(manifest, listOf(JSONObject().put("template", template)))
            val hat = outfit.single().spec.getString("slot") == "headwear"
            assertTrue(hat)
            val display = HairDisplay(hat = hat)
            assertTrue(display.hide("Head_Bow", false))
            assertFalse(display.hide("Head_Hair", false))
            for (style in StageHair.entries) {
                assertNull(style.model(hat))
                if (style != StageHair.SHORT) assertNotNull(style.model(false))
            }
        }
    }

    @Test fun replacementOnlyHidesOriginalHairAndBowAndFailureRestoresThem() {
        for (node in listOf("Head_Hair", "Head_Bow", "V4_Brows_Lashes", "Body_Face")) {
            assertEquals(node in setOf("Head_Bow", "Head_Hair"), HairDisplay().hide(node, true))
            assertFalse(HairDisplay(failed = true).hide(node, false))
            assertTrue(HairDisplay(isolated = true).hide(node, true))
        }
    }
}
