package cn.he.desk

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*

internal val logInk = Color(0xff253f4d)
internal val logEdge = Color(0xffefd6c0)
internal val logMilk = Color(0xfffffaf4)
internal val logBlue = Color(0xff34798f)

@Composable internal fun JournalButton(label:String, modifier:Modifier=Modifier, primary:Boolean=false, enabled:Boolean=true, click:()->Unit) {
    val shape=RoundedCornerShape(18.dp)
    val shades=if(primary && enabled) listOf(Color(0xff5095a9),Color(0xff2c748c)) else listOf(logMilk,Color(0xfffff7ed))
    Box(modifier.heightIn(min=44.dp).clip(shape).background(Brush.verticalGradient(shades))
        .border(1.dp,if(primary && enabled)logBlue else logEdge,shape).clickable(enabled=enabled,onClick=click)
        .padding(horizontal=8.dp,vertical=6.dp),contentAlignment=Alignment.Center) {
        Text(label,fontWeight=FontWeight.Bold,fontSize=15.sp,color=when{!enabled->Color.Gray;primary->Color.White;else->logInk})
    }
}

@Composable internal fun JournalSelect(title:String, options:List<Pair<String,String>>, modifier:Modifier=Modifier, active:Boolean=false, onPick:(String)->Unit) {
    var expanded by remember {mutableStateOf(false)}
    Box(modifier) {
        Row(Modifier.fillMaxWidth().heightIn(min=43.dp).clip(RoundedCornerShape(12.dp)).background(if(active)Color(0xffebf5f9) else logMilk)
            .border(1.dp,if(active)Color(0xff95c7de) else logEdge,RoundedCornerShape(12.dp)).clickable {expanded=true}.padding(horizontal=8.dp),verticalAlignment=Alignment.CenterVertically) {
            Text(title,Modifier.weight(1f),maxLines=1,overflow=TextOverflow.Ellipsis,fontSize=13.sp,fontWeight=FontWeight.SemiBold,color=if(active)logBlue else logInk)
            Text("⌄",fontSize=15.sp)
        }
        DropdownMenu(expanded,{expanded=false},modifier=Modifier.heightIn(max=360.dp)) {
            options.forEach { (value,label) -> DropdownMenuItem({Text(label)},{expanded=false;onPick(value)}) }
        }
    }
}

@Composable internal fun JournalFold(title:String, start:Boolean=false, content:@Composable ColumnScope.()->Unit) {
    var expanded by rememberSaveable {mutableStateOf(start)}
    Surface(shape=RoundedCornerShape(14.dp),border=BorderStroke(1.dp,logEdge),color=logMilk) {
        Column(Modifier.fillMaxWidth()) {
            Row(Modifier.fillMaxWidth().clickable {expanded=!expanded}.heightIn(min=44.dp).padding(horizontal=12.dp),verticalAlignment=Alignment.CenterVertically) {
                Text(title,Modifier.weight(1f),fontWeight=FontWeight.Bold,color=logInk,fontSize=15.sp)
                Text(if(expanded)"⌃" else "⌄")
            }
            if(expanded) Column(Modifier.padding(start=10.dp,end=10.dp,bottom=10.dp),verticalArrangement=Arrangement.spacedBy(8.dp),content=content)
        }
    }
}

@Composable internal fun JournalCaption(text:String, modifier:Modifier=Modifier) {
    Text(text,modifier,fontSize=13.sp,lineHeight=18.sp,color=Color(0xff795542))
}
