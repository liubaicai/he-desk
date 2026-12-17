import {A,tx,pic,list,one,state} from './store.mjs';
import {canWear,wearReason,seasons,garmentForChild} from './wardrobe.mjs';
import {editorSlots,garmentSlot,outfitPieces,outfitSource,outfitListOrigin,outfitCreateGarmentOrigin} from './outfits.mjs';

const marks={
 top:'<path d="M8 3 4 5l-2 7 4 2 1-3v10h10V11l1 3 4-2-2-7-4-2a4 4 0 0 1-8 0Z"/>',
 bottom:'<path d="M7 3h10l2 18h-5l-2-10-2 10H5L7 3Zm-1 4h12"/>',
 shoes:'<path d="M4 15c3-1 4-2 6-5l2-5 4 2 1 5 5 3v4H2v-2c0-1 1-2 2-2Zm5-4 4 2m-2-5 4 2"/>',
 onepiece:'<path d="M9 3 4 6l-2 7 4 2 1-3v6l5 3 5-3v-6l1 3 4-2-2-7-5-3c0 5-6 5-6 0Z"/>',
 outer:'<path d="M9 3 5 5l-3 8 4 2 1-3v9h10v-9l1 3 4-2-3-8-4-2c0 4-6 4-6 0Zm3 4v14"/>',
 headwear:'<path d="M4 16v-3a8 8 0 0 1 16 0v3M3 16h18v4H3z"/>',
 other:'<path d="M3 5h18v5H3zm2 5v10h14V10M9 14h6"/>',
 swap:'<path d="M20 8a8 8 0 0 0-14-1L4 10m0 0V4m0 6h6m10 4a8 8 0 0 1-14 3l-2-3m16 0v6m0-6h-6"/>',
 save:'<path d="M4 3h12l4 4v14H4zM8 3v6h8V3M8 21v-8h8v8"/>',
 hang:'<path d="M10 7a2 2 0 1 1 3 1.7c-.7.4-1 .8-1 1.8v.5l8.5 5.4a1.5 1.5 0 0 1-.8 2.8H4.3a1.5 1.5 0 0 1-.8-2.8L12 11"/>',
 note:'<path d="M20 9a8 6 0 0 1-8 6h-2l-4 4 1-5C.5 11.5 3 3 12 3c4.5 0 8 2.7 8 6Z"/><path d="M8 9h.01m4 0h.01m4 0h.01"/>',
 back:'<path d="m11 5-7 7 7 7M4 12h16"/>',
 rays:'<path d="m18 6-6-3m4 9H5m13 6-6 3"/>',
 plus:'<path d="M12 5v14M5 12h14"/>'
};
export const m15Icon=k=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${marks[k]||marks.other}</svg>`;
const asset=(p,c='')=>`<img alt="" src="${A+p}" class="${c}">`;
const ctrl=(label,action,value='',style='')=>`<button type="button" class="btn ${style}" data-action="${action}" data-value="${tx(value)}">${label}</button>`;
const active=id=>one('garments',id);
const archived=id=>list('garments',{archive:true}).find(x=>x.id===id);
export const outfitPieceForEditor=(e,row)=>garmentForChild(row,e.wearer,e.originalChild);
export const editorPieces=e=>outfitPieces(e.ids,e.prior,id=>{
 const item=active(id);return outfitPieceForEditor(e,item)?item:null;
},id=>{const item=archived(id);return outfitPieceForEditor(e,item)?item:null;}).map(row=>{
 const item=active(row.id);return item&&!outfitPieceForEditor(e,item)?{...row,why:'已转交或不在这个宝宝的衣柜'}:row;
});
export function editorThumb(z,cls=''){
 const src=pic(z?.photo);
 return `<span class="m15-thumb ${cls} ${z?.photo?.startsWith?.(A+'samples/')?'sample':''} ${z?.why?'historic':''}" title="${tx(z?.name||'')}" data-m15-thumb="${tx(z?.id||'')}">
    <span class="m15-thumb-placeholder">${m15Icon(z?.slot||'top')}</span>
    ${src?`<img data-m15-photo src="${src}" alt="${tx(z.name)}" loading="lazy" decoding="async">`:''}</span>`;
}
function slotRows(label,slot,selected,editable){
 const rows=selected.length?selected:[null];
 return rows.map(z=>`<div class="m15-slot" data-slot="${slot}" data-piece="${tx(z?.id||'')}">
   <span class="m15-slot-symbol is-${slot}">${m15Icon(slot)}</span><b class="m15-slot-label">${label}</b>
   <div class="m15-slot-name"><strong>${tx(z?.name||'未选择')}</strong>
   ${z?`<small class="${z.why?'m15-unwear':'m15-wear'}"><i aria-hidden="true">${z.why?'!':'✓'}</i>${tx(z.why||('可穿'+(z.season?' · '+z.season:'')))}</small>`:'<small>从衣柜选择</small>'}</div>
   ${editable?`<div class="m15-slot-buttons">${slot!=='other'?ctrl(m15Icon(z?'swap':'plus')+(z?'更换':'选择'),'m15-pick',slot,'primary m15-change'):''}
   ${z?ctrl('移除','m15-remove',z.id,'m15-remove') :''}</div>`:''}</div>`).join('');
}
export function outfitEditorView({id,url,outfitEditor:e,canEdit}){
 const title=id?'编辑搭配':'新建搭配',back=id?'/outfits/'+encodeURIComponent(id)+outfitSource(url):outfitListOrigin(url)||outfitCreateGarmentOrigin(url)||'/outfits';
 const top=`<header class="m15-brand"><img class="m15-wordmark" src="/assets/decorations/m15-original-wordmark.webp" alt="小鲸成长屋"><span class="m15-brand-live">${asset('decorations/decoration-whale.svg')}<b>小鲸成长屋</b></span>${state.settings.demo!==false?'<i>M15</i>':''}${asset('decorations/decoration-cloud.svg','m15-cloud')}</header>
 <div class="m15-title">${ctrl(m15Icon('back')+'<span class="visuallyhidden">返回</span>','m15-back',back,'m15-back')}<h1>${title}</h1>${state.settings.demo!==false?'<small>演示数据</small>':''}</div>`;
 if(!e||id&&!e.prior)return top+`<div class="card empty"><h2>没找到这套搭配</h2><a class="btn tiny" href="/outfits">返回搭配收藏</a></div>`;
 const f=e.fields,z=editorPieces(e),bad=z.filter(x=>x.why).length,extras=z.some(x=>['onepiece','outer','headwear'].includes(x.slot)),moreLabel=z.filter(x=>['onepiece','outer','headwear'].includes(x.slot)).length;
 const other=z.filter(x=>x.slot==='other'),show=z.slice(0,6);
 const threePiece=show.length===3&&show.every((piece,i)=>piece.slot===['top','bottom','shoes'][i]);
 const knownSeason=f.season&&!seasons.includes(f.season)?[f.season]:[];
 const ready=bad?'有 '+bad+' 件不可穿':z.length?'当前可穿':'还没选择';
 return top+`<form data-form="outfit" id="m15-editor" data-id="${tx(id||'')}" ${e.historyReceipt?'data-m15-history-pending':''}>
  ${e.historyReceipt?'<section class="m15-status"><p role="status" data-m15-history-status>上次保存的搭配尚未确认。先核对，不会重复创建。</p>'+ctrl('核对上次保存','m15-history-check','','btn')+'</section>':''}
  <fieldset class="m15-fields" ${canEdit&&!e.historyReceipt?'':'disabled'}>
   <label class="m15-name"><span>搭配名称</span><input name="name" value="${tx(f.name)}" placeholder="给这套搭配起个名字" required maxlength="80"></label>
   <div class="m15-tags">
    <label class="m15-season">${asset('decorations/decoration-flower.svg')}<span class="visuallyhidden">适合季节</span><select name="season">${['',...seasons,...knownSeason].map(x=>`<option value="${tx(x)}"${x===f.season?' selected':''}>${tx(x||'季节不限')}</option>`).join('')}</select></label>
    ${ctrl(asset('decorations/decoration-sprout.svg')+'<span data-m15-scene-label>'+tx(f.scene||'添加场景')+'</span>','m15-scene','','m15-scene')}
    ${e.weatherRev!=null?'<small class="m15-weather">天气推荐来源将在保存时一起记录</small>':''}</div>
   <div data-m15-status role="status" class="m15-status" ${e.issue?'':'hidden'}>
    ${tx(e.issue||'')}${e.stale?ctrl('载入最新搭配','m15-review','','tiny'):''}${e.detachWeather?ctrl('不关联天气，继续编辑','m15-detach-weather','','tiny'):''}${e.undo?ctrl('撤销移除','m15-undo','','tiny'):''}</div>
   <section class="m15-tray" aria-label="搭配组合预览">
    <b class="m15-tray-tag ${bad?'is-warning':''}"><i aria-hidden="true">${bad?'!':z.length?'✓':'+'}</i>${ready}</b>
    ${show.length?`<div class="m15-pieces" data-count="${show.length}"${threePiece?' data-layout="classic"':''}>${show.map(p=>editorThumb(p)).join('')}</div>`:'<p class="m15-tray-empty">选好衣物，就能在这里预览搭配</p>'}
    ${z.length>show.length?`<small class="m15-more-count">另有 ${z.length-show.length} 件</small>`:''}
   </section>
   <h2 class="m15-slot-heading">${m15Icon('rays')}<span>从家中真实衣物选择</span>${m15Icon('rays')}</h2>
   <div class="m15-slots">${editorSlots.slice(0,3).map(([slot,label])=>slotRows(label,slot,z.filter(x=>x.slot===slot),canEdit)).join('')}</div>
   <details class="m15-section" data-m15-more ${e.more??extras?'open':''}>
    <summary>${m15Icon('outer')}<b>连体与外套</b><small>· ${moreLabel?moreLabel+' 件':'未选择'}</small><img class="m15-chevron" src="${A}icons/chevron-down.svg" alt=""></summary>
    <div class="m15-slots">${editorSlots.slice(3).map(([slot,label])=>slotRows(label,slot,z.filter(x=>x.slot===slot),canEdit)).join('')}</div>
   </details>
   ${other.length?`<div class="m15-extra"><small>以下是旧记录中的其他单品，不会自动移除。</small>${slotRows('其他','other',other,canEdit)}</div>`:''}
   <details class="m15-section" data-m15-notes ${e.notesOpen?'open':''}>
    <summary>${m15Icon('note')}<b>场景与备注</b><img class="m15-chevron" src="${A}icons/chevron-down.svg" alt=""></summary>
    <div class="m15-details"><label class="field">场景<input name="scene" value="${tx(f.scene)}" maxlength="60" placeholder="例如：户外散步"></label>
    <label class="field">备注<textarea name="notes" rows="2" maxlength="600" placeholder="可留空">${tx(f.notes)}</textarea></label></div>
   </details>
  </fieldset>
  ${canEdit?`<footer class="m15-bottom"><button class="btn primary" type="submit" value="save" ${e.historyReceipt?'disabled':''}>${m15Icon('save')}保存搭配</button><button class="btn m15-test" type="submit" value="try" ${e.historyReceipt?'disabled':''}>${m15Icon('hang')}保存后试穿</button></footer>`:'<p class="notice">当前角色只能查看，不能修改搭配。</p>'}
 </form>`;
}

export function outfitChooser(e,slot){
 const label=editorSlots.find(x=>x[0]===slot)?.[1];
 if(!label)return null;
 const selected=new Set(e.ids),rows=list('garments').filter(x=>outfitPieceForEditor(e,x)&&garmentSlot(x)===slot);
 const sorted=[...rows].sort((a,b)=>Number(canWear(b))-Number(canWear(a)));
 return {title:'选择'+label,body:`<label class="search m15-picker-search"><span class="visuallyhidden">搜索衣物</span><img class="icon" src="${A}icons/search.svg" alt=""><input type="search" data-m15-search maxlength="140" placeholder="搜索名称、尺码、颜色"></label>
 <p class="m15-picker-note">灰色衣物暂不可选，已保存的单品不会被自动移除。</p>
 <div class="m15-picker-stack">${sorted.map(g=>{
  const why=wearReason(g),here=selected.has(g.id),disabled=!!why||here;
  return `<button type="button" class="m15-pick-row" data-m15-match data-action="m15-select" data-value="${tx(g.id)}" ${disabled?'disabled':''}>
   ${editorThumb({...g,slot})}<span><b>${tx(g.name)}</b><small>${tx(why||(here?'当前已选':[g.size,g.season].filter(Boolean).join(' · ')||'可穿'))}</small></span><span aria-hidden="true">${here?'✓':disabled?'':'+'}</span></button>`;
 }).join('')}</div><p data-m15-no-match class="m15-picker-note" ${rows.length?'hidden':''}>${rows.length?'没有搜到这类衣物':'衣柜还没有这类衣物'}</p>
 ${!rows.some(canWear)?'<a class="btn" href="/wardrobe/items/new">去录入衣物</a>':''}`};
}
