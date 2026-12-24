import {assetBack,recordPhotoAssetBack,avatarAssetBack} from './asset-origin.mjs';
import {taskIntakeReturn,homePendingBack} from './task-origin.mjs';
import {localPhotoAccept} from './local-photo-input.mjs';
import {displaySetupMonth,setupNativeMonth,setupNativeDate,manualRecordDate} from './family-ui.mjs';
import {languages,feelings,preferenceTabs} from './preferences.mjs';
import {childProfile,childDimensions,measurementKeys} from './child-profile.mjs';
import {backfillQueues,linePayment,linkedBookPurchase,bookPurchaseCanReturn,recordRevision,priceGap,dateGap,purchaseInBackfillQueue,directBackfillEditReturn} from './price-backfill.mjs';
import {editionReading,lastBookReaction,filterReading,readingMoods,readingListReturn,readingSelection,readingSources,readingSourceKey,readingProgress,readingDateText,homeReadingChoices,physicalCopyReading,bookEditReadingReturn,bookSetReadingReturn,todayReadingReturn,readingEditionKey,readingEditionLabel,childReading,sameDayReadingOrdinals} from './book-history.mjs';
import {wearView} from './wear-ui.mjs';
import {outfitIds,outfitPieces,garmentSlot,tryOnOrigin,wearPath,outfitListOrigin,outfitSource} from './outfits.mjs';
import {aiSettingsHTML} from './garment-ai-settings.mjs';
import {cdnSettingsHTML} from './cdn.mjs';
import {editorThumb,m15Icon,outfitEditorView} from './outfit-editor.mjs';
import {captureTarget,captureSlot,captureURL,bookSlots,bookExtrasStatus,garmentSlots,garmentEditorURL,garmentEditDraftSource,isGarmentEditDraft} from './capture.mjs';
import {isoDate,ledgerCategories,ledgerQuery,comparePurchaseDate,withinPeriod,validRefund,transactionQuery,transactionParams,transactionPath,transactionReturn,purchaseTransactions,refundEventId,refundKey,purchaseLines,purchaseHas,purchaseItemAmount,purchaseUnallocated,purchaseKinds,purchaseTypes,moneyInput,refundHistory,refundIssue,refundedTotal,purchaseLineKey,refundBudget,purchaseDetailURL,purchaseEditorRefund,backfillPurchaseBack,backfillPurchaseURL,backfillOriginParams,backfillInventoryOriginParams,purchasedInventoryOriginParams,isCents,purchaseClaims,overviewTransactionsURL,overviewBackURL,overviewPurchaseOrigin,overviewPurchaseBack,overviewPurchaseURL,overviewPurchaseDetailURL,overviewAllocationAnchor,purchaseBookOrigin,purchaseGarmentOrigin,purchaseNewGarmentOrigin} from './ledger.mjs';
import {growthThemes,observationTypes,hasGrowthTheme,observationLabel,growthNode,growthNodeParams,growthNodeReturn,growthBack,growthEvidence,readingGrowthTheme,timelineFilters,timelinePath,timelineAnchor,timelineEvidenceParams,timelineGroups,growthTimelineReturn,growthTreeReturn,observationOutsideTimeline,observationChoices,observationTheme,observationThemeChoice,observationNodeFocus,sameDayObservationOrdinals} from './growth.mjs';
import {A,tx,list,one,state,day,pic,yuan,spend,draftLastSaved,demoCoverShowsTitle} from './store.mjs';
import {resolveModel,baseRevision} from './model-spec.mjs';
import {canPreview3D,linkedPreview} from './wardrobe.mjs';
import {stageControls} from './model-ui.mjs';
import {outfitAdvice,wardrobeAlerts,defaultThresholds,times,conditions,activeKinds,tomorrow} from './advice.mjs';
import {garmentSearchMatcher,garmentColorSwatch,garmentForChild,wardrobeQuery,garmentSort,canWear,wearReason,careStates,fitStates,categories,garmentFilters,tryOnWardrobe,tryOnSelection,tryOnWearable,swapTryOn,tryOnPicks,tryOnURL,wardrobeBays,garmentBay,wardrobeURL,wardrobePage,wardrobeOriginURL,garmentDetailOriginReturn,wardrobeDraftSource,tryOnDetailLink,tryOnDetailReturn,garmentDisposition,reminderWardrobeLink,reminderWardrobeBack,reminderGarmentLink,reminderGarmentBack,reminderPreferencesLink,reminderPreferencesBack,tryCabinetOrigin,tryCaptureOrigin} from './wardrobe.mjs';
import {candidates,compareBooks,compareBookChoices,compareBookSelection,compareBookRef,isbnKey,normText,ownedPicks,discoveryPicks,recommendationAge,referenceCents,catalogSourceLabel,bookMatchQuery,bookCheckQuery,checkBookGroups,nearbyBookTitles,matchCandidates,bookEvidenceURL,bookDraftShelf,bookDraftShelfBack,bookDraftShelfLink,bookDraftContinuationLink,bookDraftEvidenceURL,bookIntakeReturn,catalogIntakeOrigin,bookSetCheckContext,wishlistCheckContext,wishlistShelfScope,catalogWishlistMatch,catalogEvidenceContext,recommendationParams,recommendationReturnParams,recommendationShelfBack,recommendationWishlistBack,discoveryCompareParams,bookManagementCheckParams,bookReadingStates,bookInventoryStates,bookReading,bookInventory,managedBookQuery,bookPage,booksURL,shelfEntryReturn,shelfCheckContext,readingCoverOriginParams,groupBookRows,bookListOrigin,bookShelfReturn,shelfBookAnchor,bookDetailCompareOrigin,setMemberDetailOrigin} from './books.mjs';
export function childMeasurementDateField(value){
 if(!setupNativeDate())return `<input class="date-text-fallback" name="date" aria-label="测量日期" required type="text" pattern="[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])" maxlength="10" value="${tx(value)}" placeholder="YYYY-MM-DD" title="格式：年-月-日，例如 2026-06-01">`;
 return '<span class="m39-period-picker"><span data-m39-measure-date aria-hidden="true">'+tx(readingDateText(value))+'</span>'+icon('chevron-down')+
  '<input name="date" aria-label="测量日期" required type="date" value="'+tx(value)+'" max="'+day()+'"></span>';
}
export const icon=n=>`<img class="icon" src="${A}icons/${n}.svg" alt="">`;
const nativeDatePicker=(value,{name='',required=false,backfillLabel='',allowManual=false}={})=>allowManual&&!setupNativeDate()
 ?`<input class="date-text-fallback" type="text" name="${tx(name)}" value="${tx(value)}" pattern="[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])" maxlength="10" placeholder="YYYY-MM-DD" title="格式：年-月-日，例如 2026-06-01"${required?' required':''}${backfillLabel?' data-m37-date aria-label="'+tx(backfillLabel)+'"':''}>`
 :`<span class="native-date-picker"><span data-native-date aria-hidden="true">${tx(readingDateText(value))}</span>${icon('chevron-down')}<input type="date" value="${tx(value)}"${name?' name="'+tx(name)+'"':''}${required?' required':''}${backfillLabel?' data-m37-date aria-label="'+tx(backfillLabel)+'"':''}></span>`;
const nativeDateField=(label,name,value,options)=>`<label class="field">${tx(label)}${nativeDatePicker(value,{name,...options})}</label>`;
const nativeMonthField=(label,accessible,value)=>setupNativeMonth()
 ?`<label class="field">${tx(label)}<span class="native-month-picker"><span data-native-month aria-hidden="true">${value?tx(displaySetupMonth(value)):'请选择月份'}</span>${icon('chevron-down')}<input type="month" name="month" aria-label="${tx(accessible)}" value="${tx(value)}"></span></label>`
 :`<label class="field">${tx(label)}<input class="month-text-fallback" type="text" name="month" aria-label="${tx(accessible)}" value="${tx(value)}" pattern="[0-9]{4}-(0[1-9]|1[0-2])" maxlength="7" placeholder="YYYY-MM" title="格式：年-月，例如 2026-06"><small>格式：年-月</small></label>`;
const img=(p,name='',cls='')=>pic(p)?`<img loading="lazy" class="${cls}" src="${pic(p)}" alt="${tx(name)}" decoding="async">`:'';
const media=(p,cls='')=>img(A+p,'',cls);
const displayBookTitle=name=>{
 const title=String(name??'').trim();
 return title.startsWith('《')&&title.endsWith('》')?title:'《'+title+'》';
};
const sampleGarmentPhoto=src=>typeof src==='string'&&src.startsWith(A+'samples/garments/');
const arrow='<span class="arrow" aria-hidden="true">›</span>';
export const btn=(s,href,c='')=>`<a class="btn ${c}" href="${tx(href)}">${s}</a>`;
export const control=(s,action,data='',c='')=>`<button type="button" class="btn ${c}" data-action="${action}" data-value="${tx(data)}">${s}</button>`;
const card=(s,c='')=>`<section class="card ${c}">${s}</section>`;
const note=(s,to)=>to?`<a href="${tx(to)}" class="notice"><span class="grow">${s}</span>${arrow}</a>`:`<div class="notice">${s}</div>`;
const blank=(s,cta)=>card(`<div class="empty"><h2>${s}</h2>${cta??''}</div>`);
const item=(label,to,sub='',photo='',tail=arrow)=>`<a class="item" href="${tx(to)}">${photo?img(photo,'','cover'):''}<div class="grow"><h3>${tx(label)}</h3><small>${tx(sub)}</small></div>${tail}</a>`;
const plain=(title,k,href,subf)=>list(k).map(x=>item(x.name||x.title||x.date,href(x),subf?.(x)||'',x.photo)).join('')||blank(title);
const heading=(title,extra='')=>`<div class="line between titleline"><h1 class="heading">${title}</h1>${extra}</div>`;
const chip=(title,url,on)=>`<a class="chip${on?' on':''}" href="${tx(url)}">${tx(title)}</a>`;
const chips=(labels,current,q,key)=>`<div class="chips">${labels.map((n,i)=>chip(n,withQ(q,key,i?n:''),i?n===current:!current)).join('')}</div>`;
const withQ=(u,k,v)=>{let a=new URL(u);v?a.searchParams.set(k,v):a.searchParams.delete(k);return a.pathname+a.search;};
const touchSearch=(u,label,submitLabel,className,clearHref='',{value=u.searchParams.get('q')||'',placeholder=label,after=''}={})=>`<form data-form="search" role="search" class="search tap-search ${className}${clearHref?' tap-search-has-clear':''}"><button type="submit" aria-label="${tx(submitLabel)}">${icon('search')}</button><input type="search" aria-label="${tx(label)}" name="q" maxlength="140" placeholder="${tx(placeholder)}" value="${tx(value)}">${clearHref?`<a href="${tx(clearHref)}" aria-label="清除搜索词"><span aria-hidden="true">×</span></a>`:''}${after}</form>`;
const field=(label,name,value='',type='text',others='')=>`<label class="field">${label}<input name="${name}" type="${type}" value="${tx(value)}" ${others}></label>`;
const select=(label,name,vals,v='')=>`<label class="field">${label}<select name="${name}">${vals.map(x=>Array.isArray(x)?`<option value="${tx(x[0])}" ${String(v)===String(x[0])?'selected':''}>${tx(x[1])}</option>`:`<option ${v===x?'selected':''}>${tx(x)}</option>`).join('')}</select></label>`;
const area=(l,n,v='')=>`<label class="field">${l}<textarea name="${n}" rows="3">${tx(v)}</textarea></label>`;
const form=(mode,id,body,submit='保存')=>`<form class="stack" data-form="${mode}" data-id="${tx(id||'')}">${card(`<div class="fields">${body}</div>`)}<button class="btn primary" type="submit">${submit}</button></form>`;
const date=(l,n,v)=>field(l,n,v||day(),'date');
const cats=categories;
const themes=growthThemes;
const fit=fitStates;
const care=careStates;
const seasons=['春秋','夏季','秋冬','四季'];
const demo=()=>state.settings.demo!==false;
const pick=(arr,u,key)=>{const q=(u.searchParams.get('q')||'').trim().toLowerCase(),x=u.searchParams.get(key);return arr.filter(a=>(!x||x.toString()===a[key])&&(!q||[a.name,a.tag,a.author,a.isbn,a.size,a.category].some(s=>String(s??'').toLowerCase().includes(q))));};
const garmentURL=x=>'/wardrobe/items/'+x.id, bookURL=x=>(x.format==='set'?'/book-sets/':'/books/')+x.id;
const linkRows=(rows)=>rows.map(r=>item(...r)).join('');

function dataSettings(){
 const manual=!setupNativeDate();
 const dateField=(label,key)=>manual?'<label class="field">'+label+'<input class="m45-date-manual" type="text" name="'+key+'" placeholder="YYYY-MM-DD" maxlength="10" aria-label="'+label+'"></label>':'<label class="field">'+label+'<span class="m45-date-box"><span aria-hidden="true" data-m45-date-text="'+key+'">请选择日期</span>'+icon('chevron-down')+
  '<input type="date" name="'+key+'" aria-label="'+label+'"></span></label>';
 const band=(mark,title,subtitle,cls='')=>`<div class="data-band ${cls}"><i aria-hidden="true">${mark}</i><div><h2>${title}</h2><small>${subtitle}</small></div>${cls==='warm'?media('decorations/m45-export-recent-original.webp','m45-recent-art'):''}</div>`;
 return '<header class="m45-head"><a href="/settings" aria-label="返回设置">'+icon('back')+'</a><h1>数据导出与备份</h1>'+img(A+'decorations/m45-wordmark-original.webp','小鲸成长屋','m45-brand')+media('decorations/m45-export-shelf-original.webp','m45-shelf-art')+'</header>'+
 card(band('↓','导出家庭数据','将小屋记录保存为本地文件','m45-band-export')+
 `<form class="data-form" data-form="export-records" novalidate>
 <fieldset class="data-options"><legend class="visuallyhidden">导出格式</legend><span aria-hidden="true">导出格式</span><label><input type="radio" name="format" value="json" checked> JSON</label><label><input type="radio" name="format" value="csv"> CSV</label></fieldset>
 ${select('附加内容','assets',[['none','不附加'],['list','图片清单（JSON）'],['media','照片和记录（ZIP）']],'none')}
 <details class="data-range m45-export-range"><summary><span>日期范围</span><small><b data-m45-dates>全部时间</b>${icon('chevron-down')}</small></summary><div class="spread">${dateField('开始日期','from')}${dateField('结束日期','to')}</div><small>${manual?'日期格式：年-月-日，例如 2026-06-01。':''}限定日期时，不含没有日期的记录。</small><span id="m45-date-error" class="m45-date-error" role="alert" hidden></span></details>
 <p class="m45-scope" data-m45-scope>当前选项：全部时间 · JSON 记录，不含照片。</p><div class="m45-export-actions"><button type="submit" class="btn primary" aria-controls="m45-export-status">↓ 生成并下载</button><button type="button" data-action="m45-cancel" class="btn m45-cancel" aria-controls="m45-export-status" hidden>取消本次下载</button></div>
 <small>指定日期时，只导出所选记录关联的现有照片；不限日期时包含可导出的全部家庭照片。照片包内含原图与预览（最多 24 MiB、500 张）。文件含私密资料；不包含模型和账号，不能用于恢复整库。</small>
 </form>`,'data-card')+
 card(band('◷','最近导出','下载仅向当前小屋管理员提供','warm')+
 '<div class="m45-recent-result" data-m45-recent hidden><span class="m45-file-mark" aria-hidden="true"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M6 3h8l4 4v14H6zM14 3v5h4M10 12l-2 2 2 2m4-4 2 2-2 2"/></svg></span><span><strong data-m45-report-kind></strong><b>已生成</b><small data-m45-report-scope></small></span></div>'+
 '<p id="m45-export-status" data-export-status role="status" aria-live="polite">本页还没有导出。服务器不保留报告文件，也不生成共享链接。</p><button type="button" data-action="m45-repeat" class="btn tiny m45-repeat" hidden>使用上次选项重新生成</button>','data-card')+
 card(band('▤','最近备份与恢复','自动备份尚未配置','pink')+
 '<details class="data-range m45-restore"><summary>查看恢复流程</summary><div class="m45-restore-guide">'+media('decorations/m45-export-restore-original.webp','m45-restore-art')+'<ol><li>部署管理员在受保护的存储中创建数据库快照。</li><li>在隔离环境对当前保护快照和候选快照运行只读预检，核对版本、家庭范围、原图与已删除素材。</li><li>核对快照之后的删除记录及任务；无法确认时不要上线旧快照。当前应用没有一键恢复。</li></ol></div></details>','data-card');
}
function privacySettings({settingsIdentity,weatherForecastEnabled=false,catalogLookupAvailable=false}){
 const manage=settingsIdentity?.mode==='local'||settingsIdentity?.account?.role==='admin';
 const canRecord=manage||settingsIdentity?.account?.role==='editor';
 const optionalSources=[
  ...(weatherForecastEnabled?[['逐时天气 · Open-Meteo','点「查看逐时预报」才查询，只用选定城市的近似中心坐标和日期，不读取设备定位，也不发送照片或家庭记录。','天气条件','/weather']]:[]),
  ...(catalogLookupAvailable?[['馆外书目 · Open Library','主动查找馆外书目时只查询你提交的 ISBN，不发送封面照片、书架或共读记录。','馆外书目','/books/recommendations?mode=discover']]:[])
 ];
 const rows=[
  ['衣物照片识别','samples/garments/sample-garment-cardigan-blue-thumb.webp','衣物资料、版型和主色','录入识别会发送所选正背面及标签预览，建模只发送去背景的正背面。请避开人脸或个人信息。',canRecord?'录入衣物':'','/wardrobe/items/new'],
  ['图书照片识别','samples/books/sample-book-animal-friends-thumb.webp','匹配书目','不向外部识别服务发送封面或封底。扫码和买前查重的封面读字在设备上运行，不上传选中的照片。',canRecord?'扫码或手动录入':'','/books/new'],
  ['衣物 3D 生成','decorations/decoration-little-book.svg','增强纹理','开启图像生成后，会将抠图后的正背面分别交给所选服务处理。不会发送标签、宝宝模型或尺寸。','查看内置试穿','/try-on'],
  ['宝宝参考照片处理','decorations/decoration-whale.svg','个性化模型','不向外部模型供应商发送参考照片。内置试穿可不使用宝宝照片。','查看当前宝宝形象','/avatar']
 ];
 const mark=(k)=>icon(k);
 const link=(label,href,key)=>'<a href="'+href+'">'+mark(key)+'<span>'+label+'</span>'+mark('chevron-right')+'</a>';
 return '<header class="m44-head"><a href="/settings" aria-label="返回设置">'+mark('back')+'</a><h1>隐私与 AI 授权</h1>'+img(A+'decorations/m44-wordmark-original.webp','小鲸成长屋','m44-brand')+'</header>'+
 '<section class="m44-banner">'+media('decorations/m44-privacy-original.webp','m44-original-art')+
  '<span class="m44-banner-mark" aria-hidden="true">!</span><div><h2>正在核对外部增强</h2><p>默认在本地处理</p></div></section>'+
 '<section class="m44-grants" aria-label="用途授权">'+rows.map(([title,file,purpose,body,alternative,href])=>'<article class="m44-grant"><div class="m44-grant-head">'+media(file,'m44-cover')+'<div><h3>'+title+'</h3><small>'+mark('upload')+'发送：无</small><small>'+mark('info')+'用途：'+purpose+'</small></div><span class="m44-grant-state"><input type="checkbox" role="switch" disabled aria-label="'+title+'未启用，当前未接入"><small aria-hidden="true">未接入</small></span></div>'+
 '<details><summary>查看处理规则 '+mark('chevron-down')+'</summary><dl><dt>服务商</dt><dd>未配置</dd><dt>发送内容</dt><dd>'+body+'</dd><dt>服务商保留</dt><dd>未向这项用途的服务商发送资料。</dd></dl>'+(alternative?btn(alternative,href,'tiny m44-alternate'):'')+'</details></article>').join('')+'</section>'+
 (optionalSources.length?'<section class="m44-withdraw m44-optional-sources"><h2>已启用的外部查询</h2><p>以下不是 AI 照片处理，打开此页不会发起查询。</p>'+
  optionalSources.map(([title,body,label,href])=>'<details><summary>'+title+'</summary><p>'+body+'</p>'+(canRecord?btn(label,href,'tiny m44-alternate'):'')+'</details>').join('')+'</section>':'')+
  '<section class="m44-withdraw"><h2>撤回与已提交任务</h2><p>管理员可在设置中的「衣物建模 · 外部增强」分别关闭识图和图像生成。关闭后停止新的发送，已发出的图片无法撤回，留存时间由相应服务商决定。</p></section>'+
 '<section class="m44-actions" aria-label="资料与隐私说明">'+(manage?link('管理素材','/settings/assets?fromPrivacy=1','camera')+link('查看任务','/tasks?fromPrivacy=1','settings'):'')+
 link('账号和注销','/settings/account?fromPrivacy=1','observation')+'</section>'+btn('查看隐私说明','/help?article=privacy&from=privacy#privacy','primary m44-privacy-link')+
 '<footer class="m44-footer">'+media('decorations/m44-footer-books-original.webp','m44-footer-art')+
 '<p class="m44-foot">'+mark('info')+'<span>原图和缩小预览分别保存在小屋服务中，不是公开链接。'+(manage?'':' 全家素材清理由管理员处理。')+'</span></p></footer>';
}
const todayIcon=name=>'<svg aria-hidden="true" class="today-icon today-icon-'+name+'" viewBox="0 0 24 24" focusable="false" '+(name==='shirt'? 'fill="currentColor"':'fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"')+'>'+({
 shirt:'<path d="M8 4.6 4.1 6l-2 4.1L6 12l1.2-2v8.5h9.6V10l1.1 2 3.9-1.9-2-4.1-3.9-1.4a4.1 4.1 0 0 1-7.9 0Z"/><path fill="none" stroke="#fff0e4" stroke-width="1" stroke-linecap="round" d="M8.4 5.2c.8 1.4 2 2.2 3.6 2.2s2.8-.8 3.6-2.2"/>',
 bell:'<path d="M18 10a6 6 0 0 0-12 0c0 4-1.3 5.6-2 6.5h16c-.7-.9-2-2.5-2-6.5ZM10 20a2 2 0 0 0 4 0M11 3h2"/>'
}[name]||'')+'</svg>';
function currentLook(u,room=false){
 const child=state.settings.childId||'home',clothes=list('garments').filter(g=>garmentForChild(g,child));
 const garments=clothes.filter(g=>!garmentDisposition(g)),ready=garments.filter(room?canPreview3D:canWear);
 const date=day(),w=state.weather,dated=w?.date||w?.updated;
 const p=u.searchParams,choices=new Map(p.getAll('pick').map(x=>x.split(':')));
 const todayWeather=w&&dated===date?outfitAdvice(garments,{...w,space:w.space||'室外',minutes:w.minutes||60,activity:w.activity||'日常'},state.settings,Object.fromEntries(choices)):null;
 const onePiece=ready.some(g=>g.category==='连体衣')&&!['上装','下装'].every(k=>ready.some(g=>g.category===k));
 const use=room?categories:[...(onePiece?['连体衣']:['上装','下装']),'外套','鞋袜','袜子','帽子'];
 const {getGarment,getOutfit}=tryOnWardrobe(garments,id=>one('outfits',id),child);
 const source=room&&(p.has('outfitId')||p.has('garmentId'))?tryOnSelection(p,getGarment,getOutfit,false,canPreview3D):null;
 if(source){
  choices.clear();
  if(!source.incompatible)for(const g of source.selection)choices.set(g.category,g.id);
 }
 const slots=use.flatMap(category=>{
  const available=ready.filter(g=>g.category===category);
  if(!available.length)return [];
  const defaultOn=(onePiece?category==='连体衣':['上装','下装'].includes(category))||category==='鞋袜'||(!['其他','连体衣'].includes(category)&&!ready.some(g=>['上装','下装','连体衣','鞋袜'].includes(g.category)));
  const weatherItem=todayWeather?.rows.find(r=>r.category===category)?.item;
  const suggested=todayWeather?(room?available.find(g=>g.id===weatherItem?.id):weatherItem):(defaultOn?available.find(canWear):null);
  const pick=choices.get(category);
  const item=source||choices.has(category)?available.find(g=>g.id===pick):suggested;
  return [{category,item,available}];
 });
 const rows=slots.filter(r=>r.item);
 const models=rows.map(({item})=>resolveModel(item).model).filter(Boolean);
 const label=!room&&!slots.length?'3D 示例':models.length<rows.length?'仅展示有 3D 版型的单品':'拖动旋转';
 const avatar=`<today-avatar data-models="${tx(JSON.stringify(models))}" data-example="${!room&&!slots.length}" data-label="${label}"><small role="status">正在加载 3D…</small></today-avatar>`;
 const styleRows=rows.map(({item:g})=>`<a href="${garmentURL(g)}" class="today-garment" data-garment-id="${tx(g.id)}" aria-label="${tx(g.name)}">${img(g.photo,'')||`<span>${tx(g.name)}</span>`}</a>`).join('');
 return {child,clothes,garments,date,w,dated,choices,todayWeather,slots,rows,models,label,avatar,styleRows,source,getGarment,getOutfit};
}
function today({url:u,canEdit=true}){
 const {child,clothes,garments,date,w,dated,todayWeather,slots,avatar,styleRows}=currentLook(u);
 const books=list('books'),when=dated===date?'手填':dated>date?'计划':'历史';
 const formerClothes=clothes.length!==garments.length||list('garments',{archive:true}).some(g=>garmentForChild(g,child));
 const {ready:readable,latest,counts}=homeReadingChoices(books,list('reading'),{childId:state.settings.childId,asOf:date});
 const book=latest||readable.values().next().value,reads=counts.get(book?.id)||0;
 const pending=wardrobeAlerts(garments,state.settings,list('reminders'),date).filter(x=>x.state==='pending');
 const summary=spend(list('purchases'),'month');
 const itemIds=k=>new Set(pending.filter(x=>x.kind===k).flatMap(x=>x.items.map(g=>g.id)));
 const laundryIds=itemIds('laundry'),size=itemIds('size').size,stock=pending.filter(x=>x.kind==='stock').length;
 const laundry=garments.filter(g=>laundryIds.has(g.id));
 const reminders=['待洗','晾晒'].flatMap(care=>{
  const rows=laundry.filter(g=>g.care===care);
  const groups=new Set(rows.map(g=>g.category));
  return rows.length?[[rows.length,'件'+(groups.size===1?rows[0].category:'衣物')+(care==='晾晒'?'正在晾晒':care)]]:[];
 });
 if(size)reminders.push([size,'件尺码待确认']);
 if(stock)reminders.push([stock,'类库存待核对']);
 const reminderText=reminders.length?reminders.map(([count,label])=>count+' '+label).join(' · '):'暂无待处理提醒';
 const reminderCopy=reminders.length?reminders.map(([count,label])=>'<strong>'+count+'</strong> '+tx(label)).join(' · '):tx(reminderText);
 const drafts=canEdit?list('drafts').length:0;
 const hasTemp=w&&w.temp!=null&&w.temp!==''&&Number.isFinite(Number(w.temp));
 const isRain=hasTemp&&['light','heavy'].includes(w.rain);
 const rainText=hasTemp&&w.rain!=='unknown'?conditions.find(([value])=>value===w.rain)?.[1]:null;
 const weatherMark=`<svg aria-hidden="true" data-weather-mark="${isRain?'rain':'temperature'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${isRain?'<path d="M2 13a10 10 0 1 1 20 0H2Zm10 0v5a2 2 0 0 0 4 0M12 3V2"/>':'<path d="M10 15.3V5a2 2 0 0 1 4 0v10.3a4 4 0 1 1-4 0ZM12 10v7"/> '}</svg>`;
 const weatherChip=hasTemp?`<span class="today-weather-copy"><strong>${w.city?tx(w.city)+' · ':''}${tx(w.temp)}℃</strong><small>${when} · ${rainText||'降雨未确认'}</small></span>`:'设置天气';
 const header=`<div class="today-title"><h1>今天，也在好好长大。<span aria-hidden="true">♥</span></h1>${btn(weatherMark+weatherChip,'/weather','tiny today-weather')}</div>`;
 const illustrated=demo();
 const intro=illustrated?'samples/scenes/sample-hero-toddler.webp':'backgrounds/bg-nursery-room-mobile.webp';
 const hero=`<div class="today-hero${illustrated?'':' today-hero-room'}"><img src="${A+intro}" alt="${illustrated?'演示场景中的卡通女孩':'小屋插画'}" width="${illustrated?941:480}" height="${illustrated?586:360}">
 ${avatar}
 ${canEdit?'<details class="today-add"><summary>'+icon('camera')+' 拍照录入</summary><div>'+btn('拍衣物','/wardrobe/items/new','tiny')+btn('拍图书','/books/new','tiny')+'</div></details>':''}</div>`;
 const outfitSource=todayWeather?'按今天手填天气选搭':dated&&dated!==date?'未用旧天气 · 手工搭配':'从可穿衣物选搭';
 const tryParams=new URLSearchParams({from:'today'});
 for(const {category,item} of slots)tryParams.append('pick',category+':'+(item?.id||''));
 const styleBlock=card(`<div class="today-card-label"><h2>${todayIcon('shirt')}今日穿搭</h2>${note(outfitSource,'/weather')}</div>
 ${slots.length?`<div class="today-strip"><div class="today-items">${styleRows||'未选择单品'}</div>${btn('更换穿搭','/try-on?'+tryParams,'primary tiny today-look')}</div>`:
  `<div class="today-empty"><p>${garments.length?'没有合身可穿的衣物':formerClothes?'目前没有在用衣物':'还没录入衣物'}</p>${btn(garments.length?'查看衣柜':canEdit?'拍照录入':'查看衣柜',!garments.length&&canEdit?'/wardrobe/items/new':'/wardrobe','tiny')}</div>`}
 ${todayWeather?.missing.length?note('还缺：'+tx(todayWeather.missing.join('、')),'/wardrobe/items'):''}`,'today-card today-clothes');
 const originalDemoCover=book?.demo===true&&book.id==='demo-animal-friends'&&book.photo===A+'samples/books/sample-book-animal-friends-thumb.webp';
 const readingCover=originalDemoCover?A+'samples/books/sample-book-animal-friends-today-original.webp':book?.photo;
 const reading=card(`<div class="today-reading${originalDemoCover?' today-reading-design-cover':''}" id="today-reading">
 ${book&&pic(readingCover)?`<a href="${bookURL(book)}" class="today-book-img">${img(readingCover,book.name,'cover')}</a>`:media('decorations/decoration-little-book.svg','today-book-img')}
 <div class="today-book-copy"><h2>${icon('book-open')} 今晚一起读</h2>${book?`<a href="${bookURL(book)}">${tx(displayBookTitle(book.name))}</a>`:books.length?'<p>暂时没有可推荐的单册</p>':'<p>书架还没有图书</p>'}
 <small>${reads?`已共读 <b>${reads}</b> 次`:book?'还没有这本书的共读记录':books.length?'可去书架查看现有藏书':'放进第一本想共读的书'}</small></div>
 ${canEdit&&book?btn('记录共读','/reading-logs/new?'+new URLSearchParams({bookId:book.id,fromToday:'1'}),'tiny today-read-btn'):
   canEdit&&!books.length?btn('录入一本书','/books/new','tiny today-read-btn'):btn('去书架','/bookshelf','tiny today-read-btn')}</div>`,'today-card');
 return header+hero+`<div class="today-below">${styleBlock}${reading}<a class="today-remind" href="${reminders.length?'/reminders?status=open':'/reminders'}" aria-label="${tx('查看衣柜提醒：'+reminderText)}">${todayIcon('bell')} <span class="today-reminder-copy">${reminderCopy}</span> <b aria-hidden="true">›</b></a>${canEdit?`<section class="today-secondary"><a class="today-spend" href="/spending">本月净投入 <strong>${yuan(summary.net)}</strong> <b aria-hidden="true">›</b></a><details id="today-pending" data-home-pending ${drafts?'':'hidden'}${u.hash==='#today-pending'?' open':''}><summary data-home-count>${drafts?'录入待办 '+drafts+' 项':''}</summary><a data-home-drafts href="/drafts?fromToday=pending">草稿 ${drafts} 份</a><a data-home-jobs href="/tasks?fromToday=pending">查看素材任务</a></details></section>`:''}</div>`;
}
const wardrobeGlyph=(name)=>{
 const strokes={
  hang:'<path d="M8 5 4 7l-2 5 5 2 1-2v8h8v-8l1 2 5-2-2-5-4-2a4 4 0 0 1-8 0Z"/>',
  fold:'<path d="M7 3h10l2 17h-5l-2-11-2 11H5L7 3Zm0 3h10"/>',
  shoe:'<path d="M7 3h5v10l6 3a3 3 0 0 1-1 5H7a3 3 0 0 1-3-3v-2l3-3V3Zm0 3h5"/>',
  accessory:'<path d="M4 13h16a2 2 0 0 1 0 4H4a2 2 0 0 1 0-4Zm2-1V9a6 6 0 1 1 12 0v3m-8 5v4h4v-4"/>',
  wash:'<path d="M3 9h18l-2 10H5L3 9Zm1 4h16M9 9l2 10m4-10-2 10M7 9l4-5m6 5-4-5"/>',
  hanger:'<path d="M10 7a2 2 0 1 1 4 0l-2 2v2M12 11 3 17a1 1 0 0 0 1 2h16a1 1 0 0 0 1-2l-9-6Z"/>',
  list:'<path d="M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1"/>'
 };
 return `<svg viewBox="0 0 24 24" class="m08-glyph" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round" stroke-linejoin="round">${strokes[name]}</svg>`;
};
const garmentRowId=id=>'wardrobe-row-'+encodeURIComponent(id);
export function closetHeader(u){
 return `<header class="apphead m08-head"><a class="m08-logo" href="/today" aria-label="小鲸成长屋，返回今日小屋">${img(A+'decorations/m08-wordmark-original.webp','')}</a><h1 class="m08-original-title">${media('decorations/m08-original-title.webp','m08-title-wordmark')}<span>宝贝的衣柜</span></h1><a href="${tx(wardrobeURL('/wardrobe/items',u.searchParams))}" class="iconbtn" aria-label="衣物列表">${wardrobeGlyph('list')}</a></header>`;
}
const shelfPhoto=g=>{
 const bay=garmentBay(g),src=pic(g.photo),label=tx(g.category||'衣物');
 const sample=sampleGarmentPhoto(src);
 return `<span class="m08-thumb${src?' has-image'+(sample?' m08-sample-prop':' m08-neutral-photo'):''}">${src?`<img src="${src}" alt="" loading="lazy" decoding="async" data-closet-photo>`:''}<span class="m08-fallback" aria-hidden="true">${wardrobeGlyph(bay.id)}<small>${label}</small></span></span>`;
};
const cabinetDrawerFront='<svg class="m08-drawer-front" viewBox="48 348 384 82" aria-hidden="true" focusable="false"><image href="'+A+'furniture/furniture-wardrobe-mobile.webp" width="480" height="480"/></svg>';
function closet({url:u,canEdit}){
 const p=u.searchParams,{f,bay,matches:gs,wearable,wash}=wardrobeQuery(list('garments'),p);
 const listURL=wardrobeURL('/wardrobe/items',p);
 const here=wardrobeURL('/wardrobe',p),tryRoom=here==='/wardrobe'?'/try-on':'/try-on?'+new URLSearchParams({tryCabinet:here});
 const seasonIcons=['spring','summer','winter'];
 const seasonLinks=[['','全部'],['春秋','春秋'],['夏季','夏季'],['秋冬','冬季'],['四季','四季']].map(([value,label],i)=>
  `<a href="${tx(wardrobeURL('/wardrobe',p,{season:value,...(f.season===value?{}:{page:''})}))}" class="chip" ${f.season===value?'aria-current="true"':''}>${i&&i<=3?media('decorations/m08-'+seasonIcons[i-1]+'-original.webp'):''}${label}</a>`).join('');
 const visible=wardrobeBays.filter(b=>!bay||bay===b.id).filter(b=>!f.category||b.id===garmentBay({category:f.category}).id);
 const searchCabinet=`<details class="m08-find" ${f.q?'open':''}><summary aria-label="查找衣物">${icon('search')}</summary><form data-form="m08-find" role="search"><input type="search" name="q" maxlength="140" aria-label="搜索衣物名称或尺码" placeholder="名称或尺码" value="${tx(f.q)}"><button type="submit" class="btn tiny">查找</button>${f.q?btn('清除关键词',wardrobeURL('/wardrobe',p,{q:'',page:''}),'tiny'):''}</form></details>`;

 const hanger=`<svg class="m08-hanger" viewBox="0 0 100 34" aria-hidden="true"><path d="M44 8a6 6 0 1 1 9 5q-3 2-3 7" fill="none" stroke="#60442f" stroke-width="2.6" stroke-linecap="round"/><path d="M45 19Q49 15 55 19L97 31Q99 35 93 34L50 25 6 34Q1 34 4 30Z" fill="#e5b073" stroke="#84502c" stroke-width="1.6"/><path d="M7 30 48 19 55 20 93 30" fill="none" stroke="#ffe1a9" stroke-width="2"/></svg>`;
 const clips=`<svg class="m08-hanger" viewBox="0 0 100 34" aria-hidden="true"><path d="M44 8a6 6 0 1 1 9 5q-3 2-3 7" fill="none" stroke="#60442f" stroke-width="2.6"/><rect x="3" y="18" width="94" height="6" rx="3" fill="#dca565" stroke="#805337"/><path d="M15 19v14m70-14v14" stroke="#725340" stroke-width="7"/></svg>`;
 const rooms=visible.map(b=>{
  const hook=b.id==='hang'?hanger:b.id==='fold'?clips:'';
  const rows=gs.filter(g=>garmentBay(g).id===b.id);
  if(b.id==='accessory'&&!rows.length&&!bay&&!f.category)return '';
  const more=wardrobeURL('/wardrobe/items',p,{bay:b.id,page:''});
  return `<section class="m08-bay bay-${b.id}" data-bay="${b.id}" aria-label="${b.name}">
   <a class="m08-bay-label" href="${tx(more)}">${wardrobeGlyph(b.id)}<span>${b.name} <b>${rows.length}</b></span></a>
   <div class="m08-bay-content">${rows.length?`<div class="m08-rack">${rows.slice(0,b.limit).map(g=>`<a id="${tx(garmentRowId(g.id))}" class="m08-garment" data-garment-id="${tx(g.id)}" aria-label="${tx(g.name)}" href="${tx(wardrobeOriginURL(garmentURL(g),p,{from:'cabinet',side:''}))}">${hook}${shelfPhoto(g)}</a>`).join('')}</div>`:'<p class="m08-empty-bay">这一格还空着</p>'}
   ${b.id==='shoe'?cabinetDrawerFront:''}
   ${rows.length>b.limit?`<a class="m08-more" href="${tx(more)}">还有 ${rows.length-b.limit} 件 ›</a>`:''}</div>
  </section>`;
 }).join('');
 const focused=Boolean(bay||p.get('wearable')==='1'||garmentFilters.some(k=>f[k]));
 const metric=(tone,key,label,count,glyph,overrides)=>{
  const props=`class="m08-stat ${tone}" data-wardrobe-count="${key}"`;
  const content=media('decorations/m08-'+(glyph==='wash'?'wash-stat':'wear-stat')+'-original.webp','m08-metric-art')+`<span>${label} <b>${count}</b> 件</span>`;
  return count?`<a ${props} href="${tx(wardrobeURL('/wardrobe/items',p,{...overrides,page:''}))}">${content}</a>`:`<div ${props}>${content}</div>`;
 };
 return `<div class="m08-counts">
 ${metric('clean','wear','合身可穿',wearable,'hang',{wearable:'1'})}${metric('wash','wash','待洗',wash,'wash',{care:'待洗'})}</div>
 <div class="m08-tools"><div class="m08-periods" aria-label="按季节筛选">${seasonLinks}</div>${searchCabinet}</div>
 ${focused?`<div class="m08-active"><span>当前：${[f.q,f.category,f.season,f.fit,f.care,f.size,p.get('wearable')==='1'?'在用可穿':'',bay?wardrobeBays.find(b=>b.id===bay).name:''].filter(Boolean).map(tx).join(' · ')||'自定义排序'}</span><a href="/wardrobe">清空筛选</a></div>`:''}
 ${gs.length?`<div class="m08-cabinet">${media('decorations/m08-vine-original.webp','m08-vine')}${media('decorations/m08-rabbit-original.webp','m08-plush')}${rooms}<a class="m08-all" href="${tx(listURL)}">${wardrobeGlyph('hanger')} 查看全部 ›</a></div>`:
 `<section class="m08-blank">${media('ui/ui-state-empty-wardrobe.svg')}<h2>${focused?'没有符合条件的衣物':'衣柜里还没有衣服'}</h2>${focused?btn('清空筛选','/wardrobe','tiny'):''}</section>`}
 <div class="m08-actions">${canEdit?btn(icon('camera')+' 拍照录入',wardrobeOriginURL('/wardrobe/items/new',p,{from:'cabinet'}),'primary'):''}${btn(wardrobeGlyph('hanger')+' 去试穿',tryRoom,'danger')}</div>
 ${(list('garments',{archive:true}).some(g=>!g.demo)||list('garments').some(g=>!g.demo&&garmentDisposition(g)))?btn('查看衣物收藏箱','/archive?'+new URLSearchParams({type:'garments',wardrobeScope:packArchiveWardrobe(p)}),'tiny m08-retired'):''}
 ${demo()?'<p class="caption m08-demo">演示数据</p>':''}`;
}
export function garmentListHeader(){
 return `<header class="apphead m09-head">${media('decorations/prop-pothos-thumb.webp','m09-plant')}<a href="/today">${media('decorations/decoration-whale.svg')}<span class="m09-wordmark">小鲸成长屋</span></a>${media('decorations/decoration-little-book.svg','m09-book')}</header>`;
}
function garmentList({url:u,canEdit}){
 const p=u.searchParams,all=list('garments'),alertId=p.get('alert');
 const scoped=alertId?wardrobeAlerts(all,state.settings,list('reminders'),day()).find(x=>x.id===alertId):null;
 const alertIds=alertId?new Set(scoped?.items.map(x=>x.id)||[]):null;
 const {f,bay,matches:gs,wearable,wash}=wardrobeQuery(alertIds?all.filter(g=>alertIds.has(g.id)):all,p);
 const multi=canEdit&&p.get('batch')==='1';
 const {page,last,items}=wardrobePage(gs,p),path='/wardrobe/items';
 const back=alertId?reminderWardrobeBack(p):wardrobeURL('/wardrobe',p,{page:page>1?page:''}),clear=path+(multi?'?batch=1':'');
 const lists=[['类别','category',cats],['季节','season',seasons],['合身','fit',fit],['洗护','care',care],['尺码','size',[...new Set(list('garments').map(x=>x.size).filter(Boolean))].sort()]];
 const active=garmentFilters.filter(k=>f[k]&&k!=='q'&&k!=='sort');
 const mark=k=>'<span class="m09-mark m09-mark-'+k+'" aria-hidden="true"></span>';
 const categoryIcon={上装:'top',下装:'trousers',连体衣:'onesie',外套:'coat',鞋袜:'socks',袜子:'socks',帽子:'hat'};
 const toggle=(k,value,label)=>chip(f[k]===value?label+' ×':label,wardrobeURL(path,p,{[k]:f[k]===value?'':value,page:''}),f[k]===value);
 const gsList=items.map(x=>{
  const badge=(v,c,i)=>v?`<span class="m09-pill ${c}">${i?mark(i):''}${tx(v)}</span>`:'';
  const shot=shelfPhoto(x),body=`${shot}<div class="grow"><h3>${tx(x.name)}</h3><div class="m09-tags">${badge(x.category,'category',categoryIcon[x.category]||'hanger')}${badge(x.season,'season','sun')}${badge(x.size&&'尺码 '+x.size,'size')}</div>
  <div class="m09-tags">${badge(x.fit,x.fit==='合身'?'good':'fit','top')}${badge(x.care,x.care==='待洗'?'wash':'care',({可穿:'check',待洗:'laundry',晾晒:'drying',收纳:'archive'})[x.care])}</div></div>`;
  if(!multi)return `<a id="${tx(garmentRowId(x.id))}" class="item m09-row" href="${tx(wardrobeOriginURL(garmentURL(x),p,{from:'list',page:page>1?page:'',side:''}))}">${body}${arrow}</a>`;
  return `<label class="item batch-item m09-row"><input type="checkbox" name="selected" value="${tx(x.id)}" aria-label="选择 ${tx(x.name)}${x.size?'，尺码 '+tx(x.size):''}">${body}</label>`;
 }).join('');
 const filters=`<div class="m09-searchrow">${touchSearch(u,'搜索名称、尺码','搜索衣物','m09-search',!multi&&p.get('q')?wardrobeURL(path,p,{q:'',page:''}):'')}<details id="m09-filters"><summary class="btn tiny">${mark('filter')} 筛选</summary>
 <form class="panel fields m09-filters" data-form="garment-filter">
 ${lists.map(([l,k,opts])=>select(l,k,[['','全部'],...opts],f[k])).join('')}
 ${select('排序','sort',garmentSort,f.sort||'latest')}
 <div class="actions">${btn('清空筛选',clear,'tiny')}<button class="btn primary tiny" type="submit">应用筛选</button></div>
 </form></details></div>`;
 const pager=last>1?`<div class="m08-pager" aria-label="衣物列表分页">${page>1?btn('上一页',wardrobeURL(path,p,{page:page-1}),'tiny'):'<span></span>'}<span>第 ${page} / ${last} 页</span>${page<last?btn('下一页',wardrobeURL(path,p,{page:page+1}),'tiny'):'<span></span>'}</div>`:'';
 const toolbar=`<section class="m09-batch-inline" aria-label="批量辅助操作">
 <div class="m09-more"><button class="btn tiny" type="submit" data-batch-quick value="fit" disabled>${mark('ruler')} 复查尺码</button>${control(mark('sliders')+' 更多筛选','m09-filters','','tiny')}</div>
 <details id="m09-batch-more"><summary>其他批量操作</summary><div class="m09-batch-options">${control('全选本页','batch-select','','tiny')}
 ${select('操作','operation',[['可穿','设为可穿'],['待洗','设为待洗'],['晾晒','设为晾晒'],['收纳','设为收纳'],['fit','复查尺码'],['archive','归档']])}<button class="btn tiny" type="submit" data-batch-quick disabled>应用</button></div></details>
 </section><div class="m09-dock"><div class="m09-quick"><button class="btn primary" type="submit" data-batch-quick value="可穿" disabled>${mark('check')} 设为可穿</button><button class="btn danger" type="submit" data-batch-quick value="待洗" disabled>${mark('laundry')} 设为待洗</button><button class="btn" type="submit" data-batch-quick value="收纳" disabled>${mark('archive')} 收纳</button></div>
 ${state.settings.demo!==false?'<small class="m09-demo">M09 · 演示数据</small>':''}</div>`;
 return `<div class="m09-title"><a class="btn tiny" href="${tx(back)}" aria-label="${alertId?'返回提醒中心':'返回衣柜'}">‹</a><h1>衣物管理</h1>${canEdit?btn(multi?'完成':'多选',wardrobeURL(path,p,{batch:multi?'':'1'}),'primary tiny'):'<span></span>'}</div>`+filters+
 (alertId?`<div class="notice m19-scope" data-alert-scope><span>${scoped?'提醒范围：'+tx(scoped.title):'这个提醒已解决或不再适用。'}</span>${btn('看全部衣物',clear,'tiny')}</div>`:'')+
 `<div class="m09-scope"><div class="chips">${bay?chip(wardrobeBays.find(b=>b.id===bay).name+' ×',wardrobeURL(path,p,{bay:'',page:''}),true):''}${p.get('wearable')==='1'?chip('在用可穿 ×',wardrobeURL(path,p,{wearable:'',page:''}),true):''}${active.filter(k=>!['fit','care'].includes(k)).map(k=>chip(f[k]+' ×',wardrobeURL(path,p,{[k]:'',page:''}),true)).join('')}${toggle('fit',f.fit||'合身',f.fit||'合身')}${toggle('care',f.care||'可穿',f.care||'可穿')}</div>${multi?'<b data-count aria-live="polite">已选 0 件</b>':''}</div>`+
 `<a class="notice m09-note" href="${tx(back)}" aria-label="${alertId?'返回提醒中心':'返回实体衣柜'}；找到 ${gs.length} 件，可穿 ${wearable} 件，待洗 ${wash} 件"><span>ⓘ 洗护与合身状态分别管理。</span>${media('decorations/m09-care-whale-original.webp')}</a>`+
 (gs.length?(multi?`<form data-form="garment-batch" class="stack">${gsList}${pager}${toolbar}</form>`:gsList+pager):blank('没有符合条件的衣物',btn('清空筛选',clear,'tiny')))+
 (!multi&&canEdit?btn(icon('camera')+' 拍照录入',wardrobeOriginURL('/wardrobe/items/new',p,{from:'list',page:page>1?page:''}),'primary'):'');
}

export function garmentCaptureHeader(){
 return `<header class="apphead m10-head"><a href="/today">${img(A+'decorations/m10-wordmark-original.webp','小鲸成长屋')}</a></header>`;
}
const captureIcon=n=>`<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${({
 camera:'<rect x="2" y="6" width="20" height="15" rx="3"/><path d="m6 6 2-3h7l2 3"/><circle cx="12" cy="13" r="4"/>',
 album:'<rect x="2" y="3" width="20" height="18" rx="3"/><path d="m3 17 5-5 4 4 4-4 5 5"/><circle cx="7" cy="8" r="1"/>',
 scan:'<path d="M8 3H4v5m12-5h4v5M4 16v5h4m12-5v5h-4"/>',
 tag:'<path d="m3 13 10-10h6a2 2 0 0 1 2 2v6L11 21a1 1 0 0 1-1.4 0L3 14a1 1 0 0 1 0-1Z"/><circle cx="16.5" cy="7.5" r="1.1"/><path d="m7 13 4 4"/>',
 book:'<path d="M4 6c4-2 6-2 8 0 2-2 4-2 8 0v13c-4-2-6-2-8 0-2-2-4-2-8 0Z"/><path d="M12 6v13"/>',
 barcode:'<path d="M3 4v16m4-13v10m4-10v10m4-10v10m3-10v10m3-13v16"/>',
 pencil:'<path d="M4 20l1-5L17 3l4 4L9 19l-5 1Zm10-14 4 4"/>',
 shirt:'<path d="M8 3 4 5l-2 7 4 2 1-3v10h10V11l1 3 4-2-2-7-4-2a4 4 0 0 1-8 0Z"/>'
 })[n]}</svg>`;
export function captureFrame(slot,src,status='',error=false,revert='',persisted=false){
 const title=slot==='label'?'拍清尺码和洗护标签':'平铺拍摄，整件入镜';
 const visual=src&&/^blob:/.test(src)?`<img src="${tx(src)}" alt="当前录入照片">`:img(src,'已保存照片');
 const notice=`<span class="m10-photo-state${error?' is-error':persisted?' is-saved':''}" role="status"${status?'':' hidden'}>${persisted&&!error?'<span class="m10-saved-check" aria-hidden="true">✓</span>':''}${tx(status)}</span>`;
 if(visual)return `<div class="m10-selected-media">${visual}</div><div class="m10-selected-tools">${notice}${control('放大查看','m10-zoom',slot,'tiny m10-zoom')}</div>`+
  (revert?'<div class="m10-revert">'+control('撤回这张新照片','m10-revert-photo',slot,'tiny')+'<small>'+tx(revert)+'</small></div>':'');
 return `<div class="m10-frame-empty">${captureIcon(slot==='label'?'tag':'shirt')}<h2>${title}</h2><small>${slot==='photo'?'先拍正面，背面可稍后补拍':'请使用同一件衣服'}</small></div>`+notice;
}
function wardrobeIntakeReturn(params){
 const from=params.getAll('from');
 if(!from.length)return tryCaptureOrigin(params);
 if(from.length!==1||!['cabinet','list'].includes(from[0]))return '';
 return wardrobeURL(from[0]==='cabinet'?'/wardrobe':'/wardrobe/items',params,{batch:''});
}
function garmentCapture({url:u,canEdit}){
 const p=u.searchParams,scope=captureTarget(p,'garments',one),row=scope.row,slot=captureSlot(p,'garments'),shelf=wardrobeDraftSource(p);
 const shelfReturn=scope.mode==='draft'&&p.get('editor')!=='1'&&shelf,taskBack=scope.mode==='edit'?'':taskIntakeReturn(p);
 const back=scope.mode==='edit'?wardrobeOriginURL(garmentURL(row)+'/edit',p):
  scope.mode==='draft'?(p.get('editor')==='1'?garmentEditorURL(false,row.id,p):wardrobeIntakeReturn(p)||taskBack||m52DraftBack(shelf,row.id&&shelf?row.id:'')):
  shelf?m52DraftBack(shelf):wardrobeIntakeReturn(p)||taskBack||wardrobeURL('/wardrobe/items',p,{batch:''});
 if(!canEdit)return heading('录入一件衣服')+blank('只读成员不能新增或补拍衣物',btn('回衣物列表',wardrobeURL('/wardrobe/items',p,{batch:''}),'tiny capture-return'));
 if(scope.mode==='missing')return heading('录入一件衣服')+blank('这件衣物或草稿已不存在',scope.existing?btn('返回已有衣物补拍',captureURL(p,{update:scope.existing.id,slot}),'primary'):btn(shelf?'回草稿箱':'回衣物列表',back,'tiny capture-return'));
 const steps=garmentSlots.map(([k,n],i)=>`<button type="button" class="chip${slot===k?' on':''}${row?.[k]?' filled':''}" data-action="capture-slot" data-value="${k}" data-step="${i+1}" data-slot-label="${n}" aria-label="${n}，${row?.[k]?'照片已保存':'未选照片'}" aria-pressed="${slot===k}"><span data-step-mark aria-hidden="true">${row?.[k]?'✓':i+1}</span>${n}</button>`).join('');
 const shortcut=(k,label,n)=>`<button type="button" class="m10-photo-shortcut${row?.[k]?' filled':''}" data-action="capture-slot" data-value="${k}" data-photo-shortcut>${captureIcon(n)}<span>${label}</span><small class="m10-check">照片已保存</small></button>`;
 return `<div class="m10-title"><a class="btn m10-back tiny" href="${tx(back)}" ${shelfReturn?'data-garment-draft-return':''} aria-label="${shelf&&scope.mode!=='edit'&&p.get('editor')!=='1'?'返回草稿箱':taskBack?'返回任务中心':back.startsWith('/try-on?')?'返回试穿':'返回'}">‹</a><h1>${scope.mode==='edit'?'给衣物补拍':'录入一件衣服'}</h1>
 ${scope.mode==='edit'?'<span></span>':control('存草稿','capture-save','garments','m10-save tiny')}</div>
 <div class="m10-steps" aria-label="拍摄面">${steps}</div>
 <div id="photo-frame" class="photo-frame m10-frame" data-capture="garments">${captureFrame(slot,row?.[slot],row?.[slot]?garmentSlots.find(([k])=>k===slot)[1]+'已保存':'',false,'',!!row?.[slot])}</div>
 <div class="m10-shortcuts">${shortcut('back','补拍背面 · 可稍后','shirt')}${shortcut('label','拍摄标签','tag')}</div>
 <div class="m10-tips">${media('decorations/m10-capture-whale-original.webp')}<div><span class="m10-tip"><i aria-hidden="true">✓</i><span>平铺拍摄，整件入镜</span></span><span class="m10-tip"><i aria-hidden="true">✓</i><span>三张照片请保持同一件衣服</span></span></div></div>
 <div class="m10-sources"><label class="btn primary">${captureIcon('camera')} 拍照<input class="visuallyhidden" type="file" aria-label="拍照" accept="${localPhotoAccept}" capture="environment" data-photo></label>
 <label class="btn">${captureIcon('album')} 从相册选择<input class="visuallyhidden" type="file" aria-label="从相册选择" accept="${localPhotoAccept}" data-photo></label></div>
   ${scope.mode==='edit'?'':'<div class="m10-auto"><label><input type="checkbox" data-auto-build checked disabled>拍好后自动生成 3D</label><small data-intake-disclosure>正在检查识图设置…</small><b data-auto-status role="status"></b></div>'}
  ${control(captureIcon('scan')+(scope.mode==='edit'||p.get('editor')==='1'?' 保存补拍':' 开始核对照片'),'capture-review','garments','primary m10-next')}
 ${scope.mode==='edit'||scope.mode==='draft'&&p.get('editor')==='1'?btn('返回衣物编辑 ›',back,'m10-manual'):control('手动录入 ›','capture-manual','garments','m10-manual')}
 <p class="m10-status" role="status" data-m10-status></p>
   <p class="m10-privacy"><span>ⓘ ${scope.mode==='edit'?'补拍会更新衣物照片。':'草稿暂存照片。确认 3D 入库后使用透明图，清理未被共用的拍摄原图。'}</span>${state.settings.demo!==false?'<small>M10 · 演示数据</small>':''}</p>`;
}
const bookSlotPrompt={photo:'拍清书名与封面，保持完整入镜',copyrightPhoto:'拍清版权、版次及 ISBN',tocPhoto:'请拍清目录文字',boxPhoto:'拍清套装外盒名称和册数'};
export function bookCaptureWordsControls(title){
 return title?'<span>暂用书名：'+tx(title)+'</span>'+control('清除书名','m21-clear-cover-text','','tiny'):
  control('读封面文字（本机）','m21-read-cover-text','','tiny')+'<small>首次加载约 16 MB 识别资料，不上传照片。</small>';
}
export function bookCaptureFrame(slot,src,status='',error=false,demoScene=false,revert=''){
 const visual=src&&/^blob:/.test(src)?`<img src="${tx(src)}" alt="当前录入照片">`:img(src,'已保存照片');
 const prompt=`<div class="m21-frame-label">${captureIcon('camera')} ${bookSlotPrompt[slot]||bookSlotPrompt.photo}</div>`;
 const notice=`<span role="status" class="m21-photo-status${error?' is-error':''}"${status?'':' hidden'}>${tx(status)}</span>`;
 if(visual)return `<div class="m21-selected-media${slot==='photo'?' is-cover':''}">${visual}</div><div class="m21-selected-tools"><div>${prompt}${notice}</div>${control('放大查看','m21-zoom',slot,'tiny m21-zoom')}</div>`+
  (revert?'<div class="m21-revert">'+control('撤回这张新照片','m21-revert-photo',slot,'tiny')+'<small>'+tx(revert)+'</small></div>':'');
 return (demoScene&&slot==='photo'?img(A+'samples/books/sample-book-capture-scene.webp','封面拍摄示例，不会保存'):`<div class="m21-no-photo">${captureIcon('book')}<strong>${tx(bookSlots.find(([k])=>k===slot)?.[1]||'封面')}</strong><small>拍照或从相册选一张</small></div>`)+
  `<div class="m21-framing${demoScene&&slot==='photo'?' already-framed':''}" aria-hidden="true"></div>${prompt}${notice}`;
}
function bookCapture({url:u,canEdit}){
 const scope=captureTarget(u.searchParams,'books',one),row=scope.row,slot=captureSlot(u.searchParams,'books'),shelf=bookDraftShelf(u.searchParams);
 const sourceShelf=scope.mode==='missing'?'':bookIntakeReturn(u.searchParams)||taskIntakeReturn(u.searchParams);
 if(!canEdit)return heading('录入一本书')+blank('只读成员不能录入',btn('回书架',sourceShelf||'/bookshelf','tiny capture-return'));
 if(scope.mode==='missing')return heading('录入一本书')+blank('这份草稿已不存在',btn('回草稿箱',bookDraftShelfBack(shelf),'tiny capture-return'));
 const wish=wishlistCheckContext(u.searchParams),fromWish=!shelf&&row?.wishlistId&&wish?.id===row.wishlistId;
 const fromCatalog=!shelf&&catalogDraftBack(u.searchParams,row);
 const extrasStatus=bookExtrasStatus(row||{});
 const slotButton=(k,l)=>`<button class="btn tiny${slot===k?' on':''}${row?.[k]?' filled':''}" type="button" data-action="capture-slot" data-value="${k}" data-slot-label="${l}" aria-label="${l}，${row?.[k]?'照片已保存':'未选照片'}" aria-pressed="${slot===k}">${l}<span data-book-dot aria-hidden="true">${row?.[k]?' ✓':''}</span></button>`;
 return `<header class="m21-title"><a class="m21-back" href="${shelf?bookDraftShelfBack(shelf,row?.id):row?(fromWish||fromCatalog)?bookDraftContinuationLink(pathForDraft(row.id,'review'),u.searchParams,row):tx(sourceShelf||'/drafts'):tx(sourceShelf||'/bookshelf')}" ${shelf&&row?'data-book-draft-return':''} aria-label="${shelf?'返回草稿箱':sourceShelf?.startsWith('/bookshelf')?'返回书架':sourceShelf?.startsWith('/tasks')?'返回任务中心':sourceShelf?'返回图书管理':'返回'}">${icon('chevron-right')}</a><h1>录入一本书</h1>
 <a class="m21-brand" href="/today">${img(A+'decorations/m21-wordmark-original.webp','小鲸成长屋')}</a>
 ${control('存草稿','capture-save','books','m21-save tiny')}</header>
 <div class="m21-demo">${demo()?'<small>M21 · 演示数据</small>':''}</div>
 <div class="m21-tabs" aria-label="选择录入方式">
 <button type="button" class="btn${slot==='photo'?' on':''}${row?.photo?' filled':''}" data-action="capture-slot" data-value="photo" data-slot-label="拍封面" aria-label="拍封面，${row?.photo?'照片已保存':'未选照片'}" aria-pressed="${slot==='photo'}">${captureIcon('camera')} 拍封面<span data-book-dot aria-hidden="true">${row?.photo?' ✓':''}</span></button>
 ${control(captureIcon('barcode')+' 扫ISBN','capture-slot','isbn')}
 ${control(captureIcon('pencil')+' 手动输入','capture-manual','books')}</div>
 <div id="photo-frame" class="m21-frame" data-capture="books" data-book-demo="${demo()}">${bookCaptureFrame(slot,row?.[slot],row?.[slot]?'已保存':'',false,demo())}</div>
 <details class="m21-more"${slot==='photo'?'':' open'}><summary>${media('icons/book-set.svg')}<span><b>补充资料 · 选填</b><small>版权页、目录、套装外盒，无需上传整本书。</small><small class="m21-extra-status" data-m21-extra-status role="status"${extrasStatus?'':' hidden'}>${tx(extrasStatus)}</small></span></summary><div class="m21-slots">${bookSlots.slice(1).map(([k,l])=>slotButton(k,l)).join('')}</div></details>
 <div class="m21-sources"><label class="btn">${captureIcon('camera')} 拍照<input class="visuallyhidden" type="file" aria-label="拍照" accept="${localPhotoAccept}" capture="environment" data-photo></label>
 <label class="btn">${captureIcon('album')} 从相册选<input class="visuallyhidden" type="file" aria-label="从相册选" accept="${localPhotoAccept}" data-photo></label></div>
 ${control(captureIcon('scan')+' 查找书目 <span aria-hidden="true">→</span>','capture-review','books','primary m21-next')}
 <button class="btn m21-photo-job" type="button" data-action="capture-book-photo-check" hidden>存草稿并核对照片</button>
 <p class="m21-tip">ⓘ 无 ISBN 也能手动录入</p>
 <p class="m21-status" data-m10-status role="status"></p>
 <div class="m21-cover-text" data-m21-cover-words hidden></div>
 <p class="m21-private">封面和补充照片仅在保存时存入小屋。可扫 ISBN 或手动录入。选择新封面后也可在设备上尝试读字；文字仅作书名候选。</p>`;
}

const editorGlyph=(kind)=>`<svg class="m11-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${({
 info:'<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2M8 10h8m-8 5h6"/>',
 category:'<path d="M10 7a2 2 0 1 1 2 2v2L3 17a1 1 0 0 0 1 2h16a1 1 0 0 0 1-2l-9-6"/>',
 color:'<path d="M12 22a10 10 0 1 1 10-10c0 2-2 2.7-4 2.7s-3 1-2 2.7c1 2-1 4.6-4 4.6Z"/><path d="M8 8h.1m5-3h.1m4 3h.1m-12 5h.1"/>',
 ruler:'<path d="m3 15 12-12 6 6L9 21zM7 11l2 2m1-5 2 2m1-5 2 2"/>',
 stem:'<path d="M12 21v-8C8 7 4 6 2 7c0 5 5 9 10 8C11 8 15 3 21 3c0 6-3 11-9 11"/>',
 cloth:'<path d="m12 3 9 5-9 5-9-5zM3 13l9 5 9-5M3 18l9 5 9-5"/>',
 cart:'<path d="M2 3h3l3 12h11l2-9H6m3 13h.1m9 0h.1"/><circle cx="9" cy="20" r="1"/><circle cx="18" cy="20" r="1"/>',
 album:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m3 16 5-5 3 3 4-4 6 6m-13-9h.1"/>',
 cube:'<path d="M12 2 3 7v10l9 5 9-5V7zM3 7l9 5 9-5m-9 5v10"/>'
})[kind]||''}</svg>`;
function garmentEdit({id,url:u,canEdit,editor}){
 const inventory=u.pathname.startsWith('/wardrobe/items/'),item=inventory?one('garments',id):one('drafts',id),p=u.searchParams;
 const editDraft=inventory?garmentEditDraftSource(p,id):null;
 const shelf=!inventory||editDraft?wardrobeDraftSource(p):'';
 const e=inventory||item?.kind==='garments'?item:null;
 const savedRecord=!inventory&&one('garments',id);
 if(!canEdit)return heading('确认这件衣服')+blank('只读成员不能修改衣物',btn('回衣物列表',wardrobeURL('/wardrobe/items',p,{batch:''}),'tiny capture-return'));
 if(!e||savedRecord)return heading('确认这件衣服')+blank(savedRecord?'这份草稿已入库':'这件衣物或草稿已不存在',savedRecord?btn('打开已有衣物',garmentEditorURL(true,id,p),'tiny capture-return'):shelf?btn('回草稿箱',m52DraftBack(shelf),'tiny capture-return'):btn('回衣物列表',wardrobeURL('/wardrobe/items',p,{batch:''}),'tiny capture-return'));
 const purchased=list('purchases').find(x=>purchaseHas(x,'garments',id));
 const row={...e,...editor?.values};
 const side=p.get('side')==='back'?'back':'';
 const back=shelf?m52DraftBack(shelf,!inventory?id:isGarmentEditDraft(one('drafts',editDraft),id)?editDraft:''):
  inventory?wardrobeOriginURL(garmentURL(e),p,{side}):wardrobeIntakeReturn(p)||taskIntakeReturn(p)||'/drafts';
 const cameraURL=slot=>captureURL(p,{[inventory?'update':'draftId']:e.id,slot,editor:true});
 const photo=(k,n)=>{
  const src=img(e[k],n),stock=typeof e[k]==='string'&&e[k].startsWith(A+'samples/garments/'),capture=tx(cameraURL(k)),retake=`<a class="m11-retake" data-editor-retake href="${capture}" aria-label="补拍${n}">补拍${n}</a>`;
  return src?`<div class="m11-shot"><button class="m11-photo${stock?' m11-stock-photo':''}" type="button" data-action="m11-zoom" data-value="${k}" aria-label="查看${n}">${src}</button><div class="m11-shot-actions"><small>${n}</small>${retake}</div></div>`:
   `<div class="m11-shot"><a class="m11-photo" data-editor-retake href="${capture}" aria-label="补拍${n}"><span>${captureIcon('camera')}补拍${n}</span><small>${n}</small></a></div>`;
 };
 const neutral=(label,name,options,value,empty='待确认')=>select(label,name,[['',empty],...options,...(value&&!options.includes(value)?[[value,value+'（原值）']]:[])],value||'');
 const line=(glyph,input,extra='')=>`<div class="m11-row ${extra}">${editorGlyph(glyph)}${input}</div>`;
 const section=(title,sub,glyph,body,open=false,anchor='')=>`<details class="m11-fold"${anchor?' id="'+anchor+'"':''} ${open?'open':''}><summary>${editorGlyph(glyph)}<span>${title}${sub?` <small>· ${tx(sub)}</small>`:''}</span>${icon('chevron-down')}</summary><div class="m11-section">${body}</div></details>`;
 const measurements=['lengthCm','chestCm','sleeveCm'];
 const linked=purchased?[linePayment(purchased,'garments',id,yuan),purchased.date||'日期待补'].join(' · '):row.price!=null?'价格备注 '+yuan(row.price)+' · 未计账':'尚未记账，衣物可以先确认入库。';
 const purchasePanel=`<p>${tx(linked)}</p>${purchased?'':field('价格备注（元，不计入账本）','cost',row.price==null?'':row.price/100,'number','min="0" step="0.01"')}`
  +`<button class="btn tiny m11-secondary" type="submit" value="purchase">${purchased?'保存后编辑原购买记录':'保存后添加购买记录'}</button>`;
 const fitLabel=row.fit||'待复查',careLabel=row.care||'洗护待确认';
 const swatch=garmentColorSwatch(row.color);
 return `<header class="m11-title"><a class="m11-back" href="${tx(back)}" ${shelf?'data-garment-draft-return':''} aria-label="${shelf?'返回草稿箱':'返回'}">‹</a><h1>确认这件衣服</h1><button class="btn m11-draft tiny" type="submit" value="draft" form="m11-editor" formnovalidate>存草稿</button></header>
  <form id="m11-editor" class="m11-form" data-form="garment" data-id="${tx(e.id)}" data-rev="${tx(editor?.revision??e._rev??0)}">
  ${!inventory&&['photo','back','label'].some(k=>e[k]?.startsWith?.('/api/media/'))?`<section class="card stack" data-intake-panel hidden><strong data-intake-status role="status"></strong><div data-intake-stage hidden></div><small data-intake-warning></small><button type="button" class="btn tiny" data-intake-run hidden>识别并生成 3D</button></section>`:''}
 <section class="m11-hero"><div class="m11-pair">${photo('photo','正面')}${photo('back','背面')}</div><label class="m11-name">${media('decorations/m11-name-whale-original.webp')}<input name="name" aria-label="名称" value="${tx(row.name)}" maxlength="120" required placeholder="给衣服起个名字"></label></section>
 <div class="m11-editor-status" role="status" aria-live="polite" ${editor?.stale||editor?.saved||editor?.resumedHistory?'':'hidden'}>
 ${editor?.stale?`<span>${tx(editor.review?'已载入最新记录，保留了你的修改。请核对后再保存。':'这件衣物或草稿有更新。本次输入仍保留，请先核对最新记录。')}</span>${editor.review?'':control('载入最新并保留输入','m11-review','','tiny')}`:editor?.resumedHistory?'<span>已恢复本页未保存的输入，尚未改动衣柜记录。</span>':'<span>已载入暂存的草稿，尚未改动衣柜记录。</span>'}
 </div>
 ${!inventory&&e.copiedFromGarment?'<p class="m11-caption">这是下一件衣物的草稿。只沿用了基本资料，照片、洗护、购买和历史都没有复制；确认后才入库。</p>':''}
  ${section('基本信息','','info',
 line('category',neutral('类别','category',cats,row.category,'待分类'))+
 line('color','<label class="field">颜色<span class="m11-color-value"><span data-m11-color aria-hidden="true"'+(swatch?' style="--m11-color:'+swatch+'"':' hidden')+'></span><input name="color" type="text" value="'+tx(row.color)+'" placeholder="可留空"></span></label>','m11-color')+
 line('ruler',field('尺码','size',row.size,'text','placeholder="可留空"'))+
 line('stem',neutral('季节','season',seasons,row.season))+
 line('cloth',field('材质','material',row.material,'text','placeholder="未知，可留空"')+`<span class="m11-unconfirmed"${String(row.material||'').trim()?' hidden':''}>待确认</span>`,'m11-material')+
 `<details class="m11-fit" id="m11-wear-check"${['#m11-wear-check','#m11-basic-check'].includes(u.hash)?' open':''}><summary>${captureIcon('shirt')}<span>合身与洗护摘要</span><b data-m11-fit>${tx(fitLabel+' · '+careLabel)}</b>${media('decorations/m11-laundry-original.webp','m11-laundry-art')}${icon('chevron-down')}</summary><div class="m11-fit-inputs">${neutral('合身','fit',fit,row.fit,'合身待确认')}${neutral('洗护状态','care',care,row.care,'洗护待确认')}${neutral('厚薄','weight',['薄','适中','厚'],row.weight)}</div></details>`,true,'m11-basic-check')}
 ${section('实测尺寸',measurements.some(k=>row[k]!=null&&row[k]!=='')?'已填写':'选填','ruler',measurements.map((k,i)=>field(['衣长（厘米）','胸宽（厘米）','袖长（厘米）'][i],k,row[k]??'','number','min="1" max="200" step="0.1"')).join(''))}
 ${section('购买信息',purchased?linePayment(purchased,'garments',id,yuan):'价格未知','cart',purchasePanel)}
 ${section('照片与图案','','album',field('图案','pattern',row.pattern)+area('备注','notes',row.notes)+`<div class="actions"><a class="btn tiny m11-secondary" data-editor-retake href="${tx(cameraURL(e.photo&&!e.back?'back':'photo'))}">补拍正背面或标签</a><a class="btn tiny" data-editor-retake href="${tx(cameraURL('label'))}">${e.label?'查看或更换标签':'补拍标签'}</a>${typeof e.label==='string'&&e.label.startsWith('/api/media/')?control('本机读尺码','m11-read-label','','tiny m11-secondary m11-label-trigger'):''}</div>`)}
   <label class="m11-next" ${inventory?'':'hidden'}>${editorGlyph('cube')}<span>保存后生成 3D 贴图</span><input type="checkbox" name="configure" ${editor?.configure?'checked':''} ${inventory&&editor?.canGenerate?'':'disabled'}></label>
   ${inventory?'<small data-ai-disclosure>需要正背面原图。若已开启外部增强，会发送抠图后的衣物图片。</small>':''}
 <button class="btn primary m11-confirm" type="submit" value="confirm"><span aria-hidden="true">✓</span>确认保存</button>
   <p class="m11-caption">${inventory?'生成后可在后台任务预览并确认启用。':'确认后才会加入衣柜。'}${demo()?' · M11 演示数据':''}</p></form>`;
}
export const m52DraftSource=wardrobeDraftSource;
const m52DraftAnchor=id=>'draft-row-'+encodeURIComponent(id);
export const m52DraftBack=(scope,id='')=>{
 const p=new URLSearchParams();
 if(scope==='garment'||scope==='today-garment')p.set('type','garment');
 if(scope==='today-garment'||scope==='today-all')p.set('fromToday','pending');
 return '/drafts'+(p.size?'?'+p:'')+(id?'#'+m52DraftAnchor(id):'');
};
function garmentReminderReturn(u){
 const origin=reminderGarmentBack(u.searchParams);
 if(!origin)return '';
 const target=new URL(origin,u.origin),status=target.searchParams.get('status'),type=target.searchParams.get('type');
 const stillListed=wardrobeAlerts(list('garments'),state.settings,list('reminders'),day()).some(alert=>
  target.hash==='#m19-related-'+alert.id&&alert.items.length&&(!status||status===(alert.state==='pending'?'open':alert.state))&&(!type||type===alert.kind));
 return target.pathname+target.search+(stillListed?target.hash:'');
}
function garmentDetail({id,url:u,canEdit,canExport}){
 const p=u.searchParams,source=p.get('from'),back=p.get('side')==='back',g=one('garments',id);
 const rowAnchor=g&&['list','cabinet'].includes(source)?'#'+garmentRowId(g.id):'';
 const outfitId=source==='outfit'?p.get('outfitId'):'';
 const fromOutfit=outfitId&&outfitIds(one('outfits',outfitId)).includes(id)?'/outfits/'+encodeURIComponent(outfitId)+outfitSource(u):'';
 const archivedRow=source==='archive'||canEdit&&p.has('fromPurchaseItem')?list('garments',{archive:true}).find(row=>row.id===id):null;
 const fromTryOn=tryOnDetailReturn(p,id),fromReminder=garmentReminderReturn(u);
 const draftScope=canEdit?m52DraftSource(p):'';
 const fromAssets=canExport?assetBack(p):'',fromBackfill=canEdit&&g?backfillInventoryReturn(u,'garments',id):'';
 const fromPurchase=canEdit&&(g||archivedRow)?purchaseInventoryContext(u,'garments',id):null;
 const home=fromAssets||fromPurchase?.href||fromBackfill||(draftScope?m52DraftBack(draftScope):source==='archive'?archiveBack(p,g||archivedRow,'garments'):fromOutfit||fromTryOn||fromReminder||taskIntakeReturn(p)||wardrobeURL(source==='list'?'/wardrobe/items':'/wardrobe',p)+rowAnchor);
 const glyph=editorGlyph;
 const path=g?garmentURL(g):'',encoded=encodeURIComponent(id);
 const title=`<div class="m12-brand">${img(A+'decorations/m12-original-wordmark.webp','小鲸成长屋','m12-wordmark')}<span class="m12-brand-live">${media('decorations/decoration-whale.svg')} 小鲸成长屋</span>${demo()?'<small>M12</small>':''}</div><header class="m12-title"><a href="${tx(home)}"${draftScope&&!fromAssets&&!fromBackfill&&!fromPurchase?' data-m52-return':''} aria-label="${fromAssets?'返回照片与模型资产':fromPurchase?'返回购买详情':fromBackfill?'返回待补记录':draftScope?'返回草稿箱':fromOutfit?'返回搭配详情':fromTryOn?'返回原试穿':fromReminder?'返回提醒中心':source==='archive'?'返回收藏箱':'返回衣柜列表'}">${icon('back')}</a><h1>衣物详情</h1>${g&&canEdit?btn('编辑',wardrobeOriginURL(path+'/edit',p),'tiny'):''}</header>`;
 if(!g&&(source==='archive'||fromPurchase)){
  const a=archivedRow;
  if(a){
   const filters=archiveFilters(p),archiveDetail=(rear)=>{
    const q=fromPurchase&&!fromAssets?new URLSearchParams(new URL(fromPurchase.href,u.origin).search):new URLSearchParams({from:'archive',...Object.fromEntries(filters)});
    if(rear)q.set('side','back');
    if(fromAssets)q.set('assetFrom',fromAssets);
    else if(fromPurchase)q.set('fromPurchaseItem',fromPurchase.id);
    return '/wardrobe/items/'+encoded+'?'+q;
   };
   const side=back?'背面':'正面',phase=back?a.back:a.photo;
   const archivePhoto=img(phase,a.name+' · '+side,'m48-detail-photo');
   const archiveZoom=archivePhoto?'<button class="m12-photo-zoom m48-photo-zoom" type="button" aria-label="放大'+side+'照片" data-action="m12-zoom" data-value="'+(back?'back':'photo')+'" disabled>'+archivePhoto+'</button>':'';
   const gallery='<div class="m12-toggle m48-archive-photo-tabs" aria-label="查看衣物照片"><a href="'+tx(archiveDetail(false))+'" '+(!back?'aria-current="true"':'')+'>正面</a><a href="'+tx(archiveDetail(true))+'" '+(back?'aria-current="true"':'')+'>背面</a></div>'+
    archiveZoom+'<p class="m48-photo-empty"'+(archivePhoto?' hidden role="status"':'')+'>'+(archivePhoto?side+'照片暂时无法显示':'没有可查看的'+side+'照片')+'</p>';
   const details=[a.category||'未分类',archiveReason(a,'garments'),a.size&&'尺码 '+a.size,a.fit,a.care].filter(Boolean);
   let archiveOrigin=new URLSearchParams({garmentId:a.id,...Object.fromEntries(filters)});
   const purchaseOrigin=fromPurchase&&!fromAssets&&new URL(fromPurchase.href,u.origin).searchParams;
   if(purchaseOrigin){
    purchaseOrigin.set('fromPurchaseItem',fromPurchase.id);
    const canonical=new URLSearchParams({garmentId:a.id,receiptScope:String(purchaseOrigin),...(back?{side:'back'}:{})});
    if(canonical.toString().length<=3600)archiveOrigin=canonical;
   }
   const memories=wearPath({garment:a.id,archiveScope:String(archiveOrigin)});
   return title+card('<h2>'+tx(a.name)+'</h2><p>已归档 · '+tx(details.join(' · '))+'</p>'+gallery+
    '<div class="actions">'+btn('查看穿着记录',memories,'tiny')+btn(fromAssets?'返回照片与模型资产':fromPurchase?'返回购买详情':'返回收藏箱',home,'tiny')+'</div>','m48-read-only');
  }
 }
 if(!g){
  const archived=list('garments',{archive:true}).some(x=>x.id===id);
  return title+blank(archived?'这件衣物已归档':'衣物不存在或无法查看',btn(archived?'去收藏箱':'回衣柜',archived?'/archive':home));
 }
 const detail=rear=>{
  if(fromAssets)return path+'?'+new URLSearchParams({assetFrom:fromAssets,...(rear?{side:'back'}:{})});
  if(fromPurchase||fromBackfill){
   const q=fromPurchase?new URLSearchParams(new URL(fromPurchase.href,u.origin).search):backfillInventoryParams(u);
   if(fromPurchase)q.set('fromPurchaseItem',fromPurchase.id);
   if(rear)q.set('side','back');
   return path+'?'+q;
  }
  if(draftScope){
   const editDraft=garmentEditDraftSource(p,id);
   return path+'?'+new URLSearchParams({from:'drafts',draftType:draftScope,...(editDraft?{draftEdit:editDraft}:{}),...(rear?{side:'back'}:{})});
  }
  return wardrobeOriginURL(path,p,{side:rear?'back':''});
 };
 const retake=captureURL(p,{update:id,slot:back?'back':'photo'});
 const selected=back?g.back:g.photo,side=back?'背面':'正面';
 const purchase=list('purchases').find(x=>purchaseHas(x,'garments',id));
 const logs=list('wear').filter(x=>x.garmentIds?.includes(id)),outfits=list('outfits').filter(x=>x.garmentIds?.includes(id));
 const model=resolveModel(g).model,ready=model&&g.modelVersion;
 const modelLink=new URL(wardrobeOriginURL(path+'/model',p),u.origin);
 modelLink.searchParams.set('mode',g.modelVersion?'view':'configure');
 const picture=img(selected,g.name+' · '+side);
 const noPhoto=message=>`${icon('camera')}<small>${message}</small>${canEdit?btn('补拍'+side,retake,'tiny'):''}`;
 const photo=picture?`<button class="m12-photo-zoom" type="button" aria-label="放大${side}照片" data-action="m12-zoom" data-value="${back?'back':'photo'}" disabled>${picture}</button><div class="m12-no-photo" hidden>${noPhoto(side+'照片暂不可用')}</div>`:
  `<div class="m12-no-photo">${noPhoto('暂无'+side+'照片')}</div>`;
 const metrics=`<div class="m12-metrics"><span>${glyph('ruler')}尺码 ${tx(g.size||'待补')}</span><i>·</i>${canEdit?control(captureIcon('shirt')+tx(g.fit||'待复查'),'fit-check',id,'m12-fit-btn'):`<span>${captureIcon('shirt')}${tx(g.fit||'待复查')}</span>`}<i>·</i><span>${glyph('stem')}${tx(g.season||'待确认')}</span></div>`;
 const nextCare=g.care==='可穿'?'待洗':g.care==='待洗'?'晾晒':g.care==='晾晒'?'可穿':'可穿';
 const garmentPriceContext=new URLSearchParams({purchaseGarmentId:id});
 const purchaseSource=source==='list'||source==='cabinet'||fromReminder||draftScope?source:'';
 if(purchaseSource||back)garmentPriceContext.set('purchaseGarmentList',new URL(wardrobeOriginURL(path,p,{from:purchaseSource,side:back?'back':''}),u.origin).searchParams);
 const linked=purchase?(fromPurchase?.id===purchase.id?fromPurchase.href:purchaseDetailURL(purchase.id,garmentPriceContext)):'/spending/purchases/new?'+new URLSearchParams({garmentId:id,...Object.fromEntries(garmentPriceContext)});
 const itemAmount=purchase?purchaseItemAmount(purchase,'garments',id):null;
 const paidAmount=n=>'¥'+(n/100).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
 const payment=purchase?linePayment(purchase,'garments',id,paidAmount):g.price!=null?yuan(g.price)+' · 未计账':'未记账';
 const paidDate=purchase?.date;
 const dateText=isoDate(paidDate)?(paidDate.slice(0,4)===day().slice(0,4)?paidDate.slice(5,7)+'月'+paidDate.slice(8)+'日':readingDateText(paidDate)):'';
 const needsEntry=!purchase&&canEdit;
 const cost=`<span class="m12-payment">${purchase&&!purchase.gift&&isCents(itemAmount)?'实付 ':''}<strong>${tx(payment)}</strong>${dateText?` · <time datetime="${tx(paidDate)}">${tx(dateText)}</time>`:paidDate?' · 日期待核对':''}${needsEntry?'<small class="m12-price-entry">登记</small>':''}</span>`;
 const purchaseRow=purchase||canEdit?`<a class="m12-row m12-purchase" href="${tx(linked)}"${needsEntry?' aria-label="登记「'+tx(g.name)+'」的购买，尚未记账"':''}>${glyph('cart')}<b>购买摘要</b>${cost}</a>`:`<div class="m12-row m12-purchase">${glyph('cart')}<b>购买摘要</b>${cost}</div>`;
 const row=(art,name,href,num)=>`<a class="m12-row" href="${tx(href)}">${art}<b>${name}</b><span class="m12-num">${num}</span>${arrow}</a>`;
 const categorized=!!garmentSlot(g),reason=[!categorized?'类别待确认':'',wearReason(g)].filter(Boolean).join(' · ');
 const tryActions=g.lifecycle&&g.lifecycle!=='在用'?
  garmentDisposition(g)?btn('在收藏箱查看','/archive?type=garments&reason='+garmentDisposition(g)+'#'+archiveRowId('garments',id),'primary'):'<p>这件衣物已退出在用库存，不参与试穿和搭配。</p>':
  !tryOnWearable(g)?`<div class="m12-try-check"><p><b>${canPreview3D(g)?'可试穿，搭配前请核对状态':'暂不能用于试穿和搭配'}</b><span>${tx(reason)}</span></p>${canEdit?btn('核对衣物状态',wardrobeOriginURL(path+'/edit',p,{side:back?'back':''})+(categorized?'#m11-wear-check':'#m11-basic-check'),'m12-check-status'):''}</div>`+(canPreview3D(g)?btn('去试穿','/try-on?garmentId='+encoded+'&live=1','primary'):''):
  btn(glyph('category')+(model?'去试穿':'二维预览'),'/try-on?garmentId='+encoded+(model?'&live=1':''),'primary')+(canEdit?btn(glyph('cloth')+'加入搭配','/outfits/new?'+new URLSearchParams({garmentId:id,garmentFrom:wardrobeOriginURL(garmentURL(g),p,{side:back?'back':''})})):'');
 return title+
 `<section class="m12-hero"><div class="m12-props" aria-hidden="true">${media('decorations/m12-cabinet-original.webp','m12-cabinet-art')}${media('decorations/m12-basket-original.webp','m12-basket-art')}</div>
 <div class="m12-product">${photo}</div><div class="m12-ident"><h2>${tx(g.name)}</h2><div class="m12-toggle"><a href="${tx(detail(false))}" ${back?'':'aria-current="true"'}>正面</a><a href="${tx(detail(true))}" ${back?'aria-current="true"':''}>背面</a></div>${picture?'<span class="m12-photo-hint">点按照片放大</span>':''}${g.lifecycle&&g.lifecycle!=='在用'?`<small>${tx(g.lifecycle)}</small>`:''}</div></section>
 ${metrics}
 <section class="m12-care"><span class="m12-washer" aria-hidden="true"></span><div><small>洗护状态</small><strong class="${g.care==='可穿'?'clean':''}">${tx(g.care||'待确认')}</strong></div>${canEdit?control('改为'+nextCare+' '+arrow,'set-care',id+':'+nextCare,'m12-care-change'):''}</section>
 <a class="m12-model" href="${tx(modelLink.pathname+modelLink.search)}">${glyph('cube')}<span><b>${ready?'3D衣物已就绪':model?'3D模板可预览':'3D衣物验收'}</b><small>${ready?'已启用 · '+tx(g.modelVersion.tag):model?'模板示意，不是照片建模':tryOnWearable(g)?'当前可用二维预览':'不改变衣物的可穿状态'}</small></span>${media('decorations/prop-wood-pedestal.webp','m12-podium')}${arrow}</a>
 ${purchaseRow}<section class="m12-relations">
 ${row(glyph('info'),'穿着记录',wearPath({garment:id,garmentFrom:wardrobeOriginURL(garmentURL(g),p,{side:back?'back':''})}),logs.length+'次')}
 ${row(captureIcon('shirt'),'所属搭配','/outfits?'+new URLSearchParams({garmentId:id,garmentFrom:wardrobeOriginURL(garmentURL(g),p,{side:back?'back':''})}),outfits.length+'套')}
 <details class="m12-more"><summary class="m12-row">${icon('settings')}<b>更多管理</b><span class="grow"></span>${arrow}</summary><div class="m12-management">
 <p>${tx([g.category||'类别待确认',g.fitCheckedAt&&'上次核实 '+g.fitCheckedAt,g.notes].filter(Boolean).join(' · '))}</p>
 ${canEdit?`<div class="actions">${control('修改洗护','care',id,'tiny')}${control('变更去向','m12-status',id,'tiny')}${control('归档衣物','archive','garments:'+id,'tiny')}${(!g.lifecycle||g.lifecycle==='在用')?control('复制资料录入下一件','m12-copy-garment',id,'tiny'):''}${control('删除衣物','delete','garments:'+id,'danger tiny')}${g.photo?.startsWith('/api/media/')&&g.back?.startsWith('/api/media/')?control('核对 3D 素材','media-template',id,'tiny'):btn('补拍'+(g.photo?'背面':'正面'),captureURL(p,{update:id,slot:g.photo?'back':'photo'}),'tiny')}</div>`:''}
 </div></details></section>
 <div class="m12-actions">${tryActions}</div>${demo()?'<p class="m12-caption">M12 · 演示数据</p>':''}`;
}

const shelfScan='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H4v4m12-4h4v4M4 17v4h4m12-4v4h-4M3 12h18"/></svg>';
const shelfHeart='<svg aria-hidden="true" class="m03-heart" viewBox="0 0 24 24"><path fill="currentColor" d="M12 21 3.6 12.7a5.4 5.4 0 1 1 7.6-7.7l.8.8.8-.8a5.4 5.4 0 1 1 7.6 7.7z"/></svg>';
const shelfCover=(b,caption=false,i=0)=>{
 const src=pic(b.photo);
 return `<span class="m03-cover tone-${i%6}" data-shelf-cover>
 ${src?`<img data-shelf-photo src="${src}" alt="" decoding="async">`:''}
 <span class="m03-cover-title${caption&&!demoCoverShowsTitle(b)?'':' fallback'}">${tx(b.name)}</span></span>`;
};
const shelfWood=(()=>{
 const strip=(y,h,sy,sh)=>`<svg y="${y}" width="432" height="${h}" viewBox="24 ${sy} 432 ${sh}" preserveAspectRatio="none"><image href="${A}furniture/furniture-bookshelf-mobile.webp" width="480" height="352"/></svg>`;
 // Reuse the original cabinet's top, divider and base; omit the third bay.
 return `<svg class="m03-wood" viewBox="0 0 432 286" preserveAspectRatio="none" aria-hidden="true">${strip(0,151,23,135)}${strip(151,135,239,90)}</svg>`;
})();
function bookshelf({url:u,canEdit}){
 const all=list('books'),reading=list('reading'),q=u.searchParams;
 const {matches:filtered,theme:tag,q:bookSearch}=managedBookQuery(all,q);
 const {pages,page,items}=bookPage(filtered,q);
 const clean=new URL(u);clean.searchParams.delete('page');clean.hash='';
 const detail=(b,from='shelf')=>booksURL(bookURL(b),q,{from,batch:'',page:page>1?page:''});
 const management=booksURL('/books',q,{page:''});
 const childId=state.settings.childId,asOf=day();
 const {ready,latest:top,counts}=homeReadingChoices(all,reading,{childId,asOf});
 const likes=b=>{
  const moods=lastBookReaction(physicalCopyReading(b,reading,childId).filter(r=>r.date<=asOf)).moods;
  return moods.length>0&&moods.every(m=>m==='喜欢'||m==='很喜欢');
 };
 const stateBadge=(b)=>{
  const inventory=bookInventory(b),read=bookReading(b),liked=inventory==='在家'&&likes(b);
  return {text:inventory==='在家'?(liked?'喜欢':read||'未标记'):inventory,cl:inventory==='借出'?'loan':liked?'liked':read==='常读'?'read':'',mark:liked?shelfHeart:icon(read==='常读'?'book-open':'book-closed')};
 };
 const themeChip=k=>'<a class="chip'+(k===tag?' on':'')+'" href="'+tx(booksURL('/bookshelf',q,{theme:k,page:''}))+'"'+(k===tag?' aria-current="true"':'')+'>'+tx(k||'全部')+'</a>';
 const picks=ownedPicks(all,reading,{childId,archive:list('books',{archive:true}),editions:[...list('editions'),...list('editions',{archive:true})],asOf}).filter(x=>x.book.id!==top?.id&&!x.copies.some(c=>c.id===top?.id));
 const next=(top&&picks.find(x=>x.book.tag&&x.book.tag!==top.tag))||picks[0];
 const urlPage=p=>withQ(clean,'page',p>1?String(p):'');
 const shelfSource=new URL(booksURL('/bookshelf',q,{batch:'',page:page>1?page:''}),u.origin).searchParams;
 shelfSource.set('fromShelf','1');
 const capturePath='/books/new?'+shelfSource,readSource=new URLSearchParams(shelfSource),checkPath='/books/check?'+shelfCheckContext(shelfSource);
 const sourceRecommendation=new URLSearchParams(shelfSource);sourceRecommendation.delete('fromShelf');
 const recommendationLink=mode=>'/books/recommendations?'+new URLSearchParams({mode,shelf:sourceRecommendation});
 if(top)readSource.set('bookId',top.id);
 const cta=canEdit&&ready.size?btn(icon('book-open')+' 记录共读','/reading-logs/new?'+readSource,'primary') : btn('查看共读','/reading-logs?'+readSource);
 return `<div class="m03-title"><h1>宝贝书架</h1>${canEdit?btn(icon('camera')+' 录入',capturePath,'tiny'):''}</div>
 ${touchSearch(u,'搜索书名 / ISBN','搜索书架','m03-search',bookSearch?booksURL('/bookshelf',q,{q:'',page:''}):'',{value:bookSearch,placeholder:'搜书名 / ISBN',after:`<button type="button" data-action="book-check-scan" class="m03-scan" aria-label="扫 ISBN 买前查重">${shelfScan}</button>`})}
 <div class="m03-filter-rail"><div class="m03-filters" id="m03-theme-filters" role="group" aria-label="书架主题">${['','语言','认知','情绪','感官','生活','艺术'].map(themeChip).join('')}</div><button type="button" class="btn m03-theme-more" aria-label="查看后面的主题" aria-controls="m03-theme-filters" hidden>${icon('chevron-right')}</button></div>`+
 (filtered.length?`<div class="m03-scene">
 <div class="m03-shelf">${shelfWood}${media('backgrounds/bg-bookshelf-original-frame.webp','m03-original-frame')}${media('backgrounds/bg-bookshelf-original-header.webp','m03-original-top')}<div class="m03-books">${items.map((b,i)=>{
  const badge=stateBadge(b);
  return `<a class="m03-book${u.hash==='#'+shelfBookAnchor(b.id)?' m03-returned':''}" id="${tx(shelfBookAnchor(b.id))}" href="${tx(detail(b))}" aria-label="${tx(b.name+'，'+badge.text)}">
 <span class="m03-volume"><span class="m03-spine" aria-hidden="true">${tx(b.name)}</span>${shelfCover(b,true,i)}</span><span class="m03-state ${badge.cl}">${badge.mark}${tx(badge.text)}</span></a>`;
 }).join('')}</div></div>
 </div>`:blank(all.length?'没找到匹配的图书':'书架现在还空着',all.length?btn('清空筛选','/bookshelf','tiny'):canEdit?btn('录入一本书',capturePath,'primary'):''))+
 (pages>1?`<div class="m03-pager" aria-label="书架分页">
 ${page>1?btn('‹ 上一架',urlPage(page-1),'tiny'):'<span></span>'}
 <small aria-live="polite">第 ${page} / ${pages} 架 · ${filtered.length} 项藏书</small>
 ${page<pages?btn('下一架 ›',urlPage(page+1),'tiny'):'<span></span>'}</div>`:'')+
 (top?card(`${shelfCover(top)}<div class="m03-read-info"><h2>继续一起读</h2>
 <small>${tx(top.name)} · 已共读 <b>${counts.get(top.id)||0}</b> 次</small>${likes(top)?'<span class="m03-reading-like">'+shelfHeart+'喜欢</span>':''}</div>${cta}`,'m03-reading'):
  all.length?card(`<div class="m03-read-info"><h2>一起读一本</h2><small>从现有书目选择，或查看共读记录</small></div>${cta}`,'m03-reading m03-first'):'')+
 `<div class="m03-check"><a href="${tx(checkPath)}" class="m03-check-link">${editorGlyph('cart')}<b>买前查一查</b><small>搜书名或 ISBN，看看家里有没有</small></a>
 ${canEdit?control(shelfScan+'<span class="visuallyhidden">拍封面查重</span>','book-shelf-cover','','m03-cover-quick'):''}</div>
 <h2 class="m03-next-title" id="shelf-next">下一本读什么</h2>`+
 (next?`<a class="m03-next" href="${tx(detail(next.book,'shelf-next'))}">${shelfCover(next.book)}<div class="grow"><h3>${tx(next.book.name)}</h3>
 <small><span>推荐理由</span> ${!next.last?'换一本还没记录过共读的书。':'从家里的书轮流读。'}</small><small>${next.copies.length} 个可用副本</small></div>${arrow}</a>`:
 note('为宝宝找本好书',recommendationLink('owned')))+
 `<div class="actions m03-more">${btn('管理图书',management)}${btn('想读清单','/books/wishlist?'+new URLSearchParams({shelf:sourceRecommendation}))}${btn('发现新书',recommendationLink('discover'))}</div>`;
}

function archiveBookNames(books){
 const grouped=new Map();
 for(const book of books)if(book.archived){
  const key=normText(book.name),matches=grouped.get(key)||[];
  matches.push(book);grouped.set(key,matches);
 }
 return grouped;
}
function archiveBookCopyHint(book,grouped){
 if(!book.archived)return '';
 const matches=grouped.get(normText(book.name))||[];
 if(matches.length<2)return '';
 for(const [label,value] of [['归档前位置：',x=>String(x.position||'').trim()],['ISBN ',x=>isbnKey(x.isbn)]]){
  const text=value(book),key=normText(text);
  if(key&&matches.filter(x=>normText(value(x))===key).length===1)return label+text;
 }
 const id=String(book.id),suffix=id.slice(-6);
 return '记录 '+(matches.filter(x=>String(x.id).slice(-6)===suffix).length===1?suffix:id);
}
const bookRowId=id=>'book-row-'+encodeURIComponent(id);
const managedMemberId=(set,member)=>'book-managed-member-'+encodeURIComponent(set)+'~'+encodeURIComponent(member);
function managedMemberReturn(q,member){
 if(bookListOrigin(q)!=='books'||q.getAll('managedSet').length!==1)return '';
 const set=q.get('managedSet'),fallback=booksURL('/books',q,{batch:''});
 if(!member||!/^[-A-Za-z0-9_]{1,100}$/.test(set||''))return fallback;
 const all=[...list('books'),...list('books',{archive:true})];
 const {rows,members}=groupBookRows(managedBookQuery(all,q).matches,all);
 if(!members.get(set)?.some(x=>x.linked?.id===member.id&&!x.linked.archived))return fallback;
 const index=rows.findIndex(b=>b.id===set&&b.format==='set');
 if(index<0)return fallback;
 const page=Math.floor(index/6)+1;
 return booksURL('/books',q,{batch:'',page:page>1?page:''})+'#'+managedMemberId(set,member.id);
}
function bookList({url:u,canEdit=true}){
 const q=u.searchParams,all=[...list('books'),...list('books',{archive:true})];
 const results=managedBookQuery(all,q),{rows,members,singles}=groupBookRows(results.matches,all);
 const {items,page,pages}=bookPage(rows,q),multi=canEdit&&q.get('batch')==='1';
 const href=(o={})=>booksURL('/books',q,o),detail=(b,managedSet='')=>booksURL(bookURL(b),q,{from:true,batch:'',page:page===1?'':page,managedSet});
 const managementForCheck=new URLSearchParams();
 for(const [key,value] of Object.entries({q:results.q.slice(0,140),theme:results.theme.slice(0,60),
  format:['single','set'].includes(results.format)?results.format:'',readingStatus:results.reading,inventoryStatus:results.inventory,
  sort:['name','author'].includes(results.sort)?results.sort:'',page:page>1?String(page):''}))if(value)managementForCheck.set(key,value);
 const archivedLink=b=>archiveBack(new URLSearchParams({type:'books',bookManagementArchive:new URLSearchParams({bookId:b.id,filters:managementForCheck.toString()}).toString()}),b,'books');
 const tabs=[['全部',{}],['未读',{readingStatus:'未读'}],['常读',{readingStatus:'常读'}],['借出',{inventoryStatus:'借出'}],['暂收起',{inventoryStatus:'暂收起'}]];
 const selected=results.reading||results.inventory||'全部';
 const hiddenStock=results.inventory&&(results.reading||!tabs.some(([label])=>label===results.inventory));
 const activeScope=hiddenStock?'<div class="m20-active-scope"><p>'+(results.reading?'阅读：'+tx(results.reading)+' · ':'')+'库存：'+tx(results.inventory)+'</p>'+btn('清除库存筛选',href({inventoryStatus:'',page:''}),'tiny')+'</div>':'';
 const head=`<div class="m20-brand">${media('backgrounds/m20-brand-original.webp','m20-brand-original')}<a href="/today" aria-label="小鲸成长屋，返回首页">${media('decorations/m20-original-wordmark.webp','m20-origin-wordmark')}</a></div>
 <div class="m20-head">${btn(icon('back')+'<span class="visuallyhidden">回书架</span>',booksURL('/bookshelf',q),'m20-back')}<h1>图书管理</h1>${canEdit?btn(multi?'完成':'多选',href({batch:multi?'':'1'}),'primary m20-toggle'):'<span></span>'}</div>`;
 const stat=(state,mode)=>`<span class="m20-stat">${media('decorations/m20-'+(mode==='read'?'reading':'inventory')+'-status-original.webp','m20-stat-icon')}${mode==='read'?'阅读':'库存'}：<b data-state="${tx(state||'未标记')}">${tx(state||'未标记')}</b></span>`;
 const memberRows=b=>(members.get(b.id)||[]).map(x=>x.linked?
   `<li id="${tx(managedMemberId(b.id,x.linked.id))}">${x.linked.archived?`<span>${tx(x.name)}</span>`:`<a href="${tx(detail(x.linked,b.id))}">${tx(x.name)}</a>`}<small>${bookInventory(x.linked)}</small></li>`:
   `<li><span>${tx(x.name)}</span><small>仅册目，未登记副本</small></li>`).join('');
 const archiveNames=archiveBookNames(rows);
 const cards=items.map((b,i)=>{
  const set=b.format==='set',status=bookInventory(b),cover=shelfCover(b,false,i),children=members.get(b.id)||[],sub=`<span class="m20-set-tag">套装${b.setCount?' · '+tx(b.setCount)+' 册':''}</span>`;
  const label=b.archived?'曾经持有':bookReading(b)||'未标记';
  const inlineSet=set&&children.length&&!multi&&!b.archived;
  const hint=archiveBookCopyHint(b,archiveNames),copyHint=hint?'<small class="m20-copy-hint">'+tx(hint)+'</small>':'';
  const info=`<div class="m20-copy"><b>${tx(b.name)}</b>${copyHint}${set?sub:stat(bookReading(b),'read')+stat(status,'stock')}</div>`;
  return `<article id="${tx(bookRowId(b.id))}" class="m20-card${set?' is-set':''}${inlineSet?' m20-set-inline':''}" data-book-row="${tx(b.id)}">${multi?
  `<label class="m20-check"><input type="checkbox" name="selectedBook" data-rev="${b._rev??(b.demo?0:1)}" value="${tx(b.id)}" ${b.archived?' disabled':''} aria-label="选择 ${tx(b.name)}">${cover}${info}</label>`:
  b.archived?`<div class="m20-row">${cover}${info}<a class="btn tiny" href="${tx(archivedLink(b))}" aria-label="${tx('在收藏箱查看'+displayBookTitle(b.name)+(hint?'，'+hint:''))}">收藏箱</a></div>`:
  `<a class="m20-row" href="${tx(detail(b))}" aria-label="${tx(b.name+' · '+label)}">${cover}${info}${arrow}</a>`}
  ${set&&children.length?`<details class="m20-members"><summary><span aria-hidden="true">☰</span><span>展开册目 ${children.length} 项</span>${inlineSet?arrow:''}</summary><ul>${memberRows(b)}</ul></details>`:''}</article>`;
 }).join('');
 const pager=pages>1?`<div class="m20-pager">${page>1?btn('上一页',href({page:page-1===1?'':page-1}),'tiny'):'<span></span>'}<small>第 ${page} / ${pages} 页</small>${page<pages?btn('下一页',href({page:page+1}),'tiny'):''}</div>`:'';
 const filters=`<details class="m20-filters"${results.format||results.theme||results.inventory==='曾经持有'||results.sort!=='latest'?' open':''}><summary>更多筛选</summary><form data-form="book-filters">
 ${select('主题','theme',[['','全部'],...themes],results.theme)}${select('类型','format',[['','全部'],['single','单册'],['set','套装']],results.format)}
 ${select('库存','inventoryStatus',[['','全部'],...bookInventoryStates,'曾经持有'],results.inventory)}${select('排序','sort',[['latest','最近更新'],['name','书名'],['author','作者']],results.sort)}
 <button type="submit" class="btn tiny primary">应用筛选</button></form></details>`;
 const checkPath='/books/check?'+new URLSearchParams({fromBookManagement:String(managementForCheck)});
 const batchBar=`<div class="m20-batchbar">${select('批量操作','bookOperation',[['read','设为常读'],['unread','设为未读'],['store','移到暂收起'],['home','放回在家'],['archive','归档']],'read')}<output data-book-selection aria-live="polite">已选 0 项 · 本页</output><button class="btn primary" type="submit" disabled>应用于已选</button></div>`;
 const searchBox=touchSearch(u,'书名、作者或 ISBN','搜索图书','m20-search',!multi&&q.get('q')?href({q:'',page:''}):'');
 return head+searchBox+`<div class="m20-tabs">${tabs.map(([l,o])=>chip(l,href({readingStatus:'',inventoryStatus:'',...o,page:''}),l===selected)).join('')}</div>`+activeScope+
 (items.length?(multi?`<form data-form="book-batch" class="m20-shelf-form"><div class="m20-shelf">${cards}</div>${pager}${batchBar}</form>`:`<div class="m20-shelf">${cards}${media('decorations/m20-whale-original.webp','m20-shelf-prop whale')}${media('decorations/m20-rainbow-original.webp','m20-shelf-prop rainbow')}</div>${pager}`):blank('没有匹配的图书',btn('清空筛选','/books','tiny')))+
 `<p class="m20-help">ⓘ 阅读和库存状态分别管理 · ${singles} 册已登记 · ${results.matches.length-singles} 套装</p>`+
 (canEdit?`<div class="m20-actions${multi?'':' m20-action-dock'}" aria-label="图书管理操作">${btn(icon('camera')+' 拍照录入图书','/books/new?'+new URLSearchParams({fromBookManagement:new URL(booksURL('/books',q,{batch:'',page:page>1?page:''}),u.origin).searchParams}),'primary')}${btn(multi?'退出批量':'批量管理',href({batch:multi?'':'1'}),'m20-batch-link')}</div>`:'')+filters+
 `<p class="m20-tail">${btn('买前查重',checkPath,'tiny')}${demo()?'<small>M20 · 演示数据</small>':''}</p>`;
}
function catalogDraftBack(q,draft){
 const origin=draft?.kind==='books'&&catalogIntakeOrigin(q);
 const edition=origin&&one('editions',origin.id);
 if(!edition||edition.archived||draft.editionId&&draft.editionId!==edition.id)return '';
 if(draft.isbn&&isbnKey(draft.isbn)!==isbnKey(edition.isbn))return '';
 const wish=draft.wishlistId&&one('wishlist',draft.wishlistId);
 if(draft.editionId!==edition.id&&!catalogWishlistMatch(edition,wish?[wish]:[]))return '';
 return catalogReadingReturn(edition,origin.context);
}
function bookEdit({id,url:u,canEdit=true}){
 const fresh=u.pathname.startsWith('/books/drafts/'),b=one(fresh?'drafts':'books',id),shelf=fresh?bookDraftShelf(u.searchParams):'';
 const wishSource=fresh&&!shelf&&b?.wishlistId&&wishlistCheckContext(u.searchParams);
 const wishBack=wishSource&&wishSource.id===b.wishlistId?wishlistCheckReturn(u.searchParams):'';
 const catalogBack=fresh&&!shelf&&catalogDraftBack(u.searchParams,b);
 const back=fresh?(shelf?bookDraftShelfBack(shelf,id):catalogBack||wishBack||bookDraftContinuationLink('/books/new?draftId='+encodeURIComponent(id),u.searchParams,b)):(bookCopyEditorURL('/books/'+encodeURIComponent(id),u.searchParams,b)||booksURL('/'+(b?.format==='set'?'book-sets/':'books/')+encodeURIComponent(id),u.searchParams,{from:bookListOrigin(u.searchParams)}));
 if(!canEdit)return heading('确认图书信息')+blank('只读成员不能编辑图书',btn('回书架','/bookshelf','capture-return'));
 if(!b||fresh&&b.kind!=='books')return heading('确认图书信息')+blank('没有可编辑的图书',shelf?btn('返回草稿箱',bookDraftShelfBack(shelf),'capture-return'):btn('返回图书管理','/books','capture-return'));
 const logo=media('brand/wordmark-zh-light.svg','m23-brand-mark');
 const label=(title,ico,badge='')=>`${icon(ico)}<span>${title}</span>${badge?`<b>${tx(badge)}</b>`:''}${icon('chevron-down')}`;
 const more=(title,ico,body,badge='')=>`<details class="m23-group"><summary>${label(title,ico,badge)}</summary><div class="m23-detail-fields">${body}</div></details>`;
 const choices=(key,values,current)=>values.map(([v,n])=>`<label><input type="radio" name="${key}" value="${v}" ${v===current?'checked':''}> ${n}</label>`).join('');
 const values=(v,rest)=>[['','未知'],...new Set([...(v?[v]:[]),...rest])];
 const qs=u.searchParams,viaMatch=b.chosenFrom&&b.editionSelection?.source==='catalog'?'目录建议可修改':b.chosenFrom?'所选本机版本可修改':'资料可以修改';
 const registered=[...list('books'),...list('books',{archive:true})];
 const {purchase:savedPurchase,parent:paidBySet}=linkedBookPurchase(list('purchases'),registered,id);
 const inSet=registered.find(x=>x.format==='set'&&Array.isArray(x.members)&&x.members.some(m=>m?.bookId===id));
 const freshPurchase=b.editorPurchase||{source:'none',amount:'',date:''};
 const history=physicalCopyReading(b,list('reading'),state.settings.childId);
 const title=b.name&&b.name!=='新图书'?b.name:'这本新图书';
 const stock=bookInventory(b),reading=bookReading(b)||'未标记',format=b.format==='set'?'set':'single';
 const linked=new Set(b.members?.map(m=>m.bookId).filter(Boolean)||[]);
 const copyRows=list('books').filter(x=>x.format!=='set'&&!x.demo);
 const readURL=copy=>'/reading-logs/new?'+new URLSearchParams({bookId:copy,from:'book-edit',editBookId:id});
 const realMembers=[...new Set((b.members||[]).map(m=>m?.bookId).filter(Boolean))].map(key=>copyRows.find(x=>x.id===key)).filter(Boolean);
 const readEntry=fresh?'':format==='single'?btn('补录以前读过',readURL(id),'tiny'):
  realMembers.length?`<div class="m23-historical"><p>选一册实际藏书补录：</p>${realMembers.map(m=>btn(tx(m.name),readURL(m.id),'tiny')).join('')}</div>`:
  '<p>套装不能作为一册记录。请先到套装详情关联实际单册。</p>'+btn('管理套装册目',back,'tiny');
 const unavailable=(b.members||[]).filter(m=>m.bookId&&!copyRows.some(x=>x.id===m.bookId));
 const stocks=stock==='借出'||b.archived?[[stock,stock]]:['在家','暂收起'];
 const copies=[...unavailable.map(m=>({id:m.bookId,name:m.name,author:'已无法关联，请取消勾选',unavailable:true})),...copyRows];
 const setInputs=fresh?area('新增册目（每行一本，不另计支出）','memberNames',(b.members||[]).filter(m=>!m.bookId).map(m=>m.name).join('\n'))+
 `<details class="m23-link-copies"><summary>关联已有单册（不会新建）</summary>
 ${copies.length?`<label class="m23-copy-search">搜索已有单册<input type="search" maxlength="140" data-m23-copy-search placeholder="书名、作者、ISBN 或位置" aria-describedby="m23-copy-count"></label>
 <small id="m23-copy-count" role="status">${copyRows.length} 册可选 · 已选 ${linked.size} 册</small>`:''}
 <div class="m23-copy-list">${copies.map(x=>`<label data-m23-copy-key="${tx([x.name,x.author,x.edition,x.isbn,x.position,x.id].filter(Boolean).join(' '))}"${x.unavailable?' data-copy-unavailable':''}>
 <input name="linkedCopy" type="checkbox" value="${tx(x.id)}" ${linked.has(x.id)?'checked':''}><span>${tx(x.name)}<small>${tx([x.position,x.author,x.edition,x.isbn,x.id.slice(-6)].filter(Boolean).join(' · '))}</small></span></label>`).join('')||'<p>目前没有可关联的已登记单册。</p>'}</div></details>`:
 b.members?.length?`<p>已登记 ${b.members.length} 个册目，${btn('到套装详情管理册目',back,'tiny')}</p>`:'';
 const provenance=fresh?`<div class="m23-source">${btn('更正 ISBN 或补拍资料',bookDraftContinuationLink('/books/new?draftId='+encodeURIComponent(id),qs,b),'tiny')}${btn('核对候选版本',bookDraftEvidenceURL(pathForDraft(id,'matches'),qs,b),'tiny')}${b.editionNeedsReview?'<p>旧版资料待复核，请核对字段和封面。</p>':''}</div>`:'';
 const basicLabel=(asset,title,required=false)=>`<span class="m23-basic-label">${icon(asset)}<span>${title}${required?'<sup aria-hidden="true">*</sup>':''}</span></span>`;
 return `<div class="m23-mast" aria-hidden="true">${media('decorations/m23-editor-house-original.webp','m23-lamp')}${logo}${media('decorations/m23-editor-shelf-original.webp','m23-pothos')}</div>
 <header class="m23-title"><a href="${tx(back)}" ${shelf?'data-book-draft-return':''} aria-label="${shelf?'返回草稿箱':catalogBack?'返回书目详情':wishBack?'返回想读清单':'返回'}">${icon('back')}</a><h1>${fresh?'确认图书信息':'编辑图书信息'}</h1>${fresh?'<button class="btn m23-draft" type="submit" form="m23-editor" value="draft" formnovalidate>✎ 存草稿</button>':''}</header>
 <section class="m23-cover-hero">${img(b.photo,b.name,'m23-cover')||`<div class="m23-cover m23-cover-empty">${icon('book-closed')}<small>暂无封面</small></div>`}<div class="m23-hero-name"><span>${tx(viaMatch)}</span><h2>${tx(title)}</h2></div>${media('backgrounds/bg-book-editor-original-reader.webp','m23-plush')}</section>
 <form id="m23-editor" class="m23-form" data-form="book" data-id="${tx(id)}" data-draft="${fresh?'yes':'no'}" data-rev="${b._rev??(b.demo?0:1)}">
 <section class="m23-basics"><h2>${icon('book-open')} 基本信息</h2><div class="m23-basics-fields">
 ${field(basicLabel('book-open','书名',true),'name',fresh&&b.name==='新图书'&&!b.editionSelection&&!b.editorNameEntered?'':b.name,'text','required maxlength="160" placeholder="请输入书名"')}${field(basicLabel('user','作者'),'author',b.author,'text','maxlength="160" placeholder="未知"')}
 ${select(basicLabel('language','语言'),'language',values(b.language,['中文','英文','双语','其他']),b.language||'')}${select(basicLabel('layers','形式'),'medium',values(b.medium,['精装绘本','平装','纸板书','翻翻书','其他']),b.medium||'')}
 <fieldset class="m23-type"><legend>${basicLabel('book-set','类型')}</legend>${choices('format',[['single','单册'],['set','套装']],format)}</fieldset>
 <div class="m23-set" ${format==='set'?'':'hidden'}>${field('套装总册数','setCount',b.setCount,'number','min="1" max="999" placeholder="未知"')}${setInputs}</div></div></section>
 ${more('版本与译者','book-open',field('译者','translator',b.translator)+field('出版社','publisher',b.publisher)+field('版次','edition',b.edition)+field('ISBN（选填）','isbn',b.isbn,'text','maxlength="36"')+provenance,b.publisher&&b.isbn?'':'待完善')}
 ${more('主题与适龄参考','nav-growth-active',select('成长主题','tag',[['','未知'],...new Set([...(b.tag?[b.tag]:[]),...themes])],b.tag||'')+
 field('适龄起点（月）','minMonths',b.minMonths,'number','min="0" max="216"')+field('适龄上限（月）','maxMonths',b.maxMonths,'number','min="0" max="216"')+
 area('简介','summary',b.summary)+area('目录（每行一项）','toc',b.toc)+area('内容备注','notes',b.notes))}
 ${more('存放与阅读状态','book-set',field('书架位置','position',b.position)+select('库存状态','inventoryStatus',stocks,stock)+
 select('阅读状态','readingStatus',[['','未标记'],...bookReadingStates],bookReading(b))+select('家中推荐','exclude',[['no','正常轮读'],['yes','不再推荐']],b.exclude?'yes':'no')+
 `<p>共读摘要：${format==='set'?'分别记在实际单册':history.length?`已记录 ${history.length} 次，最近 ${tx(history[0].date)}`:'暂无记录'}</p>`+readEntry,(b.position||{在家:'书架',借出:'借出',暂收起:'暂收起'}[stock]||stock)+' / '+reading)}
 ${more('购买信息','wallet',fresh?select('购买来源','purchaseSource',[['none','暂不登记'],['paid','购买（填写实付）'],['gift','礼物'],['unknown','登记未知价格']],freshPurchase.source)+
 `<div class="m23-purchase-fields" ${freshPurchase.source==='none'?'hidden':''}>${field('实付（元）','purchaseAmount',freshPurchase.amount,'text','inputmode="decimal" placeholder="0.00"')}${field('实际日期（可选）','purchaseDate',freshPurchase.date,'date')}<p>日期不确定可以留空，已知金额先计入累计，之后可在花费里补日期。套装只记一笔，已关联的单册不会重复计费。</p></div>`:
 savedPurchase?btn(paidBySet?'查看整套购买':'查看或编辑原账目',purchaseUrl(savedPurchase),'tiny'):
 inSet?btn('到套装主记录补充','/book-sets/'+encodeURIComponent(inSet.id),'tiny'):btn('登记一笔购买','/spending/purchases/new?bookId='+encodeURIComponent(id),'tiny'),
 paidBySet||!savedPurchase&&inSet?'套装单册':savedPurchase?linePayment(savedPurchase,'books',id,yuan):freshPurchase.source==='gift'?'礼物':'价格未知')}
 <p class="m23-tip">ⓘ 未知字段可稍后补充。</p>
 <div class="m23-status" role="status" aria-live="polite" hidden><span></span><button type="button" class="btn tiny" data-m23-refresh hidden>读取最新版本</button></div>
 <button class="btn primary m23-submit${fresh?' m23-fresh-submit':''}" type="submit" value="confirm">${fresh?media('decorations/m23-confirm-check-original.webp','m23-confirm-mark'):'<span aria-hidden="true">✓</span>'} ${fresh?'查重并保存':'保存修改'}</button>
 <p class="m23-tip">${fresh?'保存前会检查已有藏书':'不会重建购买或阅读记录'}</p>${demo()?'<small class="m23-demo">──　M23 · 演示数据　──</small>':''}
 </form>`;
}

const historicalBook=id=>one('books',id)||list('books',{archive:true}).find(x=>x.id===id);
const versionReads=subject=>editionReading(subject,list('reading'),{childId:state.settings.childId});
const readingHistoryLink=(id,extra={})=>'/reading-logs?'+new URLSearchParams({bookId:id,...extra});
const checkEvidenceGroups=['exact','editions','members','topics'];
function checkEvidenceName(group,id){
 return checkEvidenceGroups.includes(group)&&/^[A-Za-z0-9_-]{1,100}$/.test(id||'')?'m26-evidence-'+group+'-'+id:'';
}
function checkEvidenceAnchor(group,id,rows){
 return rows.filter(h=>h.held&&h.book.id===id).length===1?checkEvidenceName(group,id):'';
}
function checkBack(u){
 const p=u.searchParams;
 if(p.get('from')!=='check')return '';
 const safe=new URLSearchParams(p);
 if(p.get('checkFrom')==='matches')safe.set('from','matches');else safe.delete('from');
 const draft=one('drafts',p.get('draftId'));
 const back=bookDraftEvidenceURL('/books/check',safe,draft);
 const origins=p.getAll('checkEvidenceRow'),origin=origins[0]||'';
 const m=/^m26-evidence-(exact|editions|members|topics)-([A-Za-z0-9_-]{1,100})$/.exec(origin);
 if(origins.length!==1||!m||u.pathname!=='/books/'+m[2]&&u.pathname!=='/book-sets/'+m[2])return back;
 const catalog=list('editions'),candidate=draft?null:catalog.find(b=>b.id===safe.get('candidateId'));
 const results=checkBookGroups(list('books'),list('books',{archive:true}),catalog,bookCheckQuery(safe,draft,candidate));
 return checkEvidenceAnchor(m[1],m[2],results[m[1]])===origin?back+'#'+origin:back;
}
function exactCheckCopyPageURL(path,params,book){
 if(!book||book.format==='set'||book.archived||book.deleted)return '';
 const detail='/books/'+encodeURIComponent(book.id),markers=params.getAll('checkEvidenceRow'),marker=checkEvidenceName('exact',book.id);
 if(path!==detail&&path!==detail+'/edit'||params.getAll('from').length!==1||params.get('from')!=='check'||
    markers.length!==1||!marker||markers[0]!==marker)return '';
 const check=new URL(detail+'?'+params,'https://local.invalid');
 const back=checkBack(check);
 if(!back)return '';
 const source=new URL(back,check.origin);
 if(source.pathname!=='/books/check'||source.hash!=='#'+marker)return '';
 if(source.searchParams.get('from')==='matches')source.searchParams.set('checkFrom','matches');
 source.searchParams.set('from','check');source.searchParams.set('checkEvidenceRow',marker);
 return path+'?'+source.searchParams;
}
const wishDeferred=w=>w?.status!=='已购买'&&!w?.ownedId&&w?.deferred===true;
const wishlistInFilter=(w,status)=>!status||(status==='已购买'?w.status==='已购买':w.status!=='已购买'&&!wishDeferred(w));
const wishlistAnchor=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(id)?'wishlist-row-'+id:'';
function wishlistCheckReturn(params){
 const scope=wishlistCheckContext(params);
 if(!scope)return '';
 const {id,status,term}=scope,w=one('wishlist',id);
 const inResults=w&&wishlistInFilter(w,status)&&normText(w.name).includes(normText(term));
 const link=new URLSearchParams();
 if(term)link.set('q',term);if(status)link.set('status',status);if(scope.shelf!==undefined)link.set('shelf',scope.shelf);
 const catalogOrigin=wishCatalogReturn(params);
 if(catalogOrigin?.params.get('wishEntry')===id)for(const [k,v] of catalogOrigin.params)link.set(k,v);
 return '/books/wishlist'+(link.size?'?'+link:'')+(inResults?'#'+wishlistAnchor(id):'');
}
const wishlistOriginBook=book=>!!book&&!book.archived&&!book.deleted;
const wishlistExactISBN=w=>isbnKey(w?.isbn||(w?.editionId&&one('editions',w.editionId)?.isbn));
const wishlistMatchingCopy=(w,b,isbn)=>!!isbn&&wishlistOriginBook(b)&&!!w?.demo===!!b.demo&&isbnKey(b.isbn)===isbn;
function wishlistBookReturn(p,book){
 const allowed=['from','wishId','wishStatus','wishQ','wishShelf','wishCatalog','wishEntry','wishCatalogLookup','wishCatalogRecommendation'],keys=[...p.keys()],source=p.get('from');
 if(!book||book.deleted||book.archived&&source!=='wishlist'||!['wishlist','wishlist-match'].includes(source)||keys.some(k=>!allowed.includes(k))||new Set(keys).size!==keys.length)return '';
 const id=p.get('wishId'),anchor=wishlistAnchor(id),wish=anchor&&one('wishlist',id);
 const status=p.get('wishStatus')||'',term=p.get('wishQ')||'';
 if(!wish||(source==='wishlist'?wish.status!=='已购买'||wish.ownedId!==book.id:wish.status==='已购买'||!wishlistMatchingCopy(wish,book,wishlistExactISBN(wish)))||status&&!['想读','已购买'].includes(status)||term!==term.trim().slice(0,100)||!normText(wish.name).includes(normText(term)))return '';
 const q=new URLSearchParams();if(term)q.set('q',term);if(status)q.set('status',status);
 const shelf=wishlistShelfScope(p,'wishShelf');if(shelf!==null)q.set('shelf',shelf);
 const catalogOrigin=wishCatalogReturn(p);
 if(catalogOrigin?.params.get('wishEntry')===id)for(const [k,v] of catalogOrigin.params)q.set(k,v);
 return '/books/wishlist'+(q.size?'?'+q:'')+(wishlistInFilter(wish,status)?'#'+anchor:'');
}
function wishlistCopyPageURL(path,params,book){
 if(!book||book.format==='set'||book.deleted||book.archived)return '';
 const detail='/books/'+encodeURIComponent(book.id);
 if(path!==detail&&path!==detail+'/edit')return '';
 const back=wishlistBookReturn(params,book);
 if(!back)return '';
 const source=new URL(back,'https://local.invalid').searchParams;
 const q=new URLSearchParams({from:params.get('from'),wishId:params.get('wishId')});
 for(const [from,to] of [['q','wishQ'],['status','wishStatus'],['shelf','wishShelf']])
  if(source.has(from))q.set(to,source.get(from));
 for(const key of ['wishCatalog','wishEntry','wishCatalogLookup','wishCatalogRecommendation'])
  if(source.has(key))q.set(key,source.get(key));
 return path+'?'+q;
}
function activeSetCopyEditorURL(path,params,book){
 if(!book||book.format==='set'||book.archived||book.deleted)return '';
 const detail='/books/'+encodeURIComponent(book.id);
 if(path!==detail&&path!==detail+'/edit')return '';
 const ids=params.getAll('setId'),modes=params.getAll('setMode');
 if(ids.length!==1||!/^[A-Za-z0-9_-]{1,100}$/.test(ids[0])||modes.length>1||modes.length&&modes[0]!=='edit')return '';
 const set=one('books',ids[0]);
 if(!set||set.format!=='set'||set.archived||set.deleted||set.members?.filter(member=>member?.bookId===book.id).length!==1)return '';
 const next=new URL(booksURL(path,params,{batch:'',from:bookListOrigin(params)}),'https://local.invalid').searchParams;
 if([...next.keys()].some(key=>params.getAll(key).length!==1))return '';
 next.set('setId',set.id);
 if(modes.length)next.set('setMode','edit');
 const member=memberDetailForSet(params,set);
 if(member)next.set('fromSetMemberDetail',member);
 return path+'?'+next;
}
export function bookCopyEditorURL(path,params,book){
 return catalogCopyPageURL(path,params,book)||exactCheckCopyPageURL(path,params,book)||wishlistCopyPageURL(path,params,book)||activeSetCopyEditorURL(path,params,book);
}
function catalogEvidenceReturn(params){
 const scope=catalogEvidenceContext(params),edition=scope&&one('editions',scope.id);
 if(!scope||!edition||edition.archived)return null;
 const q=new URLSearchParams(),isbn=isbnKey(edition.isbn);
 if(isbn&&scope.local===isbn)q.set('fromLocalISBN',isbn);
 const from=recommendationReturnParams(scope.discovery?[scope.discovery]:[],'discover');
 if(from)q.set('fromRecommendation',String(from));
 const wish=catalogWishParam(params,edition);if(wish)q.set('wishDetail',wish);
 return {id:scope.id,step:scope.step,href:'/catalog/books/'+encodeURIComponent(scope.id)+(q.size?'?'+q:'')};
}
const catalogCopyAnchor=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(id)?'m54-catalog-copy-'+id:'';
function catalogCopyOrigin(params,book){
 const allowed=['fromCatalogCopy','fromLocalISBN','fromRecommendation','wishDetail'],keys=[...params.keys()];
 if(!book||book.archived||book.deleted||keys.some(k=>!allowed.includes(k))||new Set(keys).size!==keys.length)return '';
 const id=params.get('fromCatalogCopy'),edition=id&&one('editions',id),isbn=isbnKey(edition?.isbn);
 if(!isbn||edition.archived||isbn!==isbnKey(book.isbn))return '';
 const q=new URLSearchParams(),fromLocal=params.get('fromLocalISBN');
 if(fromLocal===isbn)q.set('fromLocalISBN',isbn);
 const discovery=recommendationReturnParams(params.getAll('fromRecommendation'),'discover');
 if(discovery)q.set('fromRecommendation',String(discovery));
 const wish=catalogWishParam(params,edition);if(wish)q.set('wishDetail',wish);
 return {id,q};
}
function catalogCopyReturn(params,book){
 const origin=catalogCopyOrigin(params,book);
 if(!origin)return '';
 const anchor=catalogCopyAnchor(book.id);
 return '/catalog/books/'+encodeURIComponent(origin.id)+(origin.q.size?'?'+origin.q:'')+(anchor?'#'+anchor:'');
}
function catalogCopyPageURL(path,params,book){
 if(!book||book.format==='set')return '';
 const detail='/books/'+encodeURIComponent(book.id);
 if(path!==detail&&path!==detail+'/edit')return '';
 const origin=catalogCopyOrigin(params,book);
 if(!origin)return '';
 const q=new URLSearchParams({fromCatalogCopy:origin.id});
 for(const [k,v] of origin.q)q.set(k,v);
 return path+'?'+q;
}
function readingCoverReturn(params,book){
 const origin=readingCoverOriginParams(params);
 if(!book||book.archived||!origin)return '';
 const read=one('reading',origin.get('readingCoverRow'));
 if(!read||read.bookId!==book.id||read.editionId)return '';
 return readingHistoryReturn(origin.get('readingCoverHistory'),read.id);
}
function bookDetail({id,url:u,canEdit=true,canExport}){
 const q=u.searchParams,b=historicalBook(id);
 const originSet=one('books',q.get('setId'));
 const originIndex=originSet?.format==='set'&&originSet.members?.findIndex(m=>m?.bookId===id);
 const setBack=Number.isInteger(originIndex)&&originIndex>=0?setOrigin(u,originSet.id,canEdit&&q.get('setMode')==='edit'?'edit':'')+'#'+setMemberRowId(id):'';
 const fromAssets=canExport?assetBack(q):'',fromBackfill=canEdit&&b&&!b.archived?backfillInventoryReturn(u,'books',id):'';
 const fromPurchase=canEdit&&b?purchaseInventoryContext(u,'books',id):null;
 const fromReading=readingCoverReturn(q,b),fromGrowthBook=growthLinkedBookReturn(u,b,false);
 const fromISBNRecommendation=bookRecommendationISBNReturn(q,b);
 const ownedOrigin=b&&!b.archived&&!b.deleted&&b.format!=='set'&&q.size===1&&recommendationReturnParams(q.getAll('fromOwnedRecommendation'),'owned');
 const fromOwnedRecommendation=ownedOrigin?'/books/recommendations?'+ownedOrigin:'';
 const archivedSetLinkBack=archiveLinkedSetMemberBack(q,b,canEdit);
 const back=fromAssets||fromPurchase?.href||fromBackfill||fromReading||fromGrowthBook||fromISBNRecommendation||fromOwnedRecommendation||archivedSetLinkBack||archiveSetMemberBack(q,b)||wishlistBookReturn(q,b)||catalogCopyReturn(q,b)||(q.get('from')==='archive'?archiveBack(q,b,'books'):checkBack(u))||(setBack||managedMemberReturn(q,b)||taskIntakeReturn(q)|| (q.get('from')==='books'?booksURL('/books',q,{batch:''})+(b?'#'+bookRowId(id):''):bookShelfReturn(q,b?.id)||'/bookshelf'));
 const mast=(right='')=>`<header class="m24-head"><a href="${tx(back)}" aria-label="${fromAssets?'返回照片与模型资产':fromPurchase?'返回购买详情':fromBackfill?'返回待补记录':fromReading?'返回共读记录':fromGrowthBook?(fromGrowthBook.startsWith('/growth/timeline')?'返回成长回忆':'返回成长主题'):fromISBNRecommendation?'返回本机 ISBN 查询':fromOwnedRecommendation?'返回家中推荐':archivedSetLinkBack?'返回已归档套装':'返回'}">${icon('back')}</a><h1>图书详情</h1>${media('decorations/m24-header-brand-original.webp','m24-brand')}${right||'<span></span>'}</header>`;
 if(!b)return mast()+blank('这本图书不在书架中',btn('回图书管理',booksURL('/books',q)));
 if(b.format==='set')return bookSet({id,url:u,canEdit,canExport});
 const stock=b.archived?'已归档':bookInventory(b),writable=canEdit&&!b.archived,key=encodeURIComponent(id);
 const isbn=isbnKey(b.isbn),copyHistory=readingHistoryLink(id,{returnTo:u.pathname+u.search});
 const history=isbn?'/reading-logs?'+new URLSearchParams({editionId:'edition-'+isbn,returnTo:u.pathname+u.search}):copyHistory;
 const reading=versionReads(b),reaction=lastBookReaction(reading);
 const reactionDay=reaction.date&&(reaction.date.slice(0,4)===day().slice(0,4)?reaction.date.slice(5).replace('-','月')+'日':readingDateText(reaction.date));
 const unverified=isbn?reading.filter(r=>!isbnKey(r.isbn)).length:0;
 const otherCopies=isbn?reading.filter(r=>!r.editionId&&r.bookId&&r.bookId!==id).length:0;
 const outsideReads=isbn?reading.filter(r=>r.editionId).length:0;
 const readingScope=[otherCopies?'其他副本 '+otherCopies+' 次':'',outsideReads?'馆外 '+outsideReads+' 次':''].filter(Boolean).join('、');
 const parent=reading.find(x=>typeof x.parentReview==='string'&&x.parentReview.trim());
 const activeBooks=list('books'),books=[...activeBooks,...list('books',{archive:true})];
 const booksById=new Map(activeBooks.map(item=>[item.id,item]));
 const {purchase,parent:setPurchase}=linkedBookPurchase(list('purchases'),books,id);
 const bookPriceContext=new URLSearchParams({purchaseBookId:id});
 const bookPriceList=bookListOrigin(q);
 if(bookPriceList)bookPriceContext.set('purchaseBookList',new URL(booksURL('/books/'+key,q,{from:bookPriceList,batch:''}),u.origin).searchParams);
 else if(fromReading)bookPriceContext.set('purchaseBookList',readingCoverOriginParams(q));
 const purchaseHref=purchase&&(fromPurchase?.id===purchase.id?fromPurchase.href:purchaseDetailURL(purchase.id,!b.archived?bookPriceContext:undefined));
 const set=books.filter(x=>x.format==='set'&&Array.isArray(x.members)&&x.members.some(m=>m?.bookId===id));
 const missingOrderSet=set.find(x=>x.id===originSet?.id)||set.find(x=>!x.archived)||set[0];
 const missingOrderHref=missingOrderSet?'/book-sets/'+encodeURIComponent(missingOrderSet.id)+(!b.archived&&!missingOrderSet.archived&&missingOrderSet.id!==originSet?.id?
  '?'+new URLSearchParams({setPriceFrom:booksURL('/books/'+key,q,{batch:'',from:bookListOrigin(q)})}):''):'';
 const price=setPurchase?'套装购买 · 不单独计账':purchase?linePayment(purchase,'books',id,n=>'¥'+(n/100).toFixed(2)):'价格待补';
 const newPurchaseHref=writable&&!purchase&&!missingOrderHref?'/spending/purchases/new?'+new URLSearchParams({bookId:id,...Object.fromEntries(bookPriceContext)}):'';
 const growth=[...new Set([b.tag,...reading.map(x=>readingGrowthTheme(x,booksById.get(x.bookId)))].filter(x=>observationTheme(x)))];
 const catalog=b.editionId?one('editions',b.editionId):null;
 const linked=catalog&&isbnKey(b.isbn)&&isbnKey(b.isbn)===isbnKey(catalog.isbn)?catalog:null;
 const unverifiedLink=!!b.editionId&&!linked;
 const declaredSource=b.provenance||b.sourceLabel||b.source||(linked?catalogSourceLabel(linked):b.chosenFrom?'来自本机的书目选择':'');
 const source=unverifiedLink?(catalog?'关联目录与这册 ISBN 无法核对，来源待核实':'找不到关联目录，来源待核实'):declaredSource;
 const sourceURL=linked?.catalogEvidence?.isbn===isbn?linked?.sourceUrl||'':'';

 const sourceLink=/^https:\/\/openlibrary\.org\/books\/OL[0-9]+M(?:\/|$)/.test(sourceURL)?` <a href="${tx(sourceURL)}" rel="noreferrer" target="_blank">打开书目页</a>`:'';
 // The illustration from the detail design belongs only to the bundled demo; never replace a recorded photo.
 const cover=b.demo===true&&id==='demo-ocean-whale'&&b.photo===A+'samples/books/sample-book-ocean-whale-design.webp'
  ?A+'samples/books/sample-book-ocean-whale-detail-design.webp':b.photo;
 const fold=(title,kind,content,anchor='')=>`<details class="m24-fold"${anchor?' id="'+anchor+'"'+(u.hash==='#'+anchor?' open':''):''}><summary>${icon(kind)}<span>${title}</span>${icon('chevron-down')}</summary><div>${content}</div></details>`;
 return mast(writable?btn('编辑',bookCopyEditorURL('/books/'+key+'/edit',q,b)||booksURL('/books/'+key+'/edit',q,{from:bookListOrigin(q)}),'m24-edit'):'')+
 `<section class="m24-hero">
 ${media('decorations/m24-detail-vine-original.webp','m24-plant')}${media('backgrounds/bg-book-detail-original-shelf.webp','m24-plush')}
 <div class="m24-cover-wrap">${media('backgrounds/bg-book-detail-original-pedestal.webp','m24-pedestal')}${img(cover,b.name,'m24-cover')}<div class="m24-cover m24-empty"${pic(b.photo)?' hidden':''}>${icon('book-closed')}<span data-m24-cover-message>封面待补</span></div></div>
 <div class="m24-meta"><h2>${tx(b.name)}</h2><p>${tx([b.edition||b.medium,b.author].filter(Boolean).join(' · ')||'版本与作者待补')}</p>
 ${growth.length?`<div class="m24-tags">${growth.map(tag=>{const chosen=observationTheme(tag);return '<a href="'+tx(growthNode(chosen.tag,chosen.observationFocus))+'">'+growthIcon(chosen.tag)+tx(tag)+'</a>';}).join('')}</div>`:''}
 <div class="m24-stock"><p><span class="m24-stock-mark" aria-hidden="true"></span>${tx([stock,b.position&&(stock==='在家'?b.position:'原存放 '+b.position)].filter(Boolean).join(' · '))}</p>
 ${purchase?`<a href="${tx(purchaseHref)}" aria-label="${setPurchase?'查看套装的购买详情':'查看这册的购买详情'}，${tx(price)}"><span class="m24-stock-mark is-price" aria-hidden="true"></span><strong>${tx(price)}</strong></a>`:missingOrderHref?`<a href="${tx(missingOrderHref)}"><span class="m24-stock-mark is-price" aria-hidden="true"></span>整套购买 · 到套装主记录补充</a>`:newPurchaseHref?`<a class="m24-record-price" href="${tx(newPurchaseHref)}" aria-label="为这册登记购买，价格待补"><span class="m24-stock-mark is-price" aria-hidden="true"></span><span>价格待补</span><strong>登记</strong></a>`:`<p><span class="m24-stock-mark is-price" aria-hidden="true"></span>${price}</p>`}</div></div></section>
 <section class="m24-reading"><h2>${media('decorations/m24-reading-book-original.webp')}已经一起读了 <strong>${reading.length}</strong> 次</h2>
 ${readingScope?`<p class="m24-reading-scope" data-m24-reading-scope>同版共读汇总 · 含${tx(readingScope)}。</p>`:''}
 ${unverified?`<small>含这册 ${unverified} 条未记录版本的共读</small>`:''}
 <div class="m24-reactions"><p>${media('decorations/m24-reading-child-original.webp')}<span>孩子最近喜好</span><b>${reactionDay?tx(reaction.moods.join('、'))+' · <time datetime="'+tx(reaction.date)+'">'+tx(reactionDay)+'</time>':reading.length?'暂未记录喜好':'未读'}</b></p>
 <p>${media('decorations/m24-reading-chat-original.webp')}<span>家长评价</span><strong>${parent?tx(parent.parentReview):'暂未记录'}</strong></p></div></section>
 <div class="m24-quick"><a href="${tx(history)}">${icon('book-open')}<b> ${isbn?'同版阅读历史':'阅读历史'}</b>${arrow}</a><a href="${tx(growth.length===1?growthNode(observationTheme(growth[0]).tag,observationTheme(growth[0]).observationFocus):'/growth')}">${media('decorations/decoration-sprout.svg')}<b>相关成长主题</b>${arrow}</a></div>`+
 fold('目录与来源 · '+(b.demo?'演示资料':source&&!unverifiedLink?'已登记':'待核实'),'book-set',
 `<p>${tx([b.publisher,b.translator,b.language,b.isbn&&'ISBN '+b.isbn].filter(Boolean).join(' · ')||'书目信息待补')}</p>
 <p>来源：${tx(source||'未登记，书目信息尚未核实')}${sourceLink}</p>${unverifiedLink&&declaredSource?`<p class="muted">原来源备注：${tx(declaredSource)}</p>`:''}${b.summary?`<p>${tx(b.summary)}</p>`:''}
 <h3>目录</h3><p class="m24-lines">${tx(b.toc||'暂无已录入的目录')}</p>${b.notes?`<p>书目备注：${tx(b.notes)}</p>`:''}`)+
 fold('套装归属与更多管理','settings',
 (set.length?set.map(x=>btn(tx(x.name),'/book-sets/'+encodeURIComponent(x.id)+(b.archived?'':'?'+new URLSearchParams({fromSetMemberDetail:memberSourceForSet(u,x)})),'tiny m24-member-set')).join(' '):'<p>未关联现有套装</p>')+
 (b.archived?'<p>归档图书仅供查阅，阅读与账目仍保留。</p>':'')+
 (!b.archived?`<div class="actions">${btn('内容比较','/books/compare?'+new URLSearchParams({left:compareBookRef('owned',id),fromBookCompare:u.pathname+u.search}),'tiny m24-compare-action')}${writable?control('加入想读','wishlist-book',id,'tiny'):''}</div>`:'')+
 (writable?form('book-custody',id,`<h2>${stock==='借出'?'登记归还':'登记借出'}</h2><input type="hidden" name="expected" value="${b._rev??(b.demo?0:1)}"><input type="hidden" name="action" value="${stock==='借出'?'return':'loan'}">`+
 (stock==='借出'&&b.loanNote?`<p>借阅备注：${tx(b.loanNote)}</p>`:'')+field(stock==='借出'?'归还备注（选填）':'借阅备注（选填）','loanNote','','text','maxlength="240"'),stock==='借出'?'确认已归还':'确认借出'):'')+
 (canEdit&&stock!=='借出'?`<div class="actions">${b.archived?'':control('归档图书','archive','books:'+id,'tiny')}${control('删除这册','delete','books:'+id,'tiny danger')}</div>`:''),'m24-compare-actions')+
 `<footer class="m24-bottom" aria-label="共读常用操作">${writable?btn(icon('book-open')+'记录一次共读','/reading-logs/new?bookId='+key+'&returnTo='+encodeURIComponent(u.pathname+u.search),'primary'):''}${btn(icon('clock')+'查看这册记录',copyHistory,'m24-history')}</footer>`+
 (b.demo?'<small class="m24-demo">M24 · 演示数据</small>':'');
}
function recommendationReadReturn(values){
 const params=recommendationReturnParams(values,'owned');
 return params?'/books/recommendations?'+params:'';
}
function bookRecommendationISBNReturn(query,book,{set=false}={}){
 const evidence=query.getAll('fromRecommendationISBN'),expected=isbnKey(book?.isbn);
 if(!expected||book.deleted||(book.format==='set')!==set||query.size!==2||evidence.length!==1||evidence[0]!==expected)return '';
 const filters=recommendationReturnParams(query.getAll('fromRecommendation'),'discover');
 if(!filters)return '';
 filters.set('isbn',expected);filters.set('checked','1');
 return '/books/recommendations?'+filters+'#m28-lookup';
}
function catalogReadingReturn(row,query){
 const params=new URLSearchParams(),isbn=isbnKey(row.isbn);
 const local=query.getAll('fromLocalISBN'),discovery=recommendationReturnParams(query.getAll('fromRecommendation'),'discover');
 if(isbn&&local.length===1&&local[0]===isbn)params.set('fromLocalISBN',isbn);
 if(discovery)params.set('fromRecommendation',String(discovery));
 const wish=catalogWishParam(query,row);if(wish)params.set('wishDetail',wish);
 return '/catalog/books/'+encodeURIComponent(row.id)+(params.size?'?'+params:'');
}
export function catalogReadingHistoryHref(row,query){
 const back=catalogReadingReturn(row,query);
 return '/reading-logs?'+new URLSearchParams({editionId:row.id,...(back.includes('?')?{returnTo:back}:{})});
}
function catalogHistoryReturn(values,catalog){
 if(!catalog||catalog.archived||values.length!==1||values[0].length>12000)return '';
 const path='/catalog/books/'+encodeURIComponent(catalog.id),value=values[0];
 if(!value.startsWith(path+'?'))return '';
 const u=new URL(value,'https://local.invalid'),keys=[...u.searchParams.keys()];
 if(u.pathname!==path||u.hash||new Set(keys).size!==keys.length||
  keys.some(k=>!['fromLocalISBN','fromRecommendation','wishDetail'].includes(k)))return '';
 const back=catalogReadingReturn(catalog,u.searchParams);
 return back.includes('?')?back:'';
}
function localBookReturn(value,id){
 const path='/books/'+encodeURIComponent(id);
 if(typeof value!=='string'||!(value===path||value.startsWith(path+'?')))return '';
 const u=new URL(value,location.origin);
 return u.origin===location.origin&&u.pathname===path?u.pathname+u.search:'';
}
const m29Glyph=(key)=>{
 const paths={date:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18"/>',people:'<circle cx="9" cy="7" r="3"/><path d="M2 21v-3a7 7 0 0 1 14 0v3M16 4a3 3 0 0 1 0 6m2 3c3 1 4 3 4 7"/>',person:'<circle cx="12" cy="7" r="4"/><path d="M4 22v-1a8 8 0 0 1 16 0v1"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6l3 2"/>'};
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+paths[key]+'</svg>';
};
const readingRowAnchor=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id)?'m29-reading-'+id:'';
const readingCollection=()=>({
 books:[...list('books'),...list('books',{archive:true})].filter(x=>x.format!=='set'),
 editions:[...list('editions'),...list('editions',{archive:true})],childId:state.settings.childId
});
export function readingHistoryReturn(value,id){
 const prior=readingListReturn(value);
 if(!prior)return '';
 const u=new URL(prior,'https://local.invalid'),anchor=readingRowAnchor(id);
 const present=anchor&&filterReading(list('reading'),u.searchParams,readingCollection()).rows.some(row=>row.id===id);
 return u.pathname+u.search+(present?'#'+anchor:'');
}
function bookReadingHistory({url:u,canEdit=true}){
 const q=u.searchParams,sources=readingCollection(),{books,editions}=sources;
 const {id,eid,book,edition,catalog,invalid,base,rows}=filterReading(list('reading'),q,sources);
 const invalidSelection=invalid&&!!readingSelection(q,books,editions).invalid;
 const scopes=q.getAll('archiveScope'),scopeToken=scopes.length===1?scopes[0]:'';
 const archiveOrigin=archiveReadingReturn(scopeToken,book),shelfBack=shelfEntryReturn(q);
 const catalogBack=!invalidSelection&&!book?catalogHistoryReturn(q.getAll('returnTo'),catalog):'';
 const back=archiveOrigin||shelfBack||(book?localBookReturn(q.get('returnTo'),id)||'/books/'+encodeURIComponent(id):catalogBack||localEditionReturn(q.get('returnTo'),edition,books)||(catalog?'/catalog/books/'+encodeURIComponent(eid):'/bookshelf'));
 const shelfScope=shelfBack?new URL(shelfBack,u.origin).searchParams:null;
 if(shelfScope){
  shelfScope.set('fromShelf','1');
  if(!invalidSelection){if(id)shelfScope.set('bookId',id);if(eid)shelfScope.set('editionId',eid);}
 }
 const reset=shelfScope?'/reading-logs?'+shelfScope:invalidSelection?'/reading-logs':'/reading-logs'+(id||eid?'?'+new URLSearchParams({...(id?{bookId:id}:{}),...(eid?{editionId:eid}:{}),...(archiveOrigin?{archiveScope:scopeToken}:q.get('returnTo')?{returnTo:back}:{})}):'');
 const history=u.pathname+u.search;
 const create='/reading-logs/new?'+new URLSearchParams({history,...(book?{bookId:id}:catalog&&!catalog.archived?{editionId:eid}:{})});
 const canCreate=canEdit&&!invalid&&(!book||!book.archived)&&(!eid||book||catalog&&!catalog.archived);
 const mast=`<header class="m29-head"><a href="${tx(back)}" aria-label="返回">${icon('back')}</a><h1>我们的共读时光</h1>${media('decorations/m29-shelf-original.webp','m29-art')}</header>`;
 if(invalid)return mast+blank('筛选条件无法匹配',`<p>图书、版本、日期或喜好条件无效。请清除筛选后重新选择。</p>`+btn('清除筛选',reset,'primary'));
 const group=(symbol,label,value,body)=>`<details class="m29-picker" name="m29-filter"><summary>${symbol}<span>${label} · ${tx(value)}</span></summary><form data-form="reading-filter" class="m29-filter-body">${body}<button type="submit" class="btn primary tiny">应用</button></form></details>`;
 const from=q.get('from')||'',to=q.get('to')||'',reaction=q.get('reaction')||'',caregiver=q.get('caregiver')||'';
 const people=[...new Set(base.map(r=>r.caregiver).filter(x=>typeof x==='string'&&x))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
 const versions=new Map(books.filter(b=>isbnKey(b.isbn)).map(b=>['edition-'+isbnKey(b.isbn),b]));
 for(const x of editions)versions.set(x.id,x);
 const placeLabel=b=>b.name+' · '+(b.archived?'归档':b.position||bookInventory(b));
 const versionLabel=b=>[b.edition,isbnKey(b.isbn)].filter(Boolean).join(' · ')||'版本未登记';
 const copiesByLabel=new Map();
 for(const b of books){
  const key=placeLabel(b),group=copiesByLabel.get(key)||[];
  group.push(b);copiesByLabel.set(key,group);
 }
 const exactLabels=new Map();
 for(const [place,group] of copiesByLabel)if(group.length>1){
  for(const b of group){
   const version=versionLabel(b), peers=group.filter(x=>versionLabel(x)===version);
   const short=b.id.slice(-6), unique=peers.filter(x=>x.id.slice(-6)===short).length===1;
   exactLabels.set(b.id,place+' · '+version+(peers.length>1?' · 记录 '+(unique?short:b.id):''));
  }
 }
 const options=[['','全部图书'],...books.map(b=>['bookId~'+b.id,exactLabels.get(b.id)||placeLabel(b)]),...[...versions].map(([key,b])=>['editionId~'+key,b.name+' · 同版'+(isbnKey(b.isbn)?' '+isbnKey(b.isbn):'')])];
 const filters=`<div class="m29-filter-row">${group(m29Glyph('date'),'日期',from||to||reaction?'已选':'全部',nativeDateField('从','from',from,{allowManual:true})+nativeDateField('到','to',to,{allowManual:true})+select('孩子喜好','reaction',[['','全部'],...readingMoods],reaction)+'<p class="m29-date-error" id="m29-date-error" data-m29-date-error role="status" hidden></p>')}
 ${group(icon('book-open'),'书籍',book?.name||edition?.name||'全部',select('选择图书或版本','readingScope',options,id?'bookId~'+id:eid?'editionId~'+eid:''))}
 ${group(m29Glyph('people'),'陪读者',caregiver||'全部',select('陪读者','caregiver',[['','全部'],...new Set([...people,...(caregiver?[caregiver]:[])])],caregiver))}</div>`;
 const cleared=shelfScope?!!(from||to||reaction||caregiver):history!==reset;
 const scope=book||edition?`<div class="m29-scope"><span>${tx(book?exactLabels.get(book.id)||book.name:edition.name)} · ${book?'只看这册':'已确认的同版共读'}</span>${cleared?btn('清除条件',reset,'tiny'):''}</div>`:'';
 const local=day(),previous=new Date(local+'T00:00:00Z');previous.setUTCDate(previous.getUTCDate()-1);
 const yesterday=previous.toISOString().slice(0,10);
 const stamp=new Intl.DateTimeFormat('zh-CN',{month:'numeric',day:'numeric',timeZone:'UTC'});
 const weekday=new Intl.DateTimeFormat('zh-CN',{weekday:'short',timeZone:'UTC'});
 const fullStamp=new Intl.DateTimeFormat('zh-CN',{dateStyle:'long',timeZone:'UTC'});
 const dateLabel=key=>{const date=new Date(key+'T00:00:00Z');return (key.slice(0,4)===local.slice(0,4)?stamp:fullStamp).format(date)+'（'+weekday.format(date).replace('星期','周')+'）';};
 const groups=new Map();
 for(const row of rows){const date=isoDate(row.date)?row.date:'';if(!groups.has(date))groups.set(date,[]);groups.get(date).push(row);}
 const sameDayOrder=sameDayReadingOrdinals(base);
 const copyById=new Map(books.map(b=>[b.id,b])),editionById=new Map(editions.map(b=>[b.id,b]));
 const details=(r)=>{
  const physical=copyById.get(r.bookId),outside=editionById.get(r.editionId);
  const snap=isbnKey(r.isbn),candidate=physical||outside;
  const src=r.source&&r.source!=='自有'?r.source:'';
  const current=isbnKey(candidate?.isbn);
  const stale=!!snap&&!!candidate&&snap!==current;
  const unrecordedVersion=!snap&&!!current;
  const verifiedCover=candidate&&!stale&&!unrecordedVersion?candidate.photo:'';
  const photo=img(r.photo||verifiedCover,'','m29-cover');
  const title=r.name||'书名未记录',to='/reading-logs/'+encodeURIComponent(r.id)+'?'+new URLSearchParams({history,mode:'view'});
  const theme=readingGrowthTheme(r,physical&&!physical.archived?physical:null);
  const mood=r.mood||'喜好未记录',minutes=typeof r.minutes==='number'&&Number.isFinite(r.minutes)&&r.minutes>0?r.minutes+'分钟':'未记录';
  const portrait=photo||`<span class="m29-cover m29-fallback">${icon('book-closed')}<small>封面未记录</small></span>`;
  // Keep historical details without assuming an ISBN that was not recorded.
  const cover=physical&&!physical.archived&&!stale&&!unrecordedVersion?`<a class="m29-artwork" href="/books/${encodeURIComponent(physical.id)}?${tx(new URLSearchParams({readingCoverHistory:history,readingCoverRow:r.id}))}" aria-label="查看${tx(displayBookTitle(title))}的图书详情">${portrait}</a>`:`<span class="m29-artwork">${portrait}</span>`;
  const anchor=readingRowAnchor(r.id);
  return `<article class="item m29-item"${anchor?' id="'+anchor+'"':''}>${cover}<a class="m29-entry" href="${tx(to)}">
   <div class="m29-title"><h3>${tx(displayBookTitle(title))}</h3>${observationTheme(theme)?`<span data-m29-theme>${media('decorations/decoration-leaf.svg')}${tx(theme)}</span>`:''}${arrow}</div>
   <div class="m29-badges"><span class="${r.progress==='读完了'?'m29-finished':''}">${icon('book-open')}${tx(r.progress||'进度未记录')}</span>${src?`<span>${tx(src)}</span>`:''}${stale?'<span>历史版本</span>':unrecordedVersion?'<span>版本未记录</span>':''}${sameDayOrder.has(r.id)?`<span data-m29-same-day>同日记录 ${sameDayOrder.get(r.id)}</span>`:''}</div>
   <div class="m29-meta"><span>${m29Glyph('person')}${tx(r.caregiver||'陪读者未记')}</span><span class="m29-mood${mood==='喜欢'||mood==='很喜欢'?' liked':''}${mood==='很喜欢'?' m29-very-liked':''}">${mood==='喜欢'||mood==='很喜欢'?'♥':'♡'} ${tx(mood)}</span><span>${m29Glyph('clock')}${tx(minutes)}</span></div></a></article>`;
 };
 const timeline=[...groups].map(([key,entries])=>`<section class="m29-day"><h2><b>${key===local?'今天':key===yesterday?'昨天':key?'更早':'日期未记录'}</b>${key?`<time datetime="${key}">${tx(dateLabel(key))}</time>`:''}</h2>${entries.map(details).join('')}</section>`).join('');
 return mast+filters+scope+(timeline?`<div class="m29-timeline">${timeline}</div>`:blank('还没有符合条件的共读记录',media('ui/ui-state-empty-reading.svg','m29-empty')+(cleared?btn('清除条件',reset,'tiny'):'')+(!canCreate&&canEdit?btn('去书架选一本','/bookshelf','tiny'):'')))+
  (canCreate?`<div class="m29-footer">${btn(icon('book-open')+' 记一次共读',create,'primary')}</div>`:'');
}
function localEditionReturn(value,edition,books){
 const id=edition&&books.find(b=>isbnKey(edition.isbn)&&isbnKey(b.isbn)===isbnKey(edition.isbn)&&localBookReturn(value,b.id))?.id;
 return id?localBookReturn(value,id):'';
}
const bookPath=b=>(b.format==='set'?'/book-sets/':'/books/')+b.id;
function bookCard(b,sub='',side='',anchor=''){
 return `<article class="item book-feature"${anchor?' id="'+tx(anchor)+'"':''}>${b.photo?img(b.photo,b.name,'cover'):'<div class="cover no-cover">📘</div>'}<div class="grow"><h2>${tx(b.name)}</h2><p class="muted">${tx([b.author,b.language,b.edition].filter(Boolean).join(' · ')||'书目信息待核实')}</p>${b.tag?`<span class="pillcount">${tx(b.tag)}</span>`:''}${sub?`<p class="muted">${tx(sub)}</p>`:''}</div>${side}</article>`;
}
const versionFields=['name','author','translator','publisher','edition','isbn','language','tag','toc','summary','medium','minMonths','maxMonths'];
const pathForDraft=(id,step='review')=>'/books/drafts/'+encodeURIComponent(id)+'/'+step;
const related=q=>candidates(list('books'),q,{archive:list('books',{archive:true})});
const titleHintPanel=(similar,note)=>similar.length?'<section class="m26-title-hints"><b>也可以核对相近书名</b><p>'+note+'</p><div>'+similar.map(name=>control(tx(name),'book-check-title-hint',name,'tiny')).join('')+'</div></section>':'';

function matches({id,url:u,canEdit=true}){
 const d=one('drafts',id),shelf=canEdit?bookDraftShelf(u.searchParams):'',header=`<header class="m22-head"><a href="${!canEdit?'/bookshelf':shelf?bookDraftShelfBack(shelf,d?.kind==='books'?id:''):d?bookDraftContinuationLink('/books/new?draftId='+encodeURIComponent(id),u.searchParams,d):'/drafts'}" class="m22-back" ${shelf&&d?.kind==='books'?'data-book-draft-return':''} aria-label="${shelf?'返回草稿箱':'返回'}">${icon('back')}</a><h1>确认书目版本</h1>${media('decorations/m22-matches-shelf-original.webp','m22-decor')}</header>`;
 if(!canEdit)return header+blank('只读成员不能确认书目版本',btn('回书架','/bookshelf','tiny capture-return'));
 if(!d||d.kind!=='books')return header+blank('没有找到这次录入草稿',shelf?btn('回草稿箱',bookDraftShelfBack(shelf),'tiny capture-return'):btn('重新录入','/books/new','primary'));
 const p=u.searchParams,q=bookMatchQuery(p,d),hits=matchCandidates(list('books'),list('books',{archive:true}),list('editions'),q);
 const queryText=(p.get('q')||'').trim().slice(0,140),searchISBN=isbnKey(queryText);
 const conflictingSearch=q.verified&&searchISBN&&searchISBN!==q.verified;
 const similar=queryText&&!q.isbn&&!q.invalid&&!hits.length?nearbyBookTitles([...list('books'),...list('editions')],queryText):[];
 const clearSearch=new URL(u);clearSearch.searchParams.delete('q');clearSearch.searchParams.set('search','1');
 const options=hits.filter(h=>h.selectable),requested=p.get('pick'),ambiguous=options.length>1&&!q.isbn&&!q.verified;
 const h=options.find(x=>x.key===requested||x.source==='owned'&&x.book.id===requested)||(!requested?options.find(x=>x.book.id===d.chosenFrom&&x.source===(d.editionSelection?.source||'owned'))||(!ambiguous?options[0]:null):null);
 const evidence=bookDraftEvidenceURL('/books/check',p,d,{from:'matches'}),coverKind=d.photo&&d.photo===d.editionSelection?.cover?'候选版本封面':d.editionNeedsReview||d.chosenFrom&&!d.editionSelection?'待核对的封面':d.photo?.startsWith('/api/media/')?'你拍摄的封面':'草稿封面';
 const owned=list('books');
 const makeCard=(x,i)=>{
  const b=x.member?{name:x.member.name,photo:x.linked?.photo}:x.book,key=isbnKey(b.isbn),match=h?.key===x.key;
  const stock=key?owned.filter(a=>isbnKey(a.isbn)===key&&(a.format||'single')===(x.book.format||'single')):[];
  const ownLabel=stock.length?'已登记同版 '+stock.length+' 册'+(stock.some(g=>bookInventory(g)==='借出')?'（含借出）':''):'';
  const from=x.source==='member'?'套装册目 · 仅供核对':x.source==='archive'?'历史藏书 · 非当前库存':x.source==='catalog'?'馆外目录 · '+(x.book.provenance||'本机登记'):x.book.demo?'演示书目库 · 本机藏书':'本机藏书记录';
  const title=(x.selectable?'候选版本 ':'核对线索 ')+(i+1)+(x.selectable&&i===0&&!ambiguous?'（推荐）':'');
  const metadata=x.source==='member'?`<p>可能属于「${tx(x.book.name)}」；${x.linked?tx(bookInventory(x.linked)):'未核实单册，不能当作库存'}。</p>`:`
   <dl><div><dt>作者：</dt><dd>${tx(b.author||'未填写')}</dd></div><div><dt>出版社：</dt><dd>${tx(b.publisher||'未填写')}</dd></div>
   <div><dt>版本：</dt><dd>${tx([b.edition,b.medium].filter(Boolean).join(' · ')||'待确认')}</dd></div>
   <div><dt>译者：</dt><dd>${tx(b.translator||'未填写')}</dd></div><div><dt>ISBN：</dt><dd>${tx(key||'待核实')}</dd></div></dl>`;
  const inner=`<span class="pillcount">${tx(title)}</span><span class="m22-radio" aria-hidden="true">${match?'✓':x.selectable?'○':''}</span>
   <div class="m22-card-body">${img(b.photo,b.name,'m22-cover')||'<div class="m22-cover m22-placeholder">无封面</div>'}<div><h2>${tx(b.name)}</h2>${metadata}</div></div>
   <div class="m22-source"><span>${tx(from)}</span>${ownLabel?`<span class="m22-owned">${tx(ownLabel)}</span>`:''}${!x.selectable&&x.source!=='member'&&x.source!=='archive'?'<span>仅比较，不可选用</span>':''}</div>`;
  return x.selectable?`<a class="book-choice${match?' selected':''}" href="${tx(withQ(u,'pick',x.key))}"${match?' aria-current="true"':''}>${inner}</a>`:`<article class="book-choice evidence-only">${inner}</article>`;
 };
 const cards=options.map(makeCard).join(''),other=hits.filter(x=>!x.selectable),clues=other.map((x,i)=>makeCard(x,options.length+i)).join('');
 return header+`<p class="m22-note">ⓘ ${d.editionNeedsReview?'旧版资料待复核，请对照手中这本书。':'请对照手中的书，不会自动入库。'}</p>`+
 (d.photo?`<section class="m22-draft-cover"><span>${icon('camera')} ${tx(coverKind)}</span>${img(d.photo,'草稿封面','m22-draft-photo')}</section>`:'')+
 (q.verified?`<p class="m22-isbn-note">已核验 ISBN：${tx(q.verified)}。只可选用同版。</p>`:q.isbn?`<p class="m22-isbn-note">查询 ISBN：${tx(q.isbn)}。请与实物核对。</p>`:'')+
 (conflictingSearch?'<p class="m22-isbn-note" data-m22-search-conflict>未采用搜索的 ISBN '+tx(searchISBN)+'；仍以已核验 ISBN 为准。要更正实物 ISBN，请选「都不是，手动录入」。</p>':'')+
 (ambiguous&&!h?'<p class="m22-isbn-note" data-m22-ambiguous>仅凭书名无法确认是哪一版，请按你手里的书选择。</p>':'')+
 (q.invalid?note('ISBN 校验未通过，请更正或手动录入。'):cards||blank('没有可核实的候选书目','<p class="muted">可按书名查找已有记录，也可以手动录入。</p>'))+
 `<div class="m22-actions">${h&&canEdit?control('选择此版本 ›','select-edition',h.key,'primary'):''}${canEdit?control('都不是，手动录入','reject-edition',d.id,''):''}</div>`+
 (clues?`<details class="m22-clues"><summary>查看 ${other.length} 条核对线索</summary><div>${clues}</div></details>`:'')+
 `<details class="m22-more"${q.invalid||queryText||p.get('search')==='1'?' open':''}><summary>搜索其它书目</summary>
  <form data-form="search" role="search" class="search">${icon('search')}<input type="search" aria-label="补充书名或有效 ISBN" name="q" maxlength="140" placeholder="补充书名或有效 ISBN" value="${tx(queryText)}"><button class="btn tiny" type="submit">搜索</button></form>
  ${queryText?'<a class="btn tiny m22-clear-search" data-m22-clear href="'+tx(clearSearch.pathname+clearSearch.search)+'">清除搜索词</a>':''}
  ${titleHintPanel(similar,'选中只填回搜索框，不会选择版本或修改草稿。')}</details>
 <div class="m22-tail">${btn('查看重复证据',evidence,'tiny')}${q.isbn?btn('查馆外书目','/books/recommendations?mode=discover&isbn='+encodeURIComponent(q.isbn),'tiny'):''}</div>
 ${demo()?'<p class="m22-demo">M22 · 演示数据</p>':''}`;
}
function duplicates({url:u,canEdit=true}){
 const p=u.searchParams,draftIds=p.getAll('draftId'),x=draftIds.length===1?one('drafts',draftIds[0]):null,draft=x?.kind==='books'?x:null;
 if(draftIds.length&&(!draft||!canEdit))return heading('买前查重')+blank(canEdit?'无法核实这份图书草稿':'只读成员不能查看录入草稿',canEdit?btn('回草稿箱',bookDraftShelfBack(bookDraftShelf(p)),'tiny capture-return'):btn('回书架','/bookshelf','tiny capture-return'));
 const catalog=list('editions'),active=list('books'),archive=list('books',{archive:true});
 const candidate=draft?null:catalog.find(b=>b.id===p.get('candidateId'));
 const q=bookCheckQuery(p,draft,candidate),results=checkBookGroups(active,archive,catalog,q);
 const {exact,editions,members,topics,history,unknown}=results,valid=q.has&&!q.invalid&&!q.conflict;
 const cmp=[...new Set([...exact,...editions].map(h=>h.book.id))];
 const detail=(b,anchor='')=>{
  const src=new URL(bookDraftEvidenceURL('/books/check',p,draft),u.origin).searchParams;
  if(src.get('from')==='matches')src.set('checkFrom','matches');
  src.set('from','check');
  if(anchor)src.set('checkEvidenceRow',anchor);
  return bookPath(b)+'?'+src;
 };

 const catalogSource=!p.has('draftId')&&catalogEvidenceReturn(p);
 const selections=catalogSource?{left:compareBookRef('catalog',catalogSource.id),...(cmp.length?{right:compareBookRef('owned',cmp[0])}:{})}:
  cmp.length>=2?{left:compareBookRef('owned',cmp[0]),right:compareBookRef('owned',cmp[1])}:cmp.length?{left:compareBookRef('owned',cmp[0])}:{};
 const comparePath=bookDraftEvidenceURL('/books/compare',p,draft,selections);
 const toDraft=step=>bookDraftEvidenceURL(pathForDraft(draft.id,step),p,draft);
 const typedBack=draft?p.get('from')==='matches'?toDraft('matches'):toDraft('review'):(!p.has('draftId')&&wishlistCheckReturn(p))||catalogSource?.href||(!p.has('draftId')&&bookSetCheckReturn(p,canEdit));
 const managedBack=!typedBack&&!p.has('draftId')&&bookManagementCheckParams(p);
 const shelfBack=!typedBack&&!managedBack&&!p.has('draftId')?shelfEntryReturn(p):'';
 const back=typedBack||(managedBack?'/books'+(managedBack.size?'?'+managedBack:''):shelfBack||'/bookshelf');
 const intake='/books/new'+(draft?'?draftId='+encodeURIComponent(draft.id):'');
 const publicTitle=q.name||exact[0]?.book.name||'';
 const identity=new URLSearchParams({...publicTitle?{title:publicTitle}:{},...q.isbn?{isbn:q.isbn}:{}});
 const intakeQuery=valid?new URLSearchParams(identity):new URLSearchParams();intakeQuery.set('from','check');
 if(shelfBack)for(const [k,v] of shelfCheckContext(new URL(shelfBack,u.origin).searchParams))intakeQuery.set(k,v);
 const hint=draft?bookDraftContinuationLink(intake,p,draft):intake+'?'+intakeQuery;
 const wishlistPath='/books/wishlist'+(valid&&identity.size?'?'+identity:'');
 const copyLabels=new Map(),copyPlaces=new Map();
 if(exact.length>1){
  const place=b=>String(b.position||'').trim();
  for(const {book:b} of exact){const k=normText(place(b));copyPlaces.set(k,(copyPlaces.get(k)||0)+1);}
  const code=b=>b.id.slice(-6),codeCounts=new Map();
  for(const {book:b} of exact){const k=code(b);codeCounts.set(k,(codeCounts.get(k)||0)+1);}
  for(const {book:b} of exact){
   const position=place(b),unique=position&&copyPlaces.get(normText(position))===1;
   copyLabels.set(b.id,[position||'位置未记录',unique?'':'记录 '+(codeCounts.get(code(b))===1?code(b):b.id)].filter(Boolean).join(' · '));
  }
 }
 const row=(h,anchor='')=>bookCard(h.member?{...h.member,photo:one('books',h.member.bookId)?.photo}:h.book,
   [h.type,h.member?'册目线索，不计库存':h.held?bookInventory(h.book):'曾经拥有，不计当前库存',h.reason,!h.member&&h.held&&copyLabels.get(h.book.id)].filter(Boolean).join(' · '),
   h.held?btn(h.member?'看套装':'详情',detail(h.book,anchor),'tiny'):'',anchor);
 const fold=(label,asset,rows,group='',countLabel='条')=>{
  const counts=new Map();
  for(const h of rows)if(h.held)counts.set(h.book.id,(counts.get(h.book.id)||0)+1);
  const rowAnchor=h=>h.held&&counts.get(h.book.id)===1?checkEvidenceName(group,h.book.id):'';
  const open=rows.some(h=>rowAnchor(h)&&u.hash==='#'+rowAnchor(h));
  return `<details class="m26-fold"${open?' open':''}${rows.length?'':' data-empty'}><summary>${media(asset)}<b>${label} <small>（${rows.length} ${countLabel}）</small></b>${icon('chevron-down')}</summary><div>${rows.length?rows.map(h=>row(h,rowAnchor(h))).join(''):'<p class="muted">暂无这类证据</p>'}</div></details>`;
 };
 const wishScope=!p.has('draftId')&&p.getAll('showCopies').length===1&&p.get('showCopies')==='1'&&wishlistCheckContext(p);
 const wishCopy=wishScope&&one('wishlist',wishScope.id),wishCopyISBN=wishlistExactISBN(wishCopy);
 const copyAnchor=h=>h?checkEvidenceAnchor('exact',h.book.id,exact):'';
 const selectedCopy=exact.slice(1).some(h=>copyAnchor(h)&&u.hash==='#'+copyAnchor(h));
 const openCopies=selectedCopy||!!wishCopy&&wishCopy.status!=='已购买'&&!!q.isbn&&q.isbn===wishCopyISBN;
 const first=exact[0]?.book,firstAnchor=copyAnchor(exact[0]);
 const firstBlock=first?`<section class="m26-match"${firstAnchor?' id="'+tx(firstAnchor)+'"':''}><span class="m26-badge">✓ 同版已有</span>
   <div class="m26-book">${img(first.photo,first.name,'m26-cover')||'<span class="m26-cover m26-fallback" role="img" aria-label="封面待补">▤</span>'}
   <div><h2>《${tx(first.name.replace(/^《|》$/g,''))}》</h2><p>作者：${tx([first.author,first.translator].filter(Boolean).join(' · ')||'待补')}</p>
   <p>出版社：${tx(first.publisher||'待补')}</p><p>版本：${tx([first.medium,first.edition].filter(Boolean).join(' · ')||'待核实')}</p>
   <p>ISBN：${tx(first.isbn)}</p><b class="m26-proof">✓ 证据：同版 ISBN 一致</b></div></div>
   <div class="m26-stock">${media('decorations/decoration-little-book.svg')}<span>我的藏书：已有 ${exact.length} ${exact.every(h=>h.book.format==='set')?'套':exact.every(h=>h.book.format!=='set')?'册':'份'}${exact.some(h=>bookInventory(h.book)==='借出')?'（含借出）':'（同一版本）'}<br><small data-m26-shown-stock>当前展示${first.format==='set'?'套装':'副本'}：${tx([bookInventory(first),copyLabels.get(first.id)].filter(Boolean).join(' · '))}</small></span>${btn('查看藏书 ›',detail(first),'tiny')}</div>
   ${exact.length>1?`<details class="m26-copies"${openCopies?' open':''}><summary>查看其它同版记录</summary>${exact.slice(1).map(h=>row(h,copyAnchor(h))).join('')}</details>`:''}</section>`:'';
 const other=editions.length+members.length+topics.length+history.length;
 const similar=valid&&!draft&&!candidate&&!q.isbn&&!exact.length&&!other?nearbyBookTitles(active,q.name):[];
 const hintTitles=titleHintPanel(similar,'这不是同版或持有证据。选中只填入搜索框。');
 const feedback=q.conflict?'输入的 ISBN 与当前号码不同，请核对后重新查。':q.invalid?'ISBN 校验不通过，请更正后重新查。':p.has('draftId')&&!draft?'原草稿已不可用，可独立查询，不会更改原记录。':'';
 const top=`<header class="m26-head"><a class="m26-back" href="${tx(back)}"${managedBack?' aria-label="返回图书管理"':shelfBack?' aria-label="返回书架"':''}>${icon('back')}返回</a><a class="m26-brand" href="/today">${media('decorations/decoration-whale.svg')}小鲸成长屋</a>${media('decorations/m26-check-shelf-original.webp','m26-shelf-decor')}<h1>买前查重与重复结果</h1></header>
 <div class="m26-query">
 <form data-form="book-check" role="search">${icon('search')}<input name="q" type="search" maxlength="140" aria-label="搜索书名或 ISBN" placeholder="书名 / ISBN" value="${tx(q.input)}"><button type="submit" class="m26-submit" aria-label="查重">${icon('search')}<span>查重</span></button></form>
 ${control(captureIcon('barcode')+' 扫 ISBN','book-check-scan','','m26-capture')}${canEdit?control(captureIcon('camera')+' 拍封面','book-check-cover',hint,'m26-capture m26-photo-link') :''}</div>`;
 const againSource=new URLSearchParams(p);
 againSource.delete('isbn');againSource.delete('candidateId');againSource.delete('q');
 if(q.name&&q.isbn)againSource.set('q',q.name);
 const again=draft?toDraft('matches'):catalogSource||managedBack||shelfBack?bookEvidenceURL('/books/check',againSource):q.name&&q.isbn?'/books/check?'+new URLSearchParams({q:q.name}):'/books/check';
 const actions=`<div class="m26-actions">
 ${canEdit&&!q.invalid&&!q.conflict?(draft?btn(exact.length?'＋ 仍要添加副本':'继续确认草稿',toDraft('review'),'primary m26-primary'):
 exact.length?btn('＋ 仍要添加副本',hint,'primary m26-primary'):btn('＋ 加到想读清单',wishlistPath,'primary m26-primary')):''}
 <div class="m26-secondary">${valid?(draft?btn('✓ 确认不同，核对草稿',again,'m26-different'):q.isbn&&q.name?btn('✓ 改按书名核对',again,'m26-different'):canEdit&&exact.length?btn('＋ 加到想读清单',wishlistPath,'m26-different'):''):''}
 ${btn('⚖ 比较内容',comparePath,'m26-compare')}</div></div>`;
 return top+'<p class="m26-sync" role="status" data-m26-sync hidden></p><div class="m26-results" data-m26-results>'+(feedback?`<p role="status" class="m26-warning">${tx(feedback)}</p>`:'')+
 (q.invalid||q.conflict?'':firstBlock||blank(valid&&!other?'当前本机数据里没查到':valid?'当前本机数据里没查到同版':'查询你已经拥有的绘本',valid?'<p>这不是确认不重复。借阅和馆外目录不算家庭藏书。</p>':'<p>输入书名或 ISBN 查当前藏书。拍封面可在本机比较相似图片、读取候选文字，不能直接认定同版。</p>'))+
 hintTitles+(valid?fold(editions.length&&editions.every(h=>h.rank===3&&h.type.includes('ISBN 不同'))?'同作品不同版':'不同版本与书名候选','icons/book-open.svg',editions,'editions')+fold('套装包含','icons/book-set.svg',members,'members')+fold('主题相近','decorations/decoration-sprout.svg',topics,'topics','本')+
 (history.length?fold('曾经拥有','decorations/decoration-little-book.svg',history):'')+
 (unknown?`<p class="m26-warning">ⓘ 有 ${unknown} 个套装的册目不全或未核实，查重可能不完整。${media('decorations/m26-check-warning-original.webp')}</p>`:''):'')+
 actions+(demo()?'<small class="m26-demo">M26 · 演示数据</small>':'')+'</div>';
}
const setMemberRowId=id=>'set-book-'+encodeURIComponent(id);
const namedSetMemberRowId=index=>'set-name-'+index;
function bookSetCheckReturn(q,canEdit){
 const origin=bookSetCheckContext(q);
 if(!origin)return '';
 const set=one('books',origin.set);
 if(!set||set.archived||set.format!=='set')return '';
 const params=origin.source,base=booksURL('/book-sets/'+encodeURIComponent(set.id),params,{batch:'',from:bookListOrigin(params)});
 const path=base+(origin.edit&&canEdit?(base.includes('?')?'&':'?')+'mode=edit':'');
 const members=Array.isArray(set.members)?set.members:[],matches=members.map((m,i)=>({m,i})).filter(({m})=>
  origin.copy?m?.bookId===origin.copy:!m?.bookId&&m?.name===origin.name);
 if(matches.length!==1)return path;
 const archivedCopy=origin.copy&&historicalBook(origin.copy);
 return path+'#'+(archivedCopy?setMemberRowId(origin.copy):namedSetMemberRowId(matches[0].i));
}
function setPriceMemberReturn(q,set){
 const tokens=q.getAll('setPriceFrom'),token=tokens[0];
 if(!set||set.archived||set.format!=='set'||tokens.length!==1||token.length>900)return '';
 const match=/^\/books\/([-A-Za-z0-9_]{1,100})(?:\?|$)/.exec(token),copy=match&&one('books',match[1]);
 if(!copy||copy.archived||copy.format==='set'||!Array.isArray(set.members)||!set.members.some(m=>m?.bookId===copy.id))return '';
 const clean=localBookReturn(token,copy.id);
 if(!clean)return '';
 const params=new URL(clean,'https://local.invalid').searchParams;
 return booksURL('/books/'+encodeURIComponent(copy.id),params,{batch:'',from:bookListOrigin(params)});
}
function memberDetailForSet(q,set){
 if(!set||set.archived||set.deleted||set.format!=='set'||!Array.isArray(set.members))return '';
 const origin=setMemberDetailOrigin(q),copy=origin&&one('books',origin.id);
 if(!copy||copy.archived||copy.deleted||copy.format==='set'||!set.members.some(member=>member?.bookId===copy.id))return '';
 return origin.href;
}
function memberSourceForSet(u,set){
 const retained=memberDetailForSet(u.searchParams,set);
 if(retained)return retained;
 if(!u.searchParams.has('fromSetMemberDetail'))return u.pathname+u.search;
 const query=new URLSearchParams(u.searchParams);
 query.delete('fromSetMemberDetail');
 return u.pathname+(query.size?'?'+query:'');
}
function setOrigin(u,id,mode='',slot=''){
 const src=u.searchParams;
 const out=new URL(booksURL('/book-sets/'+encodeURIComponent(id),src,{batch:'',from:bookListOrigin(src)}),u.origin);
 if(mode)out.searchParams.set('mode',mode);
 if(slot)out.searchParams.set('slot',slot);
 const priceMember=setPriceMemberReturn(src,one('books',id));if(priceMember)out.searchParams.set('setPriceFrom',priceMember);
 const memberDetail=memberDetailForSet(src,one('books',id));if(memberDetail)out.searchParams.set('fromSetMemberDetail',memberDetail);
 const fromAssets=assetBack(src);if(fromAssets)out.searchParams.set('assetFrom',fromAssets);
 const fromBackfill=backfillInventoryParams(u);
 if(fromBackfill)for(const [key,value] of fromBackfill)out.searchParams.set(key,value);
 const fromPurchase=purchaseInventoryContext(u,'books',id);
 if(fromPurchase){
  for(const [key,value] of new URL(fromPurchase.href,u.origin).searchParams)out.searchParams.set(key,value);
  out.searchParams.set('fromPurchaseItem',fromPurchase.id);
 }
 return out.pathname+out.search;
}
function bookSet({id,url:u,canEdit=true,canExport}){
 const q=u.searchParams,archive=q.get('from')==='archive',historical=historicalBook(id);
 const fromISBNRecommendation=bookRecommendationISBNReturn(q,historical,{set:true});
 const fromArchivedWishlist=historical?.archived&&wishlistBookReturn(q,historical);
 const fromArchivedPurchase=canEdit&&historical?.archived&&purchaseInventoryContext(u,'books',id);
 const b=archive||fromISBNRecommendation||fromArchivedWishlist||fromArchivedPurchase?historical:one('books',id),fromAssets=canExport?assetBack(q):'',fromBackfill=canEdit&&b&&!b.archived?backfillInventoryReturn(u,'books',id):'';
 const fromPurchase=canEdit&&b?purchaseInventoryContext(u,'books',id):null;
 const priceMember=setPriceMemberReturn(q,b),memberDetail=memberDetailForSet(q,b);
 const back=fromAssets||fromPurchase?.href||fromBackfill||priceMember||(memberDetail?memberDetail+'#m24-compare-actions':'')||fromISBNRecommendation||wishlistBookReturn(q,b)||catalogCopyReturn(q,b)||(archive?archiveBack(q,b,'books'):checkBack(u))||taskIntakeReturn(q)||(q.get('from')==='books'?booksURL('/books',q,{batch:''})+(b?'#'+bookRowId(id):''):bookShelfReturn(q,b?.id)||'/bookshelf');
 if(b?.archived)canEdit=false;
 const edit=canEdit&&q.get('mode')==='edit',href=(m='',n='')=>setOrigin(u,id,m,n);
 const mast=(action='')=>`<header class="m25-head"><a href="${tx(back)}" aria-label="${fromAssets?'返回照片与模型资产':fromPurchase?'返回购买详情':fromBackfill?'返回待补记录':priceMember||memberDetail?'返回单册详情':fromISBNRecommendation?'返回本机 ISBN 查询':'返回'}">${icon('back')}</a><h1>套装详情</h1>${media('decorations/m25-set-vine-original.webp','m25-leaf')}${action}</header>`;
 if(!b||b.format!=='set')return mast()+blank('未找到这个套装',btn('回图书管理',back));
 const members=Array.isArray(b.members)?b.members:[],rev=b._rev??(b.demo?0:1);
 const total=/^\d{1,3}$/.test(String(b.setCount))&&Number(b.setCount)>0?Number(b.setCount):null;
 const missing=total==null?null:Math.max(0,total-members.length);
 const namedCount=members.filter(m=>typeof m?.name==='string'&&m.name.trim()).length;
 const linkedCount=members.filter(m=>m?.bookId&&one('books',m.bookId)).length;
 const pendingNames=Math.max(0,(total??members.length)-namedCount),pendingLinks=members.length-linkedCount;
 const summaryIssues=[total==null?'总册数待核实':'',pendingNames?'待补'+pendingNames+'册（未登记册名）':'',pendingLinks?'待核对关联 '+pendingLinks+' 册':''].filter(Boolean);

 const purchase=list('purchases').find(x=>purchaseHas(x,'books',id));
 const paidForSet=purchaseItemAmount(purchase,'books',id),hasPrice=!purchase?.gift&&Number.isSafeInteger(paidForSet)&&paidForSet>=0;
 const currency=n=>'¥'+(n/100).toFixed(2);
 const price=purchase?linePayment(purchase,'books',id,currency).replace('单件待分摊','套装待分摊'):'待补';
 const setPurchaseContext=new URLSearchParams({purchaseBookId:id}),purchaseList=bookListOrigin(q);
 const setPurchaseList=new URL(booksURL('/book-sets/'+encodeURIComponent(id),q,{from:purchaseList,batch:''}),u.origin).searchParams;
 if(priceMember)setPurchaseList.set('setPriceFrom',priceMember);
 if(memberDetail)setPurchaseList.set('fromSetMemberDetail',memberDetail);
 if(setPurchaseList.size)setPurchaseContext.set('purchaseBookList',setPurchaseList);
 const purchaseHref=purchase?(fromPurchase?.id===purchase.id?fromPurchase.href:purchaseDetailURL(purchase.id,!b.archived?setPurchaseContext:undefined)):
  '/spending/purchases/new?'+new URLSearchParams({bookId:id,...Object.fromEntries(setPurchaseContext)});
 const rawSlot=q.get('slot')||'',slot=/^\d{1,2}$/.test(rawSlot)?Number(rawSlot):-1;
 const selected=slot>=0&&members[slot]&&!members[slot].bookId?members[slot]:null;
 const addAllowed=members.length<99&&(total==null||members.length<total);
 const siblings=list('books').filter(x=>x.format!=='set'&&(!x.demo||b.demo)&&!members.some(m=>m?.bookId===x.id));
 const bookLink=x=>{
  const path='/books/'+encodeURIComponent(x.id);
  if(b.archived&&(fromPurchase||fromArchivedWishlist)){
   const route=fromPurchase?new URLSearchParams(new URL(fromPurchase.href,u.origin).search):new URLSearchParams(q);
   if(fromPurchase)route.set('fromPurchaseItem',fromPurchase.id);
   route.set('via',fromPurchase?'purchase':'wishlist');route.set('setId',id);
   return path+'?'+new URLSearchParams({archiveSetLink:route});
  }
  if(archive&&b.archived){
   const scope=archiveFilters(q);scope.set('setId',id);
   return path+'?'+new URLSearchParams({archiveSetScope:scope});
  }
  const route=new URL(booksURL(path,q,{from:bookListOrigin(q),batch:''}),u.origin);
  route.searchParams.set('setId',id);if(edit)route.searchParams.set('setMode','edit');
  if(memberDetail)route.searchParams.set('fromSetMemberDetail',memberDetail);
  return route.pathname+route.search;
 };
 const detailLink=i=>href('edit',String(i))+'#m25-manage';
 const art=(photo,name,cls='')=>img(photo,name,'m25-cover '+cls)||`<span class="m25-cover m25-fallback" role="img" aria-label="暂无封面">${icon('book-closed')}</span>`;
 const setReadings=list('reading'),childId=state.settings.childId;
 const gapNote='册目未齐，查重结果可能不完整';
 const info=(m,i)=>{
  const x=m?.bookId?historicalBook(m.bookId):null;
  const named=typeof m?.name==='string'&&m.name.trim()?m.name:x?.name||'未命名册目';
  const historical=!!m?.bookId&&(!x||x.archived);
  const readCount=x&&!historical?physicalCopyReading(x,setReadings,childId).length:0;
  const reading=x?bookReading(x):'';
  const state=historical?(x?'关联副本已归档':'原关联副本已移除'):x?(reading==='常读'?'常读':readCount?'读过':reading||'未标记'):'已登记册名 · 未关联';
  const hits=related(x||{name:named}).filter(h=>h.rank>=2&&h.book.id!==id&&h.book.id!==x?.id);
  const duplicateQuery=new URLSearchParams({q:x?.isbn||named});
  if(!b.archived){
   const source=new URL(booksURL('/book-sets/'+encodeURIComponent(id),q,{batch:'',from:bookListOrigin(q)}),u.origin).searchParams;
   duplicateQuery.set('setCheck',new URLSearchParams({set:id,...(m?.bookId?{copy:m.bookId}:{name:named}),
    ...(edit?{edit:'1'}:{}),source:source.toString()}).toString());
  }
  const duplicateLink=hits.length?'<a class="btn tiny m25-duplicate-link" href="/books/check?'+tx(duplicateQuery)+
   '" aria-label="'+tx('核对「'+named+'」的重复线索')+'">核对重复线索</a>':'';
  const showDuplicateLink=edit||x&&!historical&&!b.archived;
  const ops=edit?`<div class="m25-row-tools">${m?.bookId?control('解除关联','m25-detach',i,'tiny'):btn('关联到该册',detailLink(i),'tiny')}${control('删除册目','m25-remove',i,'tiny danger')}</div>`:'';
  const readFrom=edit&&x&&!historical?booksURL('/reading-logs/new',q,{batch:'',from:bookListOrigin(q)}):'';
  const source=readFrom?btn('补录共读',readFrom+(readFrom.includes('?')?'&':'?')+new URLSearchParams({bookId:x.id,fromSet:id,setMode:'edit'}),'tiny'):'';
  const cardTop=`${art(x?.photo,named)}<span><b>${tx(named)}</b><span class="m25-badges"><small class="${state==='常读'||state==='读过'?'is-read':''}">${tx(state)}</small>${hits.length?'<small class="is-dup">重复候选</small>':''}${readCount?`<small>本册共读 ${readCount} 次</small>`:''}</span></span>${arrow}`;
  const supporting=[m?.summary,x&&x.name!==named?'关联藏书：'+x.name:null].filter(Boolean);
  const rowId=x&&members.findIndex(r=>r?.bookId===x.id)===i?setMemberRowId(x.id):namedSetMemberRowId(i);
  const returned=!!rowId&&u.hash==='#'+rowId;
  return `<article class="m25-member${returned?' m25-returned':''}"${rowId?` id="${tx(rowId)}"`:''} data-member-index="${i}">
   ${x?`<a class="m25-row" href="${tx(bookLink(x))}">${cardTop}</a>`:`<details><summary class="m25-row">${cardTop}</summary><div class="m25-member-details"><p>${tx(m?.summary||'暂无册目简介。未核实子册版本或持有状态。')}</p>${!edit?duplicateLink:''}</div></details>`}
   ${(x&&supporting.length||source||showDuplicateLink&&duplicateLink)?`<div class="m25-member-extra">${x?supporting.map(t=>`<p>${tx(t)}</p>`).join(''):''}${showDuplicateLink?duplicateLink:''}${source}</div>`:''}${ops}
  </article>`;
 };
 const unknown=missing==null||pendingNames>0||pendingLinks>0;
 const incomplete=total!=null&&!pendingNames&&pendingLinks?'有册目尚未关联在册藏书，查重结果可能不完整':gapNote;
 const gaps=Array.from({length:Math.min(missing||0,3)},(_,i)=>{
  const index=members.length+i+1;
  const body=`<span class="m25-cover m25-gap-cover" aria-hidden="true"><span>?</span></span><span><b>第${index}册 待补充</b><span class="m25-badges"><small class="is-dup">${gapNote}</small></span></span>`;
  const row=canEdit?`<a class="m25-row" href="${tx(href('edit')+'#m25-manage')}" aria-label="第${index}册待补充，打开册目管理">${body}<span class="arrow" aria-hidden="true">›</span></a>`:`<div class="m25-row">${body}</div>`;
  return `<div class="m25-member m25-gap">${row}</div>`;
 }).join('');
 const titleEdit=booksURL('/books/'+encodeURIComponent(id)+'/edit',q,{from:bookListOrigin(q),batch:''});
 const editionOption=x=>[x.name,x.edition||x.isbn||'编号 '+x.id.slice(-6)].filter(Boolean).join(' · ');
 const placement=x=>String(x.position||'').trim();
 const optionGroups=new Map();
 for(const x of siblings){
  const key=normText(editionOption(x)),old=optionGroups.get(key)||[];
  old.push(x);optionGroups.set(key,old);
 }
 const copyPrefix=x=>{
  const group=optionGroups.get(normText(editionOption(x)));
  if(group.length<2)return '';
  const place=placement(x),alone=place&&group.filter(row=>placement(row)===place).length===1;
  const unique=group.filter(row=>placement(row)===place&&row.id.slice(-6)===x.id.slice(-6)).length===1;
  return [place,alone?'':'记录 '+(unique?x.id.slice(-6):x.id)].filter(Boolean).join(' · ');
 };
 const selector=`<label class="field">搜索已有单册<input type="search" data-m25-search placeholder="书名、作者、ISBN 或位置"></label><label class="field">关联已有单册<select name="bookId"><option value="">${selected?'请选择已有单册':'先记录册名，不关联实物'}</option>${siblings.map(x=>{
  const copy=copyPrefix(x);
  return `<option value="${tx(x.id)}" data-search="${tx([x.name,x.author,x.isbn,x.edition,placement(x),copy].filter(Boolean).join(' '))}">${tx((copy?'【'+copy+'】':'')+editionOption(x))}</option>`;
 }).join('')}</select></label>`;
 const manage=edit?`<section class="m25-manage" id="m25-manage" data-set-rev="${rev}">
 <div class="m25-feedback" role="status" aria-live="polite" hidden><span></span>${control('读取最新册目','m25-refresh','','tiny')}</div>
 ${selected?form('set-member',id,`<h2>关联第${slot+1}册：${tx(selected.name||'未命名册目')}</h2><input type="hidden" name="op" value="link"><input type="hidden" name="index" value="${slot}">${selector}<p>保留原册目名称、简介与顺序，不增加库存或支出。</p>`,'确认关联'):addAllowed?form('set-member',id,`<h2>补充一个册目</h2><input type="hidden" name="op" value="add">${selector}${field('册目书名','name','','text','maxlength="160"')}${area('简介（选填）','summary')}<p>只登记册目或关联已有单册，不会新增支出。</p>`,'保存册目'):'<p>套装册目已满。可在已有册目位置点「关联到该册」，或先调整总册数。</p>'}
 ${btn('编辑套装信息',titleEdit,'tiny')}${selected?btn('取消本次关联',href('edit'),'tiny'):''}</section>`:'';
 return mast(canEdit?btn(icon('layers')+(edit?'完成':'管理册目'),href(edit?'':'edit'),'m25-manage-link'):'')+
 `<section class="m25-hero"><div class="m25-rail" data-m25-covers="${Math.min(3,members.length)}" data-m25-missing="${!!missing}" style="--m25-covers:${Math.min(3,members.length)}">${media('decorations/prop-pothos-thumb.webp','m25-pothos')}${art(b.photo,b.name,'m25-pack')}${members.slice(0,3).map(m=>{const x=m?.bookId?one('books',m.bookId):null;return art(x?.photo,m?.name);}).join('')}${missing?'<span class="m25-cover m25-question">?</span>':''}</div>
 <div class="m25-caption"><h2>${tx(b.name)}</h2><p>${total==null?'':'共 '+total+' 册 · '}登记册名 ${namedCount} 册 · 已关联藏书 ${linkedCount} 册</p>${summaryIssues.length?'<p><strong>'+tx(summaryIssues.join(' · '))+'</strong></p>':''}</div></section>
 <section class="m25-price">${editorGlyph('cart')}<b>整套${purchase?.gift?'来源':hasPrice?'实付':'费用'} <strong>${price}</strong></b><small>拆册不新增支出</small></section>
 <section class="m25-members" aria-label="套装册目" data-set-rev="${rev}">${members.map(info).join('')}${gaps}${missing>3?`<p>另有 ${missing-3} 册待补充。</p>`:''}${unknown&&!missing?`<p class="m25-incomplete">${incomplete}。</p>`:''}</section>`+
 manage+`<div class="m25-actions">${!edit&&canEdit?btn('⊕ 补充或关联单册',href('edit')+'#m25-manage','primary'):''}
 ${purchase||canEdit?btn(editorGlyph('cart')+(purchase?'查看整套购买':'登记整套购买'),purchaseHref,'m25-buy'):''}</div>
 <details class="m25-allocation"><summary>◷ 金额分析分摊 · 可选${icon('chevron-down')}</summary>
 <p>${hasPrice&&total!=null?`按 ${total} 册均分，平均约 ${currency(Math.round(paidForSet/total))} / 册。这只是实付金额估算，不会写入单册、账本或退款。`:'需要填写总册数和实付金额后才能估算。不产生新的账目。'}</p></details>
 ${b.demo?'<small class="m25-demo">M25 · 演示数据</small>':''}`;
}
function compare({url:u,canEdit=true}){
 const p=u.searchParams,choices=compareBookChoices(list('books'),list('books',{archive:true}),list('editions'));
 const a=compareBookSelection(choices,p.get('left')),b=compareBookSelection(choices,p.get('right'));
 const draftIds=p.getAll('draftId'),draftRow=draftIds.length===1?one('drafts',draftIds[0]):null,draft=canEdit&&draftRow?.kind==='books'?draftRow:null;
 const staleDraft=draftIds.length>0&&!draft,catalogSource=!draftIds.length&&catalogEvidenceReturn(p);
 const direct=catalogSource?.step==='compare',discovery=!staleDraft&&!direct&&discoveryCompareParams(p);
 const ownedOrigin=!draftIds.length&&!catalogSource&&!discovery&&!['fromWishlist','setCheck','fromBookManagement','fromShelf'].some(k=>p.has(k))?bookDetailCompareOrigin(p):null;
 const originBook=ownedOrigin&&one('books',ownedOrigin.id);
 const ownBack=originBook&&!originBook.archived&&!originBook.deleted&&originBook.format!=='set'?ownedOrigin.href+'#m24-compare-actions':'';
 const back=staleDraft?(canEdit?bookDraftShelfBack(bookDraftShelf(p)):'/bookshelf'):direct?catalogSource.href:discovery?'/books/recommendations?'+discovery:ownBack||bookDraftEvidenceURL('/books/check',p,draft);
 const backLabel=staleDraft?(canEdit?'返回草稿箱':'返回书架'):direct?'返回馆外书目':discovery?'返回发现新书':ownBack?'返回图书详情':'返回查重';
 const label=x=>x.source==='catalog'?'馆外候选':x.source==='archive'?'曾经拥有':x.book.demo?'演示藏书':'本机藏书 · '+bookInventory(x.book);
 const header=`<header class="m27-head"><a href="${tx(back)}" aria-label="${backLabel}">${icon('back')}</a><h1>图书内容比较</h1><a class="m27-brand" href="/today" aria-label="小鲸成长屋，返回首页">${media('decorations/decoration-whale.svg')}<span>小鲸成长屋</span></a></header>${staleDraft?'<p class="m27-edition-proof">原录入草稿已无法继续，可比较现有书目。</p>':''}`;
 const titleCounts=new Map(),sameEditionLabels=new Map(),samePlacementLabels=new Map(),sameSuffixLabels=new Map();
 const bump=(counts,key)=>counts.set(key,(counts.get(key)||0)+1);
 const editionIdentity=x=>[x.book.author,x.book.edition,isbnKey(x.book.isbn)].map(v=>String(v||'').trim()).filter(Boolean).join(' · ');
 const shelfPlacement=x=>x.source==='catalog'?'':String(x.book.position||'').trim();
 const editionLabel=x=>JSON.stringify([normText(x.book.name),label(x),editionIdentity(x)]);
 const placementLabel=x=>JSON.stringify([editionLabel(x),shelfPlacement(x)]);
 const shortId=x=>x.book.id.slice(-6),suffixLabel=x=>JSON.stringify([placementLabel(x),shortId(x)]);
 for(const x of choices){
  bump(titleCounts,normText(x.book.name));bump(sameEditionLabels,editionLabel(x));
  bump(samePlacementLabels,placementLabel(x));bump(sameSuffixLabels,suffixLabel(x));
 }
 // Different physical copies may share the ISBN, title and source; never present two identical choices.
 const copyIdentity=x=>{
  if(sameEditionLabels.get(editionLabel(x))<2)return '';
  const place=shelfPlacement(x),unique=place&&samePlacementLabels.get(placementLabel(x))===1;
  const identifier=sameSuffixLabels.get(suffixLabel(x))===1?shortId(x):x.book.id;
  return [place,unique?'':'记录 '+identifier].filter(Boolean).join(' · ');
 };
 const opts=[['','请选择'],...choices.map(x=>{
  const sameTitle=titleCounts.get(normText(x.book.name))>1;
  const copy=copyIdentity(x);
  return [x.value,(copy?'【'+copy+'】':'')+x.book.name+'（'+[label(x),sameTitle?editionIdentity(x):''].filter(Boolean).join(' · ')+'）'];
 })];
 const picker=`<form data-form="compare" class="m27-picker">${select('第一本','left',opts,a?.value)}${select('第二本','right',opts,b?.value)}<button class="btn primary" type="submit">对比内容</button></form>`;
 if(!a||!b||a.key===b.key)return header+picker+blank('请选择两条不同的图书记录','<p>未选中、已删除或来源无法确认的书目不会代替成其它记录。</p>')+btn(backLabel,back,'m27-return');
 const left=a.book,right=b.book,info=compareBooks(left,right);
 const leftISBN=isbnKey(left.isbn),rightISBN=isbnKey(right.isbn);
 const editionProof=leftISBN&&rightISBN?(leftISBN===rightISBN?'ISBN 一致 · 这两条记录指向同一版本，下面只比较各自已录入的资料。':'ISBN 不同 · 版本不同，不代表内容一定不同。'):'';

 const cover=x=>`<article class="m27-book">
  ${img(x.book.photo,x.book.name,'m27-cover')||'<span class="m27-cover m27-fallback" role="img" aria-label="暂无封面">▤</span>'}
  <div class="m27-meta"><h2>《${tx(String(x.book.name||'未命名书目').replace(/^《|》$/g,''))}》</h2><div class="m27-pills"><span class="m27-ownership">${tx(label(x).replace(/^本机藏书/,'家中'))}</span>${[x.book.format==='set'?'套装':'绘本',x.book.language||'语言待补',x.book.medium||'形式待补'].map(t=>`<span>${tx(t)}</span>`).join('')}</div>
  ${normText(left.name)===normText(right.name)&&[copyIdentity(x),editionIdentity(x)].some(Boolean)?`<p class="m27-identity">${tx([copyIdentity(x),editionIdentity(x)].filter(Boolean).join(' · '))}</p>`:''}<p>${tx(x.book.summary||'暂无简介')}</p></div></article>`;
 const titleLine=(asset,text)=>`<span class="m27-label">${media('decorations/'+asset+'.svg')}<b>${text}</b></span>`;
 const short=s=>String(s??'').length>108?String(s).slice(0,108)+'…':String(s??'');
 const focus=left.summary||right.summary?
  [a,b].filter(x=>x.book.summary).map(x=>`<li><b>${tx(displayBookTitle(x.book.name))}：</b>${tx(short(x.book.summary))}</li>`).join(''):'';
 const toc=(title,rows)=>`<div><b>${title}</b>${rows.length?`<ul>${rows.map(x=>'<li>'+tx(x)+'</li>').join('')}</ul>`:'<p>尚未录入目录</p>'}</div>`;
 const detail=(x)=>x.source==='catalog'?(catalogSource?.id===x.book.id?catalogSource.href:'/catalog/books/'+encodeURIComponent(x.book.id)):bookPath(x.book);
 const extra=(x)=>canEdit&&x.source!=='archive'?control('补充目录','m27-toc',x.key,'tiny'):'';
 const row=(name,key)=>`<div><b>${name}</b><span>${tx(left[key]||'未填写')}</span><span>${tx(right[key]||'未填写')}</span></div>`;
 const folds=`<details class="m27-fold"><summary>${media('decorations/m27-versions-fold-original.webp','m27-fold-icon')}<b>版本与语言</b>${icon('chevron-down')}</summary><div class="compare-rows">${[['语言','language'],['版本','edition'],['ISBN','isbn'],['形式','medium'],['作者','author'],['出版社','publisher']].map(f=>row(...f)).join('')}</div></details>
 <details class="m27-fold"><summary>${media('decorations/m27-contents-fold-original.webp','m27-fold-icon')}<b>目录覆盖</b>${icon('chevron-down')}</summary>
 <p class="m27-inset">${info.coverage}。只反映已录入资料。</p><div class="m27-toc-columns">${toc('第一本',info.left)}${toc('第二本',info.right)}</div>
 <details class="m27-details-source"><summary>完整简介与来源备注</summary><div class="m27-toc-columns">${[a,b].map((x,i)=>`<div><b>第 ${i+1} 本</b><p>${tx(x.book.summary||'暂无简介')}</p>${x.book.provenance?`<small>来源备注：${tx(x.book.provenance)}</small>`:''}</div>`).join('')}</div></details>
 <div class="m27-source-links">${btn('查看第一本',detail(a),'tiny')}${extra(a)}${btn('查看第二本',detail(b),'tiny')}${extra(b)}</div></details>`;
 const choose=`<details class="m27-fold m27-change"><summary>${icon('compare')}<b>更换对比书目</b>${icon('chevron-down')}</summary>${picker}</details>`;
 const same=info.sameTag?'两本书的记录主题均为「'+tx(left.tag)+'」。':'未录入相同主题。';
 const common=info.both?(info.common.length?'同名目录项：'+tx(info.common.join('、'))+'。同名不代表内容相同。':'已录入目录中未查到同名条目。'):'';
 const difference=info.both?`<p>以下只出现在各自这次录入的目录中，不代表另一本没有该内容。</p><ul>
  <li><b>第一本：</b>${tx(info.leftOnly.join('、')||'无独有条目')}</li><li><b>第二本：</b>${tx(info.rightOnly.join('、')||'无独有条目')}</li></ul>`:
  `<p>${info.left.length||info.right.length?'只有一本录入目录，不判断互补。':'两本都没录入目录，暂不判断互补。'}</p>${focus?`<ul>${focus}</ul>`:''}`;
 const wishTarget=(direct&&[a,b].find(x=>x.source==='catalog'&&x.book.id===catalogSource.id))||b;
 const wish=canEdit?'<div class="m27-wish-group"><small id="m27-wish-target">加入：'+tx(wishTarget.book.name)+' · '+tx(label(wishTarget))+'</small>'+'<button type="button" class="btn primary m27-wish" data-action="'+(wishTarget.source==='catalog'?'catalog-wish':wishTarget.source==='archive'?'m27-archive-wish':'wishlist-book')+'" data-value="'+tx(wishTarget.book.id)+'" aria-describedby="m27-wish-target">♡ 加入想读清单</button></div>':'';
 return header+cover(a)+cover(b)+(editionProof?`<p class="m27-edition-proof">${icon('book-open')} ${tx(editionProof)}</p>`:'')+`<section class="m27-evidence m27-same">${titleLine('decoration-sprout','相同之处')}<div><p>${same}</p>${common?`<p>${common}</p>`:''}</div>${info.sameTag?media('backgrounds/bg-book-compare-original-meadow.webp','m27-evidence-art'):''}</section>
 <section class="m27-evidence m27-diff">${titleLine('decoration-growth-cognition',info.both?'目录差异':'内容侧重')}<div>${difference}</div>${focus||info.both?media('backgrounds/bg-book-compare-original-reader.webp','m27-evidence-art'):''}</section>`+
 folds+`<p class="m27-status">ⓘ ${info.both?'按录入目录与主题比较':'仅依据现有主题与简介'} <span>ⓘ ${info.coverage}</span></p>
 <p class="m27-origin">${icon('book-open')}<span>资料来源：各书目已录入的简介、主题、目录及版次信息。</span>${media('decorations/m27-source-books-original.webp','m27-source-books')}</p>
 <div class="m27-actions">${wish}${btn('↶ '+backLabel,back,'m27-return')}</div>`+
 choose+(demo()?'<small class="m27-demo">M27 · 演示数据</small>':'');
}
function recommendations({url:u,canEdit=true,catalogLookupAvailable=false}){
 const q=u.searchParams, mode=q.get('mode')==='discover'?'discover':'owned',discover=mode==='discover';
 const tag=q.get('tag')??state.settings.readingTheme??'',lang=q.get('language')??state.settings.readingLanguage??'';
 const born=state.settings.birth,today=day(),asMonth=s=>Number(s.slice(0,4))*12+Number(s.slice(5,7));
 const raw=q.get('months'),n=raw===null&&/^\d{4}-(0[1-9]|1[0-2])$/.test(born||'')?asMonth(today)-asMonth(born):/^\d{1,3}$/.test(raw||'')?Number(raw):null;
 const months=n!=null&&n>=0&&n<=216?n:null;
 const cash=q.get('budget')??state.settings.readingBudget??'',budget=referenceCents(cash);
 const held=list('books'),archived=list('books',{archive:true}),published=list('editions');
 const filters={theme:tag,language:lang,months,budget};
 const picks=ownedPicks(held,list('reading'),{...filters,archive:archived,childId:state.settings.childId,editions:[...published,...list('editions',{archive:true})],asOf:day()});
 const hiddenOwned=canEdit?held.filter(b=>b.exclude&&b.format!=='set'):[];
 const hiddenOwnedButton=b=>{
  const isbn=isbnKey(b.isbn),position=String(b.position||'').trim();
  const identity=[position?'书架：'+position:'',isbn?'ISBN '+isbn:''].filter(Boolean).join(' · ');
  return control('<span>恢复'+tx(displayBookTitle(b.name))+'</span>'+(identity?'<small>'+tx(identity)+'</small>':''),'m28-restore-owned',b.id,'tiny');
 };
 const restoreOwned=hiddenOwned.length?`<details class="card m28-manual" data-m28-owned-hidden><summary>已隐藏的家中藏书（${hiddenOwned.length}）</summary><p>恢复后，这册书会按当前筛选重新参与推荐，不改库存或共读记录。</p><div class="m28-hidden-books">${hiddenOwned.map(hiddenOwnedButton).join('')}</div></details>`:'';

 const wishlistBack=recommendationWishlistBack(q);
 const wishParams=wishlistBack&&new URL(wishlistBack,'https://local.invalid').searchParams;
 const wishlistCatalog=wishParams&&wishCatalogReturn(wishParams);
 const wish=wishlistCatalog&&one('wishlist',wishlistCatalog.params.get('wishEntry'));
 const term=wishParams&&normText(wishParams.get('q')||'');
 const wishHash=wish&&wishlistInFilter(wish,wishParams.get('status')||'')&&(!term||normText(wish.name).includes(term))?'#'+wishlistAnchor(wish.id):'';
 const wishBack=wishlistBack+wishHash;
 const head=`<header class="m28-head"><a href="${tx(wishBack||recommendationShelfBack(q))}" aria-label="${wishBack?'返回想读清单':'返回书架'}">‹</a><h1>为宝宝找本好书</h1><div aria-hidden="true">${media('decorations/m28-recommendation-shelf-original.webp')}</div></header>`;
 const nav=`<div class="m28-tabs" aria-label="推荐来源">${chip('家里选一本',withQ(u,'mode','owned'),!discover)}${chip('发现新书',withQ(u,'mode','discover'),discover)}</div>`;
 const groups=`<form class="m28-filters" data-form="recommend" data-mode="${mode}">
  <div class="m28-filter-fields">${field('月龄','months',months??'','number','min="0" max="216" placeholder="不限"')}${select('主题','tag',[['','全部'],...Array.from(new Set([...themes,...(tag?[tag]:[])]))],tag)}${select('语言','language',[['','不限'],'中文','英文','双语','其他'],lang)}
  ${discover?field('预算（元）','budget',cash,'number','min="0" max="9999999.99" step="0.01" placeholder="不限"'):''}</div><div class="m28-filter-actions"><button class="btn tiny" type="submit">筛选推荐</button></div></form>`;
 const evidence=(art,label,value)=>`<div class="m28-evidence"><span>${art}<b>${label}</b></span><p>${tx(value)}</p></div>`;
 const title=(b,label,seedArt=false)=>`<div class="m28-hero">${shelfCover(b,true)}<div><h2>${tx(displayBookTitle(b.name))}</h2><small>${tx(label)}</small>${b.tag?`<span>${media('decorations/decoration-leaf.svg')}主题：${tx(b.tag)}</span>`:''}${seedArt?media('decorations/m28-seeds-original.webp','m28-sprout m28-seed-art'):media('decorations/decoration-sprout.svg','m28-sprout')}</div></div>`;
 const ageLabel=b=>{const {min,max}=recommendationAge(b,months);return min==null&&max==null?'适龄待核实':min===max?`登记适龄 ${min} 月`:min==null?`登记适龄 ≤${max} 月`:max==null?`登记适龄 ≥${min} 月`:`登记适龄 ${min}–${max} 月`;};
 const badges=(source,price)=>`<p class="m28-badges"><span>ⓘ 来源：${tx(source)}</span>${price?`<span>${tx(price)}</span>`:''}</p>`;
 const listOrigin=String(recommendationParams(q,'discover'));
 const catalogueCard=b=>{
  const sameTheme=held.find(x=>x.format!=='set'&&b.tag&&normText(x.tag)===normText(b.tag)),close=candidates(held,b).filter(x=>x.rank>=2);
  const near=close[0],comparisonBook=close.find(x=>!x.member)?.book||sameTheme;
  const links=btn('详情','/catalog/books/'+encodeURIComponent(b.id)+'?'+new URLSearchParams({fromRecommendation:listOrigin}),'tiny')+(comparisonBook?btn('和家中藏书比较','/books/compare?'+new URLSearchParams({left:compareBookRef('owned',comparisonBook.id),right:compareBookRef('catalog',b.id),fromDiscoveryCompare:listOrigin}),'tiny'):'');
  const price=Number.isSafeInteger(b.referencePrice)?'录入参考价 '+yuan(b.referencePrice):'价格：待核实';
  const overlap=near?near.type+'：'+displayBookTitle(near.member?.name||near.book.name)+'，未证实内容重复':sameTheme?'已有同主题'+displayBookTitle(sameTheme.name)+'，未证实内容重复':'本机未查到相近线索，不代表确认没有';
  // The comparison explanation and action refer to the same actual record.
  const diff=comparisonBook?(()=>{
   const c=compareBooks(b,comparisonBook),source='与家中'+displayBookTitle(comparisonBook.name)+'本次已录入资料相比：';
   return source+(c.both&&c.leftOnly.length?'这次目录多录了「'+c.leftOnly.slice(0,2).join('、')+'」；实际内容待核实':'资料不足，不能判断是否互补。');
  })():near?.member?'仅有套装册目线索，未核实到可并排比较的单册。':'未查到可比较的本机藏书；内容差异仍待核实。';
  const reason=[tag&&b.tag===tag?'符合 '+tag+' 主题':'',lang&&b.language===lang?'已登记 '+lang:'',months!=null?ageLabel(b):''].filter(Boolean).join(' · ')||'来自已登记馆外书目，供选书时核对';
  return card(title(b,b.language||'馆外书目',normText(b.name)===normText('种子去旅行'))+
    evidence(media('decorations/decoration-heart.svg'),'推荐理由',reason)+
    evidence(icon('book-open'),'与家中藏书区别',diff)+evidence('ⓘ','可能重叠',overlap)+
    badges(catalogSourceLabel(b),price)+
    (canEdit?`<div class="m28-actions">${control('不感兴趣','m28-exclude','catalog~'+b.id,'m28-ignore')}${control(icon('bookmark')+' 加入想读清单','catalog-wish',b.id,'primary m28-wish')}</div>`:'')+
    `<div class="m28-links">${links}</div>`,'m28-card');
 };
 const intro=head+`<div class="m28-filter-bank">${nav}${groups}</div>`;
 if(discover){
  const results=discoveryPicks(published,held,filters),searchISBN=(q.get('isbn')||'').slice(0,25),exactISBN=isbnKey(searchISBN),checked=q.get('checked')==='1'&&!!exactISBN;
  const localCopy=x=>bookPath(x)+'?'+new URLSearchParams({fromRecommendationISBN:exactISBN,fromRecommendation:listOrigin});
  const local=checked?[...held.map(x=>[x,'藏书',localCopy(x)]),...archived.map(x=>[x,'曾持有',localCopy(x)]),...published.map(x=>[x,'馆外书目','/catalog/books/'+encodeURIComponent(x.id)+'?'+new URLSearchParams({fromLocalISBN:exactISBN,fromRecommendation:listOrigin})])].filter(([x])=>isbnKey(x.isbn)===exactISBN):[];
  const exact=checked?card(`<h2>本机 ISBN 结果</h2><p>${tx(exactISBN)} · 不受推荐筛选影响</p>`+
    (local.length?local.map(([x,label,link])=>item(label+' · '+x.name,link)).join(''):'<p>本机未核实到同版；不代表没有这本书。</p>'),'m28-exact'):'';
  const cleared=new URL(u);cleared.searchParams.delete('isbn');cleared.searchParams.delete('checked');
  const formLookup=`<form class="stack m28-lookup" data-form="catalog-lookup">${field('按 ISBN 查书目','isbn',searchISBN,'text','inputmode="numeric" required maxlength="25"')}<div class="line wrap"><button class="btn tiny" type="submit" value="local">查本机</button>${btn('清除 ISBN',cleared.pathname+cleared.search+'#m28-lookup','tiny')}${canEdit&&catalogLookupAvailable?'<button class="btn tiny" type="submit" value="outside">查外部目录</button>':''}</div><small>${canEdit&&catalogLookupAvailable?'只有点击外部查询才提交公开 ISBN，不发送照片或家庭资料。':canEdit?'未配置外部目录。可查小屋已有书目，或手动登记。':'仅查看本机书目。'}</small><p role="status" class="m28-lookup-status" data-m28-local-status hidden></p></form>`;
  return intro+
    (results.length?results.slice(0,12).map(catalogueCard).join(''):
       blank('还没有符合条件的馆外书目','<p>可改筛选或按 ISBN 查找。外部目录不影响家中轮读。</p>'))+
    (budget!=null?'<p class="m28-tip">未知价格会保留供核对，不代表符合预算。</p>':'')+
    `<section id="m28-lookup" class="card m28-search">${formLookup}${exact}</section>`+
    (canEdit?`<details class="card m28-manual" ${searchISBN&&!results.length?'open':''}><summary>手动登记馆外书目</summary>${catalogForm({},exactISBN)}</details>`:'')+
    (canEdit&&published.some(b=>b.exclude)?`<details class="card m28-manual"><summary>已隐藏的馆外书目</summary>${published.filter(b=>b.exclude).map(b=>control('恢复'+tx(displayBookTitle(b.name)),'m28-restore','catalog~'+b.id,'tiny')).join('')}</details>`:'')+
    `<div class="m28-links">${btn('查看想读清单',wishBack||'/books/wishlist','tiny')}${btn('买前查重','/books/check','tiny')}${btn('阅读偏好','/settings/preferences','tiny')}</div>`;
 }
 return intro+(picks.length?picks.slice(0,12).map(({book,copies,last})=>
  card(title(book,book.language||'家中藏书')+
  evidence(media('decorations/decoration-heart.svg'),'推荐理由',last?'优先轮读较久未读的版本 · 上次 '+last:'暂无可确认的共读日期，换一本试试')+
  evidence(icon('book-open'),'可用副本',copies.length+' 册在家 · '+ageLabel(book))+
  badges('本机藏书','不需购买')+
  `<div class="m28-actions">${canEdit?control('不感兴趣','exclude-pick',book.id,'m28-ignore'):''}${canEdit?btn('一起读','/reading-logs/new?'+new URLSearchParams({bookId:book.id,fromRecommendation:String(recommendationParams(q,'owned'))}),'primary m28-wish'):btn('阅读记录','/reading-logs?bookId='+encodeURIComponent(book.id),'primary m28-wish')}</div>
   <div class="m28-links">${btn('看图书',bookPath(book)+'?'+new URLSearchParams({fromOwnedRecommendation:String(recommendationParams(q,'owned'))}),'tiny')}${canEdit?control('加入想读','wishlist-book',book.id,'tiny'):''}</div>`,'m28-card')).join(''):
  blank('没有符合筛选的可用图书',btn('不限月龄、主题和语言','/books/recommendations?'+new URLSearchParams({...Object.fromEntries(recommendationParams(q,'owned')),tag:'',language:'',months:''}),'tiny')))+restoreOwned+
  `<div class="m28-links">${btn('查看想读清单',wishBack||'/books/wishlist','tiny')}${btn('阅读偏好','/settings/preferences','tiny')}</div>`;
}
const m53Mark=key=>`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${key==='note'?'<path d="M20 11a8 6 0 0 1-8 6l-3-.4L5 19l.9-4A5.4 5.4 0 0 1 4 11a8 6 0 0 1 16 0Z"/><path d="M9 11h.05m2.95 0h.05m2.95 0h.05"/>':'<path d="M4 12 11 5h7v7l-7 7z"/><path d="M15 8h.05"/>'}</svg>`;
function wishCatalogReturn(q){
 const once=k=>q.getAll(k).length===1?q.get(k):'';
 const catalog=once('wishCatalog'),entry=once('wishEntry');
 if(!wishlistAnchor(catalog)||!wishlistAnchor(entry))return null;
 const edition=one('editions',catalog),wish=one('wishlist',entry);
 if(!edition||edition.archived||!wish||wish.archived||!catalogWishlistMatch(edition,[wish]))return null;
 const params=new URLSearchParams({wishCatalog:catalog,wishEntry:entry}),detail=new URLSearchParams();
 const isbn=isbnKey(edition.isbn);
 if(isbn&&once('wishCatalogLookup')===isbn){params.set('wishCatalogLookup',isbn);detail.set('fromLocalISBN',isbn);}
 const discover=recommendationReturnParams(q.getAll('wishCatalogRecommendation'),'discover');
 if(discover){params.set('wishCatalogRecommendation',discover);detail.set('fromRecommendation',discover);}
 return {params,href:'/catalog/books/'+encodeURIComponent(catalog)+(detail.size?'?'+detail:'')};
}
const wishlistHasCatalog=(wish,edition)=>!!(wish&&edition&&!edition.archived&&!wish.archived&&
 wish.editionId===edition.id&&catalogWishlistMatch(edition,[wish]));
export function catalogWishlistDetailSource(q,edition){
 const values=q.getAll('wishDetail');
 if(values.length!==1||!values[0]||values[0].length>7000)return '';
 const source=new URLSearchParams(values[0]),scope=wishlistCheckContext(source),keys=[...source.keys()];
 const allowed=['fromWishlist','wishStatus','wishQ','wishShelf','wishCatalog','wishEntry','wishCatalogLookup','wishCatalogRecommendation'];
 if(!scope||keys.length!==new Set(keys).size||keys.some(k=>!allowed.includes(k)))return '';
 const wish=one('wishlist',scope.id);
 return wishlistHasCatalog(wish,edition)?{wish,back:wishlistCheckReturn(source)}:null;
}
const catalogWishlistDetailBack=(q,edition)=>catalogWishlistDetailSource(q,edition)?.back||'';
const catalogWishParam=(q,edition)=>catalogWishlistDetailBack(q,edition)?q.get('wishDetail'):'';
const catalogCoverPlaceholder=stem=>'<span class="'+stem+'-cover catalog-cover-placeholder">'+icon('book-open')+'<small>封面待补</small></span>';
function wishlist({url:u,canEdit}){
 const raw=u.searchParams.get('status'),f=['想读','已购买'].includes(raw)?raw:'',typed=(u.searchParams.get('q')||'').trim().slice(0,100),query=normText(typed);
 const rows=list('wishlist').filter(x=>wishlistInFilter(x,f)&&(!query||normText(x.name).includes(query))),catalogOrigin=wishCatalogReturn(u.searchParams);
 const shelf=catalogOrigin?null:wishlistShelfScope(u.searchParams),originParams=new URLSearchParams(catalogOrigin?.params);
 if(shelf!==null)originParams.set('shelf',shelf);
 const clearParams=new URLSearchParams(originParams);
 if(f)clearParams.set('status',f);
 const clearSearch='/books/wishlist'+(clearParams.size?'?'+clearParams:'');
 const wishList=new URLSearchParams(originParams);
 if(f)wishList.set('status',f);if(typed)wishList.set('q',typed);if(shelf!==null)wishList.set('shelf',shelf);
 const readingPicks='/books/recommendations?'+new URLSearchParams({mode:'owned',wishList});
 const tabs=[['','全部'],['想读','想读'],['已购买','已购买']].map(([k,n])=>{
  const q=new URLSearchParams(originParams);if(typed)q.set('q',typed);if(k)q.set('status',k);
  return '<a href="/books/wishlist'+(q.size?'?'+q:'')+'" '+(f===k?'class="on" aria-current="page"':'')+'>'+n+'</a>';
 }).join('');
 const row=w=>{
  const owned=w.ownedId&&historicalBook(w.ownedId),paid=w.status==='已购买',deferred=wishDeferred(w),linkedEdition=w.editionId&&one('editions',w.editionId);
  // The saved wishlist entry owns its snapshot; supplement it only from the same verified catalog edition.
  const edition=wishlistHasCatalog(w,linkedEdition)?linkedEdition:null;
  const exactISBN=wishlistExactISBN(w),copies=!paid&&exactISBN?list('books').filter(b=>wishlistMatchingCopy(w,b,exactISBN)):[],same=copies.length>0;
  const cents=Number.isSafeInteger(w.referencePrice)?w.referencePrice:edition?.referencePrice;
  const photo=img(w.photo||edition?.photo,'','m53-cover')||catalogCoverPlaceholder('m53');
  const anchor=wishlistAnchor(w.id),scope={...(f?{wishStatus:f}:{}),...(typed?{wishQ:typed}:{}),...(shelf===null?{}:{wishShelf:shelf})};
  const rowCatalogOrigin=catalogOrigin?.params.get('wishEntry')===w.id?Object.fromEntries(catalogOrigin.params):{};
  const catalogLink=anchor&&edition?'/catalog/books/'+encodeURIComponent(edition.id)+'?'+
   new URLSearchParams({wishDetail:new URLSearchParams({fromWishlist:w.id,...scope,...rowCatalogOrigin})}):'';
  const cover=catalogLink?'<a class="m53-catalog-cover" href="'+tx(catalogLink)+'" aria-label="'+tx('查看馆外书目：'+w.name)+'">'+photo+
   '<span class="m53-catalog-arrow" aria-hidden="true">'+icon('chevron-right')+'</span></a>':photo;
  const ownedOrigin=owned&&!owned.deleted&&paid&&anchor?new URLSearchParams({from:'wishlist',wishId:w.id,...scope,...rowCatalogOrigin}):null;
  const check='/books/check?'+new URLSearchParams({q:exactISBN||w.name,...(anchor?{fromWishlist:w.id,...scope,...rowCatalogOrigin,...(copies.length>1?{showCopies:'1'}:{})}:{})});
  const matchOrigin=anchor?'?'+new URLSearchParams({from:'wishlist-match',wishId:w.id,...scope,...rowCatalogOrigin}):'';
  return '<article class="m53-row"'+(anchor?' id="'+tx(anchor)+'"':'')+'>'+cover+'<div><div class="m53-title"><h2>'+tx(w.name)+'</h2>'+
   (canEdit?control(deferred?'<span aria-hidden="true">♡</span><span class="m53-sr">恢复想读</span>':'<span aria-hidden="true">♥</span><span class="m53-sr">移除收藏</span>',deferred?'wishlist-defer':'wishlist-remove',w.id,'tiny m53-heart'+(deferred?' is-paused':'')):'')+'</div>'+
   '<div class="m53-tags"><small>'+tx(w.tag||edition?.tag||'主题待定')+'</small>'+(w.editionId&&!edition?'<small data-m53-unverified-edition>关联版本待核对</small>':'')+(paid?'<small class="m53-paid">已购买</small>':deferred?'<small>暂缓</small>':same?'<small class="m53-paid">已有同 ISBN 藏书</small>':'')+'</div>'+
   (w.notes?'<p class="m53-note">'+m53Mark('note')+'<span>'+tx(w.notes)+'</span></p>':'')+
   '<p class="m53-price">'+m53Mark('price')+'<span>'+(Number.isSafeInteger(cents)&&cents>=0?'参考价 '+yuan(cents):'价格待核实')+'</span></p><div class="m53-actions">'+
   (owned?btn(owned.archived?(owned.format==='set'?'查看已归档套装':'查看已归档图书'):'查看藏书',bookPath(owned)+(ownedOrigin?'?'+ownedOrigin:''),'tiny'):copies.length===1?btn('查看同 ISBN 藏书',bookPath(copies[0])+matchOrigin,'tiny'):copies.length>1?btn('查看 '+copies.length+' 条同 ISBN 记录',check,'tiny'):'')+(!paid&&!deferred&&copies.length<2?btn('买前查重',check,'tiny'):'')+
   (!paid&&!deferred&&canEdit?control('已买，去录入','wishlist-intake',w.id,'primary tiny'):'')+
   (canEdit&&!paid&&!w.ownedId?(deferred?control('移除收藏','wishlist-remove',w.id,'tiny'):control('暂缓','wishlist-defer',w.id,'tiny')):'')+
   (canEdit?control('编辑备注','m53-notes',w.id,'tiny'):'')+'</div></div></article>';
 };
 return '<header class="m53-head"><a aria-label="'+(catalogOrigin?'返回书目详情':'返回书架')+'" href="'+tx(catalogOrigin?.href||recommendationShelfBack(u.searchParams))+'">'+icon('back')+'</a><h1>想读清单</h1>'+media('decorations/m53-brand-original.webp','m53-brand')+'</header>'+
 '<section class="m53-hero">'+media('decorations/m53-wishlist-books-original.webp','m53-books')+'<strong>先收藏，买之前再查一查。</strong></section>'+
 '<form class="m53-search tap-search'+(typed?' tap-search-has-clear':'')+'" role="search" action="/books/wishlist" method="GET"><button type="submit" aria-label="搜索想读">'+icon('search')+'</button>'+(f?'<input type="hidden" name="status" value="'+tx(f)+'">':'')+
 [...originParams].map(([k,v])=>'<input type="hidden" name="'+tx(k)+'" value="'+tx(v)+'">').join('')+
 '<input type="search" name="q" aria-label="搜索书名" placeholder="搜索书名" maxlength="100" value="'+tx(typed)+'">'+
 (typed?'<a href="'+tx(clearSearch)+'" aria-label="清除搜索词"><span aria-hidden="true">×</span></a>':'')+'</form>'+
 '<div class="m53-tabs" aria-label="收藏状态">'+tabs+'</div>'+
 (rows.length?rows.map(row).join(''):blank('还没有符合条件的收藏'))+
 (canEdit?'<details class="m53-add" '+(u.searchParams.has('title')||u.searchParams.has('isbn')?'open':'')+'><summary>手动加入想读</summary>'+
 form('wishlist-new',null,field('要加入的书名','name',(u.searchParams.get('title')||'').slice(0,140),'text','required maxlength="160"')+select('主题','tag',[['','未定'],...themes])+field('ISBN（可不填）','isbn',isbnKey(u.searchParams.get('isbn')))+area('想读理由','notes'),'＋ 手动加入想读')+'</details>':'')+
 '<p class="m53-foot"><span class="m53-foot-label">'+editorGlyph('info')+'<span>收藏不会计入藏书或花费。</span></span>'+btn('看看家中推荐',readingPicks,'tiny')+'</p>';
}
export function catalogForm(x={},value=''){
 return form('catalog-add',null,(x.evidenceToken?`<input name="evidenceToken" type="hidden" value="${tx(x.evidenceToken)}"><p data-catalog-proof role="status">Open Library 已匹配 ISBN。修改书名等字段会标为手动。</p><label class="m28-manual-choice"><input type="checkbox" name="manualCatalog"> 不使用查询凭据，手动登记</label>`:'')+field('书名','name',x.name,'text','required maxlength="160"')+field('ISBN（选填）','isbn',x.isbn||value,'text','maxlength="25"')+
  field('作者','author',x.author,'text','maxlength="160"')+field('出版方','publisher',x.publisher,'text','maxlength="160"')+field('版本或出版日期','edition',x.edition,'text','maxlength="80"')+
  select('主题','tag',[['','待补'],...themes],x.tag)+select('语言','language',[['','待核实'],'中文','英文','双语','其他'],x.language)+
  `<div class="two-cols">${field('适龄起点（月，可不填）','minMonths',x.minMonths,'number','min="0" max="216"')}${field('适龄上限（月，可不填）','maxMonths',x.maxMonths,'number','min="0" max="216"')}</div>`+
  field('参考价格（元，可不填）','refPrice',Number.isSafeInteger(x.referencePrice)?(x.referencePrice/100).toFixed(2):'','number','min="0" max="9999999.99" step="0.01"')+field('出处备注（可不填）','provenance',x.provenance,'text','maxlength="200"')+area('简介','summary',x.summary)+area('目录（每行一项）','toc',x.toc),'保存为馆外书目');
}
function catalogDetail({id,url,canEdit}){
 const e=one('editions',id),isbn=isbnKey(e?.isbn);
 const source=url.searchParams.getAll('fromLocalISBN');
 const fromLocal=!!isbn&&!e.archived&&source.length===1&&source[0]===isbn;
 const discoveryOrigin=recommendationReturnParams(url.searchParams.getAll('fromRecommendation'),'discover');
 const backParams=new URLSearchParams(discoveryOrigin||{mode:'discover'});
 const fromWishlist=catalogWishlistDetailBack(url.searchParams,e),wishScope=fromWishlist?{wishDetail:url.searchParams.get('wishDetail')}:{};
 const readingScope={editionId:id,fromCatalog:id,...(fromLocal?{fromLocalISBN:isbn}:{}),
  ...(discoveryOrigin?{fromRecommendation:String(discoveryOrigin)}:{}),...wishScope};
 if(fromLocal){backParams.set('isbn',isbn);backParams.set('checked','1');}
 const fromGrowthBook=growthLinkedBookReturn(url,e,true);
 const back=fromGrowthBook||fromWishlist||'/books/recommendations?'+backParams+(fromLocal?'#m28-lookup':'');
 const head=(action='')=>'<div class="m54-mast"><div class="m54-brand">'+img(A+'decorations/m54-original-wordmark.webp','小鲸成长屋','m54-wordmark')+
  '<b class="m54-live-brand">小鲸成长屋</b></div><span class="m54-mast-pill">推荐书目</span></div>'+
  '<header class="m54-head"><a href="'+tx(back)+'" aria-label="'+(fromGrowthBook?(fromGrowthBook.startsWith('/growth/timeline')?'返回成长回忆':'返回成长主题'):fromWishlist?'返回想读清单':'返回发现新书')+'">'+icon('back')+'</a><h1>书目详情</h1>'+action+'</header>';
 if(!e)return head()+blank('没有找到馆外书目',btn('返回发现新书',back,'primary'));
 const hits=related(e).filter(x=>x.rank>=2),ref=e.isbn||e.name,tag=e.tag;
 const matches=isbn?list('books').filter(x=>isbnKey(x.isbn)===isbn):[];
 const origin=new URLSearchParams({fromCatalogCopy:id,...(fromLocal?{fromLocalISBN:isbn}:{}),
  ...(discoveryOrigin?{fromRecommendation:String(discoveryOrigin)}:{}),...wishScope});
 const labelFor=book=>[book.name,book.format==='set'?'套装':book.position||bookInventory(book)].filter(Boolean).join(' · ');
 const copyLink=book=>bookPath(book)+'?'+origin;
 const copyTarget=(book,cls='')=>{const anchor=catalogCopyAnchor(book.id),active=anchor&&url.hash==='#'+anchor; const classes=[cls,active?'m54-copy-returned':''].filter(Boolean).join(' ');return (anchor?' id="'+anchor+'"':'')+(classes?' class="'+classes+'"':'');};
 const overlap=matches.length===1?'<div'+copyTarget(matches[0],'m54-copy-single')+'>'+btn('查看同 ISBN 藏书',copyLink(matches[0]),'tiny')+'</div>':
  matches.length?'<ul class="m54-copy-choices">'+matches.map(book=>{
   const label=labelFor(book),duplicate=matches.filter(x=>labelFor(x)===label),short=book.id.slice(-6);
   const suffix=duplicate.length>1?' · 记录 '+(duplicate.filter(x=>x.id.slice(-6)===short).length===1?short:book.id):'';
   return '<li'+copyTarget(book)+'>'+btn(tx(label+suffix),copyLink(book),'tiny')+'</li>';
  }).join('')+'</ul>':'';
 const proof=e.catalogEvidence,manualFields=proof?.manualFields?.map(k=>({name:'书名',author:'作者',publisher:'出版社',edition:'版本'})[k]).filter(Boolean)||[];
 const src=proof?.isbn===isbnKey(e.isbn)&&/^https:\/\/openlibrary\.org\/books\/OL[0-9]+M(?:\/|$)/.test(e.sourceUrl||'')?'<a href="'+tx(e.sourceUrl)+'" rel="noreferrer" target="_blank">查看原书目</a>':'';
 const age=e.minMonths!=null||e.maxMonths!=null?tx(e.minMonths??'未定')+'–'+tx(e.maxMonths??'未定')+' 月':'适龄待核实';
 const wish=catalogWishlistMatch(e,list('wishlist')),anchor=wish&&wishlistAnchor(wish.id);
 const wishFilter=wish?.status==='已购买'?'已购买':wish&&wishDeferred(wish)?'':'想读';
 const wishPath=fromWishlist||(wish&&anchor?'/books/wishlist?'+new URLSearchParams({wishCatalog:id,wishEntry:wish.id,
  ...(wishFilter?{status:wishFilter}:{}),...(fromLocal?{wishCatalogLookup:isbn}:{}),
  ...(discoveryOrigin?{wishCatalogRecommendation:String(discoveryOrigin)}:{})})+'#'+anchor:'');
 const wishLabel=wish?.status==='已购买'?'查看已购买的收藏':wishDeferred(wish)?'查看暂缓的收藏':'查看想读收藏';
 const saveWish=wishPath?btn(wishLabel,wishPath,'m54-wishlist-link'):canEdit?control('加入想读','catalog-wish',id,'m54-wishlist-action'):'';
 const heart='<svg aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="'+(wishPath?'currentColor':'none')+
  '" stroke="currentColor" stroke-width="1.7"><path d="M12 21 4.5 13.5C-1.7 7.2 6.1 1.1 12 7.1c5.9-6 13.7.1 7.5 6.4Z"/></svg>';
 const wishHead=wishPath?'<a href="'+tx(wishPath)+'" class="btn m54-wish-mast is-saved" aria-label="'+tx(wishLabel)+'">'+heart+'</a>':
  canEdit?'<button type="button" class="btn m54-wish-mast" data-action="catalog-wish" data-value="'+tx(id)+'" aria-label="加入想读">'+heart+'</button>':'';
 const evidenceParams=step=>new URLSearchParams({fromCatalogEvidence:id,catalogStep:step,...(fromLocal?{fromLocalISBN:isbn}:{}),
  ...(discoveryOrigin?{fromRecommendation:String(discoveryOrigin)}:{}),...wishScope});
 const compareParams=new URLSearchParams([['left',compareBookRef('catalog',id)],...evidenceParams('compare')]);
 const checkBefore=bookEvidenceURL('/books/check',evidenceParams('check'),null,{q:ref});
 if(matches.length===1)compareParams.set('right',compareBookRef('owned',matches[0].id));
 const cover=img(e.photo,'','m54-cover')||catalogCoverPlaceholder('m54');
 return head(wishHead)+'<div class="m54-display">'+media('decorations/m54-shelf-plant-original.webp','m54-plant')+cover+media('decorations/m54-shelf-rabbit-original.webp','m54-rabbit')+media('decorations/m54-bookshelf-original.webp','m54-shelf')+'</div><section class="m54-hero"><div><h2>'+tx(e.name)+'</h2><p>'+tx(e.author||'作者待核实')+'</p><small>'+tx(e.publisher||'出版社待核实')+'</small>'+
 '<small>ISBN：'+tx(e.isbn||'未填写')+'</small><span>'+tx(tag||'主题待定')+' · '+age+'</span></div></section>'+
 '<section class="m54-band"><strong>馆外书目</strong> · 未计入家庭库存与账本</section>'+
 '<section class="m54-card m54-decision"><h2><svg class="m54-decision-star" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 2 3.1 6.3 7 .9-5 5 1.2 7L12 17.9l-6.3 3.3 1.2-7-5-5 7-.9Z" fill="#ffd17b" stroke="#397385" stroke-width="1.7" stroke-linejoin="round"/></svg>为什么推荐</h2>'+
 '<ul class="m54-decision-reasons"><li>'+(tag?'已登记主题：'+tx(tag):'暂无可核实的主题资料')+'</li><li>'+age+'</li></ul></section>'+
 '<details class="m54-card m54-summary"><summary>简介与目录</summary><p>'+tx(e.summary||'未核实简介')+'</p><div class="catalog-toc">'+tx(e.toc||'暂无可核实的目录')+'</div></details>'+
 '<section class="m54-card m54-source"><h2>来源与参考价格</h2><p>'+tx(catalogSourceLabel(e))+' '+src+'</p>'+
 '<p>'+(Number.isSafeInteger(e.referencePrice)&&e.referencePrice>=0?'录入参考价 '+yuan(e.referencePrice):'价格未核实')+'，不代表实际成交价。</p>'+
 (manualFields.length?'<small>手动编辑：'+tx(manualFields.join('、'))+'。匹配仅核验 ISBN。</small>':'')+(e.provenance?'<p>来源备注：'+tx(e.provenance)+'</p>':'')+'</section>'+
 '<section class="m54-card m54-overlap"><h2>与家中藏书的重叠</h2><p>'+(matches.length===1?'本机已有同 ISBN 版次记录，可先核对藏书。':matches.length?'本机有 '+matches.length+' 条同 ISBN 记录，可逐一核对。':hits.length?'本机有 '+hits.length+' 条比对证据，不等于同版或已持有。':'本机没查到匹配证据，不等于确认未拥有。')+'</p>'+overlap+'</section>'+
 '<div class="m54-actions">'+btn('比较内容','/books/compare?'+compareParams,'tiny')+'</div>'+
 (canEdit?'<div class="m54-more">'+control('购买后录入','catalog-intake',id)+btn('记录图书馆或借阅共读','/reading-logs/new?'+new URLSearchParams(readingScope),'primary')+'</div>':'')+
 (list('reading').some(r=>r.editionId===id)?btn('查看这本的共读',catalogReadingHistoryHref(e,new URLSearchParams(readingScope)),'tiny'):'')+
 '<footer class="m54-dock" aria-label="书目常用操作">'+saveWish+btn(canEdit?'查重后录入':'查看查重结果',checkBefore,'primary m54-check-action')+'</footer>';
}
const readingSummary=x=>[x.date,x.source||'自有',x.progress,x.mood].filter(Boolean).join(' · ');
const m30Art={heart:'m30-mood-heart-original.webp',star:'m30-mood-star-original.webp',cloud:'m30-mood-cloud-original.webp',bubble:'m30-mood-thought-original.webp'};
const m30Symbol=(name)=>{
 const paths={clock:'<path d="M6 3h12M6 21h12M7 3v4c0 3 3 3 5 5-2 2-5 2-5 5v4m10-18v4c0 3-3 3-5 5 2 2 5 2 5 5v4"/>',pencil:'<path d="m4 16-1 5 5-1L20 8l-4-4L4 16Zm10-10 4 4"/>',save:'<path d="M4 3h14l3 3v15H3V3h1Zm4 0v6h8V3M7 21v-7h10v7"/>',trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>'};
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
};
function reading({id,url:u,canEdit=true,canExport=false}){
 const r=one('reading',id),q=u.searchParams,fromAssets=canExport?recordPhotoAssetBack(q,r):'';
 const books=list('books').filter(b=>b.format!=='set'),editions=list('editions');
 const selected=readingSelection(q,[...books,...list('books',{archive:true})],[...editions,...list('editions',{archive:true})]);
 const target=r?(r.editionId?editions.find(x=>x.id===r.editionId):historicalBook(r.bookId)):selected.book||selected.catalog;
 const prior=readingHistoryReturn(q.get('history'),r?.id);
 const originBook=r?.bookId||selected.book?.id,fromBook=originBook&&(bookEditReadingReturn(q,originBook,key=>one('books',key))||localBookReturn(q.get('returnTo'),originBook));
 const catalogOrigin=q.getAll('fromCatalog'),catalogRow=selected.catalog;
 const fromCatalog=!id&&u.pathname==='/reading-logs/new'&&!selected.invalid&&!selected.book&&catalogRow&&!catalogRow.archived&&
  catalogOrigin.length===1&&catalogOrigin[0]===catalogRow.id?catalogReadingReturn(catalogRow,q):'';
 const fromToday=!id&&u.pathname==='/reading-logs/new'&&!selected.invalid?todayReadingReturn(q,selected.book):'';
 const fromRecommendation=!id&&u.pathname==='/reading-logs/new'&&!selected.invalid&&selected.book&&!selected.book.archived?
  recommendationReadReturn(q.getAll('fromRecommendation')):'';
 const fromSet=originBook&&bookSetReadingReturn(q,originBook,key=>one('books',key));
 const fromShelf=!id&&u.pathname==='/reading-logs/new'?shelfEntryReturn(q):'';
 const back=fromAssets||growthNodeReturn(u)||growthTimelineReturn(u)||growthTreeReturn(u)||prior||fromBook||fromSet||fromCatalog||fromToday||fromRecommendation||fromShelf||(originBook?readingHistoryLink(originBook):r?.editionId||selected.catalog?'/reading-logs?'+new URLSearchParams({editionId:r?.editionId||selected.catalog.id}):'/reading-logs');
 const mast=`<header class="m30-head"><a href="${tx(back)}" aria-label="${fromAssets?'返回照片与模型资产':'返回'}">${icon('back')}</a><h1>记录这次共读</h1><span class="m30-brand">${img(A+'decorations/m30-reading-wordmark-original.webp','小鲸成长屋','m30-original-wordmark')}<b class="m30-live-wordmark">小鲸成长屋</b></span></header>`;
 if(id&&!r)return mast+blank('这条共读记录已不存在',btn('返回共读记录',back,'primary'));
 const requested=q.get('source'),known=readingSourceKey(r?.source),externalRoute=!!selected.catalog&&!selected.book;
 const source=known||(r?.editionId?'borrowed':r?'owned':requested&&Object.hasOwn(readingSources,requested)?requested:externalRoute?'':'owned');
 const external=r?!!r.editionId:externalRoute||!!source&&source!=='owned';
 if(!r&&(selected.invalid||selected.book?.archived||selected.catalog?.archived||
  requested&&(!Object.hasOwn(readingSources,requested)||selected.book&&requested!=='owned'||externalRoute&&requested==='owned')||
  selected.edition&&!selected.book&&!selected.catalog))
  return mast+blank('图书或来源不匹配',btn('重新选择',back,'primary'));
 if(!canEdit&&!r)return mast+blank('当前角色仅可查看记录');
 const viewed=new URL(u);viewed.searchParams.set('mode','view');
 const edit=new URL(u);edit.searchParams.set('mode','edit');
 const name=r?.name||target?.name||'选择一本书';
 const canUseCover=target&&(!r||String(r.name||'').trim()===String(target.name||'').trim()&&isbnKey(r.isbn)===isbnKey(target.isbn));
 const photo=img(r?.photo||(canUseCover?target.photo:''),'','m30-cover');
 const previewArt=media('decorations/m30-reading-shelf-original.webp');
 const openSource=(!target&&!r)||!source,editing=canEdit&&(!r||q.get('mode')!=='view');
 const changeSource=editing&&!openSource?'<button type="button" data-action="m30-source" aria-expanded="false" aria-controls="m30-source-panel">更换图书或来源</button>':'';
 const ordinal=r?sameDayReadingOrdinals(childReading(list('reading'),state.settings.childId)).get(r.id):null;
 const sameDay=ordinal?'<small class="m30-same-day" data-m30-same-day>同日记录 '+ordinal+'</small>':'';


 const hero=`<section class="m30-book">${photo||`<span class="m30-cover m30-placeholder">${icon('book-open')}</span>`}<div><h2>${target||r?tx(displayBookTitle(name)):tx(name)}</h2>${!r&&target&&isbnKey(target.isbn)?`<small data-m30-edition-summary>ISBN ${tx(isbnKey(target.isbn))}</small>`: ''}${sameDay}${changeSource}</div><span class="m30-book-art" aria-hidden="true">${previewArt}</span></section>`;
 const theme=r?readingGrowthTheme(r,r.bookId&&target&&!target.archived?target:null):target?.tag;
 const growthTarget=observationTheme(theme);
 const savedNode=growthTarget&&new URL(growthNode(growthTarget.tag,growthTarget.observationFocus),u.origin);
 if(savedNode&&!editing&&r&&timelineAnchor('reading',r.id)){
  savedNode.searchParams.set('fromReading',r.id);
  savedNode.searchParams.set('readingSource',readingGrowthSource(u,r.id).toString());
 }
 const themeLink=savedNode?btn(growthIcon(growthTarget.tag)+tx(theme),savedNode.pathname+savedNode.search,'tiny m30-theme-link'):'<span>未关联成长主题</span>';
 const meaning=(label,v)=>`<div><dt>${label}</dt><dd>${tx(v||'未记录')}</dd></div>`;
 if(r&&(!canEdit||q.get('mode')==='view')){
  const date=isoDate(r.date)?'<div><dt>共读日期</dt><dd><time datetime="'+tx(r.date)+'">'+tx(readingDateText(r.date))+'</time></dd></div>':meaning('共读日期',r.date?'日期待核对':'');
  const summary=date+meaning('图书来源',r.source||'自有')+meaning('阅读进度',r.progress)+meaning('孩子喜好',r.mood)+meaning('时长',r.minutes>0?r.minutes+' 分钟':'')+meaning('陪读者',r.caregiver);
  return mast+hero+`<dl class="m30-readout">${summary}</dl>`+
   (r.parentReview?card('<h2>家长评价</h2><p>'+tx(r.parentReview)+'</p>','m30-note'):'')+
   ([r.pages,r.characters,r.notes].some(Boolean)?card('<h2>页码、角色与趣事</h2><p>'+tx([r.pages,r.characters,r.notes].filter(Boolean).join(' · '))+'</p>','m30-note'):'')+
   card('<h2>关联成长主题</h2>'+themeLink,'m30-note')+
   (canEdit?btn(m30Symbol('pencil')+' 编辑记录',edit.pathname+edit.search,'primary m30-save'):'');
 }
 const physical=r?.bookId||selected.book?.id,catId=r?.editionId||selected.catalog?.id;
 const oldPhysical=r&&physical&&!books.some(b=>b.id===physical)?[[physical,(r.name||'未命名')+'（历史藏书）']]:[];
 const oldEdition=r&&catId&&!editions.some(b=>b.id===catId)?[[catId,(r.name||'未命名')+'（历史书目）']]:[];
 const picker=(label,event,content,open=false)=>`<details class="m30-fold"${open?' open':''}><summary>${event}<b>${label}</b>${icon('chevron-down')}</summary><div class="m30-fold-body">${content}</div></details>`;
 const sourceChoice=select('图书来源','sourceKey',[['','请选择来源'],...Object.entries({owned:'家中藏书',borrowed:'借入',library:'图书馆',other:'其他'})],source);
 const bookSelect=(label,field,empty,rows,history,wanted)=>{
  const editionLabel=b=>readingEditionLabel(b)+(b.position?' · '+b.position:'');
  const groups=new Map();
  if(field==='bookId')for(const book of rows){
   const key=editionLabel(book), group=groups.get(key)||[];
   group.push(book);groups.set(key,group);
  }
  const copyLabel=book=>{
   const label=editionLabel(book),group=groups.get(label);
   if(!group||group.length<2)return label;
   const short=book.id.slice(-6);
   return label+' · 记录 '+(group.filter(row=>row.id.slice(-6)===short).length===1?short:book.id);
  };
  return `<label class="field">${label}<select name="${field}"><option value="">${empty}</option>${rows.map(b=>`<option value="${tx(b.id)}" data-edition-key="${tx(readingEditionKey(b))}"${b.id===wanted?' selected':''}>${tx(copyLabel(b))}</option>`).join('')}${history.map(([id,label])=>`<option value="${tx(id)}" selected>${tx(label)}</option>`).join('')}</select></label>`;
 };
 const bookChoice=bookSelect('家中单册','bookId','请选择',books,oldPhysical,physical);
 const catalogChoice=bookSelect('馆外书目','editionId','登记新书目',editions,oldEdition,catId);
 const sourceForm=sourceChoice+
  `<fieldset data-m30-owned${external?' hidden disabled':''}>${bookChoice}</fieldset><fieldset data-m30-outside${external?'':' hidden disabled'}>${catalogChoice}`+
   `<fieldset data-m30-new-edition${catId?' hidden disabled':''}>${field('馆外书名','editionName','','text','maxlength="160"')}${field('ISBN（可留空）','editionIsbn','','text','maxlength="25" inputmode="numeric"')}</fieldset><small>馆外共读只记书目和共读，不会登记为藏书或账目。</small></fieldset>`;
 const radio=(key,options,value,icons)=>options.map((v,i)=>`<label class="m30-option"><input type="radio" name="${key}" value="${tx(v)}"${value===v?' checked':''}><span>${icons?media('decorations/'+m30Art[icons[i]]):'<i></i>'}${tx(v)}</span></label>`).join('');
 const moodOrder=['很喜欢','喜欢','不喜欢','暂不确定'];
 const sourcePick=picker('图书与来源',icon('book-closed'),sourceForm,openSource).replace('<details','<details id="m30-source-panel"'+(openSource?'':' hidden'));
 const mood=`<fieldset class="m30-moods"><legend>${media('decorations/decoration-heart.svg')} 孩子的喜欢程度 <small>（选填）</small></legend><div class="m30-grid">${radio('mood',moodOrder,r?.mood,['heart','star','cloud','bubble'])}</div></fieldset>`;
 const progress=`<fieldset class="m30-progress"><legend>${icon('book-open')} 阅读进度</legend><div>${radio('progress',readingProgress,r?.progress)}</div></fieldset>`;
 const emptyDuration=typeof r?.minutes==='number'&&r.minutes>0?r.minutes:'';
 const growthChoice=r&&Object.hasOwn(r,'growthTheme')?r.growthTheme:'inherit';
 const body=`<div class="m30-date">${m29Glyph('date')}<label class="field">共读日期${setupNativeDate()?`<span class="m30-datebox"><span aria-hidden="true" data-m30-date>${readingDateText(r?.date||day())}</span>${icon('chevron-down')}<input type="date" name="date" value="${tx(r?.date||day())}" required></span>`:manualRecordDate(r?.date||day(),{label:'共读日期'})}</label></div>${progress}${mood}`+
  `<div class="m30-clear"><button type="button" data-action="m30-clear" data-value="progress">清除进度</button><button type="button" data-action="m30-clear" data-value="mood">清除喜好</button></div>`+
  picker('时长与陪读者 <small>· 选填</small>',m30Symbol('clock'),field('时长（分钟，可留空）','minutes',emptyDuration,'number','min="1" max="1440"')+field('陪读者','caregiver',r?.caregiver,'text','maxlength="40" placeholder="如：妈妈陪读"'))+
  picker('家长评价 <small>· 选填</small>',m30Symbol('pencil'),area('家长评价','parentReview',r?.parentReview))+
  picker('页码、角色与趣事 <small>· 选填</small>',icon('book-open'),field('页码','pages',r?.pages,'text','maxlength="80"')+field('角色','characters',r?.characters,'text','maxlength="120"')+area('这次的趣事','notes',r?.notes))+
  picker('关联成长主题',media('decorations/decoration-sprout.svg'),themeLink+select('主题','growthTheme',[['inherit','随书目主题'],['','不关联'],...observationChoices],growthChoice));
 return mast+hero+`<form data-form="reading" data-id="${tx(r?.id||'')}" data-rev="${r?._rev??(r?.demo?0:r?1:0)}" class="m30-editor">
 ${sourcePick}${body}
 <p class="m30-status" data-m30-status role="status" aria-live="polite" hidden></p>
 <button type="button" class="btn tiny" data-action="m30-accept-edition" hidden>确认所选新版次</button>
 <button type="button" class="btn tiny" data-action="m30-refresh" hidden>重新加载最新记录</button>
 <button type="button" class="btn tiny" data-action="m30-delete-check" hidden>核对删除结果</button>
 <button class="btn primary m30-save" type="submit">${m30Symbol('save')} 保存共读记录</button>
 </form>`+(r?`<div class="m30-bottom">${control(m30Symbol('trash')+' 删除记录','delete','reading:'+r.id,'m30-delete')}${btn('查看记录',viewed.pathname+viewed.search,'tiny')}</div>`:'')+
 `<div class="m30-end-art" aria-hidden="true">${media('decorations/m30-footer-closed-original.webp')}${media('decorations/m30-footer-open-original.webp')}</div>`;
}

const growthItems=[
 ['language',28,29,'听、说与亲子阅读中的表达。'],['cognition',72,29,'分类、记忆、探索和理解周围事物。'],
 ['social',24,48,'在故事与生活中辨认和表达情绪。'],['sensory',76,48,'用听、看、触摸等方式感受生活。'],
 ['habits',28,67,'记录生活自理、习惯和日常小事。'],['arts',72,67,'从音乐、绘画和手作体验表达。'],
];
const growthData=()=>growthEvidence(list('reading'),list('observations'),list('books'),state.settings.childId);
const growthIconKey=tag=>growthItems[growthThemes.indexOf(tag)]?.[0]||'language';
const growthIcon=(tag,cls='')=>media('decorations/decoration-growth-'+growthIconKey(tag)+'.svg',cls);
const nodeQ=tag=>new URLSearchParams({nodeId:tag});
const observedLink=(x,q)=>'/growth/observations/'+encodeURIComponent(x.id)+(q?.size?'?'+q:'');
const readingLink=x=>'/reading-logs/'+encodeURIComponent(x.id);
const exactGrowthBook=record=>{
 const outside=!!record.editionId,book=outside?one('editions',record.editionId):one('books',record.bookId);
 // The historical edition keeps its own name/ISBN; never use a different book's photo.
 if(!book||book.format==='set'||!record.name||String(record.name).trim()!==String(book.name).trim()||isbnKey(record.isbn)!==isbnKey(book.isbn))return null;
 return {book,href:(outside?'/catalog/books/':'/books/')+encodeURIComponent(book.id),outside};
};
function growthLinkedBookReturn(url,book,outside){
 const q=url.searchParams,keys=[...q.keys()];
 if(!book||book.archived||book.deleted||new Set(keys).size!==keys.length)return '';
 const recordId=q.get('fromGrowthBook'),tag=q.get('nodeId');
 if(!q.has('nodeId')&&q.get('fromGrowth')==='timeline'){
  if(keys.some(k=>!['fromGrowthBook','fromGrowth','month','type','tag','evidenceKind','evidenceId'].includes(k))||
   q.get('evidenceKind')!=='reading'||q.get('evidenceId')!==recordId||!timelineAnchor('reading',recordId))return '';
  const row=growthData().events.find(x=>x.kind==='reading'&&x.id===recordId),match=row&&exactGrowthBook(row);
  if(!match||match.book.id!==book.id||match.outside!==outside)return '';
  return timelineGroups([row],q,false).length?growthTimelineReturn(url):timelinePath(q);
 }
 if(keys.some(k=>!['fromGrowthBook','nodeId','focus','fromGrowth','month','type','tag','evidenceKind','evidenceId'].includes(k)))return '';
 if((q.has('evidenceKind')||q.has('evidenceId'))&&(!growthTimelineReturn(url)||!timelineAnchor(q.get('evidenceKind'),q.get('evidenceId'))))return '';
 if(!/^[A-Za-z0-9_-]{1,160}$/.test(recordId||'')||!hasGrowthTheme(tag))return '';
 const focus=observationNodeFocus(q,tag);
 if(q.has('focus')&&!focus||q.has('fromGrowth')&&!growthTimelineReturn(url)||!q.has('fromGrowth')&&['month','type','tag'].some(k=>q.has(k)))return '';
 const row=growthData().nodes.find(n=>n.tag===tag)?.read.find(x=>x.id===recordId&&(!focus||x.growthFocus===focus));
 const matched=row&&exactGrowthBook(row);
 return matched&&matched.book.id===book.id&&matched.outside===outside?growthNodeReturn(url):'';
}
const growthBadges=node=>`<span class="growth-badges">${(node?.labels?.length?node.labels:['尚待探索']).map(text=>`<small>${text}</small>`).join('')}</span>`;
function growth({canEdit}){
 const data=growthData(),{events,nodes,readingCount,activeCount,observationCount}=data;
 const last=events[0],featured=events.find(x=>hasGrowthTheme(x.tag))||last,related=nodes.find(x=>x.tag===featured?.tag);
 const contact=events.find(x=>x.kind==='reading'&&hasGrowthTheme(x.tag));
 const b=featured?.kind==='reading'?exactGrowthBook(featured):null;
 const isObservation=featured?.kind==='observation';
 const treeSource=new URLSearchParams({fromGrowth:'tree',mode:'view'});
 const newObservation=new URLSearchParams({fromGrowth:'tree'});
 if(related)newObservation.set('nodeId',related.tag);
 const fromTree=row=>row.kind==='observation'?observedLink(row,treeSource):readingLink(row)+'?'+treeSource;
 const featurePath=featured?fromTree(featured):'/bookshelf';
 const featureAction=isObservation?' 查看观察':featured?' 查看共读':' 去书架共读';
 const featImage=isObservation?featured.photo:featured?.photo||b?.book?.photo;
 const info=featured?.kind==='reading'?readingSummary(featured):featured?[observationLabel(featured.evidence), featured.date].filter(Boolean).join(' · '):'';
 const canObserve=canEdit;
 const companion=isObservation?related?.read[0]:(canObserve?related?.observed[0]:null);
 const companionObservation=companion?.kind==='observation';
 const companionURL=companion?fromTree(companion):'';
 const companionRow=companion?`<a class="m04-companion" href="${tx(companionURL)}">${icon(companionObservation?'observation':'book-open')}<span><small>${companionObservation?'同类家长观察':'同类共读'}</small><b>${tx(companion.name||'未命名记录')}</b></span>${isoDate(companion.date)?`<time datetime="${tx(companion.date)}">${tx(companion.date)}</time>`:''}${arrow}</a>`:'';
 const preset=state.settings.avatarPreset;
 const avatar=preset==='whale'?'decorations/prop-whale-plush.webp':
   preset==='toddler'||demo()?'samples/avatars/sample-avatar-toddler-thumb.webp':'decorations/decoration-sprout.svg';
 return `<div class="m04-heading">
 ${media(avatar,'m04-avatar')}
 <div class="grow"><h1>宝贝的成长树</h1><p>每一次共读，都长出新叶子</p></div></div>
 <div class="m04-count" aria-label="成长记录概览">
 <span>${icon('book-open')}共读 <b>${readingCount}</b> 次</span><span>${media('decorations/decoration-leaf.svg')}点亮 <b data-growth-count>${activeCount}</b> 类</span>
 ${canObserve?`<span>${icon('search')}观察 <b>${observationCount}</b> 条</span>`:''}</div>
 <div class="m04-tree">${media('illustrations/illustration-growth-tree-mobile.webp','m04-tree-art')}
 <div class="m04-tree-props" aria-hidden="true">${activeCount?media('decorations/decoration-sparkle.svg','m04-tree-spark'):''}${media('decorations/decoration-leaf.svg','m04-tree-leaf')}${media('backgrounds/bg-growth-tree-original-ground.webp','m04-tree-ground')}${media('decorations/m04-tree-books-original.webp','m04-tree-books')}</div>
 ${contact?`<a class="m04-tree-contact" href="${tx(growthNode(contact.tag,contact.growthFocus))}" aria-label="接触过：查看${tx(contact.growthFocus||contact.tag)}的共读来源">${media('decorations/m04-contact-kitten-original.webp')}<small>接触过</small></a>`:''}
 ${nodes.map((n,i)=>{
   const [key,x,y]=growthItems[i],label=n.labels.join('、')||'尚待探索';
   return `<a data-node="${n.tag}" data-lit="${n.active?'yes':'no'}" class="m04-node${related?.tag===n.tag?' selected':''}" href="${growthNode(n.tag)}" style="--x:${x}%;--y:${y}%" aria-label="${n.tag}：${label}">
    ${media('decorations/m04-node-'+key+'-original.webp','m04-node-art')}<span class="m04-node-name">${n.tag}</span><small>${label}</small></a>`;
 }).join('')}</div>`+
 card(`<div class="m04-feature">
 ${pic(featImage)?'<span class="m04-feature-preview" data-growth-feature-photo="'+(isObservation?'observation':'reading')+'">'+img(featImage,'','m04-feature-art')+'</span>':growthIcon(featured?.tag,'m04-feature-art')}
 <div class="grow"><h2>${featured?tx(featured.name):'一起记录第一个成长瞬间'}</h2>
 <small>${featured?tx(info):'共读或记录一次生活观察，树上就会出现相应的记录。'}</small>
 ${related?growthBadges(related):''}</div></div>
 ${companionRow}<div class="actions">${canEdit?btn('⊕ 添加观察','/growth/observations/new?'+newObservation):''}${btn(icon(isObservation?'search':'book-open')+featureAction,featurePath,'primary m04-source')}</div>`,'m04-card')+
 `<a href="/growth/timeline" class="m04-recent">${media('decorations/decoration-leaf.svg')}<b>最近的成长瞬间</b><small>${last?tx([last.date,last.name].filter(Boolean).join(' · ')):'还没有可显示的记录'}</small>${arrow}</a>
 <p class="m04-note">记录探索与陪伴，不代表能力测评。</p>`;
}
function observationGrowthOrigin(u){
 const q=timelineFilters(u.searchParams);
 if(growthNodeReturn(u))for(const [k,v] of growthNodeParams(u,u.searchParams.get('nodeId')))q.set(k,v);
 else if(growthTimelineReturn(u)){q.set('fromGrowth','timeline');for(const [k,v] of timelineEvidenceParams(u.searchParams))q.set(k,v);}
 else if(growthTreeReturn(u))q.set('fromGrowth','tree');
 return q;
}
function growthObservationReturn(u,theme,focus){
 const markers=u.searchParams.getAll('fromObservation'),origins=u.searchParams.getAll('observationSource');
 if(markers.length!==1||!/^[A-Za-z0-9_-]{1,160}$/.test(markers[0])||origins.length!==1||origins[0].length>1000)return '';
 const observation=one('observations',markers[0]);
 if(!observation||observation.tag!==theme||observationThemeChoice(observation)!==(focus||theme))return '';
 const source=new URL(observedLink(observation),u.origin);source.search=origins[0];
 const clean=observationGrowthOrigin(source);
 if(String(clean)!==String(new URLSearchParams(origins[0])))return '';
 return observedLink(observation,clean);
}
function readingGrowthSource(u,id){
 const q=new URLSearchParams(),node=growthNodeReturn(u);
 if(node)return growthNodeParams(u,u.searchParams.get('nodeId'));
 if(growthTimelineReturn(u)){
  const filters=timelineFilters(u.searchParams),evidence=timelineEvidenceParams(u.searchParams);
  for(const [k,v] of filters)q.set(k,v);
  q.set('fromGrowth','timeline');
  if(evidence.get('evidenceKind')==='reading'&&evidence.get('evidenceId')===id)for(const [k,v] of evidence)q.set(k,v);
  return q;
 }
 if(growthTreeReturn(u)){q.set('fromGrowth','tree');return q;}
 const histories=u.searchParams.getAll('history');
 if(histories.length===1&&readingHistoryReturn(histories[0],id))q.set('history',histories[0]);
 return q;
}
function growthReadingReturn(u,events,tag,focus){
 const markers=u.searchParams.getAll('fromReading'),origins=u.searchParams.getAll('readingSource');
 if(markers.length!==1||!timelineAnchor('reading',markers[0])||origins.length!==1||origins[0].length>1600)return '';
 const row=events.find(e=>e.kind==='reading'&&e.id===markers[0]&&e.tag===tag&&(!focus||e.growthFocus===focus));
 if(!row)return '';
 const source=new URL(readingLink(row),u.origin);source.search=origins[0];
 const clean=readingGrowthSource(source,row.id);
 if(String(clean)!==String(new URLSearchParams(origins[0])))return '';
 clean.set('mode','view');
 return source.pathname+'?'+clean;
}
function growthDetail({id,url:u,canEdit}){
 const focus=observationNodeFocus(u.searchParams,id);
 const parentQ=growthNodeParams(u,id);parentQ.delete('focus');parentQ.delete('nodeId');
 const fromObservation=canEdit?growthObservationReturn(u,id,focus):'';
 const timelineBack=growthTimelineReturn(u),originRow=timelineEvidenceParams(u.searchParams),data=growthData();
 const timelineRowValid=!timelineBack.includes('#')||timelineGroups(data.events,u.searchParams,canEdit).some(([,rows])=>
  rows.some(row=>row.kind===originRow.get('evidenceKind')&&row.id===originRow.get('evidenceId')));
 const fromReading=growthReadingReturn(u,data.events,id,focus);
 const back=fromObservation||fromReading||(focus?growthNode(id)+(parentQ.size?'?'+parentQ:''):
  (timelineRowValid?timelineBack:timelinePath(u.searchParams))||'/growth');
 const focusQ=new URLSearchParams(parentQ);focusQ.set('focus','自然观察');
 const focusHref=growthNode(id)+'?'+focusQ;
 const mast=(title)=>`<header class="m31-head"><a href="${tx(back)}" aria-label="${fromObservation?'返回家长观察':fromReading?'返回共读记录':'返回成长来源'}">${icon('back')}</a><b>${tx(title)}</b></header>`;
 if(!hasGrowthTheme(id))return mast('成长节点')+blank('没有这个主题',btn('回成长树','/growth','primary'));
 const node=data.nodes.find(n=>n.tag===id),[,,,parentMeaning]=growthItems[growthThemes.indexOf(id)];
 const title=focus||id,meaning=focus==='自然观察'?'留意身边植物与季节的变化。':parentMeaning;
 const q=growthNodeParams(u,id);if(!focus)q.delete('focus');q.set('mode','view');
 const bip=exactGrowthBook;
 const related=new Map(),snapshot=record=>tx(displayBookTitle(record.name||'未命名图书'));
 for(const entry of focus?node.read.filter(event=>event.growthFocus===focus):node.read){
  const b=bip(entry);
  if(b&&!related.has(b.href)){
   const backOrigin=growthNodeParams(u,id);backOrigin.set('fromGrowthBook',entry.id);
   related.set(b.href,{...b,href:b.href+'?'+backOrigin});
  }
 }
 const year=day().slice(0,4);
 const calendar=date=>{
  if(!isoDate(date))return '日期未填';
  const [y,m,d]=date.split('-').map(Number);
  return (date.slice(0,4)===year?'':y+'年')+m+'月'+d+'日';
 };
 const displayDate=date=>isoDate(date)?`<time datetime="${tx(date)}" title="${tx(readingDateText(date))}">${calendar(date)}</time>`:calendar(date);
 const binocular=`<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="6.8" cy="15.5" r="4.6"/><circle cx="17.2" cy="15.5" r="4.6"/><path d="m2.5 13.7 3.3-7.1a2.7 2.7 0 0 1 5.1 1l.5 6m10.1.1-3.3-7.1a2.7 2.7 0 0 0-5.1 1l-.5 6m-1.2 1.8h1.2"/></svg>`;
 const sourceOrdinals=sameDayReadingOrdinals(data.events.filter(e=>e.kind==='reading'));
 const observationOrdinals=canEdit?sameDayObservationOrdinals(data.events):new Map();
 const group=event=>{
  const read=event.kind==='reading', subject=read?bip(event):null, evidence=read?'共读':event.evidence==='tried'?'尝试过':'生活中发现';
  const ordinal=(read?sourceOrdinals:observationOrdinals).get(event.id);
  const caption=ordinal?'同日记录 '+ordinal:'';
  const desc=read?(event.notes||event.parentReview||[event.source,event.progress].filter(Boolean).join(' · ')||'亲子共读记录'):event.notes||'没有填写观察详情';
  const photo=read?event.photo||subject?.book.photo:event.photo;
  const href=read?readingLink(event)+'?'+q:observedLink(event,q),title=read?'绘本'+snapshot(event):tx(event.name||'未命名观察');
  return `<article class="m31-source ${read?'m31-reading':'m31-observed'}" data-m31-evidence="${tx(event.id)}">
  <header><h2>${read?icon('book-open'):binocular}${read?'阅读证据':'家长观察'}</h2><small>${displayDate(event.date)} · ${tx(evidence)}${caption?' · '+tx(caption):''}</small></header>
  <div class="m31-evidence-body">${img(photo,'','m31-thumb')||`<span class="m31-thumb m31-no-photo">${read?icon('book-open'):growthIcon(id)}</span>`}
  <div><h3>${title}</h3><p>${tx(desc)}</p></div>
  ${btn((read?'查看阅读':'查看观察')+(caption?'<span class="visuallyhidden">，'+tx(caption)+'</span>':'')+arrow,href,'primary m31-view')}</div></article>`;
 };
 const sources=node.sources.filter(e=>(e.kind==='reading'||canEdit)&&(!focus||(e.kind==='reading'?e.growthFocus:observationThemeChoice(e))===focus));
 const labels=[...(sources.some(x=>x.kind==='observation'&&x.evidence==='tried')?['尝试过']:[]),
  ...(sources.some(x=>x.kind==='reading')?['接触过']:[]),
  ...(sources.some(x=>x.kind==='observation'&&x.evidence!=='tried')?['家长观察']:[])];
 const hero=`<div class="m31-hero">${media('decorations/m31-growth-frame-original.webp','m31-hero-branch')}
 <div class="m31-hero-books" aria-hidden="true">${media('decorations/m31-growth-book-original.webp')}</div>
 ${media('decorations/m31-growth-shelf-original.webp','m31-hero-shelf')}<h1>成长节点详情</h1></div>`;
 const exact=[...related.values()];
 const actionText=icon('book-open')+' 看看相关书籍';
 const bookAction=focus&&!exact.length?btn(actionText,'/bookshelf?'+new URLSearchParams({tag:id}),'m31-books'):exact.length===1?btn(actionText,exact[0].href,'m31-books'):
  `<details class="m31-book-list"><summary class="btn m31-books">${actionText}</summary>
   ${exact.length?exact.map(x=>item(x.book.name,x.href,x.outside?'馆外书目':'家中藏书',x.book.photo)).join(''):
    `<p>${node.read.length?'历史共读仍保留，没有可确认的当前版本。':'还没有关联图书。'}</p>${btn('去书架找这类书','/bookshelf?'+new URLSearchParams({tag:id}),'tiny')}`}</details>`;
 return mast(title)+hero+
 `<section class="m31-status"><div class="m31-status-band">${media('decorations/m31-status-leaves-original.webp')}<h2>${tx(title)}</h2><span class="growth-badges">${(labels.length?labels:['尚待探索']).map((x,i)=>`<small>${i===0?'<i aria-hidden="true">'+(labels.length?'✓':'·')+'</i>':''}${x}</small>`).join('')}</span></div><p>${tx(meaning)}</p></section>
 <p class="m31-caution"><b aria-hidden="true">i</b>节点不代表能力掌握，仅记录孩子在这方面的经历。</p>
 <div class="m31-sources" aria-label="成长来源">${sources.length?sources.map(group).join(''):
  `<section class="m31-empty">${growthIcon(id)}<h2>尚待探索</h2><p>${focus?'还没有归入自然观察的记录。把一次共读或生活发现归到这里，就能留下探索的足迹。':'还没有可显示的来源。一次共读或生活小记录，就能留下探索的足迹。'}</p></section>`}</div>
 <div class="m31-actions">${canEdit?btn(icon('add')+' 添加生活观察','/growth/observations/new?'+growthNodeParams(u,id),'primary m31-add'):''}${bookAction}${!focus&&id==='感官'&&(canEdit||node.read.some(e=>e.growthFocus==='自然观察'))?btn('自然观察',focusHref,'m31-books'):''}</div>
 <div class="m31-foot">${control('刷新来源','m31-refresh','','tiny')}<small role="status" data-m31-status></small></div>`;
}
function growthObservation({id,url:u,canEdit,canExport=false}){
 const o=one('observations',id),fromAssets=canExport?recordPhotoAssetBack(u.searchParams,o):'';
 const back=fromAssets||(!id&&growthTreeReturn(u))||growthBack(u),q=observationGrowthOrigin(u);
 const editing=canEdit&&(!o||u.searchParams.get('mode')==='edit');
 const title=editing?'记下一点小成长':'家长观察';
 const header=`<header class="m32-head"><a href="${tx(back)}" aria-label="${fromAssets?'返回照片与模型资产':'返回来源'}">${icon('back')}</a><h1>${title}</h1><span aria-hidden="true">${media('decorations/m32-observation-wordmark-original.webp')}</span></header>
 <div class="m32-shelf" aria-hidden="true">${media('decorations/m32-observation-vine-original.webp','m32-shelf-vine')}${media('decorations/m32-observation-shelf-original.webp','m32-shelf-books')}</div>`;
 if(!canEdit)return header+blank('这条观察不可查看或修改',btn('返回成长','/growth'));
 if(id&&!o)return header+blank('未找到这条观察',btn('返回来源',back,'primary'));
 const ordinal=o?sameDayObservationOrdinals(growthData().events).get(o.id):null;
 const observationOrdinal=ordinal?'同日记录 '+ordinal:'';
 const warning=`<p class="m32-tip m32-observation-tip">${media('decorations/m32-observation-whale-original.webp')}<span>记录家长看到的瞬间，不作能力判断。</span></p>`;
 const err=`<p class="m32-status" role="status" aria-live="polite" data-m32-status hidden></p><button type="button" class="btn tiny" data-action="m32-refresh" hidden>载入最新记录</button>`;
 const del=o?control(m30Symbol('trash')+' 删除','m32-delete',o.id,'m32-delete'):'';
 if(!editing){
  const editQ=new URLSearchParams(q);editQ.set('mode','edit');if(fromAssets)editQ.set('assetFrom',fromAssets);
  const nodeHref=hasGrowthTheme(o.tag)?new URL(growthNode(o.tag,observationThemeChoice(o)),u.origin):null;
  if(nodeHref){nodeHref.searchParams.set('fromObservation',o.id);nodeHref.searchParams.set('observationSource',q);}
  const observationTopic=nodeHref?btn(growthIcon(o.tag)+tx(observationThemeChoice(o)),nodeHref.pathname+nodeHref.search,'tiny'):'<span>未分类</span>';
  const outside=growthTimelineReturn(u)&&observationOutsideTimeline(o,q);
  return header+(outside?'<p class="m32-tip" data-m32-filtered-return>这条观察不在刚才的时间线筛选中；返回会保留原筛选。</p>':'')+`<section class="m32-section m32-read" data-m32-revision="${o._rev||1}"><h2>${tx(o.name)}</h2>
   <div class="m32-read-meta"><time datetime="${tx(o.date)}">${tx(isoDate(o.date)?readingDateText(o.date):'日期未填写')}</time>${observationTopic}<b>${tx(observationLabel(o.evidence))}</b>${observationOrdinal?'<small data-m32-same-day>'+tx(observationOrdinal)+'</small>':''}</div>
   ${o.notes&&o.notes!==o.name?`<p class="m04-observation-notes">${tx(o.notes)}</p>`:''}
   ${pic(o.photo)?control(img(o.photo,'','m04-observation-photo')+'<span class="visuallyhidden">放大查看观察照片</span>','m32-zoom','read','m32-photo-zoom'):''}</section>`+warning+err+
   btn(m30Symbol('pencil')+' 编辑观察',observedLink(o,editQ),'primary m32-save')+del;
 }
 const selected=observationThemeChoice(o)||(growthNodeReturn(u)?observationNodeFocus(u.searchParams,u.searchParams.get('nodeId'))||u.searchParams.get('nodeId'):q.get('tag')||'');
 const selectedTheme=observationTheme(selected);
 const text=o?.notes||o?.name||'',sourceTitle=o?.notes?o.name:'';
 const radio=(key,label,mark)=>`<label><input type="radio" name="evidence" value="${key}"${o?.evidence===key?' checked':''} required><span>${mark} ${label}</span></label>`;
 return header+(observationOrdinal?'<p class="m32-tip" data-m32-same-day>'+tx(observationOrdinal)+' · 编辑原观察</p>':'')+`<form data-form="observation" data-id="${tx(o?.id||'')}" data-revision="${o?o._rev||1:0}" class="m32-editor">
   <div class="m32-line m32-section">${m29Glyph('date')}<label for="m32-date">日期</label>${setupNativeDate()?`<div class="m32-date"><span data-m32-date aria-hidden="true">${readingDateText(o?.date||day())}</span>${icon('chevron-down')}<input id="m32-date" type="date" name="date" value="${tx(o?.date||day())}" required></div>`:manualRecordDate(o?.date||day(),{id:'m32-date'})}</div>
   <div class="m32-line m32-section">${media('decorations/decoration-leaf.svg')}<label for="m32-tag">主题</label><div class="m32-tag"><select id="m32-tag" name="tag" required><option value="">请选择主题</option>${observationChoices.map(t=>`<option value="${tx(t)}"${t===selected?' selected':''}>${tx(t)}</option>`).join('')}</select>${icon('chevron-down')}</div></div>
   <fieldset class="m32-section m32-choice"><legend class="visuallyhidden">记录状态</legend><span class="m32-caption">${media('decorations/m32-status-flag-original.webp')}<b>记录状态</b></span><div>${radio('tried','尝试过','<i aria-hidden="true">✓</i>')}${radio('observed','观察到',media('decorations/m32-status-binocular-original.webp'))}</div></fieldset>
   <section class="m32-section m32-event"><label for="m32-event" class="m32-caption">${m30Symbol('pencil')}<b>生活事件</b><small>（发生了什么）</small></label><div>
   <textarea placeholder="写下刚刚发生的一件小事…" id="m32-event" name="notes" maxlength="${Math.max(200,text.length)}" rows="2">${tx(text)}</textarea><small data-m32-count>${text.length} / 200</small></div></section>
   <section class="m32-section m32-photo">
    <h2 class="m32-caption">${icon('camera')}照片 <small>（可选）</small></h2>
    <div class="m32-tiles"><div id="photo-frame" class="m32-photo-frame">${pic(o?.photo)?control(img(o.photo,'')+'<span class="visuallyhidden">放大查看当前观察照片</span>','m32-zoom','edit','m32-photo-zoom'):'<span>没有照片</span>'}</div>
    <details class="m32-pick"><summary><i aria-hidden="true">＋</i><b>${o?.photo?'更换照片':'添加照片'}</b></summary><div>
     <label class="btn">${icon('camera')} 拍照<input class="visuallyhidden" type="file" accept="${localPhotoAccept}" capture="environment" data-photo></label>
     <label class="btn">${icon('add')} 从相册选<input class="visuallyhidden" type="file" accept="${localPhotoAccept}" data-photo></label></div></details></div>
    <small data-m32-photo-status role="status"></small>
    <button class="btn tiny" type="button" data-action="m32-revert-photo" hidden>撤回这张新照片</button>
    <label class="m32-remove"${o?.photo?'':' hidden'}><input type="checkbox" name="removePhoto" value="yes">本次不保留照片</label>
   </section>
   <details class="m32-section m32-extra"><summary>${icon('book-open')}关联主题与更多备注${icon('chevron-down')}</summary>
    <div><a data-m32-theme class="btn tiny" href="${tx(selectedTheme?growthNode(selectedTheme.tag,selectedTheme.observationFocus):'/growth')}"${selected?'':' hidden'}>${tx(selected)}</a><small data-m32-no-theme${selected?' hidden':''}>选好主题后将出现在相应成长节点。</small>
    ${field('短标题／备注（选填）','name',sourceTitle,'text','maxlength="100" placeholder="不填时使用生活事件的开头"')}</div></details>
   ${warning}${err}<button class="btn primary m32-save" type="submit">${m30Symbol('save')} 保存观察</button>
  </form>${del}`;
}
function growthTimeline({url:u,canEdit}){
 const q=timelineFilters(u.searchParams),type=q.get('type')||'all',month=q.get('month')||'',tag=q.get('tag')||'';
 const refine=(key,value)=>{const p=new URLSearchParams(q);value?p.set(key,value):p.delete(key);return timelinePath(p);};
 const {events}=growthData(),groups=timelineGroups(events,q,canEdit);
 const detailQ=new URLSearchParams(q);detailQ.set('mode','view');detailQ.set('fromGrowth','timeline');
 const addQ=new URLSearchParams(q);addQ.set('fromGrowth','timeline');
 const add='/growth/observations/new?'+addQ;
 const bookArt=media('decorations/m33-timeline-shelf-original.webp','m33-shelf');
 const monthLabel=m=>m?m.slice(0,4)+'年'+Number(m.slice(5))+'月':'所有月份';
 const glyph=(kind)=>kind==='reading'?icon('book-open'):media('decorations/decoration-leaf.svg');
 const pick=(id,name)=>`<a class="m33-type${type===id?' on':''}" href="${tx(refine('type',id))}"${type===id?' aria-current="true"':''}>${id==='all'?'':glyph(id)}${name}</a>`;
 const mast=`<header class="m33-head"><a href="/growth" aria-label="返回成长树">${icon('back')}</a>
 <div><p>${img(A+'decorations/m33-wordmark-original.webp','小鲸成长屋','m33-wordmark')}</p><h1>成长回忆</h1></div>${bookArt}</header>`;
 const choices=`<div class="m33-tools">
 <details class="m33-month" name="m33-timeline-filter"><summary>${m29Glyph('date')}<span>${monthLabel(month)}</span>${icon('chevron-down')}</summary>
 <form data-form="growth-month" class="m33-time-pick">${nativeMonthField('选择月份','成长回忆月份',month)}<button class="btn" type="submit">查看</button>
 ${month?btn('所有月份',refine('month',''),'m33-clear-month'):''}</form></details>
 <details class="m33-topics" name="m33-timeline-filter"><summary>${media('decorations/decoration-leaf.svg')}${tx(tag||'主题筛选')}${icon('chevron-down')}</summary>
 <div class="m33-topic-options">${['',...growthThemes].map(t=>`<a href="${tx(refine('tag',t))}"${t===tag?' aria-current="true"':''}>${tx(t||'全部主题')}</a>`).join('')}</div></details></div>
 <div class="m33-types" aria-label="记录类型">${pick('all','全部')}${pick('reading','共读')}${canEdit?pick('observation','生活观察'):''}</div>`;
 const readingOrdinals=sameDayReadingOrdinals(events.filter(e=>e.kind==='reading'));
 const observationOrdinals=canEdit?sameDayObservationOrdinals(events):new Map();
 const row=e=>{
  const read=e.kind==='reading',exact=read?exactGrowthBook(e):null,anchor=timelineAnchor(e.kind,e.id),ownQ=new URLSearchParams(detailQ);
  if(anchor){ownQ.set('evidenceKind',e.kind);ownQ.set('evidenceId',e.id);}
  const href=read?readingLink(e)+'?'+ownQ:observedLink(e,ownQ);
  const returned=!!anchor&&u.hash==='#'+anchor;
  const title=read?'共读了'+displayBookTitle(e.name||'未命名图书'):e.name||'未命名观察';
  const ordinal=(read?readingOrdinals:observationOrdinals).get(e.id);
  const readingOrdinal=ordinal?'同日记录 '+ordinal:'';
  const description=read?[e.source,e.minutes>0?e.minutes+' 分钟':''].filter(Boolean).join(' · '):e.notes&&e.notes!==e.name?e.notes:'';
  const photo=read?e.photo||exact?.book.photo:e.photo, thumb=img(photo,read?'图书封面':'观察照片','m33-thumb');
  const clock=isoDate(e.date)?`<time datetime="${tx(e.date)}">${Number(e.date.slice(5,7))}月${Number(e.date.slice(8))}日</time>`:'<span class="m33-no-date">日期未填</span>';
  const badge=read?'共读记录':'生活观察 · '+observationLabel(e.evidence);
  const nodeQ=new URLSearchParams(q);nodeQ.set('fromGrowth','timeline');
  if(anchor){nodeQ.set('evidenceKind',e.kind);nodeQ.set('evidenceId',e.id);}
  const bookQ=new URLSearchParams(nodeQ);if(read&&anchor)bookQ.set('fromGrowthBook',e.id);
  const exactHref=exact?exact.href+(anchor?'?'+bookQ:''):'';
  const topic=read?e.growthFocus||e.tag:observationThemeChoice(e),theme=observationTheme(topic);
  if(theme?.observationFocus)nodeQ.set('focus',theme.observationFocus);
  const node=theme&&theme.tag===e.tag?growthNode(e.tag)+'?'+nodeQ:'';
  return `<article class="m33-entry ${read?'m33-reading':'m33-observed'}${returned?' m33-returned':''}"${anchor?` id="${tx(anchor)}"`:''} data-m33-id="${tx(e.id)}" data-m33-kind="${e.kind}">
  <div class="m33-entry-head">${clock}<a href="${tx(href)}" class="m33-badge">${glyph(e.kind)}${tx(badge)}${arrow}</a></div>
  <div class="m33-entry-body${thumb?'':' no-photo'}">${thumb?`<a href="${tx(href)}" class="m33-image" aria-label="${tx(title)}">${thumb}</a>`:''}
  <div class="m33-copy"><a href="${tx(href)}" class="m33-detail"><h3>${tx(title)}</h3>${readingOrdinal?'<span class="visuallyhidden">，'+tx(readingOrdinal)+'</span>':''}${arrow}</a>
  ${read?'<small class="m33-count">1 次共读'+(readingOrdinal?' · '+tx(readingOrdinal):'')+'</small>':readingOrdinal?'<small class="m33-count">'+tx(readingOrdinal)+'</small>':''}${description?`<p>${tx(description)}</p>`:''}
  ${node||exact?`<div class="m33-related">${node?`<a class="m33-related-node" href="${tx(node)}">${growthIcon(e.tag)}${tx(topic)}</a>`:''}${exact?`<a class="m33-related-book" href="${tx(exactHref)}">${icon('book-open')} 查看图书</a>`:''}</div>`:''}</div></div></article>`;
 };
 const list=groups.length?groups.map(([key,events])=>`<section class="m33-group" data-m33-month="${key}" aria-label="${key?monthLabel(key):'日期未填'}">
 ${!month?`<h2>${key?monthLabel(key):'日期未填'}</h2>`:''}<div class="m33-rail">${events.map(row).join('')}</div></section>`).join(''):
 `<section class="m33-empty">${media('decorations/decoration-sprout.svg')}<h2>${q.size?'没有符合筛选的成长记录':'还没有可显示的成长记录'}</h2>
 ${q.size?btn('清空筛选','/growth/timeline'):btn('去书架共读','/bookshelf')}</section>`;
 return mast+choices+list+`<div class="m33-refresh">${control('刷新记录','m33-refresh','','tiny')}<small data-m33-status role="status"></small></div>`+
 (canEdit?`<footer class="m33-footer" aria-label="成长操作">${media('decorations/m33-timeline-books-original.webp')}${btn(icon('add')+' 添加生活观察',add,'primary m33-add')}${media('decorations/m33-timeline-whale-original.webp')}</footer>`:'');
}

const spendPeriods={month:'按月',year:'按年',all:'累计'};
const purchaseUrl=x=>'/spending/purchases/'+encodeURIComponent(x.id);
const shownYuan=n=>n<0?'−'+yuan(-n):yuan(n);
const purchaseThumb=x=>x.photo||one('garments',x.garmentId)?.photo||one('books',x.bookId)?.photo||
 (x.demo?A+({'demo-purchase-1':'samples/garments/sample-garment-cardigan-blue-thumb.webp','demo-purchase-2':'samples/books/sample-book-animal-friends-thumb.webp','demo-purchase-3':'samples/garments/sample-garment-jacket-beige-thumb.webp'}[x.id]||'icons/wallet.svg'):'');
const queryPath=(p,q)=>p+(q.size?'?'+q:'');
function spending({url:u,canEdit,canExport=canEdit}){
 const now=day(),{period,month,year,category,asof}=ledgerQuery(u.searchParams,now);
 const overview={period,month,year,category},q=new URLSearchParams({period,month,year,...(category?{category}:{})});
 const toTransactions=(p=q)=>overviewTransactionsURL(p,overview);
 const all=list('purchases'),ps=all.filter(x=>ledgerCategories.includes(x.category)&&(!category||x.category===category));
 const v=spend(ps,period,asof),positive=v.net>0&&v.clothes>=0&&v.books>=0,ring=positive&&!category;
 const pendingAllocation=ps.filter(x=>!x.gift&&Array.isArray(x.lines)&&x.lines.length&&withinPeriod(x.date,period,asof)).map(x=>({x,unallocated:purchaseUnallocated(x)})).filter(r=>r.unallocated>0).sort((a,b)=>comparePurchaseDate(a.x,b.x));
 const stillToAllocate=pendingAllocation.reduce((n,r)=>n+r.unallocated,0);
 const visibleAllocations=pendingAllocation.slice(0,8);
 const returnedAllocation=visibleAllocations.find(({x})=>overviewAllocationAnchor(x.id)&&u.hash==='#'+overviewAllocationAnchor(x.id));
 const clothesPercent=ring?Math.round(v.clothes/v.net*100):null,booksPercent=ring?100-clothesPercent:null;
 const pctLabel=p=>p===0?'0%':p===100?'100%':p+'%';
 const circleText=(p,start,span,kind)=>{
  const angle=(start+span/2)*2*Math.PI,x=(50+39.5*Math.sin(angle)).toFixed(2),y=(50-39.5*Math.cos(angle)).toFixed(2);
  return `<span class="m05-ring-share ${kind}" aria-hidden="true" style="--share-x:${x}%;--share-y:${y}%">${pctLabel(p)}</span>`;
 };
 const clothingRatio=ring?v.clothes/v.net:0;
 const ringText=ring&&clothesPercent>=18&&booksPercent>=18?
  circleText(clothesPercent,0,clothingRatio,'clothes')+circleText(booksPercent,clothingRatio,1-clothingRatio,'books'):'';

 const recent=ps.filter(x=>withinPeriod(x.date,period,asof)).sort(comparePurchaseDate).slice(0,3);
 const newPurchase=overviewPurchaseURL(overview);
 const addPurchase=canEdit?btn('记一笔购买',newPurchase,'tiny'):'';
 const noRecent=v.refund>0?card(`<div class="empty m05-refund-only"><h2>这段时间没有购买，但有退款</h2><div class="actions">${btn('查看本期退款',toTransactions(new URLSearchParams([...q,['type','refund']])),'primary tiny')}${addPurchase}</div></div>`):blank('本期没有购买',addPurchase);
 const headingLabel=period==='all'?'累计':period==='year'?(year===now.slice(0,4)?'本年':year+' 年'):(month===now.slice(0,7)?'本月':month.replace('-',' 年 ')+' 月');
 const shortPeriod=period==='all'?'全部日期':period==='year'?year+'年':month.replace('-','年')+'月';
 const legend=(title,amount)=>{const p=title==='衣物'?clothesPercent:booksPercent;return `<div class="m05-legend-row"><i class="${title==='图书'?'book':''}" aria-hidden="true"></i><span>${title}${p===null?'':`<small data-m05-share="${p}">${pctLabel(p)}</small>`}</span><b>${shownYuan(amount)}</b></div>`;};
 const calendarMark='<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M16 3v4M8 3v4M3 10h18m-13 5h2m4 0h2"/></svg>';
 const exportMark='<svg viewBox="0 0 22 22" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 14V3m-4 4 4-4 4 4M4 12v7h14v-7"/></svg>';
 const displayedNet=shownYuan(v.net),compactCircle=displayedNet.length<=5;
 const longestLedger=Math.max(shownYuan(v.clothes).length,shownYuan(v.books).length);
 const hero=`<aside class="m05-hero"${displayedNet.length>=12?' data-m05-long-net':''}${displayedNet.length>=16?' data-m05-wide-net':''}><div class="m05-hero-copy"><h2>${headingLabel}净投入</h2><strong data-net="${v.net}"${v.net>0&&displayedNet.length<=8?' class="m05-net-rays"':''}>${displayedNet}</strong><small>实付 <b>${yuan(v.paid)}</b> <span>−</span> 退款 <b>${yuan(v.refund)}</b></small></div>
 ${media('backgrounds/bg-spending-whale-wave.webp','m05-whale')}<svg class="m05-waves" aria-hidden="true" viewBox="0 0 400 44" preserveAspectRatio="none"><path fill="#c6e1e3" d="M0 34q30-22 63-11T133 28Q182 42 223 20T304 19Q360 29 400 6v38H0z"/><path fill="#79bbcb" d="M0 39q44 0 61-5t49 1q34 9 84-5t90 4q34 5 55-7t61-1v18H0z"/></svg></aside>`;
 return `<div class="m05-title">${media('backgrounds/bg-spending-original-masthead.webp','m05-masthead-art')}<a href="/today" class="m05-brand" aria-label="小鲸成长屋，返回今日小屋">${img(A+'decorations/m05-wordmark-original.webp','')}</a><h1>花费账本</h1>${canExport?`<a class="btn tiny m05-export" href="${tx(toTransactions()+'#m34-export')}" aria-label="查看当前范围并导出流水 CSV">${exportMark} 导出</a>`:'<span></span>'}</div>
 <div class="m05-controls"><details class="m05-period"><summary class="btn tiny">${calendarMark}${shortPeriod} ▾</summary>
 <form data-form="spending-period" class="m05-period-fields">
 ${select('查看范围','period',Object.entries(spendPeriods),period)}
 ${nativeMonthField('月份','账本月份',month)}
 ${field('年份','year',year,'number','min="1" max="9999" step="1" inputmode="numeric"')}
 <button type="submit" class="btn primary tiny">查看</button></form></details>
 <div class="m05-cats" aria-label="花费分类">${['全部',...ledgerCategories].map((label,i)=>{const p=new URLSearchParams(q);if(i)p.set('category',label);else p.delete('category');const on=i?label===category:!category;return `<a class="chip${on?' on':''}" href="${tx(queryPath('/spending',p))}"${on?' aria-current="true"':''}>${label}</a>`;}).join('')}</div></div>`+
 hero+
 card(`<div class="m05-chart ${ring?'with-ring':'with-amounts'}" data-ledger-chart="${ring?'ring':v.clothes<0||v.books<0?'signed':v.net===0?'zero':'single'}"${longestLedger>=10?' data-m05-long-legend':''}${longestLedger>=16?' data-m05-wide-legend':''}>
 ${ring?`<div class="m05-ring" role="img" aria-label="净投入合计 ${shownYuan(v.net)}，衣物 ${shownYuan(v.clothes)} ${pctLabel(clothesPercent)}，图书 ${shownYuan(v.books)} ${pctLabel(booksPercent)}" style="--cloth-share:${clothingRatio*100}%"><b>${compactCircle?displayedNet:'合计'}</b>${ringText}</div>`:
  `<p class="m05-chart-caption">${v.clothes<0||v.books<0?'退款使部分净支出为负，按金额展示。':v.net===0?'本期净投入为零。':'所选分类净投入'}</p>`}
 <div class="m05-legend">${ring&&!compactCircle?'<p class="m05-ring-total">净投入 <b>'+tx(displayedNet)+'</b></p>':''}${category==='图书'?'':legend('衣物',v.clothes)}${category==='衣物'?'':legend('图书',v.books)}</div></div>`,'m05-chart-card')+
 `<div class="m05-section"><h2>${icon('wallet')} 最近购买</h2><a href="${tx(toTransactions())}">全部流水 ›</a></div>`+
 (recent.length?`<div class="m05-recent">${recent.map(x=>{
   const title=x.gift?'礼物':yuan(x.amount),refundText=validRefund(x)?yuan(refundedTotal(x)):'';
   const date=isoDate(x.date)?`<time datetime="${tx(x.date)}" title="${tx(readingDateText(x.date))}">${tx(period==='month'?x.date.slice(5):x.date)}</time>`:'日期待补';
   return `<a class="m05-row"${title.length>=9||refundText.length>=9?' data-m05-row-money':''} href="${tx(overviewPurchaseDetailURL(x.id,overview))}">
   ${img(purchaseThumb(x),'','m05-thumb')||icon(x.category==='图书'?'book-closed':'wallet')}
   <div class="grow"><h3>${tx(x.name)}</h3><small>${date}</small></div><div class="m05-row-money"><b>${title}</b>
   ${refundText?`<small class="m05-refund">已退款 ${refundText}</small>`:''}</div></a>`;
 }).join('')}</div>`:noRecent)+
 `<div class="m05-meta"><a href="${tx(queryPath('/spending/missing-prices',q))}">◇ 待补价格 <b>${v.unknown}</b> 件</a><a href="${tx(toTransactions(new URLSearchParams({period:'all',kind:'gift',...(category?{category}:{})})))}">♧ 礼物 <b>${v.gifts}</b> 件</a></div>
 <p class="m05-source">仅统计衣物和图书；待补价格和礼物为所选分类全期。</p>`+
 (stillToAllocate?`<details class="m05-unallocated" data-cents="${stillToAllocate}"${returnedAllocation?' open':''}><summary>待分摊 <strong>${yuan(stillToAllocate)}</strong> · ${pendingAllocation.length} 笔</summary><p>已计入所选范围实付，不另加花费。</p><ul>${visibleAllocations.map(r=>{
  const {x,unallocated}=r,anchor=overviewAllocationAnchor(x.id);
  return `<li${anchor?' id="'+tx(anchor)+'"':''}${r===returnedAllocation?' class="m05-allocation-returned"':''}><a href="${tx(overviewPurchaseDetailURL(x.id,overview,{allocation:true}))}">${tx(x.name)} <b>${yuan(unallocated)}</b></a></li>`;
 }).join('')}</ul>${pendingAllocation.length>8?btn('查看全部流水',toTransactions(),'tiny'):''}</details>`:'')+
 (v.undated?`<a class="notice m05-undated-nav" href="${tx(queryPath('/spending/missing-prices',new URLSearchParams([...q,['queue','paid-dates']])))}"><span class="grow">日期待补 ${yuan(v.undated)}，只计累计。 <strong>核对日期</strong></span>${arrow}</a>`:'')+
 (v.invalid?note('有 '+v.invalid+' 项金额或退款待核对，异常金额未计入。',toTransactions()):'')+
 (canEdit&&recent.length?btn('记一笔购买',newPurchase,'primary m05-add'):'');
}
function purchaseLinePresentation(links){
 const lineMeta=links.map((l,index)=>{
  const obj=l.kind==='books'?historicalBook(l.id):one('garments',l.id)||list('garments',{archive:true}).find(row=>row.id===l.id);
  const name=l.name||obj?.name||(l.kind==='books'?'原图书':'原衣物');
  const place=!obj?.archived&&!obj?.deleted&&typeof obj?.position==='string'?obj.position.trim():'';
  return {l,obj,name,place,index,key:purchaseLineKey(l)};
 });
 const lineLabels=new Map(lineMeta.map(row=>{
  const group=lineMeta.filter(other=>normText(other.name)===normText(row.name));
  const suffix=group.length<2?'':row.place&&group.filter(other=>normText(other.place)===normText(row.place)).length===1?
   ' · 现位置：'+row.place:' · 购买项 '+(row.index+1);
  const label=row.l.kind==='books'?displayBookTitle(row.name)+(row.obj?.setCount?'（'+row.obj.setCount+' 册）':''):row.name;
  return [row.key,{name:row.name+suffix,label:label+suffix}];
 }));
 return {lineMeta,lineLabels};
}
const m34Labels={payment:'付款',refund:'退款',gift:'礼物',unknown:'价格待补'};
function purchaseLedger({url:u,canEdit,canExport}){
 const f=transactionQuery(u.searchParams),stats=purchaseTransactions(list('purchases'),f);
 const q=transactionParams(f);q.set('fromLedger','1');
 const set=patch=>transactionPath({...f,...patch});
 const month=f.from&&f.to&&f.from.endsWith('-01')&&f.from.slice(0,7)===f.to.slice(0,7)&&
   transactionQuery(new URLSearchParams({period:'month',month:f.from.slice(0,7)})).to===f.to?f.from.slice(0,7):'';
 const md=d=>isoDate(d)?Number(d.slice(5,7))+'月'+Number(d.slice(8))+'日':'日期待补';
 const dateText=month?month.slice(0,4)+'年'+Number(month.slice(5))+'月':f.from&&f.to?f.from+' 至 '+f.to:f.from?'自 '+f.from:f.to?'至 '+f.to:'全部日期';
 const dow=d=>isoDate(d)?'周'+'日一二三四五六'[new Date(d+'T00:00:00Z').getUTCDay()]:'';
 const tab=(label,p,on)=>`<a class="${on?'on':''}" href="${tx(set(p))}"${on?' aria-current="true"':''}>${label}</a>`;
 const spansYears=new Set(stats.rows.filter(e=>e.date).map(e=>e.date.slice(0,4))).size>1,refundLineCache=new Map();
 const row=e=>{
  const {x,date,kind,amount}=e,p=new URLSearchParams(q);if(kind==='refund')p.set('refundId',e.id);
  const href=queryPath(purchaseUrl(x),p),fallback=icon(x.category==='图书'?'book-set':'wallet');
  let refundLine='';
  if(kind==='refund'&&e.refund?.lineId){
   if(!refundLineCache.has(x))refundLineCache.set(x,purchaseLinePresentation(purchaseLines(x)).lineLabels);
   refundLine=refundLineCache.get(x).get(e.refund.lineId)?.name||'';
  }
  const photo=purchaseThumb(x)||(x.garmentId?list('garments',{archive:true}).find(g=>g.id===x.garmentId)?.photo:x.bookId?historicalBook(x.bookId)?.photo:'');
  const label=amount===null?'':shownYuan(amount);
  return `<a class="m34-row m34-${kind}"${label.length>=9?' data-m34-row-money':''} href="${tx(href)}" data-m34-event="${tx(e.id)}" data-m34-amount="${amount??''}">
   ${date?`<time class="m34-day" datetime="${tx(date)}">${spansYears?`<small class="m34-year">${tx(date.slice(0,4))}年</small>`:''}<b>${md(date)}</b><small>${dow(date)}</small></time>`:'<div class="m34-day"><b>日期待补</b></div>'}
   ${img(photo,'','m34-thumb')||`<span class="m34-thumb m34-placeholder">${fallback}</span>`}
   <div class="m34-item"><h3>${tx(x.name||'未命名物品')}</h3><span>${kind==='unknown'?'价格未知，不计入合计':m34Labels[kind]}</span>${refundLine?`<small class="m34-refund-line">${tx(refundLine)}</small>`:''}${x.channel?`<small>${tx(x.channel)}</small>`:''}</div>
   ${label?`<b class="m34-money">${label}</b>`:''}${arrow}</a>`;
 };
 const index=stats.rows.filter(r=>r.kind!=='unknown'),missing=stats.rows.filter(r=>r.kind==='unknown');
 const hasPriorPayment=index.some(r=>r.kind==='refund'&&isoDate(r.x.date)&&
  (f.from&&r.x.date<f.from||f.to&&r.x.date>f.to));
 const rangeNote=hasPriorPayment?'<p class="m34-cross-date" data-m34-out-of-range-payment>本结果中有退款的原付款不在所选日期内。净投入只按当前筛选计算。</p>':'';

 const range=`<details class="m34-range"${f.invalid?' open':''}><summary>${m29Glyph('date')}${tx(f.invalid?'核对日期':dateText)}${icon('chevron-down')}</summary>
  <form data-form="m34-dates" class="m34-date-form">
   ${nativeMonthField('按月查看','流水月份',month)}<button type="submit" name="op" value="month" class="btn">查看所选月份</button>
   <div class="m34-date-pair">${nativeDateField('起始日','from',f.from,{allowManual:true})}${nativeDateField('截止日','to',f.to,{allowManual:true})}</div>
   <button type="submit" name="op" value="range" class="btn">查看日期范围</button>
   ${btn('全部日期',set({from:'',to:''}),'tiny')}
   <small id="m34-date-status" data-m34-date-status role="status">${f.invalid?'日期范围无效，请重新选择。':''}</small>
  </form></details>`;
 const top=`<header class="m34-head"><a href="${tx(overviewBackURL(u.searchParams))}" aria-label="返回花费账本">${icon('back')}</a><h1>购买与退款</h1>
  ${media('decorations/m34-shelf-original.webp','m34-art')}${media('decorations/m34-whale-frame-original.webp','m34-whale-frame')}</header>`;
 const total=(label,score,k)=>`<div><b>${label}</b><strong data-m34-${k}="${f.invalid?'':score}">${f.invalid?'·':shownYuan(score)}</strong></div>`;
 const longestTotal=f.invalid?0:Math.max(...[stats.paid,stats.refund,stats.net].map(n=>shownYuan(n).length));
 const shortTotals=longestTotal>0&&longestTotal<=5;
 const counts=`<section class="m34-total${shortTotals?' m34-total-illustrated':''}"${longestTotal>=8?' data-m34-money-stack':''}${longestTotal>=16?' data-m34-money-wide':''} aria-label="筛选结果合计">${total('实付',stats.paid,'paid')}${total('退款',stats.refund,'refund')}${total('净投入',stats.net,'net')}${shortTotals?media('decorations/m34-summary-bear-original.webp','m34-summary-bear'):''}</section>`;
 const clearSearch=new URL(u);clearSearch.searchParams.delete('q');
 const controls=`<section class="m34-filter" aria-label="筛选流水">
  <form data-form="m34-search" role="search" class="m34-search"><label class="visuallyhidden" for="m34-q">搜索物品或渠道</label>${f.q?`<a class="m34-clear-search" href="${tx(clearSearch.pathname+clearSearch.search)}" aria-label="清除搜索词"><span aria-hidden="true">×</span></a>`:''}<input id="m34-q" name="q" type="search" maxlength="140" value="${tx(f.q)}" placeholder="搜索物品或渠道（如：绘本、淘宝）"><button type="submit" aria-label="搜索">${icon('search')}</button></form>
  <div class="m34-cats" aria-label="分类">${tab('全部',{category:'',...(f.type==='gift'?{type:'all'}:{})},!f.category&&f.type!=='gift')}
   ${ledgerCategories.map(c=>tab(c,{category:c},f.category===c)).join('')}${tab('礼物',{type:f.type==='gift'?'all':'gift'},f.type==='gift')}</div>
  <div class="m34-types">${['all','payment','refund'].map(k=>tab({all:'全部流水',payment:'只看付款',refund:'只看退款'}[k],{type:k},f.type===k)).join('')}</div>
  <div class="m34-refresh">${control('刷新流水','m34-refresh','','tiny')}<small data-m34-refresh-status role="status"></small></div>
 </section>`;
 const art=media('decorations/m34-open-book-original.webp','m34-footer-art');
 const footer=canEdit||canExport?`<footer class="m34-footer"${canExport?' id="m34-export"':''}>${art}${canEdit?btn(icon('add')+' 新增购买',queryPath('/spending/purchases/new',q),'primary m34-add'):''}
  ${canExport?control('导出 CSV','m34-export','','m34-export'):''}</footer>`:'';
 return top+range+counts+rangeNote+controls+(index.length?`<section class="m34-list" aria-label="流水明细">${index.map(row).join('')}</section>`:'')+
 (missing.length?`<section class="m34-list m34-missing" aria-label="待补价格"><h2>◇ 价格待补 ${canEdit?btn('批量补充',queryPath('/spending/missing-prices',q),'tiny'):''}</h2>${missing.map(row).join('')}</section>`:'')+
 (!stats.rows.length?`<section class="m34-empty"><h2>${f.invalid?'请核对日期范围':'没有符合条件的购买流水'}</h2>${btn('清空筛选',set({from:'',to:'',category:'',type:'all',q:''}),'tiny')}</section>`:'')+
 `<p data-m34-status role="status" class="m34-status"></p>${canExport?btn('导出家庭记录','/settings/data','tiny m34-full-export'):''}`+footer;
}
const m35Glyph=k=>'<svg class="m35-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+({
 back:'<path d="m14 5-7 7 7 7"/>',
 pause:'<circle cx="12" cy="12" r="9"/><path d="M10 8v8m4-8v8"/>',
 wallet:'<path d="M19 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13v-4m-14-9h15v7h-5a3.5 3.5 0 0 1 0-7h5"/><path d="M16 11.7h.1"/>',
 paid:'<circle cx="12" cy="12" r="9" fill="currentColor" stroke="none"/><path d="m8 12 2.7 2.8L16 9.4" stroke="#fff"/>',
 gift:'<rect x="4" y="9" width="16" height="12" rx="2"/><path d="M3 12h18M12 8v13m0-12C2 9 4 2 8 4c2 1 4 5 4 5Zm0 0c10 0 8-7 4-5-2 1-4 5-4 5Z"/>',
 unknown:'<circle cx="12" cy="12" r="9"/><path d="M10 9a2 2 0 1 1 3 1.8c-1 .7-1 1.3-1 2.2m0 3h.01"/>',
 coins:'<ellipse cx="15" cy="6" rx="6" ry="2.8"/><path d="M9 6v4m12-4v8c0 1.7-2.7 3-6 3m-1-7c4 .4 7-.8 7-2m-7 5c4 .4 7-.8 7-2"/><ellipse cx="8" cy="14" rx="5.5" ry="2.4"/><path d="M2.5 14v4c0 1.4 2.5 2.7 5.5 2.7s5.5-1.3 5.5-2.7v-4"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18M8 14h.1m4 0h.1m4 0h.1m-8 3h.1m4 0h.1"/>',
 shop:'<path d="m3 10 2-6h14l2 6c.3 2-2 3-3 1-1 2-4 2-5 0-1 2-4 2-5 0-1 2-5 2-5-1Zm2 2v8h14v-8m-9 8v-5h4v5"/>',
 box:'<path d="m12 2 9 5v10l-9 5-9-5V7l9-5Zm-9 5 9 5 9-5m-9 5v10M8 4l9 5"/>',
 save:'<path d="M4 3h13l4 4v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 1-2Z"/><path d="M8 3v7h8V3M7 20v-5h10v5"/>'
})[k]+'</svg>';
function purchaseEdit({id,url:u,canEdit}){
 const ledgerBack=transactionReturn(u),fromBackfill=id&&backfillPurchaseBack(u,id),e=id?one('purchases',id):null,q=u.searchParams;
 const directBackfill=id&&directBackfillEditReturn(u,e);
 const focusedRefund=purchaseEditorRefund(e,q),inventoryBack=id&&(purchaseBookBack(q,e)||purchaseGarmentBack(q,e));
 const back=directBackfill||(focusedRefund||fromBackfill||inventoryBack?purchaseDetailURL(id,u,{refundId:focusedRefund}):ledgerBack||overviewPurchaseBack(u));
 const routeG=one('garments',q.get('garmentId')),routeB=one('books',q.get('bookId'));
 const bookPurchaseOrigin=!id&&routeB&&!routeG?purchaseBookOrigin(q):null;
 const bookEntry=bookPurchaseOrigin?.id===routeB?.id&&bookPurchaseOrigin;
 const garmentOrigin=!id&&routeG&&purchaseNewGarmentOrigin(q);
 const origin=routeG&&q.get('editorReturn')==='1'?garmentEditorURL(true,routeG.id,q):routeB?.format==='set'?
  bookEntry?purchaseSetBack(bookEntry,routeB):'/book-sets/'+encodeURIComponent(routeB.id):bookEntry?.href||garmentOrigin?.href||'';
 const art='<div class="m35-shelf" aria-hidden="true">'+media('decorations/m35-purchase-shelf-original.webp')+'</div>';
 const mast='<header class="m35-head"><a href="'+tx(origin||back||(e?purchaseUrl(e):'/spending'))+'" aria-label="'+(directBackfill?'返回待补记录':(focusedRefund||inventoryBack)?'返回购买详情':garmentOrigin?'返回衣物详情':bookEntry?'返回图书详情':'返回')+'">'+m35Glyph('back')+'</a><h1>记录一笔购买</h1>'+art+'</header>';
 if(!canEdit||id&&!e)return mast+blank(!canEdit?'当前角色不能修改购买。':'这笔购买已不存在。',btn('返回流水',back||'/spending/transactions','tiny'));
 const ledgerFilter=ledgerBack?transactionQuery(q):null;
 const scopedCategory=ledgerFilter?(ledgerFilter.invalid?'':ledgerFilter.category):overviewPurchaseOrigin(q)?.category;
 const category=e?.category||(routeB?'图书':routeG?'衣物':scopedCategory||'衣物');
 const inventory=['books','garments'].map(kind=>[kind,list(kind),list(kind,{archive:true})]);
 const index=new Map(inventory.map(([kind,active,archived])=>[kind,new Map([...archived,...active].map(row=>[row.id,row]))]));
 const resolved=(kind,id)=>index.get(kind)?.get(id);
 const otherOrders=[...list('purchases'),...list('purchases',{archive:true})].filter(p=>p.id!==id);
 const directClaims=new Set(otherOrders.flatMap(p=>purchaseLines(p).map(line=>line?.kind+':'+line?.id)));
 const claimed=new Set(otherOrders.flatMap(p=>purchaseClaims(p,resolved)));
 const claims=(kind,id)=>purchaseClaims({lines:[{kind,id}]},resolved);
 const occupied=(kind,id)=>claims(kind,id).some(key=>claimed.has(key));
 const requested=routeG?{id:routeG.id,kind:'garments',name:routeG.name}:routeB?{id:routeB.id,kind:'books',name:routeB.name}:null;
 const blocked=!e&&requested&&occupied(requested.kind,requested.id);
 const links=e?purchaseLines(e):requested&&!blocked?[requested]:[];
 const unrecordedNote=garmentOrigin&&!blocked&&routeG&&isCents(routeG.price)?
  `<aside class="m35-price-note" data-m35-price-note><span>原衣物价格备注 <strong>${yuan(routeG.price)}</strong> · 未计账</span><button type="button" class="btn tiny" data-m35-copy-price="${moneyInput(routeG.price)}" data-m35-price-item="${tx('garments:'+routeG.id)}">带入金额</button></aside>`:'';

 const selected=new Map(links.map(l=>[l.kind+':'+l.id,l]));
 const choices=inventory.flatMap(([kind,active])=>active.map(x=>({kind,x})));
 for(const l of links)if(!choices.some(a=>a.x.id===l.id&&a.kind===l.kind))choices.unshift({kind:l.kind,x:resolved(l.kind,l.id)||{id:l.id,name:l.name,archived:true}});
 const ranks=new Map(links.map((l,i)=>[l.kind+':'+l.id,i]));
 choices.sort((a,b)=>(ranks.get(a.kind+':'+a.x.id)??Infinity)-(ranks.get(b.kind+':'+b.x.id)??Infinity));
 const source=e?(e.gift?'礼物':e.amount==null?'价格未知':'购买'):'购买';
 const typeButtons=[['购买','实付','paid'],['礼物','礼物','gift'],['价格未知','价格未知','unknown']].map(([key,label,g])=>'<button type="button" data-m35-type="'+key+'" aria-pressed="'+(key===source)+'">'+m35Glyph(g)+label+'</button>').join('');
 const primary=links[0],item0=primary&&resolved(primary.kind,primary.id);
 const stateText=!primary?'未关联库存':primary.kind==='books'?'已关联图书':'已关联衣物';
 const heroName=primary?primary.name||item0?.name||'原物品':'选择一件或多件物品';
 const rawHeroCount=Number(item0?.setCount);
 const heroSetCount=item0?.format==='set'&&Number.isSafeInteger(rawHeroCount)&&rawHeroCount>0?rawHeroCount:0;
 const heroCount=links.length>1?'等 '+links.length+' 件':heroSetCount?'· 共'+heroSetCount+'册':'';
 const photo=img(item0?.photo,'','m35-cover')||'<span class="m35-cover m35-cover-icon">'+icon(primary?.kind==='garments'?'wallet':'book-set')+'</span>';
 const available=choices.map(({kind,x})=>{
  const key=kind+':'+x.id,l=selected.get(key);
  const physical=claims(kind,x.id),busy=!l&&physical.some(id=>claimed.has(id));
  const busyReason=busy?(directClaims.has(key)?'已记账':x.format==='set'?'含已记账的册目':'所属套装已记账'):'';
  const title=x.name+(x.format==='set'&&x.setCount?' · 共'+x.setCount+'册':'');
  const rawCount=Number(x.setCount),setCount=x.format==='set'&&Number.isSafeInteger(rawCount)&&rawCount>0?rawCount:0;
  return '<label class="m35-choice" data-m35-choice data-m35-claims="'+tx(physical.join(' '))+'"'+(busy?' data-m35-billed':'')+' data-cat="'+purchaseKinds[kind]+'" data-title="'+tx(title)+'" data-name="'+tx(x.name)+'" data-set-count="'+setCount+'" data-thumb="'+pic(x.photo)+'" data-kind="'+kind+'" data-key="'+tx(key)+'" data-search="'+tx([x.name,x.isbn,x.size,x.category].filter(Boolean).join(' ').toLocaleLowerCase('zh-CN'))+'"><input type="checkbox" name="linked" value="'+tx(key)+'" '+(l?'checked':'')+(busy?' disabled':'')+'> <span>'+tx(title)+'</span>'+(busy?'<small>'+busyReason+'</small>':x.archived?'<small>已归档</small>':'')+'<small data-m35-duplicate hidden>与已选套装或册目重复</small></label>';
 }).join('');
 const allocations=choices.map(({kind,x})=>{const key=kind+':'+x.id;return '<label data-m35-allocation="'+tx(key)+'" class="m35-allocation" '+(selected.has(key)?'':'hidden')+'><span>'+tx(x.name)+'</span><input type="text" inputmode="decimal" maxlength="14" name="lineCents" data-key="'+tx(key)+'" aria-label="'+tx(x.name)+' 分摊金额（元）" value="'+moneyInput(selected.get(key)?.amount)+'" placeholder="待分摊"></label>';}).join('');
 const more=(title,ico,body,open=false)=>'<details class="m35-fold" '+(open?'open':'')+'><summary>'+m35Glyph(ico)+'<span>'+title+'</span>'+icon('chevron-down')+'</summary><div class="m35-fold-body">'+body+'</div></details>';
 const details=field('购买名称','name',e?.name||'','text','maxlength="140" placeholder="例如：小熊绘本套装"')+field('购买渠道','channel',e?.channel,'text','maxlength="100" placeholder="例如：淘宝、书店"')+
  field('折扣备注','discountNote',e?.discountNote,'text','maxlength="300" placeholder="例如：满减、订单折扣"')+
  select('受益归属','beneficiary',[[e?'':'shared',e?'原记录未填写':'家庭共享'],...(e?[['shared','家庭共享']]:[]),['child',e?.beneficiaryName||state.settings.nickname||'宝贝']],e?.beneficiary??(e?'':'shared'))+
  area('其他备注','notes',e?.notes);
 return mast+`<form id="m35-editor" class="m35-form" data-form="purchase" data-id="${tx(id)}" data-rev="${e?e._rev??(e.demo?0:1):0}">
 <section class="m35-link-card"><div data-m35-cover>${photo}</div><div class="m35-link-copy"><small data-m35-linked>${stateText}</small><strong data-m35-title>${tx(heroName)}${heroCount?' <span class="m35-title-meta">'+tx(heroCount)+'</span>':''}</strong></div><button type="button" data-m35-pick aria-expanded="false">${primary?'更换':'选择'} ›</button></section>
 ${blocked?'<p class="m35-status" role="status">这个物品或它的套装已有账目，没有重复选中它。</p>':''}
 <section class="m35-picker" hidden data-m35-picker><div class="m35-picker-bar"><h2>选择关联物品</h2><button type="button" data-m35-close class="btn tiny">完成</button></div>${select('账本类别','category',ledgerCategories,category)}${field('搜索库存','search','', 'search','maxlength="120" placeholder="名称、ISBN 或尺码"')}<div class="m35-choices">${available||'<small>还没有入库物品，可以先记一笔。</small>'}</div></section>
 <section class="m35-types"><h2>${m35Glyph('wallet')} 付款类型</h2><select name="source" hidden>${purchaseTypes.map(x=>'<option '+(x===source?'selected':'')+'>'+x+'</option>').join('')}</select><div>${typeButtons}</div></section>
 <section class="m35-money"><label for="m35-amount">${m35Glyph('coins')} 购买金额</label><div data-m35-paid ${source==='购买'?'':'hidden'}><span>¥</span><input id="m35-amount" name="amount" type="text" inputmode="decimal" maxlength="14" value="${moneyInput(e?.amount)}" placeholder="0.00" autocomplete="off"></div><p data-m35-unpriced ${source==='购买'?'hidden':''}>${source==='礼物'?'礼物不计入支出。':'价格留空，不计入支出。'}</p></section>
 ${unrecordedNote}
 <label class="m35-date">${m35Glyph('calendar')}<span>购买日期</span>${setupNativeDate()?`<span class="m35-date-input"><small data-m35-date>${isoDate(e?.date)?tx(e.date.replace(/^(\d+)-(\d+)-(\d+)$/,(_,y,m,d)=>y+'年'+Number(m)+'月'+Number(d)+'日')):'日期待补'}</small></span><input name="date" type="date" value="${isoDate(e?.date)?tx(e.date):''}" aria-label="实际购买日期">`:`<input name="date" type="text" class="m35-date-fallback" pattern="[0-9]{4}-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])" maxlength="10" placeholder="YYYY-MM-DD" title="格式：年-月-日，例如 2026-06-01" value="${isoDate(e?.date)?tx(e.date):''}" aria-label="实际购买日期，可留空">`}</label>
 ${more('渠道与折扣备注','shop',details,!primary&&!e?.name)}
 ${more('多物品金额分配','box','<p>分摊不产生额外流水。金额留空就先不分给这一件。</p><p data-m35-unallocated role="status"></p><div data-m35-allocations>'+allocations+'</div>')}
 ${refundHistory(e).length?'<p class="m35-refund-note">已有退款 '+yuan(refundedTotal(e))+'，实付不得低于已退金额。</p>':''}
 <aside class="m35-note" aria-label="记账提示">${media('decorations/m35-tip-original.webp')}<ul><li>套装只记一笔，子册不重复计费。</li><li>未知价格可暂不填写。</li></ul></aside>
 <p id="m35-editor-status" data-m35-status class="m35-status" role="status" hidden></p>
 <button type="submit" class="btn primary m35-save">${m35Glyph('save')} 保存购买记录</button>
 <p class="m35-caption">${demo()?'M35 · 演示数据':'仅保存在当前小屋'}</p></form>`;
}
const m36Date=d=>isoDate(d)?d.replace(/^(\d+)-(\d+)-(\d+)$/,(_,y,m,k)=>y+'年'+Number(m)+'月'+Number(k)+'日'):'日期待补';
const m36RefundDate=(date,purchaseDate)=>!isoDate(date)?'日期待核对':
 isoDate(purchaseDate)&&date.slice(0,4)===purchaseDate.slice(0,4)?Number(date.slice(5,7))+'月'+Number(date.slice(8))+'日':m36Date(date);
const m36Glyph=k=>'<svg class="m36-glyph" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+({
 back:'<path d="m14 5-7 7 7 7"/>',
 history:'<path d="m7 5-4 4 4 4m-4-4h11a6 6 0 0 1 0 12H8"/>',
 link:'<path d="m9 15 6-6m-7 4-3 3a3 3 0 0 0 4 4l4-4a3 3 0 0 0 0-4m3-1 3-3a3 3 0 0 0-4-4l-4 4a3 3 0 0 0 0 4"/>',
 add:'<circle cx="12" cy="12" r="9"/><path d="M12 8v8m-4-4h8"/>',
 pen:'<path d="m4 15 11-11a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-5 1v-6Z M13 6l5 5"/>',
 bin:'<path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15m-8 4v7m4-7v7"/>',
 tune:'<path d="M4 8h16M4 16h16"/><circle cx="8" cy="8" r="2.6" fill="#fcf3e9"/><circle cx="16" cy="16" r="2.6" fill="#fcf3e9"/>'
})[k]+'</svg>';
export function purchaseInventoryContext(u,kind,id){
 const q=purchasedInventoryOriginParams(u.searchParams);
 if(!q)return null;
 const p=one('purchases',q.get('fromPurchaseItem'));
 if(!p||!purchaseHas(p,kind,id))return null;
 const ids=q.getAll('refundId');
 const refundId=ids.length===1&&refundHistory(p).some(r=>refundKey(r?.key)&&refundEventId(p.id,r.key)===ids[0])?ids[0]:'';
 return {id:p.id,href:purchaseDetailURL(p.id,q,{refundId})};
}
function purchaseSetBack(origin,set){
 const q=new URLSearchParams(origin.params),member=setPriceMemberReturn(q,set),memberDetail=memberDetailForSet(q,set);
 q.delete('setPriceFrom');if(member)q.set('setPriceFrom',member);
 q.delete('fromSetMemberDetail');if(memberDetail)q.set('fromSetMemberDetail',memberDetail);
 return '/book-sets/'+encodeURIComponent(set.id)+(q.size?'?'+q:'');
}
function purchaseBookBack(q,purchase){
 const origin=purchaseBookOrigin(q);
 if(!origin||!purchase)return '';
 const books=[...list('books'),...list('books',{archive:true})];
 if(!bookPurchaseCanReturn(purchase,list('purchases'),books,origin.id))return '';
 const book=books.find(b=>b.id===origin.id);
 if(book?.format==='set')return purchaseSetBack(origin,book);
 const params=new URLSearchParams(origin.params);params.delete('setPriceFrom');params.delete('fromSetMemberDetail');
 return '/books/'+encodeURIComponent(origin.id)+(params.size?'?'+params:'');
}
function purchaseGarmentBack(q,purchase){
 const origin=purchaseGarmentOrigin(q),g=origin&&one('garments',origin.id);
 return g&&!g.archived&&!g.deleted&&purchaseHas(purchase,'garments',g.id)?origin.href:'';
}
function purchaseDetail({id,url:u,canEdit}){
 const x=one('purchases',id),ledgerBack=transactionReturn(u),overviewBack=overviewPurchaseBack(u,x),q=u.searchParams;
 const val=k=>q.getAll(k).length===1?q.get(k):'';
 const belongsInQueue=purchaseInBackfillQueue(x,q);
 const bookBack=purchaseBookBack(q,x),garmentBack=!bookBack&&purchaseGarmentBack(q,x);
 const fromBackfill=backfillPurchaseBack(u,belongsInQueue?id:''),back=fromBackfill||ledgerBack||overviewBack||bookBack||garmentBack,plainURL=purchaseDetailURL(id,u);
 const rawHistory=x?refundHistory(x):[],problem=x?refundIssue(x):'',paid=x?.amount,refunded=refundedTotal(x);
 const history=rawHistory.filter(r=>r&&typeof r==='object'&&!Array.isArray(r));
 const event=r=>refundKey(r?.key)?refundEventId(id,r.key):'',focus=val('refundId')?history.find(r=>event(r)===val('refundId')):null,panel=val('panel'),editing=panel==='refund'?focus:null;
 const detail=(patch={})=>purchaseDetailURL(id,u,patch);
 const editURL=plainURL.replace(/(\?|$)/,'/edit$1')+(focus&&back?(plainURL.includes('?')?'&':'?')+'refundId='+encodeURIComponent(event(focus)):'');
 const mast=`<header class="m36-head"><a href="${tx(back||'/spending/transactions')}" aria-label="${fromBackfill?'返回待补记录':ledgerBack?'返回流水':overviewBack?'返回花费账本':bookBack?(bookBack.startsWith('/book-sets/')?'返回套装详情':'返回图书详情'):garmentBack?'返回衣物详情':'返回购买与退款'}" class="${back?'m34-return':''}">${m36Glyph('back')}</a><h1>购买详情</h1>${canEdit&&x?btn('编辑',editURL,'tiny m36-edit'):''}${media('decorations/m36-purchase-vine-original.webp','m36-leaf')}</header>`;
 if(!x)return mast+blank('没有这笔购买记录',btn(fromBackfill?'返回待补记录':'查看流水',back||'/spending/transactions','tiny m36-empty-back'));
 const numeric=isCents(paid)&&!x.gift,net=numeric&&!problem?paid-refunded:null,balance=refundBudget(x),available=balance.reduce((n,v)=>n+Math.max(v.limit??0,0),0);
 const remaining=numeric&&!problem?Math.min(paid-refunded,available):0;
 const fval=n=>n==null?'—':shownYuan(n);
 const title=x.category==='图书'?displayBookTitle(x.name):x.name;
 const links=purchaseLines(x),primary=links[0],set=primary?.kind==='books'&&historicalBook(primary.id);
 const {lineMeta,lineLabels}=purchaseLinePresentation(links);
 const pic0=purchaseThumb(x)||set?.photo;
 const hero=`<section class="m36-hero">${img(pic0,'','m36-cover')||'<span class="m36-cover m36-cover-empty">'+icon(x.category==='图书'?'book-set':'wallet')+'</span>'}<div><h2>${tx(title)}</h2>
 ${set?.format==='set'&&set.setCount?'<b>'+tx(set.setCount)+' 册</b>':''}
 <p>${m35Glyph('calendar')} <span>购买日期：${tx(m36Date(x.date))}</span></p>${x.channel?'<small>渠道：'+tx(x.channel)+'</small>':''}</div>
 ${media('decorations/m36-purchase-shelf-original.webp','m36-shelf')}</section>`;
 const costLabels=[
  ['实付','paid',numeric?paid:null,x.gift?'礼物':numeric?fval(paid):paid==null?'待补':'待核对'],
  ['累计退款','refunded',problem?null:refunded,problem?'待核对':fval(refunded)],
  ['净投入','net',net,problem?'待核对':fval(net)]
 ];
 const maxMoneyLength=Math.max(...costLabels.map(([, ,n,label])=>Number.isSafeInteger(n)?label.length:0));
 // Tabular digits need a little more space than decimal and grouping separators.
 const moneyEm=label=>[...label].reduce((em,c)=>em+(/[0-9]/.test(c)?0.66:c==='.'||c===','?0.36:0.76),0.15).toFixed(2);
 const amounts=costLabels.map(([title,kind,n,label])=>
  '<div><b>'+title+'</b><strong data-m36-'+kind+'="'+(n??'')+'"'+
  (Number.isSafeInteger(n)?' data-m36-money'+(label.length>5?' data-m36-money-fit':'')+' style="--m36-money-em:'+moneyEm(label)+'"':'')+
  '>'+tx(label)+'</strong></div>').join('');
 const cost=`<section class="m36-cost"><div class="m36-cost-grid"${maxMoneyLength>=9?' data-m36-money-stack':''}${maxMoneyLength>=16?' data-m36-money-wide':''}>${amounts}</div>
 ${net!==null?'<div class="m36-math-row">'+media('decorations/m36-purchase-books-original.webp')+'<p class="m36-math">'+tx((paid/100).toString()+' − '+(refunded/100).toString()+' = '+(net/100).toString())+'</p>'+media('decorations/m36-purchase-bearbook-original.webp')+'</div>':''}
 ${x.discountNote||x.notes||x.beneficiary?'<small class="m36-purchase-note">'+tx([x.beneficiary?(x.beneficiary==='shared'?'家庭共享':x.beneficiaryName||'宝贝'):'',x.discountNote,x.notes].filter(Boolean).join(' · '))+'</small>':''}
 ${x.lines?.length&&purchaseUnallocated(x)>0?'<small class="m36-purchase-note">待分摊 '+fval(purchaseUnallocated(x))+'</small>':''}
 </section>`;
 const itemLinks=lineMeta.map(({l,obj,key})=>{
  const itemPath=obj&&!obj.deleted?(l.kind==='books'?(obj.format==='set'?'/book-sets/':'/books/'):'/wardrobe/items/')+encodeURIComponent(l.id):'';
  const chain=new URL(detail(focus?{refundId:event(focus)}:{}),u.origin).searchParams;
  chain.set('fromPurchaseItem',id);
  const href=itemPath?itemPath+'?'+chain:'';
  const label=lineLabels.get(key).label+(obj?.archived?' · 已归档':'');
  return `<div class="m36-item-link"><span>${m36Glyph('link')} 关联物品</span>
  ${href?'<a href="'+tx(href)+'">'+tx(label)+arrow+'</a>':'<span class="m36-item-text">'+tx(label)+' · 已移出库存</span>'}
  ${Array.isArray(x.lines)?'<small>'+tx(l.amount==null?'待分摊':fval(l.amount))+'</small>':''}
  ${canEdit&&!problem&&links.length>1&&balance.some(o=>o.id===key&&o.limit>0)?btn('退此项',detail({panel:'refund-new',purchaseLineId:key}),'tiny m36-line-refund'):''}</div>`;
 }).join('');
 const entries=[...history].sort((a,b)=>String(isoDate(b.date)?b.date:'').localeCompare(isoDate(a.date)?a.date:'')||String(a.key??'').localeCompare(String(b.key??''))).map(r=>{
  const line=lineLabels.get(r.lineId),isFocus=r===focus;
  return `<div class="m36-refund-row ${isFocus?'m34-refund-focus':''}" data-m36-refund="${tx(r.key)}"><span class="m36-refund-mark">${m36Glyph('history')}</span>
   <div><div>${isoDate(r.date)?'<time datetime="'+tx(r.date)+'">'+tx(m36RefundDate(r.date,x.date))+'</time>':'日期待核对'} · ${problem?'历史退款':r.amount===paid?'全额退款':'部分退款'} <b>${isCents(r.amount)?fval(r.amount):'待核对'}</b></div>
   ${line?.name||r.reason?'<small>'+tx([line?.name,r.reason].filter(Boolean).join(' · '))+'</small>':''}</div>
   ${canEdit&&event(r)?'<div class="m36-actions">'+btn(m36Glyph('pen')+' 更正',detail({panel:'refund',refundId:event(r)}),'tiny m36-correct')+control(m36Glyph('bin')+' 删除','m36-refund-delete',r.key,'tiny m36-void')+'</div>':''}</div>`;
 }).join('');
 let sheet='';
 if(canEdit&&((!problem&&panel==='refund-new'&&!q.has('refundId'))||editing)){
  const opts=refundBudget(x,editing),lineParam=val('purchaseLineId');
  const entries=opts.filter(o=>(o.limit??0)>0||o.id===editing?.lineId);
  const choices=entries.map(o=>[o.id||'order',(lineLabels.get(o.id)?.name||o.name)+' · 可退 '+fval(o.limit)]);
  const selectValue=editing?(editing.lineId||'order'):lineParam&&entries.some(o=>o.id===lineParam)?lineParam:choices[0]?.[0];
  const bool=(!lineParam||entries.some(o=>o.id===lineParam))&&q.getAll('purchaseLineId').length<=1;
  sheet=`<section class="m36-panel" id="m36-panel" aria-label="${editing?'更正退款':'添加退款'}"><header><h2>${editing?'更正退款':'添加退款'}</h2>${btn('关闭',editing?detail({refundId:event(editing)}):plainURL,'tiny')}</header>
  ${choices.length&&bool?`<form data-form="refund" data-id="${tx(id)}" data-rev="${x._rev??(x.demo?0:1)}" data-key="${tx(editing?.key||'')}">
  ${select('购买行','lineId',choices,selectValue)}
  <div class="m36-refund-fields">${field('退款金额（元）','refund',moneyInput(editing?.amount),'text','inputmode="decimal" maxlength="14" required')}${nativeDateField('实际退款日期','refundDate',isoDate(editing?.date)?editing.date:'',{required:true,allowManual:true})}</div>
  ${field('退款原因','reason',editing?.reason,'text','maxlength="200" placeholder="例如：退回一本书（可留空）"')}
  <p data-m36-panel-status role="status" hidden></p><button type="submit" class="btn primary">保存退款</button></form>`:'<p>没有可退款的购买行，或该行已变化。请先核对实付或分摊。</p>'}</section>`;
 }else if(!(canEdit&&problem&&panel==='refund-new')&&(panel||q.has('refundId')&&!focus))sheet='<p class="m36-alert">指定的退款已不存在，或当前角色不能修改。</p>';
 const add=canEdit?(remaining>0?btn(m36Glyph('add')+' 添加退款 <small>剩余可退 '+fval(remaining)+'</small>',detail({panel:'refund-new'}),'primary m36-add'):
 `<p class="m36-alert">${problem?'请先核对历史退款，再添加退款。':x.gift?'礼物不计入支出，不能退款。':paid==null?'请先补记实付金额，不能对未知价格退款。':paid-refunded>0?'请先分摊购买行金额，再记录对应退款。':'没有剩余可退实付。'}</p>`):'';
 return mast+hero+cost+itemLinks+
 `<section class="m36-history"><h2>${m36Glyph('history')} 退款历史</h2>${entries||'<p class="m36-empty">'+(rawHistory.length?'原退款记录不完整。':'还没有退款。')+'</p>'}${problem?'<p class="m36-alert">退款有待核对，修正前不计入汇总。</p>':''}</section>
 ${add}${sheet}<p data-m36-status class="m36-alert" role="status" hidden></p>
 ${canEdit?`<details class="m36-more" open><summary>${m36Glyph('tune')} 更多操作 ${icon('chevron-down')}</summary><div>${control(m36Glyph('bin')+' 删除购买','m36-order-delete',id,'tiny m36-order-delete')}<p>从统计中移除这笔购买及其所有退款，保留关联的库存与阅读记录。</p></div></details>`:''}
 <p class="m36-caption">${demo()?'M36 · 演示数据':'仅记录退款，不会向商家发起退款'}</p>`;
}

export function fittingRoom(u,canEdit){
 const {slots,rows,models,label,avatar,styleRows,choices,source,getGarment,getOutfit}=currentLook(u,true);
 const p=u.searchParams,cabinet=tryCabinetOrigin(p)||'/wardrobe';
 const detail=p.get('returnDetail'),origin=p.get('outfitId')||p.get('fromOutfit');
 const back=detail&&getOutfit(detail)?'/outfits/'+encodeURIComponent(detail)+outfitSource(u):p.get('from')==='today'?'/today':outfitListOrigin(u)||cabinet;
 const ids=rows.map(r=>r.item.id),idsQuery='?ids='+encodeURIComponent(ids.join(','));
 const wear=origin&&getOutfit(origin)?wearPath({create:true,ids,source:origin,today:true,outfitList:outfitListOrigin(u)}):'/wear-logs/new'+idsQuery;
 const unavailable=[...choices].some(([slot,id])=>id&&!rows.some(r=>r.category===slot&&r.item.id===id));
 const pending=rows.find(r=>!canWear(r.item))?.item;
 const saved=list('outfits').filter(x=>getOutfit(x.id)).map(x=>{
  if(x.garmentIds?.some(id=>getGarment(id)&&!resolveModel(getGarment(id)).model))return '';
  const {selection,issue}=tryOnSelection(new URLSearchParams({outfitId:x.id}),getGarment,getOutfit,false,canPreview3D);
  const selected=x.id===p.get('outfitId'),title=tx(x.name||'未命名搭配');
  if(issue||!selection.length)return `<a class="room-set" href="/try-on?outfitId=${encodeURIComponent(x.id)}&amp;replace=1"><b>${title}</b><small>查看替代</small></a>`;
  return `<button type="button" class="room-set" data-room-set="${tx(x.id)}" aria-pressed="${selected}"><b>${title}</b><small>${selection.length} 件 · ${selected?'已穿上':'一键换装'}</small></button>`;
 }).join('');
 const selectors=slots.map(({category,item,available})=>{
  const options=available.map(g=>[category+':'+g.id,g.name]);
  return select(category,'pick',[[category+':','不穿戴'],...options],category+':'+(item?.id||''));
 }).join('');
 const panel=`<section class="room-panel" id="outfit">
  <div class="room-title"><h2>我的搭配</h2>${btn('搭配列表 ›',outfitListOrigin(u)||'/outfits','tiny')}</div>
  ${saved?`<div class="room-sets">${saved}</div>`:'<p class="muted">暂无可试穿的搭配，选好单品后就能收藏。</p>'}
  ${source?.issue?note(tx(source.issue)):unavailable?note('之前选的单品已不可用，已按当前库存更新搭配。'):''}
  <div class="room-title"><h2>选择单品</h2><small>${rows.length?'已选 '+rows.length+' 件':'基础穿搭'}</small></div>
  ${selectors?`<div class="today-replace">${selectors}</div>`:note('暂无可试穿的 3D 单品，去衣柜看看',cabinet)}
  ${rows.length?`<div class="today-items">${styleRows}</div>`:''}
  ${canEdit&&pending?note('试穿预览中，记录或收藏前请核对衣物的合身和洗护状态。',garmentURL(pending)):canEdit&&rows.length?`<div class="today-outfit-actions">${btn('记录穿着',wear,'primary')+btn('收藏为搭配','/outfits/new'+idsQuery)}</div>`:''}</section>`;
 const header=`<div class="room-head"><a class="back" href="${tx(back)}" aria-label="返回">${icon('back')}</a><h1>试穿</h1>${btn('我的衣柜',cabinet,'tiny')}</div>`;
 return {panel,models,label,html:header+`<div class="room-stage">${avatar}</div>`+panel};
}
function tryon({url:u,canEdit=true}){
 const p=u.searchParams;
 if(!['avatarVersionId','ids','replace','view'].some(key=>p.has(key))&&
    (p.get('live')==='1'||!p.has('garmentId')&&!p.has('outfitId')))return fittingRoom(u,canEdit).html;
 const {inventory,getGarment,getOutfit}=tryOnWardrobe(list('garments'),id=>one('outfits',id),state.settings.childId||'home');
 const versions=u.searchParams.getAll('avatarVersionId'),avatar=versions.length>1?'':(versions[0]??null);
 const current=tryOnSelection(u.searchParams,getGarment,getOutfit,demo(),linkedPreview);
 const origin=tryOnOrigin(u.searchParams,getOutfit);
 const listReturn=origin?outfitListOrigin(u):'';
 const detailReturn=!!origin&&u.searchParams.getAll('tryReturn').length===1&&u.searchParams.get('tryReturn')==='detail';
 const outfitBack=detailReturn?'/outfits/'+encodeURIComponent(origin)+outfitSource(u):listReturn||'/outfits';
 const use=current.selection,versionOff=u.searchParams.has('avatarVersionId')&&(avatar!==baseRevision||u.searchParams.getAll('avatarVersionId').length!==1);
 const resolved=use.map(g=>[g,resolveModel(g)]),problems=resolved.filter(([,x])=>!x.model);
 const stage=problems.length||current.issue||versionOff?[]:resolved.map(([,x])=>x.model);
 const canRestoreVersion=u.searchParams.has('avatarVersionId')&&versionOff;
 const cabinet=tryCabinetOrigin(u.searchParams);
 const detail=g=>tryOnDetailLink(garmentURL(g),use,avatar,u.searchParams.get('view')==='3d',origin,listReturn,detailReturn,cabinet);
 const tryGlyph=n=>'<svg class="try-action-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+({
 pick:'<path d="M3.5 6.5h3c3 0 4 3.2 5.4 5.5s2.4 5.5 5.6 5.5h3m-3-3 3 3-3 3m-14-3h3c2 0 3-1.4 4-3m3-5c1-2 1.8-3 4-3h3m-3-3 3 3-3 3"/>',
 wear:'<path d="M10 8a2 2 0 1 1 3.5 1.4C12.7 10.3 12 11 12 12l8.4 4.7c1.3.7.8 2.7-.8 2.7H4.4c-1.6 0-2.1-2-.8-2.7L12 12"/>',
 check:'<path d="m5 12 4.5 4.5L19 7"/>'
 }[n]||'')+'</svg>';
 const outfitPhoto=(g,alt='')=>img(g.photo,alt,sampleGarmentPhoto(g.photo)?'':'try-photo-neutral');
 const choiceCard=(items,title,picked=false)=>{
  const layers=items.map(g=>`<span title="${tx(g.name)}">${outfitPhoto(g)||tx(g.name)}</span>`).join('');
  const inner=`<span class="try-thumb" aria-hidden="true">${layers}</span><b>${title}</b>`;
  const names=items.map(x=>x.name).join('、');
  return picked?`<div class="try-set selected" aria-current="true" aria-label="当前搭配：${tx(names)}"><span class="try-current-check">${tryGlyph('check')}</span>${inner}</div>`:
   `<a class="try-set" href="${tx(tryOnURL(items,avatar,u.searchParams.get('view')==='3d',use.length?origin:'',listReturn,detailReturn,cabinet))}" aria-label="${title}：${tx(names)}">${inner}</a>`;
 };
 const flat=use.length?`<section class="try-flat" aria-label="所选衣物二维预览">
 <div class="try-flat-title">二维衣物搭配 <small>只展示衣物，不模拟合身</small></div>
 <div class="try-flat-items">${use.map(g=>`<a href="${tx(detail(g))}" data-flat-id="${tx(g.id)}">${outfitPhoto(g)||'<span class="try-flat-icon">'+icon('nav-wardrobe-outline')+'</span>'}<b>${tx(g.name)}</b></a>`).join('')}</div></section>`:'';
 const choices=tryOnPicks(use,inventory.filter(canPreview3D)).filter(items=>items.every(canPreview3D));
 const captureOrigin=tryOnURL(use,avatar,u.searchParams.get('view')==='3d',origin,listReturn,detailReturn,cabinet);
 const captureHref='/wardrobe/items/new?'+new URLSearchParams({tryCapture:captureOrigin});
 const weather=state.weather,now=weather?.date===day()&&weather.temp!=null;
 const {wash:waiting}=wardrobeQuery(inventory,new URLSearchParams());
 return `<div class="try-header">${heading(media('decorations/decoration-whale.svg')+'<span>我的衣柜<small>'+(demo()?'示意试穿 · 演示数据':'家庭衣柜 · 示意试穿')+'</small></span>',canEdit?btn(icon('camera')+' 拍照',captureHref,'tiny'):'')}
 <div class="try-tools"><div class="chips">${chip('衣柜',cabinet||'/wardrobe')}${chip('试穿',u.pathname+u.search,true)}</div>
 ${btn(media('decorations/decoration-sun.svg')+(now?tx(weather.temp)+'℃ · 手填':'天气与出行'),'/weather','tiny try-weather')}</div></div>`+
 stageControls(stage,{mode:'try-on',flat,illustration:demo()&&!u.searchParams.has('ids')&&!u.searchParams.has('garmentId')&&!u.searchParams.has('outfitId')&&!versionOff})+
 `<section class="try-tray" id="outfit"><div class="try-tray-title"><h2>${media('decorations/decoration-star.svg','try-recommend-star')}今日推荐</h2><div class="line">${btn(detailReturn?'返回搭配详情':listReturn?'返回搭配收藏':'搭配收藏',outfitBack,'tiny')}${btn(avatar===baseRevision?'返回当前宝宝形象':'宝宝形象',avatar===baseRevision?'/avatar?mode=view&versionId='+encodeURIComponent(avatar):'/avatar','tiny')}</div></div>
 ${versionOff?note('指定的宝宝形象版本不可用，保留当前衣物二维预览。'):''}
 ${canRestoreVersion?btn('改用当前宝宝形象',tryOnURL(use,baseRevision,false,origin,listReturn,detailReturn,cabinet),'tiny'):''}
 ${current.issue?note(current.issue):''}
 ${problems.map(([g,x])=>note(tx(g.name)+'：'+tx(x.issue)+'，保留二维。',garmentURL(g)+'/model?mode=view')).join('')}
 ${use.length||choices.length?`<div class="try-sets">${use.length?choiceCard(use,'当前搭配',true):''}${choices.map((x,i)=>choiceCard(x,'搭配 '+(i+1))).join('')}</div>`:''}
 ${use.length?`<details class="try-details"><summary>查看当前 ${use.length} 件单品</summary><div class="scene-list">${use.map(g=>`<a href="${tx(detail(g))}">${outfitPhoto(g)}<span>${tx(g.name)}</span></a>`).join('')}</div></details>`:'<p class="muted">先从衣柜选可穿的衣物。</p>'}
  <div class="actions try-actions">${control(tryGlyph('pick')+(use.length?'换一件':'选择衣物'),'pick-garment','','')}${canEdit&&use.length&&use.every(canWear)&&!current.incompatible?btn(tryGlyph('wear')+'今天穿这套',wearPath({create:true,ids:use.map(g=>g.id),source:origin,today:true,outfitList:listReturn}),'primary'):''}</div>
 ${waiting?note('衣柜有 '+waiting+' 件待洗','/wardrobe/items?care=待洗'):''}</section>`;
}
const manualIds=(u)=>u.searchParams.getAll('pick').reduce((o,v)=>{const j=v.indexOf(':');if(j>0)o[v.slice(0,j)]=v.slice(j+1);return o;},{});
function weatherPage({url:u,canEdit=true,weatherForecastEnabled=false,forecastCities=[]}){
 const example=u.searchParams.get('example')==='1',plan=u.searchParams.get('plan')==='1',today=day();
 const w=example?{date:'2026-12-08',city:'杭州',temp:20,rain:'no',period:'afternoon',space:'室外',minutes:60,activity:'户外散步'}:
   plan?state.weatherPlan:state.weather;
 const prefs=state.settings,dateKey=w?.date||w?.updated;
 const valid=!!w&&(example||(plan?dateKey>today:dateKey===today))&&w.temp!=null&&w.temp!==''&&Number.isFinite(+w.temp);
 const city=w?.city||prefs.city||'',scene=w?.activity||prefs.activity||'日常';
 const knownCities=[...new Set([city,prefs.city,state.weather?.city,state.weatherPlan?.city].map(x=>typeof x==='string'?x.trim():'')
  .filter(x=>x&&x.length<=40))].slice(0,3);
 const cityChoices=knownCities.length?'<div class="m18-city-choices" aria-label="小屋使用过的城市">'+knownCities.map(x=>control(tx(x),'weather-city-choose',x,'tiny')).join('')+'</div>':'';
 const forecastChoices=weatherForecastEnabled&&Array.isArray(forecastCities)&&forecastCities.length?
  '<details class="m18-forecast-cities"><summary>选一个支持预报的城市</summary><div class="m18-city-choices" aria-label="支持逐时天气的城市">'+
   forecastCities.slice(0,16).map(x=>control(tx(x),'weather-city-choose',x,'tiny')).join('')+'</div></details>':'';

 const current=valid&&!example?outfitAdvice(list('garments'),{...w,minutes:w.minutes||60,space:w.space||'室外',activity:scene},prefs,manualIds(u)):null;
 const ids=current?.rows.map(x=>x.item.id).join(',')||'';
 const stage=current?.rows.length&&current.rows.every(x=>resolveModel(x.item).model);
 const place=plan?'计划':dateKey===today?'今天':'缓存';
 const stamp=w?.recordedAt||w?.updated;
 const time=new Date(stamp||'');
 const updated=Number.isFinite(time.valueOf())?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(time):'时间未记录';
 const storedPeriod=times.find(([key])=>key===(w?.period||'all'))?.[1]||'时段未记录';
 const info=example?'演示天气来源 · 12月08日09:00更新':valid?(plan?'未来计划假设':'手动输入')+' · '+storedPeriod+' · '+updated+' · 非实时预报':w?
    '历史／缓存条件 · '+tx(dateKey||'日期不明')+(w.temp!=null&&w.temp!==''?' · '+tx(w.temp)+'°C':'')+'，不会用于新建议':weatherForecastEnabled?'可查逐时预报，也可手动输入。':'未接入实时预报，可手动输入';
 const sky=(type,reference=false)=>'<span class="m18-sky '+type+(reference?' is-reference':'')+'" aria-hidden="true">'+(reference?
  media('decorations/m18-sky-'+(type==='cloudy'?'partly':'overcast')+'-original.webp'):
  media('decorations/decoration-sun.svg')+media('decorations/decoration-cloud.svg'))+'</span>';
 const edit=!example&&canEdit,periods=times.map(([k,l])=>[k,({morning:'08:00—11:00',afternoon:'14:00—16:00',evening:'18:00—21:00'})[k]||l]);
 const outingArt=key=>'<span class="m18-outing-art art-'+key+'" aria-hidden="true"></span>';
 const row=(mark,html)=>'<div class="m18-row">'+(mark==='date'?'<span aria-hidden="true">📅</span>':outingArt(mark))+html+'</div>';
 const initially=example?dateKey:plan?(valid?dateKey:tomorrow(today)):today;
 return `<div class="m18-head">${example?btn(icon('back')+'<span class="visuallyhidden">返回天气</span>','/weather','m18-back'):control(icon('back')+'<span class="visuallyhidden">返回</span>','back','','m18-back')}<span>${img(A+'decorations/m18-wordmark-original.webp','小鲸成长屋')}<small>M18</small></span></div>
 <section class="m18-hero">
  <h1>天气与出行</h1>
  ${media('decorations/m18-cottage-original.webp','m18-house')}
  ${sky(example?'cloudy':w?.rain==='heavy'||w?.rain==='light'?'rain':valid&&w?.rain==='no'?'cloudy':'neutral',example)}
  ${edit?'<button type="button" class="m18-city" data-action="weather-city" aria-label="'+tx(city?'更换城市：'+city:'设置城市')+'">'+media('decorations/m18-city-pin-original.webp','m18-city-pin')+'<span class="m18-city-name">'+tx(city||'设置城市')+'</span><span class="m18-city-affordance" aria-hidden="true">'+(city?'更换 ›':'›')+'</span></button>':'<span class="m18-city">'+media('decorations/m18-city-pin-original.webp','m18-city-pin')+tx(city||'城市未设置')+'</span>'}
  <div class="m18-temp">${valid?'<strong>'+tx(w.temp)+'<sup>°C</sup></strong><b>'+tx(example?'多云':conditions.find(x=>x[0]===w.rain)?.[1]||'降雨待确认')+'</b>':'<b>待填'+(plan?'计划条件':'天气')+'</b>'}</div>
  <p>${info}</p>
 </section>
 ${example?`<section class="m18-hours" aria-label="逐时预报演示">${[[10,19],[12,21],[14,22],[16,20]].map(([hour,temp],i)=>`<div><span>${hour}时</span>${sky(i===3?'neutral':'cloudy',true)}<b>${temp}°</b></div>`).join('')}</section>`:
 `<div class="m18-mode-block"><div class="m18-modes" role="navigation" aria-label="天气查看范围"><a href="/weather" data-m18-mode="today" ${plan?'':'aria-current="page"'}>今天的条件</a><a href="/weather?plan=1" data-m18-mode="plan" ${plan?'aria-current="page"':''}>未来出行计划</a></div>
 ${weatherForecastEnabled?`<section class="m18-forecast"><div class="m18-no-hours">${control('查看逐时预报','weather-forecast','','tiny m18-forecast-query')}<span>需要时再查询</span></div>
  <small>只发送所选城市的粗略中心坐标和日期，不读取定位。</small><p class="m18-forecast-status" data-m18-forecast-status aria-live="polite" hidden></p>
  <div data-m18-forecast-result></div></section>`:'<div class="m18-no-hours"><span>逐时预报未接通</span><a href="/weather?example=1" data-m18-preview aria-label="看预报演示（非实况）">看演示 ›</a></div>'}</div>`}
 <form class="m18-form" data-form="weather" data-id="${plan?'plan':'home'}" data-home-rev="${state.weather?state.weather._rev??1:0}" data-plan-rev="${state.weatherPlan?state.weatherPlan._rev??1:0}" data-date="${tx(initially)}" data-period="${tx(w?.period||'all')}" data-city="${tx(String(city).trim())}">
  <fieldset class="m18-fields"${edit?'':' disabled'}>
   <section class="m18-outing">
    <h2>${outingArt('bag')}出行条件</h2>
    ${row('time',select('目标时段','period',periods,w?.period||'all'))}
    ${row('space','<div class="m18-space" role="group" aria-label="室内或室外"><b>室内 / 室外</b><span>'+['室内','室外'].map(s=>'<label><input type="radio" name="space" value="'+s+'" '+(s===(w?.space||'室外')?'checked':'')+'><span>'+s+'</span></label>').join('')+'</span></div>')}
    ${row('duration',select('活动时长','minutes',[...new Set([15,30,45,60,90,120,180,240,360,480,720,Number(w?.minutes)||60])].sort((a,b)=>a-b).map(n=>[n,n===60?'约1小时':n<60||n%60?n+'分钟':n/60+'小时']),w?.minutes||60))}
    ${row('activity',select('活动','activity',activeKinds.map(s=>[s,s==='户外散步'?'公园散步':s]),scene))}
    ${example?'':row('date',setupNativeDate()?`<label class="field">出行日期<span class="m18-date-box"><span aria-hidden="true" data-m18-date-text>${tx(readingDateText(initially))}</span>${icon('chevron-down')}<input name="date" type="date" aria-label="出行日期" value="${tx(initially)}" min="${tx(today)}" required></span></label>`:`<label class="field">出行日期<input name="date" type="text" class="m18-date-manual" aria-label="出行日期" aria-describedby="m18-date-format" value="${tx(initially)}" placeholder="YYYY-MM-DD" title="日期格式：年-月-日，例如 2026-06-01" maxlength="10" required><small class="visuallyhidden" id="m18-date-format">日期格式：年-月-日，例如 2026-06-01</small></label>`)}
   </section>
   ${example?'':`<details class="m18-location" id="m18-location"><summary>📍 城市设置</summary>${field('城市','city',city,'text','required maxlength="40"')} ${cityChoices}${forecastChoices}<small>${weatherForecastEnabled?'不使用定位；只有点击查看预报才查询选定城市。':'不使用定位，也不会把城市发送给天气服务。'}</small><div class="m18-city-actions">${control('撤销城市修改','weather-city-cancel','','tiny')} ${control('使用这个城市','weather-city-use','','tiny')}</div></details>`}
   <details class="manual-weather m18-manual"><summary><span class="m18-action-art art-pencil" aria-hidden="true"></span>手动填写温度与降雨</summary><div class="two-cols">${field('温度（°C）','temp',valid?w.temp:'','number','required min="-70" max="65" step="0.1"')}${select('降雨','rain',conditions,valid?w.rain:'unknown')}</div></details>
   <p class="m18-hint">${example?'ⓘ 手动输入会明确标注。':'ⓘ 改日期、城市或时段后，请重新填写天气。'}</p>
   <p class="m18-status" data-m18-status role="status" hidden></p>
   <button type="submit" class="btn primary m18-generate"><span class="m18-action-art art-wand" aria-hidden="true"></span>生成穿搭建议</button>
  </fieldset>
 </form>
 ${example?'<p class="m18-caption">M18 · 演示数据，不会用于实际穿搭 · <a href="/weather">返回手填</a></p>':
    `<p class="m18-caption">${place==='缓存'&&!w?'手动天气':place+'条件'} · ${plan?'<a href="/weather" data-m18-mode="today">查看今天</a>':'<a href="/weather?plan=1" data-m18-mode="plan">查看出行计划</a>'} · <a data-m18-weather-help href="/help?article=weather&from=weather${plan?'&plan=1':''}#weather">天气说明</a></p>`}
 ${!edit&&!example?note('仅可查看。家庭编辑成员可以生成建议。'):''}`+
 (current?card(`<p class="m18-status" data-m18-saved-advice hidden>旧建议 · ${tx(w.city)} · ${tx(storedPeriod)} · ${tx(w.temp)}℃ · ${tx(w.space||'室外')} · ${tx(w.minutes||60)}分钟。条件已改，重新生成后可操作。</p><h2 id="m18-suggestion-title" tabindex="-1">从衣柜选这套</h2><div class="stack">${current.rows.map(({item:g,category,alternatives})=>`<div class="item">${img(g.photo,'','cover')||'<span class="cover no-photo">衣物</span>'}<div class="grow"><b>${tx(g.name)}</b><p class="muted">${tx(category)} · ${tx(g.weight||'厚薄待核实')}</p></div>${alternatives.length?control('换一件','weather-pick',category,'tiny m18-advice-action'):''}</div>`).join('')}${current.missing.length?note('缺少可穿单品：'+tx(current.missing.join('、')),'/wardrobe/items'):''}</div>
 <details class="manual-weather" open><summary>为什么这样搭</summary><ul>${current.reasons.map(x=>'<li>'+tx(x)+'</li>').join('')}</ul></details>
 ${ids&&canEdit?`<div class="actions">${btn('收藏为搭配','/outfits/new?ids='+encodeURIComponent(ids)+'&source=weather&weatherId='+(plan?'plan':'home')+'&weatherRev='+(w._rev??1),'tiny primary m18-advice-action')}${plan?'':btn('记下实际穿着','/wear-logs/new?ids='+encodeURIComponent(ids),'tiny m18-advice-action')}</div>`:''}
 ${stage?btn('打开 3D 模板预览','/try-on?ids='+encodeURIComponent(ids),'tiny m18-advice-action'):''}
 `,'weather-suggestion'):'');
}
function remindersPage({url:u,canEdit=true}){
 const states=[['all','全部'],['open','待处理'],['snoozed','已暂缓'],['done','已处理']];
 const types=[['all','全部类型'],['laundry','洗护'],['size','尺码'],['stock','库存']];
 const statusKey=u.searchParams.get('status'),typeKey=u.searchParams.get('type');
 const status=statusKey==='pending'?'open':states.some(([k])=>k===statusKey)?statusKey:'all';
 const type=types.some(([k])=>k===typeKey)?typeKey:'all';
 const rows=wardrobeAlerts(list('garments'),state.settings,list('reminders'),day()).filter(x=>
  (status==='all'||(x.state==='pending'?'open':x.state)===status)&&(type==='all'||x.kind===type));
 const typeLabel=Object.fromEntries(types)[type];
 const returned=rows.find(x=>x.items.length&&u.hash==='#m19-related-'+x.id),first=returned||rows.find(x=>x.state==='pending')||rows[0];
 const art=(x,big=false)=>{
  const exact=!big?(x.kind==='laundry'&&x.category==='鞋袜'?'sock':x.kind==='size'&&x.category==='上装'?'shirt':x.kind==='stock'&&x.category==='鞋袜'&&!x.stats?.ready?'boots':''):'';
  if(exact)return '<span class="m19-thumb m19-thumb-reference" aria-hidden="true">'+media('decorations/m19-reminder-'+exact+'-original.webp')+'</span>';
  return x.kind==='laundry'&&big?
  (x.category==='鞋袜'&&x.items.some(({id})=>one('garments',id)?.care==='待洗')?
   '<div class="m19-basket m19-basket-reference" aria-hidden="true">'+media('decorations/m19-laundry-basket-original.webp')+'</div>':
   '<div class="m19-basket" aria-hidden="true"><span></span>'+media('samples/garments/sample-garment-socks-cream-thumb.webp')+'</div>'):
  '<span class="m19-thumb" aria-hidden="true">'+media('samples/garments/sample-garment-'+(x.kind==='size'?'cardigan-blue':x.kind==='laundry'?'socks-cream':x.category==='鞋袜'?'shoes-mary-jane':'sweater-oat')+'-thumb.webp')+'</span>';
 };
 const tabs=(opts,key,val)=>opts.map(([k,label])=>chip(label,withQ(u,key,k==='all'?'':k),k===val)).join('');
 const reminderMark=pause=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/>'+ (pause?'<path d="M10 9v6m4-6v6"/>':'<path d="m8 12 2.6 2.7L16 9.5"/>')+'</svg>';
 const head='<div class="m19-head">'+control(icon('back')+'<span class="visuallyhidden">返回</span>','back','','m19-back')+
 '<h1>'+media('decorations/m19-reminder-bell-original.webp','m19-bell')+'提醒中心</h1>'+btn('规则',reminderPreferencesLink(status,type),'m19-rules')+'</div>';
 const cards=rows.map(x=>{
  const s=x.stats,laundry=x.kind==='laundry',waitingOnly=laundry&&x.items.length>0&&x.items.every(({id})=>one('garments',id)?.care==='待洗');
  const tag=x.kind==='size'?'尺码':laundry?(waitingOnly?'待洗影响':'洗护影响'):x.type==='temporary'?'暂不可穿':'库存短缺';
  const compact=laundry&&x.state==='pending'&&x.items.length>0;
  const title=x.kind==='laundry'?'暂时不够穿':x.title;
  const summary=x.kind==='laundry'?x.category+' · 待洗或晾晒 '+s.dirty+' 件':x.kind==='size'?x.summary:'可穿 '+s.ready+' 件 · 最低 '+s.target+' 件';
  return `<details name="m19-cards" class="m19-card kind-${x.kind}" data-alert-card data-alert-id="${x.id}" data-alert-title="${tx(x.title)}" data-alert-state="${x.state}" data-alert-fp="${tx(x.fingerprint)}" ${x===first?'open':''}>
   <summary>${art(x)}<span class="m19-summary"><span class="m19-title"><b>${tx(title)}</b><small>${tag}</small></span><span class="m19-sub">${tx(summary)}</span></span>${icon('chevron-down')}</summary>
   <div class="m19-card-body">
    <div class="m19-evidence">${art(x,true)}<div>
    ${s?`<p><b>${tx(x.category)}</b>共 <strong>${s.fit}</strong> 件合身，${s.dirty?`<strong>${s.dirty}</strong> 件${waitingOnly?'待洗':'待洗或晾晒'}，`:''}可穿 <strong>${s.ready}</strong> 件</p><p class="m19-limit">ⓘ 低于设置的 <strong>${s.target}</strong> 件</p>`:
    `<p>${tx(x.summary)}${x.reviewDays?' · 复查间隔 '+x.reviewDays+' 天':''}</p>`}
    ${compact?'':`<small>${tx(x.explanation)}${x.until?' · 下次复查 '+tx(x.until):x.state==='done'?' · 本次已处理':''}</small>`}
    </div></div>
    ${x.items.length?`<details class="m19-items" id="m19-related-${x.id}"${x===returned?' open':''}><summary>相关衣物 ${x.items.length} 件</summary>${compact?'<small class="m19-related-note">'+tx(x.explanation)+'</small>':''}<div>${x.items.map(g=>btn(tx(g.name),reminderGarmentLink(g.id,x.id,status,type),'tiny')).join('')}</div></details>`:''}
    <div class="m19-controls">${btn(captureIcon('shirt')+' '+x.label,reminderWardrobeLink(x.id,status,type),'primary m19-related')}${canEdit?(x.state==='pending'?control(reminderMark(true)+' 暂缓','alert-snooze',x.id,'danger m19-snooze'):control('恢复待处理','alert-clear',x.id,'m19-snooze')):''}</div>
   </div>
  </details>`;
 }).join('');
 return head+`<div class="m19-tabs" aria-label="提醒状态">${tabs(states,'status',status)}</div>`+
 (rows.length?'<div class="m19-cards">'+cards+'</div>':blank('当前没有这类提醒',btn('查看全部提醒','/reminders','tiny')))+
 (rows.length&&canEdit?`<button class="btn primary m19-done" type="button" data-action="alert-handled" data-value="${first.id}" aria-label="标记「${tx(first.title)}」已处理"${first.state==='pending'?'':' hidden'}>${reminderMark(false)} 标记当前提醒已处理</button>`:'')+
 `<p class="m19-recalc"><span data-m19-current role="status"${rows.length&&canEdit&&first.state==='pending'?'':' hidden'}>${rows.length&&canEdit&&first.state==='pending'?'只处理「'+tx(first.title)+'」。 ':''}</span>ⓘ 处理后重新计算库存</p>`+
 `<details class="m19-types"${type!=='all'?' open':''}><summary>按类型筛选 · ${typeLabel}</summary><div class="chips">${tabs(types,'type',type)}</div></details>`+
 (demo()?'<p class="m19-demo">M19 · 演示数据</p>':'');
}
function preferences({url,canEdit,settingsIdentity,display}){
 const x=state.settings,t=x.thresholds??defaultThresholds,profile=childProfile(one('settings','home'));
 const requested=url.searchParams.get('tab'),tab=preferenceTabs.includes(requested)?requested:'outfit',anchor=url.hash.slice(1);
 const local=settingsIdentity?.mode==='local';
 const prefMarker=name=>{
  const marks={feel:'<path d="M10 15V5a2 2 0 0 1 4 0v10a4 4 0 1 1-4 0zM12 10v7"/>',
   city:'<path d="M20 9c0 5-8 12-8 12S4 14 4 9a8 8 0 0 1 16 0z"/><circle cx="12" cy="9" r="2.5"/>',
   pack:'<path d="m3 7 9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4m-9 4v10m-4-16 8 4"/>',
   access:'<circle cx="12" cy="4" r="2"/><path d="m4 8 8 2 8-2m-8 2v5m0 0-4 6m4-6 4 6"/>',
   activity:'<path d="m3 15 5-2 3-6 3 3 1 2 6 2v4H3zM3 17h18m-10-4 2 1m0-3 2 1"/>'};
  return '<svg class="m43-field-mark m43-field-mark-'+name+'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+marks[name]+'</svg>';
 };
 const activity=select('默认活动','activity',activeKinds,x.activity||'日常')
  .replace('<label class="field">默认活动','<label class="field m43-outfit-field"><span class="m43-field-label">'+prefMarker('activity')+'默认活动</span>');

 const groupMark=(mode,name)=>'<span class="m43-group-icon m43-g-'+mode+'" aria-hidden="true">'+
  (mode==='outfit'?captureIcon('shirt'):mode==='reminders'?prefMarker('pack'):mode==='notice'?settingsMark('bell'):mode==='display'?prefMarker('access'):icon(name))+'</span>';
 const section=(key,mode,title,symbol,body,sub='')=>'<details class="m43-section" id="'+key+'" '+(tab===mode||anchor===key?'open':'')+'><summary>'+groupMark(mode,symbol)+'<strong>'+title+'</strong>'+(sub?'<small>'+tx(sub)+'</small>':'')+icon('chevron-down')+'</summary><div class="m43-fields">'+body+'</div></details>';
 const fitting='<fieldset class="m43-feeling"><legend>'+prefMarker('feel')+'体感</legend><div>'+feelings.map(v=>'<label><input type="radio" name="layerFeeling" value="'+v+'" '+((x.layerFeeling||'适中')===v?'checked':'')+'><span>'+v+'</span></label>').join('')+'</div></fieldset>';
 const remindBack=reminderPreferencesBack(url.searchParams);
 const header='<header class="m43-head"><a href="'+tx(remindBack||'/settings')+'" aria-label="'+(remindBack?'返回提醒中心':'返回设置')+'">'+icon('back')+'</a><h1>偏好与提醒</h1>'+'<span class="m43-brand">'+img(A+'decorations/m43-wordmark-original.webp','小鲸成长屋')+'</span>'+media('backgrounds/bg-preferences-original-header.webp','m43-original-art')+'</header>';
 return header+'<form data-form="preferences" data-child="'+tx(profile.id)+'" data-revision="'+profile.revision+'">'+
 (canEdit?section('weather-profile','outfit','穿衣与天气','nav-wardrobe-outline',fitting+
 '<div class="field m43-field m43-outfit-field"><span class="m43-field-label">'+prefMarker('city')+'城市</span><input name="city" type="hidden" value="'+tx(x.city||'')+'"><button type="button" class="btn m43-city-trigger" data-action="m43-city" aria-haspopup="dialog" aria-label="'+tx(x.city?'选择天气城市，当前 '+x.city:'选择天气城市')+'"><span data-m43-selected-city>'+tx(x.city?x.city+' · 手动选择':'手动选择或输入')+'</span>'+icon('chevron-right')+'</button></div>'+
 activity)+
 section('reading-profile','reading','阅读偏好','book-open',
 select('阅读语言','readingLanguage',[['','不限'],...languages],x.readingLanguage||'')+select('阅读主题','readingTheme',[['','不限'],...themes],x.readingTheme||'')+field('参考预算（元）','readingBudget',x.readingBudget,'number','min="0" max="1000000" step="0.01"'),[x.readingLanguage,x.readingTheme].filter(Boolean).join(' / '))+
 section('inventory','reminders','库存与尺码提醒','book-set','<p>留空或填 0 不提醒。尺码复查按最后一次手动确认日期计算。</p><div class="two-cols">'+categories.map((g,i)=>field(g+'最低数量','threshold_'+i,t[g]??'','number','min="0" max="99"')).join('')+'</div>'+field('尺码复查天数','fitReviewDays',x.fitReviewDays??'','number','min="0" max="365"')):'<p class="m43-info">当前角色只能在此设备修改字体和动态效果。</p>')+
 section('notice-profile','notice','通知方式','sun','<p>目前只显示应用内提醒，不会请求定位或外部推送。</p>'+btn('查看或暂缓提醒',remindBack||'/reminders','tiny'),'应用内')+
 section('display','display','显示与无障碍','settings',select('字体','displayScale',[['normal','标准'],['large','大字']],display?.displayScale||'normal')+
 select('动态效果','motion',[['normal','标准'],['reduce','减少动态']],display?.motion||'normal')+'<p>即时预览。未手动设置时跟随系统的减少动态偏好；保存只影响当前账号在这台设备的显示。</p>','字体 / 减少动态')+
 (local?section('data-mode','data','演示数据','observation',select('示例衣物与绘本','demo',[['yes','显示示例'],['no','仅显示我录入的数据']],demo()?'yes':'no')):'')+
 '<p class="m43-save-status" data-m43-save-status role="status" hidden></p><button type="submit" class="btn primary m43-save">保存偏好</button></form><p class="m43-foot">'+(canEdit?'保存后更新推荐与提醒。':'显示偏好仅保存在此设备。')+'</p><div class="m43-footer" aria-hidden="true">'+
 media('backgrounds/m43-footer-books-original.webp')+media('backgrounds/m43-footer-house-original.webp')+'</div>';
}
const outfitMark=(name)=>{
 const paths={hanger:'<path d="M10 6a2 2 0 1 1 3 1.7c-.7.4-1 .8-1 1.8v1.2l8.4 5.3a1.5 1.5 0 0 1-.8 2.8H4.4a1.5 1.5 0 0 1-.8-2.8l8.4-5.3"/>',heart:'<path d="M12 20S3 15 3 8.8C3 4.4 8.5 2.7 12 7c3.5-4.3 9-2.6 9 1.8C21 15 12 20 12 20Z"/>',swap:'<path d="M20 8a8 8 0 0 0-14-1L4 10m0 0V4m0 6h6m10 4a8 8 0 0 1-14 3l-2-3m16 0v6m0-6h-6"/>',plus:'<path d="M12 5v14M5 12h14"/>',bookmark:'<path fill="#fff6e5" stroke="none" d="m12 3 2.8 5.6 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.5l6.2-.9Z"/>'};
 return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">'+paths[name]+'</svg>';
};
export function outfitListHeader(){
 return '<header class="m14-head">'+
 '<a class="m14-brand" href="/today">'+media('decorations/m14-original-whale.webp')+'<span><b class="m14-wordmark">小鲸成长屋</b><small>'+(demo()?'M14 · 演示数据':'家庭衣柜')+'</small></span>'+(demo()?'<i aria-hidden="true">M14</i>':'')+'</a>'+
 '<div class="m14-head-art" aria-hidden="true"></div></header>';
}
function outfitCollectionFilters(params){
 const q=(params.get('q')||'').trim().slice(0,80);
 const season=seasons.includes(params.get('season'))?params.get('season'):'';
 const source=['manual','weather'].includes(params.get('source'))?params.get('source'):'';
 return {q,season,source,favorite:params.get('favorite')==='1',g:params.get('garmentId')||''};
}
function outfitMatchesCollection(x,{q,season,source,favorite,g}){
 return (!g||Array.isArray(x.garmentIds)&&x.garmentIds.includes(g))&&
  (!season||season===x.season)&&(!favorite||x.favorite===true)&&(!source||(x.source==='weather'||x.weather?'weather':'manual')===source)&&
  (!q||[x.name,x.scene,x.notes].some(t=>String(t??'').toLowerCase().includes(q.toLowerCase())));
}
const outfitCardAnchor=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id)?'m14-outfit-'+id:'';
function outfitCollection({url:u,canEdit=true}){
 const filters=outfitCollectionFilters(u.searchParams),{q,season,source,favorite,g}=filters;
 const all=list('outfits'),archived=new Map(list('garments',{archive:true}).map(x=>[x.id,x]));
 const live=new Map(list('garments').map(x=>[x.id,x]));
 const filtered=all.filter(x=>outfitMatchesCollection(x,filters));
 const returnGarment=live.has(g)?garmentDetailOriginReturn(u.searchParams):'';
 const base=new URL('/outfits',u);for(const [key,val] of Object.entries({q,season,garmentId:g,garmentFrom:returnGarment}))if(val)base.searchParams.set(key,val);
 const tab=(label,kind,on)=>{const next=new URL(base);if(kind==='favorite')next.searchParams.set('favorite','1');else if(kind)next.searchParams.set('source',kind);
  return `<a class="m14-tab${on?' on':''}" ${on?'aria-current="true"':''} href="${tx(next.pathname+next.search)}">${label}</a>`;};
 const reset=g?'/outfits?'+new URLSearchParams({garmentId:g,...(returnGarment?{garmentFrom:returnGarment}:{})}):'/outfits';
 const cleared=new URL(u);cleared.searchParams.delete('garmentId');cleared.searchParams.delete('garmentFrom');
 const original=new URL(base);
 if(source)original.searchParams.set('source',source);
 if(favorite)original.searchParams.set('favorite','1');
 const origin=original.pathname+original.search;
 const clearText=new URL(original);clearText.searchParams.delete('q');
 const returnParam='?outfitList='+encodeURIComponent(origin);
 const create='/outfits/new?'+new URLSearchParams({outfitList:origin,...(g&&live.has(g)?{garmentId:g}:{})});
 const tile=x=>{
  const id=encodeURIComponent(x.id),fromWeather=x.source==='weather'||!!x.weather;
  const refs=Array.isArray(x.garmentIds)?[...new Set(x.garmentIds)]:[];
  const snaps=new Map((Array.isArray(x.items)?x.items:[]).filter(Boolean).map(o=>[o.id,o]));
  const slots=refs.map(id=>{const row=live.get(id),old=archived.get(id),snap=snaps.get(id);
   return {id,name:row?.name||snap?.name||old?.name||'缺失衣物',
    photo:row?.photo||snap?.photo||old?.photo||'',
    slot:row?garmentSlot(row):garmentSlot(snap)||garmentSlot(old),missing:!row,reason:row?wearReason(row):old?'已归档':'缺件'};
  });
  const archivedCount=slots.filter(z=>z.reason==='已归档').length,missing=slots.filter(z=>z.reason==='缺件').length,wash=slots.filter(z=>z.reason==='待洗').length;
  const blocked=slots.filter(z=>!z.missing&&z.reason&&z.reason!=='待洗').length;
  const pick=tryOnSelection(new URLSearchParams({outfitId:x.id}),k=>live.get(k),()=>x,false);
  const other=Math.max(0,slots.length-pick.selection.length-missing-archivedCount-wash-blocked);
  const alerts=[missing?missing+'件缺件':'',archivedCount?archivedCount+'件已归档':'',wash?wash+'件待洗':'',blocked+other?(blocked+other)+'件不可用':''].filter(Boolean);
  const needs=pick.incompatible||alerts.length||!pick.selection.length;
  const parkArt=!needs&&/^(?:(?:户外|室外)[\s·・/—-]*)?公园(?:散步)?$/.test((x.scene||'').trim());
  const tag=fromWeather?'天气推荐后保存':[x.season,'自建'].filter(Boolean).join(' · ');
  const hanging=slots.find(z=>z.slot==='top'||z.slot==='outer');
  const trousers=slots.find(z=>z.slot==='bottom'),footwear=slots.find(z=>z.slot==='shoes');
  // Arrange this specific visual triad like the design, without changing stored membership.
  const previewSlots=slots.length===3&&hanging&&trousers&&footwear?[hanging,trousers,footwear]:slots.slice(0,4);
  const previews=previewSlots.map(z=>`<span class="m14-garment ${z.missing?'m14-history':''} ${typeof z.photo==='string'&&z.photo.startsWith(A+'samples/')?'m14-sample':''}" title="${tx(z.name+(z.reason?' · '+z.reason:''))}" data-garment="${tx(z.id)}">
     <span class="m14-garment-fallback" aria-hidden="true">${captureIcon('shirt')}</span>
     ${pic(z.photo)?`<img loading="lazy" decoding="async" src="${pic(z.photo)}" alt="${tx(z.name)}">`:''}</span>`).join('');
  const heart=x.favorite===true;
  const heartLabel=(heart?'取消收藏 ':'收藏 ')+(x.name||'搭配');
  const heartControl=canEdit?`<button type="button" class="m14-heart" data-action="outfit-favorite" data-value="${tx(x.id)}" aria-pressed="${heart}" aria-label="${tx(heartLabel)}">${outfitMark('heart')}</button>`:
   heart?`<span class="m14-heart m14-heart-read" title="已收藏" aria-label="已收藏">${outfitMark('heart')}</span>`:'';
  const anchor=outfitCardAnchor(x.id);
  return `<article class="m14-card" data-outfit="${tx(x.id)}"${anchor?' id="'+anchor+'"':''}>
   <div class="m14-stage${fromWeather?' m14-stage-warm':''}" role="group" aria-label="搭配单品缩略图">
    <span class="m14-rack" aria-hidden="true"></span>
    ${media('decorations/prop-wood-pedestal.webp','m14-wood')}
    ${media('decorations/prop-whale-plush.webp','m14-plush')}
    <div class="m14-garments" data-count="${Math.min(slots.length,4)}">${previews}</div>
    ${slots.length>4?`<small class="m14-extra">+ ${slots.length-4}</small>`:''}</div>
   <div class="m14-card-body">
    <div class="m14-card-top"><h2><a href="/outfits/${id}${returnParam}">${tx(x.name||'未命名搭配')}</a></h2>${heartControl}</div>
    <span class="m14-badge">${media('decorations/'+(fromWeather?'decoration-sun.svg':'decoration-leaf.svg'))}${tx(tag)}</span>
    ${needs?`<p class="m14-warning"><i aria-hidden="true">!</i><span>${tx(alerts.length?alerts.join(' · ')+' · 暂不可整套穿':pick.incompatible?'衣物槽位冲突':'没有可试穿的单品')}</span></p>`:(parkArt?media('decorations/m14-park-original.webp','m14-park-art'):'')}
     <a data-m14-try="${tx(x.id)}" class="btn m14-cta ${needs?'m14-replace':'primary'}" href="/try-on?outfitId=${id}${needs?'&amp;replace=1':'&amp;live=1'}&amp;outfitList=${encodeURIComponent(original.pathname+original.search)}">${outfitMark(needs?'swap':'hanger')}<span data-m14-try-label>${needs?'查看替代':'去试穿'}</span></a>
   </div></article>`;
 };
 const modes=tab('全部','',!source&&!favorite)+tab('自建','manual',source==='manual'&&!favorite)+tab('收藏','favorite',favorite)+tab('天气推荐','weather',source==='weather'&&!favorite);
 return `<div class="m14-title"><h1>${outfitMark('bookmark')}<span>搭配收藏</span></h1>${canEdit?btn(outfitMark('plus')+'新建',create,'primary m14-add'):''}</div>
  <form class="search m14-search" data-form="search" role="search">${icon('search')}<input type="search" aria-label="搜索搭配" name="q" placeholder="搜索搭配" value="${tx(q)}" maxlength="80">${q?`<a class="m14-clear-search" href="${tx(clearText.pathname+clearText.search)}" aria-label="清除搜索词"><span aria-hidden="true">×</span></a>`:''}<button type="submit" class="m14-search-button">搜索</button></form>
  <div class="m14-filters"><div class="m14-tabs" role="group" aria-label="搭配来源">${modes}</div>
   <label class="m14-season">${media('decorations/decoration-leaf.svg')}<span class="visuallyhidden">筛选季节</span><select data-m14-season>${[['','季节'],...seasons.map(s=>[s,s])].map(([v,l])=>`<option value="${v}"${v===season?' selected':''}>${l}</option>`).join('')}</select></label></div>
  ${g?`<p class="m14-scope">只显示包含「${tx(live.get(g)?.name||archived.get(g)?.name||'指定衣物')}」的搭配 <a href="${tx(cleared.pathname+cleared.search)}">清除</a>${returnGarment?` <a class="m14-garment-return" href="${tx(returnGarment)}">返回衣物详情</a>`:''}</p>`:''}
  <div class="m14-list" aria-label="保存的搭配">${filtered.length?filtered.map(tile).join(''):
   blank(all.length?'没有符合条件的搭配':'还没有保存的搭配',all.length&&u.pathname+u.search!==reset?btn('清除筛选',reset,'tiny'):!all.length&&canEdit?btn('新建搭配',create,'tiny primary'):'')}</div>`;
}

function detailMark(name){
 const shapes={edit:'<path d="m14 5 5 5m-16 10 1-5L16 3a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L9 20l-6 1z"/>',calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 11h18"/>',record:'<path d="M11 20H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v3M7 7h7M7 11h5m0 9 1-4 6-6 3 3-6 6-4 1z"/>'};
 return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+shapes[name]+'</svg>';
}
function outfit({id,url:u,canEdit=true}){
 const o=one('outfits',id),heart=o?.favorite===true,encoded=encodeURIComponent(id);
 const origin=outfitListOrigin(u);
 const pieceHref=k=>'/wardrobe/items/'+encodeURIComponent(k)+'?'+new URLSearchParams({from:'outfit',outfitId:id,...(origin?{outfitList:origin}:{})});
 const anchor=origin&&o&&list('outfits').some(x=>x.id===o.id)&&outfitMatchesCollection(o,outfitCollectionFilters(new URL(origin,u).searchParams))?outfitCardAnchor(o.id):'';
 const backIcon=m15Icon('back')+'<span class="visuallyhidden">返回</span>';
 const back=origin?btn(backIcon,origin+(anchor?'#'+anchor:''),'m16-back'):control(backIcon,'back','','m16-back');
 const title='<header class="m16-head">'+back+'<h1>搭配详情</h1><div class="m16-head-actions">'+(o&&canEdit?
  btn(detailMark('edit')+'编辑','/outfits/'+encoded+'/edit'+outfitSource(u),'m16-head-link')+
  '<button type="button" class="btn m16-head-link m16-fav" data-action="outfit-favorite" data-value="'+tx(id)+'" aria-pressed="'+heart+'">'+outfitMark('heart')+(heart?'已收藏':'收藏')+'</button>':'')+'</div></header>';
 if(!o)return title+blank('没找到这套搭配',btn('返回收藏','/outfits'));
 const ids=outfitIds(o),stored=new Map((Array.isArray(o.items)?o.items:[]).filter(Boolean).map(x=>[x.id,x]));
 const archive=new Map(list('garments',{archive:true}).map(g=>[g.id,g]));
 const get=id=>one('garments',id);
 const pieces=outfitPieces(ids,o,get,id=>archive.get(id));
 const ready=tryOnSelection(new URLSearchParams({outfitId:id}),get,()=>o,false);
 const selected=new Set(ready.selection.map(x=>x.id));
 const display=pieces.map(p=>({...p,photo:stored.get(p.id)?.photo||p.photo,name:stored.get(p.id)?.name||p.name,why:p.why||(!selected.has(p.id)?'需调整槽位':'')}));
 const show=display.slice(0,4),extra=display.length-show.length;
 const used=list('wear').filter(x=>x.sourceOutfitId===id).length;
 const w=o.weather&&typeof o.weather==='object'?o.weather:null;
 const rain=conditions.find(([v])=>v===w?.rain)?.[1],period=times.find(([v])=>v===w?.period&&v!=='all')?.[1];
 const recorded=w?.recordedAt?new Date(w.recordedAt):null;
 const validTime=recorded&&Number.isFinite(recorded.valueOf());
 const sameDay=validTime&&new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(recorded)===w.date;
 const logTime=validTime?new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',...(!sameDay?{month:'numeric',day:'numeric'}:{}),hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(recorded):'';
 const temp=w?.temp!=null&&w.temp!==''&&Number.isFinite(Number(w.temp))?w.temp+'°C':'';
 const tags=[w?.space,o.scene||w?.activity].filter(Boolean);
 const duration=w?.minutes>0?w.minutes+' 分钟':'';
 const headlineParts=[temp,...tags,duration].filter(Boolean);
 const headline=headlineParts.length?headlineParts.map((part,index)=>{
  const label=(index?'· ':'')+tx(part);
  return String(part).length<=14?'<span class="m16-advice-part">'+label+'</span>':label;
 }).join(' '):tx(o.season||'家庭自建搭配');
 const parkArt=/^(?:(?:户外|室外)[\s·・/—-]*)?公园(?:散步)?$/.test((o.scene||'').trim());
 const description=(typeof o.notes==='string'&&o.notes.trim())||(w?['原搭配条件',w.city,rain,period].filter(Boolean).join(' · '):'未填推荐备注，可按当天活动和体感调整。');
 const unavailable=display.filter(z=>z.why),inventory=list('garments');
 const alternates=unavailable.map(z=>{
  const spare=inventory.find(g=>g.id!==z.id&&!ids.includes(g.id)&&garmentSlot(g)===z.slot&&tryOnWearable(g)&&swapTryOn(ready.selection,g));
  return spare?'可换 '+spare.name:'暂无同类可穿替代';
 });
 const tryPath='/try-on?'+new URLSearchParams({outfitId:id,live:'1',returnDetail:id,...(origin?{outfitList:origin}:{})});
 const readyIds=ready.selection.map(g=>g.id);
 const wear=readyIds.length&&!ready.incompatible?'<a class="btn m16-wear-action" data-m16-action="wear" href="'+tx(wearPath({create:true,ids:readyIds,source:id,today:true,outfitList:origin}))+'">'+detailMark('record')+'记录今天穿了</a>':
  '<button type="button" class="btn m16-wear-action" disabled>'+detailMark('record')+'记录今天穿了</button>';
 const outfitName=o.name||'未命名搭配',useParkName=parkArt&&outfitName==='公园散步';
 const logo=img(A+'decorations/m16-brand-original-wordmark.webp','小鲸成长屋','m16-original-brand')+'<b class="m16-live-brand">小鲸成长屋</b>';
 const lettering=useParkName?'<h2 class="m16-original-name">'+media('decorations/m16-park-original-wordmark.webp','m16-park-wordmark')+'<span>'+tx(outfitName)+'</span></h2>':'<h2>'+tx(outfitName)+'</h2>';
 return title+
  '<section class="m16-hero" aria-label="已保存的搭配预览"><div class="m16-options"><a href="/today">'+logo+(demo()?'<small>M16</small>':'')+'</a>'+lettering+'</div>'+
  '<div class="m16-scene" aria-hidden="true">'+(parkArt?media('decorations/m16-park-shelf-original.webp','m16-shelf-original'):media('decorations/prop-oak-plank-thumb.webp','m16-shelf')+media('decorations/prop-pothos-thumb.webp','m16-plant')+media('decorations/prop-whale-plush.webp','m16-plush'))+(parkArt?media('decorations/m16-park-lamp-original.webp','m16-lamp-original'):media('decorations/prop-house-lamp-thumb.webp','m16-lamp'))+(parkArt?media('decorations/m16-park-frame-original.webp','m16-park-frame'):'<span class="m16-frame">'+media('decorations/decoration-sprout.svg')+'</span>')+'</div>'+
  '<div class="m16-display"><div class="m16-rail" aria-hidden="true"></div>'+media('decorations/prop-wood-pedestal.webp','m16-pedestal')+
  '<div class="m16-preview" data-count="'+show.length+'">'+show.map(z=>'<div class="m16-preview-piece is-'+tx(z.slot)+'">'+(z.slot!=='shoes'?outfitMark('hanger'):'')+editorThumb(z)+'</div>').join('')+(show.length?'':'<p>未保存单品</p>')+'</div>'+(extra?'<small class="m16-extra">另有 '+extra+' 件</small>':'')+'</div></section>'+
  '<section class="m16-advice">'+media(parkArt?'decorations/m16-park-trees-original.webp':'decorations/decoration-sprout.svg')+'<div><h2>'+headline+'</h2><p>'+tx(description)+'</p></div></section>'+
  '<p class="m16-weather">'+icon('sun')+(w?tx((w.source==='demo'?'演示天气':w.kind==='assumption'?'计划天气':'手填天气')+' · '+(w.date||'日期未记录')+(logTime?' · '+logTime+'录入':'')+(w.kind==='assumption'?' · 计划假设':w.date!==day()?' · 历史条件':' · 保存时条件')):'自建搭配 · 未关联天气'+(o.season?' · '+tx(o.season):''))+'</p>'+
  '<section class="m16-composition"><h2>组成单品 <small>（'+display.length+'件）</small></h2><div class="m16-items">'+(display.map(z=>{
   const live=get(z.id),note=live&&[live.weight,live.material].filter(Boolean).join(' · ')||live?.season;
   const body=editorThumb(z)+'<div class="m16-item-name"><b>'+tx(z.name)+'</b><small>'+tx(note||(!live?'保留保存时的记录':'衣柜单品'))+'</small></div><span class="m16-status'+(z.why?' unavailable':'')+'">'+tx(z.why||'✓ 可穿')+'</span>';
   return live?'<a class="m16-item" href="'+tx(pieceHref(z.id))+'" data-m16-piece="'+tx(z.id)+'">'+body+'</a>':'<div class="m16-item" data-m16-piece="'+tx(z.id)+'">'+body+'</div>';
  }).join('')||'<p class="m16-empty-items">这套搭配没有保存单品。</p>')+'</div></section>'+
  (unavailable.length||!readyIds.length||ready.incompatible?'<aside class="m16-alternatives"><b>'+(!readyIds.length?'目前没有可直接记录的单品':ready.incompatible?'衣物槽位有冲突，请先换件':'试穿或记录前，请核对衣物状态')+'</b>'+unavailable.map((z,i)=>'<small>'+tx(z.name+'：'+z.why+' · '+alternates[i])+'</small>').join('')+'</aside>':'')+
  '<a class="m16-history" href="'+tx(wearPath({source:id,outfitList:origin}))+'">'+detailMark('calendar')+'<b>'+(used?'穿过 '+used+'次':'还没有关联的穿着记录')+'</b>'+arrow+'</a>'+
  '<div class="m16-actions"><a class="btn primary" data-m16-action="try" href="'+tx(tryPath)+'">'+outfitMark('hanger')+'去试穿</a>'+(canEdit?wear:'')+'</div>'+
  (demo()?'<p class="m16-caption">M16 · 演示数据</p>':'');
}
const settingsMarks={
 home:'<path d="m2 11 10-8 10 8m-3-1v10H5V10m5 10v-6h4v6"/>',
 identity:'<rect x="2.5" y="5" width="19" height="14" rx="2"/><circle cx="8" cy="10" r="1.7"/><path d="M5 16c.1-2.6 5.9-2.6 6 0m3-6h4m-4 4h4"/>',
 family:'<circle cx="12" cy="7" r="2.7"/><path d="M7 20v-2.5a5 5 0 0 1 10 0V20M4 11a2 2 0 1 0 0-4m16 4a2 2 0 1 1 0-4M2 19v-2a3 3 0 0 1 3-3m17 5v-2a3 3 0 0 0-3-3"/>',
 whale:'<path d="M3 13c0-3 2.9-5.3 6.4-5.3 4 0 5.4 3.8 7.6 3.8 1.5 0 2.7-1.5 3.1-2.8 1.3.7 1.8 2.4.5 3.8 1.2.3 1.4 1.3 1.1 2.2-1.7.4-3.1.3-4.4-.3-1.4 3.4-4.7 5.1-8 5.1C5.8 19.5 3 17 3 13zm5-6c0-2-.8-3-2.4-3m2.4 3c.8-1.8 2-2.3 3.5-2M6.5 14h.1m3.9 1q1.1 1.3 2.2 0"/>',
 heart:'<path d="M12 20.2 4.1 12A4.7 4.7 0 0 1 12 7a4.7 4.7 0 0 1 7.9 5Z"/>',
 bell:'<path d="M4 17h16l-2-2v-4a6 6 0 0 0-5-5.9V4a1 1 0 0 0-2 0v1.1A6 6 0 0 0 6 11v4zm5.8 2.5a2.2 2.2 0 0 0 4.4 0"/>',
 shield:'<path d="M12 2.8c3.1 2 6 3 8 3.5v5.2c0 4.8-3.4 8-8 10-4.6-2-8-5.2-8-10V6.3c2-.5 4.9-1.5 8-3.5zM8.7 12l2.2 2.2 4.4-4.4"/>',
 database:'<ellipse cx="12" cy="5.2" rx="8" ry="3"/><path d="M4 5.2v13.6c0 1.7 3.6 3 8 3s8-1.3 8-3V5.2M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
 download:'<path d="M12 3v13m-5-5 5 5 5-5M4 15v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/>',
 photo:'<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="15.8" cy="9.2" r="1.4"/><path d="m4 17 5.4-5.1L15 18m-2.5-2 2-1.8L20 19"/>',
 settings:'<path d="M10 3h4l.5 2.3 1.5.9 2.3-.7 2 3.4-1.7 1.7v1.9l1.7 1.7-2 3.4-2.3-.7-1.5.9-.5 2.3h-4l-.5-2.3-1.5-.9-2.3.7-2-3.4 1.7-1.7v-1.9L3.7 8.9l2-3.4 2.3.7 1.5-.9z"/><circle cx="12" cy="11.5" r="3"/>',
 book:'<path d="M12 5.5C9.2 4 6.1 3.8 3 4.5v14c3.1-.7 6.2-.5 9 1 2.8-1.5 5.9-1.7 9-1v-14c-3.1-.7-6.2-.5-9 1zm0 0v14"/>',
 draft:'<path d="M6 3h8l4 4v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zm8 .5V8h4m-9 4h5m-5 4h5"/>',
 next:'<path d="m9 4 8 8-8 8"/>',down:'<path d="m4 9 8 8 8-8"/>'
};
const settingsMark=name=>'<svg class="icon m38-mark m38-mark-'+name+'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">'+settingsMarks[name]+'</svg>';
const childAvatarArtwork=preset=>preset==='toddler'?'samples/avatars/sample-avatar-toddler-thumb.webp':
 preset==='whale'?'decorations/prop-whale-plush.webp':'decorations/decoration-whale.svg';
function settings({settingsIdentity:identity,canEdit,canExport}){
 const local=identity?.mode==='local',account=identity?.account,profile=state.settings;
 const localName=String(profile.household||'').trim();
 const household=local?localName||account?.name||'本机小屋':account?.name||'当前家庭';
 const wideHouseName=[...household].reduce((n,ch)=>n+(ch.codePointAt(0)>255?2:1),0)>10;
 const child=profile.nickname||'未设置昵称';
 const demoMode=profile.demo!==false;
 const role=({admin:'管理员',editor:'编辑成员',viewer:'查看成员'})[account?.role];
 const parent=local?'独立模式 · 本机资料':[account?.nickname||account?.email||'当前家长',role].filter(Boolean).join(' · ');
 const avatar=media(childAvatarArtwork(profile.avatarPreset),'m38-avatar');
 const row=([name,href,symbol])=>'<a href="'+href+'">'+settingsMark(symbol)+'<span>'+name+'</span>'+settingsMark('next')+'</a>';
 const group=(name,symbol,kind,rows)=>'<section class="m38-group"><h2 class="'+kind+'">'+settingsMark(symbol)+name+'</h2><div class="m38-rows">'+rows.map(row).join('')+'</div></section>';
 return '<header class="m38-head"><button type="button" class="back" data-action="back" aria-label="返回">'+icon('back')+'</button><h1>设置</h1>'+'<a href="/today" class="m38-brand" aria-label="小鲸成长屋，返回主页">'+img(A+'decorations/m38-wordmark-original.webp','小鲸成长屋','m38-original-wordmark')+(demoMode?'<small>M38</small>':'')+'</a></header>'+
 '<section class="m38-family" aria-label="当前家庭与孩子">'+media('decorations/m38-family-frame-original.webp','m38-scene-shelf')+media('decorations/m38-family-whale-original.webp','m38-scene-toy')+
 '<a class="m38-house" href="/settings/account">'+media('decorations/prop-whale-plush.webp','m38-avatar m38-house-avatar')+'<span><strong'+(wideHouseName?' class="m38-name-wide"':'')+'><span class="m38-house-name">'+tx(household)+'</span>'+settingsMark('home')+'</strong><small>'+tx(local?parent:'家长：'+parent)+'</small></span></a>'+
 '<a class="m38-child" href="/settings/children/home"><span><small>当前孩子</small><strong>'+avatar+tx(child)+'</strong></span></a></section>'+
 group('宝宝与家庭','family','baby',[['宝宝资料','/settings/children/home','identity'],['宝宝形象','/avatar','whale'],['家庭成员','/settings/family','family']])+
  group('使用偏好','heart','prefs',[['偏好与提醒','/settings/preferences','bell'],['隐私与 AI 授权','/settings/privacy','shield']])+
  (local||account?.role==='admin'?aiSettingsHTML()+cdnSettingsHTML():'')+
 group('数据管理','database','data',[...(canExport?[['导出与备份','/settings/data','download'],['照片与模型','/settings/assets','photo']]:[]),['后台任务','/tasks','settings']])+
 '<details class="m38-more"><summary>'+settingsMark('book')+'<span>归档与帮助</span>'+settingsMark('down')+'</summary><div class="m38-rows">'+[['成长收藏箱与归档','/archive','book'],...(canEdit?[['录入草稿','/drafts','draft']]:[]),['家长账号与安全','/settings/account','identity'],['帮助与产品说明','/help','book']].map(row).join('')+'</div></details>'+
 (demoMode?'<small class="m38-caption">M38 · 演示数据</small>':'')+
 '<div class="m38-footer" aria-hidden="true">'+media('decorations/m38-footer-leaves.webp','m38-footer-art')+media('decorations/m38-footer-books.webp','m38-footer-art')+'</div>';
}
function childSettings({id,url,canEdit}){
 const profile=childProfile(one('settings','home'));
 const back='<header class="m39-head"><a href="/settings" aria-label="返回设置">'+icon('back')+'</a><h1>宝宝资料</h1></header>';
 if(url.pathname.endsWith('/new'))return back+blank('当前版本只编辑一个孩子，暂不支持新增。',
  '<p>已有资料仍属于当前宝宝。不要通过更改这份资料来代替新增。</p>'+
  '<div class="m39-limited-actions">'+btn('返回当前宝宝资料','/settings/children/home','primary')+
  btn('了解多宝宝支持状态','/help?article=children#children','tiny')+'</div>');
 if(id!=='home'&&id!==profile.id)return back+note('没有找到这个孩子。');
 const editable=canEdit?'':' disabled',nativeMonth=canEdit&&setupNativeMonth();
 const photo=media(childAvatarArtwork(profile.avatarPreset),'m39-avatar');
 const sorted=[...profile.history].sort((a,b)=>b.date.localeCompare(a.date));
 const perDay=new Map(),positionByDay=new Map();
 for(const row of sorted)perDay.set(row.date,(perDay.get(row.date)||0)+1);
 const measurementHistoryRow=row=>{
  const order=(positionByDay.get(row.date)||0)+1;
  positionByDay.set(row.date,order);
  const known=isoDate(row.date),duplicate=known&&perDay.get(row.date)>1;
  const date=known?'<time datetime="'+tx(row.date)+'">'+tx(readingDateText(row.date))+'</time>':'<span>日期未知</span>';
  const ordinal=duplicate?'<small>同日记录 '+order+'</small>':'';
  const title='更正 '+(known?row.date:'日期未知')+(duplicate?' 的第 '+order+' 条测量':' 的测量');
  return '<div class="m39-history-row"><div class="m39-history-head"><span class="m39-history-date">'+date+ordinal+'</span><button type="button" class="btn tiny m39-revise" data-action="m39-revise" data-value="'+tx(row.id)+'" aria-label="'+tx(title)+'">更正</button></div><div class="m39-values">'+dimensions(row)+'</div></div>';
 };
 const last=sorted[0]||profile,knownLast=isoDate(last.date);
 const heading=knownLast?'最近测量 · <time datetime="'+tx(last.date)+'">'+tx(readingDateText(last.date))+'</time>':profile.height||profile.weight?'初始数据 · 未记录日期':'最近测量';
 const ruler='<svg class="m39-ruler" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 17 14-14a1 1 0 0 1 1.4 0l3.6 3.6a1 1 0 0 1 0 1.4L8 22a1 1 0 0 1-1.4 0L3 18.4a1 1 0 0 1 0-1.4ZM6 14l2 2m1-5 2 2m1-5 2 2m1-5 2 2"/></svg>';
 const dimensions=(row,mode)=>measurementKeys.map((k,i)=>{
  if(mode==='top'&&i>=2||mode==='more'&&i<2)return '';
  const entry=mode?(sorted.find(m=>m[k]!=null&&m[k]!=='')||profile):row;
  if(entry?.[k]==null||entry[k]==='')return '';
  const stamp=mode&&last.date&&entry.date!==last.date?(isoDate(entry.date)?'<time datetime="'+tx(entry.date)+'">'+tx(readingDateText(entry.date))+'</time>':'<small>日期未知</small>'):'';
  const artwork=mode==='top'?media('decorations/m39-measure-'+k+'-original.webp','m39-stat-art'):'';
  return '<span class="measure-'+k+'">'+artwork+'<span class="m39-value-copy"><small>'+childDimensions[i][0]+'</small><strong>'+tx(entry[k])+'</strong> '+childDimensions[i][1]+stamp+'</span></span>';
 }).join('');
 const host=' data-child="'+tx(profile.id)+'" data-revision="'+profile.revision+'"';
 return back+'<form id="m39-profile" data-form="m39-profile"'+host+'>'+
 '<div class="m39-art">'+media('decorations/prop-oak-plank-thumb.webp','m39-board')+media('decorations/prop-pothos-thumb.webp','m39-plant')+media('decorations/m40-avatar-shelf-original.webp','m39-shelf')+media('decorations/m34-whale-frame-original.webp','m39-book')+media('decorations/m33-timeline-books-original.webp','m39-left-books')+media('decorations/m33-timeline-whale-original.webp','m39-left-whale')+photo+
 (canEdit?'<details class="m39-avatar-edit"><summary>更换头像 '+icon('chevron-right')+'</summary><label>预设头像 <select name="avatarPreset">'+[['','默认小鲸'],['whale','小鲸玩偶'],['toddler','卡通宝宝']].map(([value,label])=>'<option value="'+value+'"'+(profile.avatarPreset===value?' selected':'')+'>'+label+'</option>').join('')+'</select></label></details>':'')+'</div>'+
 '<div class="m39-fields"><label><span class="m39-field-label">'+settingsMark('identity')+'昵称</span><input required name="nickname" maxlength="24" value="'+tx(profile.nickname)+'"'+editable+'></label>'+
 (canEdit?'<label><span class="m39-field-label">'+detailMark('calendar')+'出生月份</span>'+
  (nativeMonth?'<span class="m39-period-picker"><span data-m39-birth aria-hidden="true">'+tx(displaySetupMonth(profile.birth))+'</span>'+icon('chevron-down')+'<input required type="month" name="birth" aria-label="出生月份" max="'+day().slice(0,7)+'" value="'+tx(profile.birth)+'"></span>':
   '<input required type="text" name="birth" pattern="(?:19|20|21)[0-9]{2}-(0[1-9]|1[0-2])" maxlength="7" placeholder="YYYY-MM" aria-describedby="m39-birth-format" value="'+tx(profile.birth)+'">')+
  '</label><small id="m39-birth-format"'+(nativeMonth?'':' role="status" data-m39-birth-help="无需精确生日。格式：年-月，例如 2024-06"')+'>无需精确生日'+(nativeMonth?'':'。格式：年-月，例如 2024-06')+'</small>':'<small>出生月份和测量记录不向只读成员展示。</small>')+'</div></form>'+
 (canEdit?'<section class="m39-measure"><h2>'+ruler+'<span>'+heading+'</span></h2><div class="m39-values">'+(dimensions(last,'top')||'<p>还没有身高、体重数据。</p>')+'</div><p class="m39-optional">测量自愿填写，不会覆盖已启用的模型。</p>'+
 '<details id="m39-add"><summary>'+icon('add')+'新增测量</summary><form data-form="m39-measure"'+host+'><label>测量日期'+childMeasurementDateField(day())+'</label>'+
 measurementKeys.map((k,i)=>'<label>'+childDimensions[i].join('（')+'）<input name="'+k+'" inputmode="decimal" placeholder="选填"></label>').join('')+
 '<button class="btn primary" type="submit">保存测量</button></form></details></section>'+
 '<details class="m39-fold"><summary>'+icon('compare')+'肩宽等更多尺寸'+icon('chevron-down')+'</summary><div class="m39-values">'+(dimensions(last,'more')||'<p>暂未填写，可在新增测量中补充。</p>')+'</div></details>'+
 '<details id="m39-history" class="m39-fold"><summary>'+icon('book-open')+'查看测量历史（'+sorted.length+'）'+icon('chevron-down')+'</summary>'+
 (sorted.map(measurementHistoryRow).join('')||'<p>还没有带日期的测量记录。</p>')+'</details>':'')+
 '<a class="m39-model" href="/avatar">'+icon('stage')+'<span>宝宝形象与 3D 模型<small>测量更新不会覆盖旧模型</small></span>'+icon('chevron-right')+'</a>'+
 (canEdit?'<button form="m39-profile" class="btn primary m39-save" type="submit"><span aria-hidden="true">✓</span> 保存资料</button>':'');
}
function avatarSettings({url,canEdit,canExport=false}){
 const q=url.searchParams,id=childProfile(one('settings','home')).id,wanted=q.get('versionId');
 const fromAssets=canExport?avatarAssetBack(q):'';
 const back=fromAssets||'/settings';
 const versionHref='/avatar?'+new URLSearchParams({mode:'view',versionId:baseRevision,...(fromAssets?{assetFrom:fromAssets}:{})});
 const mismatchChild=q.has('childId')&&q.get('childId')!==id;
 const mismatchVersion=wanted&&wanted!==baseRevision;
 const header='<header class="m40-head">'+media('brand/wordmark-zh-light.svg','m40-brand')+media('decorations/m40-avatar-shelf-original.webp','m40-shelf-original')+'<a href="'+tx(back)+'" aria-label="'+(fromAssets?'返回照片与模型资产':'返回设置')+'">'+icon('back')+'</a><h1>宝宝形象</h1></header>';
 if(mismatchChild)return header+note('找不到当前小屋的这个孩子。');
 const samples=['cardigan','floral-skirt','mary-jane'].map(template=>({base:baseRevision,template}));
 const status=mismatchVersion?'找不到此版本，当前默认模型没有变化。':'适配检查使用项目内置版型，仅作示意。';
 return header+
 '<section class="m40-hero"><div class="m40-hero-title"><h2>通用卡通角色</h2><span>当前使用</span></div>'+
 (mismatchVersion?note(status):stageControls(samples,{mode:'avatar',illustration:true}))+'</section>'+
 '<section class="m40-versions"><h2>版本选择</h2><a href="'+tx(versionHref)+'"><strong>当前通用角色</strong><small>'+tx(baseRevision)+'</small><span>当前</span></a><p>本版使用这个固定底模，不新增或导入自定义宝宝模型。</p></section>'+
 '<details class="m40-fold"><summary>'+icon('settings')+'<span>发型与肤色<small>当前内置角色的外观固定</small></span>'+icon('chevron-down')+'</summary><p>暂不提供发型和肤色修改，不会影响现有衣物的模型版本。</p></details>'+
 '<details class="m40-fold"><summary>'+icon('camera')+'<span>参考照片个性化<small>需单独授权</small></span>'+icon('chevron-down')+'</summary><p>这项功能尚未开放，不会读取或上传孩子的照片。</p></details>'+
 '<div class="m40-status">'+tx(status)+'</div><div class="m40-warning">更新体型后，衣物需重新适配。</div>'+
 btn('去试穿查看当前版本','/try-on?avatarVersionId='+encodeURIComponent(baseRevision),'primary m40-use');
}
const archiveTypes=[['','全部'],['garments','衣物'],['books','图书']];
const archiveReasons=[['','全部原因'],['small','偏小归档'],['gifted','已送人'],['sold','已出售'],['returned','已退货'],['ordinary','已归档']];
const archiveValue=(row,kind)=>kind==='garments'&&garmentDisposition(row)||(['gifted','已送出','已送人','送出'].includes(row.archiveReason)?'gifted':['sold','已出售','出售'].includes(row.archiveReason)?'sold':row.fit==='偏小'?'small':'ordinary');
const archiveReason=(row,kind)=>archiveReasons.find(([key])=>key===archiveValue(row,kind))[1];
const archiveRowId=(kind,id)=>'archive-'+kind+'-'+encodeURIComponent(id);
function archiveBookMatches(row,term){
 const code=isbnKey(term);
 if(code)return isbnKey(row.isbn)===code;
 const text=term.toLowerCase();
 return [row.name,row.size,row.category,row.author,row.position].some(value=>String(value||'').toLowerCase().includes(text));
}
const archiveMatches=(row,kind,type,reason,term,textileMatch)=>row&&(row.archived||kind==='garments'&&garmentDisposition(row))&&(!type||kind===type)&&(!reason||archiveValue(row,kind)===reason)&&(!term||(kind==='garments'?(textileMatch||garmentSearchMatcher(term))(row):archiveBookMatches(row,term)));
const archiveWardrobeOptions={
 category:categories,season:seasons,fit:fitStates,care:careStates,sort:garmentSort.map(([key])=>key),
 bay:wardrobeBays.map(row=>row.id),wearable:['1']
};
function packArchiveWardrobe(input){
 const values=new URLSearchParams(wardrobeURL('/wardrobe',input).split('?')[1]);
 const safe=new URLSearchParams({v:'1'});
 for(const key of [...garmentFilters,'bay','wearable']){
  if(input.getAll(key).length!==1)continue;
  const value=values.get(key)?.trim()||'';
  if(key==='q'||key==='size'){
   if(value.length<=(key==='q'?140:120)&&value&&!/[\u0000-\u001f\u007f]/.test(value))safe.set(key,value);
  }else if(archiveWardrobeOptions[key]?.includes(value))safe.set(key,value);
 }
 return safe.toString();
}
function archiveWardrobeScope(p){
 const tokens=p.getAll('wardrobeScope'),token=tokens[0];
 if(tokens.length!==1||!token||token.length>2500)return '';
 const input=new URLSearchParams(token);
 return packArchiveWardrobe(input)===token?token:'';
}
function archiveBookManagementScope(params){
 const tokens=params.getAll('bookManagementArchive');
 if(params.has('wardrobeScope')||tokens.length!==1||tokens[0].length>3000)return null;
 const raw=new URLSearchParams(tokens[0]),bookId=raw.get('bookId'),values=raw.get('filters');
 if(!/^[-A-Za-z0-9_]{1,100}$/.test(bookId||'')||values===null||
    new URLSearchParams({bookId,filters:values}).toString()!==tokens[0])return null;
 const filters=bookManagementCheckParams(new URLSearchParams({fromBookManagement:values}));
 return filters&&filters.toString()===values?{token:tokens[0],filters,bookId}:null;
}
function archiveBackToBookManagement(scope){
 const all=[...list('books'),...list('books',{archive:true})];
 const {rows}=groupBookRows(managedBookQuery(all,scope.filters).matches,all);
 const index=rows.findIndex(book=>book.id===scope.bookId&&book.archived),target=rows[index];
 const page=target?Math.floor(index/6)+1:bookPage(rows,scope.filters).page;
 return booksURL('/books',scope.filters,{page:page>1?page:''})+(target?'#'+bookRowId(target.id):'');
}
function archiveFilters(p){
 const q=new URLSearchParams(),type=p.get('type'),reason=p.get('reason');
 if(archiveTypes.some(([k])=>k&&k===type))q.set('type',type);
 if(archiveReasons.some(([k])=>k&&k===reason))q.set('reason',reason);
 const term=(p.get('q')||'').trim().slice(0,60);if(term)q.set('q',term);
 const origin=archiveWardrobeScope(p);if(origin)q.set('wardrobeScope',origin);
 const books=archiveBookManagementScope(p);if(books)q.set('bookManagementArchive',books.token);
 return q;
}
function archiveBack(p,row,kind){
 const q=archiveFilters(p);
 const anchor=archiveMatches(row,kind,q.get('type'),q.get('reason'),q.get('q')||'')?'#'+archiveRowId(kind,row.id):'';
 return '/archive'+(q.size?'?'+q:'')+anchor;
}
function archiveLinkedSetMemberBack(q,book,canEdit){
 const values=q.getAll('archiveSetLink');
 if(q.size!==1||values.length!==1||!values[0]||values[0].length>4500||!book||book.deleted)return '';
 const source=new URLSearchParams(values[0]),id=source.get('setId')||'',via=source.get('via');
 if(new Set(source.keys()).size!==source.size||!/^[A-Za-z0-9_-]{1,100}$/.test(id)||book.id===id)return '';
 source.delete('setId');source.delete('via');
 const set=historicalBook(id);
 if(!set?.archived||set.format!=='set'||!Array.isArray(set.members)||set.members.filter(m=>m?.bookId===book.id).length!==1)return '';
 let out;
 if(via==='purchase'&&canEdit){
  const origin=purchaseInventoryContext({searchParams:source},'books',id);
  if(!origin)return '';
  out=new URL(origin.href,'https://local.invalid').searchParams;
  out.set('fromPurchaseItem',origin.id);
 }else if(via==='wishlist'&&wishlistBookReturn(source,set)){
  out=source;
 }else return '';
 return '/book-sets/'+encodeURIComponent(id)+'?'+out+'#'+setMemberRowId(book.id);
}
function archiveSetMemberBack(p,book){
 const values=p.getAll('archiveSetScope');
 if(!values.length)return '';
 if(values.length!==1||values[0].length>6500)return '/archive';
 const scope=new URLSearchParams(values[0]),keys=[...scope.keys()];
 if(keys.some(k=>!['setId','type','reason','q','bookManagementArchive'].includes(k))||keys.length!==new Set(keys).size||
    values[0].length>1024&&!scope.has('bookManagementArchive'))return '/archive';
 const filters=archiveFilters(scope),setId=scope.get('setId');
 const set=/^[a-zA-Z0-9_-]{1,100}$/.test(setId||'')?historicalBook(setId):null;
 const matchingFilters=[...scope].every(([k,v])=>k==='setId'||(filters.get(k)||'')===v);
 if(!matchingFilters||!book||book.id===setId||!set?.archived||set.format!=='set'||!Array.isArray(set.members)||!set.members.some(m=>m?.bookId===book.id)||
    !archiveMatches(set,'books',filters.get('type'),filters.get('reason'),filters.get('q')||''))return archiveBack(filters);
 const origin=new URLSearchParams({from:'archive'});for(const [k,v] of filters)origin.set(k,v);
 return '/book-sets/'+encodeURIComponent(setId)+'?'+origin+'#'+setMemberRowId(book.id);
}
function archiveReadingReturn(value,book){
 if(!value||value.length>6500||!book?.archived||book.format==='set')return '';
 const q=new URLSearchParams(value),keys=[...q.keys()];
 if(keys.some(k=>!['bookId','type','reason','q','bookManagementArchive'].includes(k))||keys.length!==new Set(keys).size||
    q.get('bookId')!==book.id||q.has('bookManagementArchive')&&!archiveBookManagementScope(q))return '';
 const type=q.get('type'),reason=q.get('reason'),term=q.get('q')||'';
 if(type&&type!=='books'||reason&&!archiveReasons.some(([key])=>key===reason)||term!==term.trim().slice(0,60)||
    !archiveMatches(book,'books',type,reason,term))return '';
 return archiveBack(q,book,'books');
}
export function archiveWearContext(params,id,canReviewReceipt=false){
 const tokens=params.getAll('archiveScope'),garmentId=params.get('garmentId');
 if(tokens.length!==1||tokens[0].length>3600||params.getAll('garmentId').length!==1||
    params.has('outfitId')||!/^[-A-Za-z0-9_]{1,100}$/.test(garmentId||''))return {};
 const token=tokens[0],scope=new URLSearchParams(token),filters=archiveFilters(scope);
 if(scope.has('receiptScope')){
  const receipt=scope.get('receiptScope'),rear=scope.get('side')==='back';
  const canonical=new URLSearchParams({garmentId,receiptScope:receipt,...(rear?{side:'back'}:{})});
  if(!canReviewReceipt||!receipt||String(canonical)!==token)return {};
  const garment=list('garments',{archive:true}).find(row=>row.id===garmentId),wear=id&&one('wear',id);
  if(!garment||wear&&!wear.garmentIds?.includes(garmentId))return {};
  const origin=purchaseInventoryContext({searchParams:new URLSearchParams(receipt)},'garments',garmentId);
  if(!origin)return {};
  const back=new URL(origin.href,'https://local.invalid').searchParams;
  back.set('fromPurchaseItem',origin.id);if(rear)back.set('side','back');
  return {token,returnPath:'/wardrobe/items/'+encodeURIComponent(garmentId)+'?'+back,label:'返回归档衣物'};
 }
 const canonical=new URLSearchParams({garmentId,...Object.fromEntries(filters)}).toString();
 if(canonical!==token)return {};
 const g=one('garments',garmentId)||list('garments',{archive:true}).find(r=>r.id===garmentId);
 const wear=id&&one('wear',id);
 if(!g||wear&&!wear.garmentIds?.includes(garmentId))return {};
 if(!archiveMatches(g,'garments',filters.get('type'),filters.get('reason'),filters.get('q')||''))return {};
 return {token,returnPath:archiveBack(filters,g,'garments')};
}
function archive({canEdit,url}){
 const p=url.searchParams,type=archiveTypes.some(([k])=>k===p.get('type'))?p.get('type'):'',reason=archiveReasons.some(([k])=>k===p.get('reason'))?p.get('reason'):'';
 const term=(p.get('q')||'').trim().slice(0,60);
 const all=['garments','books'].flatMap(kind=>[
  ...list(kind,{archive:true}),...(kind==='garments'?list(kind).filter(garmentDisposition):[])
 ].map(row=>({kind,row})));
 const textileMatch=garmentSearchMatcher(term);
 const available=all.filter(({kind,row})=>archiveMatches(row,kind,type,reason,term,textileMatch));
 const archiveNames=archiveBookNames(available.filter(({kind})=>kind==='books').map(({row})=>row));
 const retainedPurchases=new Set((canEdit?list('purchases'):[]).flatMap(p=>purchaseLines(p).filter(line=>line?.kind&&line.id).map(line=>line.kind+':'+line.id)));
 const filter=(key,value)=>{const q=new URLSearchParams(p);value?q.set(key,value):q.delete(key);return archiveBack(q);};
 const wardrobeScope=archiveWardrobeScope(p),bookManagement=archiveBookManagementScope(p);
 const smallItems=wardrobeURL('/wardrobe/items',new URLSearchParams(wardrobeScope),{fit:'偏小',wearable:'',page:'',batch:''});
 const keepType=type&&all.some(item=>item.kind===type)?type:'';
 const cleared=archiveFilters(p);cleared.delete('reason');cleared.delete('q');
 if(!keepType)cleared.delete('type');
 const clearArchive=archiveBack(cleared);
 const headerBack=wardrobeScope?wardrobeURL('/wardrobe',new URLSearchParams(wardrobeScope)):bookManagement?archiveBackToBookManagement(bookManagement):'/settings';
 const backLabel=wardrobeScope?'返回衣柜':bookManagement?'返回图书管理':'返回设置';
 const rowURL=(kind,r)=>{const q=new URLSearchParams({from:'archive'});if(type)q.set('type',type);if(reason)q.set('reason',reason);if(term)q.set('q',term);if(wardrobeScope&&kind==='garments')q.set('wardrobeScope',wardrobeScope);if(bookManagement&&kind==='books')q.set('bookManagementArchive',bookManagement.token);return (kind==='garments'?'/wardrobe/items/':r.format==='set'?'/book-sets/':'/books/')+encodeURIComponent(r.id)+'?'+q;};
 const head='<header class="m48-head"><a href="'+tx(headerBack)+'" aria-label="'+backLabel+'">'+icon('back')+'</a><h1>成长收藏箱</h1>'+img(A+'decorations/m48-archive-wordmark-original.webp','小鲸成长屋','m48-brand')+
  '<button type="button" class="m48-search-toggle" data-action="m48-search-toggle" aria-label="搜索收藏箱" aria-controls="m48-search" aria-expanded="'+Boolean(term)+'">'+icon('search')+'</button></header>';
 const items=available.map(({kind,row:r})=>{
  const cloth=kind==='garments',count=cloth?list('wear').filter(w=>(w.garmentIds||[]).includes(r.id)).length:list('reading').filter(w=>w.bookId===r.id).length;
  const bookId=r.id,archiveScope=archiveFilters(p);
  archiveScope.delete('wardrobeScope');
  archiveScope.set('bookId',bookId);
  const memories=cloth?btn('查看回忆',wearPath({garment:r.id,archiveScope:new URLSearchParams({garmentId:r.id,...Object.fromEntries(archiveFilters(p))}).toString()}),'tiny'):
   r.format==='set'?btn('查看册目',rowURL(kind,r),'tiny'):btn('查看回忆','/reading-logs?'+new URLSearchParams({bookId,archiveScope}),'tiny');
  const hint=cloth?'':archiveBookCopyHint(r,archiveNames);
  const anchor=archiveRowId(kind,r.id),reviewFit=canEdit&&cloth&&r.archived&&(!r.lifecycle||r.lifecycle==='在用')&&archiveValue(r,kind)==='small';
  const rowMenu=canEdit&&r.archived&&!reviewFit?'<details class="m48-row-menu" name="m48-row-menu"><summary aria-label="'+tx('管理归档：'+r.name)+'"><svg aria-hidden="true" width="20" height="12" viewBox="0 0 20 12" fill="currentColor"><circle cx="3" cy="6" r="1.6"/><circle cx="10" cy="6" r="1.6"/><circle cx="17" cy="6" r="1.6"/></svg></summary><div class="m48-row-tools">'+
   btn('查看详情',rowURL(kind,r),'tiny')+control(cloth&&r.lifecycle&&r.lifecycle!=='在用'?'解除归档':'恢复使用','m48-review',kind+':'+r.id,'tiny')+'</div></details>':'';
  const restorePanel=reviewFit?'<aside class="m48-fit-review"><p><span aria-hidden="true">ⓘ</span>恢复前请重新确认尺码和洗护状态。</p><div>'+
   control('恢复使用','m48-review',kind+':'+r.id,'tiny primary')+btn('查看详情',rowURL(kind,r),'tiny m48-fit-detail')+'</div></aside>':'';
  return '<article class="m48-row'+(url.hash==='#'+anchor?' m48-returned':'')+'" id="'+tx(anchor)+'">'+(img(r.photo,'','m48-thumb')||'<span class="m48-thumb">'+icon(cloth?'nav-wardrobe-outline':'book-open')+'</span>')+
   '<div class="m48-item-body"><a class="m48-item-title" href="'+tx(rowURL(kind,r))+'"'+(hint?' aria-label="'+tx(r.name+'，'+hint)+'"':'')+'>'+tx(r.name)+'</a><span class="m48-tag" data-disposition="'+archiveValue(r,kind)+'">'+archiveReason(r,kind)+'</span>'+rowMenu+
   (hint?'<small class="m48-copy-hint">'+tx(hint)+'</small>':'')+
   '<small>'+tx([r.category,r.size].filter(Boolean).join(' · '))+'</small>'+
   (r.archived&&isoDate(r.archivedOn)?'<small class="m48-archive-day">归档于 <time datetime="'+tx(r.archivedOn)+'">'+tx(r.archivedOn)+'</time></small>':'')+
   '<small>'+(count?(cloth?'曾穿着 ':'共读 ')+count+' 次':'历史记录继续保留')+'</small>'+
   (retainedPurchases.has(kind+':'+r.id)?'<small class="m48-purchase-retained">'+icon('observation')+'已保留购买记录</small>':'')+
   '<div class="m48-actions">'+memories+
   (canEdit&&!reviewFit&&!r.archived?btn('核对去向',rowURL(kind,r),'tiny primary'):'')+'</div></div>'+restorePanel+'</article>';
 }).join('');
 return (type==='garments'?'<div class="m48-clothing-mast">':'')+head+'<section class="m48-hero">'+media('decorations/m48-archive-chest-original.webp','m48-chest')+
 (type==='garments'?'<h2 class="m48-wardrobe-title">小小衣服，<br>装着长大的回忆。</h2>':'<h2>把用过的好物留在回忆里</h2>')+
 '<p>'+all.length+' 件历史物品 · 账本与使用记录保留</p></section>'+(type==='garments'?'</div>':'')+
 '<form class="m48-search" id="m48-search" action="/archive" method="GET"'+(term?'':' hidden')+'>'+(type?'<input type="hidden" name="type" value="'+type+'">':'')+(reason?'<input type="hidden" name="reason" value="'+reason+'">':'')+(wardrobeScope?'<input type="hidden" name="wardrobeScope" value="'+tx(wardrobeScope)+'">':'')+(bookManagement?'<input type="hidden" name="bookManagementArchive" value="'+tx(bookManagement.token)+'">':'')+'<input type="search" name="q" aria-label="搜索收藏箱" placeholder="'+(type==='books'?'书名、ISBN 或原位置':'搜索收藏箱')+'" maxlength="60" value="'+tx(term)+'"><button type="submit" class="btn tiny">搜索</button>'+(term?btn('清除',filter('q',''),'tiny m48-clear-search'):'')+'</form>'+
 '<div class="m48-tabs" aria-label="归档类型">'+archiveTypes.map(([k,n])=>'<a class="'+(type===k?'on':'')+'" '+(type===k?'aria-current="page"':'')+' href="'+tx(filter('type',k))+'">'+n+'</a>').join('')+'</div>'+
 '<div class="m48-reasons" aria-label="归档原因">'+archiveReasons.map(([k,n])=>'<a class="'+(reason===k?'on':'')+'" href="'+tx(filter('reason',k))+'">'+n+'</a>').join('')+'</div>'+
 (items||blank(all.length?'这个筛选下还没有归档物品':'收藏箱还没有归档物品',
  all.length&&(type||reason||term)?btn(keepType?'查看该类型的全部归档':'查看全部归档',clearArchive,'m48-clear-empty'):''))+
 '<p class="m48-foot">归档不是删除。偏小但未归档的衣物仍在衣柜。'+btn('查看偏小衣物',smallItems,'tiny m48-small-items')+'</p>';
}
function unavailable({url,startup=false,errorKind,settingsIdentity,sourceAllowed}){
 const kind=errorKind||(startup||url?.pathname==='/offline'?'offline':url?.pathname==='/forbidden'?'forbidden':'missing');
 const candidates=url?.searchParams.getAll('returnTo')||[],requested=candidates.length===1?candidates[0]:'';
 let source='';
 if(!(startup&&kind==='offline')&&requested.startsWith('/')&&!requested.startsWith('//')&&!/[\\\u0000-\u001f]/.test(requested))try{
  const to=new URL(requested,url.origin);
  if(to.origin===url.origin&&sourceAllowed?.(to))source=to.pathname+to.search+to.hash;
 }catch{}
 const localForbidden=kind==='forbidden'&&settingsIdentity?.mode==='local';
 const noOfflineSource=kind==='offline'&&!startup&&url?.pathname==='/offline'&&!source;
 const data={
  missing:['这个页面暂时找不到了。','内容可能已移走，或链接已经失效。','404'],
  forbidden:['现在无法访问','此页面仅向家庭管理员开放。'+(localForbidden?'本机模式不能切换邮箱账号。你可以返回今日小屋或查看帮助。':'你可以请家庭管理员核对权限，或换一个家长账号。'),'ui-state-empty-tasks.svg'],
  offline:['暂时连不上小屋','先检查网络。'+(noOfflineSource?'没有可恢复的原页面地址，重试会打开今日小屋。':'重试会回到原页面。')+'已经保存在小屋里的草稿不会因此被清空。','ui-state-empty-tasks.svg'],
  render:['这个页面暂时打不开','小屋已连上，但打开这页时出了问题。重试会留在原页面；已保存的记录不会因此被清空。','ui-state-empty-tasks.svg']
 }[kind];
 return '<header class="m51-head m51-head-reference"><a href="/today" aria-label="回到今日小屋">'+icon('back')+'</a><b>小鲸成长屋</b></header>'+
 '<section class="m51-hero'+(kind==='missing'?' m51-hero-reference':'')+'">'+(kind==='missing'?'<div class="m51-art m51-art-reference" aria-hidden="true"><img alt="" src="/assets/decorations/m51-missing-original.webp" width="744" height="445"></div>':'<div class="m51-art" aria-hidden="true">'+media('decorations/prop-whale-plush.webp','m51-whale')+media('decorations/prop-pothos-thumb.webp','m51-plant')+'<div class="m51-door"><b>'+(kind==='forbidden'?'403':kind==='render'?'异常':'离线')+'</b></div></div>')+'<h1>'+data[0]+'</h1><p>'+data[1]+'</p></section>'+
 '<div class="m51-actions">'+(['offline','render'].includes(kind)?(kind==='offline'&&source?'<a class="btn primary" data-native href="'+tx(source)+'">返回原页面重试</a>':control(noOfflineSource?'重试打开小屋':'重新加载','m51-retry',noOfflineSource?'today':'','primary')):
 kind==='forbidden'?(localForbidden?btn('回到今日小屋','/today','primary'):settingsIdentity?.mode==='mail'&&settingsIdentity.account?control('切换家长账号','family-switch',source,'primary'):btn('登录家长账号','/auth/login'+(source?'?returnTo='+encodeURIComponent(source):''),'primary')):
 btn('回到今日小屋','/today','primary'))+(source&&kind!=='offline'?btn('返回上一页',source,kind==='missing'?'m51-return-reference':''):'')+
 (kind!=='missing'&&!localForbidden?btn('回到今日小屋','/today',''):'')+'</div>'+btn(kind==='missing'?media('decorations/m51-help-book-original.webp','m51-help-book')+'<span>需要帮助？查看使用说明</span>'+arrow:icon('book-open')+'需要帮助？查看使用说明','/help','m51-help'+(kind==='missing'?' m51-help-reference':''));
}
function fallback({page}){
 if(!page||page.id==='M51')return unavailable({url:new URL('/not-found',location.origin)});
 return heading(tx(page.name))+note('此页面已按规格登记，功能尚未接入。')+
 card(`<h2>待实现功能</h2><ul>${page.features.map(f=>`<li>${tx(f)}</li>`).join('')}</ul></div>`)+btn('回今日小屋','/today','primary');
}
const backfillRowAnchor=(kind,id)=>['purchases','books','garments'].includes(kind)&&typeof id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(id)?'m37-'+(kind==='purchases'?'purchase':kind)+'-'+id:'';
function backfillViewQueue(q){
 const cat=ledgerCategories.includes(q.get('category'))?q.get('category'):'';
 const [purchases,books,garments]=['purchases','books','garments'].map(k=>[...list(k),...list(k,{archive:true})]);
 const queue=backfillQueues(purchases,books,garments,cat);
 const dateOnly=q.getAll('queue').length===1&&q.get('queue')==='paid-dates';
 return {cat,dateOnly,...(dateOnly?{price:[],missing:[],date:queue.date.filter(({p})=>!p.gift&&isCents(p.amount)&&p.amount>0)}:queue)};
}
function backfillInventoryParams(u){
 return backfillInventoryOriginParams(u.searchParams);
}
function backfillInventoryReturn(u,kind,id){
 const q=backfillInventoryParams(u);
 if(!q)return '';
 const requested=q.get('backfillRow'),{price,date,missing}=backfillViewQueue(q);
 const match=[...price,...date,...missing].find(r=>r.item?.id===id&&(r.line?.kind||r.kind)===kind&&
  backfillRowAnchor(r.p?'purchases':r.kind,(r.p||r.item).id)===requested);
 // A record that was filled in the meantime no longer has a row to scroll to.
 return backfillPurchaseBack(u)+(match?'#'+requested:'');
}
function missingPrices({url:u,canEdit}){
 const q=u.searchParams,{cat,dateOnly,price,date,missing}=backfillViewQueue(q);
 const open=(kind,id)=>kind==='garments'?'/wardrobe/items/'+encodeURIComponent(id):'/books/'+encodeURIComponent(id);
 const contextQ=new URLSearchParams(q);
 for(const k of ['fromLedger','from','to','q','type','queue'])contextQ.delete(k);
 const ledgerBack=transactionReturn(u),ledgerFilter=ledgerBack?transactionQuery(q):null;
 const ledgerLimits=ledgerFilter?[
  ledgerFilter.invalid||ledgerFilter.from||ledgerFilter.to?'日期':'',
  ledgerFilter.q?'搜索词':'',
  ledgerFilter.type!=='all'?'流水类型':''
 ].filter(Boolean):[];
 const widerQueue=ledgerLimits.length>0;
 const back=ledgerBack||'/spending'+(contextQ.size?'?'+contextQ:'');
 const head='<header class="m37-head"><a class="btn m37-back" aria-label="返回账本" href="'+tx(back)+'">'+icon('back')+'</a>'+
  media('brand/wordmark-zh-light.svg','m37-brand')+'<h1>'+(dateOnly?'补购买日期':'补充价格')+'</h1><div class="m37-shelf" aria-hidden="true">'+
  media('backgrounds/m37-header-original.webp','m37-shelf-original')+'</div></header>';
 const amountTitle=({p,item})=>p?.name||item?.name||'未命名物品';
 const amountPosition=({p,item})=>item&&!item.archived&&!item.deleted&&(!p||purchaseLines(p).length===1)&&typeof item.position==='string'?item.position.trim():'';
 const amountGroups=new Map();
 for(const entry of [...price,...date,...missing]){
  const key=normText(amountTitle(entry)),group=amountGroups.get(key)||[];
  group.push(entry);amountGroups.set(key,group);
 }
 const row=(entry,i)=>{
  const {p,line,item,kind,wholeSet}=entry;
  const localKind=p?'purchases':kind,id=(p||item).id,identity=localKind+':'+id;
  const title=amountTitle(entry),same=amountGroups.get(normText(title)),pos=amountPosition(entry);
  const hint=same.length<2?'':pos&&same.filter(other=>normText(amountPosition(other))===normText(pos)).length===1?
   '现位置：'+pos:'同名记录 '+(same.indexOf(entry)+1);
  const accessibleTitle=title+(hint?'，'+hint:'');
  const physicalKind=line?.kind||kind;
  const anchor=backfillRowAnchor(localKind,id),itemPath=wholeSet?'/book-sets/'+encodeURIComponent(item.id):item?open(physicalKind,item.id):'';
  const detail=itemPath&&!item.archived&&!item.deleted?itemPath+(anchor?'?'+new URLSearchParams([...backfillOriginParams(q),['backfillRow',anchor]]):''):
   p?backfillPurchaseURL(p.id,q):itemPath;
  const set=wholeSet||item?.format==='set',isPrice=!p||priceGap(p),d=!p||dateGap(p);
  const art=img(item?.photo||p?.photo,'','m37-thumb')||'<div class="m37-thumb m37-fallback">'+icon((p?.category||purchaseKinds[physicalKind])==='图书'?(set?'book-set':'book-closed'):'nav-wardrobe-outline')+'</div>';
  const editor=canEdit?'<label class="m37-pick-target"><input type="checkbox" data-m37-pick aria-label="'+tx('选择 '+accessibleTitle)+'"'+(i||widerQueue||dateOnly||hint?'':' checked')+'></label>':'';
  const pay=isPrice?'<label class="m37-amount"><span>¥</span><input data-m37-amount inputmode="decimal" maxlength="14" autocomplete="off" aria-label="'+tx(accessibleTitle+' 实付金额')+'" placeholder="请输入实付"></label>'+
    '<div class="m37-choices"><button class="btn" type="button" data-action="m37-gift" aria-pressed="false">'+m35Glyph('gift')+'标记礼物</button>'+
    '<button type="button" class="btn" data-action="m37-skip">'+m35Glyph('pause')+'暂不填写</button></div>':'';
  const stats=!isPrice?'<small>'+(p.gift?'礼物':'已实付 '+yuan(p.amount))+' · 只补日期</small>':'';
  const date=d?'<label class="m37-date">购买日期'+(dateOnly?'':' <small>选填</small>')+nativeDatePicker('',{backfillLabel:accessibleTitle+' 购买日期',allowManual:true})+'</label>':'';
  const setEdit=set&&p&&!dateOnly?backfillPurchaseURL(p.id,q).replace(/(\?|$)/,'/edit$1')+'&backfillDirectEdit=1':'';
  const action=setEdit?'<a class="m37-set" href="'+tx(setEdit)+'">'+m35Glyph('box')+'整套购买，进入主记录补充。</a><small class="m37-set-msg">ⓘ 不对套装子册重复收费。</small>':
   !p?'<small class="m37-new-note">尚无购买记录，保存前会确认新建。</small>':'';
  return '<article class="m37-row'+(anchor&&u.hash==='#'+anchor?' m37-returned':'')+'"'+(anchor?' id="'+tx(anchor)+'"':'')+' data-m37-kind="'+localKind+'" data-m37-id="'+tx(id)+'" data-m37-rev="'+recordRevision(p||item)+'" data-m37-key="'+tx(identity)+'">'+
   '<div class="m37-row-art">'+editor+art+'</div><div class="m37-row-body"><div class="m37-row-head"><h2>'+tx(title)+'</h2>'+btn('查看详情 ›',detail,'m37-detail')+'</div>'+
   (hint?'<small class="m37-name-hint">'+tx(hint)+'</small>':'')+stats+action+(canEdit?'<div class="m37-inputs">'+pay+date+'</div>':(isPrice&&!set?'<small>价格待补</small>':''))+'</div></article>';
 };
 const group=(title,rows,start)=>rows.length?'<section class="m37-group">'+(title?'<h2 class="m37-group-title">'+title+' <span>'+rows.length+'</span></h2>':'')+rows.map((r,i)=>row(r,i+start)).join('')+'</section>':'';
 const anything=price.length||date.length||missing.length;
 const scopeNote=dateOnly?'<br><small data-m37-scope>只显示已有实付金额但没有购买日期的'+(cat?cat:'衣物和图书')+'。保存只补日期，不改金额或新建账目。</small>':widerQueue?'<br><small data-m37-scope>这里列出'+(cat?'该分类':'全部分类')+'的待补记录，不沿用流水的'+ledgerLimits.join('、')+'筛选。'+(canEdit?'请勾选要补充的记录。':'')+'</small>':'';
 return head+'<p class="m37-info"><b aria-hidden="true">i</b>'+(scopeNote?'<span>'+(dateOnly?'日期待补的实付只计入累计。':'未知价格不会按 0 元计算。')+scopeNote+'</span>':'未知价格不会按 0 元计算。')+'</p>'+
  '<form data-form="m37" class="m37-form"'+(dateOnly?' data-m37-date-only':'')+' novalidate>'+group('',price,0)+group('购买日期待补',date,price.length)+group('没有购买记录',missing,1)+
  (!anything?blank(dateOnly?'没有待补日期的实付款':'没有待补的价格或购买日期',btn('返回花费账本',back,'tiny m37-empty-back')):'')+
  '<aside class="m37-tail"><span class="m37-tail-note"><b aria-hidden="true">⟳</b> 只更新对应购买记录。</span>'+media('backgrounds/m37-tail-original.webp','m37-tail-art')+'</aside>'+
  '<p data-m37-status class="m37-status" role="status" hidden></p>'+
  (canEdit&&anything?'<button class="btn primary m37-save" type="submit">'+(dateOnly?'保存所选日期':'保存所选价格')+'</button>':!canEdit?'<p class="m37-readonly">当前角色只能查看，不能修改账目。</p>':'')+
  '</form>';
}
export const weatherHelpText='默认不联网，手填天气也能生成穿搭建议。部署者开启逐时天气后，只有你点击查询，才会发送所选城市的粗略中心坐标和日期，不读取定位或小屋资料。缓存预报只供查看；新预报可选带入温度，降雨和保存由你确认，不会自动更改家庭默认城市。';
function helpPage({url,settingsIdentity,appVersion}){
 const q=(url.searchParams.get('q')||'').trim().slice(0,70),article=url.searchParams.get('article')||url.hash.slice(1)||(!q?'photo':'');
 const publicMode=settingsIdentity?.mode==='mail'&&!settingsIdentity.account;
 const privacyOrigin=url.searchParams.getAll('from').length===1&&url.searchParams.get('from')==='privacy'&&
  (settingsIdentity?.mode==='local'||!!settingsIdentity?.account?.home);
 const weatherOrigin=url.searchParams.getAll('from').length===1&&url.searchParams.get('from')==='weather'&&
  (settingsIdentity?.mode==='local'||!!settingsIdentity?.account?.home);
 const weatherPlan=weatherOrigin&&url.searchParams.getAll('plan').length===1&&url.searchParams.get('plan')==='1';
 const helpOrigin=()=>privacyOrigin?{from:'privacy'}:weatherOrigin?{from:'weather',...(weatherPlan?{plan:'1'}:{})}:{};
 const helpPath=key=>{const p=new URLSearchParams(key?{article:key,...helpOrigin()}:helpOrigin());return '/help'+(p.size?'?'+p:'')+(key?'#'+key:'');};
 const rows=[
  ['photo','camera','衣服正反面怎么拍？','衣物正面、背面与洗标分开拍。图书先拍封面，可选补拍版权页、目录或套装外盒，不需要另拍封底。光线均匀，物品铺平，避免拍进孩子、姓名或住址。用带清晰条码的照片，可在本机尝试读取 ISBN 并自行核对，不是自动识别整张封面。买前查重还可尝试在本机读封面文字；字可能认错，须自己核对书名或扫 ISBN。读不到也可手工录入。'],
  ['photo-format','camera','相册里的 HEIC 照片为什么打不开？','小屋支持 20 MB 以内的 JPEG、PNG 和 WebP。如果当前浏览器能原生打开 HEIC 静态照片，小屋会保留 HEIC 原图，并另存 JPEG 预览。浏览器打不开时，可另存 JPEG 或 PNG 再选，也可手动录入。选图失败会保留上一张；点击存草稿、开始核对等提交按钮后，照片才存入小屋。'],
  ['photo-task','camera','图书照片核对会自动录入吗？','不会。选好封面或补充照片后，点「存草稿并核对照片」，照片才保存到小屋并进入本地任务。可以离开，之后从「后台任务」或草稿箱查看。完成后点「继续确认书目」，回同一份草稿核对书名、ISBN 和版本；不会自动入库、记账或把照片发给外部识别服务。只想录入时，也可直接扫 ISBN 或手动输入。'],
  ['label-size','camera','怎么从衣物标签读尺码？','先补拍并保存衣物标签，再在衣物编辑的「照片与图案」里点「本机读尺码」。请对照实物后点选候选，只填写本页尺码，不会自动保存，也不向第三方发送照片。读不清时可重新拍照或手动填写。'],
  ['try-on','stage','3D 试穿说明','试穿只用模板展示外观和搭配，不判断实际合身。模型或设备无法加载时，仍可看二维搭配。内置模型不需要宝宝照片。'],
  ['spending','wallet','套装图书怎么记账？','套装按一笔实际购买记录，子册不重复记账。退款按实际到账日期记录。礼物、待补价格与实付 0 元是不同状态。'],
  ['growth','nav-growth-outline','读完一本书会点亮什么？','共读记录表示接触过的主题，家长观察与动手尝试分别记录，不用一次共读推断孩子掌握了技能。'],
  ['weather','observation','天气预报与手填有什么不同？',weatherHelpText],
  ['install','settings','怎么把小屋放到手机桌面？','iPhone 可在 Safari 的分享菜单选择“添加到主屏幕”；Android 可在 Chrome 菜单寻找“安装应用”或“添加到主屏幕”。名称随系统和浏览器版本而异；没看到入口时，可继续从浏览器打开。添加到主屏幕可能只创建网页快捷方式，有图标不代表应用已安装。图标打开的是同一小屋地址，仍需连到小屋服务；部分浏览器可能要求重新登录。本版不支持离线编辑，也不支持离线重新打开；不会自动开启推送。'],
  ['preview-safety','observation','手机在家庭内网能保存新记录吗？','可以直接用家庭内网的 HTTP 地址打开小屋，创建搭配、保存照片草稿和添加想读记录。请只在可信内网使用。如果没有收到保存确认，先核对原记录，避免重复录入。刷新或更换地址前，请先备份未保存的输入和照片。'],
  ['restore','backup','怎样导出家庭资料？','JSON、CSV 或照片包用于查阅与留存，并不等于整库备份。家庭记录报告保留归档历史，不包含已标记删除的旧记录。未配置自动备份。恢复应由部署管理员在隔离环境核对版本、范围和已删除资料后完成。'],
  ['ledger-export','receipt','怎样只导出当前筛选的账本？','先在花费账本选择日期范围和分类，再点「导出」。下一页只查看同一范围的流水；核对后点「导出 CSV」才会生成流水文件。不会把家长观察、照片或其他小屋记录附在流水里。其他家庭资料由小屋管理员从设置中的「数据导出与备份」另行下载。'],
  ['children','baby','可以新增或切换宝宝吗？','当前版本只记录一个宝宝，暂不支持新增、切换或在宝宝之间转交衣物。不建议用修改昵称或出生月份的方式代替切换：已有测量和记录仍归当前宝宝。家庭成员是登录的家长，不等同于宝宝资料。']
 ];
 const legal=[
  ['privacy','observation','隐私政策','照片和记录保存在小屋服务，家庭成员按角色访问。衣物建模默认本地处理，管理员开启外部增强后，会在生成时发送抠图后的正背衣物图。逐时预报默认关闭，主动查询时只发送城市中心的粗略坐标及日期。仅邮箱模式发送验证码。邀请链接由家长手动分享。'],
  ['terms','book-open','服务条款','请只添加你有权保存和分享的记录或图片。小屋用于家庭记录与搭配示意，不提供医疗、教育测评或尺寸保证。账号或家庭权限问题由小屋管理员协助。']
 ];
 const feedback=['feedback','compare','版本与反馈','可复制不含个人资料的诊断摘要，不会自动发送。'];
 const diagnosticBody=body=>'<p>应用版本 '+tx(appVersion||'未标记')+'。</p><p>'+body+'</p>'+control('复制诊断摘要','m50-copy','','primary m50-copy');
 const draw=([key,symbol,title,body])=>'<details class="m50-item" id="'+key+'" '+(article===key||q?'open':'')+'><summary>'+icon(symbol)+'<strong>'+title+'</strong>'+icon('chevron-down')+'</summary>'+
 (key==='photo'?'<div class="m50-photo-answer"><div class="m50-photo">'+[['cardigan-blue','正面'],['cardigan-blue-back','背面']].map(([n,side])=>'<figure>'+media('samples/garments/sample-garment-'+n+'-thumb.webp')+'<figcaption>'+side+'</figcaption></figure>').join('')+'</div><div class="m50-photo-tip"><b>'+media('decorations/m50-photo-tip-original.webp')+'拍照小提示</b><span>单件平铺，正背面分别拍摄。</span></div></div>':'')+(key==='feedback'?diagnosticBody(body):'<p>'+body+'</p>')+'</details>';
 const normalizeHelp=v=>v.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
 const typed=q.normalize('NFKC').toLowerCase().split(/\s+/).filter(Boolean);
 const aliases={photo:'相册 拍正面 拍背面 扫条码 扫码 录入识别', 'photo-format':'HEIF HEIC JPEG 相册 图片格式 录入失败 上传失败 打不开', 'photo-task':'图书 核对照片 照片核对 背景任务 后台任务 草稿 继续确认书目','label-size':'衣服标签 标签识别 尺码 读标签 OCR', 'try-on':'换衣服 穿搭 模特 三维',spending:'支出 退款账本 退钱 买书','ledger-export':'账本导出 流水导出 导出流水 导出某月 按分类导出 筛选导出',growth:'亲子阅读 观察 成长技能',weather:'温度 降雨 预报 缓存 城市 出行 穿衣 逐时 Open-Meteo',install:'PWA 桌面图标 添加到主屏幕 安装应用 手机版 添加快捷方式 离线访问 离线使用','preview-safety':'手机预览 局域网 HTTP HTTPS 安全地址 无法保存 保存失败 不能保存 不能新建 新建失败 照片上传不上去 草稿测量保存失败',restore:'导出备份 下载家庭记录 下载照片 怎么备份',privacy:'照片隐私 宝宝数据 保存位置 权限',terms:'使用协议',children:'多宝宝 多个孩子 二孩 新增孩子 切换宝宝 更换宝宝 衣物转交 兄弟姐妹',feedback:'版本号 软件版本 版本说明 报错 提交反馈 排查 复制诊断 摘要'};
 const matches=([...rows,...legal,...(q?[feedback]:[])]).filter(x=>!q?rows.includes(x)&&(!['try-on','photo-format','photo-task','weather','children','ledger-export','preview-safety'].includes(x[0])||article===x[0])||(legal.includes(x)&&article===x[0]):typed.every(t=>normalizeHelp(x.slice(2).join(' ')+(aliases[x[0]]||'')).includes(t)));
 const quick=(key,label,art,sub)=>'<a href="'+helpPath(key)+'">'+media('decorations/m50-help-'+art+'-original.webp','m50-quick-art m50-quick-'+art)+'<span><strong>'+label+'</strong><small>'+sub+'</small></span>'+icon('chevron-right')+'</a>';
 const jump=(key,label)=>'<a href="'+helpPath(key)+'">'+media('decorations/m50-footer-'+key+'-original.webp','m50-footer-mark')+label+'</a>';
 const header='<header class="m50-head"><a href="'+(publicMode?'/auth/login':privacyOrigin?'/settings/privacy':weatherOrigin?'/weather'+(weatherPlan?'?plan=1':''):'/settings')+'" aria-label="'+(privacyOrigin?'返回隐私与 AI 授权':weatherOrigin?'返回天气':'返回')+'">'+icon('back')+'</a><h1>使用帮助</h1></header>';
 return header+'<section class="m50-hero">'+media('decorations/m50-help-whale-original.webp','m50-whale')+'<small class="m50-home-mark">'+icon('nav-today-active')+'小鲸成长屋</small><h2>一起把小屋<span>用得更顺手。</span></h2><p>拍照、换装、记账、共读和数据说明。</p></section>'+
 '<form class="m50-search" action="/help" method="GET">'+Object.entries(helpOrigin()).map(([key,value])=>'<input type="hidden" name="'+tx(key)+'" value="'+tx(value)+'">').join('')+icon('search')+'<input name="q" aria-label="搜索使用问题" maxlength="70" placeholder="搜索使用问题" value="'+tx(q)+'">'+(q?'<a class="m50-clear" href="'+tx(helpPath(''))+'" aria-label="清除搜索词"><span aria-hidden="true">×</span></a>':'')+'<button class="btn tiny" type="submit">搜索</button></form>'+
 '<div class="m50-quick">'+quick('photo','拍照小技巧','camera','衣物、图书拍摄更清晰')+quick('try-on','3D 试穿说明','tryon','直观地看模板搭配')+'</div>'+
 '<section class="m50-section"><h2>'+(q?'搜索结果 · '+matches.length+' 条':'常见问题')+'</h2>'+(matches.map(draw).join('')||'<div class="m50-empty-search"><p>没有找到匹配的问题。</p>'+btn('查看全部帮助',helpPath(''),'tiny')+'</div>')+'</section>'+
 '<div class="m50-footer-links">'+jump('privacy','隐私政策')+jump('terms','服务条款')+jump('version','版本说明')+jump('feedback','反馈问题')+'</div>'+
 ((!q&&(article==='version'||article==='feedback'))?'<section class="m50-section m50-feedback" id="'+article+'"><h2>'+feedback[2]+'</h2>'+diagnosticBody(feedback[3])+'</section>':'');
}

function draftBox({url,canEdit,settingsIdentity}){
 const selected=url.searchParams.get('type'),type=['garment','book'].includes(selected)?selected:'';
 const manage=canEdit!==false&&url.searchParams.getAll('manage').length===1&&url.searchParams.get('manage')==='1';
 const fromToday=homePendingBack(url.searchParams),originPrefix=fromToday?'today-':'';
 const garmentScope=originPrefix+(type==='garment'?'garment':'all'),bookScope=originPrefix+(type==='book'?'book':'all');
 const draftList=(key,editing)=>{const q=new URLSearchParams();if(key)q.set('type',key);if(editing)q.set('manage','1');if(fromToday)q.set('fromToday','pending');return '/drafts'+(q.size?'?'+q:'');};
 const all=list('drafts').filter(x=>['garments','garmentedit','books'].includes(x.kind));
 const stamp=d=>draftLastSaved(d.id)||d.updated||d.created||'';
 const visible=all.filter(x=>!type||(type==='book')===(x.kind==='books')).sort((a,b)=>String(stamp(b)).localeCompare(String(stamp(a))));
 const newGarment=captureURL(new URLSearchParams({from:'drafts',draftType:garmentScope}));
 const newBook=bookDraftShelfLink('/books/new',bookScope);
 const entryChoices=(empty=false)=>[
  ...(!empty||type!=='book'?[btn('录入衣物',newGarment,empty?'primary':'')]:[]),
  ...(!empty||type!=='garment'?[btn('录入图书',newBook,empty&&type==='book'?'primary':'')]:[])
 ].join('');
 const dateFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'});
 const dateLabel=d=>{
  const raw=draftLastSaved(d.id),date=new Date(raw);
  if(raw&&Number.isFinite(date.valueOf())){
   const label=dateFormat.format(date),today=day();
   return '<time datetime="'+tx(raw)+'" title="北京时间">'+tx(label.startsWith(today+' ')?'今天 '+label.slice(11):label)+'</time>';
  }
  const known=[d.updated,d.created].find(isoDate);
  return known?'<time datetime="'+tx(known)+'">'+tx(known)+'</time>':'更新时间未记录';
 };
 const tab=(key,word)=>'<a href="'+draftList(key,manage)+'" '+(key===type?'aria-current="page" class="on"':'')+'>'+(key?icon(key==='book'?'book-open':'nav-wardrobe-outline'):'')+word+'</a>';
 const head='<header class="m52-head"><a href="'+(fromToday||'/settings')+'" aria-label="'+(fromToday?'返回今日待办':'返回设置')+'">'+icon('back')+'</a><h1>录入草稿箱</h1>'+img(A+'decorations/m52-wordmark-original.webp','小鲸成长屋','m52-brand')+media('decorations/m52-drafts-branch-original.webp','m52-branch')+media('decorations/m52-drafts-shelf-original.webp','m52-shelf')+(canEdit!==false&&(all.length||manage)?
  '<a class="m52-manage" href="'+draftList(type,!manage)+'" aria-label="'+(manage?'完成管理草稿':'管理草稿')+'">'+(manage?'完成':'管理')+'</a>':'')+'</header>';
 if(canEdit===false)return head+blank('当前角色不能查看录入草稿',btn('查看已入库衣物','/wardrobe','tiny'));
 const canClean=settingsIdentity?.mode==='local'||settingsIdentity?.account?.role==='admin';
 const storedLabel=settingsIdentity?.mode==='local'?'已存本机小屋':settingsIdentity?.mode==='mail'?'已存家庭草稿':'已保存';
 // A confirmed garment and its ordinary working draft share the same ID in this household.
 const inventory=new Map(list('garments').filter(g=>!g.demo&&!g.archived&&!g.deleted).map(g=>[g.id,g]));
 const confirmed=d=>d.kind==='garments'&&inventory.has(d.id);
 const row=d=>{
  const book=d.kind==='books',edit=d.kind==='garmentedit',id=encodeURIComponent(d.id),saved=confirmed(d);
  const steps=book?bookSlots:garmentSlots,ready=steps.filter(([key])=>!!pic(d[key]));
  const match=book&&(d.editionNeedsReview||d.isbn&&!d.editionId),missingBack=!book&&!edit&&pic(d.photo)&&!pic(d.back);
  const origin=new URLSearchParams({from:'drafts',draftType:garmentScope});
  const editOrigin=edit&&isGarmentEditDraft(d,d.garmentId)?new URLSearchParams({...Object.fromEntries(origin),draftEdit:d.id}):new URLSearchParams();
  const details=edit?garmentEditorURL(true,d.garmentId,editOrigin):book?bookDraftShelfLink(pathForDraft(d.id,match?'matches':'review'),bookScope):garmentEditorURL(false,d.id,origin);
  const capture=edit?captureURL(editOrigin,{update:d.garmentId,slot:'photo',editor:true}):book?bookDraftShelfLink('/books/new?draftId='+id,bookScope):captureURL(origin,{draftId:d.id});
  const front=img(d.photo,book?'封面照片':'正面照片','m52-shot')||'<span class="m52-missing">'+
   icon(book?'book-open':'nav-wardrobe-outline')+(book?'未补封面':saved?'草稿无正面照片':'未补正面')+'</span>';
  const name=d.name||'未命名草稿';
  const status=saved?['saved','nav-wardrobe-outline','已入库 · 保留草稿']:match?['action','book-open','待选择版本']:
   missingBack?['action','camera','待补背面']:['draft','observation','未提交'];
  const secondary=saved?'':btn(missingBack?'查看草稿':'补拍',missingBack?details:capture,'tiny');
  const discard=control('丢弃','delete-draft',d.id,'tiny danger');
  const actions=manage?'<div class="m52-actions m52-row-manage" aria-label="'+tx('管理 '+name)+'">'+secondary+discard+'</div>':
   '<details class="m52-row-menu" name="m52-draft-menu"><summary aria-label="'+tx('管理草稿：'+name)+'"><svg width="21" height="12" viewBox="0 0 21 12" aria-hidden="true" fill="currentColor"><circle cx="3" cy="6" r="1.6"/><circle cx="10.5" cy="6" r="1.6"/><circle cx="18" cy="6" r="1.6"/></svg></summary>'+
   '<div class="m52-actions m52-row-menu-actions">'+secondary+discard+'</div></details>';
  return '<article class="m52-row" id="'+tx(m52DraftAnchor(d.id))+'"><div class="m52-photos"><span class="m52-photo">'+front+'</span>'+
   (book?'':'<span class="m52-photo">'+(img(d.back,'背面照片','m52-shot')||'<span class="m52-missing">'+icon(saved?'nav-wardrobe-outline':'camera')+(saved?'草稿无背面照片':'未补背面')+'</span>')+'</span>')+'</div><div class="m52-row-content"><h2>'+tx(name)+'</h2>'+
   '<span data-m52-draft="'+tx(d.id)+'" data-m52-state="'+status[0]+'">'+icon(status[1])+status[2]+'</span>'+
   '<small>'+(edit?'已有衣物的编辑草稿':book?'图书':'衣物')+' · '+dateLabel(d)+'</small>'+
   '<small><span data-m52-storage>'+storedLabel+'</span> · '+(ready.length?ready.length+' 张照片（'+ready.map(([,label])=>tx(label)).join('、')+'）':'还未添加照片')+'</small>'+
   '<div class="m52-actions">'+(saved?btn('查看原衣物'+icon('chevron-right'),'/wardrobe/items/'+id+'?'+new URLSearchParams({from:'drafts',draftType:garmentScope}),'tiny primary m52-next'):
    btn((match?'查看候选':missingBack?'继续拍照':book?'继续录入':'继续确认')+icon('chevron-right'),missingBack?capture+'&slot=back':details,'tiny primary m52-next'))+'</div>'+actions+'</div></article>';
 };
 return head+'<div class="m52-tabs" aria-label="草稿类型">'+tab('','全部')+tab('garment','衣物')+tab('book','图书')+'</div>'+
 '<section class="m52-hero">'+icon('observation')+'<div><h2>'+(visible.some(confirmed)?'已入库的衣物可以直接查看。':'未确认的草稿，还不会入库。')+'</h2><p class="m52-count">'+(type?(type==='book'?'图书':'衣物')+' '+visible.length+' 份 · 全部 '+all.length+' 份':all.length+' 份已保存草稿')+'</p></div></section>'+
 '<section class="m52-recovery notice" data-m52-recovery hidden><span data-m52-recovery-status role="status"></span>'+control('重新核对草稿箱','m52-refresh','','tiny')+'</section>'+
 (manage?'<p class="m52-manage-note">仅处理当前显示的草稿。丢弃前会单独确认，不会删除衣物或图书。</p>':'')+
 (visible.length?visible.map(row).join(''):type&&all.length?
  blank('当前类型没有草稿','<div class="m52-empty-actions">'+btn('查看全部草稿',draftList('',manage),'primary m52-clear-empty')+'</div>'):
  blank('这里还没有可查看的草稿',canEdit?'<div class="m52-empty-actions">'+entryChoices(true)+'</div>':''))+
 '<details class="m52-foot"><summary>'+media('decorations/decoration-sprout.svg')+'<span>草稿会保留到你确认或主动清理。</span>'+media('decorations/prop-house-lamp-thumb.webp','m52-foot-house')+icon('chevron-down')+'</summary><p>'+
 (settingsIdentity?.mode==='local'?'草稿保存在本机的小屋数据库。':'草稿保存在当前小屋服务。')+' 未提供离线自动保存或自动到期；丢弃草稿不会删除已入库物品。'+
 (canClean?'未引用的照片可在资产管理核对后清理。':'未引用照片由家庭管理员在资产管理核对后清理。')+'</p></details>'+(canEdit?'<details class="m52-new"><summary>'+icon('camera')+'<span><strong>拍照录入</strong><small>选择衣物或图书</small></span>'+icon('chevron-down')+'</summary><div>'+entryChoices()+'</div></details>':'');
}

export const views={
 M01:today,M02:tryon,M03:bookshelf,M04:growth,M05:spending,M08:closet,M09:garmentList,M10:garmentCapture,M11:garmentEdit,M12:garmentDetail,
 M14:outfitCollection,
 M15:outfitEditorView,M16:outfit,
 M17:c=>wearView({...c,archiveReturn:archiveWearContext(c.url.searchParams,c.id,c.canEdit!==false)}),
 M18:weatherPage,M19:remindersPage,
 M20:bookList,M21:bookCapture,M22:matches,M23:bookEdit,M24:bookDetail,M25:bookSet,M26:duplicates,M27:compare,M28:recommendations,
 M29:bookReadingHistory,
 M30:reading,
 M31:growthDetail,M32:growthObservation,M33:growthTimeline,
 M34:purchaseLedger,
 M35:purchaseEdit,M36:purchaseDetail,
 M37:missingPrices,
 M38:settings,
 M39:childSettings,
 M40:avatarSettings,
 M43:preferences,
 M44:privacySettings,
 M45:dataSettings,
 M48:archive,
 M50:helpPage,
 M51:unavailable,
 M53:wishlist,M54:catalogDetail,
 M52:draftBox,

};
const privateSpendingPages=new Set(['M05','M34','M35','M36','M37']);
export const view = c => c.canEdit===false&&privateSpendingPages.has(c.page?.id)?
 heading('花费账本')+card('<div class="empty" data-ledger-restricted><h2>当前角色不能查看家庭账本</h2><p>只有管理员和编辑成员可以查看购买与退款金额。</p>'+btn('回到今日小屋','/today','tiny')+'</div>'):
 (views[c.page?.id]||fallback)(c);
