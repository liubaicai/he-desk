// Fixed controls use the visible viewport only when a text editor actually has focus.
// No user-agent checks, keyboard permissions, or reliance on a particular device height.
export function keyboardDockGap({layout,visible,offset=0,scale=1,editing}={}){
 if(!editing||![layout,visible,offset,scale].every(Number.isFinite)||layout<=0||visible<=0||Math.abs(scale-1)>.02)return 0;
 const gap=layout-visible-Math.max(0,offset);
 // Rounded toolbar movement is not a keyboard; bound a temporarily invalid resize sample.
 return gap>=80&&gap<=layout*.75?Math.round(gap):0;
}
const keyboardTypes=new Set(['text','search','email','number','password','tel','url']);
export function installMobileKeyboard(win=window,doc=document){
 const vv=win.visualViewport;if(!vv)return;
 const root=doc.documentElement;
 let queued=false,last=-1,lastHeight=-1;
 const update=()=>{
  queued=false;
  const el=doc.activeElement;
  const editing=!!el&&!el.disabled&&!el.readOnly&&(el.tagName==='TEXTAREA'||el.isContentEditable||
   el.tagName==='INPUT'&&keyboardTypes.has(el.type));
  const layout=Math.max(root.clientHeight,win.innerHeight),visible=vv.height;
  const gap=keyboardDockGap({layout,visible,offset:vv.offsetTop,scale:vv.scale,editing});
  const height=gap?Math.round(visible):0;
  if(gap===last&&height===lastHeight)return;
  last=gap;lastHeight=height;
  if(gap){
   root.style.setProperty('--keyboard-dock-gap',gap+'px');
   root.style.setProperty('--keyboard-visible-height',height+'px');
  }else{
   root.style.removeProperty('--keyboard-dock-gap');
   root.style.removeProperty('--keyboard-visible-height');
  }
 };
 const schedule=()=>{if(!queued){queued=true;win.requestAnimationFrame(update);}};
 vv.addEventListener('resize',schedule,{passive:true});
 vv.addEventListener('scroll',schedule,{passive:true});
 win.addEventListener('resize',schedule,{passive:true});
 doc.addEventListener('focusin',schedule);
 doc.addEventListener('focusout',schedule);
 schedule();
}
