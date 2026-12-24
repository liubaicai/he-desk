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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

internal val capBlue = Color(0xff306d83)
internal val capInk = Color(0xff263f4b)
internal val capBrown = Color(0xff654735)
internal val capMuted = Color(0xff716459)
internal val capEdge = Color(0xffecdac8)
internal val capPaper = Color(0xfffffbf6)
internal val capTint = Color(0xffe6f2f5)

@Composable internal fun CapturePage(title: String, content: @Composable ColumnScope.() -> Unit) {
    WebTitle(title)
    Box(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xfffff9f3), Color(0xfffaeee2), Color(0xfffff8f2)))), contentAlignment = Alignment.TopCenter) {
        Column(Modifier.widthIn(max = 520.dp).fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 11.dp, vertical = 7.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)) {
            content()
            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable internal fun CaptureCard(modifier: Modifier = Modifier, color: Color = capPaper, padding: Int = 12,
                                     content: @Composable ColumnScope.() -> Unit) {
    val shape = RoundedCornerShape(16.dp)
    Column(modifier.fillMaxWidth().shadow(2.dp, shape, ambientColor = capBrown, spotColor = capBrown)
        .background(color).border(1.dp, capEdge, shape).padding(padding.dp), verticalArrangement = Arrangement.spacedBy(8.dp), content = content)
}

@Composable internal fun CaptureButton(label: String, modifier: Modifier = Modifier, primary: Boolean = false,
                                       icon: ImageVector? = null, enabled: Boolean = true, small: Boolean = false,
                                       tint: Boolean = false, action: () -> Unit) {
    val shape = RoundedCornerShape(if (small) 13.dp else 26.dp)
    val text = when { !enabled -> Color(0xff54788a); primary -> Color.White; tint -> capBlue; else -> capBrown }
    val fill = when { !enabled -> Color(0xffeef4f6); primary -> capBlue; tint -> capTint; else -> Color(0xfffff9f2) }
    val border = when { primary && enabled -> capBlue; !enabled || tint -> Color(0xffbad3dc); else -> capEdge }
    Row(modifier.clip(shape).background(Brush.verticalGradient(listOf(if (primary && enabled) Color(0xff498da2) else fill, fill)))
        .border(1.dp, border, shape).clickable(enabled = enabled, role = Role.Button, onClick = action)
        .heightIn(min = if (small) 40.dp else 47.dp).padding(horizontal = if (small) 8.dp else 5.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically) {
        if (icon != null) Icon(icon, null, tint = text, modifier = Modifier.size(if (small) 18.dp else 21.dp))
        Text(label, color = text, textAlign = TextAlign.Center, fontSize = if (small) 13.sp else 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable internal fun CaptureLabel(text: String, modifier: Modifier = Modifier, color: Color = capInk) {
    Text(text, modifier, color = color, fontSize = 16.sp, lineHeight = 21.sp, fontWeight = FontWeight.Bold)
}

@Composable internal fun CaptureNote(text: String, modifier: Modifier = Modifier, color: Color = capMuted, center: Boolean = false) {
    Text(text, modifier, color = color, fontSize = 12.sp, lineHeight = 18.sp, textAlign = if (center) TextAlign.Center else TextAlign.Start)
}

@Composable internal fun CaptureFold(title: String, summary: String = "", initial: Boolean = false,
                                     content: @Composable ColumnScope.() -> Unit) {
    var expanded by rememberSaveable { mutableStateOf(initial) }
    CaptureCard(padding = 10) {
        Row(Modifier.fillMaxWidth().clickable { expanded = !expanded }.heightIn(min = 35.dp),
            verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            CaptureLabel(title, Modifier.weight(1f), capBrown)
            if (summary.isNotBlank()) CaptureNote(summary.take(18))
            Icon(if (expanded) Icons.Outlined.KeyboardArrowUp else Icons.Outlined.KeyboardArrowDown, null, tint = capBrown)
        }
        if (expanded) content()
    }
}

@Composable internal fun CaptureInput(label: String, value: String, placeholder: String = "可留空", multiline: Boolean = false,
                                      locked: Boolean = false, error: Boolean = false, onChange: (String) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
        Text(label, Modifier.width(83.dp), color = capBrown, fontSize = 14.sp, lineHeight = 18.sp, fontWeight = FontWeight.SemiBold)
        val shape = RoundedCornerShape(11.dp)
        BasicTextField(value, onChange, Modifier.weight(1f).semantics { contentDescription = label }.background(Color(0xfffffdf9), shape)
            .border(1.dp, if (error) Color(0xffb74731) else capEdge, shape).heightIn(min = if (multiline) 75.dp else 44.dp)
            .padding(horizontal = 10.dp, vertical = 10.dp), singleLine = !multiline, maxLines = if (multiline) 6 else 1, readOnly = locked,
            cursorBrush = SolidColor(capBlue), textStyle = TextStyle(color = capInk, fontSize = 15.sp, lineHeight = 21.sp),
            decorationBox = { inner ->
                Box(contentAlignment = Alignment.CenterStart) {
                    if (value.isBlank()) Text(placeholder, color = Color(0xff88786a), fontSize = 13.sp, lineHeight = 20.sp)
                    inner()
                }
            })
    }
}
