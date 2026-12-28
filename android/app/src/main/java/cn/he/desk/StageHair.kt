package cn.he.desk

import android.content.SharedPreferences
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp

internal enum class StageHair(val id: String, val label: String) {
    SHORT("short", "原生短发"), BOB("bob", "齐刘海"), TWINS("twins", "双马尾"), BUNS("buns", "双丸子");

    fun model(hat: Boolean): String? = if (hat || this == SHORT) null else STAGE_DIR + "hair-$id.glb"

    companion object {
        fun fromId(id: String?) = entries.firstOrNull { it.id == id } ?: SHORT
    }
}

internal data class HairDisplay(val hat: Boolean = false, val isolated: Boolean = false, val failed: Boolean = false) {
    fun hide(name: String?, replacement: Boolean) = isolated || (hat && name == "Head_Bow") ||
        (replacement && (name == "Head_Hair" || name == "Head_Bow"))
}

internal val LocalStageHair = compositionLocalOf<HairChoice?> { null }

internal class HairChoice(private val prefs: SharedPreferences, private val key: String) {
    var style by mutableStateOf(StageHair.fromId(prefs.getString(key, null)))
        private set

    fun select(next: StageHair) {
        style = next
        prefs.edit().putString(key, next.id).apply()
    }
}

@Composable internal fun BoxScope.HairMenu(choice: HairChoice, display: HairDisplay, retry: () -> Unit) {
    var open by remember(choice) { mutableStateOf(false) }
    val context = LocalContext.current
    val note = when {
        display.hat -> "戴帽时使用原生短发，摘帽后恢复所选发型"
        display.failed -> "发型未能加载，暂用原生短发。重新选择可重试"
        else -> null
    }
    LaunchedEffect(note, choice.style) {
        if (note != null && choice.style != StageHair.SHORT) Toast.makeText(context, note, Toast.LENGTH_SHORT).show()
    }
    val anchor = Modifier.align(Alignment.TopEnd).padding(HouseStyle.page)
    BackHandler(enabled = open) { open = false }
    if (!open) {
        HouseAction(anchor.semantics { stateDescription = choice.style.label }, compact = true, onClick = { open = true }) {
            Text("发型")
            Icon(Icons.Rounded.ExpandMore, null, Modifier.size(16.dp))
        }
        return
    }
    // Keep the picker in the existing render window, clear of the bottom actions.
    Box(Modifier.matchParentSize().pointerInput(choice) { detectTapGestures { open = false } })
    Surface(anchor.padding(bottom = 56.dp).width(108.dp), color = HouseStyle.paper,
        shape = MaterialTheme.shapes.large, shadowElevation = 3.dp) {
        Column(Modifier.verticalScroll(rememberScrollState())) {
            for (item in StageHair.entries) {
                val active = item == choice.style
                DropdownMenuItem(modifier = Modifier.semantics { selected = active },
                    contentPadding = PaddingValues(horizontal = 10.dp),
                    text = {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                            Text(item.label, style = HouseStyle.type(14, active))
                            if (active) Icon(Icons.Rounded.Check, null, Modifier.size(18.dp), tint = HouseStyle.sea)
                        }
                    },
                    onClick = {
                        open = false
                        if (active && display.failed) retry() else choice.select(item)
                    })
            }
        }
    }
}
