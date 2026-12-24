package cn.he.desk

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.*

/** Shared by the Material theme and custom illustrated screens. Dimensions are minimums. */
internal object HouseStyle {
    val ink = Color(0xFF2F302E)
    val muted = Color(0xFF716358)
    val sea = Color(0xFF22697A)
    val tint = Color(0xFFDDEFEF)
    val paper = Color(0xFFFFFDF9)
    val canvas = Color(0xFFFFF9F1)
    val edge = Color(0xFFE8DBCC)
    val danger = Color(0xFFA4362A)

    val page = 12.dp
    val inset = 12.dp
    val gap = 8.dp
    val section = 12.dp
    val action = 48.dp
    val compact = 40.dp
    val field = 48.dp
    val radius = 16.dp
    val control = 14.dp
    val small = 10.dp

    // Preserve miniature labels on book spines and the scale of large chart readouts.
    fun type(size: Int, bold: Boolean = false): TextStyle {
        val spSize = when (size) {
            11, 12 -> 12
            17, 18 -> 18
            19, 20 -> 20
            else -> size
        }
        val line = when (spSize) {
            12 -> 18
            13, 14 -> 20
            15 -> 22
            16 -> 24
            18 -> 26
            20 -> 28
            else -> (spSize * 1.3f).toInt()
        }
        return TextStyle(fontSize = spSize.sp, lineHeight = line.sp, letterSpacing = 0.sp,
            fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal)
    }

    val typography = Typography(
        headlineLarge = type(28, true), headlineMedium = type(24, true), headlineSmall = type(20, true),
        titleLarge = type(20, true), titleMedium = type(16, true), titleSmall = type(14, true),
        bodyLarge = type(15), bodyMedium = type(14), bodySmall = type(13),
        labelLarge = type(15, true), labelMedium = type(13, true), labelSmall = type(12, true)
    )
    val shapes = Shapes(extraSmall = RoundedCornerShape(small), small = RoundedCornerShape(control),
        medium = RoundedCornerShape(radius), large = RoundedCornerShape(20.dp), extraLarge = RoundedCornerShape(24.dp))
}

internal fun Modifier.houseCard(color: Color = HouseStyle.paper): Modifier {
    val shape = HouseStyle.shapes.medium
    return clip(shape).background(color).border(1.dp, HouseStyle.edge, shape)
}

@Composable internal fun HouseCard(modifier: Modifier = Modifier, color: Color = HouseStyle.paper,
    padding: Dp = HouseStyle.inset, gap: Dp = HouseStyle.gap, content: @Composable ColumnScope.() -> Unit) {
    Column(modifier.fillMaxWidth().houseCard(color).padding(padding),
        verticalArrangement = Arrangement.spacedBy(gap), content = content)
}

@Composable internal fun HouseAction(modifier: Modifier = Modifier, primary: Boolean = false,
    compact: Boolean = false, enabled: Boolean = true, onClick: () -> Unit, content: @Composable RowScope.() -> Unit) {
    val shape = HouseStyle.shapes.small
    val fill = when {
        !enabled -> Color(0xFFEFECE6)
        primary -> HouseStyle.sea
        else -> HouseStyle.paper
    }
    val fg = when {
        !enabled -> HouseStyle.muted
        primary -> Color.White
        else -> HouseStyle.sea
    }
    val base = modifier.heightIn(min = if (compact) HouseStyle.compact else HouseStyle.action)
        .clip(shape).background(fill)
        .then(if (primary || !enabled) Modifier else Modifier.border(1.dp, Color(0xFFB7CECF), shape))
        .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
        .padding(horizontal = if (compact) 10.dp else HouseStyle.inset, vertical = 6.dp)
    CompositionLocalProvider(LocalContentColor provides fg) {
        ProvideTextStyle(if (compact) HouseStyle.typography.labelMedium else HouseStyle.typography.labelLarge) {
            Row(base, verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterHorizontally), content = content)
        }
    }
}

@Composable internal fun HouseButton(label: String, modifier: Modifier = Modifier, primary: Boolean = false,
    compact: Boolean = false, enabled: Boolean = true, onClick: () -> Unit) {
    HouseAction(modifier, primary, compact, enabled, onClick) { Text(label, textAlign = TextAlign.Center) }
}

/** Size sibling actions together even when one label wraps under a larger font scale. */
@Composable internal fun HouseActionRow(content: @Composable RowScope.() -> Unit) {
    Row(Modifier.fillMaxWidth().height(IntrinsicSize.Min),
        horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap), content = content)
}

internal fun RowScope.actionCell(weight: Float = 1f) = Modifier.weight(weight).fillMaxHeight()

@Composable internal fun HouseTabs(labels: List<String>, current: String, onSelect: (String) -> Unit) {
    Row(Modifier.fillMaxWidth().selectableGroup().background(Color(0xFFF1E8DC), HouseStyle.shapes.medium)
        .padding(4.dp).height(IntrinsicSize.Min)) {
        for (label in labels) {
            val active = current == label
            Box(actionCell().heightIn(min = HouseStyle.compact).clip(HouseStyle.shapes.small)
                .background(if (active) HouseStyle.sea else Color.Transparent)
                .selectable(active, role = Role.Tab, onClick = { onSelect(label) }).padding(horizontal = 2.dp, vertical = 4.dp),
                contentAlignment = Alignment.Center) {
                Text(label, style = HouseStyle.type(13, active), textAlign = TextAlign.Center,
                    color = if (active) Color.White else HouseStyle.muted)
            }
        }
    }
}

@Composable internal fun HouseChip(label: String, selected: Boolean, modifier: Modifier = Modifier,
    enabled: Boolean = true, onClick: () -> Unit) {
    val shape = RoundedCornerShape(50)
    Box(modifier.heightIn(min = HouseStyle.compact).clip(shape)
        .background(if (selected) HouseStyle.tint else HouseStyle.paper)
        .border(1.dp, if (selected && enabled) HouseStyle.sea else HouseStyle.edge, shape)
        .selectable(selected, enabled = enabled, role = Role.RadioButton, onClick = onClick)
        .padding(horizontal = 12.dp, vertical = 5.dp), contentAlignment = Alignment.Center) {
        Text(label, style = HouseStyle.type(13, selected), textAlign = TextAlign.Center,
            color = if (!enabled) HouseStyle.muted else if (selected) HouseStyle.sea else HouseStyle.ink)
    }
}
