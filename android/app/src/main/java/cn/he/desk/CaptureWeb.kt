package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.KeyboardArrowDown
import androidx.compose.material.icons.outlined.KeyboardArrowUp
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp

internal val capBlue = HouseStyle.sea
internal val capInk = HouseStyle.ink
internal val capBrown = Color(0xff654735)
internal val capMuted = HouseStyle.muted
internal val capEdge = HouseStyle.edge
internal val capPaper = HouseStyle.paper
internal val capTint = HouseStyle.tint

@Composable internal fun CapturePage(title: String, content: @Composable ColumnScope.() -> Unit) {
    WebTitle(title)
    Box(Modifier.fillMaxSize().background(HouseStyle.canvas), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 520.dp).fillMaxSize().verticalScroll(rememberScrollState()).padding(HouseStyle.page),
            verticalArrangement = Arrangement.spacedBy(HouseStyle.section)) {
            content()
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable internal fun CaptureCard(modifier: Modifier = Modifier, color: Color = capPaper, padding: Dp = HouseStyle.inset,
                                     content: @Composable ColumnScope.() -> Unit) {
    HouseCard(modifier, color, padding, content = content)
}

@Composable internal fun CaptureButton(label: String, modifier: Modifier = Modifier, primary: Boolean = false,
                                       icon: ImageVector? = null, enabled: Boolean = true, small: Boolean = false,
                                       action: () -> Unit) {
    if (icon == null) HouseButton(label, modifier, primary, compact = small, enabled = enabled, onClick = action)
    else HouseAction(modifier, primary, compact = small, enabled = enabled, onClick = action) {
        Icon(icon, null, Modifier.size(if (small) 18.dp else 21.dp))
        Text(label, textAlign = TextAlign.Center)
    }
}

@Composable internal fun CaptureLabel(text: String, modifier: Modifier = Modifier, color: Color = capInk) {
    Text(text, modifier, color = color, style = HouseStyle.type(16, true))
}

@Composable internal fun CaptureNote(text: String, modifier: Modifier = Modifier, color: Color = capMuted, center: Boolean = false) {
    Text(text, modifier, color = color, style = HouseStyle.type(13), textAlign = if (center) TextAlign.Center else TextAlign.Start)
}

@Composable internal fun CaptureFold(title: String, summary: String = "", initial: Boolean = false,
                                     content: @Composable ColumnScope.() -> Unit) {
    var expanded by rememberSaveable { mutableStateOf(initial) }
    HouseCard(padding = 0.dp, gap = 0.dp) {
        Row(Modifier.fillMaxWidth().clickable { expanded = !expanded }.heightIn(min = HouseStyle.action).padding(horizontal = HouseStyle.inset),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
            CaptureLabel(title, Modifier.weight(1f))
            if (summary.isNotBlank()) CaptureNote(summary.take(18), Modifier.widthIn(max = 128.dp))
            Icon(if (expanded) Icons.Outlined.KeyboardArrowUp else Icons.Outlined.KeyboardArrowDown, null, tint = capBlue)
        }
        if (expanded) Column(Modifier.padding(start = HouseStyle.inset, end = HouseStyle.inset, bottom = HouseStyle.inset),
            verticalArrangement = Arrangement.spacedBy(HouseStyle.gap), content = content)
    }
}

@Composable internal fun CaptureInput(label: String, value: String, placeholder: String = "可留空", multiline: Boolean = false,
                                      locked: Boolean = false, error: Boolean = false, onChange: (String) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(HouseStyle.gap)) {
        Text(label, Modifier.width(80.dp), color = capInk, style = HouseStyle.type(14, true))
        val shape = RoundedCornerShape(HouseStyle.control)
        BasicTextField(value, onChange, Modifier.weight(1f).semantics { contentDescription = label }.background(capPaper, shape)
            .border(1.dp, if (error) HouseStyle.danger else capEdge, shape).heightIn(min = if (multiline) 75.dp else HouseStyle.field)
            .padding(HouseStyle.inset), singleLine = !multiline, maxLines = if (multiline) 6 else 1, readOnly = locked,
            cursorBrush = SolidColor(capBlue), textStyle = HouseStyle.type(15).copy(color = capInk),
            decorationBox = { inner ->
                Box(contentAlignment = Alignment.CenterStart) {
                    if (value.isBlank()) Text(placeholder, color = capMuted, style = HouseStyle.type(14))
                    inner()
                }
            })
    }
}
