package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*

internal val logInk = HouseStyle.ink
internal val logEdge = HouseStyle.edge
internal val logMilk = HouseStyle.paper
internal val logBlue = HouseStyle.sea

@Composable internal fun JournalButton(label:String, modifier:Modifier=Modifier, primary:Boolean=false, enabled:Boolean=true, click:()->Unit) {
    HouseButton(label, modifier, primary, enabled = enabled, onClick = click)
}

@Composable internal fun JournalSelect(title:String, options:List<Pair<String,String>>, modifier:Modifier=Modifier, active:Boolean=false, onPick:(String)->Unit) {
    var expanded by remember {mutableStateOf(false)}
    Box(modifier) {
        val shape = RoundedCornerShape(HouseStyle.control)
        Row(Modifier.fillMaxWidth().heightIn(min=HouseStyle.field).clip(shape).background(if(active) HouseStyle.tint else logMilk)
            .border(1.dp,if(active) logBlue else logEdge,shape).clickable {expanded=true}.padding(horizontal=HouseStyle.inset),verticalAlignment=Alignment.CenterVertically) {
            Text(title,Modifier.weight(1f),maxLines=1,overflow=TextOverflow.Ellipsis,style=HouseStyle.type(14,true),color=if(active)logBlue else logInk)
            Text("⌄",style=HouseStyle.type(15),color=logBlue)
        }
        DropdownMenu(expanded,{expanded=false},modifier=Modifier.heightIn(max=360.dp)) {
            options.forEach { (value,label) -> DropdownMenuItem({Text(label)},{expanded=false;onPick(value)}) }
        }
    }
}

@Composable internal fun JournalFold(title:String, start:Boolean=false, content:@Composable ColumnScope.()->Unit) {
    var expanded by rememberSaveable {mutableStateOf(start)}
    HouseCard(padding=0.dp,gap=0.dp) {
        Row(Modifier.fillMaxWidth().clickable {expanded=!expanded}.heightIn(min=HouseStyle.action).padding(horizontal=HouseStyle.inset),verticalAlignment=Alignment.CenterVertically) {
            Text(title,Modifier.weight(1f),style=HouseStyle.type(16,true),color=logInk)
            Text(if(expanded)"⌃" else "⌄",color=logBlue)
        }
        if(expanded) Column(Modifier.padding(start=HouseStyle.inset,end=HouseStyle.inset,bottom=HouseStyle.inset),verticalArrangement=Arrangement.spacedBy(HouseStyle.gap),content=content)
    }
}

@Composable internal fun JournalCaption(text:String, modifier:Modifier=Modifier) {
    Text(text,modifier,style=HouseStyle.type(13),color=HouseStyle.muted)
}
