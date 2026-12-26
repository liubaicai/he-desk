import {childPreferences} from './preferences.mjs';
import {displayClosetPhoto} from './wardrobe.display.mjs';
import {fittingRoom,garmentSrc} from './views.mjs';
import {syncCDN,mountPage,cdnModel} from './cdn.mjs';
import {stageLibrary,loadScene,sceneProgress,mountIntakeStage} from './intake-stage.mjs';
import {templateSpec} from './model-spec.mjs';
import {canPreview3D,linkedPreview} from './wardrobe.mjs';
let stageRequest,disposePreview;
customElements.define('today-avatar',class extends HTMLElement {
 connectedCallback(){
  this.update(JSON.parse(this.dataset.models),this.dataset.label);
  window.addEventListener('online',this.resume);
 }
 resume=()=>{if(this.retry&&!this.retry.hidden)this.retry.click();};
 async update(models,label){
  this.request?.abort();
  const request=this.request=new AbortController();
  const status=this.querySelector('small');
  const retry=this.retry??=document.createElement('button');
  retry.type='button';retry.textContent='重试 3D';retry.hidden=true;
  retry.onclick=()=>this.update(models,label);
  const show=message=>status.replaceChildren(message,retry);
  if(!this.avatar&&this.closest('.room-stage')){
   this.querySelector('.room-preview')?.remove();
   const preview=document.createElement('div');preview.className='room-preview';
   preview.setAttribute('aria-hidden','true');
   for(const item of document.querySelectorAll('.room-panel .today-garment')){
    const image=item.querySelector('img');
    if(image)preview.append(image.cloneNode(false));
    else{const name=document.createElement('span');name.textContent=item.textContent;preview.append(name);}
   }
   if(preview.childElementCount)this.prepend(preview);
  }
  show(this.avatar?'正在换装…':'正在加载 3D…');
  const slow=percent=>{
   if(this.request!==request)return;
   show(this.avatar?'换装较慢，保留上套':sceneProgress(percent));retry.hidden=false;
  };
  try{
   const avatar=await loadScene(request,slow,async (signal,progress)=>{
    if(this.avatar){await this.avatar.change(models,signal,progress);return this.avatar;}
    const lib=await stageLibrary(signal,progress);
    return lib.createTodayAvatar(this,models,signal,progress,cdnModel);
   });
   if(this.request!==request){if(avatar!==this.avatar)avatar?.dispose();return;}
   this.avatar=avatar;this.querySelector('.room-preview')?.remove();
   this.dataset.models=JSON.stringify(models);this.dataset.label=label;
   retry.hidden=true;status.textContent=label;
  }catch(error){
   if(this.request!==request)return;
   console.warn('今日形象加载失败',error);
   show(this.avatar?'仍显示上次穿搭':error.name==='TimeoutError'?'3D 加载超时':'3D 暂不可用');retry.hidden=false;
  }
 }
 disconnectedCallback(){window.removeEventListener('online',this.resume);this.request?.abort();this.request=null;this.avatar?.dispose();this.avatar=null;}
});
import {taskIntakeReturn,homePendingBack} from './task-origin.mjs';
import {installMobileKeyboard} from './mobile-keyboard.mjs';
import {createMainTabResume,mainTabScope,mainTabURL} from './main-tab-resume.mjs';
import {assetOrigin,assetBack,recordPhotoAssetBack} from './asset-origin.mjs';
import {childProfile,childDimensions,measurementKeys,measurementInput,profilePatch} from './child-profile.mjs';
import {localPhotoAccept,localPhotoTypeFromBytes,validateLocalPhoto,decodeLocalPhoto,rawHEICError,localOCRAvailable} from './local-photo-input.mjs';
import {compareSavedCovers} from './cover-similarity.mjs';
import {localISBNAvailable,localISBNDetector} from './isbn-decoder.mjs';
import {readDeviceDisplay,saveDeviceDisplay,saveDeviceDisplayEdits} from './device-display.mjs';
import {priceBatchLimit,directBackfillEditReturn,bookPurchaseCanReturn} from './price-backfill.mjs';
import {filterReading,readingListReturn,readingSelection,readingSources,readingInput,readingDateText,readingSnapshot,bookEditReadingReturn,bookSetReadingReturn,todayReadingReturn} from './book-history.mjs';
import {outfitFields,outfitIds,sameOutfitIds,garmentSlot,chooseOutfitPiece,tryOnOrigin,wearPath,outfitSource,outfitListOrigin,outfitCreateGarmentOrigin} from './outfits.mjs';
import {editorPieces,outfitChooser,outfitPieceForEditor} from './outfit-editor.mjs';
import {captureTarget,captureSlot,captureSlots,bookExtrasStatus,garmentSlots,garmentEditorURL,garmentEditDraftId,garmentEditDraftSource,isGarmentEditDraft,garmentEditorInput,garmentEditorPatch} from './capture.mjs';
import {ledgerQuery,validMonth,validYear,transactionQuery,transactionPath,transactionParams,transactionReturn,purchaseHas,purchaseCents,moneyInput,purchaseLineLimit,purchaseChildId,ledgerCategories,refundHistory,refundIssue,isoDate,refundEventId,refundBudget,purchaseDetailURL,purchaseEditorRefund,backfillPurchaseBack,overviewPurchaseBack,purchaseBookOrigin,purchaseGarmentOrigin,purchaseNewGarmentOrigin} from './ledger.mjs';
import {growthBack,growthNode,growthNodeParams,growthNodeReturn,growthTimelineReturn,growthTreeReturn,timelinePath,timelineFilters,observationOutsideTimeline,observationTypes,observationTheme,observationThemeChoice,observationNodeFocus} from './growth.mjs';
import {readBookEditor,bookEditorMembers,bookEditorInventory,editSetMember} from './book-editor.mjs';
import {deadlineSignal,init,loadJoinedFamily,householdReadScope,changeBookSet,bookSetReadback,changePurchaseRefund,savePriceBackfill,refreshWishlist,refreshExactBookSource,refreshBookEditor,refreshBookCheck,confirmBookDraft,saveBookEditorRow,refreshReadingInputs,refreshGrowthInputs,observationReadback,probeObservationDeletion,weatherReadback,purchaseReadback,purchaseHistoryReceipt,refundHistoryReceipt,probePurchaseDeletion,probeRefundDeletion,refundReadback,weatherHistoryReceipt,refreshExactWishlistNote,garmentCareReadback,garmentFitReadback,archiveRestoreReadback,bookCustodyReadback,readingEditReadback,readingHistoryReceipt,probeReadingDeletion,probeWearDeletion,wearHistoryReceipt,wearEditReadback,measurementReadback,profileReadback,applyChildSaveReceipt,hasEditorChildProfile,loadEditorChildProfile,refreshCleanupRecords,refreshHouseholdLabel,refreshGarments,refreshPurchases,refreshExactPurchase,refreshPriceBackfill,refreshReminderInputs,refreshBooks,refreshExactBooks,refreshEditorRows,refreshOutfits,setOutfitFavorite,outfitFavoriteReadback,save,garmentIntakeReceipt,outfitCreationReceipt,refreshDraftReturn,refreshDraftBox,discardedDraftReadback,captureDraftReadback,captureGarmentReadback,remove,list,one,state,A,tx,day,uid,pic} from './store.mjs';
import {outfitAdvice,wardrobeAlerts,weatherInput,weatherKind,hourlyWeatherLabel,forecastTemperatureFresh,postponeReminder} from './advice.mjs';
import {garmentSearchMatcher,garmentColorSwatch,categories,careStates,fitStates,seasons,garmentFilters,canWear,tryOnWardrobe,tryOnSelection,tryOnWearable,swapTryOn,tryOnURL,wardrobeOriginURL,wardrobeURL,reminderPreferencesBack,garmentDetailOriginReturn,tryCabinetOrigin} from './wardrobe.mjs';
import {candidates,isbnKey,normText,referenceCents,editionPatch,rejectEdition,bookMatchQuery,matchCandidates,compareBookChoices,compareBookSelection,bookDraftEvidenceURL,bookDraftShelf,bookDraftShelfBack,bookDraftShelfLink,bookDraftContinuationLink,bookIntakeReturn,wishlistCheckContext,wishlistShelfScope,catalogWishlistMatch,verifiedBookISBN,bookISBNChange,detectedISBNs,booksURL,shelfEntryReturn,shelfCheckContext,readingCoverOriginParams,bookStates,bookInventory,bookInventoryStates,bookReadingStates,bookListOrigin,bookShelfReturn} from './books.mjs';
import {view,icon,btn,control,catalogForm,captureFrame,bookCaptureFrame,bookCaptureWordsControls,m52DraftSource,m52DraftBack,archiveWearContext,readingHistoryReturn,catalogReadingHistoryHref,catalogWishlistDetailSource,bookCopyEditorURL,purchaseInventoryContext,childMeasurementDateField,weatherHelpText} from './views.mjs';
import {userFlow,refreshUser,familyRequest,flowDestination,isFamily,familyView,loadFamily,accountDeviceContent,familyInviteRows,loginDestination,loginPolicies,setupAvatars,setupDraft,displaySetupMonth,setupBirthIsValid,inviteScope} from './family-ui.mjs';

import {isMedia,info,loadMedia,mediaView,taskLoading,storeImage,assetPanel,mediaCleanupTasks} from './media-ui.mjs';
import {modelPage} from './model-ui.mjs';
import {bindAISettings} from './garment-ai-settings.mjs';

const app=document.querySelector('#app'), sheet=document.querySelector('#sheet'), notice=document.querySelector('#notice');
app.addEventListener('load',displayClosetPhoto,true);
installMobileKeyboard();
const firstRead=new AbortController();
// Bound only initial read requests, including an HTTP response whose body never finishes.
const firstReadTimer=setTimeout(()=>firstRead.abort(),11000);
const manifestRead=fetch('/api/pages',{signal:firstRead.signal}).then(r=>{if(!r.ok)throw Error('没有加载页面清单');return r.json();}).catch(()=>null);
// The public manifest and the same-origin session can start together.
// Never request household records until the manifest and session both resolve.
const firstSessionRead=familyRequest('session',undefined,firstRead.signal).then(session=>({ok:true,session}),error=>({ok:false,error}));
const manifest=await manifestRead;

let startupBlocked=false,publicHelpOnly=false;
let setupBusy=false,setupFinishing=false,familyLoad,codeTimer,mediaTimer,mediaLoad,weatherForecastLoad,mediaRows,mediaLastSync,homeJobsLoad,mediaBusy=false;
let context,stage,stageToken=0,noticeTimer,childProfilePageLoad;
let camera={pending:{}},editorMemory,outfitMemory,historyEditorMemory,photoCaptureHistoryMemory,discardHistoryEditor;
const baseRev=row=>row?row._rev??(row.demo?0:1):0;
const editKey=(inventory,id)=>[userFlow.session.account?.home||'local',userFlow.session.account?.id||'',inventory?'item':'draft',id].join('\u001f');
function editorView(scope){
 const inventory=scope.url.pathname.startsWith('/wardrobe/items/'),id=scope.id;
 const row=one(inventory?'garments':'drafts',id);
 if(!row||!inventory&&row.kind!=='garments')return null;
 const key=editKey(inventory,id),current=baseRev(row),childId=state.settings.childId||'home';
 const saved=inventory&&one('drafts',garmentEditDraftId(id));
 const persisted=saved?.kind==='garmentedit'&&saved.garmentId===id?saved:null;
 const old=editorMemory?.key===key?editorMemory:null;
 const revision=old?.revision??persisted?.baseRev??current;
 const canGenerate=['photo','back'].every(k=>row[k]?.startsWith?.('/api/media/'));
 const configure=canGenerate&&inventory&&(old?.configure??persisted?.configure??false);
 return {key,inventory,id,row,childId,revision,values:old?.values??persisted?.fields,configure,canGenerate,
  stale:!!old?.review||revision!==current,review:!!old?.review,saved:!!persisted,resumedHistory:!!old?.resumedHistory};
}
function setEditorStatus(f,text,review=false){
 const line=f.querySelector('.m11-editor-status');line.hidden=false;line.textContent=text;
 if(review){const button=document.createElement('button');button.type='button';button.className='btn tiny';button.dataset.action='m11-review';button.textContent='载入最新并保留输入';line.append(button);}
}
function keepEditor(f,editor){
  return {key:editor.key,revision:editor.revision,values:garmentEditorPatch(garmentEditorInput(Object.fromEntries(new FormData(f))),editor.row),configure:editor.canGenerate?f.elements.configure.checked:undefined,review:editor.review};
}
function hasUnsavedGarmentEditor(f,editor,saved){
 const retained=keepEditor(f,editor);
 const fields=saved?.fields&&typeof saved.fields==='object'&&!Array.isArray(saved.fields)?saved.fields:{};
 const configure=editor.canGenerate?(editor.inventory&&!!saved?.configure):undefined;
 return [...new Set([...Object.keys(fields),...Object.keys(retained.values)])]
  .some(key=>(fields[key]??'')!==(retained.values[key]??''))||retained.configure!==configure;
}
function updateEditorPhotoRevision(mode,before,after){
 const inv=mode==='edit';
 if(editorMemory?.key===editKey(inv,after.id)&&editorMemory.revision===baseRev(before))editorMemory.revision=baseRev(after);
}
const tabs=[['today','今日','/today'],['wardrobe','衣柜','/wardrobe'],['bookshelf','书架','/bookshelf'],['growth','成长','/growth'],['spending','花费','/spending']];
const draftDiscardPending=new WeakMap();
const mainTabResume=createMainTabResume(),tabScope=()=>mainTabScope(userFlow.session,state.settings.childId||'home');
const recentReportBySession=new WeakMap();
// Match a same-tab navigation to the old row after async lists reload.
// History entries carry only an opaque marker, never record data or identities.
const mediaScrollMemory=new Map();
let mediaScrollScope='',mediaScrollIndex=0;
function useMediaScrollScope(){
 const scope=tabScope();
 if(scope!==mediaScrollScope){mediaScrollMemory.clear();mediaScrollScope=scope;}
 return scope;
}
function rememberMediaScroll(to){
 const page=context?.page?.id;
 if(!['M46','M47'].includes(page)||context.url.href!==location.href||context.url.hash||!useMediaScrollScope())return;
 let row;
 if(page==='M47'){
  const task=/^\/tasks\/([A-Za-z0-9_-]{1,160})$/.exec(to.pathname);
  row=task&&document.getElementById('task-row-'+task[1]);
  if(!row?.classList.contains('m47-task'))return;
 }else{
  if(context.url.searchParams.get('manage')==='1'||!['M12','M24','M25'].includes(match(to).page?.id))return;
  const scoped=assetBack(to.searchParams);
  if(!scoped)return;
  const source=new URL(scoped,to.origin);
  if(assetOrigin(new URL(source.pathname+source.search,to.origin))!==assetOrigin(context.url))return;
  row=document.getElementById(source.hash.slice(1));
  if(!row?.classList.contains('media-asset'))return;
 }
 const current=history.state||{},marker=performance.timeOrigin+':'+(++mediaScrollIndex);
 mediaScrollMemory.set(marker,{rowId:row.id,top:row.getBoundingClientRect().top,y:scrollY,scope:mediaScrollScope,page});
 if(mediaScrollMemory.size>8)mediaScrollMemory.delete(mediaScrollMemory.keys().next().value);
 history.replaceState({...current,heMediaScroll:marker},'');
}
function restoreMediaScroll(current,main){
 const position=current.mediaHistoryScroll;
 if(!position)return;
 delete current.mediaHistoryScroll;
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
  if(context!==current||position.scope!==tabScope()||current.url.hash)return;
  const row=document.getElementById(position.rowId);
  const target=row&&main.contains(row)?scrollY+row.getBoundingClientRect().top-position.top:position.y;
  scrollTo({top:Math.max(0,target),behavior:'instant'});
 }));
}
const accountContextHeaders=(id=userFlow.session.account?.id)=>userFlow.session.mode==='mail'&&id?{'x-he-account-context':id}:{};
const householdActionHeaders=()=>{const scope=householdReadScope(userFlow.session);return scope?{'x-he-household-action-scope':scope}:{};};
const routes=(manifest?.pages||[]).flatMap(page=>page.routes.map(path=>({page,path,bits:path.split('/').slice(1)}))).sort((a,b)=>b.bits.filter(x=>!x.startsWith(':')).length-a.bits.filter(x=>!x.startsWith(':')).length);
function match(u){
 const missing=()=>({page:manifest?.pages?.find(x=>x.id==='M51')||{id:'M51',name:'异常页'},url:u});
 let bits;
 try{bits=u.pathname.split('/').filter(Boolean).map(decodeURIComponent);}catch{return missing();}
 if(bits.some(x=>/[\/\\\x00-\x1f\x7f]/.test(x)))return missing();
 for(const r of routes){if(bits.length!==r.bits.length)continue;const p={};if(r.bits.every((t,i)=>t.startsWith(':')?(p[t.slice(1)]=bits[i],true):t===bits[i]))return {page:r.page,path:r.path,params:p,id:Object.values(p)[0],url:u};}
 return missing();
}
const errorSourceAllowed=u=>{const r=match(u);return !!r.page&&r.page.id!=='M51';};
function startupFallback(errorKind='offline'){
 startupBlocked=true;
 app.innerHTML='<main class="m51-main">'+view({page:{id:'M51'},url:new URL(location.href),startup:true,errorKind,sourceAllowed:errorSourceAllowed})+'</main>';
 pageFrame({page:{id:'M51'},url:new URL(location.href)});
}
function tab(path){return /^(\/wardrobe|\/try-on|\/outfits|\/wear-logs)/.test(path)?'wardrobe':/^(\/book|\/reading|\/catalog)/.test(path)?'bookshelf':path.startsWith('/growth')?'growth':path.startsWith('/spending')?'spending':'today';}
function clearInviteShare(){userFlow.inviteId=null;userFlow.inviteLink=null;userFlow.inviteExpires=null;}
function pop(s){notice.textContent=s;notice.classList.add('show');clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>notice.classList.remove('show'),3000);}
function showDraftRecheck(message,target=null){
 const box=context?.page?.id==='M52'&&app.querySelector('[data-m52-recovery]');
 if(!box){pop(message);return;}
 context.m52RecheckTarget=target;
 box.hidden=false;box.querySelector('[data-m52-recovery-status]').textContent=message;
}
function go(href,{replace=false,m46Selection}={}){
 const to=new URL(href,location.href);if(to.origin!==location.origin)return;
 historyEditorMemory=null;photoCaptureHistoryMemory=null;discardHistoryEditor=null;
 if(!replace)rememberMediaScroll(to);
 history[replace?'replaceState':'pushState']({internal:true},'',to.pathname+to.search+to.hash);
 render(true,m46Selection);
}
function openPrimaryTab(path){
 const key=tabScope();mainTabResume.use(key);
 if(context.url.pathname===path)return;
 mainTabResume.remember(context.url,scrollY);
 const previous=mainTabResume.recalled(path);
 go(previous?.href||path);
 if(previous){
  const justOpened=context;
  requestAnimationFrame(()=>{
   if(context===justOpened&&tabScope()===key&&mainTabURL(context.url)===previous.href)scrollTo(0,previous.y);
  });
 }
}
function bottomTabs(active){
 return `<nav aria-label="主要页面">${tabs.map(([n,name,href])=>`<a class="${active===n?'on':''}" href="${href}" data-main-tab="${href}" ${active===n?'aria-current="page"':''}><span class="nav-mark" style="--nav-mark:url('${A}icons/nav-${n}-${active===n?'active':'outline'}.svg')" aria-hidden="true"></span>${name}</a>`).join('')}</nav>`;
}
// Keep the original return controls: they carry draft, filter and origin state.
const pageTitles={M06:'家长登录',M07:'创建小屋',M11:'编辑衣物',M23:'编辑图书',M55:'3D 衣物验收',M02:'试穿',M03:'宝贝书架',M04:'宝贝的成长树',M05:'花费账本',M08:'宝贝的衣柜',M14:'搭配收藏',M18:'天气与出行',M42:'接受家庭邀请',M51:'访问提示'};
const pageParents={M02:'/wardrobe',M11:'/wardrobe/items',M14:'/wardrobe',M15:'/outfits',M16:'/outfits',M22:'/bookshelf',M23:'/bookshelf',M46:'/settings',M47:'/settings',M55:'/wardrobe'};
function pageFrame(route){
 const main=app.querySelector('main'),id=route.page?.id||'M51';
 if(!main)return;
 const home=id==='M01',family=app.querySelector(':scope > .family-header');
 const special={M02:'.room-head,.try-header .titleline',M03:'.m03-title',M04:'.m04-heading',M05:'.m05-title',M14:'.m14-title',M40:'.m39-head'};
 const key=id.toLowerCase();
 const source=family||main.querySelector(special[id]||`.${key}-head,.${key}-title`)||main.querySelector(':scope > .titleline');
 if(source?.classList.contains('page-bar'))return;
 const header=document.createElement('header');
 header.className='page-bar '+(home?'today-head':id==='M03'?'':source?.className||'');
 if(home){
  header.innerHTML=`<a class="brand today-brand-reference" href="/today"><img class="today-brand-whale" src="${A}decorations/m01-brand-whale-original.webp" alt=""><img class="today-brand-wordmark" src="${A}decorations/m01-brand-wordmark-original.webp" alt="小鲸成长屋"></a>`;
 }else{
  const title=document.createElement('h1');
  title.textContent=source?.querySelector('h1')?.textContent.trim()||pageTitles[id]||source?.querySelector('b')?.textContent||route.page.name;
  const back=source?.querySelector('.m07-back,:scope > a:first-child,:scope > button:first-child')||document.createElement('a');
  if(back.tagName==='A'&&!back.hasAttribute('href'))back.href=pageParents[id]||'/today';
  if(!back.hasAttribute('aria-label'))back.setAttribute('aria-label',back.textContent.trim().startsWith('返回')?back.textContent.trim():'返回上一级');
  back.classList.add('page-back');back.innerHTML=icon('back');header.append(back,title);
  for(const action of source?.querySelectorAll(':scope > a,:scope > button,:scope > .m16-head-actions,:scope > details')||[]){
   if(action.matches('[href="/today"]'))continue;
   action.classList.add('page-action');header.append(action);
  }
  source?.remove();
 }
 const preset=state.settings?.avatarPreset==='whale'?'whale':'toddler';
 header.insertAdjacentHTML('beforeend',`<a class="page-account" href="/settings" aria-label="设置"><img class="avatar" src="${A}${setupAvatars[preset]}" alt=""></a>`);
 if(family||home)main.before(header);else main.prepend(header);
 if(!app.querySelector(':scope > nav'))app.insertAdjacentHTML('beforeend',bottomTabs(tab(route.url.pathname)));
 document.title=(home?'今日':header.querySelector('h1').textContent)+' · 小鲸成长屋';
}
function intakeWarning(flags){
 if(!flags.vision)return '仅在小屋生成基础贴图。还原重绘需同时开启识图和生图。';
 return (flags.intake?'识图会发送正背面和标签预览（含背景）。':'识图会发送去背景的衣物图。')+
  (flags.image?'生图会按衣物抠图、版型和实拍主色重绘，结果用于 3D 试穿和衣柜透明图。':'未开启生图，仅生成基础贴图。')+'外部服务可能收费，请避开个人信息。';
}
const garmentAction=flags=>flags.vision&&flags.image?'识别重绘并生成 3D':flags.vision?'识别并生成基础贴图':'在小屋生成基础贴图';
function pauseBuild(c){
 clearTimeout(c.autoTimer);
 const status=app.querySelector('[data-auto-status]');if(status)status.textContent='';
}
function scheduleBuild(c){
 pauseBuild(c);
 const check=app.querySelector('[data-auto-build]'),status=app.querySelector('[data-auto-status]');
 if(!check?.checked||check.disabled||!c.pending.photo&&!c.source.photo||!Object.keys(c.pending).length||Object.keys(c.uploads).length)return;
 let left=4;
 function tick(){
  if(camera!==c||!check.isConnected||!check.checked||c.busy||document.hidden){pauseBuild(c);return;}
  if(!left){app.querySelector('.m10-next')?.click();return;}
  status.textContent=`${left--} 秒后开始，可选背面或标签继续拍摄`;
  c.autoTimer=setTimeout(tick,1000);
 }
 tick();
}
function bindIntake(main,page,settings){
 const panel=main.querySelector('[data-intake-panel]'),editor=page.editor;
 if(!panel||!editor||editor.inventory||editor.stale||userFlow.session.account?.role==='viewer')return;
 const button=panel.querySelector('[data-intake-run]'),status=panel.querySelector('[data-intake-status]');
 const form=panel.closest('form'),touched=new Set(),automatic=new Map();
 const session=userFlow.session,host=panel.querySelector('[data-intake-stage]'),confirm=form.querySelector('.m11-confirm');
 const active=()=>context===page&&form.isConnected&&session===userFlow.session&&editor.childId===(state.settings.childId||'home');
 const build=editor.row.photo?.startsWith?.('/api/media/')===true;
 const caption=form.querySelector('.m11-confirm + .m11-caption');
 let preview,chosenTemplate;
 const picker=document.createElement('label'),select=document.createElement('select');
 picker.className='field';picker.hidden=true;picker.append(select);host.before(picker);
 select.setAttribute('aria-label','3D 版型');
 for(const [id,spec] of Object.entries(templateSpec))select.add(new Option(`${spec.category} · ${spec.label}`,id));
 select.onchange=()=>{
  chosenTemplate=select.value;
  form.elements.category.value=templateSpec[chosenTemplate].category;
  form.elements.category.dispatchEvent(new Event('change',{bubbles:true}));
 };
 function showPreview(){
  if(!preview||!active())return;
  const category=form.elements.category.value||preview.category;
  const template=templateSpec[chosenTemplate]?.category===category?chosenTemplate:category===preview.category?preview.template:Object.keys(templateSpec).find(k=>templateSpec[k].category===category);
  editor.previewTemplate=template;
  picker.hidden=false;select.value=template||'';
  const source=template!==preview.template?'手动选择':preview.enhanced?.includes('vision')?'AI 匹配':'本地匹配';
  picker.replaceChildren(`3D 版型 · ${source}（切换会同步类别）`,select);
  disposePreview?.();disposePreview=null;
  editor.unsupported=!template;
  if(!template){
   host.textContent='该类别暂无适用的 3D 版型，请重新选择类别。';
   caption.textContent=host.textContent;return;
  }
  disposePreview=mountIntakeStage(host,{...editor.row,category},{...preview,category,template});
  caption.textContent='入库后自动启用此版本，衣柜使用透明正面图。未被共用的拍摄原图和标签将清理。';
 }
 form.elements.category.addEventListener('change',showPreview);
 for(const event of ['input','change'])form.addEventListener(event,e=>touched.add(e.target.name));
 const fields={name:'名称',category:'类别',color:'颜色',size:'尺码',season:'季节',material:'材质',weight:'厚薄',pattern:'图案',notes:'备注'};
 function apply(job){
  const keys=[];
  for(const [key,label] of Object.entries(fields)){
   const value=job.suggestions?.[key]||(key==='category'&&job.model?.category),el=form.elements[key];
   if(!el||!value||touched.has(key))continue;
   if(el.value.trim()&&el.value!==automatic.get(key)&&!(key==='name'&&el.value==='新衣物'&&!editor.values))continue;
   if(el.options&&![...el.options].some(o=>o.value===value))continue;
   el.value=value;automatic.set(key,value);keys.push(label);
   el.dispatchEvent(new Event('input',{bubbles:true}));touched.delete(key);
  }
  status.textContent=keys.length?`已填入${keys.join('、')}。请核对后保存。`:'没有可补全的空白项，已保留你的输入。';
  button.textContent=build?'重新生成 3D':'重新识别衣物';
 }
 async function run(id,flags){
  if(!active()||editor.processing)return;
  editor.processing=true;button.disabled=true;panel.hidden=false;status.textContent='正在读取处理进度…';
  confirm.disabled=true;
  try{
   if(!id){
    const job=await info('jobs',{type:'photo-check',kind:'drafts',target:editor.id,recognize:flags.intake,build,revision:flags.revision,draftRev:editor.revision,regenerate:true},deadlineSignal(9000));
    if(!active())return;
    id=job.id;
    const u=new URL(location.href);u.searchParams.set('recognition',id);history.replaceState(history.state,'',u);page.url=u;
   }
   delete editor.previewJob;preview=null;chosenTemplate=null;picker.hidden=true;editor.unsupported=false;disposePreview?.();disposePreview=null;host.hidden=true;confirm.textContent='确认保存';
   caption.textContent='未生成 3D 时手动保存会保留拍摄照片。';
   for(let i=0;active()&&i<420;i++){
    const job=await info('jobs/'+encodeURIComponent(id),undefined,deadlineSignal(9000));
    if(!active())return;
    if(job.type!=='photo-check'||job.kind!=='drafts'||job.draftKind!=='garments'||job.target!==editor.id||!(job.recognize||job.build)||!job.inputsCurrent||job.pins.some(pin=>pin.preview!==editor.row[pin.slot]))throw Error('照片或任务已变化，请重新生成。');
    if(job.status==='needs_review'&&job.build&&job.model?.id===job.id){
     apply(job);host.hidden=false;
     preview=job.model;showPreview();
     editor.previewJob=id;confirm.textContent='确认 3D 并入库';
     status.textContent=preview.enhanced?.includes('image')?'重绘完成，请核对颜色、图案和版型。入库后衣柜使用透明正面图。':'已生成基础贴图，未使用生图重绘。请核对衣物资料。';
     return;
    }
    if(['needs_review','succeeded','failed'].includes(job.status)&&job.suggestions){apply(job);if(job.status!=='failed')return;}
    if(!['running','queued'].includes(job.status))throw Error(job.step||'识别失败，请重试。');
    status.textContent=(job.step||'正在处理衣物')+'。可先填写资料，手动修改会保留。';
    await new Promise(resolve=>setTimeout(resolve,1000));
   }
   if(active())status.textContent='仍在后台运行，请稍后从任务中心查看。';
  }catch(e){if(active())status.textContent=e.message+' 可继续手动填写。';}
  finally{editor.processing=false;button.disabled=false;confirm.disabled=false;}
 }
 const ids=page.url.searchParams.getAll('recognition');
 if(ids.length===1&&/^[a-f0-9-]{36}$/.test(ids[0]))void run(ids[0]);
 else if(build&&!ids.length){
  // Reopen an existing preview without issuing another paid request.
  info('jobs',undefined,deadlineSignal(6000)).then(rows=>{
   const job=rows.find(j=>j.build&&j.target===editor.id&&['queued','running','needs_review'].includes(j.status));
   if(job&&active()&&!editor.processing&&!editor.previewJob&&!form.m11IntakeDraft&&!confirm.disabled)void run(job.id);
  }).catch(()=>{});
 }
 settings.then(flags=>{
  if(!active()||!flags||!build&&!flags.intake)return;
   panel.hidden=false;button.hidden=false;
   panel.querySelector('[data-intake-warning]').textContent=build?intakeWarning(flags):'仅识别衣物资料，会发送照片预览（含背景和标签），外部服务可能收费。';
   if(!editor.previewJob)button.textContent=build?garmentAction(flags):'识别衣物';
  button.onclick=()=>run(null,flags);
 });
}
async function showAIStatus(main){
 const banner=main.querySelector('.m44-banner h2'),caption=main.querySelector('[data-ai-disclosure]');
 try{
  const flags=await info('garment-ai/status',undefined,deadlineSignal(6000));
  if(caption)caption.dataset.revision=flags.revision;
  const intro=main.querySelector('[data-intake-disclosure]');
  if(intro){
    const check=main.querySelector('[data-auto-build]'),button=main.querySelector('[data-action=capture-review]');
    const fallback=button.textContent;
    check.disabled=false;button.dataset.revision=flags.revision;button.dataset.recognize=String(flags.intake);
    check.onchange=()=>{
     intro.textContent=check.checked?intakeWarning(flags):'本次仅保存拍摄照片，手动填写资料。';
      button.textContent=check.checked?garmentAction(flags):fallback;
     if(main.isConnected)scheduleBuild(camera);
    };
    check.onchange();
    main.addEventListener('click',e=>{if(e.target.closest('button,a,.m10-sources label'))pauseBuild(camera);},true);
  }
   const names=[flags.vision&&'识图',flags.vision&&flags.image&&'还原重绘'].filter(Boolean).join('、');
  if(caption)caption.textContent=caption.closest('form').elements.configure.disabled?'补齐正背面原图后可生成贴图，缺图也可以直接保存。':intakeWarning({...flags,intake:false})+'预览确认后启用。';
  if(!banner)return flags;
  banner.textContent=names?'已开启外部增强':'当前服务商：未配置或已关闭';
  banner.nextElementSibling.textContent=names||'暂无云端处理授权，仅在本地处理衣物';
  const rows=main.querySelectorAll('.m44-grant');
   for(const [i,enabled] of [[0,flags.vision],[1,flags.vision],[2,flags.vision&&flags.image]]){
   const row=rows[i],input=row.querySelector('input');input.checked=enabled;
   input.setAttribute('aria-label',row.querySelector('h3').textContent+(enabled?'已启用':'已关闭'));
   input.nextElementSibling.textContent=enabled?'已启用':'已关闭';
    row.querySelector('.m44-grant-head small').textContent=!enabled?'发送：无':i===1?'发送：图书照片预览':i===0&&flags.intake?'发送衣物抠图和录入预览':'发送：衣物抠图';
   const cells=row.querySelectorAll('dd');cells[0].textContent=enabled?'家庭管理员指定的服务':'未配置或已关闭';
   cells[2].textContent='已发送内容的留存时间由服务商决定。';
  }
 }catch{
  if(banner)banner.textContent='暂时无法读取增强状态';
  const intro=main.querySelector('[data-intake-disclosure]');
  if(intro)intro.textContent='暂时无法读取识图设置，本次仅在本地核对照片。';
 }
}
function render(scroll=false,m46Selection){
 if(!manifest){startupFallback();return;}
 syncCDN(userFlow.session);
 try{renderPage(scroll,m46Selection);startupBlocked=false;}catch{startupFallback('render');}
}
function updateShelfThemeRail(keepSelected=false){
 const rail=app.querySelector('.m03-filter-rail'),strip=rail?.querySelector('.m03-filters'),more=rail?.querySelector('.m03-theme-more');
 if(!strip||!more)return;
 more.hidden=strip.scrollWidth<=rail.clientWidth+1;
 const selected=keepSelected&&strip.querySelector('.on');
 if(selected){
  const overflow=selected.getBoundingClientRect().right-strip.getBoundingClientRect().right;
  if(overflow>0)strip.scrollLeft+=overflow+5;
 }
 const atEnd=strip.scrollLeft>=strip.scrollWidth-strip.clientWidth-2;
 more.dataset.direction=atEnd?'start':'end';
 more.setAttribute('aria-label',atEnd?'返回前面的主题':'查看后面的主题');
}
function bindShelfThemeRail(){
 const rail=app.querySelector('.m03-filter-rail'),strip=rail?.querySelector('.m03-filters'),more=rail?.querySelector('.m03-theme-more');
 if(!strip||!more)return;
 updateShelfThemeRail(true);
 strip.addEventListener('scroll',()=>updateShelfThemeRail(),{passive:true});
 more.addEventListener('click',()=>{
  strip.scrollLeft=more.dataset.direction==='start'?0:strip.scrollWidth;
  updateShelfThemeRail();
 });
}
window.addEventListener('resize',()=>{if(context?.page?.id==='M03')updateShelfThemeRail(true);});
function editorChildProfileScope(session=userFlow.session){
 if(session.mode!=='mail'||session.account?.role!=='editor'||!session.account.home)return null;
 return JSON.stringify([session.mode,session.account.id,session.account.home,childProfile(state.settings).id]);
}
function renderPage(scroll=false,m46Selection){
 if(context?.page?.id==='M45')app.querySelector('form[data-form=export-records]')?.reportLoad?.abort();
 if(context?.page?.id==='M34')context.m34Export?.abort();
 const priorTaskList=context?.page?.id==='M47'&&context.taskSession===userFlow.session&&
  Array.isArray(mediaRows)&&mediaLastSync?{rows:mediaRows,stamp:mediaLastSync,session:context.taskSession}:null;
 clearTaskPress(context);
 familyLoad?.abort();mediaLoad?.abort();weatherForecastLoad?.abort();homeJobsLoad?.abort();childProfilePageLoad?.abort();clearInterval(codeTimer);clearInterval(mediaTimer);
 clearTimeout(camera.autoTimer);disposePreview?.();disposePreview=null;
 for(const p of Object.values(camera.pending))URL.revokeObjectURL(p.url);
 camera={pending:{},source:{},picks:{},issues:{},uploads:{},slot:"photo",busy:false};
 let target=match(new URL(location.href)),redirect=flowDestination(target,routes);
 if(!redirect&&target.url.pathname==='/settings/children/new')redirect='/settings';
 if(redirect){history.replaceState({},'',redirect);target=match(new URL(location.href));}
 context=target;
 if(m46Selection&&target.page?.id==='M46')context.m46Selection=m46Selection;
 mainTabResume.use(tabScope());useMediaScrollScope();
 const display=readDeviceDisplay(userFlow.session.account?.id,state.settings);
 document.documentElement.dataset.scale=display.displayScale;
 document.documentElement.dataset.motion=display.motion;
 const inOutfitEditor=context.page?.id==='M15';
 if(inOutfitEditor)context.outfitEditor=editOutfitView(context);else outfitMemory=null;
 const inEditor=context.page?.id==='M11';
 const editorCapture=context.page?.id==='M10'&&context.url.searchParams.get('editor')==='1';
 if(inEditor)context.editor=editorView(context);
 if(!inEditor&&!editorCapture||context.editor&&editorMemory?.key!==context.editor.key)editorMemory=null;
 stageRequest?.abort();stageRequest=null;stage?.dispose();stage=null;stageToken++;
 if(sheet.open)sheet.close();sheet.removeAttribute('aria-labelledby');
 if(isFamily(context)){
  const current=context;userFlow.page=null;
  const ctl=new AbortController();familyLoad=ctl;
  app.innerHTML=familyView(current);pageFrame(current);
  if(scroll)scrollTo(0,0);
  if(current.page.id==='M06'){codeTimer=setInterval(updateCode,300);updateCode();}
  if(current.page.id==='M07')updateSetupBusy();
  if(current.page.id==='M49')void refreshFamilyDevices(current,ctl);
  const session=userFlow.session,active=()=>context===current&&familyLoad===ctl&&!ctl.signal.aborted&&userFlow.session===session;
  if(['M41','M42'].includes(current.page.id))loadFamily(current,ctl.signal).then(async data=>{
    if(!active())return;
    if(current.page.id==='M42'&&data.status==='member'){
     const joined=data.memberSession,account=joined?.account;
     if(joined?.mode===session.mode&&account?.id===session.account?.id&&account?.home){
      if(account.home===session.account.home){go('/today',{replace:true});return;}
      // Another tab can accept after this page read the session. Scope the first read to that exact account and house.
      try{
       const deadline=setTimeout(()=>ctl.abort(),10000);
       const ready=await loadJoinedFamily(JSON.stringify([account.id,account.home]),active,ctl.signal,householdReadScope(joined)).finally(()=>clearTimeout(deadline));
       if(ready&&active()){userFlow.session=joined;go('/today',{replace:true});return;}
      }catch{}
      if(context!==current||familyLoad!==ctl||userFlow.session!==session)return;
     }
    }
    if(current.page.id==='M41'&&userFlow.inviteId&&!data.invites?.some(v=>v.id===userFlow.inviteId))clearInviteShare();
    userFlow.page=data;app.innerHTML=familyView(current);pageFrame(current);
  }).catch(e=>{if(e.name!=='AbortError'&&context===current){document.querySelector('main').innerHTML='<p class="family-soft">'+tx(e.message)+'</p><a class="btn" href="'+tx(location.pathname)+'">重试</a>';}});
  return;
 }
 if(userFlow.session.mode==='mail'&&userFlow.session.account?.role!=='admin'&&['M45','M46'].includes(context.page?.id)){
  app.innerHTML='<main class="m51-main">'+view({...context,page:{id:'M51'},errorKind:'forbidden',settingsIdentity:userFlow.session,sourceAllowed:errorSourceAllowed})+'</main>';
 pageFrame({page:{id:'M51'},url:new URL(location.href)});
  return;
 }
 const profileScope=editorChildProfileScope(),profileId=childProfile(state.settings).id;
 if(context.page?.id==='M39'&&!context.url.pathname.endsWith('/new')&&['home',profileId].includes(context.id)&&profileScope&&!hasEditorChildProfile(profileScope)){
  const target=context,session=userFlow.session,ctl=new AbortController();childProfilePageLoad=ctl;
  const active=()=>context===target&&userFlow.session===session;
  app.innerHTML='<main class="m39-main"><header class="m39-head"><a href="/settings" aria-label="返回设置">'+icon('back')+'</a><h1>宝宝资料</h1></header><p role="status" data-editor-profile-status>正在读取宝宝资料…</p><button type="button" data-action="m39-editor-profile-retry" class="btn" hidden>重新读取</button></main>';
  pageFrame(context);
  if(scroll)scrollTo(0,0);
  const deadline=setTimeout(()=>ctl.abort(),9000);
  void loadEditorChildProfile(profileScope,profileId,active,ctl.signal).then(done=>{
   if(done&&active())render(scroll);
  }).catch(()=>{
   if(!active())return;
   app.querySelector('[data-editor-profile-status]').textContent='宝宝资料暂未读到。请重新读取，不会把空资料当成当前档案。';
   app.querySelector('[data-action=m39-editor-profile-retry]').hidden=false;
  }).finally(()=>clearTimeout(deadline));
  return;
 }
 const pageId=context.page?.id||'M51';
 const m17=pageId==='M17',m20=pageId==='M20',m11=pageId==='M11',m10=pageId==='M10';
 const today=pageId==='M01',tryPage=pageId==='M02',shelfPage=pageId==='M03',m52=pageId==='M52';
 const m48=pageId==='M48',m47=pageId==='M47',m44=pageId==='M44',m43=pageId==='M43';
 const m40=pageId==='M40',m37=pageId==='M37',m36=pageId==='M36',m35=pageId==='M35';
 const m32=pageId==='M32',m30=pageId==='M30',m23=pageId==='M23',m21=pageId==='M21';
 const kind=m10?'garments':m21?'books':null;
 camera.target=kind?captureTarget(context.url.searchParams,kind,one):null;
 camera.slot=kind?captureSlot(context.url.searchParams,kind):'photo';
 camera.kind=kind;
 if(kind==='garments')camera.childId=state.settings.childId||'home';
 const stored=camera.target?.row||(context.page?.id==='M32'?one('observations',context.id):null);
 camera.source=Object.fromEntries(captureSlots(kind).filter(([k])=>stored?.[k]).map(([k])=>[k,stored[k]]));
 const batch=pageId==='M09'&&context.url.searchParams.get('batch')==='1'&&userFlow.session.account?.role!=='viewer';
 const baseClass={M01:'today',M02:'try',M45:'data'}[pageId]||pageId.toLowerCase();
 const mainClass=(isMedia(context)?'media-main ':'')+baseClass+'-main'+(batch?' is-batch':'');
 const content=isMedia(context)?(pageId==='M13'?taskLoading():'<p class="notice">正在读取…</p>'):view({
  ...context,sourceAllowed:errorSourceAllowed,
  settingsIdentity:['M38','M43','M44','M50','M51','M52'].includes(pageId)?userFlow.session:null,
  appVersion:pageId==='M50'?manifest.appVersion:null,display:m43?display:null,
  weatherForecastEnabled:manifest.weatherForecast===true,forecastCities:manifest.forecastCities,
  catalogLookupAvailable:manifest.catalogLookupAvailable===true,canEdit:userFlow.session.account?.role!=='viewer',
  canExport:userFlow.session.mode==='local'||userFlow.session.account?.role==='admin'
 });
 const markup=`<main class="${mainClass}">${content}</main>`;
 mountPage(app,markup);
 pageFrame(context);
 bindCurrentWeather();
 if(shelfPage)bindShelfThemeRail();
 if(m40)bindAISettings(app);
 if(m44||m11||m10){
  const main=app.querySelector('main'),settings=showAIStatus(main);
  if(m11)bindIntake(main,context,settings);
 }
 if(m21){
  const c=camera,main=app.querySelector('main'),check=main.querySelector('[data-book-ai]');
  updateBookPhotoJob(c);
  if(check){
   check.onchange=()=>updateBookPhotoJob(c);
   showAIStatus(main).then(flags=>{if(main.isConnected&&flags?.vision){c.bookAI=flags;updateBookPhotoJob(c);}});
  }
 }
 if(context.page?.id==='M18'){
  const f=app.querySelector('form[data-form=weather]');
  if(f)f.dataset.m18Initial=JSON.stringify([...new FormData(f)]);
 }
 if(m17){const f=app.querySelector('form[data-form=wear]');if(f)f.dataset.m17Initial=JSON.stringify(editorSnapshot(f));}
 if(m32){const f=app.querySelector('form[data-form=observation]');if(f)f.m32Initial=observationDraft(f);}
 if(context.page?.id==='M45'){
  const receipt=recentReportBySession.get(userFlow.session),f=app.querySelector('form[data-form=export-records]');
  if(receipt?.scope===exportScope(userFlow.session)&&f)paintRecentExport(f,receipt,true);
 }
 if(m43){const f=app.querySelector('form[data-form=preferences]');if(f){f.dataset.m43Initial=JSON.stringify(editorSnapshot(f));f.dataset.m43Shared=JSON.stringify(sharedPreferenceFields(new FormData(f)));}}
 if(m30){
  const f=app.querySelector('form[data-form=reading]');
  if(f)f.dataset.m30Initial=JSON.stringify(editorSnapshot(f));
 }
 if(m35){
  const f=app.querySelector('#m35-editor');
  if(f){purchaseEditorSync(f);f.dataset.m35Initial=purchaseEditSnapshot(f);f.dataset.m35Category=f.elements.category.value;}
 }

 if(m36){
  const panel=app.querySelector('#m36-panel'),form=panel?.querySelector('form[data-form=refund]');
  if(form)form.dataset.m36Initial=JSON.stringify(editorSnapshot(form));
  if(panel)requestAnimationFrame(()=>{if(panel.isConnected)panel.scrollIntoView({block:'nearest'});});
 }
 if(m37){const f=app.querySelector('form[data-form=m37]');if(f)f.m37Initial=JSON.stringify([...snapshotPriceForm(f)]);}
 if(m23){const f=document.querySelector('#m23-editor');if(f){updateBookEditor(f);f.dataset.initial=JSON.stringify(editorSnapshot(f));
  const choice=f.elements.useOriginal,cover=app.querySelector('img.m23-cover');
   if(choice){
    const book=one('drafts',f.dataset.id);
    choice.onchange=()=>{
     const src=choice.checked?book.bookOriginal:book.photo;
     if(cover&&pic(src))cover.src=src;
     f.querySelector('[data-cover-choice]').textContent=choice.checked?'上架使用实拍封面':'上架使用重绘封面';
    };
    choice.onchange();
  }
  if(f.dataset.draft==='yes'&&context.url.searchParams.has('bookJob'))void watchBookIntake(f,context);
 }}

 if(isMedia(context)){
  mediaRows=null;mediaLastSync=null;mediaBusy=false;
  if(context.page.id==='M47'&&priorTaskList&&priorTaskList.session===userFlow.session){
   context.taskSession=priorTaskList.session;
   mediaLastSync=priorTaskList.stamp;
   paintMedia(context,priorTaskList.rows);
   const sync=app.querySelector('[data-m47-synced]');
   if(sync)sync.textContent='上次同步 '+mediaLastSync;
  }
  if(['M13','M47'].includes(context.page.id)){
   mediaTimer=setInterval(()=>{if(!document.hidden)void fetchMedia();},2500);
   if(!document.hidden)void fetchMedia();
  }else void fetchMedia();
 }
 if(today&&userFlow.session.account?.role!=='viewer')void loadHomePending(context,app.querySelector('[data-home-pending]'));
 if(m52&&userFlow.session.account?.role!=='viewer'){
  const current=context,session=userFlow.session;
  info('jobs').then(rows=>{
   if(context!==current||userFlow.session!==session)return;
   const active=rows.filter(j=>j.kind==='drafts'&&['queued','running','needs_review','cancel_requested'].includes(j.status));
   for(const el of app.querySelectorAll('[data-m52-draft]:not([data-m52-state="saved"])')){
    const job=active.find(j=>j.target===el.dataset.m52Draft);if(!job)continue;
    const type=current.url.searchParams.get('type'),source=['book','garment'].includes(type)?type:'all';
    const q=new URLSearchParams({fromDraftShelf:source}),fromToday=homePendingBack(current.url.searchParams);
    const scopePrefix=fromToday?'today-':'';
    if(fromToday)q.set('fromToday','pending');
    if(current.url.searchParams.get('manage')==='1')q.set('draftManage','1');
    const draft=one('drafts',job.target);
    if(draft?.kind==='books')q.set('draftShelf',scopePrefix+(source==='book'?'book':'all'));
    if(draft?.kind==='garments'){q.set('from','drafts');q.set('draftType',scopePrefix+(source==='garment'?'garment':'all'));}
    const a=document.createElement('a');a.href='/tasks/'+encodeURIComponent(job.id)+'?'+q;a.innerHTML=icon('observation');
    a.append(document.createTextNode(job.status==='needs_review'?'素材待确认':'查看素材任务'));
    el.dataset.m52State='task';el.replaceChildren(a);
   }
  }).catch(()=>{});
 }
 if(context.page?.id==='M02'&&context.url.searchParams.get('view')==='3d'){
  const launch=app.querySelector('[data-action=open-stage]');if(launch)queueMicrotask(()=>{if(launch.isConnected)launch.click();});
 }
 if(tryPage&&context.url.searchParams.get('replace')==='1'&&one('outfits',context.url.searchParams.get('outfitId'))){
  const launch=app.querySelector('[data-action=pick-garment]');if(launch)queueMicrotask(()=>{if(launch.isConnected)launch.click();});
 }
 if(m17){const rail=app.querySelector('.m17-timeline');const selected=rail?.querySelector('.m17-tick.active');if(selected&&selected.offsetTop+selected.offsetHeight>rail.clientHeight)rail.scrollTop=Math.max(0,selected.offsetTop-47);}
 if(scroll){
  scrollTo(0,0);
  const target=document.getElementById(context.url.hash.slice(1));
  if(target){
   if(target.tagName==='DETAILS')target.open=true;
   const focusOptions={preventScroll:true},group=m20?target.closest('.m20-members'):null;
   if(group){group.open=true;target.querySelector('a[href]')?.focus(focusOptions);}
   if(m20&&target.matches('.m20-card'))target.querySelector('a.m20-row,.m20-row > a')?.focus(focusOptions);
   if(m48&&target.matches('.m48-row'))target.querySelector('.m48-item-title')?.focus(focusOptions);
   if(m17&&target.id==='wear-detail')target.focus(focusOptions);
   target.scrollIntoView({block:'start'});
  }
 }

}
function loadHomePending(current,node){
 if(!node)return;
 const ctl=new AbortController();homeJobsLoad=ctl;
 let timedOut=false;
 const timer=setTimeout(()=>{timedOut=true;ctl.abort();},10000);
 const active=()=>context===current&&homeJobsLoad===ctl;
 const valid=new Set(['queued','running','needs_review','cancel_requested','failed']);
 return info('jobs',undefined,ctl.signal).then(rows=>{
  if(!active())return;
  if(timedOut)throw Error('读取任务列表超时');
  const drafts=new Set(list('drafts').map(x=>x.id)),unlinked=new Set(),covered=new Set();
  for(const j of rows){
   if(!valid.has(j.status))continue;
   if(j.kind==='drafts'&&drafts.has(j.target)){covered.add(j.target);continue;}
   unlinked.add(j.id);
  }
  const total=drafts.size+unlinked.size,wasHidden=node.hidden;
  node.hidden=!total;
  if(total&&wasHidden&&current.url.hash==='#today-pending'&&window.scrollY===0)
   requestAnimationFrame(()=>{if(active()&&node.isConnected&&!node.hidden&&window.scrollY===0)node.scrollIntoView({block:'nearest'});});
  node.querySelector('[data-home-count]').textContent=total?'录入待办 '+total+' 项':'';
  node.querySelector('[data-home-drafts]').textContent='草稿 '+drafts.size+' 份';
  node.querySelector('[data-home-jobs]').textContent='素材任务 '+(unlinked.size+covered.size)+' 项';
  node.dataset.synced='yes';
 }).catch(e=>{
  if(!active()||ctl.signal.aborted&&!timedOut)return;
  const count=list('drafts').length,restricted=!timedOut&&[401,403].includes(e.status);
  const drafts=node.querySelector('[data-home-drafts]'),jobs=node.querySelector('[data-home-jobs]');
  node.hidden=restricted&&!count;
  node.querySelector('[data-home-count]').textContent=count?'草稿 '+count+' 份'+(restricted?'':' · 任务暂未同步'):restricted?'':'任务暂未同步';
  if(count)drafts.textContent='草稿 '+count+' 份';
  else drafts.remove();
  if(restricted)jobs.remove();
  else{
   jobs.textContent='查看任务中心';
   if(!count)node.open=true;
  }
  node.dataset.synced=restricted?'restricted':'unavailable';
 }).finally(()=>{
  clearTimeout(timer);
  if(homeJobsLoad===ctl)homeJobsLoad=null;
 });
}
function photoSelectionRows(root,assets){
 const versions=new Map(assets.map(x=>[x.id,x.version]));
 return Array.from(root.querySelectorAll('form[data-form=media-cleanup-review] [name=asset]'),input=>[input,versions.get(input.value)]);
}
const photoSelectionSignature=rows=>JSON.stringify(rows.map(([input,version])=>[input.value,version]).sort());
function keepPhotoScopeChoices(link){
 const from=context.url,to=new URL(link.href);
 if(!Array.isArray(mediaRows)||mediaBusy||to.pathname!==from.pathname||
    !(userFlow.session.mode==='local'||userFlow.session.account?.role==='admin'))return null;
 // Only the two tabs which show the same photo set are eligible.
 if(![from,to].every(u=>u.searchParams.getAll('type').length<=1&&['','photo'].includes(u.searchParams.get('type')||'')&&
    u.searchParams.getAll('manage').length===1&&u.searchParams.get('manage')==='1')||
    from.searchParams.get('type')===to.searchParams.get('type'))return null;
 const comparable=u=>{const p=new URLSearchParams(u.search);p.delete('type');p.sort();return String(p);};
 if(comparable(from)!==comparable(to))return null;
 const rows=photoSelectionRows(app,mediaRows),picked=rows.filter(([input])=>input.checked).map(([input])=>input.value);
 if(!picked.length||rows.some(([,version])=>typeof version!=='string'))return null;
 const session=userFlow.session;
 const scope=JSON.stringify([session.account?.id,session.mode==='local'?null:session.account?.home]);
 return {session,scope,picked,signature:photoSelectionSignature(rows)};
}
function paintMedia(current,x){
 const main=app.querySelector('main'),initial=mediaRows===null;
 if(JSON.stringify(mediaRows)!==JSON.stringify(x)||main.querySelector('[data-media-error]')){
  const focus=main.contains(document.activeElement)?document.activeElement:null;
  const action=focus?.dataset.action,value=focus?.dataset.value,href=focus?.getAttribute('href');
  const timelineOpen=main.querySelector('.m13-events')?.open;
  if(current.page.id==='M55'){stageRequest?.abort();stageRequest=null;stage?.dispose();stage=null;stageToken++;}
  mediaRows=x;main.innerHTML=current.page.id==='M55'?modelPage(current,x,one('garments',current.id),userFlow.session.account?.role==='admin'):mediaView(current,x,userFlow.session.account?.role);
    pageFrame(current);
  if(current.page.id==='M55')main.querySelector('[data-auto-stage]')?.click();
  const selection=current.m46Selection;
  if(selection){
   delete current.m46Selection;
   const rows=photoSelectionRows(main,x);
   if(selection.session===userFlow.session&&photoSelectionSignature(rows)===selection.signature){
    const checked=rows.map(([input])=>input).filter(input=>selection.picked.includes(input.value));
    for(const input of checked)input.checked=true;
    checked[0]?.dispatchEvent(new Event('change',{bubbles:true}));
   }
  }
  const events=main.querySelector('.m13-events');
  if(timelineOpen&&events)events.open=true;
  if(initial&&current.page.id==='M47'&&current.url.hash){
   const target=document.getElementById(current.url.hash.slice(1));
   if(target?.classList.contains('m47-returned'))target.scrollIntoView({block:'nearest'});
  }
  if(initial&&['M46','M47'].includes(current.page.id)&&!current.url.hash)restoreMediaScroll(current,main);
  if(current.page.id==='M46'&&/^#asset-photo-[-A-Za-z0-9_]{1,100}$/.test(current.url.hash)){
   const target=document.getElementById(current.url.hash.slice(1));
   if(target?.matches('.m46-photos .media-asset')){
    target.classList.add('m46-returned');
    if(initial){
     target.scrollIntoView({block:'nearest',behavior:'instant'});
     target.querySelector('.m46-preview')?.focus({preventScroll:true});
    }
   }else{
    current.url.hash='';
    history.replaceState(history.state,'',current.url.pathname+current.url.search);
   }
  }
  if(focus?.matches('.m13-events>summary')){
   const next=events?.querySelector(':scope > summary')||main.querySelector('.m13-sync [data-action=media-refresh]');
   next?.focus({preventScroll:true});
  }else if(action||href){
   const replacement=[...main.querySelectorAll('[data-action],a[href]')].find(b=>action?b.dataset.action===action&&b.dataset.value===value:b.getAttribute('href')===href);
   if(replacement)replacement.focus({preventScroll:true});
   else if(current.page.id==='M47'&&focus?.matches('.m47-task')){
    const next=main.querySelector('.m47-filters [aria-current="page"]')||main.querySelector('.m47-filters a');
    next?.focus();
   }
  }
 }
}
// Keep task navigation links stable between a touch down and its click.
// A list insertion or changing result text can move the pressed link.
function clearTaskPress(page){
 const press=page?.taskPress;
 if(!press)return;
 clearTimeout(press.release);
 delete page.taskPress;
}
function deferTaskPaint(page,session,paint){
 const press=page.taskPress;
 if(!press||press.session!==session)return false;
 press.paint=paint;
 return true;
}
function releaseTaskPress(page,press,delay){
 clearTimeout(press.release);
 press.release=setTimeout(()=>{
  if(page.taskPress!==press||press.pointers.size)return;
  clearTaskPress(page);
  if(context===page&&userFlow.session===press.session)press.paint?.();
 },delay);
}
document.addEventListener('pointerdown',e=>{
 const page=context,session=userFlow.session;
 if(!['touch','pen'].includes(e.pointerType)||e.button!==0)return;
 const selector=page?.page?.id==='M47'?'.m47-task':
  page?.page?.id==='M13'&&mediaRows?.type==='photo-check'?'.m13-actions a[href],.m13-back[href],.m13-all[href]':null;
 if(!selector||!e.target.closest?.(selector))return;
 if(page.taskPress?.session!==session)clearTaskPress(page);
 const press=page.taskPress??={session,pointers:new Set()};
 clearTimeout(press.release);
 press.pointers.add(e.pointerId);
},true);
for(const type of ['pointerup','pointercancel'])document.addEventListener(type,e=>{
 const page=context,press=page?.taskPress;
 if(press?.pointers.delete(e.pointerId)&&!press.pointers.size)
  releaseTaskPress(page,press,type==='pointercancel'?0:380);
},true);
document.addEventListener('click',()=>{
 const page=context,press=page?.taskPress;
 if(press&&!press.pointers.size)releaseTaskPress(page,press,0);
},true);
async function fetchMedia(){
 if(!isMedia(context)||mediaBusy)return;
 const current=context,session=userFlow.session,ctl=new AbortController();mediaLoad=ctl;mediaBusy=true;
 let timedOut=false;
 const timeoutMessage={M13:'读取任务详情超时',M46:'读取照片列表超时',M47:'读取任务列表超时'}[current.page.id];
 const timeout=timeoutMessage?setTimeout(()=>{timedOut=true;ctl.abort();},10000):null;
 try{
  const selection=current.m46Selection;
  const x=current.page.id==='M46'?await fetch('/api/media',{signal:ctl.signal,cache:'no-store',headers:{
   'x-he-cleanup-scope':selection?.scope||JSON.stringify([session.account?.id,session.mode==='local'?null:session.account?.home])
  }}).then(async response=>{
   if(!response.ok)throw Object.assign(Error('未能核对照片范围'),{status:response.status});
   const rows=await response.json();if(!Array.isArray(rows))throw Error('未能核对照片范围');
   return rows;
  }):await loadMedia(current,ctl.signal);
  if(timedOut)throw Error(timeoutMessage);
  if(context!==current||mediaLoad!==ctl||userFlow.session!==session)return;
  // Validate before queuing a later repaint, so malformed responses follow the
  // existing retry path and cannot overwrite the last known good task state.
  if(current.page.id==='M47'&&(!Array.isArray(x)||x.some(job=>typeof job?.id!=='string'||typeof job.status!=='string')))
   throw Error('任务列表格式不正确');
  if(current.page.id==='M13'&&(x?.id!==current.id||!Array.isArray(x.pins)||
     x.pins.some(pin=>!/^\/api\/media\/[0-9a-f-]{36}\/preview$/.test(pin?.preview||''))||
     x.events!=null&&(!Array.isArray(x.events)||x.events.some(event=>!event||typeof event!=='object'))))
   throw Error('任务详情格式不正确');
  if(current.page.id==='M13'&&current.photoOperationReceipt?.session===session&&
     current.photoOperationReceipt.id===x.id&&x.type==='photo-check')delete current.photoOperationReceipt;
  if(current.page.id==='M47')current.taskSession=session;
  if(current.page.id==='M46')delete current.m46NeedsRefresh;
  const stamp=new Intl.DateTimeFormat('zh-CN',{timeStyle:'short',timeZone:'Asia/Shanghai'}).format(new Date());
  const paint=()=>{
   mediaLastSync=stamp;
   paintMedia(current,x);
   const sync=app.querySelector('[data-m47-synced],[data-m13-synced]');
   if(sync)sync.textContent='最近同步 '+mediaLastSync;
  };
  if(!deferTaskPaint(current,session,paint))paint();
 }catch(e){
  if(context!==current||mediaLoad!==ctl||userFlow.session!==session||e.name==='AbortError'&&!timedOut)return;
  delete current.m46Selection;
  const paint=()=>{
   const main=app.querySelector('main'),msg='暂未同步：'+tx(timedOut?timeoutMessage:e.message)+' '+control('重新加载','media-refresh','','tiny');
   if(['M46','M47'].includes(current.page.id)&&[401,403].includes(e.status)){
    mediaRows=null;mediaLastSync='';delete current.taskSession;
    const photos=current.page.id==='M46';
    if(photos){if(sheet.open)sheet.close();sheet.replaceChildren();}
    main.innerHTML='<p data-media-error class="notice" role="status">暂不能查看'+(photos?'照片':'任务')+'：登录状态或权限已变化。'+control('重新读取','media-refresh','','tiny')+'</p>';
    pageFrame(current);
   }else if(current.page.id==='M13'&&[401,403,404].includes(e.status)){
    mediaRows=null;
    main.innerHTML=taskLoading(msg);
    pageFrame(current);
   }else{
    if(mediaRows&&!main.querySelector('[data-media-error]'))main.insertAdjacentHTML('afterbegin','<p data-media-error class="notice">'+msg+'，保留 '+tx(mediaLastSync||'上次')+' 的'+(current.page.id==='M46'?'照片列表':'任务状态')+'。</p>');
    if(!mediaRows)main.innerHTML=current.page.id==='M13'?taskLoading(msg):'<p data-media-error class="notice">'+msg+'</p>';
    pageFrame(current);
   }
  };
  if(current.page.id==='M47'&&[401,403].includes(e.status)||current.page.id==='M13'&&[401,403,404].includes(e.status)){
   clearTaskPress(current);
   paint();
  }else if(!deferTaskPaint(current,session,paint))paint();
 }finally{if(timeout!==null)clearTimeout(timeout);if(context===current&&mediaLoad===ctl)mediaBusy=false;}
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&['M13','M47'].includes(context?.page?.id))clearTaskPress(context);
 if(!document.hidden&&['M13','M47'].includes(context?.page?.id))void fetchMedia();
});
window.addEventListener('popstate',event=>{
 if(publicHelpOnly){location.reload();return;}
 const next=match(new URL(location.href));
 const mediaPosition=['M46','M47'].includes(next.page?.id)&&!next.url.hash&&useMediaScrollScope()?mediaScrollMemory.get(event.state?.heMediaScroll):null;
 const editor=context?.page?.id==='M11'?context.editor:null;
 const f=editor&&app.querySelector('#m11-editor');
 const outfit=context?.page?.id==='M15'?context.outfitEditor:null;
 const outfitForm=outfit&&app.querySelector('#m15-editor');
 const observationForm=context?.page?.id==='M32'&&app.querySelector('form[data-form=observation]');
 const bookForm=context?.page?.id==='M23'&&app.querySelector('#m23-editor');
 const preferencesForm=context?.page?.id==='M43'&&app.querySelector('form[data-form=preferences]');
 const childProfileForm=context?.page?.id==='M39'&&app.querySelector('#m39-profile');
 const readingForm=context?.page?.id==='M30'&&app.querySelector('form[data-form=reading]');
 const wearForm=context?.page?.id==='M17'&&app.querySelector('form[data-form=wear]');
 const purchaseForm=context?.page?.id==='M35'&&app.querySelector('#m35-editor');
 const refundPage=context?.page?.id==='M36'&&context.url.searchParams.get('panel')==='refund-new';
 const weatherForm=context?.page?.id==='M18'&&app.querySelector('form[data-form=weather]');
 const photoCapturePage=context?.page?.id==='M21'&&camera.kind==='books'||context?.page?.id==='M10'&&camera.kind==='garments';
 const explicit=discardHistoryEditor===context;discardHistoryEditor=null;
 // Keep one in-document history snapshot only, scoped to this edit URL and family.
 const historyValues=(kind,values)=>({kind,scope:tabScope(),session:userFlow.session,href:context.url.href,values});
 const pendingIntake=context.m11HistoryIntake||f?.m11IntakeDraft;
 if(pendingIntake&&context.page?.id==='M11'&&next.url.href!==context.url.href){
  historyEditorMemory=historyValues('garment-intake',pendingIntake);
 }else if(f&&next.url.href!==context.url.href){
  const saved=editor.inventory?one('drafts',garmentEditDraftId(editor.id)):null;
  historyEditorMemory=!f.dataset.saving&&hasUnsavedGarmentEditor(f,editor,saved)?historyValues('garment',keepEditor(f,editor)):null;
 }else if(outfitForm&&next.url.href!==context.url.href){
  if(!explicit&&!outfit.prior&&outfit.creationAttempt){
   historyEditorMemory=historyValues('outfit',{...keepOutfitHistory(outfit),creationAttempt:outfit.creationAttempt,historyReceipt:true});
  }else if(explicit||outfit.busy||outfitForm.querySelector('fieldset')?.disabled)historyEditorMemory=null;
  else{
   readOutfitFields(outfit);
   historyEditorMemory=outfitInputChanged(outfit)?historyValues('outfit',keepOutfitHistory(outfit)):null;
  }
 }else if(observationForm&&next.url.href!==context.url.href){
  const recovering=observationForm.m32HistoryReceipt||observationForm.m32Uncertain||
   (observationForm.getAttribute('aria-busy')==='true'&&observationForm.m32Last);
  const id=observationForm.dataset.requestId,receiptId=!observationForm.dataset.id&&id&&
   /^[A-Za-z0-9_-]{1,100}$/.test(id)&&(recovering?.id===id||recovering?.next?.id===id)?id:null;
  const content=receiptId||!camera.busy&&!observationForm.m32Uncertain&&!observationForm.dataset.conflict?
   keepObservationHistory(observationForm,receiptId&&camera.busy?recovering.input:undefined):null;
  const snapshot=receiptId?{id:'',revision:observationForm.dataset.revision,patch:{},...content,receiptId}:content;
  historyEditorMemory=snapshot?historyValues('observation',snapshot):null;
 }else if((bookForm||context.m23IntakeHistory)&&next.url.href!==context.url.href){
  const held=context.m23IntakeHistory;
  const snapshot=held?{...held,session:null,resume:null,target:null}:bookForm.m23IntakeReceipt||
   (bookForm.getAttribute('aria-busy')!=='true'&&!bookForm.dataset.refreshing&&keepBookHistory(bookForm));
  historyEditorMemory=snapshot?historyValues('book',snapshot):null;
 }else if(preferencesForm&&next.url.href!==context.url.href){
  const snapshot=preferencesForm.dataset.saving?preferencesForm.m43ReceiptDraft:keepPreferenceHistory(preferencesForm);
  historyEditorMemory=snapshot?historyValues('preferences',snapshot):null;
 }else if(childProfileForm&&next.url.href!==context.url.href){
  const snapshot=keepChildProfileHistory(childProfileForm);
  historyEditorMemory=snapshot?historyValues('child-profile',snapshot):null;
 }else if(context.page?.id==='M24'&&next.url.href!==context.url.href&&(context.m24CustodyHistory||context.m24CustodyDraft)){
  historyEditorMemory=historyValues('book-custody',context.m24CustodyHistory||context.m24CustodyDraft);
 }else if(context.page?.id==='M19'&&next.url.href!==context.url.href&&(context.m19HistoryReceipt||context.m19HistoryDraft)){
  historyEditorMemory=historyValues('reminder-ack',context.m19HistoryReceipt||context.m19HistoryDraft);
 }else if(readingForm&&next.url.href!==context.url.href){
  const snapshot=keepReadingHistory(readingForm);
  historyEditorMemory=snapshot?historyValues('reading',snapshot):null;
 }else if(wearForm&&next.url.href!==context.url.href){
  const snapshot=!explicit&&!context.wearDeleting&&keepWearHistory(wearForm);
  historyEditorMemory=snapshot?historyValues('wear',snapshot):null;
 }else if(purchaseForm&&next.url.href!==context.url.href){
  const snapshot=keepPurchaseHistory(purchaseForm);
  historyEditorMemory=snapshot?historyValues('purchase',snapshot):null;
 }else if(refundPage&&next.url.href!==context.url.href){
  const snapshot=keepRefundHistory();
  historyEditorMemory=snapshot?historyValues('refund',snapshot):null;
 }else if(weatherForm&&next.url.href!==context.url.href){
  const returningPending=historyEditorMemory?.kind==='weather'&&historyEditorMemory.href===next.url.href&&
   historyEditorMemory.session===userFlow.session&&historyEditorMemory.scope===tabScope()&&historyEditorMemory.values.receipt;
  if(!returningPending){
   const snapshot=!explicit&&keepWeatherHistory(weatherForm);
   historyEditorMemory=snapshot?historyValues('weather',snapshot):null;
  }
 }
 if(photoCapturePage&&next.url.href!==context.url.href){
  const capture=keepPhotoCaptureHistory();
  photoCaptureHistoryMemory=capture?historyValues('photo-capture',capture):null;
 }
 const captureHeld=photoCaptureHistoryMemory;
 let photoCaptureReturn;
 if(captureHeld&&(captureHeld.session!==userFlow.session||captureHeld.scope!==tabScope()))photoCaptureHistoryMemory=null;
 else if(captureHeld&&next.url.href===captureHeld.href){
  photoCaptureHistoryMemory=null;
  if(['M10','M21'].includes(next.page?.id))photoCaptureReturn=captureHeld.values;
 }
 const held=historyEditorMemory;
 let garmentIntakeReturn,observationReturn,bookReturn,preferencesReturn,childProfileReturn,custodyReturn,reminderReturn,readingReturn,wearReturn,purchaseReturn,refundReturn,weatherReturn;
 if(held&&(held.session!==userFlow.session||held.scope!==tabScope()))historyEditorMemory=null;
 else if(held&&next.url.href===held.href){
  historyEditorMemory=null;
  if(held.kind==='garment'&&next.page?.id==='M11'&&held.values.key===editKey(next.url.pathname.startsWith('/wardrobe/items/'),next.id))
   editorMemory={...held.values,resumedHistory:true};
  if(held.kind==='garment-intake'&&next.page?.id==='M11'&&held.values.attempt.id===next.id)garmentIntakeReturn=held.values;
  if(held.kind==='observation'&&next.page?.id==='M32'&&held.values.id===(next.id||''))observationReturn=held.values;
  if(held.kind==='book'&&next.page?.id==='M23'&&held.values.id===next.id)bookReturn=held.values;
  if(held.kind==='preferences'&&next.page?.id==='M43')preferencesReturn=held.values;
  if(held.kind==='child-profile'&&next.page?.id==='M39')childProfileReturn=held.values;
  if(held.kind==='book-custody'&&next.page?.id==='M24'&&held.values.id===next.id)custodyReturn=held.values;
  if(held.kind==='reminder-ack'&&next.page?.id==='M19')reminderReturn=held.values;
  if(held.kind==='reading'&&next.page?.id==='M30')readingReturn=held.values;
  if(held.kind==='wear'&&next.page?.id==='M17')wearReturn=held.values;
  if(held.kind==='purchase'&&next.page?.id==='M35')purchaseReturn=held.values;
  if(held.kind==='refund'&&next.page?.id==='M36'&&held.values.id===next.id)refundReturn=held.values;
  if(held.kind==='weather'&&next.page?.id==='M18')weatherReturn=held.values;
  if(held.kind==='outfit'&&next.page?.id==='M15'&&held.values.key===editorKey(next)){
   const latest=next.id?one('outfits',next.id):null;
   if(!next.id||latest){
    const stale=held.values.stale||outfitRevision(latest)!==outfitRevision(held.values.prior);
    outfitMemory={...held.values,stale,
     issue:held.values.historyReceipt?'':stale?'搭配已从另一页更新，已恢复你的输入，请先核对。':'已恢复本页未保存的搭配，衣柜和穿着记录未改动。'};
   }
  }
 }
 render(true);
 if(mediaPosition&&context?.page?.id===mediaPosition.page&&context.url.href===next.url.href)context.mediaHistoryScroll=mediaPosition;
 if(garmentIntakeReturn&&context?.page?.id==='M11'&&context.url.href===held.href&&held.session===userFlow.session&&held.scope===tabScope())
  restoreGarmentIntakeHistory(garmentIntakeReturn);
 if(observationReturn&&context?.page?.id==='M32'&&context.url.href===held.href&&held.session===userFlow.session&&held.scope===tabScope())
  restoreObservationHistory(observationReturn);
 if(bookReturn&&context?.page?.id==='M23'&&context.url.href===held.href&&held.session===userFlow.session&&held.scope===tabScope())
  (bookReturn.receipt?restoreBookIntakeHistory:restoreBookHistory)(bookReturn);
 if(preferencesReturn&&context?.page?.id==='M43'&&context.url.href===held.href&&held.session===userFlow.session&&held.scope===tabScope())
  restorePreferenceHistory(preferencesReturn);
 if(childProfileReturn&&context?.page?.id==='M39'&&context.url.href===held.href&&held.session===userFlow.session&&held.scope===tabScope())
  restoreChildProfileHistory(childProfileReturn);
 if(custodyReturn&&context?.page?.id==='M24'&&context.url.href===held.href&&held.session===userFlow.session&&held.scope===tabScope())
  restoreCustodyHistory(custodyReturn);
 if(reminderReturn&&context?.page?.id==='M19'&&context.url.href===held.href&&held.session===userFlow.session&&held.scope===tabScope())
  restoreReminderHistory(reminderReturn);
 if(readingReturn&&context?.page?.id==='M30'&&context.url.href===held.href&&held.session===userFlow.session&&held.scope===tabScope())
  restoreReadingHistory(readingReturn);
 if(wearReturn&&context?.page?.id==='M17'&&context.url.href===held.href&&held.session===userFlow.session&&held.scope===tabScope())
  restoreWearHistory(wearReturn);
 if(purchaseReturn&&context?.page?.id==='M35'&&context.url.href===held.href&&held.session===userFlow.session&&held.scope===tabScope())
  restorePurchaseHistory(purchaseReturn);
 if(refundReturn&&context?.page?.id==='M36'&&context.url.href===held.href&&held.session===userFlow.session&&held.scope===tabScope())
  restoreRefundHistory(refundReturn);
 if(weatherReturn&&context?.page?.id==='M18'&&context.url.href===held.href&&held.session===userFlow.session&&held.scope===tabScope())
  restoreWeatherHistory(weatherReturn);
 if(photoCaptureReturn&&['M10','M21'].includes(context?.page?.id)&&context.url.href===captureHeld.href&&captureHeld.session===userFlow.session&&captureHeld.scope===tabScope())
  restorePhotoCaptureHistoryNotice(photoCaptureReturn);
});
let shelfCoverErrorID=0;
app.addEventListener('error',e=>{if(e.target.matches?.('img.m30-cover')){const span=document.createElement('span');span.className='m30-cover m30-placeholder';span.setAttribute('aria-label','封面暂时无法显示');span.textContent='封面暂不可用';e.target.replaceWith(span);}if(e.target.matches?.('img.m29-cover')){const span=document.createElement('span');span.className='m29-cover m29-fallback';span.setAttribute('aria-label','封面暂时无法显示');const label=document.createElement('small');label.textContent='封面暂不可用';span.append(label);e.target.replaceWith(span);}if(e.target.matches?.('img.m25-cover,img.m26-cover,img.m27-cover')){const stem=e.target.matches('.m25-cover')?'m25':e.target.matches('.m26-cover')?'m26':'m27';const span=document.createElement('span');span.className=e.target.className+' '+stem+'-fallback unavailable-book-cover';span.setAttribute('role','img');span.setAttribute('aria-label','封面暂时无法显示');span.title='封面暂时无法显示';span.textContent='暂不可用';e.target.replaceWith(span);}if(e.target.matches?.('img.m24-cover')){const fallback=e.target.parentElement?.querySelector('.m24-empty');if(fallback){fallback.hidden=false;const message=fallback.querySelector('[data-m24-cover-message]');if(message)message.textContent='封面暂时无法显示';}e.target.remove();}if(e.target.matches?.('[data-shelf-photo]')){const cover=e.target.closest('[data-shelf-cover]');if(cover){const note=document.createElement('small');note.className='shelf-cover-unavailable';note.textContent='封面暂不可用';note.title='封面暂时无法显示';note.id='shelf-cover-error-'+(++shelfCoverErrorID);cover.append(note);const link=cover.closest('a[aria-label]');if(link)link.setAttribute('aria-describedby',[link.getAttribute('aria-describedby'),note.id].filter(Boolean).join(' '));}e.target.remove();}if(e.target.matches?.('[data-closet-photo]')){e.target.parentElement.classList.remove('has-image');e.target.remove();}},true);
app.addEventListener('error',e=>{
 const failed=e.target;
 if(failed.matches?.('img.m22-cover,img.m22-draft-photo,img.m23-cover')){
  const draft=failed.matches('.m22-draft-photo'),editor=failed.matches('.m23-cover');
  const cover=document.createElement('div'),note=document.createElement('small');
  cover.className=draft?'m22-draft-photo m22-draft-unavailable':
   editor?'m23-cover m23-cover-empty':'m22-cover m22-placeholder';
  cover.classList.add('m22-m23-cover-error');
  if(editor)cover.innerHTML=icon('book-closed');
  note.textContent=draft?'草稿封面暂不可用':'封面暂不可用';
  cover.append(note);failed.replaceWith(cover);return;
 }
 if(failed.matches?.('img.m08-title-wordmark,img.m16-original-brand,img.m16-park-wordmark,img.m30-original-wordmark,img.m54-wordmark')){
  failed.parentElement?.setAttribute('data-original-lettering-failed','');
  failed.remove();return;
 }
 const observationPhoto=failed.matches?.('img')&&failed.closest('.m32-photo-zoom');
 if(observationPhoto){
  const status=document.createElement('span'),focused=document.activeElement===observationPhoto;
  status.className='m32-preview-unavailable';
  status.textContent='观察照片暂不可用';
  observationPhoto.replaceWith(status);
  if(focused)app.querySelector('.m32-head>a')?.focus({preventScroll:true});
  return;
 }
 if(failed.matches?.('img.m31-thumb,[data-growth-feature-photo] img.m04-feature-art')){
  const feature=failed.closest('[data-growth-feature-photo]');
  const observation=feature?feature.dataset.growthFeaturePhoto==='observation':!failed.closest('.m31-reading');
  const fallback=document.createElement('span'),label=document.createElement('small');
  fallback.className=failed.className+' growth-thumb-unavailable';
  fallback.innerHTML=icon(observation?'camera':'book-open');
  label.textContent=observation?'照片暂不可用':'封面暂不可用';fallback.append(label);
  failed.replaceWith(fallback);return;
 }
 if(failed.matches?.('img.m33-thumb')){
  const failedThumb=document.createElement('span'),label=document.createElement('small');
  const observation=!!failed.closest('.m33-observed');
  failedThumb.className='m33-thumb m33-thumb-unavailable';
  failedThumb.innerHTML=icon(observation?'camera':'book-open');
  label.textContent=observation?'观察照片暂不可用':'封面暂不可用';
  failedThumb.append(label);
  const link=failed.closest('.m33-image');
  if(link)link.setAttribute('aria-label',(link.getAttribute('aria-label')||'查看成长记录')+'，'+label.textContent);
  failed.replaceWith(failedThumb);return;
 }
 if(!failed.matches?.('img.m53-cover,img.m54-cover'))return;
 const cover=document.createElement('span'),label=document.createElement('small');
 cover.className=failed.className+' catalog-cover-placeholder';
 cover.innerHTML=icon('book-open');
 label.textContent='封面暂不可用';
 cover.append(label);failed.replaceWith(cover);
},true);
function mayCloseSheet(){
 const correction=sheet.querySelector('form[data-form=m39-measure-revise]');
 if(correction){
  if(correction.dataset.saving){
   correction.querySelector('[data-m39-revise-status]').textContent='正在保存更正，请等结果。';
   return false;
  }
  return ![...correction.querySelectorAll('input')].some(input=>input.value!==input.defaultValue)||
   confirm('测量更正还有未保存的内容，要关闭吗？');
 }
 const quickOutfit=sheet.querySelector('form[data-form=room-save-outfit]');
 if(quickOutfit?.dataset.saving){
  const status=quickOutfit.querySelector('[data-room-save-status]');
  if(status){status.hidden=false;status.textContent='正在保存搭配，请稍候。';}
  return false;
 }
 const form=sheet.querySelector('form[data-form=m53-notes],form[data-form=m27-toc]');
 if(!form)return true;
 const toc=form.dataset.form==='m27-toc',name=toc?'图书目录':'想读备注';
 if(form.dataset.saving||form.dataset.tocSaving||form.dataset.tocRefreshing){
  const status=form.querySelector(toc?'[data-m27-toc-status]':'[data-m53-note-status]');
  status.hidden=false;status.textContent=toc?'正在处理目录，请等结果。':'正在保存备注，请等结果。';return false;
 }
 const input=form.elements[toc?'toc':'notes'];
 return input.value===input.defaultValue||confirm(name+'还有未保存的内容，要关闭吗？');
}
sheet.addEventListener('cancel',event=>{if(!mayCloseSheet())event.preventDefault();});
function modal(title,body){
 sheet.innerHTML=`<div class="line between"><h2 id="sheet-heading">${title}</h2>${control('关闭','close','','tiny')}</div><div class="stack">${body}</div>`;
 sheet.setAttribute('aria-labelledby','sheet-heading');
 if(!sheet.open)sheet.showModal();
}
function showPreferenceCity(form,city){
 const trigger=form.querySelector('.m43-city-trigger'),field=form.elements.city;
 if(!trigger||!field)return;
 field.value=city;
 trigger.querySelector('[data-m43-selected-city]').textContent=city?city+' · 手动选择':'手动选择或输入';
 trigger.setAttribute('aria-label',city?'选择天气城市，当前 '+city:'选择天气城市');
}
function keepPreferenceHistory(form){
 return form.m43HistoryReceipt||form.m43ReceiptDraft||(!form.m43SaveAttempted?preferenceHistoryInputs(form):null);
}
function preferenceHistoryInputs(form){
 const initial=Object.fromEntries(JSON.parse(form.dataset.m43Initial||'[]'));
 const edited=editorSnapshot(form).filter(([name,value])=>Object.hasOwn(initial,name)&&typeof value==='string'&&initial[name]!==value);
 return edited.length?{initial,edited,childId:form.dataset.child,revision:form.dataset.revision,panels:[...form.querySelectorAll('.m43-section[open]')].map(x=>x.id)}:null;
}
function restorePreferenceHistory(held){
 const form=app.querySelector('form[data-form=preferences]');
 if(!form||form.dataset.child!==held.childId)return false;
 const status=form.querySelector('[data-m43-save-status]');
 if(held.receipt){
  const button=document.createElement('button');button.type='button';button.className='btn';
  button.dataset.action='m43-history-check';button.textContent='核对上次保存';
  form.m43HistoryReceipt=held;form.dataset.m43HistoryPending='';form.m43ResumeHistory=pauseSubmittedInputs(form);
  form.removeAttribute('aria-busy');
  status.hidden=false;status.textContent='上次保存的家庭偏好尚未确认。先核对，不会再提交。';status.after(button);
  return;
 }
 const initial=Object.fromEntries(JSON.parse(form.dataset.m43Initial||'[]'));
 if(form.dataset.revision!==held.revision||JSON.stringify(initial)!==JSON.stringify(held.initial)){
  status.hidden=false;status.textContent='偏好已在别处更新，未恢复旧的未保存修改。';return false;
 }
 for(const [name,value] of held.edited){
  const field=form.elements.namedItem(name);
  if(!field||field.disabled)continue;
  if(name==='city')showPreferenceCity(form,value);
  else field.value=value;
  if(name==='displayScale')document.documentElement.dataset.scale=field.value;
  if(name==='motion')document.documentElement.dataset.motion=field.value;
 }
 for(const section of form.querySelectorAll('.m43-section'))section.open=held.panels.includes(section.id);
 status.hidden=false;status.textContent='已恢复页面输入，偏好尚未保存。';return true;
}
async function verifyPreferenceHistory(button){
 const form=button.closest('form[data-form=preferences]'),held=form?.m43HistoryReceipt,before=context,session=userFlow.session;
 if(before.page?.id!=='M43'||!held?.receipt||button.disabled)return;
 const {childId,revision,values}=held.receipt;
 const active=()=>context===before&&userFlow.session===session&&form.isConnected&&form.m43HistoryReceipt===held;
 const status=form.querySelector('[data-m43-save-status]');
 const scope=householdReadScope(session),headers=scope?{'x-he-record-scope':scope}:{};
 status.textContent='正在只读核对家庭偏好，不会再次提交…';button.disabled=true;
 try{
  const response=await fetch('/api/records/child/preferences',{cache:'no-store',headers,signal:deadlineSignal(5000)});
  if(!response.ok)throw Error('无法核对家庭偏好');
  const checked=await response.json();
  if(!active())return;
  if(checked?.childId!==childId||!Number.isInteger(checked.revision)||!checked.values)
   throw Error('无法核对家庭偏好');
  if(checked.revision===revision&&Number(form.dataset.revision)===revision){
   form.m43ResumeHistory?.();delete form.m43ResumeHistory;delete form.m43HistoryReceipt;delete form.dataset.m43HistoryPending;
   delete form.m43ReceiptDraft;delete form.m43SaveAttempted;button.remove();
   const restored=restorePreferenceHistory({...held,receipt:null});
   status.textContent=restored?'未查到上次保存。已恢复输入，请核对后手动保存。':'未查到上次保存，当前输入已有变化，请重新核对后保存。';
  }else{
   const match=checked.revision===revision+1&&Object.entries(values).every(([key,value])=>JSON.stringify(checked.values[key])===JSON.stringify(value));
   button.dataset.action='m43-history-reload';button.textContent='载入最新偏好';
   status.textContent=match?'已找到上次保存的家庭偏好。载入只读取；此设备的显示选项可再单独核对。':
    '家庭偏好已在别处更新。载入最新值，不会覆盖。';
  }
 }catch{if(active())status.textContent='暂时无法核对家庭偏好。没有重新提交，请重试核对。';}
 finally{if(button.isConnected)button.disabled=false;}
}
const manualPreferenceCities=['北京','上海','广州','深圳','杭州','成都','武汉','南京','天津','重庆','西安','苏州'];
function openPreferenceCity(trigger){
 const scope=context,form=trigger.closest('form'),field=form?.elements.city;
 if(scope.page?.id!=='M43'||form?.dataset.form!=='preferences'||!field||form.hasAttribute('aria-busy'))return;
 modal('选择天气城市','<form class="stack m43-city-picker"><label class="field">城市名称<input name="cityQuery" type="search" maxlength="40" autocomplete="off" placeholder="搜索或输入城市名称"></label>'+
  '<p>只保存手动选择的城市，不请求定位。</p><div class="m43-city-results" data-m43-cities aria-label="常用城市"></div>'+
  '<p data-m43-city-match role="status"></p><button type="submit" class="btn primary" data-m43-city-use disabled>使用输入的城市</button>'+
  '<button type="button" class="btn" data-m43-city-clear>不设默认城市</button></form>');
 const picker=sheet.querySelector('.m43-city-picker'),query=picker.elements.cityQuery,items=picker.querySelector('[data-m43-cities]'),status=picker.querySelector('[data-m43-city-match]'),use=picker.querySelector('[data-m43-city-use]');
 query.value=field.value;
 const update=()=>{
  const word=query.value.trim(),normalized=word.replace(/市$/,'');
  const hits=manualPreferenceCities.filter(name=>!normalized||name.includes(normalized));
  items.innerHTML=hits.map(name=>'<button type="button" class="btn" data-m43-city-option="'+name+'">'+name+'</button>').join('');
  status.textContent=hits.length?'':'常用列表中没有这个城市，可以直接使用输入的名称。';
  use.disabled=!word;
 };
 const choose=city=>{
  if(context!==scope||!form.isConnected||form.hasAttribute('aria-busy')||!picker.isConnected)return;
  showPreferenceCity(form,city);
  sheet.close();trigger.focus({preventScroll:true});
 };
 query.addEventListener('input',update);
 items.addEventListener('click',e=>{const item=e.target.closest('[data-m43-city-option]');if(item)choose(item.dataset.m43CityOption);});
 picker.querySelector('[data-m43-city-clear]').addEventListener('click',()=>choose(''));
 picker.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();const city=query.value.trim().slice(0,40);if(city)choose(city);});
 update();
}
function openISBN(purpose='capture'){
 const check=purpose==='check';
 if(check?!['M03','M26'].includes(context.page?.id):camera.kind!=='books'||camera.busy||camera.target?.mode==='missing')return;
 modal('扫 ISBN 或手动输入',`<form class="stack m21-isbn" data-form="isbn" data-purpose="${check?'check':'capture'}">
 <p>请对准书背的 ISBN 条码。扫码照片只在设备上读取，不会上传或保存。</p>
 <div class="m21-sources" data-isbn-sources hidden>
  <label class="btn">拍条码<input class="visuallyhidden" type="file" accept="${localPhotoAccept}" capture="environment" data-isbn-photo aria-label="拍条码"></label>
  <label class="btn">从相册扫<input class="visuallyhidden" type="file" accept="${localPhotoAccept}" data-isbn-photo aria-label="从相册扫"></label>
 </div>
 <div data-isbn-results aria-label="识别到的 ISBN"></div>
 <label class="field">ISBN<input name="isbn" type="text" maxlength="26" autocomplete="off" required placeholder="也可输入书背条码数字" value="${tx(check?isbnKey(context.url.searchParams.get('q'))||'':camera.target?.row?.isbn||'')}"></label>
 <p data-isbn-status aria-live="polite">正在检查本机扫码支持…</p>
 <button type="submit" class="btn primary">${check?'查家中藏书':'使用 ISBN'}</button></form>`);
 const f=sheet.querySelector('[data-form=isbn]'),origin=context,active=()=>context===origin&&f.isConnected&&sheet.open;
 const status=f.querySelector('[data-isbn-status]');
 Promise.resolve().then(async()=>{
  const Decoder=globalThis.BarcodeDetector;
  let native;
  try{if(Decoder&&(await Decoder.getSupportedFormats()).includes('ean_13'))native=new Decoder({formats:['ean_13']});}catch{}
  if(!active())return;
  if(!native&&!localISBNAvailable())throw Error();
  f.detector=native||localISBNDetector();
  f.querySelector('[data-isbn-sources]').hidden=false;
  status.textContent=native?'可拍照或选择相册；号码也可手动输入。':'可拍照或选择相册，在此设备读取 ISBN，也可手动输入。';
 }).catch(()=>{if(active())status.textContent='这个浏览器不支持扫码，可以手动输入 ISBN。';});
 f.elements.isbn.addEventListener('input',()=>{
  f.scanAbort?.abort();f.scanPick=null;f.scanSuggestion=null;f.querySelector('[data-isbn-results]').replaceChildren();status.textContent='正在手动输入。';
 });
}
function openCoverCompare(intake){
 if(context.page?.id!=='M26')return;
 const origin=context;
 modal('对比本机已存封面',`<section class="m26-local-cover">
 <p>把封面拍正、拍完整。只在此设备比较已有封面，不上传照片，也不能确认同一 ISBN 或版本。</p>
 <div class="m21-sources"><label class="btn">拍封面<input class="visuallyhidden" type="file" accept="${localPhotoAccept}" capture="environment" data-cover-file aria-label="拍封面"></label>
 <label class="btn">选相册<input class="visuallyhidden" type="file" accept="${localPhotoAccept}" data-cover-file aria-label="从相册选封面"></label></div>
 <p data-cover-status role="status">可随时返回，改用书名或扫 ISBN。</p><div data-cover-result></div>
 <section data-cover-ocr hidden>
  <button type="button" class="btn tiny" data-cover-ocr-run disabled>读封面文字（本机）</button>
  <small>首次需下载约 16 MB 本机识别资料。照片不会上传。文字可能读错，请核对后再搜索。</small>
  <p data-cover-ocr-status role="status" hidden></p><div data-cover-ocr-results></div>
 </section>
 ${/^\/books\/new(?:\?|$)/.test(intake)?btn('转到图书录入',intake,'tiny'):''}</section>`);
 const panel=sheet.querySelector('.m26-local-cover'),line=panel.querySelector('[data-cover-status]'),result=panel.querySelector('[data-cover-result]');
 const ocr=panel.querySelector('[data-cover-ocr]'),ocrButton=ocr.querySelector('[data-cover-ocr-run]');
 const ocrStatus=ocr.querySelector('[data-cover-ocr-status]'),ocrResults=ocr.querySelector('[data-cover-ocr-results]');
 ocr.hidden=!localOCRAvailable();
 let pending,ocrTask,picked;
 const panelActive=()=>context===origin&&sheet.open&&panel.isConnected;
 const resetOCR=()=>{ocrTask?.abort();picked=null;ocrButton.disabled=true;ocrStatus.hidden=true;ocrResults.replaceChildren();};
 const ocrMessage=value=>{ocrStatus.hidden=false;ocrStatus.textContent=value;};
 ocrButton.addEventListener('click',async ()=>{
  if(!picked||ocrButton.disabled||!panelActive())return;
  const file=picked,task=new AbortController();ocrTask=task;ocrButton.disabled=true;ocrResults.replaceChildren();
  const active=()=>panelActive()&&ocrTask===task&&picked===file&&!task.signal.aborted;
  ocrMessage('正在此设备读取封面文字，首次需要加载识别资料…');
  const deadline=setTimeout(()=>{if(active()){task.abort();ocrMessage('本机读取未完成，可重试、手动输入或扫 ISBN。');ocrButton.disabled=false;}},25000);
  try{
   const {readLocalCoverWords}=await import('./cover-ocr.mjs');
   if(!active())return;
   const words=await readLocalCoverWords(file,task.signal);
   if(!active())return;
   ocrMessage(words.length?'选择要核对的文字，只填入搜索框。':'没有读出清楚的文字。可换一张照片、手动输入或扫 ISBN。');
   for(const word of words){
    const b=document.createElement('button');b.className='btn tiny';b.type='button';b.textContent=word;
    b.addEventListener('click',()=>{
     if(!active())return;
     const input=app.querySelector('[data-form="book-check"] input[name=q]');
     if(!input)return;
     input.value=word;sheet.close();input.focus();
    });
    ocrResults.append(b);
   }
  }catch{if(active())ocrMessage('本机没能完成读字，可手动输入书名或扫 ISBN。');}
  finally{clearTimeout(deadline);if(active())ocrButton.disabled=false;}
 });
 panel.addEventListener('change',async e=>{
  const input=e.target;if(!input.matches('[data-cover-file]'))return;
  const file=input.files[0];input.value='';if(!file)return;
  resetOCR();pending?.abort();const ctrl=new AbortController();pending=ctrl;
  const current=()=>panelActive()&&!ctrl.signal.aborted;
  line.textContent='正在此设备比较封面…';result.replaceChildren();
  const timeout=setTimeout(()=>{if(current()){ctrl.abort();line.textContent='封面对比暂未完成，可改用书名或扫 ISBN。';}},8000);
  try{
   let type;
   try{type=await validateLocalPhoto(file);}catch(error){if(current())line.textContent=error.message+'，也可改用书名或扫 ISBN。';return;}
   if(!current())return;
   picked=file;ocrButton.disabled=false;
   const source=file.type?file:file.slice(0,file.size,type);
   const r=await compareSavedCovers(source,list('books'),ctrl.signal);if(!current())return;
   const coverage=r.checked?'已比较 '+r.checked+' / '+r.total+' 张可比封面。':'';
   if(!r.candidate){line.textContent=({none:'当前书库没有可比较的封面。',unreadable:'暂时读不到已存的封面。',ambiguous:'仅凭封面无法区分，请核对书名或扫 ISBN。',unclear:'没找到足够相似的清晰封面，不代表没有这本书。'})[r.reason]+' '+coverage;return;}
   line.textContent='发现一张相似封面，只作核对线索，不代表同版。 '+coverage;
   const a=document.createElement('a');a.className='btn tiny';a.href='/books/'+encodeURIComponent(r.candidate.id);a.textContent='查看藏书《'+r.candidate.name+'》';result.append(a);
  }catch{if(current())line.textContent='未能读到这张封面，可重拍或改用书名和 ISBN。';}finally{clearTimeout(timeout);}
 });
 sheet.addEventListener('close',()=>{pending?.abort();ocrTask?.abort();},{once:true});
}
document.addEventListener('change',async e=>{
 const target=e.target;if(!target.matches('[data-isbn-photo]'))return;
 const file=target.files[0];target.value='';
 const f=target.form,origin=context,pick=Symbol();
 if(!file||!f?.detector||!sheet.open||camera.busy)return;
 f.scanAbort?.abort();
 const aborter=new AbortController();f.scanAbort=aborter;
 f.scanPick=pick;
 const input=f.elements.isbn,prior=f.scanSuggestion;
 if(prior&&input.value===prior.value)input.value=prior.manual;
 f.scanSuggestion=null;
 const manual=input.value;
 const keepManual=manual.trim()?' 已保留手填或草稿中的号码。':'';
 const active=()=>context===origin&&f.isConnected&&sheet.open&&f.scanPick===pick;
 const suggest=value=>{f.scanSuggestion={value,manual};input.value=value;};
 const status=f.querySelector('[data-isbn-status]'),out=f.querySelector('[data-isbn-results]');
 out.replaceChildren();status.textContent='正在本机扫条码…';
 let photo;
 try{
  let type;
  try{type=await validateLocalPhoto(file);}catch(error){if(active())status.textContent=error.message+'。'+keepManual;return;}
  if(!active())return;
  photo=await decodeLocalPhoto(file,type);
  if(!active())return;
  const values=detectedISBNs(await f.detector.detect(photo.image,{signal:aborter.signal}));
  if(!active())return;
  if(values.length===0){status.textContent='没扫到有效 ISBN，可换一张照片或手动输入。'+keepManual;return;}
  if(values.length===1){suggest(values[0]);status.textContent='已读到 ISBN，请核对后使用。';return;}
  status.textContent='读到多个 ISBN，请选择手中这本的号码。';
  for(const value of values){
   const b=document.createElement('button');b.type='button';b.className='btn tiny';b.textContent=value;
   b.addEventListener('click',()=>{if(!active())return;suggest(value);out.replaceChildren();status.textContent='已选 ISBN，请核对后使用。';});
   out.append(b);
  }
 }catch(x){if(active())status.textContent='未能读取这张照片，可重拍或手动输入。'+keepManual;}
 finally{if(f.scanAbort===aborter)f.scanAbort=null;photo?.release();}
});
async function imageFile(file){
 if(file.size>20*1024*1024)throw Error('请选 20 MB 以内的照片');
 // Camera/albums can omit the MIME type or retain the HEIC label after JPEG conversion.
 // The original bytes, not the label, must be supported before replacing the preview.
 const hintedHEIC=/\.(?:heic|heif)$/i.test(file.name)||/^image\/(?:heic|heif)(?:-sequence)?$/i.test(file.type);
 const heicError=rawHEICError;
 const type=await localPhotoTypeFromBytes(file);
 if(!type)throw Error(hintedHEIC?heicError:'不能打开这张照片，请改选 JPEG、PNG 或 WebP');
 let photo;
 try{photo=await decodeLocalPhoto(file,type);}catch(error){if(hintedHEIC)throw Error(heicError);throw error;}
 try{
  const {width,height,image}=photo,cv=document.createElement('canvas'),s=Math.min(1,1080/Math.max(width,height));
  cv.width=Math.max(1,Math.round(width*s));cv.height=Math.max(1,Math.round(height*s));
  cv.getContext('2d').drawImage(image,0,0,cv.width,cv.height);
  const preview=await new Promise(ok=>cv.toBlob(ok,'image/jpeg',.82));
  if(!preview)throw Error('图片预览无法生成');return preview;
 }finally{photo.release();}
}
function photoStatus(c,key){
 const src=c.pending[key]?.url||c.source[key];
 if(c.uploads[key])return '正在处理照片…';
 if(c.issues[key]){
  const state=c.pending[key]&&c.issues[key].startsWith('上传失败')?'。当前照片仍在，未保存':src?'。已保留上一张照片':'';
  if(c.kind==='books')return c.issues[key]+state+'。也可以手动输入。';
  if(c.kind==='garments'){
   const editing=c.target?.mode==='edit'||c.target?.mode==='draft'&&context.url.searchParams.get('editor')==='1';
   return c.issues[key]+state+(editing?'。也可返回衣物编辑。':'。也可以手动录入。');
  }
  return c.issues[key]+(state?state+'。':'。请重新拍照或从相册选择。');
 }
 const name=captureSlots(c.kind).find(([k])=>k===key)?.[1]||'照片';
 return c.pending[key]?(c.pending[key].saved?'已上传，等待写入记录':name+'已选 · 待保存'):src?name+'已保存':'';
}
function keepPhotoCaptureHistory(){
 const target=camera.target;
 if(!target||target.mode==='missing'||camera.busy||camera.uncertainDraft||camera.uncertainRetake)return null;
 const slots=captureSlots(camera.kind).map(([key])=>key)
  .filter(key=>camera.pending[key]&&!camera.pending[key].saved||camera.uploads[key]);
 const viewingSaved=!!camera.source[camera.slot]&&camera.slot!==captureSlot(context.url.searchParams,camera.kind);
 // Keep only slot names, never a File, blob URL, recognized text, or draft write.
 if(!slots.length&&!viewingSaved)return null;
 return {kind:camera.kind,mode:target.mode,id:target.row?.id||'',slots,
  resume:slots.length?(slots.includes(camera.slot)?camera.slot:slots[0]):camera.slot,hadTitle:!!camera.coverTitle};
}
function restorePhotoCaptureHistoryNotice(held){
 const target=camera.target,notice=app.querySelector('[data-m10-status]');
 if(!notice||camera.kind!==held.kind||target?.mode!==held.mode||(target.row?.id||'')!==held.id)return;
 const allowed=captureSlots(camera.kind),slots=allowed.filter(([key])=>held.slots?.includes(key));
 const resume=slots.length?(slots.find(([key])=>key===held.resume)||slots[0])[0]:
  allowed.some(([key])=>key===held.resume&&camera.source[key])?held.resume:null;
 if(!resume)return;
 camera.slot=resume;
 const extra=camera.kind==='books'&&app.querySelector('.m21-more');
 if(extra&&camera.slot!=='photo')extra.open=true;
 showPhoto();
 if(!slots.length)return;
 notice.textContent='先前选的'+slots.map(([,label])=>label).join('、')+'照片未存草稿，请重新选择。已保存的照片不受影响。'+
  (held.hadTitle?'暂用书名也没有保存，可重新选封面或直接填写。':'');
}
function intakeWordsAvailable(c){
 const row=c.target?.row;
 return c.kind==='books'&&c.slot==='photo'&&!!c.pending.photo&&!verifiedBookISBN(row)&&!row?.editionSelection&&
  (!row?.name||row.name==='新图书')&&localOCRAvailable();
}
function openIntakeCoverWords(){
 const page=context,c=camera,selected=c.pending.photo;
 if(page.page?.id!=='M21'||c.busy||!intakeWordsAvailable(c))return;
 modal('本机读封面文字','<p>读到的文字可能有误。点选只用于这次录入，不会立即保存或核对 ISBN。</p><p data-m21-ocr-status role="status">正在读取所选封面…</p><div class="actions" data-m21-ocr-result></div>');
 const result=sheet.querySelector('[data-m21-ocr-result]'),status=sheet.querySelector('[data-m21-ocr-status]'),task=new AbortController();
 const active=()=>context===page&&camera===c&&selected===c.pending.photo&&sheet.open&&result.isConnected&&!task.signal.aborted;
 sheet.addEventListener('close',()=>task.abort(),{once:true});
 const clock=setTimeout(()=>{if(active()){task.abort();status.textContent='未完成读字。请换一张清晰封面，或手动输入书名和 ISBN。';}},25000);
 void import('./cover-ocr.mjs').then(({readLocalCoverWords})=>readLocalCoverWords(selected.source,task.signal)).then(words=>{
  if(!active())return;
  status.textContent=words.length?'请对照手中的封面，选一行作为书名。':'没有读出清楚的文字，可改用手动输入或扫码。';
  for(const word of words){
   const b=document.createElement('button');b.className='btn tiny m21-title-option';b.type='button';b.textContent=word;
   b.addEventListener('click',()=>{if(active()){c.coverTitle={photo:selected,text:word};sheet.close();showPhoto();}});
   result.append(b);
  }
 }).catch(()=>{if(active())status.textContent='这个设备没有完成读字，可以手动输入书名或扫 ISBN。';}).finally(()=>clearTimeout(clock));
}
function readGarmentLabel(button){
 const page=context,editor=page.editor,form=button.closest('#m11-editor'),input=form?.elements.size;
 const url=editor?.row?.label;
 const original=typeof url==='string'&&/^\/api\/media\/[a-f0-9-]{36}\/preview$/.test(url)?url.replace(/preview$/,'source'):'';
 if(page.page?.id!=='M11'||!input||!original||form.dataset.saving||userFlow.session.account?.role==='viewer')return;
 if(!localOCRAvailable()){pop('这个浏览器暂不支持本机读尺码，可以手动填写。');return;}
 const session=userFlow.session,initial=input.value,task=new AbortController();
 modal('本机读取尺码','<p>从已保存的衣物标签读字。点选只填写本页尺码，不会保存或修改标签照片。</p>'+
  '<p role="status" data-m11-label-status>正在此设备读取标签，首次需加载识别资料…</p><div class="actions" data-m11-label-results></div>');
 const status=sheet.querySelector('[data-m11-label-status]'),results=sheet.querySelector('[data-m11-label-results]');
 const active=()=>context===page&&userFlow.session===session&&form.isConnected&&editor.row.label===url&&
  sheet.open&&results.isConnected&&!task.signal.aborted;
 sheet.addEventListener('close',()=>task.abort(),{once:true});
 const deadline=setTimeout(()=>{
  if(active())status.textContent='本机读取未完成，可重新拍清标签或手动填写尺码。';
  task.abort();
 },25000);
 void (async ()=>{
  try{
   if(typeof Worker!=='function'||typeof createImageBitmap!=='function'||!globalThis.WebAssembly)throw Error('no local reader');
   const r=await fetch(original,{signal:task.signal,cache:'no-store'});
   if(!r.ok)throw Error('no label photo');
   const file=await r.blob();
   if(!active())return;
   const {readLocalGarmentSizes}=await import('./cover-ocr.mjs');
   if(!active())return;
   const choices=await readLocalGarmentSizes(file,task.signal);
   if(!active())return;
   status.textContent=choices.length?'请对照实物标签，选一个填入尺码。':'没读到明确尺码，可重新拍清标签或手动填写。';
   for(const value of choices){
    const option=document.createElement('button');option.type='button';option.className='btn tiny m11-label-option';
    option.textContent=value;
    option.addEventListener('click',()=>{
     if(!active())return;
     if(input.value!==initial){status.textContent='本页尺码已改动，不会用读字结果覆盖。';return;}
     input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));sheet.close();input.focus();
    });
    results.append(option);
   }
  }catch{if(active())status.textContent='本机未能读取标签，可更换照片或手动填写尺码。';}
  finally{clearTimeout(deadline);}
 })();
}
function canRevertCapturePhoto(c,key){
 return !!c?.pending[key]&&!c.pending[key].saved&&!c.uploads[key]&&!c.busy&&!c.uncertainDraft&&!c.uncertainRetake&&!c.observationDeleteCheck;
}
function showPhoto(){
 const c=camera,key=c.slot,frame=document.querySelector('#photo-frame');
 if(!frame)return;
 const src=c.pending[key]?.url||c.source[key],status=photoStatus(c,key);
 if(c.kind==='garments'){
  const persisted=k=>!!c.source[k]&&!c.pending[k]&&!c.uploads[k];
  frame.innerHTML=captureFrame(key,src,status,!!c.issues[key],canRevertCapturePhoto(c,key)?(c.source[key]?'撤回后仍显示已保存的照片。':'不会保存这次选中的照片。'):'',persisted(key));
  frame.setAttribute('aria-busy',String(!!c.uploads[key]));
  document.querySelectorAll('.m10-steps [data-action=capture-slot]').forEach(b=>{
   const part=b.dataset.value,active=part===key,saved=persisted(part),pending=!!(c.pending[part]||c.uploads[part]);
   b.classList.toggle('on',active);b.classList.toggle('filled',saved);b.classList.toggle('pending',pending);
   b.setAttribute('aria-pressed',active);b.setAttribute('aria-label',b.dataset.slotLabel+'，'+(saved?'照片已保存':pending?'照片未保存':'未选照片'));
   b.querySelector('[data-step-mark]').textContent=saved?'✓':pending?'…':b.dataset.step;
  });
  for(const b of document.querySelectorAll('[data-photo-shortcut]')){
   const slot=b.dataset.value,saved=persisted(slot),pending=!!(c.pending[slot]||c.uploads[slot]);
   b.classList.toggle('filled',saved);b.classList.toggle('pending',pending);
   b.querySelector('.m10-check').textContent=saved?'照片已保存':'照片未保存';
  }
 }else if(c.kind==='books'){
  frame.innerHTML=bookCaptureFrame(key,src,status,!!c.issues[key],frame.dataset.bookDemo==='true',
   canRevertCapturePhoto(c,key)?(c.source[key]?'撤回后仍显示已保存的照片。':'不会保存这次选中的照片。'):'');
  frame.setAttribute('aria-busy',String(!!c.uploads[key]));
  const words=app.querySelector('[data-m21-cover-words]');
  if(words){
   const available=!!src&&intakeWordsAvailable(c);
   const content=available?bookCaptureWordsControls(c.coverTitle?.photo===c.pending.photo?c.coverTitle?.text:''):'';
   words.hidden=!available;
   if(words.innerHTML!==content)words.innerHTML=content;
  }
  for(const b of document.querySelectorAll('.m21-main [data-action=capture-slot]:not([data-value=isbn])')){
   const item=b.dataset.value,pending=!!(c.pending[item]||c.uploads[item]),saved=!!c.source[item]&&!pending;
   b.classList.toggle('on',key===item);b.classList.toggle('filled',saved);b.setAttribute('aria-pressed',String(key===item));
   b.setAttribute('aria-label',b.dataset.slotLabel+'，'+(saved?'照片已保存':pending?'照片未保存':'未选照片'));
   b.querySelector('[data-book-dot]').textContent=saved?' ✓':pending?' …':'';
  }
  updateBookPhotoJob(c);
  const extra=app.querySelector('[data-m21-extra-status]'),summary=bookExtrasStatus(c.source,c.pending);
  if(extra&&extra.textContent!==summary){extra.textContent=summary;extra.hidden=!summary;}
 }else if(context.page?.id==='M32'){
  const f=frame.closest('form'),remove=f.elements.removePhoto,hidden=remove.checked;
  const photo=f.querySelector('[data-m32-photo-status]'),revert=f.querySelector('[data-action=m32-revert-photo]');
  revert.hidden=hidden||!!f.m32Uncertain||f.dataset.conflict==='yes'||!canRevertCapturePhoto(c,key);
  remove.closest('label').hidden=!(src||hidden);
  frame.textContent='';
  if(src&&!hidden){
   const i=document.createElement('img'),button=document.createElement('button');
   i.src=src;i.alt='当前观察照片';button.type='button';button.className='m32-photo-zoom';
   button.dataset.action='m32-zoom';button.dataset.value='edit';button.setAttribute('aria-label','放大查看当前观察照片');
   button.append(i);frame.append(button);
  }
  else frame.textContent=hidden?'将移除照片':'没有照片';
  frame.setAttribute('aria-busy',String(!!c.uploads[key]));
  photo.textContent=hidden?'保存后只从本条移除，不会删除其他记录的照片。':c.uploads[key]||c.issues[key]?status:c.pending[key]?(c.pending[key].saved?'照片已上传，等待写入记录':'照片已选 · 待保存'):src?'照片已保存':'';
 }else if(src){
  frame.textContent='';
  const i=document.createElement('img');i.src=src;i.alt='当前录入照片';frame.append(i);
 }else frame.textContent='还没有这一面的照片';
}
function bookPhotoCheckAvailable(c){
 return c.kind==='books'&&captureSlots('books').some(([slot])=>c.pending[slot]||String(c.source[slot]||'').startsWith('/api/media/'));
}
function updateBookPhotoJob(c){
 const job=app.querySelector('[data-action=capture-book-photo-check]'),options=app.querySelector('.book-ai-options');
 if(!job||!options)return;
 const available=bookPhotoCheckAvailable(c);
 options.hidden=!available||!c.bookAI;
 job.hidden=!available||!!c.bookAI;
 const useAI=!options.hidden&&options.querySelector('input').checked;
 const cover=c.bookAI?.image&&(c.pending.photo||c.source.photo?.startsWith('/api/media/'));
 const button=app.querySelector('.m21-next');
  button.textContent=useAI?(cover?'识别书目并重绘封面':'仅识别书目信息'):'查找书目 →';
  options.querySelector('small').textContent=useAI?'所选照片预览将发送至识图服务。'+(manifest.catalogLookupAvailable?'仅用 ISBN 查询 Open Library。':'')+(cover?'生图服务将收到正封面预览、书名、作者和出版社。请对照实拍核对重绘结果。':'本次不重绘封面。')+'请避开个人信息，调用可能收费。':'仅查找本机书目。';
}
async function watchBookIntake(form,page){
 const id=page.url.searchParams.get('bookJob'),session=userFlow.session;
 if(!/^[\da-f-]{36}$/.test(id))return;
 const active=()=>page===context&&session===userFlow.session&&form.isConnected;
 const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
 const panel=document.createElement('div');panel.className='book-ai-options';panel.setAttribute('role','status');
 panel.textContent='正在读取图书任务…';form.before(panel);form.hidden=true;form.inert=true;
 const save=app.querySelector('.m23-draft');if(save)save.disabled=true;
 try{
  while(active()){
   const job=await info('jobs/'+id,undefined,deadlineSignal(9000));
   if(!active())return;
   if(!job.bookAI||job.target!==page.id)throw Error();
   panel.textContent=job.step;
   if(!['running','queued','cancel_requested'].includes(job.status)){
    await refreshDraftReturn(page.id,scope,active,'books');if(!active())return;
    const url=new URL(page.url);url.searchParams.delete('bookJob');
    go(url.pathname+url.search,{replace:true});
    panel.textContent=job.step;
    app.querySelector('.m23-cover-hero')?.after(panel);
    return;
   }
   await new Promise(resolve=>setTimeout(resolve,1200));
  }
 }catch{
  if(!active())return;
  panel.textContent='暂时无法读取进度。草稿已保存，请刷新核对结果。';
  const retry=document.createElement('button');retry.className='btn';retry.textContent='重新读取';retry.onclick=()=>render(false);panel.append(retry);
 }
}
function captureBusy(c){
 const blocked=c.busy;
 for(const el of document.querySelectorAll('.m10-main [data-photo], .m10-main [data-action=capture-slot], .m10-main [data-action=m10-revert-photo], .m21-main [data-photo], .m21-main [data-action=capture-slot], .m21-main [data-action=m21-read-cover-text], .m21-main [data-action=m21-clear-cover-text], .m21-main [data-action=m21-revert-photo], .m21-isbn button[type=submit], [data-capture-save], [data-action=capture-save], [data-action=capture-review], [data-action=capture-manual], [data-action=capture-book-photo-check]')){
  if('disabled' in el)el.disabled=blocked;
 }
 const line=document.querySelector('[data-m10-status]');
 if(line)line.textContent=blocked?'正在保存原图和记录…':c.saveError||'';
}
const garmentPreviewReady=e=>{
 const img=e.target;
 if(!img.matches?.('.m12-photo-zoom img'))return;
 const button=img.closest('button'),failed=!img.naturalWidth;
 button.disabled=failed;button.hidden=failed;
 button.nextElementSibling.hidden=!failed;
};
app.addEventListener('load',garmentPreviewReady,true);
app.addEventListener('error',garmentPreviewReady,true);
document.addEventListener('change',async e=>{
 if(e.target.matches('input[name=selected]'))updateSelection();
 if(e.target.matches('input[name=selectedBook]'))updateBookSelection(e.target.form);
 const cleanup=e.target.closest('form[data-form=media-cleanup-review]');
 if(cleanup&&e.target.name==='asset'&&context.page?.id==='M46'){
  const selected=cleanup.querySelectorAll('[name=asset]:checked').length,limited=selected>12;
  if(limited)e.target.checked=false;
  const count=limited?12:selected;
  cleanup.querySelector('[data-m46-count]').textContent='已选 '+count+' / 12 张'+(limited?' · 一次最多选择 12 张。':'');
  cleanup.querySelector('[type=submit]').disabled=!count;
 }
 if(e.target.closest('form[data-form=preferences]')){
  if(e.target.name==='displayScale')document.documentElement.dataset.scale=e.target.value;
  if(e.target.name==='motion')document.documentElement.dataset.motion=e.target.value;
 }
 const observation=e.target.closest('[data-form=observation]');
 if(observation&&['date','tag','removePhoto'].includes(e.target.name)){
  if(e.target.name==='removePhoto')showPhoto();else observationFormDisplay(observation);
 }
 if(!e.target.matches('[data-photo]'))return;
 const f=e.target.files[0];e.target.value='';
 const c=camera,view=context,key=c.slot;
 if(!f||c.busy||c.target?.mode==='missing')return;
 const pick=Symbol();c.picks[key]=pick;c.uploads[key]=pick;delete c.issues[key];c.saveError='';
 showPhoto();captureBusy(c);
 try{
  const preview=await imageFile(f);
  if(view!==context||c.picks[key]!==pick)return;
  if(c.pending[key])URL.revokeObjectURL(c.pending[key].url);
  c.pending[key]={source:f,preview,url:URL.createObjectURL(preview)};
  if(c.kind==='books'&&key==='photo')c.coverTitle=null;
  if(view.page?.id==='M32'){
   const f=e.target.closest('form');f.elements.removePhoto.checked=false;f.querySelector('.m32-pick').open=false;
  }else if(!c.kind)pop('已选照片，保存时保留私有原图');
 }catch(error){
  if(view!==context||c.picks[key]!==pick)return;
  c.issues[key]=error.message||'照片格式暂不支持';
  if(!c.kind||c.slot!==key)pop(c.issues[key]+(c.pending[key]||c.source[key]?'。已保留上一张照片。':''));
 }finally{
  if(c.uploads[key]===pick)delete c.uploads[key];
  if(view===context&&c.picks[key]===pick)showPhoto();
  if(view===context&&c.kind==='garments'&&c.picks[key]===pick&&c.slot===key&&!c.issues[key])scheduleBuild(c);
 }
});
function observationDraft(form){
 const data=new FormData(form),row={};
 for(const k of ['date','tag','evidence','notes','name','removePhoto'])row[k]=String(data.get(k)||'');
 return row;
}
function keepObservationHistory(form,now=observationDraft(form)){
 const initial=form.m32Initial;
 if(!initial)return null;
 // Do not keep photo bytes, uploads or a pending request to remove an existing photo.
 const patch=Object.fromEntries(['date','tag','evidence','notes','name'].filter(k=>now[k]!==initial[k]).map(k=>[k,now[k]]));
 const replacementPhoto=!!(camera.pending.photo||camera.uploads.photo),removalPending=now.removePhoto!==initial.removePhoto;
 return Object.keys(patch).length||replacementPhoto||removalPending?
  {id:form.dataset.id,revision:form.dataset.revision,patch,replacementPhoto,removalPending}:null;
}
function restoreObservationHistory(held){
 const f=app.querySelector('form[data-form=observation]');
 if(!f||f.dataset.id!==held.id)return;
 for(const [key,value] of Object.entries(held.patch))f.elements[key].value=value;
 f.elements.notes.maxLength=Math.max(200,f.elements.notes.value.length);
 observationFormDisplay(f);
 if(held.receiptId&&!f.dataset.id){
  f.dataset.requestId=held.receiptId;
  f.m32HistoryReceipt={id:held.receiptId};
  f.dataset.conflict='yes';f.querySelector('[type=submit]').disabled=true;
  observationStatus('上次尝试保存的新观察尚未核对。请先核对上次保存，不会重复提交。'+
   (held.replacementPhoto?'本页没有带回先前选的新照片。':''),true);
  return;
 }
 const stale=held.revision!==f.dataset.revision;
 if(stale){
  f.dataset.conflict='yes';f.querySelector('[type=submit]').disabled=true;
  const remove=app.querySelector('[data-action=m32-delete]');if(remove)remove.disabled=true;
 }
 const restored=Object.keys(held.patch).length?'已恢复本页未保存的文字和选择。':'';
 const reselect=held.replacementPhoto?'先前选的新照片未保存，请重新选图。':'';
 const remove=held.removalPending?'先前的移除照片操作未保存，请重新核对当前照片。':'';
 observationStatus(restored+reselect+remove+(stale?'这条观察已更新，请先载入最新记录核对。':''),stale);
}
function observationDisplayed(row){
 return row?{date:row.date,tag:observationThemeChoice(row),evidence:row.evidence||'',notes:row.notes||row.name||'',name:row.notes?row.name||'':''}:null;
}
function observationStatus(message,reload=false){
 const status=app.querySelector('[data-m32-status]'),retry=app.querySelector('[data-action=m32-refresh]');
 if(status){status.textContent=message;status.hidden=!message;}
 if(retry){
  retry.hidden=!reload;
  retry.textContent=camera.observationDeleteCheck?'核对删除结果':
   app.querySelector('form[data-form=observation]')?.m32HistoryReceipt?'核对上次保存':'载入最新记录';
 }
}
function observationFormDisplay(f){
 const date=f.querySelector('[data-m32-date]');if(date)date.textContent=readingDateText(f.elements.date.value);
 f.querySelector('[data-m32-count]').textContent=f.elements.notes.value.length+' / 200';
 const choice=f.elements.tag.value,theme=observationTheme(choice),link=f.querySelector('[data-m32-theme]');
 link.hidden=!theme;f.querySelector('[data-m32-no-theme]').hidden=!link.hidden;
 if(theme){link.href=growthNode(theme.tag,theme.observationFocus);link.textContent=choice;}

}
function showSavedObservation(before,row){
 const source=before.url,caps=userFlow.session;
 const fromAssets=caps.mode==='local'||caps.account?.role==='admin'?recordPhotoAssetBack(source.searchParams,row):'';
 if(fromAssets)go(fromAssets);
 else if(source.pathname==='/growth/observations/new'&&growthTimelineReturn(source)&&observationOutsideTimeline(row,source.searchParams)){
  const q=timelineFilters(source.searchParams);
  q.set('fromGrowth','timeline');q.set('mode','view');
  go('/growth/observations/'+encodeURIComponent(row.id)+'?'+q);
 }else if(source.pathname==='/growth/observations/new'&&growthTreeReturn(source)&&!growthNodeReturn(source)){
  // Keep the saved row visible in the timeline when the tree had no theme selected.
  go(timelinePath(source.searchParams));
 }else go(growthBack(source));
 const sourceFocus=observationNodeFocus(source.searchParams,source.searchParams.get('nodeId'));
 pop(growthNodeReturn(source)&&(source.searchParams.get('nodeId')!==row.tag||sourceFocus&&sourceFocus!==observationThemeChoice(row))?'已保存到「'+observationThemeChoice(row)+'」':'观察已保存');
}
async function saveObservation(f){
 const before=context,c=camera,editing=f.dataset.id,prev=editing?one('observations',editing):null,session=userFlow.session;
 const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
 const active=()=>before===context&&c===camera&&session===userFlow.session;
 let attempted;
 if(c.busy||c.observationDeleteCheck||f.dataset.conflict==='yes'||userFlow.session.account?.role==='viewer')return;
 if(editing&&!prev){observationStatus('这条观察已不存在。');return;}
 const input=observationDraft(f),notes=input.notes.trim(),theme=observationTheme(input.tag);
 const name=input.name.trim()||notes.split(/\n/)[0].slice(0,100).replace(/[\uD800-\uDBFF]$/,'');
 if(!isoDate(input.date)){observationStatus('请填写有效的观察日期。');f.elements.date.focus();return;}
 if(!name||!validObservation(input,theme)){observationStatus('请填写生活事件、日期、主题与记录状态。');return;}
 if(notes.length>200&&notes!==(prev?.notes||'').trim()){observationStatus('生活事件请缩短到 200 字以内。');return;}
 if(Object.keys(c.uploads).length){observationStatus('照片还在处理，完成后再保存。');return;}
 const picked=c.pending.photo;
 let recordId=editing;
 if(!recordId){
  try{recordId=f.dataset.requestId||=uid();}
  catch(error){observationStatus(error.message);return;}
 }
 const stop=[...f.elements,...app.querySelectorAll('[data-action=m32-delete]')].filter(x=>'disabled'in x&&!x.disabled);
 c.busy=true;f.setAttribute('aria-busy','true');stop.forEach(x=>x.disabled=true);
 f.querySelector('.m32-pick').open=false;
 observationStatus(picked&&input.removePhoto!=='yes'?'正在保存私有照片和观察…':'正在保存观察…');
 try{
  let photo=input.removePhoto==='yes'?'':prev?.photo||'';
  if(picked&&input.removePhoto!=='yes'){picked.saved||=await storeImage(picked.source,picked.preview,householdReadScope(session));photo=picked.saved;}
  if(!active())return;
  const next={...prev,id:recordId,_rev:Number(f.dataset.revision),name,date:input.date,...theme,evidence:input.evidence,notes,photo,
   ...(!prev?{childId:state.settings.childId||'home'}:{})};
  if(!theme.observationFocus)delete next.observationFocus;
  attempted={input,picked,next,prev,scope,session};
  f.m32Last=attempted;
  const saved=await save('observations',next,{optimistic:true,signal:deadlineSignal(10000)});
  if(active())showSavedObservation(before,saved);
 }catch(e){if(active()){
  if(attempted&&(e.status==null||e.status>=500)){
   f.m32Uncertain=attempted;f.dataset.conflict='yes';
   observationStatus('未能收到保存回执。请先核对原记录；当前输入和照片仍保留。',true);
   return;
  }
  if(e.status===409)f.dataset.conflict='yes';
  observationStatus(e.status===409?'观察有新版本。载入最新记录后可核对并保留你的修改。':
   '未能确认保存，输入和已选照片仍保留。可以重试。',e.status===409);
 }}
 finally{
  c.busy=false;
  if(before===context&&f.isConnected){
   f.removeAttribute('aria-busy');stop.forEach(x=>x.disabled=false);
   if(f.dataset.conflict==='yes')f.querySelector('[type=submit]').disabled=true;
   showPhoto();
  }
 }
}
function validObservation(o,theme){return !!theme&&Object.hasOwn(observationTypes,o.evidence)&&/^\d{4}-\d{2}-\d{2}$/.test(o.date);}
function finishObservationDeletion(before,verified=false){
 go(growthBack(before.url).split('#')[0]);
 pop(verified?'已核对：原观察已不在记录中，成长来源已更新':'观察已删除，成长来源已更新');
}
async function checkObservationDeletion(before,c,check,active){
 observationStatus('正在核对原观察，不会重复删除…');
 let found;
 try{found=await probeObservationDeletion(check.id,check.scope,active);}
 catch{if(active())observationStatus('暂不能确认删除结果。请先核对，不会重复提交。',true);return;}
 if(!active())return;
 delete c.observationDeleteCheck;
 if(!found){finishObservationDeletion(before,true);return;}
 const f=app.querySelector('[data-form=observation]');
 const del=app.querySelector('[data-action=m32-delete]');
 const same=(found._rev??1)===check.revision&&!found.archived&&!found.deleted;
 if(del)del.disabled=!same;
 if(f){
  if(!same)f.dataset.conflict='yes';
  f.querySelector('[type=submit]').disabled=f.dataset.conflict==='yes';
 }
 observationStatus(same?'原观察仍在，可以重新确认删除。':'原观察已有变化，请载入最新记录后再决定。',!same);
}
async function loadObservation(button){
 const before=context,c=camera,f=app.querySelector('[data-form=observation]'),id=before.id||f?.dataset.requestId;
 if(!id||c.busy||button.disabled)return;
 button.disabled=true;
 const check=c.observationDeleteCheck;
 if(check){
  const active=()=>before===context&&c===camera&&check.session===userFlow.session;
  c.busy=true;
  try{if(active())await checkObservationDeletion(before,c,check,active);}
  finally{c.busy=false;if(button.isConnected)button.disabled=false;}
  return;
 }
 try{
  if(f?.m32HistoryReceipt?.id===id){
   const receipt=f.m32HistoryReceipt,session=userFlow.session;
   const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   const active=()=>before===context&&c===camera&&session===userFlow.session&&f.m32HistoryReceipt===receipt;
   observationStatus('正在核对上次保存，不会重复提交…',true);
   const {observation:fresh,neverCreated}=await observationReadback(id,scope,active);
   if(!active())return;
   f.querySelector('[data-m32-found]')?.remove();
   if(fresh){
    const destination=new URLSearchParams(before.url.searchParams);destination.set('mode','view');
    const link=document.createElement('a');link.dataset.m32Found='';link.className='btn tiny';
    link.href='/growth/observations/'+encodeURIComponent(fresh.id)+'?'+destination;
    link.textContent='查看已保存的观察';button.after(link);
    observationStatus('已找到这个编号的观察。当前输入不会自动保存。');
   }else if(neverCreated){
    delete f.m32HistoryReceipt;delete f.dataset.conflict;f.querySelector('[type=submit]').disabled=false;
    observationStatus('还没找到已保存的记录。可以继续填写，再用原编号保存。');
   }else observationStatus('这个编号的观察已不在记录中。不会自动重新创建。');
   return;
  }
  const uncertain=f?.m32Uncertain;
  if(uncertain){
   const active=()=>before===context&&c===camera&&userFlow.session===uncertain.session;
   const same=(a,b)=>['id','childId','name','date','tag','observationFocus','evidence','notes','photo'].every(k=>a?.[k]===b?.[k]);
   const {observation:fresh,neverCreated}=await observationReadback(id,uncertain.scope,active);
   if(!active())return;
   const {input,picked,next,prev}=uncertain,snap=observationDraft(f);
   const sameInput=picked===c.pending.photo&&JSON.stringify(snap)===JSON.stringify(input);
   if(fresh&&fresh._rev===next._rev+1&&same(fresh,next)&&sameInput){
    showSavedObservation(before,fresh);return;
   }
   if(prev&&fresh&&(fresh._rev??1)===next._rev&&same(fresh,prev)){
    delete f.m32Uncertain;delete f.dataset.conflict;f.querySelector('[type=submit]').disabled=false;
    observationStatus('原记录尚未收到本次修改，输入与照片仍保留。现在可以重新保存。');return;
   }
   if(!fresh&&!prev&&!before.id&&neverCreated&&sameInput){
    delete f.m32Uncertain;delete f.dataset.conflict;f.querySelector('[type=submit]').disabled=false;
    observationStatus('这条新观察尚未保存，输入与照片仍保留。现在可以重新保存。');return;
   }
   if(!fresh){
    observationStatus('找不到这条观察。保留当前输入，不会重新创建原记录。');return;
   }
   if(!before.id){
    observationStatus('原记录或当前输入已有变化。可复制当前输入，再从来源打开已保存的观察。');return;
   }
   // Do not acknowledge a later version as this save or silently replace the input.
   observationStatus('原记录或当前输入已有变化。保留当前输入，可复制后从来源打开最新记录。');
   return;
  }
  const session=userFlow.session,active=()=>before===context&&c===camera&&session===userFlow.session;
  const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
  const prev=one('observations',id),{observation:fresh}=await observationReadback(id,scope,active);
  if(!active())return;
  if(!f){render();return;}
  const last=f.m32Last, snap=observationDraft(f);
  if(!fresh){
   observationStatus('这条观察已被删除。当前输入可复制，不会重新创建原记录。');
   return;
  }
  if(!before.id&&last&&last.picked===c.pending.photo&&JSON.stringify(snap)===JSON.stringify(last.input)&&
   ['name','date','tag','observationFocus','evidence','notes','photo'].every(k=>(fresh[k]||'')===(last.next[k]||''))){
   showSavedObservation(before,fresh);return;
  }
  if(!before.id){
   observationStatus('上次提交已存在但内容不同。可复制当前输入，再从来源打开该条记录。');
   return;
  }
  const was=observationDisplayed(prev),now=observationDisplayed(fresh), changed=[];
  if(was)for(const k of Object.keys(now)){
   if(snap[k]===was[k])f.elements[k].value=now[k];
   else if(was[k]!==now[k])changed.push(k);
  }
  f.elements.notes.maxLength=Math.max(200,f.elements.notes.value.length);
  c.source.photo=fresh.photo||'';
  if((c.pending.photo||snap.removePhoto==='yes')&&(prev?.photo||'')!==c.source.photo)changed.push('photo');
  f.m32Initial={...now,removePhoto:''};
  f.dataset.revision=fresh._rev||1;delete f.dataset.conflict;f.querySelector('[type=submit]').disabled=false;
  const deleteButton=app.querySelector('[data-action=m32-delete]');
  if(deleteButton)deleteButton.disabled=false;
  observationFormDisplay(f);showPhoto();
  observationStatus(changed.length?'已保留你改过的内容，部分字段也被另一页面修改，请核对再保存。':'已载入最新版本，保留本页修改，请核对再保存。');
 }catch{if(before===context)observationStatus('未能载入最新版，当前输入仍保留。请重试。',true);}
 finally{if(button.isConnected)button.disabled=false;}
}
app.addEventListener('input',e=>{
 const f=e.target.closest('[data-form=observation]');
 if(f&&['notes','date'].includes(e.target.name))observationFormDisplay(f);
});
function updateBookSelection(form){
 if(!form)return;
 const count=form.querySelectorAll('[name=selectedBook]:checked:enabled').length;
 form.querySelector('[data-book-selection]').textContent='已选 '+count+' 项 · 本页';
 form.querySelector('button[type=submit]').disabled=!count||!!form.dataset.busy;
}
function bookBatchIssue(book,op){
 if(!book||book.archived)return '这项已不在当前书架';
 if(op==='archive'&&bookInventory(book)==='借出')return '请先归还借出的图书';
 if(op!=='archive'&&book.format==='set')return '请修改套装内的具体副本';
 if(['store','home'].includes(op)&&bookInventory(book)==='借出')return '请在详情登记归还';
 return '';
}
function updateSelection(){
 const fields=[...document.querySelectorAll('input[name=selected]')],tag=document.querySelector('[data-count]');
 const n=fields.filter(x=>x.checked).length;
 if(tag)tag.textContent='已选 '+n+' 件';
 for(const b of document.querySelectorAll('[data-batch-quick]'))b.disabled=!n||!!b.form?.dataset.busy;
}
const loginAddress=v=>v.trim().toLowerCase();
function loginState(email){
 if(!userFlow.loginCodes.has(email)){
  if(userFlow.loginCodes.size>=20)userFlow.loginCodes.delete(userFlow.loginCodes.keys().next().value);
  userFlow.loginCodes.set(email,{});
 }
 return userFlow.loginCodes.get(email);
}
function updateCode(){
 const f=app.querySelector('[data-form=family-login]');
 if(!f)return;
 const item=userFlow.loginCodes.get(loginAddress(f.elements.email.value))||{};
 const left=Math.max(0,Math.ceil(((item.retry||0)-Date.now())/1000));
 const available=userFlow.session.mailAvailable,busy=!!item.pending;
 const sent=(item.expires||0)>Date.now(),error=item.error;
 const status=f.querySelector('.family-code-status');
 const kind=!available||error||item.expires&&!sent?'error':sent?'sent':'idle';
 const message=!available?'邮箱发送服务暂未配置':busy?'正在发送验证码…':error||
  (sent?'验证码已发送，请查收邮箱。':item.expires?'验证码已过期，请重新获取。':'请输入邮箱并获取验证码');
 if(status.textContent!==message)status.textContent=message;
 status.dataset.state=kind;
 if(error?.includes('验证码')&&item.verifyError)f.elements.code.setAttribute('aria-invalid','true');
 else f.elements.code.removeAttribute('aria-invalid');
 for(const b of f.querySelectorAll('[data-action=family-code]')){
  b.disabled=!!left||busy||!available||!!f.dataset.verifying;
  if(!b.dataset.value){
   const label=busy?'发送中…':left?(left<120?left+'秒':Math.ceil(left/60)+'分钟')+'后重发':item.expires?'重新发送':'发送验证码';
   if(b.textContent!==label)b.textContent=label;
  }
 }
 f.querySelector('[type=submit]').disabled=!available||busy||!!f.dataset.verifying;
}
document.addEventListener('paste',e=>{
 const el=e.target;
 if(!el.matches?.('[data-form=family-login] input[name=code],[data-form=family-security] input:is([name=code],[name=newCode])')||
    el.disabled||el.readOnly||!e.clipboardData)return;
 const simple=e.clipboardData.getData('text/plain').trim()
  .replace(/[０-９]/g,digit=>String(digit.charCodeAt(0)-0xff10)).replace(/[\s\u2010-\u2013\uFF0D-]+/g,'');
 if(!/^[0-9]{6}$/.test(simple))return;
 e.preventDefault();el.value=simple;el.dispatchEvent(new Event('input',{bubbles:true}));
});
function applyBookCopyQuery(group){
 const search=group?.querySelector('[data-m23-copy-search]'),status=group?.querySelector('#m23-copy-count');
 if(!search||!status)return;
 const term=search.value.trim(),key=isbnKey(term)||normText(term);
 let count=0,selected=0,hiddenSelected=0;
 for(const row of group.querySelectorAll('[data-m23-copy-key]')){
  const unavailable=row.hasAttribute('data-copy-unavailable');
  row.hidden=!unavailable&&!!key&&!normText(row.dataset.m23CopyKey).includes(key);
  if(!row.hidden&&!unavailable)count++;
  if(row.querySelector('input')?.checked){selected++;if(row.hidden)hiddenSelected++;}
 }
 status.textContent=count+' 册可选 · 已选 '+selected+' 册'+(hiddenSelected?'（含本次筛选之外 '+hiddenSelected+' 册）':'');
}
app.addEventListener('input',e=>{
 if(e.target.matches('[data-m23-copy-search],.m23-copy-list input[name="linkedCopy"]')){
  applyBookCopyQuery(e.target.closest('.m23-link-copies'));return;
 }
 if(e.target.matches('[data-m25-search]')){
  const value=e.target.value.trim(),key=isbnKey(value)||normText(value),selector=e.target.form.elements.bookId;
  for(const option of selector.options)if(option.value){
   const show=!key||normText(option.dataset.search).includes(key);option.hidden=!show;option.disabled=!show;
  }
  if(selector.selectedOptions[0]?.disabled)selector.value='';
  return;
 }

 const setup=e.target.closest('[data-form=family-setup]');
 if(setup){
  rememberSetup(setup);
  const label=setup.querySelector('[data-m07-house]'),month=setup.querySelector('[data-m07-month]');
  if(label)label.textContent=setupDraft().name?.trim()||'我的小屋';
  if(month)month.textContent=displaySetupMonth(setup.elements.birth.value);
  return;
 }
 const f=e.target.closest('[data-form=family-login]');
 if(!f)return;
 const name=e.target.name;
 if(name==='email'){
  if(loginAddress(e.target.value)!==loginAddress(userFlow.address))f.elements.code.value='';
  userFlow.address=e.target.value;
 }else if(name==='code'){
  const item=userFlow.loginCodes.get(loginAddress(f.elements.email.value));
  if(item?.verifyError){delete item.verifyError;delete item.error;}
 }else if(name==='consent')userFlow.consent=e.target.checked;
 updateCode();
});
async function reloadFamily(signal){
 const s=await refreshUser(signal);
 if(!s||userFlow.session!==s)return false;
 return init(s.mode==='local'||!!s.account?.home,signal,householdReadScope(s));
}
const setupFields=['name','nickname','birth','height','weight','city','displayScale','motion','avatarPreset'];
function rememberSetup(f){
 if(!f)return;
 const data=new FormData(f);
 for(const k of setupFields)if(data.has(k))userFlow.setupEdits[k]=data.get(k);
}
// Native validation can only focus a field if its disclosure is open.
app.addEventListener('invalid',e=>{
 const field=e.target;
 const measurement=field.matches?.('input[name=height],input[name=weight]')&&field.form?.matches('[data-form=family-setup]');
 const inviteEmail=field.matches?.('input[name=email][type=email]')&&field.form?.matches('[data-form=family-invite]');
 const group=measurement?field.closest('.m07-measure'):inviteEmail?field.closest('.m41-invite-extra'):null;
 if(group)group.open=true;
},true);
function updateSetupBusy(){
 for(const b of app.querySelectorAll('.m07-header button,.family-M07 button'))b.disabled=setupBusy;
 for(const ctl of app.querySelectorAll('.family-M07 form :is(input:not([type=hidden]),select,textarea)')){
  if(setupFinishing&&!ctl.disabled){ctl.disabled=true;ctl.dataset.setupFinishing='true';}
  else if(!setupFinishing&&ctl.dataset.setupFinishing){ctl.disabled=false;delete ctl.dataset.setupFinishing;}
 }
}
async function saveStep(f,next){
 if(!f||setupBusy)return;
 rememberSetup(f);
 if(next==='child'&&f.elements.step.value==='family'&&!setupDraft().name?.trim()){
  f.querySelector('.m07-status').textContent='请填写家庭名称';f.elements.name.focus();return;
 }
 const birth=f.elements.birth;
 if(next==='preferences'&&birth?.type==='text'&&!setupBirthIsValid(birth.value)){
  f.querySelector('.m07-status').textContent='请输入有效的出生月份，例如 2024-06；不能晚于当前月份。';birth.focus();return;
 }
 const active=context, initial=userFlow.session, status=f.querySelector('.m07-status'), edit={...userFlow.setupEdits};
 const data={...setupDraft(),...edit,finish:next==='done'};let confirmed=false,checked=false;
 const sameSetup=()=>userFlow.session===initial&&(context===active||context.page?.id==='M07');
 const sameAccount=()=>userFlow.session.mode===initial.mode&&userFlow.session.account?.id===initial.account?.id;
 setupBusy=true;setupFinishing=next==='done';updateSetupBusy();status.textContent=next==='done'?'正在建立小屋…':'正在保存草稿…';
 try{
  let d;
  try{d=await familyRequest('setup',data,deadlineSignal(10000),accountContextHeaders(initial.account?.id));}
  catch(error){
   if(!data.finish||error.status&&error.status<500&&error.status!==409||!sameSetup())throw error;
   const current=await familyRequest('session',undefined,deadlineSignal(8000)).catch(()=>null);
   if(!sameSetup())return;
   if(!initial.account?.id||initial.account.home||current?.mode!==initial.mode||current.account?.id!==initial.account.id||!current.account.home)throw error;
   userFlow.session=current;checked=true;
  }
  if(!checked&&userFlow.session!==initial)return;
  if(next==='done'){
   confirmed=true;userFlow.setupEdits={};
   // A house found after an uncertain response may have been completed from another tab.
   if(checked)await init(true,deadlineSignal(11000),householdReadScope(userFlow.session));
   else{
    saveDeviceDisplay(initial.account?.id,data);
    await reloadFamily(deadlineSignal(11000));
   }
   if(!sameAccount())return;
   if(context===active||context.page?.id==='M07'){
    go('/today',{replace:true});pop(checked?'已打开当前小屋，请核对刚才填写的资料。':'小屋已经准备好了');
   }else render();
  }else{
   userFlow.session.draft=d.draft;
   // Do not drop input typed while a slow server was saving the earlier values.
   for(const [k,v] of Object.entries(edit))if(userFlow.setupEdits[k]===v)delete userFlow.setupEdits[k];
   if(context===active){
    if(next)go('/onboarding?step='+next);
    else{status.textContent='草稿已保存，下次可继续';pop('已保存，下次可继续');}
   }
  }
 }catch(e){
  if(confirmed&&sameAccount()&&(context===active||context.page?.id==='M07')){
   history.replaceState({internal:true},'','/today');
   startupFallback('offline');
   const confirmedStatus=document.createElement('p');
   confirmedStatus.className='family-soft';confirmedStatus.dataset.m07Confirmed='';
   confirmedStatus.setAttribute('role','status');
   confirmedStatus.textContent='小屋已建立，暂时没能载入首页。重新加载只会读取资料。';
   app.querySelector('main').prepend(confirmedStatus);
  }else if(!confirmed&&f.isConnected)status.textContent=e.message+'，可以重试';
  else if(!confirmed&&data.finish&&sameSetup()){
   const currentStatus=app.querySelector('.m07-status');
   if(currentStatus)currentStatus.textContent='未查到已建立的小屋，填写仍保留。可返回最后一步继续。';
  }
 }
 finally{setupFinishing=false;setupBusy=false;updateSetupBusy();}
}
async function refreshFamilyDevices(current,ctl){
 const panel=app.querySelector('[data-m49-devices]'),session=userFlow.session;
 if(!panel||current.page?.id!=='M49')return;
 const retry=panel.querySelector('.m49-devices-retry');
 if(retry?.getAttribute('aria-busy')==='true')return;
 if(!ctl){familyLoad?.abort();ctl=new AbortController();familyLoad=ctl;}
 const active=()=>context===current&&familyLoad===ctl&&session===userFlow.session&&panel.isConnected;
 const read=new AbortController();
 const leave=()=>read.abort();
 if(ctl.signal.aborted)leave();
 else ctl.signal.addEventListener('abort',leave,{once:true});
 const timeout=setTimeout(()=>read.abort(new DOMException('读取设备超时','TimeoutError')),8000);
 if(retry)retry.setAttribute('aria-busy','true');
 try{
  const data=await loadFamily(current,read.signal);
  if(!active())return;
  userFlow.page=data;current.devicesError=false;
 }catch(e){
  if(!active()||e.name==='AbortError')return;
  userFlow.page=null;current.devicesError=true;
 }finally{
  clearTimeout(timeout);
  ctl.signal.removeEventListener('abort',leave);
  if(retry?.isConnected)retry.removeAttribute('aria-busy');
 }
 const focused=retry===document.activeElement;
 if(active()){
  panel.innerHTML=accountDeviceContent(current);
  if(focused)panel.focus({preventScroll:true});
  return userFlow.page;
 }
}
async function familyAction(a,b,v){
 switch(a){
 case 'family-policy':{
  const entry=loginPolicies[v];if(entry)modal(entry[0],'<p>'+tx(entry[1])+'</p>');return;
 }
 case 'family-code':{
  const f=b.closest('form'),email=f.elements.email;
  if(!email.reportValidity())return;
  const address=loginAddress(email.value),item=loginState(address);
  if(item.pending||item.retry>Date.now()||f.dataset.verifying)return;
  userFlow.address=email.value;item.pending=true;delete item.error;delete item.verifyError;
  const started=Date.now();
  updateCode();
  try{
   const x=await familyRequest('code',{email:address},deadlineSignal(8000));
   const t=Date.now();item.retry=t+(x.retryAfter??60)*1000;item.expires=t+(x.validFor??600)*1000;
   if(f.isConnected&&loginAddress(email.value)===address)f.elements.code.value='';
  }catch(e){
   if(e.status)item.error=e.message;
   else{
    // Delivery may have taken effect even when this browser missed the reply.
    item.error='没收到发送确认。如果已收到验证码，可以直接填写；未收到请在倒计时结束后重发。';
    item.retry=Math.max(item.retry||0,started+60000);
   }
   if(e.retryAfter>0)item.retry=Date.now()+e.retryAfter*1000;
   if(e.status===503)item.expires=0;
  }finally{delete item.pending;updateCode();}
  return;
 }
 case 'family-avatar':{
  const f=app.querySelector('[data-form=family-setup]');rememberSetup(f);
  const choose=(value,label)=>`<button class="btn" type="button" data-action="family-avatar-select" data-value="${value}"><img class="avatar" src="${A+setupAvatars[value]}" alt=""> ${label}</button>`;
  modal('选择内置头像','<p>请选择应用自带的图案，不使用孩子照片。</p><div class="spread">'+choose('toddler','卡通宝贝')+choose('whale','小鲸玩偶')+'</div>');return;
 }
 case 'family-avatar-select':{
  const f=app.querySelector('[data-form=family-setup]'),image=setupAvatars[v];
  if(!f||!['toddler','whale'].includes(v)||!image)return;
  f.elements.avatarPreset.value=v;rememberSetup(f);f.querySelector('#m07-avatar-img').src=A+image;sheet.close();return;
 }
 case 'family-back': return saveStep(document.querySelector('[data-form=family-setup]'),v);
 case 'family-draft':return saveStep(document.querySelector('[data-form=family-setup]'));
 case 'family-paste':rememberSetup(app.querySelector('[data-form=family-setup]'));modal('打开家庭邀请','<form class="family-form" data-form="family-paste"><label class="field">粘贴邀请链接<input name="url" required placeholder="粘贴邀请链接"></label><button type="submit" class="btn primary">查看邀请</button></form>');return;
 case 'family-revoke':{
  const before=context,scope=inviteScope(),headers={'x-he-invite-scope':scope};
  const active=()=>before===context&&inviteScope()===scope;
  if(!scope||before.page?.id!=='M41'||b.disabled||!userFlow.page?.invites.some(row=>row.id===v))return;
  if(!confirm('撤销后此邀请将不能使用。继续？'))return;
  b.disabled=true;let blocked=false;
  try{
   await familyRequest('revoke-invite',{id:v},deadlineSignal(10000),headers);
   if(inviteScope()===scope&&userFlow.inviteId===v)clearInviteShare();
   if(active()){render();pop('已撤销这条邀请');}
  }catch(err){
   if(!active())return;
   if(err.status&&err.status!==409&&err.status<500){pop(err.message);return;}
   if(err.status===409){if(userFlow.inviteId===v)clearInviteShare();render();pop(err.message);return;}
   try{
    const latest=await familyRequest('members',undefined,deadlineSignal(8000),headers);
    if(!active())return;
    if(!Array.isArray(latest.invites))throw Error('未能核对邀请');
    const exists=latest.invites.some(row=>row.id===v);
    if(!exists&&userFlow.inviteId===v)clearInviteShare();
    userFlow.page=latest;
    const panel=app.querySelector('[data-m41-invites]');if(panel)panel.innerHTML=familyInviteRows(latest.invites);
    const share=app.querySelector('.m41-share-result');if(!exists&&!userFlow.inviteId)share?.remove();
    pop(exists?'这条邀请仍待接受。没有自动重试。':'这条邀请已不在待接受列表。没有自动重试。');
   }catch{
    if(active()){
     if(userFlow.inviteId===v){clearInviteShare();app.querySelector('.m41-share-result')?.remove();}
     blocked=true;pop('未能确认是否撤销。请重新打开家庭成员核对。');
    }
   }
  }finally{if(b.isConnected)b.disabled=blocked;}
  return;
 }
 case 'family-role':{
  const member=userFlow.page?.members.find(x=>x.id===v);if(!member)return;
  modal('管理 '+tx(member.nickname),'<form class="family-form" data-form="family-role" data-id="'+tx(v)+'" data-expected-role="'+tx(member.role)+'"><label class="field">角色<select name="role">'+[['admin','管理员'],['editor','编辑'],['viewer','只读'],['remove','移除成员']].map(([r,n])=>'<option value="'+r+'" '+(r===member.role?'selected':'')+'>'+n+'</option>').join('')+'</select></label><p data-m41-role-status role="status" hidden></p><button type="submit" class="btn primary">确认修改</button><button type="button" class="btn" data-action="m41-reload-members" hidden>重新读取成员</button></form>');return;
 }
 case 'family-copy':{
  const before=context,field=document.getElementById('family-share'),id=userFlow.inviteId;
  if(!field||!id||before.page?.id!=='M41'||b.disabled)return;
  b.disabled=true;
  try{
   const state=await loadFamily(before);if(context!==before||!field.isConnected||userFlow.inviteId!==id)return;
   if(!state.invites?.some(x=>x.id===id)){clearInviteShare();render();pop('邀请已失效，没有复制。可生成新邀请。');return;}
   try{await navigator.clipboard.writeText(field.value);pop('链接已复制');}catch{if(field.isConnected){field.focus();field.select();pop('请长按复制已选中的链接');}}
  }catch{if(context===before)pop('暂时无法核对邀请状态，没有复制。请重试。');}
  finally{if(b.isConnected)b.disabled=false;}
  return;
 }
 case 'family-leave':
  if(confirm('退出后将不能再访问小屋记录。共享记录会保留。继续？')){await familyRequest('leave',{},undefined,householdActionHeaders());await reloadFamily();go('/onboarding',{replace:true});}return;
 case 'family-security':{
  const change=v==='change-email', account=userFlow.session.account;
  if(!account?.id)return;
  modal(change?'更换登录邮箱':'注销本人账号',
   '<form class="family-form" data-form="family-security" data-account="'+tx(account.id)+'"><input name="operation" type="hidden" value="'+tx(v)+'"><p>'+
    (change?'修改后，其他设备会退出。请验证当前与新邮箱。':'只注销本人账号并退出会话。家庭共享数据不会被删除。唯一管理员需先转交管理权。')+'</p>'+
    '<label class="field">当前邮箱验证码<input name="code" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code"></label>'+control('发到当前邮箱','family-security-code','confirm','tiny')+
    (change?'<label class="field">新邮箱<input type="email" name="email" required maxlength="254"></label><label class="field">新邮箱验证码<input name="newCode" required inputmode="numeric" pattern="[0-9]{6}" maxlength="6"></label>'+control('发到新邮箱','family-security-code','change','tiny'):'')+
    '<p data-m49-code-feedback role="status" hidden></p>'+
    (change?'<p data-m49-email-status role="status" hidden></p><span data-m49-email-reload hidden><a class="btn tiny" data-native href="/settings/account">重新读取账号</a></span>':'')+
    '<button class="btn '+(change?'primary':'danger')+'" type="submit">'+(change?'确认更换':'确认注销本人账号')+'</button></form>');return;
 }
 case 'family-security-code':{
  const page=context,session=userFlow.session,form=b.closest('form'),email=v==='change'?form?.elements.email:null;
  if(page.page?.id!=='M49'||session.mode!=='mail'||!['confirm','change'].includes(v)||!form?.dataset.account||
     form.dataset.account!==session.account?.id||b.disabled||v==='change'&&(!email||!email.reportValidity()))return;
  const address=email?loginAddress(email.value):'';
  const status=form.querySelector('[data-m49-code-feedback]'),attempt=Symbol();
  form.codeFeedbackAttempt=attempt;
  const active=()=>page===context&&session===userFlow.session&&sheet.open&&form.isConnected&&
   form.codeFeedbackAttempt===attempt&&(!email||address===loginAddress(email.value));
  const report=message=>{if(active()){status.dataset.purpose=v;status.hidden=false;status.textContent=message;}};
  b.disabled=true;b.setAttribute('aria-busy','true');report('正在发送验证码…');
  try{
   await familyRequest('code',{purpose:v,...(email?{email:address}:{})},deadlineSignal(8000),accountContextHeaders(form.dataset.account));
   report('验证码已发送，请查收对应邮箱。');
  }catch(error){report(error.status?error.message:'没收到发送确认。如果已收到验证码，可以直接填写；未收到请稍后重试。');}
  finally{b.disabled=false;b.removeAttribute('aria-busy');}
  return;
 }
 case 'family-recheck-invite':
  if(context.page?.id==='M42'&&context.id===v&&b.closest('[data-m42-recheck]')?.hidden===false)render(false);
  return;
 case 'family-accept':{
  const expected=context,session=userFlow.session,account=session.account;
  if(expected.page?.id!=='M42'||b.disabled||!account?.id||expected.id!==v)return;
  const active=()=>context===expected&&session===userFlow.session&&b.isConnected;
  const feedback=message=>{if(active()){const row=app.querySelector('[data-m42-accept-status]');if(row){row.hidden=false;row.textContent=message;}}};
  let accepted=false,recovered,awaitingRecheck=false;
  b.disabled=true;feedback('正在确认加入家庭…');
  try{
   try{await familyRequest('accept',{token:v},deadlineSignal(10000),{'x-he-invite-account':account.id});accepted=true;}
   catch(error){
    if(!active())return;
    if(error.status&&error.status<500){render(false);throw error;}
    feedback('未收到回执，正在核对这份邀请，不会重复提交。');
    const reply=await familyRequest('invite/'+encodeURIComponent(v),undefined,deadlineSignal(8000),{'x-he-invite-account':account.id}).catch(()=>null);
    if(!active())return;
    recovered=reply?.status==='member'?reply.memberSession:null;
    if(recovered?.mode!==session.mode||recovered?.account?.id!==account.id||!recovered?.account?.home){
     if(reply&&['missing','revoked','expired','used','other','mismatch'].includes(reply.status)){
      userFlow.page=reply;app.innerHTML=familyView(expected);pageFrame(expected);return;
     }
     awaitingRecheck=true;b.hidden=true;
     const review=app.querySelector('[data-m42-recheck]');
     if(review){review.hidden=false;review.querySelector('button')?.focus({preventScroll:true});}
     feedback('未能确认加入。请重新核对这份邀请，没有再次提交。');return;
    }
    accepted=true;
   }
   if(!active())return;
   if(recovered){
    const joinScope=JSON.stringify([account.id,recovered.account.home]);
    if(!await loadJoinedFamily(joinScope,active,deadlineSignal(11000),householdReadScope(recovered))||!active())return;
    userFlow.session=recovered;
   }else await reloadFamily(deadlineSignal(11000));
   if(context===expected){go('/today',{replace:true});pop('已加入家庭');}
  }catch(error){
   if(context!==expected)return;
   if(!accepted)throw error;
   startupFallback('offline');
   const status=document.createElement('p');
   status.className='family-soft';status.setAttribute('role','status');
   status.textContent='已经加入家庭，暂时没能载入小屋资料。重试只会重新读取。';
   app.querySelector('main').prepend(status);
  }finally{if(b.isConnected&&!awaitingRecheck)b.disabled=false;}
  return;
 }
 case 'family-devices':{
  const current=context,session=userFlow.session,shown=userFlow.page?.devices;
  const panel=b.closest('[data-m49-devices]');
  if(current.page?.id!=='M49'||!panel||panel.getAttribute('aria-busy')==='true'||!shown)return;
  const currentId=shown.find(x=>x.current)?.id, deviceIds=shown.filter(x=>!x.current).map(x=>x.id);
  if(!currentId||!deviceIds.length||!confirm('退出列表里的 '+deviceIds.length+' 台其他设备？当前设备不会退出。'))return;
  const active=()=>context===current&&session===userFlow.session&&panel.isConnected;
  const feedback=message=>{
   if(!active())return;
   current.deviceFeedback=message;
   const row=panel.querySelector('[data-m49-feedback]');if(row){row.hidden=!message;row.textContent=message;}
  };
  let confirmed=false,rejected='';
  panel.setAttribute('aria-busy','true');b.disabled=true;
  try{await familyRequest('revoke-devices',{currentId,deviceIds},deadlineSignal(10000));confirmed=true;}
  catch(e){if(e.status&&e.status<500)rejected=e.message;}
  try{
   if(!active())return;
   feedback(confirmed?'已处理刚才列出的设备，正在刷新列表…':'正在核对刚才列出的设备，不会重复提交。');
   const fresh=await refreshFamilyDevices(current);
   if(!active())return;
   const checked=Array.isArray(fresh?.devices)&&fresh.devices.some(x=>x.current&&x.id===currentId);
   const ended=checked&&!fresh.devices.some(x=>deviceIds.includes(x.id));
   feedback(ended?'刚才列出的其他设备已退出。':rejected|| (confirmed?'刚才列出的设备已处理，请核对最新登录设备。':'未能确认刚才列出的设备是否退出，请核对列表后再操作。'));
   if(b===document.activeElement||document.activeElement===document.body)panel.focus({preventScroll:true});
  }finally{
   if(panel.isConnected)panel.removeAttribute('aria-busy');
   if(b.isConnected)b.disabled=false;
  }
  return;
 }
 case 'family-logout':case 'family-switch':{
  const session=userFlow.session,source=context,active=()=>userFlow.session===session&&context===source&&b.isConnected;
  if(session.mode!=='mail'||!session.account?.id||b.disabled)return;
  if(a==='family-logout'&&!confirm('退出当前设备的登录？'))return;
  b.disabled=true;b.setAttribute('aria-busy','true');
  const login='/auth/login'+(v?'?returnTo='+encodeURIComponent(v):'');
  try{
   try{await familyRequest('logout',{},deadlineSignal(8000),accountContextHeaders(session.account.id));}
   catch(error){
    if(!active())return;
    if(error.status&&error.status<500&&error.status!==401){pop(error.message);return;}
    const checked=await familyRequest('session',undefined,deadlineSignal(6000)).catch(()=>null);
    if(!active())return;
    if(checked?.mode!=='mail'||checked.account!==null){pop('暂时无法确认是否退出，留在当前页面，请核对后重试。');return;}
   }
   if(!active())return;
   userFlow.address='';userFlow.consent=false;userFlow.loginCodes.clear();userFlow.setupEdits={};clearInviteShare();
   // A fresh sign-in page rechecks the current cookie and drops the previous household from memory.
   location.replace(login);
  }finally{if(b.isConnected){b.disabled=false;b.removeAttribute('aria-busy');}}
  return;
 }
 }
}
let garmentMutation;
const careUndoByButton=new WeakMap(),careUndoWindow=15000;
function paintCareUndo(before,saved){
 const care=app.querySelector('.m12-care');
 if(!care||context.page?.id!=='M12'||context.id!==before.id||!careStates.includes(before.care)||before.care===saved.care)return;
 const banner=document.createElement('div');banner.className='m12-care-undo';
 const status=document.createElement('span');status.setAttribute('role','status');status.textContent='已改为'+saved.care+'，可撤销';
 const control=document.createElement('button');control.type='button';control.className='btn tiny';control.dataset.action='m12-undo-care';control.textContent='撤销';
 const until=Date.now()+careUndoWindow;
 careUndoByButton.set(control,{scope:context,id:saved.id,rev:saved._rev,prior:before.care,current:saved.care,until});
 banner.append(status,control);care.after(banner);
 setTimeout(()=>{
  if(!banner.isConnected)return;
  const focused=document.activeElement===control;
  banner.remove();
  if(focused)care.querySelector('button')?.focus({preventScroll:true});
 },careUndoWindow);
}
async function mutateGarment(button,row,change,message,{exit=false,deleted=false,onSaved,verifyFit=false}={}){
 if(!row||button.disabled||userFlow.session.account?.role==='viewer')return;
 const scope=context,session=userFlow.session;
 const active=()=>context===scope&&session===userFlow.session&&button.isConnected;
 const checkCare=!deleted&&!exit&&!row.demo&&Number.isSafeInteger(row._rev)&&Object.keys(change).length===1&&careStates.includes(change.care)&&change.care!==row.care;
 const checkFit=verifyFit&&!row.demo&&Number.isSafeInteger(row._rev);
 if(garmentMutation?.scope===scope)return;
 const pending={scope};garmentMutation=pending;button.disabled=true;
 try{
  let saved;
  if(deleted)await remove('garments',row,{optimistic:true,scoped:true});
  else{
   try{saved=await save('garments',{...row,...change},{optimistic:true,scoped:true,signal:checkCare||checkFit?deadlineSignal(10000):undefined});}
   catch(e){
    if(!(checkCare||checkFit)||!active()||(e.status&&e.status<500))throw e;
    pop('未收到回执，正在核对这件衣物，不会重复提交。');
    saved=await (checkFit?garmentFitReadback(row,change.fit,change.fitCheckedAt,active):garmentCareReadback(row,change.care,active)).catch(()=>null);
    if(!saved){if(active())pop(checkFit?'未能确认尺码核实是否保存，没有重复提交。请先核对这件衣物。':'未能确认洗护状态，请先核对这件衣物。');return;}
   }
  }
  if(!active())return;
  if(exit)go(wardrobeURL(scope.url.searchParams.get('from')==='list'?'/wardrobe/items':'/wardrobe',scope.url.searchParams));
  else render();
  pop(message);
  if(saved)onSaved?.(saved);
 }catch(e){
  if(!active())return;
  if([409,404].includes(e.status)){
   try{
    await refreshGarments();
    if(context===scope){render();pop('衣物记录已更新，请核对后重新操作');}
   }catch{if(context===scope)pop('没有保存：未能载入最新记录，请重新打开页面');}
  }else pop(e.message);
 }finally{if(garmentMutation===pending)garmentMutation=null;button.disabled=false;}
}
const custodyUndoByButton=new WeakMap();
let custodyPending;
function showCustodyUndo(previous,saved,keys,action){
 const hero=app.querySelector('.m24-hero');
 if(!hero||context.page?.id!=='M24'||context.id!==saved.id)return;
 const banner=document.createElement('div');banner.className='m24-custody-undo';
 const status=document.createElement('span');status.setAttribute('role','status');status.textContent=(action==='loan'?'已登记借出':'已登记归还')+'，可撤销';
 const control=document.createElement('button');control.type='button';control.className='btn tiny';control.dataset.action='m24-undo-custody';control.textContent='撤销';
 custodyUndoByButton.set(control,{scope:context,id:saved.id,rev:saved._rev,keys,previous,until:Date.now()+careUndoWindow});
 banner.append(status,control);hero.after(banner);
 setTimeout(()=>{
  if(!banner.isConnected)return;
  const focused=document.activeElement===control;
  banner.remove();
  if(focused)app.querySelector('.m24-head a')?.focus({preventScroll:true});
 },careUndoWindow);
}
async function undoBookCustody(button){
 const undo=custodyUndoByButton.get(button),scope=context,session=userFlow.session;
 if(!undo||undo.scope!==scope||button.disabled||custodyPending===scope||userFlow.session.account?.role==='viewer')return;
 const book=one('books',undo.id);
 if(Date.now()>=undo.until||!book||book._rev!==undo.rev){
  button.closest('.m24-custody-undo')?.remove();pop('不能撤销，请先核对当前借阅状态');return;
 }
 const next={...book};
 for(const key of undo.keys){if(Object.hasOwn(undo.previous,key))next[key]=undo.previous[key];else delete next[key];}
 const active=()=>context===scope&&userFlow.session===session;
 custodyPending=scope;button.disabled=true;
 try{
  await save('books',next,{optimistic:true,signal:deadlineSignal(10000)});
  if(active()){render();pop('已撤销这次借阅变更');}
 }catch(e){
  if(!active())return;
  if(e.status===409){
   const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   try{await refreshExactBooks([book.id],active,captureScope);if(active()){render();pop('这册书已在另一页更新，没有撤销。');}}
   catch{if(active())pop('没能读取最新记录，没有撤销。');}
  }else pop('没有收到撤销确认，请核对当前借阅状态。');
 }finally{if(custodyPending===scope)custodyPending=null;if(button.isConnected)button.disabled=false;}
}
function reviewPhotoCleanup(photos){
  const impacts=[...new Map(photos.flatMap(x=>x.owners.map(o=>[o.kind+':'+o.id,o]))).values()];
  const picks=photos.map(x=>({id:x.id,version:x.version}));
  modal('清理范围', '<p>将删除 '+photos.length+' 份原图和预览；相关记录会保留，依赖这些照片的未完成任务将停止。</p>'+
   (impacts.length?'<ul>'+impacts.map(o=>'<li>'+tx(o.name||'未命名记录')+'</li>').join('')+'</ul>':'<p>没有记录引用所选照片。</p>')+mediaCleanupTasks(photos)+
   '<form data-form="media-cleanup-confirm"><input type="hidden" name="photos" value="'+tx(JSON.stringify(picks))+'"><label class="line"><input required type="checkbox" name="confirmed">我已核对清理范围</label><button type="submit" class="btn danger">确认解除引用并清理</button></form>');
}
async function mediaAction(a,v,b){
 if(a==='media-refresh')return fetchMedia();
 if(a==='media-asset'){
  const x=mediaRows?.find(x=>x.id===v);if(x)modal('照片与引用',assetPanel(x,context.url));return;
 }
 b.disabled=true;
 try{
  if(a==='media-remove'){
   const x=mediaRows?.find(x=>x.id===v);
   if(context.page?.id!=='M46'||!x||context.m46CleanupPending)return;
   if(context.m46NeedsRefresh){sheet.close();void fetchMedia();return;}
   reviewPhotoCleanup([x]);
   return;
  }
  if(a==='media-template'||a==='media-generate'){
   const scope=context;
   try{
    const j=await info('jobs',{type:a==='media-generate'?'garment-ai':'template-input',kind:'garments',target:v,regenerate:true,revision:mediaRows?.enhancement?.revision??null});
    if(context===scope)go(wardrobeOriginURL('/tasks/'+encodeURIComponent(j.id),scope.url.searchParams));
   }catch(e){if(context===scope)pop(e.message);}
   return;
  }
  const op={'media-cancel':'cancel','media-retry':'retry','media-confirm':'confirm'}[a];
  if(op){
   const scope=context;
   if(scope.page.id!=='M13'){await info('jobs/'+v+'/'+op,{});await fetchMedia();return;}
   if(scope.id!==v||scope.mediaPosting)return;
   const photo=mediaRows?.type==='photo-check'&&mediaRows.id===v,session=userFlow.session;
   if(scope.photoOperationReceipt?.id===v&&scope.photoOperationReceipt.session===session){
    pop('先核对原任务状态，本次不会重复提交。');
    await fetchMedia();return;
   }
   const active=()=>context===scope&&session===userFlow.session;
   scope.mediaPosting=true;mediaLoad?.abort();mediaLoad=null;mediaBusy=true;
   try{
    const fresh=await info('jobs/'+v+'/'+op,{},photo?deadlineSignal(9000):undefined);
    if(active())paintMedia(scope,fresh);
   }catch(e){
    if(!active())return;
    if(photo&&(!e.status||e.status>=500)){
     scope.photoOperationReceipt={id:v,session};
     mediaBusy=false;
     pop('未收到操作回执，正在读取任务状态，不会重复提交。');
     await fetchMedia();
    }else pop(e.message);
   }finally{
    if(context===scope){mediaBusy=false;scope.mediaPosting=false;}
   }
  }
 }finally{b.disabled=false;}
}
const pendingOutfitFavorites=new Set();
function patchOutfitList(focusId=''){
 const old=app.querySelector('.m14-list');
 if(!old||context.page?.id!=='M14')return;
 const next=document.createElement('template');
 next.innerHTML=view({...context,canEdit:userFlow.session.account?.role!=='viewer'});
 const listNode=next.content.querySelector('.m14-list');
 for(const b of listNode.querySelectorAll('[data-action=outfit-favorite]'))b.disabled=pendingOutfitFavorites.has(b.dataset.value);
 old.replaceWith(listNode);
 if(focusId){const buttons=[...listNode.querySelectorAll('[data-action=outfit-favorite]')];(buttons.find(b=>b.dataset.value===focusId)??buttons[0]??app.querySelector('[aria-label="搜索搭配"]'))?.focus({preventScroll:true});}
}
function repaintOutfitDetail(scope,focus){
 if(context!==scope||scope.page?.id!=='M16')return;
 const main=app.querySelector('main');
 main.innerHTML=view({...scope,canEdit:userFlow.session.account?.role!=='viewer'});
 pageFrame(scope);
 if(focus)main.querySelector(focus)?.focus({preventScroll:true});
}
async function favoriteOutfit(b,id){
 const current=context,row=one('outfits',id);
 if(!['M14','M16'].includes(current.page?.id)||current.page.id==='M16'&&current.id!==id||!row||userFlow.session.account?.role==='viewer'||pendingOutfitFavorites.has(id))return;
 const focus=()=>b===document.activeElement?id:'';
 const favorite=row.favorite!==true;
 pendingOutfitFavorites.add(id);b.disabled=true;
 const repaint=()=>{
  const restore=focus();pendingOutfitFavorites.delete(id);
  if(context.page?.id==='M14')patchOutfitList(restore);
  else repaintOutfitDetail(current,restore?'[data-action=outfit-favorite]':'');
 };
 const acknowledge=()=>{
  repaint();
  if(current===context)pop(favorite?'已收藏搭配':'已取消收藏');
 };
 try{
  await setOutfitFavorite(row,favorite);
  acknowledge();
 }catch(e){
  if([404,409].includes(e.status)){
   try{
    await refreshOutfits(()=>current===context);
    repaint();
    if(current===context)pop(e.status===404?'搭配已不在列表':'列表已更新，请核对后再点收藏');
   }catch{if(current===context)pop('没有刷新到搭配，请刷新页面再试');}
  }else if(current===context&&(!e.status||e.status>=500)){
   pop('未收到收藏回执，正在核对原搭配，不会重复提交。');
   let confirmed;
   try{confirmed=await outfitFavoriteReadback(row,favorite,()=>current===context);}catch{}
   if(current!==context)return;
   if(confirmed)acknowledge();
   else pop('未能确认收藏状态，请刷新列表核对后再试。');
  }else if(current===context)pop(e.message);
 }finally{
  pendingOutfitFavorites.delete(id);
  if(b.isConnected)b.disabled=false;
  else for(const button of app.querySelectorAll('[data-action=outfit-favorite]'))if(button.dataset.value===id)button.disabled=false;
 }
}
document.addEventListener('error',e=>{if(e.target.matches?.('.m14-garment img,[data-m15-photo]'))e.target.remove();},true);
const outfitRevision=o=>o?o._rev??1:0;
const editorKey=c=>[userFlow.session.mode,userFlow.session.account?.home||'local',userFlow.session.account?.id||'',c.url.pathname,c.url.search].join('\u001f');
function editOutfitView(c){
 const key=editorKey(c);
 if(outfitMemory?.key!==key){
  const prior=c.id?one('outfits',c.id):null;
  if(c.id&&!prior)return null;
  const pick=c.url.searchParams.get('ids')||c.url.searchParams.get('garmentId')||'';
  const picked=[...new Set(pick.split(',').filter(Boolean))];
  const originalChild=state.settings.childId||'home',wearer=prior?.childId||originalChild;
  const ids=prior?[...outfitIds(prior)]:picked.filter(id=>{const row=one('garments',id);return outfitPieceForEditor({wearer,originalChild},row)&&tryOnWearable(row);}).slice(0,24);
  const fields=outfitFields(prior),q=c.url.searchParams;
  const fromWeather=q.get('source')==='weather',weatherId=q.get('weatherId')==='plan'?'plan':'home';
  const weather=fromWeather&&(weatherId==='plan'?state.weatherPlan:state.weather);
  const explicitRev=q.get('weatherRev');
  const weatherRev=!prior&&fromWeather?(explicitRev!=null?(Number(explicitRev)||-1):weather&&weatherKind(weather,day())===weatherId?outfitRevision(weather):null):null;
  if(!prior&&!fields.season&&seasons.includes(c.url.searchParams.get('season')))fields.season=c.url.searchParams.get('season');
  outfitMemory={key,prior,wearer,originalChild,ids,initial:[...ids],fields,initialFields:{...fields},openSlot:null,
   weatherRev,weatherId,
   notesOpen:false,issue:!prior&&picked.length>ids.length?'部分预选衣物当前不可用，没有加入本次搭配。':''};
 }
 return outfitMemory;
}
function readOutfitFields(e,f=app.querySelector('#m15-editor')){
 if(!e||!f||e.historyReceipt||f.querySelector('fieldset')?.disabled)return;
 e.fields=outfitFields(Object.fromEntries(new FormData(f)));
 e.more=f.querySelector('[data-m15-more]').open;e.notesOpen=f.querySelector('[data-m15-notes]').open;
}
const outfitInputChanged=e=>!sameOutfitIds(e.ids,e.initial)||Object.keys(e.fields).some(k=>e.fields[k]!==e.initialFields[k]);
function keepOutfitHistory(e){
 const {key,prior,wearer,originalChild,more,notesOpen,weatherRev,weatherId,detachWeather,stale}=e;
 return {key,prior,wearer,originalChild,more,notesOpen,weatherRev,weatherId,detachWeather,stale,
  ids:[...e.ids],initial:[...e.initial],fields:{...e.fields},initialFields:{...e.initialFields},openSlot:null,undo:e.undo?[...e.undo]:null};
}
function placeOutfitNotice(e){
 const panel=app.querySelector('[data-m15-status]');
 if(!panel)return;
 panel.hidden=!e.issue;panel.textContent=e.issue||'';
 if(e.stale)panel.insertAdjacentHTML('beforeend',control('载入最新搭配','m15-review','','tiny'));
 if(e.detachWeather)panel.insertAdjacentHTML('beforeend',control('不关联天气，继续编辑','m15-detach-weather','','tiny'));
 if(e.undo)panel.insertAdjacentHTML('beforeend',control('撤销移除','m15-undo','','tiny'));
}
function repaintOutfit(slot){
 // Keep draft state and scroll position; only re-render after a discrete change.
 render();
 if(slot)app.querySelector(`.m15-slot[data-slot="${CSS.escape(slot)}"] [data-action=m15-pick]`)?.focus({preventScroll:true});
}
function showOutfitPicker(e,slot){
 const picker=outfitChooser(e,slot);if(!picker)return;
 e.openSlot=slot;e.pendingChoice=null;
 modal(picker.title,picker.body);
 sheet.querySelector('[data-m15-search]')?.focus({preventScroll:true});
}
async function openOutfitPicker(b,slot){
 const current=context,e=current.outfitEditor,session=userFlow.session;
 if(!e||e.busy||b.disabled||session.account?.role==='viewer')return;
 e.pickRequest?.abort();
 const request=new AbortController();e.pickRequest=request;
 const timer=setTimeout(()=>request.abort(),8000);
 const active=()=>context===current&&userFlow.session===session&&e.pickRequest===request&&!e.busy;
 readOutfitFields(e);b.disabled=true;b.setAttribute('aria-busy','true');
 try{
  await refreshOutfits(active,request.signal);if(!active())return;
  readOutfitFields(e);
  showOutfitPicker(e,slot);
 }catch{
  if(active()){
   const message='暂时读不到衣柜，当前搭配和输入仍保留。请重新选择。';
   if(e.stale)pop(message);
   else{e.issue=message;placeOutfitNotice(e);}
  }
 }finally{
  clearTimeout(timer);if(e.pickRequest===request)delete e.pickRequest;
  b.disabled=false;b.removeAttribute('aria-busy');
 }
}
function pickOutfitPiece(id,confirmed=false){
 const e=context.outfitEditor;
 if(!e||e.busy||userFlow.session.account?.role==='viewer')return;
 const g=one('garments',id),slot=e.openSlot;
 if(garmentSlot(g)!==slot)return;
 const change=outfitPieceForEditor(e,g)?chooseOutfitPiece(editorPieces(e),g):null;
 if(!change){e.issue='这件衣物目前不可穿，请重新选择。';sheet.close();placeOutfitNotice(e);return;}
 if(change.conflict&&!confirmed){
  e.pendingChoice=id;
  modal('确认替换衣物',`<p class="m15-picker-note">这次将移除：${change.replaced.map(x=>tx(x.name)).join('、')}。鞋袜、外套和其他不冲突的单品保留。</p>
   <div class="actions">${control('先不替换','m15-cancel-choice',slot)}${control('确认替换','m15-confirm-choice',id,'primary')}</div>`);
  return;
 }
 if(confirmed&&e.pendingChoice!==id)return;
 e.ids=change.ids;e.pendingChoice=null;e.undo=null;if(!e.stale){e.issue='';e.detachWeather=false;}
 repaintOutfit(slot);
}
async function reloadOutfitEdit(b){
 const current=context,e=current.outfitEditor,scope=outfitWriteScope(userFlow.session);
 if(!e?.stale||e.busy||!current.id)return;
 const active=()=>context===current&&outfitWriteScope(userFlow.session)===scope;
 readOutfitFields(e);b.disabled=true;
 try{
  await refreshOutfits(active,deadlineSignal(8000));if(!active())return;
  const latest=one('outfits',current.id);if(!latest){outfitMemory=null;render();return;}
  const now=outfitFields(latest),fields={...now};
  for(const k of Object.keys(fields))if(e.fields[k]!==e.initialFields[k])fields[k]=e.fields[k];
  const latestIds=outfitIds(latest);
  const bothChanged=!sameOutfitIds(latestIds,e.initial)&&!sameOutfitIds(e.ids,e.initial)&&!sameOutfitIds(e.ids,latestIds);
  if(bothChanged&&!confirm('另一页也改了衣物。载入最新搭配将保留你填的文字，但会用最新衣物替换本页未保存的选择。继续吗？'))return;
  const ids=!sameOutfitIds(latestIds,e.initial)?latestIds:e.ids;
  Object.assign(e,{prior:latest,ids:[...ids],initial:[...latestIds],fields,initialFields:now,stale:false,undo:null,
   issue:bothChanged?'已载入最新衣物，保留了你填的文字。请核对后再保存。':'已载入最新搭配，保留了你的改动。请核对后再保存。'});
  repaintOutfit();
 }catch(x){if(active()){e.issue='没能读取最新搭配。本页输入仍保留，可再核对。';placeOutfitNotice(e);}}
 finally{b.disabled=false;}
}
const outfitWriteScope=session=>JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
function savedNewOutfitDestination(url,saved){
 const garmentFrom=outfitCreateGarmentOrigin(url),garmentId=url.searchParams.get('garmentId'),id=encodeURIComponent(saved.id);
 const origin=outfitListOrigin(url)||(garmentFrom&&outfitIds(saved).includes(garmentId)?'/outfits?'+new URLSearchParams({garmentId,garmentFrom}):'');
 return {origin,detail:'/outfits/'+id+(garmentFrom&&origin?'?'+new URLSearchParams({outfitList:origin}):outfitSource(url))};
}
async function verifyOutfitHistory(button){
 const before=context,e=before.outfitEditor,session=userFlow.session,attempt=e?.creationAttempt;
 if(before.page?.id!=='M15'||before.id||!e?.historyReceipt||!attempt||session.account?.role==='viewer'||button.disabled)return;
 const status=app.querySelector('[data-m15-history-status]'),child=state.settings.childId||'home';
 if(attempt.scope!==outfitWriteScope(session)||e.wearer!==child)return;
 const active=()=>context===before&&userFlow.session===session&&e.historyReceipt&&e.creationAttempt===attempt&&
  (state.settings.childId||'home')===child;
 button.disabled=true;status.textContent='正在只读核对原搭配，不会再次保存…';
 try{
  const saved=await outfitCreationReceipt(attempt,active,{readback:true,signal:deadlineSignal(8000)});
  if(!active())return;
  if(saved){
   e.historyTarget=savedNewOutfitDestination(before.url,saved).detail;
   button.dataset.action='m15-history-open';button.textContent='查看已保存的搭配';
   status.textContent='已找到原搭配，没有重新创建。';
  }else{
   delete e.historyReceipt;
   e.issue='未查到上次保存。保留原衣物和名称，核对后可用原编号手动保存。';
   repaintOutfit();
  }
 }catch(error){
  if(!active())return;
  if(error.status===409){
   e.historyTarget=outfitListOrigin(before.url)||'/outfits';
   button.dataset.action='m15-history-open';button.textContent='查看搭配收藏';
   status.textContent='原搭配可能已更改或移除，没有重新创建。';
  }else status.textContent='暂时无法核对原搭配。没有再次保存，请重试核对。';
 }finally{if(button.isConnected)button.disabled=false;}
}
async function saveOutfitEdit(f,intent){
 const current=context,e=current.outfitEditor;
 if(!e||e.busy||e.historyReceipt||userFlow.session.account?.role==='viewer')return;
 readOutfitFields(e,f);
 if(e.stale){placeOutfitNotice(e);return;}
 if(!current.id&&e.wearer!==(state.settings.childId||'home')){e.issue='宝宝资料已变化，请重新打开搭配后保存。';placeOutfitNotice(e);return;}
 if(!e.fields.name.trim()||!e.ids.length&&(!e.prior||e.initial.length)){e.issue=!e.fields.name.trim()?'请填写搭配名称':'至少选择一件衣物';placeOutfitNotice(e);return;}
 e.issue='';e.detachWeather=false;e.busy=true;e.undo=null;
 const controls=f.querySelectorAll('[type=submit],fieldset');controls.forEach(x=>x.disabled=true);placeOutfitNotice(e);
 const payload={composer:1,...e.fields,garmentIds:[...e.ids],weatherRev:e.weatherRev,weatherId:e.weatherId,
  ...(!current.id?{childId:e.wearer}:{})};
 const scope=outfitWriteScope(userFlow.session),active=()=>context===current&&outfitWriteScope(userFlow.session)===scope;
 try{
  let saved;
  if(current.id)saved=await save('outfits',{...payload,id:current.id,_rev:outfitRevision(e.prior)},{optimistic:true,signal:deadlineSignal(10000)});
  else {
   const previous=e.creationAttempt;
   if(previous&&(previous.scope!==scope||JSON.stringify(previous.payload)!==JSON.stringify(payload))){
    e.issue='上次保存尚未确认。请恢复上次提交的内容后重试，或先在搭配收藏核对，不会另建搭配。';placeOutfitNotice(e);return;
   }
   const attempt=previous||(e.creationAttempt={id:uid(),token:uid(),scope,payload});
   if(previous)saved=await outfitCreationReceipt(attempt,active,{readback:true});
   if(!active())return;
   if(!saved)saved=await outfitCreationReceipt(attempt,active);
  }
  if(!active())return;
  outfitMemory=null;
  const {origin,detail}=savedNewOutfitDestination(current.url,saved);
  if(intent==='try'){
   try{await refreshOutfits(active,deadlineSignal(8000));}
   catch{if(active()){go(detail);pop('搭配已保存，未能核对当前可穿衣物，先不打开试穿。');}return;}
   if(!active())return;
   const latest=one('outfits',saved.id);
   if(!latest){go(origin||'/outfits');pop('保存后，这套搭配已不在列表。');return;}
   const select=tryOnSelection(new URLSearchParams({outfitId:saved.id}),key=>one('garments',key),()=>latest,false);
   go('/try-on?'+new URLSearchParams({outfitId:saved.id,tryReturn:'detail',...(origin?{outfitList:origin}:{}),...(select.issue||!select.selection.length?{replace:'1'}:{})}));
  }else go(detail);
  pop('搭配已保存');
 }catch(x){
  if(!active())return;
  if(!current.id&&[400,415,422,428].includes(x.status))e.creationAttempt=null;
  e.issue=(!current.id&&e.creationAttempt&&!x.status?'没收到保存确认。再次保存会先核对同一套搭配，不会重复创建':x.message)+'；本页输入仍保留。';
  const uncertainEdit=!!current.id&&(x.status>=500||!x.status&&(x instanceof TypeError||x instanceof SyntaxError||['TimeoutError','AbortError'].includes(x.name)));
  if(uncertainEdit)e.issue='没有收到修改结果。本页输入仍保留，请先载入最新搭配核对，不会自动重复提交。';
  if(current.id&&([404,409].includes(x.status)||uncertainEdit))e.stale=true;
  if(x.status===422){
   e.detachWeather=x.message.includes('天气条件');
   try{await refreshOutfits(active);if(active()){e.busy=false;repaintOutfit();return;}}catch{}
  }
  if(active())placeOutfitNotice(e);
 }finally{e.busy=false;if(f.isConnected)controls.forEach(x=>x.disabled=false);}
}

async function launchOutfitDetail(link){
 const scope=context,id=scope.id,action=link.dataset.m16Action;
 if(scope.outfitLaunching)return;
 scope.outfitLaunching=true;
 const prev=one('outfits',id);
 link.setAttribute('aria-busy','true');
 try{
  await refreshOutfits(()=>context===scope,deadlineSignal(8000));if(context!==scope)return;
  const row=one('outfits',id);
  if(!row){repaintOutfitDetail(scope,'.m16-back');pop('这套搭配已不存在');return;}
  if(action==='try'){go(link.href);return;}
  const q=new URLSearchParams({outfitId:id}),r=tryOnSelection(q,k=>one('garments',k),()=>row,false);
  const currentIds=r.selection.map(x=>x.id);
  if(r.incompatible||!currentIds.length){
   repaintOutfitDetail(scope,'[data-m16-action=try]');pop('现在没有可直接记录的搭配，请先换件');return;
  }
  const proposed=(new URL(link.href)).searchParams.get('ids')?.split(',')||[];
  if(!sameOutfitIds(proposed,currentIds)||prev?.name!==row.name){
   repaintOutfitDetail(scope,'[data-m16-action=wear]');pop('衣物或搭配已更新，请核对剩余单品再记录');return;
  }
  go(wearPath({create:true,ids:currentIds,source:id,today:true,outfitList:outfitListOrigin(scope.url)}));
 }catch{if(context===scope)pop('没能核对当前可穿衣物，请重试');}
 finally{scope.outfitLaunching=false;link.removeAttribute('aria-busy');}
}
function navigateOutfitFilters(u){
 const typed=app.querySelector('.m14-search input')?.value.trim();
 if(typed!==undefined){if(typed)u.searchParams.set('q',typed);else u.searchParams.delete('q');}
 const safe=outfitListOrigin({origin:u.origin,searchParams:new URLSearchParams({outfitList:u.pathname+u.search})});
 if(safe)go(safe);
}
const wearHistoryFields=['date','name','scene','feedback','notes'];
function keepWearHistory(form){
 const id=form.dataset.requestId;
 const busy=form.dataset.saving||form.getAttribute('aria-busy')==='true';
 if(!form.dataset.id&&id&&/^[A-Za-z0-9_-]{1,100}$/.test(id)&&(form.m17SaveAttempted||form.m17HistoryReceipt?.id===id)){
  const held=busy?form.m17ReceiptDraft:wearHistoryInputs(form);
  return {id:'',childId:form.dataset.child,...held,receiptId:id};
 }
 if(!form.dataset.id||busy||form.m17SaveAttempted)return null;
 return wearHistoryInputs(form);
}
function wearHistoryInputs(form){
 const initial=JSON.parse(form.dataset.m17Initial||'[]'),now=editorSnapshot(form);
 const stable=rows=>rows.filter(([key])=>!wearHistoryFields.includes(key)&&key!=='laundry');
 if(!initial.length||JSON.stringify(stable(initial))!==JSON.stringify(stable(now)))return null;
 const a=Object.fromEntries(initial),b=Object.fromEntries(now);
 const edits=wearHistoryFields.filter(key=>a[key]!==b[key]).map(key=>[key,b[key]??'']);
 const laundry=rows=>rows.filter(([key])=>key==='laundry');
 const skippedLaundry=JSON.stringify(laundry(initial))!==JSON.stringify(laundry(now));
 return edits.length||skippedLaundry?{id:form.dataset.id,childId:form.dataset.child,revision:form.dataset.revision,initial,edits,skippedLaundry,
  panels:[...form.querySelectorAll('details')].map(d=>d.open)}:null;
}
function restoreWearHistory(held){
 const form=app.querySelector('form[data-form=wear]');
 if(!form||form.dataset.id!==held.id||form.dataset.child!==held.childId)return;
 const line=form.querySelector('[data-m17-status]');
 line.hidden=false;
 const check=held.receiptId&&!form.dataset.id;
 const matched=Array.isArray(held.edits)&&form.dataset.revision===held.revision&&form.dataset.m17Initial===JSON.stringify(held.initial);
 if(!matched&&!check){line.textContent='穿着记录已在别处更新，未恢复旧的未保存修改。';return;}
 for(const [key,value] of matched?held.edits:[]){
  const field=form.elements.namedItem(key);
  if(!field||field.disabled)continue;
  if(key==='feedback')for(const option of field)option.checked=option.value===value;
  else field.value=value;
  if(key==='date')syncM17Date(field);
 }
 if(matched)[...form.querySelectorAll('details')].forEach((details,index)=>{details.open=!!held.panels[index];});
 if(check){
  form.dataset.requestId=held.receiptId;form.m17HistoryReceipt={id:held.receiptId,skippedLaundry:!!held.skippedLaundry};
  const button=document.createElement('button');button.type='button';button.className='btn';button.dataset.action='m17-history-check';button.textContent='核对上次保存';
  form.querySelector('[type=submit]').disabled=true;line.after(button);
  line.textContent='上次保存的穿着记录尚未核对。请先核对，不会重复保存或修改洗护。';
 }else line.textContent=held.skippedLaundry?'记录尚未保存；待洗选择未恢复，请重新勾选。':'已恢复穿着记录输入，尚未保存。';
}
function mayLeaveWearPage(){
 if(context.page?.id!=='M17')return true;
 const form=app.querySelector('form[data-form=wear]');
 if(!form)return true;
 if(form.getAttribute('aria-busy')==='true'||context.wearDeleting){pop('正在处理这条穿着记录，请等结果。');return false;}
 return !form.dataset.m17Initial||form.dataset.m17Initial===JSON.stringify(editorSnapshot(form))||
  confirm('穿着记录还有未保存的改动，要离开这页吗？');
}
function mayLeaveObservationPage(){
 if(context.page?.id!=='M32')return true;
 const form=app.querySelector('form[data-form=observation]');
 if(!form)return true;
 if(camera.busy||form.getAttribute('aria-busy')==='true'){pop('正在处理这条观察，请等结果。');return false;}
 const saved=form.m32Initial,values=observationDraft(form);
 const dirty=Object.keys(values).some(k=>saved&&values[k]!==saved[k])||!!camera.pending.photo||!!camera.uploads.photo;
 return !dirty||confirm('观察还有未保存的内容或照片，要离开这页吗？');
}
function mayLeaveRefundPage(link){
 if(context.page?.id!=='M36'||link.hasAttribute('data-m36-reload')||
    context.m36HistoryReceipt&&link.matches('[data-m36-history-found],[data-m36-history-latest]'))return true;
 const form=app.querySelector('form[data-form=refund]');
 if(!form)return true;
 if(form.dataset.saving||form.dataset.refreshing){pop('正在处理这笔退款，请等结果。');return false;}
 return !form.dataset.m36Initial||form.dataset.m36Initial===JSON.stringify(editorSnapshot(form))||
  confirm('退款还有未保存的内容，要离开这页吗？');
}
function childFormEdits(form,names){
 return names.map(name=>form?.elements.namedItem(name)).filter(field=>{
  if(!field||field.disabled)return false;
  const initial=field.tagName==='SELECT'?(Array.from(field.options).find(option=>option.defaultSelected)?.value??field.options[0]?.value):field.defaultValue;
  return field.value!==initial;
 }).map(field=>[field.name,field.value]);
}
const childProfileFields=['nickname','birth','avatarPreset'],childMeasurementFields=['date',...measurementKeys];
const m39ProfileAppearance=row=>JSON.stringify(childProfileFields.map(key=>row[key]));
function keepChildProfileHistory(profile){
 const measurement=app.querySelector('#m39-add form');
 if(!measurement)return null;
 const pending=measurement.m39HistoryReceipt?.receipt||measurement.m39HistoryDraft;
 if(pending&&pending.childId===profile.dataset.child){
  return {childId:pending.childId,revision:profile.dataset.revision,edits:childFormEdits(profile,childProfileFields),
   avatarOpen:!!profile.querySelector('.m39-avatar-edit[open]'),receipt:pending};
 }
 if(context.m39Saving||profile.m39ProfileReceipt||measurement.m39Receipt||measurement.dataset.intent)return null;
 const edits=childFormEdits(profile,childProfileFields),measure=childFormEdits(measurement,childMeasurementFields);
 if(!edits.length&&!measure.length)return null;
 if(measure.length&&!measure.some(([name])=>name==='date'))measure.push(['date',measurement.elements.date.value]);
 return {childId:profile.dataset.child,revision:profile.dataset.revision,edits,measure,
  avatarOpen:!!profile.querySelector('.m39-avatar-edit[open]'),measurementOpen:!!measurement.closest('details[open]')};
}
function restoreChildProfileHistory(held){
 const profile=app.querySelector('#m39-profile'),measurement=app.querySelector('#m39-add form');
 if(!profile||!measurement||profile.dataset.child!==held.childId||measurement.dataset.child!==held.childId)return;
 const status=document.createElement('p');status.className='notice';status.dataset.m39HistoryState='';status.setAttribute('role','status');
 if(held.receipt){
  const receipt=held.receipt;
  const appearance=m39ProfileAppearance(childProfile(state.settings));
  if(appearance===receipt.appearance)restoreSiblingChildFields(profile,held.edits,held.avatarOpen);
  const check=document.createElement('button');check.type='button';check.className='btn';
  check.dataset.action='m39-history-check';check.textContent='核对上次测量';
  const fields=[...measurement.elements].filter(field=>field.matches('input,select,textarea,button')&&!field.disabled);
  for(const field of fields)field.disabled=true;
  measurement.m39HistoryReceipt=held;measurement.m39HistoryFields=fields;measurement.dataset.m39HistoryPending='';
  measurement.dataset.intent=receipt.attempt.id;
  measurement.closest('details').open=true;
  status.textContent='上次测量尚未收到确认。先核对原记录，不会重复登记。';measurement.prepend(status,check);
  return;
 }
 profile.prepend(status);
 if(profile.dataset.revision!==held.revision||measurement.dataset.revision!==held.revision){
  status.textContent='宝宝资料或测量已在别处更新，未恢复旧的未保存修改。';return;
 }
 for(const [form,values] of [[profile,held.edits],[measurement,held.measure]])for(const [name,value] of values){
  const field=form.elements.namedItem(name);
  if(!field||field.disabled)continue;
  field.value=value;syncM39TemporalField(field);
 }
 const avatars=profile.querySelector('.m39-avatar-edit');
 if(avatars)avatars.open=held.avatarOpen;
 measurement.closest('details').open=held.measurementOpen;
 status.textContent='已恢复页面输入，资料和测量都未自动保存。';
}
function restoreSiblingChildFields(profile,edits,avatarOpen){
 for(const [key,value] of edits){
  const field=profile.elements.namedItem(key);
  if(field&&!field.disabled){field.value=value;syncM39TemporalField(field);}
 }
 const avatar=profile.querySelector('.m39-avatar-edit');if(avatar)avatar.open=avatarOpen;
}
async function verifyMeasurementHistory(button){
 const form=button.closest('form[data-form=m39-measure]'),held=form?.m39HistoryReceipt,before=context,session=userFlow.session;
 if(before.page?.id!=='M39'||!held?.receipt||button.disabled)return;
 const {scope,childId,revision,attempt,appearance}=held.receipt,profile=app.querySelector('#m39-profile');
 const currentScope=()=>JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home,childProfile(state.settings).id]);
 if(session.account?.role==='viewer'||currentScope()!==scope||!profile)return;
 const active=()=>before===context&&userFlow.session===session&&form.isConnected&&form.m39HistoryReceipt===held&&currentScope()===scope;
 const status=form.querySelector('[data-m39-history-state]');
 button.disabled=true;status.textContent='正在只读核对原测量，不会替你再次提交…';
 try{
  const ready=await loadEditorChildProfile(scope,childId,active,deadlineSignal(6500));
  if(!active())return;
  if(!ready)throw Error('无法核对原测量');
  const latest=childProfile(state.settings),saved=latest.history.find(row=>row.id===attempt.id);
  if(!saved&&latest.revision===revision&&String(revision)===form.dataset.revision){
   for(const field of form.m39HistoryFields)field.disabled=false;
   delete form.m39HistoryFields;delete form.m39HistoryReceipt;delete form.m39HistoryDraft;delete form.dataset.m39HistoryPending;
   for(const key of childMeasurementFields){
    const field=form.elements.namedItem(key);
    if(field&&!field.disabled&&attempt[key]!=null){field.value=attempt[key];syncM39TemporalField(field);}
   }
   button.remove();status.textContent='未查到已保存的测量。已恢复输入，可复用原编号手动保存。';return;
  }
  const edits=childFormEdits(profile,childProfileFields),avatarOpen=!!profile.querySelector('.m39-avatar-edit[open]');
  render();
  const next=app.querySelector('#m39-profile');
  if(!next||next.dataset.child!==childId)return;
  if(m39ProfileAppearance(latest)===appearance)restoreSiblingChildFields(next,edits,avatarOpen);
  const notice=document.createElement('p');notice.className='notice';notice.setAttribute('role','status');notice.dataset.m39HistoryState='';
  notice.textContent=saved?'已核对：这条测量已在历史里，没有再次登记。':'宝宝资料或测量已有别处更新，未自动补记或覆盖。';
  next.prepend(notice);
  if(saved){
   const history=app.querySelector('#m39-history');
   const matching=[...history?.querySelectorAll('[data-action=m39-revise]')||[]].find(x=>x.dataset.value===attempt.id);
   if(matching){
    history.open=true;const row=matching.closest('.m39-history-row');row.tabIndex=-1;
    row.focus({preventScroll:true});row.scrollIntoView({block:'nearest'});
   }
  }
 }catch{if(active())status.textContent='暂时无法核对原测量，没有重复登记。请重试核对。';}
 finally{if(button.isConnected)button.disabled=false;}
}
function mayLeaveChildProfile(){
 if(context.page?.id!=='M39')return true;
 const profile=app.querySelector('#m39-profile'),measurement=app.querySelector('#m39-add form');
 const forms=[profile,measurement].filter(Boolean);
 if(forms.some(f=>f.dataset.saving)){pop('正在保存宝宝资料或测量，请等结果。');return false;}
 return !(childFormEdits(profile,childProfileFields).length||childFormEdits(measurement,childMeasurementFields).length)||
  confirm('宝宝资料或测量还有未保存的改动，要离开吗？');
}
function restoreCustodyHistory(held){
 const before=context,form=app.querySelector('form[data-form=book-custody]');
 if(before.id!==held.id||userFlow.session.account?.role==='viewer')return;
 const parent=form||app.querySelector('main');if(!parent)return;
 const section=document.createElement('section');section.className='notice';section.dataset.m24CustodyHistory='';
 const status=document.createElement('p');status.setAttribute('role','status');
 status.textContent='上次借还操作尚未收到确认。先核对这一册，不会再提交。';
 const check=document.createElement('button');check.type='button';check.className='btn';
 check.dataset.action='m24-custody-history-check';check.textContent='核对这册图书';
 section.append(status,check);
 if(form){
  before.m24CustodyResume=pauseSubmittedInputs(form);form.removeAttribute('aria-busy');
  form.dataset.m24CustodyPaused='';form.closest('details').open=true;
 }
 before.m24CustodyHistory=held;parent.prepend(section);
}
async function verifyCustodyHistory(button){
 const before=context,held=before.m24CustodyHistory,session=userFlow.session;
 if(before.page?.id!=='M24'||!held||button.disabled||session.account?.role==='viewer')return;
 const status=button.previousElementSibling,form=button.closest('form[data-form=book-custody]');
 const active=()=>context===before&&userFlow.session===session&&before.m24CustodyHistory===held&&status.isConnected;
 const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
 button.disabled=true;status.textContent='正在只读核对这册图书，不会再次登记…';
 try{
  await refreshExactBooks([held.id],active,captureScope);
  if(!active())return;
  const latest=one('books',held.id),usable=latest&&!latest.archived&&!latest.deleted&&!latest.demo;
  if(usable&&latest._rev===held.revision&&form&&Number(form.elements.expected.value)===held.revision){
   before.m24CustodyResume?.();delete before.m24CustodyResume;delete before.m24CustodyHistory;delete before.m24CustodyDraft;
   delete form.dataset.m24CustodyPaused;button.remove();
   form.elements.loanNote.value=held.note;
   status.textContent='未查到上次登记。备注已恢复，可核对后手动保存。';return;
  }
  const saved=usable&&latest._rev===held.revision+1&&Object.entries(held.patch).every(([key,value])=>latest[key]===value);
  render();
  const parent=app.querySelector('form[data-form=book-custody]')||app.querySelector('main');
  if(!parent)return;
  const result=document.createElement('p');result.className='notice';result.dataset.m24CustodyHistoryResult='';result.setAttribute('role','status');
  result.textContent=saved?'已核对这册图书的借还状态，没有再次登记。':
   usable?'这册的状态已变化，已显示最新资料，没有覆盖。':'这册已不在当前书架，没有重新登记。';
  parent.prepend(result);
  if(parent.closest('details'))parent.closest('details').open=true;
  result.tabIndex=-1;result.focus({preventScroll:true});result.scrollIntoView({block:'nearest'});
 }catch{if(active())status.textContent='暂不能核对这一册。没有再次提交，请重试核对。';}
 finally{if(button.isConnected)button.disabled=false;}
}
function restoreReminderHistory(held){
 const page=context,main=app.querySelector('.m19-main');
 if(!main||page.page?.id!=='M19'||userFlow.session.account?.role==='viewer')return;
 const box=document.createElement('section');box.className='notice';box.dataset.m19HistoryReceipt='';
 const status=document.createElement('p');status.setAttribute('role','status');
 const check=document.createElement('button');check.type='button';check.className='btn';
 check.dataset.action='m19-history-check';check.textContent='核对原提醒';
 status.textContent='「'+held.title+'」的上次处理尚未确认。下面仍是离开前的状态，先核对，不会重复提交。';
 box.append(status,check);const tabs=main.querySelector('.m19-tabs');if(tabs)tabs.after(box);else main.prepend(box);
 main.dataset.busy='history';
 for(const b of main.querySelectorAll('[data-action=alert-handled],[data-action=alert-snooze],[data-action=alert-clear]'))b.disabled=true;
 page.m19HistoryReceipt=held;
}
async function verifyReminderHistory(button){
 const before=context,held=before.m19HistoryReceipt,session=userFlow.session,child=state.settings.childId||'home';
 if(before.page?.id!=='M19'||!held||button.disabled||session.account?.role==='viewer')return;
 const status=button.previousElementSibling,active=()=>context===before&&userFlow.session===session&&before.m19HistoryReceipt===held&&
  (state.settings.childId||'home')===child&&status.isConnected;
 button.disabled=true;status.textContent='正在只读核对提醒与当前衣物条件…';
 try{
  await refreshReminderInputs(deadlineSignal(6500),active);
  if(!active())return;
  const hit=one('reminders',held.id);
  const latest=wardrobeAlerts(list('garments'),state.settings,list('reminders'),day()).find(row=>row.id===held.id);
  const condition=latest?.fingerprint===held.fingerprint;
  const matched=condition&&(held.kind==='clear'?!hit&&latest.state==='pending':
   hit&&(hit._rev??1)===held.revision+1&&hit.fingerprint===held.fingerprint&&hit.state===held.state&&
    (hit.until||null)===held.until&&latest.state===held.state);
  const missing=held.kind==='ack'&&condition&&latest.state==='pending'&&(hit?hit._rev??1:0)===held.revision;
  render();
  const main=app.querySelector('.m19-main');if(!main)return;
  const result=document.createElement('p');result.dataset.m19HistoryResult='';result.className='notice';result.setAttribute('role','status');
  result.textContent='「'+held.title+'」'+(matched?
   (held.kind==='clear'?'已恢复待处理。':held.state==='done'?'已标记为已处理。':'已暂缓。')+'核对没有重新提交。':
   missing?'暂未查到这次处理，仍待处理，可手动处理。':'的条件或状态有变化，已显示最新提醒，没有覆盖。');
  const tabs=main.querySelector('.m19-tabs');if(tabs)tabs.after(result);else main.prepend(result);
 }catch{if(active())status.textContent='暂不能核对原提醒。没有重新提交，请重试核对。';}
 finally{if(button.isConnected)button.disabled=false;}
}
function mayLeaveCustodyPage(){
 if(context.page?.id!=='M24')return true;
 const loan=app.querySelector('form[data-form=book-custody]');
 if(!loan)return true;
 if(custodyPending===context){pop('正在处理借阅状态，请等结果。');return false;}
 const note=loan.elements.loanNote;
 return note.value.trim()===note.defaultValue.trim()||confirm('还有未保存的借阅备注，要离开这页吗？');
}
function mayLeaveBackfillPage(link){
 if(context.page?.id!=='M37'||link.dataset.m36Reload==='price')return true;
 const form=app.querySelector('form[data-form=m37]');
 if(!form)return true;
 if(form.dataset.saving||form.dataset.refreshing){pop('正在处理待补记录，请等结果。');return false;}
 return !form.m37Initial||form.m37Initial===JSON.stringify([...snapshotPriceForm(form)])||
  confirm('待补记录还有未保存的选择或内容，要离开这页吗？');
}
app.addEventListener('change',e=>{
 const pick=e.target.closest('.today-replace select');
 if(pick)changeLook(pick);
});
async function changeLook(pick){
 const panel=pick.closest('.room-panel'),scope=context,attempt=Symbol();
 scope.pickAttempt=attempt;
 const active=()=>context===scope&&scope.pickAttempt===attempt&&panel.isConnected;
 const fields=[...panel.querySelectorAll('select')];
 const [category,id]=pick.value.split(':');
 const clear=new Set(category==='上装'?['外套']:[]);
 if(id&&category==='连体衣'){clear.add('上装');clear.add('下装');}
 if(id&&['上装','下装'].includes(category))clear.add('连体衣');
 for(const field of fields)if(clear.has(field.value.split(':')[0]))field.selectedIndex=0;
 const values=fields.map(s=>s.value);
 const actions=panel.querySelector('.today-outfit-actions');
 if(actions)actions.inert=true;
 try{
  await refreshOutfits(active,deadlineSignal(8000));
  if(!active())return;
  const u=new URL(location.href);
  const origin=u.searchParams.get('outfitId')||u.searchParams.get('fromOutfit');
  for(const key of ['pick','garmentId','outfitId','fromOutfit'])u.searchParams.delete(key);
  if(pick.dataset.roomSet){
   u.searchParams.set('live','1');u.searchParams.set('outfitId',pick.dataset.roomSet);
  }else{
   if(origin)u.searchParams.set('fromOutfit',origin);
   for(const value of values)u.searchParams.append('pick',value);
  }
  const {panel:html,models,label}=fittingRoom(u,userFlow.session.account?.role!=='viewer');
  history.replaceState(history.state,'',u);scope.url=u;
  const focused=document.activeElement===pick,left=panel.querySelector('.room-sets')?.scrollLeft;
  panel.outerHTML=html;
  const strip=app.querySelector('.room-sets');
  if(strip)strip.scrollLeft=left||0;
  if(focused){
   const target=pick.dataset.roomSet?strip?.querySelector('[aria-pressed=true]'):app.querySelectorAll('.today-replace select')[fields.indexOf(pick)];
   target?.focus({preventScroll:true});
  }
  app.querySelector('today-avatar').update(models,label);
 }catch(error){
  if(!active())return;
  for(const field of fields)field.value=[...field.options].find(o=>o.defaultSelected)?.value??field.options[0].value;
  if(actions)actions.inert=false;
  pop('暂时没能读取衣柜，没有换搭配。可重试。');
 }
}
function defaultOutfitName(items){
 const names=items.map(g=>g.name).filter(Boolean);
 const base=(names.length>1?names.slice(0,2).join(' + '):names[0]?names[0]+'穿搭':'今日试穿').slice(0,72);
 const taken=new Set(list('outfits').map(x=>String(x.name||'').trim()));
 if(!taken.has(base))return base;
 for(let n=2;n<100;n++){const next=`${base} ${n}`;if(!taken.has(next))return next;}
 return base;
}
function openQuickSaveOutfit(link){
 if(context.page?.id!=='M02'||userFlow.session.account?.role==='viewer')return;
 const fullHref=link.getAttribute('href')||'/outfits/new';
 const ids=(new URL(fullHref,location.origin).searchParams.get('ids')||'').split(',').filter(Boolean);
 const garments=ids.map(id=>one('garments',id)).filter(Boolean);
 if(!garments.length||garments.length!==ids.length||!garments.every(canWear)){
  pop('请先选择合身且可穿的单品再保存搭配');return;
 }
 const uniqueSeasons=[...new Set(garments.map(g=>g.season).filter(s=>seasons.includes(s)&&s!=='四季'))];
 const inferredSeason=uniqueSeasons.length===1?uniqueSeasons[0]:'';
 const suggested=defaultOutfitName(garments);
 const preview=garments.map(g=>`<div class="room-save-item">${pic(g.photo)?`<img src="${tx(pic(g.photo))}" alt="">`:''}<span>${tx(g.name)}</span></div>`).join('');
 modal('保存为搭配',`<form class="stack room-save-form" data-form="room-save-outfit">
  <div class="room-save-preview" aria-label="本次保存的单品">${preview}</div>
  <label class="field">搭配名称<input name="name" required maxlength="80" value="${tx(suggested)}" placeholder="给这套搭配起个名字"></label>
  <div class="two-cols">
   <label class="field">适合季节<select name="season">${['',...seasons].map(s=>`<option value="${tx(s)}"${s===inferredSeason?' selected':''}>${tx(s||'季节不限')}</option>`).join('')}</select></label>
   <label class="field">场景（选填）<input name="scene" maxlength="60" placeholder="例如：公园散步"></label>
  </div>
  <p class="room-save-status" data-room-save-status role="status" hidden></p>
  <button type="submit" class="btn primary">保存为搭配</button>
  <a class="room-save-full" href="${tx(fullHref)}">需要更多备注？进入完整编辑 ›</a>
 </form>`);
 const form=sheet.querySelector('form[data-form=room-save-outfit]');
 const status=form.querySelector('[data-room-save-status]');
 const originScope=context,writeScope=outfitWriteScope(userFlow.session),childId=state.settings.childId||'home';
 let attempt=null;
 form.querySelector('.room-save-full').addEventListener('click',()=>{if(!form.dataset.saving)sheet.close();});
 form.addEventListener('submit',async ev=>{
  ev.preventDefault();ev.stopPropagation();
  if(form.dataset.saving)return;
  const name=form.elements.name.value.trim(),season=form.elements.season.value,scene=form.elements.scene.value.trim();
  if(!name){status.hidden=false;status.textContent='请填写搭配名称';form.elements.name.focus();return;}
  if(childId!==(state.settings.childId||'home')){status.hidden=false;status.textContent='宝宝资料已变化，请关闭后重新保存。';return;}
  const payload={composer:1,name,season,scene,notes:'',garmentIds:[...ids],childId};
  const active=()=>context===originScope&&form.isConnected&&sheet.open&&outfitWriteScope(userFlow.session)===writeScope;
  const previous=attempt&&attempt.scope===writeScope&&JSON.stringify(attempt.payload)===JSON.stringify(payload)?attempt:null;
  const currentAttempt=previous||(attempt={id:uid(),token:uid(),scope:writeScope,payload});
  const controls=form.querySelectorAll('input,select,button');
  form.dataset.saving='yes';controls.forEach(el=>el.disabled=true);
  status.hidden=false;status.textContent='正在保存搭配…';
  try{
   let saved=previous?await outfitCreationReceipt(currentAttempt,active,{readback:true}):null;
   if(!active())return;
   if(!saved)saved=await outfitCreationReceipt(currentAttempt,active);
   if(!active())return;
   sheet.close();
   const panel=app.querySelector('.room-panel');
   try{await refreshOutfits(()=>context===originScope,deadlineSignal(8000));}catch{}
   if(context===originScope&&panel?.isConnected){
    const u=new URL(location.href);
    for(const key of ['pick','garmentId','outfitId','fromOutfit'])u.searchParams.delete(key);
    u.searchParams.set('live','1');u.searchParams.set('outfitId',saved.id);
    const {panel:html}=fittingRoom(u,userFlow.session.account?.role!=='viewer');
    history.replaceState(history.state,'',u);originScope.url=u;
    panel.outerHTML=html;
   }
   pop('已保存为搭配「'+saved.name+'」');
  }catch(err){
   if(!active())return;
   if([400,415,422,428].includes(err.status))attempt=null;
   status.hidden=false;status.textContent=(!err.status&&attempt?'未收到保存确认，再次点保存会先核对原搭配，不会重复创建。':err.message||'保存失败，请重试。');
  }finally{
   delete form.dataset.saving;
   if(form.isConnected)controls.forEach(el=>el.disabled=false);
  }
 });
}
async function click(e){
 const set=e.target.closest('[data-room-set]');
 if(set)return changeLook(set);
 const link=e.target.closest('a[href]');
 if(link?.dataset.action==='room-save-outfit'&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.button===0){
  e.preventDefault();openQuickSaveOutfit(link);return;
 }
 if(link?.classList.contains('m18-advice-action')&&hasM18Edits(app.querySelector('.m18-form'))){
  e.preventDefault();pop('条件已改，重新生成后可操作。');return;
 }
 if(link&&(startupBlocked||link.hasAttribute('data-native')))return;
 if(link&&link.origin===location.origin&&!link.download&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!e.altKey&&e.button===0){
  e.preventDefault();
  if(!mayLeaveWearPage()||!mayLeaveObservationPage()||!mayLeaveRefundPage(link)||!mayLeaveChildProfile()||!mayLeaveCustodyPage()||!mayLeaveBackfillPage(link))return;
  if(context.page?.id==='M49'){
   const form=app.querySelector('form[data-form=family-nickname]'),name=form?.elements.nickname;
   if(form?.dataset.saving){pop('正在保存家长昵称，请等结果。');return;}
   if(name&&name.value.trim()!==name.defaultValue.trim()&&!confirm('家长昵称还有未保存的修改，要离开吗？'))return;
  }
  if(context.page?.id==='M41'){
   const form=app.querySelector('form[data-form=family-rename]'),name=form?.elements.name;
   if(form?.dataset.saving){pop('正在保存小屋名称，请等结果。');return;}
   if(name&&name.value.trim()!==name.defaultValue.trim()&&!confirm('小屋名称还有未保存的修改，要离开吗？'))return;
  }
  const globalLink=link.matches('[data-main-tab],.page-account');
  if(link.matches('.page-account')&&location.pathname==='/settings')return;
  if(globalLink&&context.outfitEditor){
   const editor=context.outfitEditor;if(editor.busy)return;
   readOutfitFields(editor);
   if(outfitInputChanged(editor)&&!confirm('搭配有未保存的修改，确定离开吗？'))return;
  }
  const photoBack=(globalLink&&['M10','M21'].includes(context.page?.id))||(context.page?.id==='M10'&&link.matches('.m10-back,.m10-head a,.m10-main a.m10-manual'))||
    (context.page?.id==='M21'&&link.matches('.m21-title .m21-back,.m21-title .m21-brand'));
  if(photoBack&&camera.busy){pop('正在保存录入资料，请等结果。');return;}
  if(photoBack&&
     (Object.keys(camera.pending).length||Object.keys(camera.uploads).length)&&
     !confirm('有未保存的照片。返回将放弃本次选图，已保存的照片不会改变。确定返回吗？'))return;
  if(context.page?.id==='M46'&&link.matches('.m46-tabs a')){
   go(link.href,{m46Selection:keepPhotoScopeChoices(link)});
   return;
  }
  if(context.page?.id==='M14'&&link.pathname==='/outfits'&&link.matches('.m14-tabs .m14-tab')){
   navigateOutfitFilters(new URL(link.href));return;
  }
  if(context.page?.id==='M23'){
   const f=app.querySelector('#m23-editor');
   if(f?.getAttribute('aria-busy')==='true'){pop('正在保存图书资料，请等结果。');return;}
   if(f?.dataset.initial&&f.dataset.initial!==JSON.stringify(editorSnapshot(f))&&!confirm('图书有未保存的资料，要离开这页吗？'))return;
  }
  const quickRead=context.page?.id==='M01'&&link.matches('.today-read-btn')||
    context.page?.id==='M03'&&link.matches('.m03-reading a')||
    context.page?.id==='M28'&&link.matches('.m28-actions .m28-wish');
  if(quickRead&&link.pathname==='/reading-logs/new'){
   const choice=new URL(link.href).searchParams.getAll('bookId');
   if(choice.length===1){
    if(link.getAttribute('aria-busy')==='true')return;
    const scope=context,id=choice[0],prior=one('books',id),attempt=Symbol();
    const active=()=>context===scope&&scope.quickReadAttempt===attempt&&link.isConnected;
    scope.quickReadAttempt=attempt;link.setAttribute('aria-busy','true');
    try{
     await refreshReadingInputs(deadlineSignal(8000),active);if(!active())return;
     const latest=one('books',id);
     if(!prior||!latest||latest.exclude||latest.format==='set'||bookInventory(latest)!=='在家'||
       latest.name!==prior.name||verifiedBookISBN(latest)!==verifiedBookISBN(prior)){
      render(false);pop('书架状态已更新，原推荐不再适用。请重新选择图书。');return;
     }
     go(link.href);
    }catch{if(active())pop('暂时没能读取书架状态，没有打开共读。请重试。');}
    finally{if(link.isConnected)link.removeAttribute('aria-busy');}
    return;
   }
  }
  if(context.page?.id==='M30'&&(globalLink||link.matches('.m30-head a,.m30-bottom a,.m30-theme-link,[data-m30-found]'))){
   const f=app.querySelector('form[data-form=reading]');
   if(f?.getAttribute('aria-busy')==='true'){pop('正在保存共读记录，请等结果。');return;}
   if(f?.dataset.m30Initial&&f.dataset.m30Initial!==JSON.stringify(editorSnapshot(f))&&!confirm('共读记录有未保存的改动，要离开这页吗？'))return;
  }
  if(context.page?.id==='M49'&&link.matches('.m49-devices-retry'))return refreshFamilyDevices(context);
  if(context.page?.id==='M43'&&(globalLink||link.matches('.m43-head a,.m43-main form a'))){
   const f=app.querySelector('form[data-form=preferences]');
   if(f?.dataset.saving){pop('正在保存家庭偏好，请等结果。');return;}
   if(f?.dataset.m43Initial&&f.dataset.m43Initial!==JSON.stringify(editorSnapshot(f))&&!confirm('偏好有未保存的修改，要离开吗？'))return;
  }
  if(context.page?.id==='M11'&&(globalLink||link.matches('.m11-back'))&&!link.hasAttribute('data-garment-draft-return')){
   const f=app.querySelector('#m11-editor'),editor=context.editor;
   if(f?.dataset.saving){pop('正在保存这件衣物，请等结果。');return;}
   if(f&&editor){
    const draft=editor.inventory&&one('drafts',garmentEditDraftId(editor.id));
    const saved=isGarmentEditDraft(draft,editor.id)?draft:null;
    if(hasUnsavedGarmentEditor(f,editor,saved)&&!confirm('衣物有未保存的资料，要离开这页吗？'))return;
   }
  }
  if(context.page?.id==='M35'&&(globalLink||link.matches('.m35-head a'))){
   const form=app.querySelector('#m35-editor');
   if(form?.dataset.saving==='yes'){pop('正在保存这笔购买，请等保存结果。');return;}
   if(form?.dataset.m35Initial&&form.dataset.m35Initial!==purchaseEditSnapshot(form)&&!confirm('这笔购买有未保存的改动，要离开吗？'))return;
  }
  const bookDraftReturn=link.hasAttribute('data-book-draft-return')&&['M21','M22','M23'].includes(context.page?.id);
  const garmentDraftReturn=link.hasAttribute('data-garment-draft-return')&&['M10','M11'].includes(context.page?.id);
  if(bookDraftReturn||garmentDraftReturn){
   const current=context,scope=outfitWriteScope(userFlow.session);
   const editDraft=garmentDraftReturn&&current.page.id==='M11'&&garmentEditDraftSource(current.url.searchParams,current.id);
   const kind=bookDraftReturn?'books':editDraft?'garmentedit':'garments';
   const shelf=bookDraftReturn?bookDraftShelf(current.url.searchParams):m52DraftSource(current.url.searchParams);
   const capture=['M10','M21'].includes(current.page.id);
   const id=editDraft||(capture?captureTarget(current.url.searchParams,kind,one).row?.id:current.id);
   if(!shelf||!id||link.getAttribute('aria-busy')==='true')return;
   const f=garmentDraftReturn?app.querySelector('#m11-editor'):null,editor=current.editor;
   if(camera.busy||f?.dataset.saving||app.querySelector('#m23-editor[aria-busy="true"]')){pop('正在保存录入资料，请稍等。');return;}
   if(f&&editor){
    const prior=editDraft&&one('drafts',editDraft),saved=isGarmentEditDraft(prior,current.id)?prior:null;
    if(hasUnsavedGarmentEditor(f,editor,saved)&&!confirm('衣物有未保存的资料，要返回草稿箱吗？'))return;
   }
   const back=bookDraftReturn?bookDraftShelfBack:m52DraftBack,active=()=>context===current&&link.isConnected&&outfitWriteScope(userFlow.session)===scope&&['admin','editor'].includes(userFlow.session.account?.role);
   link.setAttribute('aria-busy','true');
   try{
    const draft=await refreshDraftReturn(id,scope,active,kind);
    if(active())go(back(shelf,!editDraft||isGarmentEditDraft(draft,current.id)?draft?.id:''));

   }catch{if(active()){go(back(shelf));showDraftRecheck('暂未能核对原草稿的位置。仍显示上次读取的草稿。',{id,kind,...(editDraft?{garmentId:current.id}:{})});}}
   finally{if(link.isConnected)link.removeAttribute('aria-busy');}
   return;
  }
  if(link.hasAttribute('data-m52-return')&&context.page?.id==='M12'){
   const current=context,source=m52DraftSource(current.url.searchParams),scope=outfitWriteScope(userFlow.session);
   if(!source||link.getAttribute('aria-busy')==='true')return;
   const active=()=>context===current&&link.isConnected&&outfitWriteScope(userFlow.session)===scope&&['admin','editor'].includes(userFlow.session.account?.role);
   link.setAttribute('aria-busy','true');
   const editDraft=garmentEditDraftSource(current.url.searchParams,current.id),id=editDraft||current.id,kind=editDraft?'garmentedit':'garments';
   try{
    const draft=await refreshDraftReturn(id,scope,active,kind);
    if(active())go(m52DraftBack(source,!editDraft||isGarmentEditDraft(draft,current.id)?draft?.id:''));
   }catch{if(active()){go(m52DraftBack(source));showDraftRecheck('暂未能核对原草稿的位置。仍显示上次读取的草稿。',{id,kind,...(editDraft?{garmentId:current.id}:{})});}}
   finally{if(link.isConnected)link.removeAttribute('aria-busy');}
   return;
  }
  if(link.matches('.m19-related')&&context.page?.id==='M19'){
   if(link.getAttribute('aria-busy')==='true')return;
   const scope=context,session=userFlow.session,active=()=>context===scope&&session===userFlow.session&&link.isConnected;
   const content=[...link.childNodes];let waiting=false;link.setAttribute('aria-busy','true');
   const progress=setTimeout(()=>{if(active()){waiting=true;link.textContent='正在核对衣物…';}},450);
   try{await refreshReminderInputs(undefined,active);if(active())go(link.href);}
   catch{if(active())pop('暂时无法核对衣物，留在当前提醒，请重试。');}
   finally{clearTimeout(progress);if(link.isConnected){if(waiting)link.replaceChildren(...content);link.removeAttribute('aria-busy');}}
   return;
  }
  if(link.dataset.m16Action&&context.page?.id==='M16'){
   await launchOutfitDetail(link);return;
  }
  if(link.hasAttribute('data-m14-try')&&context.page?.id==='M14'){
   const current=context,id=link.dataset.m14Try,label=link.querySelector('[data-m14-try-label]');
   if(current.outfitLaunching)return;
   current.outfitLaunching=true;link.setAttribute('aria-busy','true');
   const caption=label?.textContent;
   const active=()=>current===context;
   const showWait=setTimeout(()=>{if(active()&&label?.isConnected)label.textContent='核对中…';},450);
   try{
    await refreshOutfits(active,deadlineSignal(8000));if(!active())return;
    const row=one('outfits',id);
    if(!row){patchOutfitList();pop('这套搭配已不在列表');return;}
    const target=new URL('/try-on',location.href);target.searchParams.set('outfitId',id);
    const listPath=outfitListOrigin(new URL(link.href));
    if(listPath)target.searchParams.set('outfitList',listPath);
     const result=tryOnSelection(target.searchParams,key=>one('garments',key),()=>row,false);
     if(result.issue||!result.selection.length)target.searchParams.set('replace','1');
     else target.searchParams.set('live','1');
     go(target.href);
   }catch{if(active())pop('没能核对当前可穿衣物，请重试');}
   finally{
    clearTimeout(showWait);current.outfitLaunching=false;
    if(link.isConnected){link.removeAttribute('aria-busy');if(label)label.textContent=caption;}
   }
   return;
  }
  const weatherHelp=link.hasAttribute('data-m18-weather-help');
  const weatherMode=link.hasAttribute('data-m18-mode');
  if((globalLink||weatherHelp||weatherMode||link.hasAttribute('data-m18-preview'))&&context.page?.id==='M18'){
   if(weatherMode&&new URL(link.href).searchParams.get('plan')===context.url.searchParams.get('plan'))return;
   const weather=app.querySelector('form[data-form=weather]');
   if(weather?.dataset.saving){pop('正在保存手填天气，请稍等。');return;}
   if(hasM18Edits(weather)){
    if(weatherHelp){
     modal('天气说明','<p>'+tx(weatherHelpText)+'</p><p class="notice">刚才填的条件还在。关掉说明就能继续填写。</p>');
     return;
    }
    if(!confirm('当前天气条件还没保存，切换后会丢失本次输入。确定切换？'))return;
   }
  }
  if(link.dataset.mainTab&&tabs.some(t=>t[2]===link.dataset.mainTab)){openPrimaryTab(link.dataset.mainTab);return;}
  const f=document.querySelector('#m11-editor');
  if(link.hasAttribute('data-editor-retake')&&f&&context.editor){
   if(f.dataset.saving)return;
   editorMemory=keepEditor(f,context.editor);
  }
  go(link.href);return;
 }
 const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,v=b.dataset.value;
 if(a.startsWith('family-'))return familyAction(a,b,v);
 if(a.startsWith('media-'))return mediaAction(a,v,b);
 switch(a){
  case 'back':{
   if(context.page?.id==='M18'){
    const weather=app.querySelector('form[data-form=weather]');
    if(weather?.dataset.saving){pop('正在保存手填天气，请稍等。');break;}
    if(hasM18Edits(weather)&&!confirm('当前天气条件还没保存，要放弃本次修改吗？'))break;
    if(history.state?.internal)discardHistoryEditor=context;
   }
   if(context.page?.id==='M16'&&/^\/outfits(?:\?[^#\\]*)?$/.test(v||''))go(v);
   else if(history.state?.internal)history.back();
   else go(context.page?.id==='M16'?'/outfits':'/today');
   break;
  }
  case 'm48-search-toggle':{
   const form=app.querySelector('#m48-search');
   if(context.page?.id!=='M48'||!form)break;
   const opening=form.hidden;
   form.hidden=!opening;b.setAttribute('aria-expanded',String(opening));
   if(opening)form.elements.q.focus();else b.focus();
   break;
 }
 case 'm17-back':
  if(!mayLeaveWearPage())break;
  if(history.state?.internal){discardHistoryEditor=context;history.back();}else go(v);
  break;
  case 'm17-delete':{
   const page=context,row=one('wear',v),session=userFlow.session,f=app.querySelector('[data-form=wear]');
   if(page.page?.id!=='M17'||page.id!==v||!row||b.disabled||f?.dataset.saving||page.wearDeleteCheck||session.account?.role==='viewer')break;
   if(!confirm('删除这条穿着记录？已发生的洗护变更不会撤销。'))break;
   const active=()=>context===page&&session===userFlow.session&&b.isConnected;
   const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   const submit=f?.querySelector('[type=submit]'),wasDisabled=submit?.disabled;
   const attempt={id:v,demo:row.demo,revision:Number(b.dataset.revision),scope,session,b,submit,wasDisabled};
   page.wearDeleting=true;b.disabled=true;if(submit)submit.disabled=true;
   wearDeleteStatus('正在删除穿着记录…');
   try{
    await remove('wear',{...row,_rev:attempt.revision},{optimistic:true,signal:deadlineSignal(8000)});
    if(active())finishWearDeletion(page);
   }catch(e){if(active()){
    if(e.status===409){page.wearDeleteChanged=true;wearDeleteStatus('原记录已经更新，未删除。请重新打开详情。');}
    else if(!e.status||e.status>=500){page.wearDeleteCheck=attempt;await checkWearDeletion(page,attempt);}
    else wearDeleteStatus('未能删除。请检查后再试。');
   }}
   finally{
    page.wearDeleting=false;
    if(active()&&!page.wearDeleteCheck&&!page.wearDeleteChanged){b.disabled=false;if(submit)submit.disabled=wasDisabled;}
   }
   break;
  }
  case 'm17-delete-check':{
   const page=context,attempt=page.wearDeleteCheck;
   if(!attempt||page.wearDeleting||b.disabled||attempt.session!==userFlow.session)break;
   await checkWearDeletion(page,attempt);break;
  }
  case 'm41-reload-members':if(context.page?.id==='M41'&&b.closest('[data-form=family-role]'))render();break;
  case 'close':if(mayCloseSheet())sheet.close();break;
  case 'outfit-favorite':await favoriteOutfit(b,v);break;
  case 'm15-history-check':await verifyOutfitHistory(b);break;
  case 'm15-history-open':{
   const editor=context.outfitEditor;
   if(context.page?.id==='M15'&&editor?.historyReceipt&&editor.historyTarget&&
      editor.creationAttempt?.scope===outfitWriteScope(userFlow.session)&&editor.wearer===(state.settings.childId||'home'))
    go(editor.historyTarget);
   break;
  }
  case 'm15-pick':await openOutfitPicker(b,v);break;
  case 'm15-select':pickOutfitPiece(v);break;
  case 'm15-confirm-choice':pickOutfitPiece(v,true);break;
  case 'm15-cancel-choice':{
   const editor=context.outfitEditor;
   if(editor?.pendingChoice&&editor.openSlot===v&&!editor.busy&&userFlow.session.account?.role!=='viewer')showOutfitPicker(editor,v);
   break;
  }
  case 'm15-scene':{
   const f=app.querySelector('#m15-editor');if(!f)break;
   f.querySelector('[data-m15-notes]').open=true;f.elements.scene.focus();break;
  }
  case 'm15-remove':{
   const q=context.outfitEditor;
   if(!q||q.busy||userFlow.session.account?.role==='viewer'||!q.ids.includes(v))break;
   readOutfitFields(q);q.undo=[...q.ids];q.ids=q.ids.filter(id=>id!==v);
   if(!q.stale)q.issue='已从本页移除，尚未保存。';
   repaintOutfit();break;
  }
  case 'm15-undo':{
   const q=context.outfitEditor;if(!q?.undo||q.busy)break;
   readOutfitFields(q);q.ids=q.undo;q.undo=null;if(!q.stale)q.issue='';
   repaintOutfit();break;
  }
  case 'm15-review':await reloadOutfitEdit(b);break;
  case 'm15-detach-weather':{
   const q=context.outfitEditor;if(!q||q.busy)break;
   readOutfitFields(q);q.weatherRev=null;q.detachWeather=false;q.issue='天气关联已清除，可手动保存这套搭配。';
   repaintOutfit();break;
  }
  case 'm15-back':{
   const q=context.outfitEditor;if(q?.busy)break;
   readOutfitFields(q);
   if(q&&outfitInputChanged(q)&&!confirm('返回会丢弃本页未保存的修改。确定返回吗？'))break;
   if(!context.id&&outfitCreateGarmentOrigin(context.url)){outfitMemory=null;go(v);}
   else if(history.state?.internal){discardHistoryEditor=context;history.back();}else go(v);break;
  }
  case 'm11-review':{
   const current=context,f=document.querySelector('#m11-editor'),editor=current.editor,session=userFlow.session;
   if(!f||!editor||f.dataset.saving||b.disabled)return;
   const active=()=>context===current&&userFlow.session===session&&f.isConnected;
   const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   const caption=b.textContent;b.disabled=true;b.setAttribute('aria-busy','true');
   const showWait=setTimeout(()=>{if(active()&&b.isConnected)b.textContent='正在核对最新记录…';},400);
   try{
    await refreshEditorRows(editor.id,editor.inventory,captureScope,active);
    if(!active())return;
    const retained=keepEditor(f,editor);
    const latest=one(editor.inventory?'garments':'drafts',editor.id);
    if(!latest||!editor.inventory&&one('garments',editor.id)){editorMemory=null;render();return;}
    editorMemory={...retained,revision:baseRev(latest),review:true};
    render();
   }catch{if(active())setEditorStatus(f,'暂时未能核对最新记录，输入仍保留，请稍后再试。',true);}
   finally{
    clearTimeout(showWait);
    if(b.isConnected){b.disabled=false;b.textContent=caption;b.removeAttribute('aria-busy');}
   }
   break;
  }
  case 'care':modal('更新洗护状态',['可穿','待洗','晾晒','收纳'].map(s=>control(s,'set-care',v+':'+s)).join(''));break;
  case 'set-care':{
   const [id,s]=v.split(':'),row=one('garments',id);
   if(careStates.includes(s))await mutateGarment(b,row,{care:s},'洗护状态已更新',{onSaved:saved=>paintCareUndo(row,saved)});
   break;
  }
  case 'm12-undo-care':{
   const undo=careUndoByButton.get(b);if(!undo||undo.scope!==context||b.disabled)return;
   const row=one('garments',undo.id);
   if(Date.now()>=undo.until||!row||row._rev!==undo.rev||row.care!==undo.current){
    b.closest('.m12-care-undo')?.remove();pop('不能撤销这次变更，请核对当前洗护状态');return;
   }
   await mutateGarment(b,row,{care:undo.prior},'已撤销这次洗护变更');
   break;
  }
  case 'm12-copy-garment':{
   const scope=context,source=one('garments',v);
   if(scope.page?.id!=='M12'||scope.id!==v||!source||source.lifecycle&&source.lifecycle!=='在用'||b.disabled||userFlow.session.account?.role==='viewer')return;
   const session=userFlow.session,copyActor=session.account?.id||'local',childId=state.settings.childId||'home';
   const active=()=>context===scope&&session===userFlow.session&&childId===(state.settings.childId||'home');
   const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   const filters=new URLSearchParams(scope.url.searchParams);filters.delete('side');
   const resume=list('drafts').find(d=>d.kind==='garments'&&d.copiedFromGarment===v&&d.copyActor===copyActor&&(d.childId||'home')===childId&&!one('garments',d.id));
   if(resume){go(garmentEditorURL(false,resume.id,filters));pop('已打开尚未入库的副本草稿');return;}
   const id=scope.copyDraftId??=uid();
   const fields=Object.fromEntries(['name','category','color','size','season','material','weight','pattern'].filter(k=>typeof source[k]==='string'&&source[k].trim()).map(k=>[k,source[k]]));
   const draft=scope.copyDraftIntent??={...fields,id,kind:'garments',childId,copiedFromGarment:source.id,copyActor,created:day(),updated:day(),_rev:0};
   b.disabled=true;
   const matches=existing=>existing&&existing._rev===1&&Object.keys(draft).every(k=>k==='_rev'||existing[k]===draft[k]);
   try{
    let existing;
    if(scope.copyNeedsReadback){
     existing=await refreshDraftReturn(id,captureScope,active);
     if(!active())return;
     if(existing&&!matches(existing))throw Error('不能确认这份副本草稿，未改动衣柜');
    }
    if(!existing){
     scope.copyNeedsReadback=true;
     try{await save('drafts',draft,{optimistic:true,signal:deadlineSignal(10000)});}
     catch(e){
      if(!active())return;
      if(e.status!==409)throw e;
      existing=await refreshDraftReturn(id,captureScope,active);
      if(!active())return;
      if(!matches(existing))throw Error('不能确认这份副本草稿，未改动衣柜');
     }
    }
    if(!active())return;
    scope.copyNeedsReadback=false;
    go(garmentEditorURL(false,id,filters));pop('已打开副本草稿，尚未入库');
   }catch{if(active())pop('未收到副本草稿确认，可原样重试。');}
   finally{if(b.isConnected)b.disabled=false;}
   break;
  }
  case 'm24-undo-custody':await undoBookCustody(b);break;
  case 'm12-status':{
   if(!one('garments',v)||userFlow.session.account?.role==='viewer')return;
   modal('衣物去向','<p>送人、出售或退货后不再推荐试穿。购买和历史仍保留；退货不会自动退款，退款请在购买记录中另记。改回在用时会先设为待复查和收纳。</p>'+['在用','已送人','已出售','已退货'].map(s=>control(s,'m12-set-status',v+':'+s,'tiny')).join(''));break;
  }
  case 'm12-set-status':{
   const [id,s]=v.split(':'),row=one('garments',id);
   if(!row||!['在用','已送人','已出售','已退货'].includes(s))break;
   const verify=s==='在用'&&row.lifecycle&&row.lifecycle!=='在用';
   const change=verify?{lifecycle:s,fit:'待复查',fitCheckedAt:null,care:'收纳'}:{lifecycle:s};
   await mutateGarment(b,row,change,verify?'已放回衣柜，请重新核对合身与洗护':'已更新衣物去向，购买记录未改');break;
  }
  case 'm34-refresh':{
   const before=context,session=userFlow.session,status=app.querySelector('[data-m34-refresh-status]');
   if(before.page?.id!=='M34'||!status||b.disabled)return;
   const active=()=>context===before&&session===userFlow.session&&b.isConnected;
   b.disabled=true;b.setAttribute('aria-busy','true');status.textContent='正在读取最新流水…';
   try{
    await refreshPurchases(active);if(!active())return;
    const query=app.querySelector('#m34-q').value,range=app.querySelector('.m34-range');
    const dates=Object.fromEntries(['month','from','to'].map(k=>[k,range.querySelector('[name='+k+']').value]));
    const wasOpen=range.open;render(false);
    app.querySelector('#m34-q').value=query;
    const updated=app.querySelector('.m34-range');updated.open=wasOpen;
    for(const [k,value] of Object.entries(dates)){
     const input=updated.querySelector('[name='+k+']');
     input.value=value;
     syncNativePeriod(input);
    }
    app.querySelector('[data-m34-refresh-status]').textContent='已更新当前筛选的流水。';
    app.querySelector('[data-action=m34-refresh]').focus({preventScroll:true});
   }catch{if(active())status.textContent='没能读取最新流水，仍显示上次结果。可再试一次。';}
   finally{if(b.isConnected){b.disabled=false;b.removeAttribute('aria-busy');}}
   break;
  }
  case 'm34-export':{
   const before=context,session=userFlow.session,f=transactionQuery(before.url.searchParams),status=app.querySelector('[data-m34-status]');
   const active=()=>before===context&&session===userFlow.session&&status?.isConnected;
   if(before.page?.id!=='M34'||!status||b.disabled)return;
   if(f.invalid){status.textContent='请先核对日期范围。';return;}
   const ctl=new AbortController();before.m34Export=ctl;let timedOut=false;
   const clock=setTimeout(()=>{if(!ctl.signal.aborted){timedOut=true;ctl.abort();}},12000);
   b.disabled=true;b.setAttribute('aria-busy','true');status.textContent='正在整理当前筛选的流水…';
   try{
    const q=transactionParams({...f,overview:undefined});q.set('scope','transactions');q.set('format','csv');
    const r=await fetch('/api/export?'+q,{method:'POST',cache:'no-store',signal:ctl.signal,headers:{'x-he-export-scope':exportScope(session)}});
    if(!active()||ctl.signal.aborted)return;
    if(!r.ok)throw Error((await r.json().catch(()=>null))?.error||'暂时不能导出');
    const csv=await r.blob();if(!active()||ctl.signal.aborted)return;
    const url=URL.createObjectURL(csv),a=document.createElement('a');
    a.href=url;a.download='小鲸成长屋-流水-'+day()+'.csv';document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    status.textContent='已发起 CSV 下载，可在浏览器的下载中查看。';
   }catch(e){if(active()&&!timedOut&&!ctl.signal.aborted)status.textContent=e.message+'。';}
   finally{
    clearTimeout(clock);if(before.m34Export===ctl)delete before.m34Export;
    if(active()&&timedOut)status.textContent='整理超时，未发起下载。原筛选保留，可重试。';
    if(b.isConnected){b.disabled=false;b.removeAttribute('aria-busy');}
   }
   break;
  }
  case 'm37-gift':
  case 'm37-skip':{
   const row=b.closest('.m37-row');
   if(!row||row.closest('form')?.dataset.saving)return;
   const pick=row.querySelector('[data-m37-pick]'),gift=row.querySelector('[data-action=m37-gift]'),amount=row.querySelector('[data-m37-amount]');
   if(a==='m37-skip'){
    pick.checked=false;gift.setAttribute('aria-pressed','false');amount.disabled=false;
    return;
   }
   const mark=gift.getAttribute('aria-pressed')!=='true';
   pick.checked=true;gift.setAttribute('aria-pressed',String(mark));amount.disabled=mark;return;
  }
  case 'm36-refund-delete':{
   const before=context,session=userFlow.session,id=before.id,p=one('purchases',id);
   if(before.page?.id!=='M36'||app.querySelector('form[data-form=refund]')?.dataset.saving||before.m36Delete||before.m36RefundDelete||!p||b.disabled||session.account?.role==='viewer'||!refundHistory(p).some(x=>x.key===v))return;
   if(!confirm('删除这笔误录的退款？相应日期的统计会重算，其他退款和购买记录不会删除。'))return;
   const attempt={id,key:v,rev:baseRev(p),demo:!!p.demo,session,scope:JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home])};
   const active=()=>before===context&&session===userFlow.session;
   before.m36RefundDelete=attempt;b.disabled=true;reportPurchaseDelete('正在删除这笔退款，请稍等。');
   try{
    await changePurchaseRefund(id,v,attempt.rev,null,deadlineSignal(8000));
    if(active())finishRefundDelete(before,false);
   }catch(e){
    if(!active())return;
    if(!e.status||[404,409].includes(e.status)||e.status>=500)await checkRefundDelete(before,attempt);
    else{delete before.m36RefundDelete;reportPurchaseDelete(e.message||'无法删除这笔退款。');}
   }finally{if(active()&&!before.m36RefundDelete&&b.isConnected)b.disabled=false;}
   break;
  }
  case 'm36-refund-delete-check':{
   const attempt=context.m36RefundDelete;if(attempt?.session===userFlow.session&&!attempt.checking)await checkRefundDelete(context,attempt);
   break;
  }
  case 'm36-order-delete':{
   const before=context,session=userFlow.session,x=one('purchases',v);
   if(before.page?.id!=='M36'||app.querySelector('form[data-form=refund]')?.dataset.saving||before.id!==v||!x||b.disabled||before.m36Delete||before.m36RefundDelete||session.account?.role==='viewer')return;
   const n=refundHistory(x).length;
   if(!confirm('确认删除购买'+(n?'和全部 '+n+' 笔退款':'')+'？将从统计移除，但保留库存及阅读记录。'))return;
   const attempt={id:v,rev:baseRev(x),demo:!!x.demo,session,scope:JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home])};
   const active=()=>before===context&&session===userFlow.session;
   before.m36Delete=attempt;b.disabled=true;
   reportPurchaseDelete('正在删除这笔购买，请稍等。');
   try{
    await remove('purchases',x,{optimistic:true,signal:deadlineSignal(8000)});
    if(active())finishPurchaseDelete(before,false);
   }catch(e){
    if(!active())return;
    if(!e.status||e.status===409||e.status>=500)await checkPurchaseDelete(before,attempt);
    else{delete before.m36Delete;reportPurchaseDelete(e.message||'无法删除这笔购买。');}
   }finally{if(active()&&!before.m36Delete&&b.isConnected)b.disabled=false;}
   break;
  }
  case 'm36-order-delete-check':{
   const attempt=context.m36Delete;if(attempt?.session===userFlow.session&&!attempt.checking)await checkPurchaseDelete(context,attempt);
   break;
  }
  case 'm51-retry':if(v==='today'&&location.pathname==='/offline')location.replace('/today');else location.reload();return;
  case 'm50-copy':{
   if(context.page?.id!=='M50')return;
   const summary=['小鲸成长屋手机版','页面：帮助与产品说明','应用版本：'+String(manifest.appVersion||'未标记'),'摘要不含照片、账号、邀请链接或家庭记录。'].join('\n');
   try{await navigator.clipboard.writeText(summary);pop('诊断摘要已复制，未自动发送');}
   catch{modal('手动复制诊断摘要','<textarea id="m50-copy-area" readonly rows="5" aria-label="诊断摘要">'+tx(summary)+'</textarea>');document.getElementById('m50-copy-area')?.select();}
   return;
  }
  case 'm48-review':{
   if(context.page?.id!=='M48'||userFlow.session.account?.role==='viewer')return;
   const [kind,id]=v.split(':'),row=['garments','books'].includes(kind)&&list(kind,{archive:true}).find(x=>x.id===id);
   if(!row)return;
   const chooser=(name,label,choices,preferred)=>'<label class="field">'+label+'<select name="'+name+'" required>'+choices.map(x=>'<option'+(x===preferred?' selected':'')+'>'+tx(x)+'</option>').join('')+'</select></label>';
   modal('恢复 '+tx(row.name),'<p>归档会解除，购买账目和使用回忆不会重算。已送出、出售或退货的原去向仍保留。</p><form data-form="m48-restore" data-id="'+tx(v)+'" data-revision="'+baseRev(row)+'">'+
    (kind==='garments'?chooser('fit','重新确认合身状态',fitStates,'待复查')+chooser('care','重新确认洗护状态',careStates,'收纳'):
     chooser('inventoryStatus','恢复到',bookInventoryStates.filter(x=>x!=='借出'),'在家'))+
    '<label class="line"><input name="reviewed" type="checkbox" required>我已核对物品当前状态</label><p data-m48-restore-status role="status" hidden></p><button type="submit" class="btn primary">确认恢复</button></form>');
   return;
  }
  case 'archive':case 'restore':case 'delete':{
   const [kind,id]=v.split(':');const x=one(kind,id)||list(kind,{archive:true}).find(k=>k.id===id);if(!x)return;
   if(kind==='garments'){
    if(a==='delete'&&!confirm('删除后不能在收藏箱恢复。关联购买、退款和穿着历史不会随衣物删除；账本金额不变。只想暂时移出衣柜，可改用归档。确认删除？'))return;
    await mutateGarment(b,x,{archived:a==='archive'},a==='archive'?'已归档，可在收藏箱恢复':a==='restore'?'已恢复':'衣物已删除，账本未改',{exit:a!=='restore',deleted:a==='delete'});return;
   }
   if(kind==='reading'&&a==='delete'){
    const before=context,session=userFlow.session,f=app.querySelector('[data-form=reading]');
    if(!f||f.dataset.id!==id||session.account?.role==='viewer'||b.disabled||f.dataset.saving||f.dataset.conflict==='yes'||f.m30Deleting||f.m30DeleteCheck||f.m30Reloading)return;
    if(!confirm('删除共读记录后会重算阅读次数、最近喜好和成长主题的共读来源。单独记录的家长观察、藏书及账目不会删除。确定删除？'))return;
    const active=()=>context===before&&session===userFlow.session&&f.isConnected;
    const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
    const submit=f.querySelector('[type=submit]'),attempt={id,demo:x.demo,revision:Number(f.dataset.rev)||0,session,scope,b};
    b.disabled=true;submit.disabled=true;f.m30Deleting=true;
    reportReading(f,'正在删除这条共读记录…');
    try{
     await remove(kind,{...x,_rev:attempt.revision},{optimistic:true,signal:deadlineSignal(8000)});
     if(active())finishReadingDeletion(before);
    }catch(e){if(active()){
     if(e.status===409)reportReading(f,'这条记录已修改，未删除。请先查看最新记录。',true);
     else if(!e.status||e.status>=500){f.m30DeleteCheck=attempt;await checkReadingDeletion(f,before,attempt);}
     else reportReading(f,'未能删除，请检查后重试。');
    }}
    finally{
     f.m30Deleting=false;
     if(active()&&!f.m30DeleteCheck&&f.dataset.conflict!=='yes'){b.disabled=false;submit.disabled=false;}
    }
    break;
   }
   if(kind==='books'&&a==='delete'){
    if(bookInventory(x)==='借出')throw Error('请先归还借出的图书');
    if(!confirm('从书架和归档中删除这册？共读与购买记录仍保留。此操作不能从收藏箱恢复。'))return;
    await save(kind,{id:x.id,name:x.name,isbn:x.isbn,format:x.format,deleted:true,_rev:x._rev,demo:x.demo},{optimistic:true});
   }else if(a==='delete'){if(!confirm(kind==='purchases'?'删除这笔购买及其退款？统计将重算，库存与阅读不受影响。':'确定删除这条记录？'))return;await remove(kind,x);}
   else {if(kind==='books'&&a==='archive'&&bookInventory(x)==='借出')throw Error('请先归还借出的图书');await save(kind,{...x,archived:a==='archive'},kind==='books'?{optimistic:true}:{});}
   if(a==='restore'){render();pop('已恢复');}else {go(kind==='observations'?growthBack(context.url):kind==='garments'?'/wardrobe':kind==='books'?(context.url.searchParams.get('from')==='books'?booksURL('/books',context.url.searchParams,{batch:''}):bookShelfReturn(context.url.searchParams,'',{anchor:false})||'/bookshelf'):kind==='reading'?(readingListReturn(context.url.searchParams.get('history'))||'/reading-logs'):kind==='wear'?wearPath({source:context.url.searchParams.get('outfitId'),garment:context.url.searchParams.get('garmentId')}):kind==='purchases'?(transactionReturn(context.url)||'/spending'):'/spending');pop(a==='archive'?'已归档，可在收藏箱恢复':'已删除');}break;
  }
  case 'm32-revert-photo':{
   const c=camera,f=app.querySelector('[data-form=observation]');
   if(context.page?.id!=='M32'||!f||f.elements.removePhoto.checked||f.m32Uncertain||f.dataset.conflict==='yes'||!canRevertCapturePhoto(c,'photo'))break;
   URL.revokeObjectURL(c.pending.photo.url);
   delete c.pending.photo;delete c.issues.photo;c.saveError='';
   showPhoto();captureBusy(c);f.querySelector('.m32-pick summary')?.focus({preventScroll:true});
   pop(c.source.photo?'已撤回这次选择，原照片未改':'已撤回这次选择');
   break;
  }
  case 'm32-zoom':{
   if(context.page?.id!=='M32'||userFlow.session.account?.role==='viewer')return;
   const f=app.querySelector('form[data-form=observation]');
   const flat=camera.pending.photo?.url;
   const src=v==='edit'&&f&&!f.elements.removePhoto.checked?(flat?.startsWith('blob:')?tx(flat):pic(camera.source.photo)):v==='read'&&!f?pic(one('observations',context.id)?.photo):'';
   if(src)modal('观察照片',`<figure class="m10-zoom-photo"><img src="${src}" alt="当前观察照片放大预览"><figcaption>只查看照片，不会上传或保存</figcaption></figure>`);
   break;
  }
  case 'm30-source':{
   const details=app.querySelector('#m30-source-panel');if(!details)return;
   details.hidden=!details.hidden;details.open=!details.hidden;b.setAttribute('aria-expanded',String(!details.hidden));
   if(!details.hidden)details.querySelector('[name=sourceKey]').focus({preventScroll:true});
   break;
  }
  case 'm30-clear':{
   const f=b.closest('[data-form=reading]');if(!f||!['mood','progress'].includes(v))return;
   f.querySelectorAll('input[name='+v+']').forEach(x=>x.checked=false);break;
  }
  case 'm30-accept-edition':{
   const f=b.closest('[data-form=reading]'),pending=f?.pendingEdition;
   if(!pending||b.disabled||pending.select.selectedOptions[0]!==pending.option)return;
   pending.option.dataset.editionKey=pending.key;
   pending.option.textContent=pending.label;
   const hero=app.querySelector('.m30-book h2');
   if(hero)hero.textContent=pending.label;
   app.querySelector('[data-m30-edition-summary]')?.remove();
   const art=app.querySelector('.m30-book img.m30-cover');
   if(art){const placeholder=document.createElement('span');placeholder.className='m30-cover m30-placeholder';placeholder.textContent='📘';placeholder.setAttribute('aria-label','新版次封面未核对');art.replaceWith(placeholder);}
   f.pendingEdition=null;b.hidden=true;
   reportReading(f,'已确认新版次。输入仍保留，请点保存共读记录。');
   break;
  }
  case 'm30-delete-check':{
   const f=b.closest('[data-form=reading]'),attempt=f?.m30DeleteCheck;
   if(!attempt||f.m30Deleting||b.disabled||attempt.session!==userFlow.session)return;
   await checkReadingDeletion(f,context,attempt);break;
  }
  case 'm30-refresh':{
   const f=b.closest('[data-form=reading]');
   if(!f||b.disabled||f.dataset.saving||f.m30Deleting||f.m30DeleteCheck||f.m30Reloading)return;
   if(f.m30HistoryReceipt){
    const before=context,session=userFlow.session,marker=f.m30HistoryReceipt;
    const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
    const active=()=>context===before&&session===userFlow.session&&f.isConnected&&f.m30HistoryReceipt===marker;
    b.disabled=true;reportReading(f,'正在核对上次保存，不会重复提交…');
    try{
     const {reading,neverCreated}=await readingHistoryReceipt(marker.id,scope,active);
     if(!active())return;
     f.querySelector('[data-m30-found]')?.remove();
     if(reading){
      const q=new URLSearchParams({mode:'view',history:readingListReturn(before.url.searchParams.get('history'))||'/reading-logs'});
      if(growthNodeReturn(before.url))for(const [k,v] of growthNodeParams(before.url,before.url.searchParams.get('nodeId')))q.set(k,v);
      const link=document.createElement('a');link.className='btn tiny';link.dataset.m30Found='';
      link.href='/reading-logs/'+encodeURIComponent(reading.id)+'?'+q;link.textContent='查看已保存的共读';b.after(link);
      b.hidden=true;reportReading(f,'已找到这个编号的共读。当前输入不会自动保存。');
     }else if(neverCreated){
      delete f.m30HistoryReceipt;delete f.dataset.conflict;f.querySelector('button[type=submit]').disabled=false;
      b.hidden=true;reportReading(f,'还没找到已保存的共读。可以继续填写，再用原编号保存。');
     }else{b.hidden=true;reportReading(f,'这个编号的共读已不在记录中。不会自动重新创建。');}
    }catch{if(active())reportReading(f,'暂不能核对上次保存。当前输入保留，请再试一次。',true);}
    finally{if(b.isConnected)b.disabled=false;}
    return;
   }
   if(!confirm('成功载入最新版后会放弃本页未保存的改动，确定继续？'))return;
   const before=context,session=userFlow.session,locked=[...f.elements,...app.querySelectorAll('.m30-delete')].filter(e=>'disabled'in e&&!e.disabled);
   const active=()=>context===before&&session===userFlow.session&&f.isConnected;
   f.m30Reloading=true;f.setAttribute('aria-busy','true');for(const field of locked)field.disabled=true;
   reportReading(f,'正在读取最新共读记录…');
   try{await refreshReadingInputs(deadlineSignal(8000),active);if(active()){
    const saved=f.dataset.requestId&&one('reading',f.dataset.requestId);
    const history=readingListReturn(before.url.searchParams.get('history'))||'/reading-logs';
    const returnQ=new URLSearchParams({mode:'view',history});
    if(growthNodeReturn(before.url))for(const [k,v] of growthNodeParams(before.url,before.url.searchParams.get('nodeId')))returnQ.set(k,v);
    if(saved)go('/reading-logs/'+encodeURIComponent(saved.id)+'?'+returnQ);
    else render();
   }}
   catch{if(active())reportReading(f,'未能加载最新记录，当前输入仍保留。可重试。',true);}
   finally{
    f.m30Reloading=false;
    if(f.isConnected){f.removeAttribute('aria-busy');for(const field of locked)field.disabled=false;}
   }
   break;
  }
  case 'm24-custody-history-check':await verifyCustodyHistory(b);break;
  case 'm23-intake-history-check':await verifyBookIntakeHistory(b);break;
  case 'm23-intake-history-open':{
   const marker=context.m23IntakeHistory;
   if(context.page?.id==='M23'&&marker?.target&&marker.session===userFlow.session)go(marker.target);
   break;
  }
  case 'm39-history-check':await verifyMeasurementHistory(b);break;
  case 'm43-history-check':await verifyPreferenceHistory(b);break;
  case 'm43-history-reload':{
   const form=b.closest('form[data-form=preferences]');
   if(context.page?.id==='M43'&&form?.m43HistoryReceipt)location.reload();
   break;
  }
  case 'm17-history-check':{
   const f=b.closest('form[data-form=wear]'),marker=f?.m17HistoryReceipt,scope=context,session=userFlow.session;
   if(scope.page?.id!=='M17'||!marker||b.disabled)return;
   const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   const active=()=>scope===context&&session===userFlow.session&&f.isConnected&&f.m17HistoryReceipt===marker;
   const line=f.querySelector('[data-m17-status]');line.hidden=false;line.textContent='正在核对穿着和洗护，不会重新提交…';b.disabled=true;
   try{
    const {wear,neverCreated,careFresh}=await wearHistoryReceipt(marker.id,captureScope,active);
    if(!active())return;
    f.querySelector('[data-m17-found]')?.remove();
    if(wear){
     const q=scope.url.searchParams,back=new URL(wearPath({source:q.get('outfitId'),garment:q.get('garmentId'),outfitList:outfitListOrigin(scope.url),garmentFrom:garmentDetailOriginReturn(q)}),scope.url);
     const link=document.createElement('a');link.className='btn tiny';link.dataset.m17Found='';
     link.href='/wear-logs/'+encodeURIComponent(wear.id)+back.search+'#wear-detail';link.textContent='查看已保存的穿着记录';
     b.replaceWith(link);
     line.textContent=careFresh?'已找到这个编号的穿着记录，不会重复修改洗护。':'已找到这个编号的穿着记录；暂未读到最新洗护状态。';
    }else if(neverCreated){
     delete f.m17HistoryReceipt;b.remove();f.querySelector('[type=submit]').disabled=false;
     line.textContent='还没有查到已保存的记录，可用原编号继续保存。'+(marker.skippedLaundry?'请重新勾选需要待洗的衣物。':'');
    }else{b.remove();line.textContent='这个编号的穿着记录已不在列表中。不会自动重新创建。';}
   }catch{if(active())line.textContent='暂不能核对原穿着，请重试。没有重复修改洗护。';}
   finally{if(b.isConnected)b.disabled=false;}
   break;
  }
  case 'm32-refresh': await loadObservation(b);break;
  case 'm32-delete':{
   const before=context,c=camera,r=one('observations',v),session=userFlow.session;
   const f=app.querySelector('[data-form=observation]'),submit=f?.querySelector('[type=submit]');
   const revision=Number(app.querySelector('[data-m32-revision]')?.dataset.m32Revision||f?.dataset.revision)||1;
   if(!r||c.busy||c.observationDeleteCheck||f?.dataset.conflict==='yes'||b.disabled||session.account?.role==='viewer'||!confirm('删除这条家长观察？会重新计算成长来源，不会删除共读或其他观察。'))return;
   const active=()=>before===context&&c===camera&&session===userFlow.session;
   const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   c.busy=true;b.disabled=true;if(submit)submit.disabled=true;
   observationStatus('正在删除这条观察…');
   try{
    await remove('observations',{...r,_rev:revision},{optimistic:true,signal:deadlineSignal(8000)});
    if(active())finishObservationDeletion(before);
   }catch(e){
    if(!active())return;
    if(e.status===409){
     if(f)f.dataset.conflict='yes';
     observationStatus('记录已更新，未删除。请先载入最新版。',true);
    }else if(!e.status||e.status>=500){
     const check={id:v,revision,session,scope};
     c.observationDeleteCheck=check;
     await checkObservationDeletion(before,c,check,active);
    }else observationStatus('未能删除。请检查后再试。');
   }finally{
    c.busy=false;
    if(active()&&!c.observationDeleteCheck&&f?.dataset.conflict!=='yes'){
     if(b.isConnected&&b.disabled&&!app.querySelector('[data-action=m32-refresh]:not([hidden])'))b.disabled=false;
     if(submit)submit.disabled=false;
    }
   }
   break;
  }
  case 'm31-refresh':
  case 'm33-refresh':{
   if(b.disabled)return;
   const key=a==='m31-refresh'?'m31':'m33',before=context,session=userFlow.session,status=app.querySelector('[data-'+key+'-status]');
   const active=()=>before===context&&session===userFlow.session;
   b.disabled=true;b.setAttribute('aria-busy','true');status.textContent='正在读取最新成长记录…';
   try{await refreshGrowthInputs(active);if(active()){render();app.querySelector('[data-'+key+'-status]').textContent='已重新核对来源。';app.querySelector('[data-action='+key+'-refresh]').focus({preventScroll:true});}}
   catch{if(active())status.textContent='没能读取最新资料，仍显示上次加载的记录。可再试一次。';}
   finally{if(b.isConnected){b.disabled=false;b.removeAttribute('aria-busy');}}
   break;
  }
  case 'm09-filters':{
   const filters=document.querySelector('#m09-filters');if(filters){filters.open=true;filters.querySelector('summary').focus();filters.scrollIntoView({block:'start'});}break;
  }
  case 'batch-select':{
   const boxes=[...document.querySelectorAll('input[name=selected]')],next=boxes.some(x=>!x.checked);
   boxes.forEach(x=>x.checked=next);updateSelection();break;
  }
  case 'm52-refresh':{
   const before=context,session=userFlow.session,box=app.querySelector('[data-m52-recovery]');
   const status=box?.querySelector('[data-m52-recovery-status]');
   if(before.page?.id!=='M52'||session.account?.role==='viewer'||!box||box.hidden||!status||b.disabled)return;
   const wanted=before.m52RecheckTarget;
   const active=()=>context===before&&session===userFlow.session&&box.isConnected&&before.m52RecheckTarget===wanted;
   b.disabled=true;b.setAttribute('aria-busy','true');status.textContent='正在重新核对草稿箱…';
   try{
    await refreshDraftBox(active);
    if(!active())return;
    const row=wanted&&one('drafts',wanted.id),found=!!row&&row.kind===wanted.kind&&(!wanted.garmentId||isGarmentEditDraft(row,wanted.garmentId));
    render(false);
    const exact=found&&document.getElementById('draft-row-'+encodeURIComponent(wanted.id));
    if(exact){exact.scrollIntoView({block:'center'});exact.querySelector('.m52-next')?.focus({preventScroll:true});}
    pop(wanted?(exact?'已重新核对，并回到原草稿。':'已重新核对，原草稿已不在当前列表。'):'已重新核对草稿箱，没有再次丢弃或改动库存。');
   }catch{if(active())status.textContent='仍无法读取最新草稿。保留上次列表，可以再试一次。';}
   finally{if(b.isConnected){b.disabled=false;b.removeAttribute('aria-busy');}}
   break;
  }
  case 'delete-draft':{
   const d=one('drafts',v),before=context,session=userFlow.session;
   if(!d||before.page?.id!=='M52'||session.account?.role==='viewer'||b.disabled)return;
   const pending=draftDiscardPending.get(session)||new Set();
   if(pending.has(d.id)){pop('正在核对这份草稿，不会重复丢弃。');return;}
   if(!confirm('丢弃这份草稿？只丢弃草稿，不删除已入库衣物或图书。未引用照片需在资产管理另行清理。'))return;
   const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   const sameSession=()=>session===userFlow.session;
   const draftBoxVisible=()=>sameSession()&&context?.page?.id==='M52';
   pending.add(d.id);draftDiscardPending.set(session,pending);
   b.disabled=true;
   try{
    try{await remove('drafts',d,{optimistic:true,signal:deadlineSignal(8000)});}
    catch(e){
     if(!sameSession()||e.status&&e.status<500&&e.status!==409)throw e;
     let absent;
     try{
      if(draftBoxVisible())pop('正在核对原草稿，不会重复提交。');
      absent=await discardedDraftReadback(v,scope,sameSession);
     }catch{
      if(draftBoxVisible())showDraftRecheck('暂不能确认丢弃。仍显示上次读取的草稿。');
      return;
     }
     if(!draftBoxVisible())return;
     render(false);
     pop(absent?'原草稿已不在箱里，库存没有变化。':e.status===409?'草稿已变化，没有丢弃。请查看最新内容。':'草稿还在，没有确认丢弃。可核对后再试。');
     return;
    }
    if(draftBoxVisible()){render(false);pop('已丢弃草稿');}
   }catch(e){if(draftBoxVisible())pop(e.message);}
   finally{pending.delete(d.id);if(b.isConnected)b.disabled=false;}
   break;
  }
   case 'm23-zoom':{
    if(context.page?.id!=='M23'||!['photo','bookOriginal'].includes(v))return;
    const src=pic(one('drafts',b.form?.dataset.id)?.[v]),title=v==='photo'?'重绘封面':'实拍封面';
    if(src)modal(title,`<figure class="m10-zoom-photo"><img src="${src}" alt="${title}"></figure>`);
    break;
   }
   case 'm12-zoom':{
   const scope=context,side=scope?.url.searchParams.get('side')==='back'?'back':'photo';
   if(scope?.page?.id!=='M12'||v!==side||!b.querySelector('img')?.naturalWidth)return;
   const fromArchive=b.matches('.m48-photo-zoom')&&(scope.url.searchParams.get('from')==='archive'||
    userFlow.session.account?.role!=='viewer'&&purchaseInventoryContext(scope.url,'garments',scope.id));
   const row=fromArchive?list('garments',{archive:true}).find(g=>g.id===scope.id):one('garments',scope.id);
    const src=fromArchive?pic(row?.[side]):garmentSrc(row,side==='back');
   const label=side==='back'?'背面':'正面';
   if(src)modal(label+'照片',`<figure class="m10-zoom-photo"><img src="${src}" alt="${label}照片预览"><figcaption>仅查看当前照片的预览，不会上传或保存。</figcaption></figure>`);
   break;
  }
  case 'm11-zoom':{
   if(context.page?.id!=='M11'||!['photo','back'].includes(v))return;
   const kind=context.url.pathname.startsWith('/wardrobe/items/')?'garments':'drafts';
   const src=pic(one(kind,context.id)?.[v]),title=v==='back'?'背面':'正面';
   if(src)modal(title+'照片',`<figure class="m10-zoom-photo"><img src="${src}" alt="${title}照片预览"><figcaption>正在查看已保存的照片，不会保存表单</figcaption></figure>`);
   break;
  }
  case 'm10-zoom':{
   if(context.page?.id!=='M10'||camera.kind!=='garments'||camera.slot!==v)return;
   const flat=camera.pending[v]?.url,src=flat?.startsWith('blob:')?tx(flat):pic(camera.source[v]);
   const label=captureSlots('garments').find(([k])=>k===v)?.[1]||'当前';
   if(!src)return;
   modal(label+'照片',`<figure class="m10-zoom-photo"><img src="${src}" alt="${label}照片预览"><figcaption>预览用于核对，不会改变或保存照片</figcaption></figure>`);
   break;
  }
  case 'm11-read-label':readGarmentLabel(b);break;
  case 'm21-read-cover-text':openIntakeCoverWords();break;
  case 'm21-clear-cover-text':if(context.page?.id==='M21'&&!camera.busy){camera.coverTitle=null;showPhoto();}break;
  case 'm21-revert-photo':case 'm10-revert-photo':{
   const c=camera,book=a==='m21-revert-photo';
   if(context.page?.id!==(book?'M21':'M10')||c.slot!==v||!canRevertCapturePhoto(c,v))break;
   URL.revokeObjectURL(c.pending[v].url);
   delete c.pending[v];delete c.issues[v];c.saveError='';
   if(book&&v==='photo')c.coverTitle=null;
   showPhoto();captureBusy(c);
   const slot=[...app.querySelectorAll((book?'.m21-main':'.m10-steps')+' [data-action=capture-slot]')].find(button=>button.dataset.value===v&&button.getClientRects().length);
   const frame=app.querySelector('#photo-frame');if(!slot&&frame)frame.tabIndex=-1;
   (slot||frame)?.focus({preventScroll:true});
   pop(c.source[v]?'已撤回这次选择，原照片未改':'已撤回这次选择');
   break;
  }
  case 'm21-zoom':{
   if(context.page?.id!=='M21'||camera.kind!=='books'||camera.slot!==v)return;
   const flat=camera.pending[v]?.url,src=flat?.startsWith('blob:')?tx(flat):pic(camera.source[v]);
   const label=captureSlots('books').find(([k])=>k===v)?.[1]||'当前';
   if(src)modal(label+'照片',`<figure class="m10-zoom-photo"><img src="${src}" alt="${label}照片预览"><figcaption>只查看这一张，不会上传或保存</figcaption></figure>`);
   break;
  }
  case 'capture-book-photo-check':
   if(context.page?.id==='M21'&&bookPhotoCheckAvailable(camera))await draft('books',{},'check');break;
  case 'capture-save':await draft(v,{},'saved');break;
  case 'm39-editor-profile-retry':if(context.page?.id==='M39')render();return;
  case 'm39-revise':{
   if(context.page?.id!=='M39'||userFlow.session.account?.role==='viewer')return;
   const profile=childProfile(one('settings','home')),row=profile.history.find(x=>x.id===v);
   if(!row)return;
   const fields=measurementKeys.map((key,i)=>'<label class="field">'+childDimensions[i].join('（')+'）<input name="'+key+'" inputmode="decimal" value="'+tx(row[key]??'')+'" placeholder="留空则移除本次该数值"></label>').join('');
   modal('更正这条测量','<form class="m39-revision-panel" data-form="m39-measure-revise" data-child="'+tx(profile.id)+'" data-revision="'+profile.revision+'" data-intent="'+tx(row.id)+'">'+
    '<p>只更正这一条，不会改其他记录或宝宝模型。</p><label class="field">测量日期'+childMeasurementDateField(row.date)+'</label>'+
    fields+'<p data-m39-revise-status role="status"></p><button type="submit" class="btn primary">保存更正</button></form>');return;
  }
  case 'book-check-scan':openISBN('check');break;
  case 'book-check-title-hint':{
   const input=context.page?.id==='M26'?app.querySelector('[data-form="book-check"] input[name=q]'):
    context.page?.id==='M22'?app.querySelector('.m22-more form[data-form="search"] input[name=q]'):null;
   if(input&&v){input.value=v;input.focus();}
   break;
  }
  case 'book-check-cover':openCoverCompare(v);break;
  case 'book-shelf-cover':
   if(context.page?.id!=='M03'||userFlow.session.account?.role==='viewer')break;
   {
    const q=shelfCheckContext(context.url.searchParams);
    go('/books/check?'+q);q.set('from','check');
    openCoverCompare('/books/new?'+q);
   }
   break;
  case 'capture-slot':
   if(v==='isbn'){openISBN();break;}
   if(!camera.busy&&captureSlots(camera.kind).some(([k])=>k===v)){camera.slot=v;showPhoto();}break;
  case 'capture-review':case 'capture-manual':
   if(v==='books'&&a==='capture-review'&&camera.bookAI&&bookPhotoCheckAvailable(camera)&&app.querySelector('[data-book-ai]:checked')){
    const p=context.url.searchParams,fromCheck=camera.target?.mode==='new'&&p.get('from')==='check';
    const name=fromCheck&&p.get('title')?.trim().slice(0,140),isbn=fromCheck&&isbnKey(p.get('isbn'));
    await draft(v,{...(name?{name}:{}),...(isbn?{isbn,isbnSource:'entered'}:{})},'book-ai');break;
   }
   if(v==='books'&&camera.target?.mode==='new'&&context.url.searchParams.get('from')==='check'){
    const p=context.url.searchParams,name=(p.get('title')||'').trim().slice(0,140),isbn=isbnKey(p.get('isbn'));
    await draft(v,{...(name?{name}:{}),...(isbn?{isbn,isbnSource:'entered'}:{})},a==='capture-review'?'matches':'review');break;
   }
   if(a==='capture-review'&&v==='books'){await draft(v,{},'matches');break;}
   if(a==='capture-review'&&v==='garments'){await draft(v,{},'check');break;}await draft(v);break;
  case 'select-edition':case 'reject-edition': {
   const page=context,session=userFlow.session,d=one('drafts',page.id);
   if(b.disabled||page.page?.id!=='M22'||d?.kind!=='books'||session.account?.role==='viewer')return;
   const active=()=>page===context&&userFlow.session===session&&b.isConnected;
   const controls=[...app.querySelectorAll('[data-action=select-edition],[data-action=reject-edition]')];controls.forEach(c=>c.disabled=true);
   try{
    let value=rejectEdition(d);
    if(a==='select-edition'){
     const q=bookMatchQuery(page.url.searchParams,d);
     const selected=()=>matchCandidates(list('books'),list('books',{archive:true}),list('editions'),q).find(x=>x.selectable&&x.key===v);
     const hit=selected();
     if(!hit)throw Error('书目候选已经不可用，请返回重新选择');
     const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
     try{await refreshExactBookSource(hit.source==='catalog'?'editions':'books',hit.book.id,active,captureScope);}
     catch{if(active())pop('暂时无法核对选中的书目，草稿没有更改。');return;}
     if(!active())return;
     const latest=selected();
     // Never copy newly changed bibliographic fields until the fresh choice is visible.
     if(!latest||latest.book._rev!==hit.book._rev||!!latest.book.demo!==!!hit.book.demo){
      render(false);
      pop(latest?'候选书目已更新，请核对新版资料后再选。':'候选书目已不可用，草稿未改。请重新选择或手动录入。');
      return;
     }
     value=editionPatch(d,latest.book,q.isbn,latest.source);
    }
    if(!active())return;
    if(a==='select-edition'||d.chosenFrom||d.editionSelection){
     const submitted=value;
     try{value=await save('drafts',submitted,{optimistic:true,signal:deadlineSignal(10000)});}
     catch(error){
      if(!active())return;
      if(error.status&&error.status<500)throw error;
      const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
      pop('未收到确认，正在核对原草稿，不会重复提交。');
      const actual=await refreshDraftReturn(d.id,captureScope,active,'books').catch(()=>null);
      if(!active())return;
      const stable=row=>JSON.stringify(Object.keys(row).filter(k=>k!=='_rev').sort().map(k=>[k,row[k]]));
      if(!actual||actual._rev!==baseRev(d)+1||stable(actual)!==stable(submitted)){
       pop('暂时无法确认这次书目选择。请到草稿箱核对，不会再次提交。');return;
      }
      value=actual;
     }
    }
    if(active())go(bookDraftContinuationLink('/books/drafts/'+encodeURIComponent(d.id)+'/review',page.url.searchParams,value));
   }catch(x){if(active())pop(x.status===409||x.status===412?'草稿有更新，请重新打开并核对后再选。':x.message);}
   finally{for(const c of controls)c.disabled=false;}
   break;
  }
  case 'm25-detach':case 'm25-remove':{
   const op=a==='m25-detach'?'detach':'remove',index=Number(v);
   if(!confirm(op==='detach'?'解除这册的关联？册目、藏书、共读和账目都保留。':'从套装移除这个册目？不会删除关联藏书、共读或账目。'))return;
   await submitSetOperation(b,{op,index});break;
  }
  case 'm25-refresh':{
   const scope=context,session=userFlow.session;
   if(scope.page?.id!=='M25'||!scope.id||b.disabled||session.account?.role==='viewer')return;
   const active=()=>context===scope&&userFlow.session===session&&b.isConnected;
   const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   b.disabled=true;
   try{
    await refreshExactBooks([scope.id],active,captureScope);if(!active())return;
    const fields=app.querySelector('.m25-manage [data-form=set-member]')?.elements;
    const pending=fields?.op?.value==='add'?{name:fields.name.value,summary:fields.summary.value,bookId:fields.bookId.value}:null;
    const u=new URL(scope.url);u.searchParams.delete('slot');
    go(u.pathname+u.search+'#m25-manage',{replace:true});
    const form=app.querySelector('.m25-manage [data-form=set-member]');
    let message='已读取最新册目，请重新核对位置。';
    if(pending&&form?.elements.op.value==='add'){
     for(const k of ['name','summary'])form.elements[k].value=pending[k];
     if(pending.bookId){
      const pick=[...form.elements.bookId.options].find(o=>o.value===pending.bookId&&!o.disabled);
      if(pick)form.elements.bookId.value=pick.value;
      else message='册名和简介已保留，原选单册不再可关联，请重新选择。';
     }
    }else if(pending&&(pending.name||pending.summary||pending.bookId)){
     const savedInput=document.createElement('label'),copy=document.createElement('textarea');
     savedInput.className='card field';savedInput.textContent='未保存的册目资料（可复制）';
     const book=pending.bookId?one('books',pending.bookId):null;
     copy.readOnly=true;copy.rows=4;copy.value=[pending.name,pending.summary,book?'原选单册：'+book.name:''].filter(Boolean).join('\n');
     savedInput.append(copy);app.querySelector('main')?.append(savedInput);
     copy.focus({preventScroll:true});savedInput.scrollIntoView({block:'nearest',behavior:'instant'});
     message='套装已无法继续新增册目，未保存的资料可复制。';
    }
    pop(message);
   }catch{if(active())pop('暂时没能读取这套书，当前输入仍保留。');}
   finally{if(b.isConnected)b.disabled=false;}break;
  }
  case 'm28-exclude':
  case 'm28-restore':
  case 'm28-restore-owned':
  case 'exclude-pick':{
   const scope=context,session=userFlow.session,kind=['exclude-pick','m28-restore-owned'].includes(a)?'books':'editions',id=kind==='books'?v:v.replace(/^catalog~/,'');
   const record=one(kind,id),hide=a==='exclude-pick'||a==='m28-exclude';
   const active=()=>context===scope&&session===userFlow.session&&b.isConnected;
   if(!record||!!record.exclude===hide||b.disabled||session.account?.role==='viewer')return;
   b.disabled=true;
   try{await save(kind,{...record,exclude:hide},{optimistic:true,signal:deadlineSignal(10000)});}
   catch(e){
    if(!active())return;
    const uncertain=!e.status||e.status>=500;
    if(!uncertain&&e.status!==409){pop(e.message+'，未修改推荐偏好。');return;}
    const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
    let latest;
    try{latest=await refreshExactBookSource(kind,id,active,captureScope);}catch{}
    if(!active())return;
    const stable=row=>JSON.stringify(Object.keys(row).filter(k=>k!=='_rev'&&k!=='exclude').sort().map(k=>[k,row[k]]));
    const recovered=uncertain&&latest&&latest._rev===baseRev(record)+1&&latest.exclude===hide&&stable(latest)===stable(record);
    if(!recovered){if(latest)render(false);pop(uncertain?'未能确认推荐偏好是否已更新，请先核对列表。':'书目已变化，未更新推荐偏好。');return;}
   }finally{if(b.isConnected)b.disabled=false;}
   if(active()){
    render(false);
    if(a==='m28-restore-owned'){
     const hidden=app.querySelector('[data-m28-owned-hidden]');
     if(hidden){hidden.open=true;hidden.querySelector('summary')?.focus({preventScroll:true});}
    }
    pop(hide?'已隐藏，可在下方恢复':'已恢复推荐');
   }break;
  }
  case 'm27-toc':{
   if(context.page?.id!=='M27'||userFlow.session.account?.role==='viewer')return;
   const x=comparisonChoice(v);if(!x||x.source==='archive')throw Error('找不到可补目录的书目');
   modal('补充目录',`<form class="stack" data-form="m27-toc" data-id="${tx(x.key)}">
    <p>《${tx(x.book.name)}》 · 只更新目录，不改版本、藏书状态或账目。</p>
    <input type="hidden" name="revision" value="${x.book._rev??(x.book.demo?0:1)}">
    <label class="field">每行一个目录项<textarea name="toc" maxlength="6000" required>${tx(x.book.toc||'')}</textarea></label>
    <p class="muted" data-m27-toc-status role="status" hidden></p>
    <button type="button" class="btn" data-action="m27-toc-refresh" hidden>读回当前目录，重新核对</button>
    <button type="submit" class="btn primary">保存目录</button></form>`);break;
  }
  case 'm27-toc-refresh':{
   const f=b.closest('[data-form=m27-toc]'),scope=context,session=userFlow.session;
   if(!f||scope.page?.id!=='M27'||b.disabled||session.account?.role==='viewer')return;
   const active=()=>context===scope&&userFlow.session===session&&f.isConnected&&sheet.open;
   const status=f.querySelector('[data-m27-toc-status]');b.disabled=true;f.dataset.tocRefreshing='yes';
   try{
    const source=comparisonChoice(f.dataset.id);
    if(!source||source.source==='archive')throw Error('书目已归档或移除，未写入目录');
    const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
    await refreshExactBookSource(source.source==='catalog'?'editions':'books',source.book.id,active,captureScope);
    if(!active())return;
    const latest=comparisonChoice(f.dataset.id);
    if(!latest||latest.source==='archive')throw Error('书目已归档或移除，未写入目录');
    f.elements.revision.value=latest.book._rev??(latest.book.demo?0:1);
    const input=f.elements.toc,retained=input.value;input.defaultValue=latest.book.toc||'';input.value=retained;
    status.hidden=false;status.textContent='当前已存目录：'+(latest.book.toc||'（空）')+'。保留了你的输入。核对后可再次保存。';
    delete f.dataset.conflict;f.querySelector('[type=submit]').disabled=false;b.hidden=true;
   }catch(e){if(context===scope&&f.isConnected){status.hidden=false;status.textContent=e.message;}}
   finally{delete f.dataset.tocRefreshing;b.disabled=false;}break;
  }
  case 'm27-archive-wish':{
   const vBook=list('books',{archive:true}).find(r=>r.id===v);
   if(!vBook)throw Error('未找到历史书目');
   const scope=context,wish=await addWish(vBook,scope);if(context===scope&&wish)pop(wish.created?'已加入想读，不影响库存':'已在想读清单，原记录保留');break;
  }
  case 'catalog-wish':{
   const e=one('editions',v),scope=context,session=userFlow.session;
   const detail=scope.page?.id==='M54';
   if(!e||!['M27','M28','M54'].includes(scope.page?.id)||detail&&scope.id!==v||b.disabled||session.account?.role==='viewer')return;
   const focused=detail&&document.activeElement===b;
   b.disabled=true;
   try{
    const wish=await addWish(e,scope,{edition:true});
    if(context===scope&&session===userFlow.session&&wish){
     if(detail)render(false);
     if(focused)app.querySelector(b.classList.contains('m54-wish-mast')?'a.m54-wish-mast':'.m54-wishlist-link')?.focus({preventScroll:true});
     pop(wish.created?'已加入想读，不会入库':'已在想读清单，原记录保留');
    }
   }finally{if(b.isConnected)b.disabled=false;}
   return;
  }
  case 'catalog-intake':{
   const from=context,session=userFlow.session;
   if(b.disabled||from.page?.id!=='M54'||from.id!==v||session.account?.role==='viewer')return;
   const active=()=>from===context&&session===userFlow.session;
   const findDraft=wishId=>{
    const rows=list('drafts').filter(d=>d.kind==='books');
    return (wishId&&rows.find(d=>d.wishlistId===wishId))||rows.find(d=>d.editionId===v&&!d.wishlistId);
   };
   const changed=()=>{render(false);pop('原馆外书目已不可用，没有新建草稿。');};
   b.disabled=true;
   try{
    await refreshBookCheck(active,deadlineSignal(8000),{includeWishlist:true});
    if(!active())return;
    const editionRow=one('editions',v);if(!editionRow){changed();return;}
    const originWish=catalogWishlistDetailSource(from.url.searchParams,editionRow);
    if(from.url.searchParams.has('wishDetail')&&!originWish){
     pop('原想读收藏已变更，没有新建草稿。请返回清单核对。');return;
    }
    const wish=originWish?.wish||catalogWishlistMatch(editionRow,list('wishlist'));
    const linked=wish&&wish.status!=='已购买'&&!wish.ownedId;
    if(linked&&wish.deferred===true){
     go('/books/wishlist#wishlist-row-'+encodeURIComponent(wish.id));
     pop('这本书已暂缓，恢复想读后再录入。');return;
    }
    const wishId=linked?wish.id:'';
    let d=findDraft(wishId);
    if(!d){
     const {id:editionId,name,isbn,author,publisher,edition,tag,language,toc,summary,minMonths,maxMonths,photo}=editionRow;
     try{d=await save('drafts',{id:uid(),_rev:0,catalogIntake:1,name,isbn,author,publisher,edition,tag,language,toc,summary,minMonths,maxMonths,photo,editionId,...(wishId?{wishlistId:wishId}:{}),kind:'books',created:day()},{optimistic:true,signal:deadlineSignal(8000)});}
     catch(e){
      if(!active()||e.status&&e.status<500&&e.status!==409)throw e;
      try{await refreshBookCheck(active,deadlineSignal(8000),{includeWishlist:true});}catch{throw Error('没能确认草稿状态，稍后再试，不会重复提交。');}
      if(!active())return;
      if(!one('editions',v)){changed();return;}
      d=findDraft(wishId);
      if(!d)throw Error('未找到已保存的草稿，请核对馆外书目后再试。');
     }
    }
    if(active()){
     const query=new URLSearchParams(wishId&&d.wishlistId===wishId?{fromWishlist:wishId}:{});
     const catalog=new URLSearchParams({id:v});
     for(const [key,limit] of [['fromLocalISBN',26],['fromRecommendation',5500],['wishDetail',7000]]){
      const values=from.url.searchParams.getAll(key);
      if(values.length===1&&values[0]&&values[0].length<=limit)catalog.set(key,values[0]);
     }
     if(catalog.toString().length<=12000)query.set('catalogIntakeOrigin',catalog);
     go('/books/drafts/'+encodeURIComponent(d.id)+'/review?'+query);
     if(wishId&&!d.wishlistId)pop('已打开原有馆外草稿，避免重复录入。这份草稿未关联收藏。');
    }
   }catch(e){if(active())pop(e.message);}
   finally{if(b.isConnected)b.disabled=false;}
   break;
  }
  case 'wishlist-book':{
   const b=one('books',v);if(!b)return;
   const scope=context,wish=await addWish(b,scope);if(context===scope&&wish)pop(wish.created?'已加入想读，不影响库存':'已在想读清单，原记录保留');break;
  }
  case 'wishlist-intake':{
   if(b.disabled||context.page?.id!=='M53'||userFlow.session.account?.role==='viewer'||!one('wishlist',v))return;
   const from=context,session=userFlow.session;
   const active=()=>from===context&&session===userFlow.session;
   const findDraft=()=>list('drafts').find(x=>x.kind==='books'&&x.wishlistId===v);
   const usable=w=>w&&w.status!=='已购买'&&!w.ownedId&&w.deferred!==true;
   const changed=()=>{render(false);pop('这条收藏已购买、已暂缓或不在清单里，没有新建草稿。');};
   b.disabled=true;
   try{
    await refreshBookEditor(deadlineSignal(8000),active);
    if(!active())return;
    const w=one('wishlist',v);if(!usable(w)){changed();return;}
    let d=findDraft();
    if(!d){
     const hash=await wishDigest(v);
     const id='wish-draft-'+Array.from(hash.slice(0,16),n=>n.toString(16).padStart(2,'0')).join('');
     if(!active())return;
     try{d=await save('drafts',{id,kind:'books',name:w.name,isbn:w.isbn||'',tag:w.tag,photo:w.photo,wishlistId:v,created:day(),updated:day(),_rev:0},{optimistic:true,signal:deadlineSignal(8000)});}
     catch(e){
      if(!active()||e.status&&e.status<500&&e.status!==409)throw e;
      try{await refreshBookEditor(deadlineSignal(8000),active);}catch{throw Error('没能确认草稿状态，稍后再试，不会重复提交。');}
      if(!active())return;
      if(!usable(one('wishlist',v))){changed();return;}
      d=findDraft();
      if(!d)throw Error('未找到已保存的草稿，请核对清单后再试。');
     }
    }
    if(active()){
     const f=from.url.searchParams.get('status'),term=(from.url.searchParams.get('q')||'').trim().slice(0,100);
     const shelf=wishlistShelfScope(from.url.searchParams);
     const wish=new URLSearchParams({fromWishlist:v,...(f==='想读'?{wishStatus:f}:{}),...(term?{wishQ:term}:{}),...(shelf===null?{}:{wishShelf:shelf})});
     go('/books/drafts/'+encodeURIComponent(d.id)+'/review?'+wish);
    }
   }catch(e){if(active())pop(e.message);}
   finally{if(b.isConnected)b.disabled=false;}
   break;
  }
  case 'wishlist-defer':{
   const prior=one('wishlist',v),before=context,session=userFlow.session;
   if(!prior||prior.status==='已购买'||prior.ownedId||b.disabled||before.page?.id!=='M53'||session.account?.role==='viewer')return;
   const desired=prior.deferred!==true,active=()=>context===before&&session===userFlow.session;
   const snapshot=row=>JSON.stringify(Object.keys(row).filter(k=>k!=='_rev'&&k!=='deferred').sort().map(k=>[k,row[k]]));
   const done=()=>{if(active()){render(false);pop(desired?'已暂缓，可在「全部」恢复想读。':'已恢复想读。');}};
   b.disabled=true;
   try{
    await save('wishlist',{...prior,deferred:desired},{optimistic:true,signal:deadlineSignal(8000)});done();
   }catch(error){
    if(!active())return;
    const uncertain=!error.status||error.status>=500;
    if(error.status!==409&&!uncertain){pop(error.message);return;}
    try{
     await refreshWishlist(active,deadlineSignal(8000));
     if(!active())return;
     const latest=one('wishlist',v);
     if(uncertain&&latest&&baseRev(latest)===baseRev(prior)+1&&latest.deferred===desired&&snapshot(latest)===snapshot(prior)){done();return;}
     render(false);pop(baseRev(latest)!==baseRev(prior)?'收藏已更新，请核对当前状态。':'未能确认更改，请核对后再试。');
    }catch{if(active())pop('暂时无法核对收藏，没有重复提交。');}
   }finally{if(b.isConnected)b.disabled=false;}
   break;
  }
  case 'm53-notes':{
   const x=one('wishlist',v);
   if(!x||context.page?.id!=='M53'||userFlow.session.account?.role==='viewer')return;
   modal('编辑想读备注','<form data-form="m53-notes" data-id="'+tx(x.id)+'" data-revision="'+baseRev(x)+'"><label class="field">想读理由<textarea name="notes" maxlength="400">'+tx(x.notes||'')+'</textarea></label><p data-m53-note-status role="status" hidden></p><button type="submit" class="btn primary">保存备注</button></form>');return;
  }
  case 'wishlist-remove':{
   const w=one('wishlist',v),before=context;
   if(!w||b.disabled||userFlow.session.account?.role==='viewer'||!confirm('从想读清单移除？藏书、购买和共读记录不受影响。'))return;
   b.disabled=true;
   try{await remove('wishlist',w,{optimistic:true});if(context===before)render();}
   catch(e){if(context===before&&e.status===409){await reloadFamily();if(context===before){render();pop('收藏已在另一页更新，没有移除。');}}else throw e;}
   finally{if(b.isConnected)b.disabled=false;}break;
  }
  case 'm43-city':openPreferenceCity(b);return;
  case 'm18-history-check':return verifyWeatherHistory(b);
  case 'm18-history-open':{
   const form=b.closest('form[data-form=weather]'),held=form?.m18HistoryReceipt;
   if(context.page?.id==='M18'&&held?.receipt?.kind)go('/weather'+(held.receipt.kind==='plan'?'?plan=1':''),{replace:true});
   break;
  }
  case 'weather-forecast':return fetchM18Forecast(b);
  case 'weather-forecast-use':return useM18ForecastTemperature();
  case 'weather-city':{
   const form=app.querySelector('[data-form=weather]');
   if(form?.dataset.saving){pop('正在保存手填天气，请稍等。');break;}
   const location=form.querySelector('#m18-location');
   location.open=true;form.elements.city.focus();form.elements.city.select();break;
  }
  case 'weather-city-choose':{
   const form=b.closest('[data-form=weather]');
   if(!form||form.dataset.saving||!v||v.length>40)return;
   rememberM18City(form);
   const city=form.elements.city;
   city.value=v;city.dispatchEvent(new Event('input',{bubbles:true}));
   return;
  }
  case 'weather-city-cancel':case 'weather-city-use':{
   const form=b.closest('[data-form=weather]'),location=form?.querySelector('#m18-location');
   if(!location||form.dataset.saving)return;
   const before=form.m18CityBefore,fields=form.elements,status=form.querySelector('[data-m18-status]');
   if(a==='weather-city-use'){
    const city=fields.city.value.trim();
    if(!city){status.hidden=false;status.textContent='请填写城市名称。';fields.city.focus();return;}
    if(before&&city!==before.city.trim()){
     status.hidden=false;status.textContent='已选'+city+'。填写该城市的天气后再生成建议。';
    }
   }
   if(a==='weather-city-cancel'&&before){
    if(fields.city.value.trim()!==before.city.trim())clearM18Forecast();
    fields.city.value=before.city;form.dataset.city=before.city.trim();
    if(fields.date.value===before.date&&fields.period.value===before.period){
     fields.temp.value=before.temp;fields.rain.value=before.rain;
     form.querySelector('.m18-manual').open=before.manualOpen;
     status.hidden=before.statusHidden;status.textContent=before.statusText;
     if(before.statusEdited)status.dataset.m18Edited=before.statusEdited;else delete status.dataset.m18Edited;
    }else clearM18Weather(form,'日期或时段');
    syncM18Suggestion(form);
   }
   delete form.m18CityBefore;location.open=false;app.querySelector('[data-action=weather-city]')?.focus({preventScroll:true});return;
  }
  case 'weather-pick': {
   if(hasM18Edits(app.querySelector('.m18-form'))){pop('条件已改，重新生成后可操作。');break;}
   const plan=context.url.searchParams.get('plan')==='1',w=plan?state.weatherPlan:state.weather;
   if(weatherKind(w,day())!==(plan?'plan':'home'))throw Error('请先更新出行条件');
   const pick=Object.fromEntries(context.url.searchParams.getAll('pick').map(x=>x.split(':')));
   const row=outfitAdvice(list('garments'),w,state.settings,pick)?.rows.find(r=>r.category===v);
   if(!row?.alternatives.length)return;
   modal('换一件'+tx(v),row.alternatives.map(g=>control(tx(g.name),'weather-choice',v+':'+g.id)).join(''));break;
  }
  case 'weather-choice': {
   if(hasM18Edits(app.querySelector('.m18-form'))){pop('条件已改，重新生成后可操作。');break;}
   const [category,id]=v.split(':'),g=one('garments',id);
   if(!canWear(g)||g.category!==category)throw Error('这件衣物目前不可选');
   const u=new URL(context.url),old=u.searchParams.getAll('pick').filter(p=>!p.startsWith(category+':'));
   u.searchParams.delete('pick');for(const t of [...old,v])u.searchParams.append('pick',t);
   go(u.pathname+u.search,{replace:true});break;
  }
  case 'alert-snooze':{
   const card=b.closest('[data-alert-card]');
   if(context.page?.id!=='M19'||card?.dataset.alertId!==v||card?.dataset.alertState!=='pending'||userFlow.session.account?.role==='viewer')return;
   modal('暂缓多久？',`<p>同一提醒的依据变化时，会重新提醒。库存和洗护记录不会跟着修改。</p><div class="actions m19-postpone">${[1,3,7].map(n=>control('暂缓 '+n+' 天','alert-snooze-confirm',v+':'+n,n===1?'primary':'')).join('')}</div>`);
   break;
  }
  case 'm19-history-check':await verifyReminderHistory(b);break;
  case 'alert-clear-check':{
  const check=context.reminderClearCheck;
  if(check?.session===userFlow.session&&check.key===v)await verifyClearedReminder(context,check);
  break;
 }
 case 'alert-snooze-confirm':case 'alert-handled':case 'alert-clear': {
   const snooze=a==='alert-snooze-confirm',[key,rawDays]=snooze?v.split(':'):[v,''],days=Number(rawDays),until=snooze?postponeReminder(day(),days):null;
   const scope=context,main=snooze?app.querySelector('.m19-main'):b.closest('.m19-main');
   if(snooze&&(!until||!sheet.open))return;
   if(!main||scope.page?.id!=='M19'||main.dataset.busy||userFlow.session.account?.role==='viewer'||scope.reminderClearCheck?.key===key)return;
   const card=[...main.querySelectorAll('[data-alert-card]')].find(x=>x.dataset.alertId===key);
   if(!card||a==='alert-handled'&&(!card.open||main.querySelectorAll('[data-alert-card][open]').length!==1))return;
   if(snooze)sheet.close();
   main.dataset.busy='yes';b.disabled=true;
   const session=userFlow.session,active=()=>context===scope&&userFlow.session===session;
   let attempted,clearing;
   const outcome=a==='alert-clear'?'已恢复待处理':snooze?'已暂缓 '+days+' 天':'已标记；条件变化时会重新提醒';
   try{
    await refreshReminderInputs(undefined,active);if(!active())return;
    const row=wardrobeAlerts(list('garments'),state.settings,list('reminders'),day()).find(y=>y.id===key);
    if(!row||row.fingerprint!==card.dataset.alertFp||row.state!==card.dataset.alertState){
     render();pop('提醒已变化，已重新计算，请核对后再处理');return;
    }
    const old=one('reminders',key);
    if(a==='alert-clear'){
     if(!old)return;
     clearing={key,fingerprint:row.fingerprint,revision:old._rev??1,session};
     scope.m19HistoryDraft={id:key,title:row.title,fingerprint:row.fingerprint,revision:clearing.revision,kind:'clear'};
     await remove('reminders',old,{optimistic:true,signal:deadlineSignal(8000)});
    }
    else if(row.state==='pending'){
     attempted={id:key,_rev:old?old._rev??1:0,fingerprint:row.fingerprint,state:snooze?'snoozed':'done',until};
     scope.m19HistoryDraft={id:key,title:row.title,fingerprint:row.fingerprint,revision:attempted._rev,kind:'ack',state:attempted.state,until};
     await save('reminders',attempted,{optimistic:true,signal:deadlineSignal(12000)});
    }
    if(active()){render();pop(outcome);}
   }catch(err){
    if(!active())return;
    if(attempted&&(!err.status||err.status>=500)){
     try{
      await refreshReminderInputs(undefined,active);if(!active())return;
      const hit=one('reminders',key),latest=wardrobeAlerts(list('garments'),state.settings,list('reminders'),day()).find(y=>y.id===key);
      const confirmed=hit&&hit._rev===attempted._rev+1&&hit.fingerprint===attempted.fingerprint&&
       hit.state===attempted.state&&(hit.until||null)===attempted.until&&latest?.state===attempted.state&&latest.fingerprint===attempted.fingerprint;
      render();pop(confirmed?outcome:'未能确认本次提醒已保存，请核对当前状态。');
     }catch{if(active())pop('暂时无法核对提醒。没有自动重试，请刷新后核对。');}
     return;
    }
    if(clearing&&(!err.status||err.status===409||err.status>=500)){
     scope.reminderClearCheck=clearing;await verifyClearedReminder(scope,clearing);return;
    }
    if(err.status===409){try{await refreshReminderInputs(undefined,active);if(!active())return;render();}catch{}}
    if(active())pop(!attempted&&!clearing&&!err.status?'暂时无法核对提醒，未提交更改。请重试。':err.message);
   }finally{delete main.dataset.busy;if(b.isConnected)b.disabled=scope.reminderClearCheck?.key===key;}
   break;
  }
  case 'fit-check': {
   const g=one('garments',v);if(!g)return;
   modal('核实这件衣物的尺码',['合身','偏小','待长大'].map(x=>control(x,'fit-checked',v+':'+x)).join(''));
   break;
  }
  case 'fit-checked': {
   const [id,fit]=v.split(':'),g=one('garments',id);
   if(g && ['合身','偏小','待长大'].includes(fit)){
    await mutateGarment(b,g,{fit,fitCheckedAt:day()},'尺码状态和核实日期已保存',{verifyFit:true});
   }break;
  }
  case 'm45-cancel':{
   if(context.page?.id==='M45')app.querySelector('form[data-form=export-records]')?.reportLoad?.abort();
   break;
  }
  case 'm45-repeat':{
   const f=app.querySelector('form[data-form=export-records]');
   if(context.page?.id==='M45'&&f?.dataset.lastExport)await downloadReport(f,JSON.parse(f.dataset.lastExport));
   break;
  }
  case 'open-stage': {
   if(stage)return;const anchor=document.querySelector('#tryon-stage');if(!anchor)return;
   const opt=JSON.parse(anchor.dataset.models);if(!opt.length){pop('当前衣服没有兼容的模板，继续使用二维预览。');return;}
   stageRequest?.abort();
   const request=stageRequest=new AbortController(),token=++stageToken;
   const hint=document.querySelector('#stage-hint');
   const original=hint.dataset.original??=hint.textContent;
   b.disabled=true;b.textContent='正在加载…';hint.textContent=original;
   const slow=percent=>{
    if(token!==stageToken||!anchor.isConnected)return;
    hint.textContent=sceneProgress(percent)+'，可继续查看二维预览。';
    b.disabled=false;b.textContent='重试 3D';
   };
   try {
    const c=await loadScene(request,slow,async (signal,progress)=>{
     const lib=await stageLibrary(signal,progress);
     return lib.createStage(anchor,opt,{signal,progress,accelerate:cdnModel,reducedMotion:document.documentElement.dataset.motion==='reduce',fixed:anchor.dataset.review==='yes'});
    });
    if(token!==stageToken||!anchor.isConnected){c.dispose();return;}
    stage=c;b.disabled=true;b.textContent='已打开 3D';hint.textContent=original;
    const ready=document.querySelector('[data-model-enable]');if(ready)ready.disabled=false;
   }catch(e){if(token===stageToken&&anchor.isConnected){
    b.disabled=false;b.textContent='重试 3D';
    anchor.querySelector('#stage-label').textContent='3D 未加载 · 保留二维示意';
    hint.textContent=e.name==='TimeoutError'?'加载超时，请在网络恢复后重试。':'版本、素材或图形设备未能加载，没有替换成其他模板。';
    pop('3D 暂不可用，仍可使用二维功能。');
   }}
   break;
  }
  case 'stage-angle':if(stage){stage.angle(Number(v));const status=document.querySelector('[data-m55-angle]');if(status)status.textContent='已切换视角：'+b.textContent;}else pop('先打开 3D');break;
  case 'stage-isolate':{
   if(!stage){pop('先打开 3D');break;}
   const solo=b.dataset.solo!=='yes';stage.isolate(solo);b.dataset.solo=solo?'yes':'no';b.textContent=solo?'穿在宝宝身上':'仅看衣物';const mode=document.querySelector('[data-m55-presentation]');if(mode)mode.textContent=solo?'衣物单独':'穿到宝宝身上';break;
  }
  case 'model-keep':{
   await info('models/'+encodeURIComponent(context.id)+'/keep',{version:v});go('/wardrobe/items/'+encodeURIComponent(context.id)+'/model?mode=view');pop('当前试穿保持不变');break;
  }
  case 'room-mark-ready':{
   if(context.page?.id!=='M02'||userFlow.session.account?.role==='viewer'||b.disabled)break;
   const row=one('garments',v);
   if(!row||row.archived||row.lifecycle&&row.lifecycle!=='在用'||row.fit&&row.fit!=='合身'||row.care&&row.care!=='可穿'){
    pop('请到衣物详情核对状态');break;
   }
   const scope=context,panel=app.querySelector('.room-panel');
   b.disabled=true;
   try{
    const updated=await save('garments',{...row,fit:'合身',care:'可穿',fitCheckedAt:day(),_rev:row._rev??(row.demo?0:1)},{optimistic:true,signal:deadlineSignal(8000)});
    if(context!==scope)break;
    if(panel?.isConnected){
     const {panel:html}=fittingRoom(scope.url,userFlow.session.account?.role!=='viewer');
     panel.outerHTML=html;
    }
    pop('「'+updated.name+'」已标为合身可穿');
   }catch(err){
    if(b.isConnected)b.disabled=false;
    pop(err.message||'更新状态失败，请重试');
   }
   break;
  }
  case 'pick-garment': {
   if(context.page?.id!=='M02')break;
   const {inventory,getGarment,getOutfit}=tryOnWardrobe(list('garments'),id=>one('outfits',id),state.settings.childId||'home');
    const selection=tryOnSelection(context.url.searchParams,getGarment,getOutfit,state.settings.demo!==false,linkedPreview).selection;
    const picks=inventory.filter(g=>canPreview3D(g)&&!selection.some(x=>x.id===g.id)&&swapTryOn(selection,g,linkedPreview));
   const groups=categories.map(k=>{
    const gs=picks.filter(g=>g.category===k),current=selection.find(g=>g.category===k);
    return gs.length?`<details class="try-picker" ${gs.length===1||current?'open':''}><summary>${tx(k)} · ${current?'替换 '+tx(current.name):'加入搭配'}</summary><div class="stack">${gs.map(g=>control(tx(g.name),'try-swap',g.id,'')).join('')}</div></details>`:'';
   }).join('');
   modal(selection.length?'换一件':'选择可穿衣物',groups||'<p>没有其他合身可穿的衣物。</p>'+btn('去衣柜','/wardrobe'));
   break;
  }
  case 'try-swap': {
   if(context.page?.id!=='M02')break;
   const u=context.url,{getGarment,getOutfit}=tryOnWardrobe(list('garments'),id=>one('outfits',id),state.settings.childId||'home');
    const selection=tryOnSelection(u.searchParams,getGarment,getOutfit,state.settings.demo!==false,linkedPreview).selection;
    const candidate=getGarment(v),change=canPreview3D(candidate)&&swapTryOn(selection,candidate,linkedPreview);
   if(!change)throw Error('这件衣物目前不可搭配');
   if(change.removed.length&&!confirm('这次会替换：'+change.removed.map(g=>g.name).join('、')+'。外套、鞋袜和帽子保留，继续吗？'))return;
   const version=u.searchParams.getAll('avatarVersionId');
   go(tryOnURL(change.next,version.length>1?'':version[0],!!stage||u.searchParams.get('view')==='3d',tryOnOrigin(u.searchParams,getOutfit),outfitListOrigin(u),u.searchParams.getAll('tryReturn').length===1&&u.searchParams.get('tryReturn')==='detail',tryCabinetOrigin(u.searchParams)));
   break;
  }

 }
}
document.addEventListener('click',e=>click(e).catch(x=>pop(x.message)));
document.addEventListener('input',e=>{
 const field=e.target;
 if(!field.matches?.('form[data-form=family-security] input[name=email]'))return;
 const form=field.form,address=loginAddress(field.value);
 if(address===(form.m49NewCodeAddress||''))return;
 form.m49NewCodeAddress=address;
 const input=form.elements.newCode,hadCode=!!input?.value;
 if(input)input.value='';
 const status=form.querySelector('[data-m49-code-feedback]');
 if(status?.dataset.purpose==='change'){
  form.codeFeedbackAttempt=null;
  status.hidden=false;status.textContent='新邮箱地址已改，请重新获取验证码。';
 }else if(hadCode&&status&&status.hidden){
  status.dataset.purpose='change';status.hidden=false;
  status.textContent='新邮箱地址已改，请重新获取验证码。';
 }
});
async function draft(kind,extra={},step='review'){
 const c=camera,current=context;
 const auto=kind==='garments'&&step==='check'&&app.querySelector('[data-auto-build]:checked:enabled')&&app.querySelector('.m10-next')?.dataset;
 if(c.kind!==kind||c.busy||!c.target||userFlow.session.account?.role==='viewer')return;
 if(c.target.mode==='missing')return;
 if(Object.keys(c.uploads).length){pop('照片还在处理，请等一下再保存');return;}
 if(kind==='books'&&c.coverTitle?.photo===c.pending.photo&&c.coverTitle?.text)extra={...extra,name:c.coverTitle.text};
 const snapshot=Object.entries(c.pending),prepared={...c.source};
 const {mode,row}=c.target,origin=current.url.searchParams;
 const session=userFlow.session,scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
 const child=state.settings.childId;
 if(kind==='garments'&&(c.childId!==(child||'home')||mode==='draft'&&row?.childId&&row.childId!==c.childId)){
  pop('宝宝资料已变化。照片仍在本页，请从对应宝宝的衣柜继续。');return;
 }
 const active=()=>current===context&&c===camera&&userFlow.session===session&&state.settings.childId===child;
 const matches=prior=>JSON.stringify(extra)===prior.extra&&snapshot.length===prior.snapshot.length&&
  snapshot.every(([k,p],i)=>k===prior.snapshot[i][0]&&p===prior.snapshot[i][1]);
 c.busy=true;c.saveError='';captureBusy(c);
 try{
   let d;
   if(c.uncertainDraft){
    const prior=c.uncertainDraft;
    if(prior.scope!==scope)throw Error('小屋会话已变更，未保存当前内容。');
    d=await captureDraftReadback(prior,active,()=>matches(prior));
    delete c.uncertainDraft;
    if(d)step=prior.step;
   }
   let savedRetake;
   if(c.uncertainRetake){
    const prior=c.uncertainRetake;
    if(prior.scope!==scope||prior.child!==child)throw Error('小屋会话或宝宝已变更，未重试补拍。');
    savedRetake=await captureGarmentReadback(prior,active,()=>matches(prior));
    delete c.uncertainRetake;
   }
   if(!d&&!savedRetake){
    // Allocate the new draft identity before any photo leaves this page.
    if(mode!=='edit')c.draftId ||= row?.id||uid();
    for(const [key,p] of snapshot){
     try{
      if(!active())return;
      const saved=p.saved||await storeImage(p.source,p.preview,householdReadScope(session));
      if(!active())return;
      p.saved=prepared[key]=saved;
     }catch(e){
      if(current!==context)return;
      c.slot=key;c.issues[key]='上传失败：'+e.message;showPhoto();
      throw Error('未保存记录，可直接重试，已上传的照片不用重选。');
     }
    }
   }
   if(mode==='edit'){
    if(snapshot.length&&!savedRetake){
     if(!active())return;
     const attempt={...row,...Object.fromEntries(snapshot.map(([k])=>[k,prepared[k]]))};
     const pending={before:row,attempt,scope,child,snapshot,extra:JSON.stringify(extra)};
     try{savedRetake=await save('garments',attempt,{optimistic:true,signal:deadlineSignal(10000)});}
     catch(e){
      if(!active())return;
      if(e.status&&e.status<500)throw e;
      c.uncertainRetake=pending;
      savedRetake=await captureGarmentReadback(pending,active,()=>matches(pending));
      if(!savedRetake)throw Error('原衣物尚未收到本次补拍，照片仍在本页，可手动重试。');
      delete c.uncertainRetake;
     }
    }
    if(!active())return;
    if(savedRetake)updateEditorPhotoRevision(mode,row,savedRetake);
    go(wardrobeOriginURL('/wardrobe/items/'+encodeURIComponent(row.id)+'/edit',origin),{replace:true});
    if(savedRetake)pop('照片已更新');return;
   }
   if(!d){
    let value={name:kind==='books'?'新图书':'新衣物',kind,created:day(),
     ...(kind==='garments'&&!row?{childId:c.childId}:{}),...row,...prepared,updated:day(),id:c.draftId};
    if(kind==='books'&&Object.hasOwn(c.pending,'photo'))delete value.bookOriginal;
    if(kind==='books'&&value.editionSelection?.cover&&Object.hasOwn(c.pending,'photo')){
     const {cover,...selection}=value.editionSelection;value={...value,editionSelection:selection};
    }
    if(kind==='books'&&Object.hasOwn(extra,'isbn')){
     value=bookISBNChange({...value,...(extra.name?{name:extra.name}:{})},extra.isbn,{newCover:Object.hasOwn(c.pending,'photo')});
     const exact=list('books').filter(b=>isbnKey(b.isbn)===value.isbn);
     if(value.isbn&&exact.length===1&&!value.editionNeedsReview&&origin.get('from')!=='check'){
      value=editionPatch(value,exact[0],value.isbn);
      if(step!=='book-ai')step='review';
     }
    }else value={...value,...extra};
    const prior={before:row,attempt:value,scope,snapshot,extra:JSON.stringify(extra),step};
    try{d=await save('drafts',value,{optimistic:true,signal:deadlineSignal(10000)});}
    catch(e){
     if(!active())return;
     if(e.status&&e.status<500)throw e;
     c.uncertainDraft=prior;
     d=await captureDraftReadback(prior,active,()=>matches(prior));
     if(!d)throw Error('未收到保存确认，照片仍在本页；可以直接重试。');
     delete c.uncertainDraft;
    }
   }
   if(!active())return;
   c.target={mode:'draft',row:d};
   const path=(kind==='books'?'/books/drafts/':'/wardrobe/drafts/')+encodeURIComponent(d.id)+'/';
   const build=!!auto&&d.photo?.startsWith?.('/api/media/')===true;
   if(kind==='garments'&&mode==='draft'&&origin.get('editor')==='1'){
    updateEditorPhotoRevision(mode,row,d);
    if(!build){go(garmentEditorURL(false,d.id,origin),{replace:true});if(snapshot.length)pop('照片已更新');return;}
   }
   if(step==='book-ai'){
    const to=new URL(bookDraftContinuationLink(path+'review',origin,d),location.origin);
    try{
     const job=await info('jobs',{type:'photo-check',kind:'drafts',target:d.id,bookAI:true,revision:c.bookAI.revision,draftRev:baseRev(d),lookup:manifest.catalogLookupAvailable===true},deadlineSignal(12000));
     if(active()){to.searchParams.set('bookJob',job.id);go(to.pathname+to.search,{replace:true});}
    }catch(e){if(active()){go(to.pathname+to.search,{replace:true});pop('草稿已保存。'+e.message);}}
    return;
   }
   if(step==='check'){
    const to=kind==='books'?bookDraftContinuationLink(path+'matches',origin,d):wardrobeOriginURL(path+'review',origin);
    if(!captureSlots(kind).some(([key])=>String(d[key]||'').startsWith('/api/media/'))){go(to);pop('没有可核对的原图，请手动填写');return;}
    try{
      const recognition=auto&&(build||auto.recognize==='true')?{recognize:auto.recognize==='true',build,revision:auto.revision,draftRev:baseRev(d)}:{};
      const j=await info('jobs',{type:'photo-check',kind:'drafts',target:d.id,...recognition},deadlineSignal(12000));
     if(current===context){
      if(j.build||j.recognize){
       const url=new URL(to,location.origin);url.searchParams.set('recognition',j.id);
       go(url.pathname+url.search,{replace:true});return;
      }
      const href='/tasks/'+encodeURIComponent(j.id);
      if(kind==='books')go(bookDraftContinuationLink(href+'?fromBookCapture=1',origin,d));
      else{
       const taskURL=new URL(wardrobeOriginURL(href,origin),current.url.origin);
       taskURL.searchParams.set('fromGarmentCapture',c.slot);
       go(taskURL.pathname+taskURL.search);
      }
     }
    }catch(e){if(current===context){go(to);pop('草稿已保存。'+e.message);}}
    return;
   }
   const shelf=kind==='books'?bookDraftShelf(origin):m52DraftSource(origin);
   go(step==='saved'?(shelf?(kind==='books'?bookDraftShelfBack:m52DraftBack)(shelf,d.id):'/drafts'):kind==='books'?bookDraftContinuationLink(path+step,origin,d):wardrobeOriginURL(path+step,origin));
   if(step==='saved')pop('草稿已保存，可稍后继续');
 }catch(e){
   if(current!==context)return;
   c.saveError=e.message||'保存失败，请重试';
   pop(c.saveError);
 }finally{
   c.busy=false;if(current===context){showPhoto();captureBusy(c);}
 }
}
async function wishDigest(value){
 const bytes=new TextEncoder().encode(value),subtle=globalThis.crypto?.subtle;
 if(typeof subtle?.digest==='function')return new Uint8Array(await subtle.digest('SHA-256',bytes));
 const {sha256}=await import('/vendor/hashes/sha2.js');
 return sha256(bytes);
}
async function addWish(x,scope,{edition=false}={}){
 if(edition){
  const existing=catalogWishlistMatch(x,list('wishlist'));
  if(existing)return {created:false,record:existing};
 }
 const identity=isbnKey(x.isbn)||(edition?'catalog\0'+x.id:[normText(x.name),normText(x.author)].filter(Boolean).join(':'));
 if(!identity)throw Error('请先填写书名');
 const digest=await wishDigest(identity);
 if(context!==scope)return null;
 const id='wish-'+Array.from(digest.slice(0,12),v=>v.toString(16).padStart(2,'0')).join('');
 const fields=Object.fromEntries(['name','isbn','author','tag','photo','edition','notes'].filter(k=>x[k]).map(k=>[k,x[k]]));
 if(edition)fields.editionId=x.id;
 const session=userFlow.session,active=()=>context===scope&&session===userFlow.session;
 try{return {created:true,record:await save('wishlist',{...fields,id,status:'想读',_rev:0},{optimistic:true,signal:deadlineSignal(9000)})};}
 catch(error){
  if(error.status&&error.status!==409&&error.status<500)throw error;
  if(!active())return null;
  try{await refreshWishlist(active,deadlineSignal(5500));}
  catch{if(!active())return null;throw Error('暂不能核对想读清单。没有自动重试，请稍后核对。');}
  if(!active())return null;
  const record=one('wishlist',id);
  if(!record)throw Error(error.status===409?'想读记录已在另一页变更，请核对后再试':'未能确认已加入想读。没有自动重试，请核对清单后再试。');
  return {created:false,record};
 }
}
function restoreGarmentIntakeHistory(held){
 const before=context,session=userFlow.session,{attempt,childId}=held;
 if(before.id!==attempt.id||!['admin','editor'].includes(session.account?.role)||outfitWriteScope(session)!==attempt.scope||
    (state.settings.childId||'home')!==childId)return;
 const form=app.querySelector('#m11-editor');
 if(form&&form.dataset.id!==attempt.id)return;
 const panel=form||document.createElement('section');
 if(!form){
  const status=document.createElement('div');status.className='m11-editor-status';status.setAttribute('role','status');
  panel.append(status);app.querySelector('main')?.prepend(panel);
 }else{
  form.intakeCheck=attempt;form.dataset.conflict='yes';form.dataset.m11HistoryPending='';
  for(const field of form.elements)if(field.type==='submit')field.disabled=true;
 }
 before.m11HistoryIntake=held;
 const active=()=>before===context&&session===userFlow.session&&panel.isConnected&&(state.settings.childId||'home')===childId;
 showGarmentIntakeCheck(panel,before,attempt,active,'上次衣物入库尚未收到确认。先只读核对，不会重复写入或清理草稿。',{history:true});
}
function showGarmentIntakeCheck(f,current,attempt,active,notice='这次入库没有收到确认。本页没有清理草稿，先核对，不会重复写入。',{history=false}={}){
 setEditorStatus(f,notice);
 const line=f.querySelector('.m11-editor-status'),check=document.createElement('button');
 check.type='button';check.className='btn tiny';check.dataset.m11IntakeCheck='';check.textContent='核对原衣物';
 check.onclick=async()=>{
  if(!active()||check.disabled)return;
  check.disabled=true;
  try{
   const row=await garmentIntakeReceipt(attempt,active,{readback:true,signal:deadlineSignal(7000)});
   if(!active())return;
   if(!row){
    setEditorStatus(f,history?'暂未查到这次入库。核对没有再次提交，请返回草稿箱继续。':'暂未查到这次入库。本页没有清理草稿，可返回草稿箱核对。');
    const drafts=document.createElement('a');drafts.className='btn tiny';
    const source=history?m52DraftSource(current.url.searchParams):'';
    drafts.href=source?m52DraftBack(source,attempt.id):'/drafts';drafts.textContent='前往草稿箱';line.append(drafts);drafts.focus();return;
   }
   setEditorStatus(f,attempt.payload.previewJob?'已确认 3D 衣物入库，草稿已清理。':history?'已确认原衣物入库。核对没有再次写入，可打开原衣物。':'已确认这件衣物入库。本页没有清理草稿，可打开原衣物。');
   const open=document.createElement('a');open.className='btn tiny';open.dataset.m11IntakeOpen='';
   open.href=wardrobeOriginURL('/wardrobe/items/'+encodeURIComponent(row.id),current.url.searchParams);
   open.textContent='打开原衣物';line.append(open);open.focus();
  }catch{if(active())showGarmentIntakeCheck(f,current,attempt,active,'无法确认这次入库，可能是连接或衣物已变化。不会覆盖，请从衣柜或草稿箱核对。',{history});}
 };
 line.append(check);
}
async function saveEditor(f,values,intent){
 const current=context,editor=current.editor;
 if(!editor||editor.id!==f.dataset.id||userFlow.session.account?.role==='viewer')throw Error('原衣物或草稿已不存在，请返回列表');
 if(f.intakeCheck)return;
 if(editor.processing&&intent!=='draft'){pop('请等生成完成再确认入库。');return;}
 if(editor.unsupported&&intent!=='draft'){pop('此类别暂不支持 3D，请修改类别或先存草稿。');return;}
 const {inventory,id,row,revision,childId}=editor,patch=garmentEditorInput(values);
 if((!inventory||intent==='draft')&&(childId!==(state.settings.childId||'home')||!inventory&&row.childId&&row.childId!==childId)){
  setEditorStatus(f,'草稿属于另一位宝宝，输入仍保留。请从对应宝宝的衣柜继续。');return;
 }
 const scope=outfitWriteScope(userFlow.session);
 const active=()=>context===current&&f.isConnected&&(inventory||childId===(state.settings.childId||'home'))&&outfitWriteScope(userFlow.session)===scope&&['admin','editor'].includes(userFlow.session.account?.role);
 const stored=inventory&&one('drafts',garmentEditDraftId(id));
 const stm=stored?.kind==='garmentedit'&&stored.garmentId===id?stored:null;
 const purchased=list('purchases').find(p=>purchaseHas(p,'garments',id));
 if(purchased)delete patch.price; // A note never becomes a ledger row.
 const groups={category:categories,season:seasons,fit:fitStates,care:careStates,weight:['薄','适中','厚']};
 for(const [k,options] of Object.entries(groups))if(patch[k]&&patch[k]!==row[k]&&!options.includes(patch[k]))throw Error('请核对衣物分类和状态');
 for(const k of ['lengthCm','chestCm','sleeveCm'])if(patch[k]!=null&&(!Number.isFinite(patch[k])||patch[k]<1||patch[k]>200))throw Error('实测尺寸请填写 1 到 200 厘米，或留空');
 if(patch.price!=null&&(!Number.isSafeInteger(patch.price)||patch.price<0))throw Error('请输入有效的价格备注，或留空');
 const configure=inventory&&editor.canGenerate&&f.elements.configure.checked;
 const previewJob=!inventory&&intent!=='draft'&&editor.previewJob;
 if(inventory&&intent==='draft'){
  if(!garmentEditDraftId(id))throw Error('这件衣物暂不支持存编辑草稿，输入仍在本页');
  const resume=pauseSubmittedInputs(f);
  setEditorStatus(f,'正在保存衣物草稿，请稍等。');
  try{
   await save('drafts',{...stm,...(!stm?{childId}:{}),id:garmentEditDraftId(id),kind:'garmentedit',garmentId:id,name:patch.name||row.name||'衣物草稿',baseRev:revision,
    fields:garmentEditorPatch(patch,row),configure,updated:day()},{optimistic:true});
  }catch(e){if(context===current)setEditorStatus(f,e.message+'；本页输入仍保留。',e.status===409);return;}
  finally{resume();}
  if(context===current)setEditorStatus(f,'编辑草稿已保存，可以从草稿箱继续。衣柜和账目都没有改动。');
  return;
 }
 if(intent!=='draft'&&!patch.name)throw Error('请输入名称');
 if(revision!==baseRev(row)){setEditorStatus(f,'记录已有其他更新，输入仍保留。请先核对最新记录。',true);return;}
 const resume=pauseSubmittedInputs(f);
 setEditorStatus(f,intent==='draft'?'正在保存衣物草稿，请稍等。':'正在保存衣物资料，请稍等。');
 try{
  let staged=null;
  if(!inventory){
   if(one('garments',id))throw Error('已入库，请打开原衣物记录');
    staged=previewJob?row:await save('drafts',{...row,...patch,name:patch.name||'新衣物',updated:day(),_rev:revision},{optimistic:true});
   if(!active())return;
   if(intent==='draft'){
    editorMemory=null;render();pop('草稿已保存，尚未入库');return;
   }
   // Safely retry a failed inventory write against the just-saved draft.
   editor.row=staged;editor.revision=baseRev(staged);
  }
  const source=staged?Object.fromEntries(garmentSlots.filter(([k])=>staged[k]).map(([k])=>[k,staged[k]])):row;
  let x;
  if(inventory)x=await save('garments',{...source,...patch,id,_rev:revision},{optimistic:true,signal:deadlineSignal(10000)});
  else{
   const attempt={id,scope,token:uid(),payload:{...source,...patch,id,_rev:0,assignedChildId:childId,...(previewJob?{previewJob,previewDraftRev:revision,previewTemplate:editor.previewTemplate}:{})}};
   f.m11IntakeDraft={attempt,childId};
   try{x=await garmentIntakeReceipt(attempt,active);}
   catch(e){
    if(!active())return;
    if(e.status&&e.status<500)throw e; // A conflict is not a successful receipt.
    f.intakeCheck=attempt;f.dataset.conflict='yes';
    showGarmentIntakeCheck(f,current,attempt,active);return;
   }
  }
  if(!active())return;
  let cleanup='';
  if(!previewJob&&(staged||stm))try{await remove('drafts',staged||stm,{optimistic:true,signal:deadlineSignal(8000)});}catch{cleanup='衣物已保存；草稿清理未确认，可在草稿箱核对。';}
  if(!active())return;
  editorMemory=null;
   const item='/wardrobe/items/'+encodeURIComponent(x.id);
   let modelTask;
   if(configure){
    try{
     const revision=f.querySelector('[data-ai-disclosure]')?.dataset.revision??null;
     modelTask=await info('jobs',{type:'garment-ai',kind:'garments',target:x.id,revision},deadlineSignal(8000));
    }catch(e){
     if(!active())return;
     if(intent!=='purchase'){go(item+'/model?mode=configure');pop('衣物已保存。'+e.message);return;}
     cleanup+='衣物已保存，贴图任务未确认，请从衣物详情核对。';
    }
    if(!active())return;
   }
   if(intent==='purchase'){
   const href=purchased?'/spending/purchases/'+encodeURIComponent(purchased.id)+'/edit':'/spending/purchases/new';
   const to=new URL(wardrobeOriginURL(href,current.url.searchParams),location.origin);
   to.searchParams.set('garmentId',x.id);to.searchParams.set('editorReturn','1');
   go(to.pathname+to.search); 
   }else if(modelTask)go(wardrobeOriginURL('/tasks/'+encodeURIComponent(modelTask.id),current.url.searchParams));
   else go(wardrobeOriginURL(item,current.url.searchParams));
  pop(cleanup||'衣物已保存');
 }catch(e){
  if(context===current&&f.isConnected){
   const uncertain=inventory&&(!e.status||e.status>=500);
   setEditorStatus(f,uncertain?'没收到衣物保存确认，本页输入仍保留。请先核对原记录再决定是否保存。':e.message+'；本页输入仍保留。',uncertain||e.status===409);
  }
 }
 finally{
  resume();
  if(f.intakeCheck)for(const el of f.elements)if(el.type==='submit')el.disabled=true;
 }
}
function reportSetOperation(message,refresh=false){
 const status=app.querySelector('.m25-feedback');
 if(!status){pop(message);return;}
 status.hidden=false;status.firstElementChild.textContent=message;
 status.querySelector('[data-action=m25-refresh]').hidden=!refresh;
}
async function submitSetOperation(button,command){
 const scope=context,b=one('books',scope.id),rows=app.querySelector('.m25-members'),rev=Number(rows?.dataset.setRev),session=userFlow.session;
 if(button.disabled||scope.setSaving||!b||!Number.isSafeInteger(rev)||b.format!=='set'||scope.url.searchParams.get('mode')!=='edit'||session.account?.role==='viewer')return;
 const active=()=>context===scope&&session===userFlow.session;
 let expectedMembers;
 try{if(!b.demo)expectedMembers=editSetMember(b,command,id=>one('books',id));}catch{}
 const controls=[...app.querySelectorAll('.m25-manage form :is(input,textarea,select,button),.m25-row-tools button')].filter(x=>!x.disabled);
 scope.setSaving=true;controls.forEach(x=>x.disabled=true);button.disabled=true;
 try{
  try{await changeBookSet(b.id,rev,command,deadlineSignal(8000));}
  catch(e){
   if(!active()||e.status&&e.status<500)throw e;
   reportSetOperation('未收到回执，正在核对原套装，不会重复提交。',false);
   const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   const confirmed=expectedMembers&&await bookSetReadback(b,rev,expectedMembers,active,captureScope).catch(()=>null);
   if(!confirmed){if(active())reportSetOperation('暂时无法确认保存，已填内容仍保留。可读取最新册目再核对。',true);return;}
  }
  if(!active())return;
  const u=new URL(scope.url);
  if(u.searchParams.has('slot')){
   u.searchParams.delete('slot');go(u.pathname+u.search,{replace:true});
  }else render(false);
  pop({add:'册目已保存',link:'已关联到原位置',detach:'已解除关联，册目与藏书仍保留',remove:'已移除册目，藏书和账目未改'}[command.op]);
 }catch(e){if(active())reportSetOperation(e.message+'。本次未保存。',[404,409,412,428].includes(e.status));}
 finally{scope.setSaving=false;controls.forEach(x=>x.disabled=false);button.disabled=false;}
}
const editorSnapshot=f=>Array.from(new FormData(f));
const editValues=(pairs,k)=>pairs.filter(([n])=>n===k).map(([,v])=>v);
const editorTouched=(initial,now,k)=>JSON.stringify(editValues(initial,k))!==JSON.stringify(editValues(now,k));
function updateBookEditor(f){
 const format=f.elements.format.value, source=f.elements.purchaseSource?.value||'none';
 const setFields=f.querySelector('.m23-set');
 setFields.hidden=format!=='set';
 for(const ctl of setFields.querySelectorAll('input,select,textarea'))ctl.disabled=setFields.hidden;
 const block=f.querySelector('.m23-purchase-fields');
 if(block){block.hidden=source==='none';f.elements.purchaseAmount.closest('.field').hidden=source!=='paid';}
}
function bookEditorViewState(form){
 const group=form.querySelector('.m23-link-copies');
 return {panels:[...form.querySelectorAll('.m23-group')].map(x=>x.open),copies:!!group?.open,query:group?.querySelector('[data-m23-copy-search]')?.value||''};
}
function restoreBookEditorView(form,viewState){
 if(!form)return;
 [...form.querySelectorAll('.m23-group')].forEach((x,i)=>{x.open=!!viewState.panels[i];});
 const group=form.querySelector('.m23-link-copies'),field=group?.querySelector('[data-m23-copy-search]');
 if(!group)return;
 group.open=viewState.copies;
 if(field){field.value=viewState.query;applyBookCopyQuery(group);}
}
function keepBookHistory(f){
 const initial=JSON.parse(f.dataset.initial||'[]'),now=editorSnapshot(f);
 if(!initial.length||now.some(([,value])=>typeof value!=='string'))return null;
 const names=[...new Set([...initial,...now].map(([k])=>k))].filter(k=>editorTouched(initial,now,k));
 return names.length?{id:f.dataset.id,draft:f.dataset.draft,revision:f.dataset.rev,initial,
  changes:Object.fromEntries(names.map(k=>[k,editValues(now,k)])),view:bookEditorViewState(f)}:null;
}
function applyBookEditorChanges(f,changes){
 for(const [key,values] of Object.entries(changes)){
  for(const el of f.querySelectorAll('[name="'+CSS.escape(key)+'"]')){
   if(['checkbox','radio'].includes(el.type))el.checked=values.includes(el.value);
   else if(values.length)el.value=values[0];
  }
 }
 f.elements.useOriginal?.onchange?.();
 updateBookEditor(f);applyBookCopyQuery(f.querySelector('.m23-link-copies'));
}
function restoreBookHistory(held){
 const f=app.querySelector('#m23-editor');
 if(!f||f.dataset.id!==held.id||f.dataset.draft!==held.draft)return;
 const initial=JSON.parse(f.dataset.initial||'[]'),stale=f.dataset.rev!==held.revision;
 restoreBookEditorView(f,held.view);applyBookEditorChanges(f,held.changes);
 const panel=f.querySelector('.m23-status');panel.hidden=false;
 panel.firstElementChild.textContent=stale?'已恢复本页未保存的资料。图书有新版本，请先载入核对。':'已恢复本页未保存的资料，尚未改动藏书。';
 if(stale){
  f.dataset.historyReview='yes';
  [...f.elements].filter(x=>x.type==='submit').forEach(x=>x.disabled=true);
  installBookEditorReview(f,{scope:context,session:userFlow.session,id:f.dataset.id,fresh:f.dataset.draft==='yes',initial,conflictBaseline:held.initial});
 }
}
function bookIntakeHistoryTarget(url,book,held){
 const path=(book.format==='set'?'/book-sets/':'/books/')+encodeURIComponent(book.id),origins=url.searchParams;
 const wish=!bookDraftShelf(origins)&&wishlistCheckContext(origins);
 if(wish&&wish.id===held.wishlistId&&one('wishlist',wish.id)?.ownedId===book.id)
  return path+'?'+new URLSearchParams({from:'wishlist',wishId:wish.id,...(wish.status?{wishStatus:wish.status}:{}),...(wish.term?{wishQ:wish.term}:{}),...(wish.shelf===undefined?{}:{wishShelf:wish.shelf})});
 const entry=!bookDraftShelf(origins)&&bookIntakeReturn(origins),task=!entry&&!bookDraftShelf(origins)&&taskIntakeReturn(origins);
 if(entry)return booksURL(path,new URL(entry,url.origin).searchParams,{from:entry.startsWith('/bookshelf')?'shelf':'books'});
 if(task)return path+'?'+new URLSearchParams({captureTasks:task});
 const from=bookListOrigin(origins);return from?booksURL(path,origins,{from}):path;
}
function restoreBookIntakeHistory(held){
 const form=app.querySelector('#m23-editor');
 if(context.id!==held.id||userFlow.session.account?.role==='viewer'||form&&(form.dataset.id!==held.id||form.dataset.draft!=='yes'))return;
 const box=document.createElement('section');box.className='m23-status';box.dataset.m23IntakeHistory='';
 const status=document.createElement('p');status.setAttribute('role','status');
 status.textContent='这份图书草稿的入库尚未确认。先核对，不会再次提交。';
 const button=document.createElement('button');button.type='button';button.className='btn';button.dataset.action='m23-intake-history-check';
 button.textContent='核对上次入库';box.append(status,button);
 context.m23IntakeHistory={...held,session:userFlow.session};
 if(form){
  context.m23IntakeHistory.resume=pauseSubmittedInputs(form);form.removeAttribute('aria-busy');form.dataset.m23IntakeHistory='';
  form.prepend(box);
 }else app.querySelector('main')?.prepend(box);
}
async function verifyBookIntakeHistory(button){
 const before=context,held=before.m23IntakeHistory,session=userFlow.session;
 if(before.page?.id!=='M23'||!held?.receipt||button.disabled||held.session!==session)return;
 const form=button.closest('#m23-editor'),status=button.previousElementSibling,id=held.id;
 const active=()=>context===before&&userFlow.session===session&&before.m23IntakeHistory===held&&status.isConnected;
 const defineLink=(target,label)=>{held.target=target;button.dataset.action='m23-intake-history-open';button.textContent=label;};
 status.textContent='正在只读核对原图书和入库回执…';button.disabled=true;
 try{
  const row=await confirmBookDraft(id,held.receipt,active,{readbackOnly:true});
  if(!active())return;
  if(row){
   defineLink(bookIntakeHistoryTarget(before.url,row,held),'查看已入库的图书');
   status.textContent='已找到这份草稿入库的原图书，不会再登记图书或支出。';return;
  }
  const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
  await refreshExactBooks([id],active,scope);
  if(!active())return;
  const existing=one('books',id);
  if(existing){
   defineLink(bookIntakeHistoryTarget(before.url,existing,held),'查看同编号图书');
   status.textContent='书架有这份编号的图书，但没能确认原回执。没有再次入库。';return;
  }
  const draft=await refreshDraftReturn(id,scope,active,'books');
  if(!active())return;
  if(!form||!draft||String(draft._rev??1)!==held.revision||form.dataset.rev!==held.revision){
   defineLink(bookDraftShelfBack(bookDraftShelf(before.url.searchParams)||'book',draft?id:''),'查看最新图书草稿');
   status.textContent='原草稿已变化或不在草稿箱，没有重新入库。';return;
  }
  held.resume?.();delete before.m23IntakeHistory;delete form.m23IntakeReceipt;delete form.dataset.m23IntakeHistory;
  button.parentElement.remove();
  restoreBookHistory({...held,receipt:null});
  const panel=form.querySelector('.m23-status');panel.hidden=false;
  panel.firstElementChild.textContent='未查到这次入库。已恢复这份草稿的输入，请核对后手动确认。';
 }catch{if(active())status.textContent='暂时无法核对这份草稿。没有再次提交，请重试核对。';}
 finally{if(button.isConnected)button.disabled=false;}
}
function installBookEditorReview(f,{scope,session,id,fresh,initial,conflictBaseline=initial}){
 const box=f.querySelector('.m23-status'),status=box.firstElementChild,reload=box.querySelector('[data-m23-refresh]');
 const report=text=>{box.hidden=false;status.textContent=text;};
 reload.hidden=false;
 reload.onclick=async()=>{
    const active=()=>context===scope&&session===userFlow.session&&f.isConnected;
    if(!active()||reload.disabled||f.dataset.refreshing)return;
    const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
    f.dataset.refreshing='yes';reload.disabled=true;
    try{
     await refreshExactBooks([id],active,captureScope);
     if(fresh&&!one('books',id))await refreshDraftReturn(id,captureScope,active,'books');
     if(!active())return;
     if(fresh&&one('books',id)){report('这份草稿已入库。当前填写仍保留，请回书架核对原书。');reload.hidden=true;return;}
     if(!one(fresh?'drafts':'books',id)){report('这条记录已不在当前列表，当前填写仍保留。请回书架核对。');reload.hidden=true;return;}
     const pending=editorSnapshot(f),names=[...new Set([...initial,...pending].map(([k])=>k))].filter(k=>editorTouched(initial,pending,k));
     const editorView=bookEditorViewState(f);render(false);
     const next=document.querySelector('#m23-editor');if(!next)return;
     restoreBookEditorView(next,editorView);
     const latest=editorSnapshot(next);
     const conflicts=names.filter(k=>editorTouched(conflictBaseline,latest,k)&&editorTouched(latest,pending,k));
     applyBookEditorChanges(next,Object.fromEntries(names.map(k=>[k,editValues(pending,k)])));
     const panel=next.querySelector('.m23-status');panel.hidden=false;panel.firstElementChild.textContent=conflicts.length?'已读回最新版本和照片。你改过的字段仍显示你的输入；部分字段也被他人修改，请核对后再保存。':'已读回最新版本和照片，并保留你改过的字段。请核对后重新提交。';
    }catch{if(active())report('暂时未能核对原记录，本页填写仍保留。');}
    finally{delete f.dataset.refreshing;if(reload.isConnected)reload.disabled=false;}
   };
}
async function saveBookEditor(f,data,mode){
 if(f.dataset.historyReview==='yes'){pop('请先载入最新图书资料核对，再保存。');return;}
 if(f.dataset.refreshing){pop('正在核对原书，核对后可再保存。');return;}
 const scope=context,session=userFlow.session,id=f.dataset.id,fresh=f.dataset.draft==='yes',rev=Number(f.dataset.rev),subject=one(fresh?'drafts':'books',id);
 const box=f.querySelector('.m23-status'),status=box.firstElementChild,reload=box.querySelector('[data-m23-refresh]');
 const report=t=>{box.hidden=false;status.textContent=t;};
 const isbn=f.elements.isbn;
 if(isbn.getAttribute('aria-describedby')==='m23-isbn-status'){
  isbn.removeAttribute('aria-invalid');isbn.removeAttribute('aria-describedby');
  status.removeAttribute('id');reload.style.removeProperty('display');box.hidden=true;f.insertBefore(box,f.querySelector('.m23-submit'));
 }
 reload.hidden=true;
 const initial=JSON.parse(f.dataset.initial||JSON.stringify(editorSnapshot(f)));
 const form=Object.fromEntries(data);
 let fields;
 try{fields=readBookEditor(form,{partial:mode==='draft'});}catch(e){
  if(e.field==='isbn'){
   const label=isbn.closest('.field');
   label.closest('details').open=true;
   label.after(box);status.id='m23-isbn-status';reload.style.display='none';
   isbn.setAttribute('aria-invalid','true');isbn.setAttribute('aria-describedby',status.id);
  }
  report(e.message+'。本页填写仍保留。');
  if(e.field==='isbn')isbn.focus();
  return;
 }
 const source=form.purchaseSource||'none',purchase={source,amount:form.purchaseAmount||'',date:source==='none'?'':form.purchaseDate||''};
 if(source!=='none'&&f.elements.purchaseDate.validity.badInput){report('请填写有效的购买日期，或留空待补。');f.elements.purchaseDate.focus();return;}
 const members=fresh&&fields.format==='set'?[...(form.memberNames||'').split(/\n/).map(n=>n.trim()).filter(Boolean).map(name=>({name,summary:subject?.members?.find(m=>!m.bookId&&m.name===name)?.summary||''})),
    ...data.getAll('linkedCopy').map(bookId=>({bookId,summary:subject?.members?.find(m=>m.bookId===bookId)?.summary||''}))]:[];
 const historyDraft=keepBookHistory(f)||{id,draft:f.dataset.draft,revision:f.dataset.rev,initial,changes:{},view:bookEditorViewState(f)};
 const resume=pauseSubmittedInputs(f);
 report(mode==='draft'?'正在保存图书草稿，请稍等。':'正在保存图书资料，请稍等。');
 try{
  if(!subject)throw Object.assign(Error('记录已不存在，请返回书架核对'),{status:409});
  let row;
  if(fresh){
   if((subject.chosenFrom||subject.editionId||subject.wishlistId)&&fields.isbn!==isbnKey(subject.isbn))throw Error('请先用“更正 ISBN 或补拍资料”更新号码，再核对书目信息。');
   if(mode==='draft'){
    const editorView=bookEditorViewState(f),picks=bookEditorMembers(members,bid=>one('books',bid),fields,id,{partial:true});
    const selected=form.useOriginal==='yes'?{photo:subject.bookOriginal,bookOriginal:null}:{};
    const saved=await saveBookEditorRow({...subject,...fields,...selected,members:picks,editorNameEntered:!!fields.name,editorPurchase:purchase,_rev:rev,updated:day()},()=>context===scope,{draft:true});
    if(context===scope){
     render(false);restoreBookEditorView(app.querySelector('#m23-editor'),editorView);
     const panel=app.querySelector('.m23-status');panel.hidden=false;panel.firstElementChild.textContent='草稿已保存，还没有加入书架。';
    }
    return saved;
   }
   const payload={revision:rev,fields,members,purchase,...(form.useOriginal==='yes'?{useOriginal:true}:{})};
   f.m23IntakeReceipt={...historyDraft,receipt:payload,wishlistId:subject.wishlistId};
   try{row=await confirmBookDraft(id,payload,()=>context===scope);}
   catch(e){
    if(e.bookData?.reason!=='duplicate')throw e;
    delete f.m23IntakeReceipt;
    if(context!==scope)return;
    if(!confirm('书架有 '+e.bookData.count+' 条可能重复的记录（'+e.bookData.name+'）。确认登记为另一个副本？')){report('未保存，当前填写内容仍在。');return;}
    f.m23IntakeReceipt={...historyDraft,receipt:payload,wishlistId:subject.wishlistId};
    row=await confirmBookDraft(id,{...payload,duplicate:e.bookData.token},()=>context===scope);
   }
  }else{
   if(fields.format!=='set'&&subject.members?.length)throw Error('请先解除已有册目再改为单册');
   if(fields.format==='set'&&fields.setCount!=null&&fields.setCount<(subject.members||[]).length)throw Error('总册数不能少于已登记册数');
   if(['name','author','isbn'].some(k=>(fields[k]||'')!==(subject[k]||''))){
    const dup=candidates(list('books').filter(x=>x.id!==id),fields).filter(x=>x.rank>=2);
    if(dup.length&&!confirm('书架有 '+dup.length+' 条相近记录。确认修改这册？')){report('未保存，当前填写内容仍在。');return;}
   }
   const stock=bookEditorInventory(subject,fields);
   row=await saveBookEditorRow({...subject,...fields,...bookStates(subject,{...fields,inventoryStatus:stock}),_rev:rev},()=>context===scope);
  }
  if(context===scope){
   const path=(row.format==='set'?'/book-sets/':'/books/')+encodeURIComponent(id);
   const wish=fresh&&!bookDraftShelf(scope.url.searchParams)&&wishlistCheckContext(scope.url.searchParams);
   const linked=wish&&wish.id===subject.wishlistId&&one('wishlist',wish.id)?.ownedId===row.id;
   const origins=scope.url.searchParams,from=bookListOrigin(origins);
   const ledger=(!fresh&&(origins.has('fromPurchaseItem')||origins.has('fromBackfill')));
   const readingCover=!fresh&&row.format!=='set'&&readingCoverOriginParams(origins);
   const exactCopy=!fresh&&bookCopyEditorURL(path,origins,row);
   const entry=fresh&&!bookDraftShelf(origins)&&bookIntakeReturn(origins),fromTask=fresh&&!entry&&!bookDraftShelf(origins)&&taskIntakeReturn(origins);
   go(linked?path+'?'+new URLSearchParams({from:'wishlist',wishId:wish.id,...(wish.status?{wishStatus:wish.status}:{}),...(wish.term?{wishQ:wish.term}:{}),...(wish.shelf===undefined?{}:{wishShelf:wish.shelf})}):
    entry?booksURL(path,new URL(entry,scope.url.origin).searchParams,{from:entry.startsWith('/bookshelf')?'shelf':'books'}):
     fromTask?path+'?'+new URLSearchParams({captureTasks:fromTask}):
     exactCopy||(from||ledger||readingCover?booksURL(path,origins,{from}):path));
  }
 }catch(e){
  if(context!==scope)return;
  report(e.message+'。本页填写仍保留。');
  if(e.status===409&&(!e.bookData?.reason||e.bookData.reason==='revision')){
   reload.hidden=false;
   installBookEditorReview(f,{scope,session,id,fresh,initial});
  }
 }finally{resume();}
}

const compareChoices=()=>compareBookChoices(list('books'),list('books',{archive:true}),list('editions'));
const comparisonChoice=key=>compareBookSelection(compareChoices(),key);
function pauseSubmittedInputs(form){
 const fields=[...form.elements].filter(el=>'disabled'in el&&!el.disabled);
 form.setAttribute('aria-busy','true');
 for(const field of fields)field.disabled=true;
 return ()=>{
  form.removeAttribute('aria-busy');
  for(const field of fields)field.disabled=false;
 };
}
function wearDeleteStatus(message){
 const status=app.querySelector('[data-m17-delete-status]');
 if(status){status.hidden=false;status.textContent=message;}
}
function finishRefundDelete(page,verified){
 go(purchaseDetailURL(page.id,page.url),{replace:true});
 pop(verified?'原退款已不在历史中，没有再次提交删除。':'已删除这笔退款。');
}
async function checkRefundDelete(page,attempt){
 const active=()=>page===context&&page.m36RefundDelete===attempt&&userFlow.session===attempt.session;
 if(!active()||attempt.checking)return;
 attempt.checking=true;reportPurchaseDelete('正在核对原退款，不会再次提交删除。');
 try{
  const result=await probeRefundDeletion(attempt,active);
  if(!active())return;
  if(result.gone){
   go(transactionReturn(page.url)||overviewPurchaseBack(page.url)||'/spending/transactions');
   pop('原购买已不可用，没有再次提交删除。');return;
  }
  if(result.absent){finishRefundDelete(page,true);return;}
  delete page.m36RefundDelete;render();
  reportPurchaseDelete(result.revision===attempt.rev?'这笔退款仍在历史中。没有再次提交；重新删除需要确认。':'退款或购买已更新。没有删除；请核对新内容。');
 }catch{if(active())reportPurchaseDelete('暂未确认删除状态；只核对原退款，不重新提交。','refund');}
 finally{attempt.checking=false;}
}

async function verifyClearedReminder(scope,check){
 const active=()=>context===scope&&userFlow.session===check.session&&scope.reminderClearCheck===check;
 if(!active()||check.busy)return;
 check.busy=true;
 const panel=app.querySelector('.m19-recalc');
 if(panel){panel.setAttribute('role','status');panel.textContent='正在核对原提醒，不会再次提交。';}
 try{
  await refreshReminderInputs(undefined,active);if(!active())return;
  const saved=one('reminders',check.key),latest=wardrobeAlerts(list('garments'),state.settings,list('reminders'),day()).find(x=>x.id===check.key);
  const pending=!saved&&latest?.state==='pending'&&latest.fingerprint===check.fingerprint;
  const original=saved?.fingerprint===check.fingerprint&&(saved._rev??1)===check.revision;
  delete scope.reminderClearCheck;render();
  pop(pending?'原提醒已是待处理，没有再次提交。':original?'原提醒仍保留，没有再次提交。':'提醒依据或状态已变化，已显示最新结果。');
 }catch{
  if(active()&&panel){
   panel.textContent='暂未确认提醒状态。';
   panel.insertAdjacentHTML('beforeend',' '+control('核对原提醒','alert-clear-check',check.key,'tiny'));
  }
 }finally{check.busy=false;}
}

function reportPurchaseDelete(message,retry=false){
 const status=app.querySelector('[data-m36-status]');
 if(!status)return;
 status.hidden=false;status.textContent=message;
 if(retry)status.insertAdjacentHTML('beforeend',' '+(retry==='refund'?control('核对原退款','m36-refund-delete-check','','tiny'):control('核对原购买','m36-order-delete-check','','tiny')));
}
function finishPurchaseDelete(page,verified){
 go(transactionReturn(page.url)||overviewPurchaseBack(page.url)||'/spending/transactions');
 pop(verified?'原购买已不在账本，没有再次提交删除。':'已删除这笔购买，关联物品保留。');
}
async function checkPurchaseDelete(page,attempt){
 const active=()=>page===context&&page.m36Delete===attempt&&userFlow.session===attempt.session;
 if(!active()||attempt.checking)return;
 attempt.checking=true;reportPurchaseDelete('正在核对原购买，不会再次提交删除。');
 try{
  const result=await probePurchaseDeletion(attempt,active);
  if(!active())return;
  if(result.absent){finishPurchaseDelete(page,true);return;}
  delete page.m36Delete;render();
  reportPurchaseDelete(result.revision===attempt.rev?'这笔购买仍在账本。没有再次提交；如要删除，请重新确认。':'这笔购买已有更新。没有删除；请核对新内容。');
 }catch{if(active())reportPurchaseDelete('暂未确认删除状态；只核对原购买，不重新提交。',true);}
 finally{attempt.checking=false;}
}

function finishWearDeletion(page,verified=false){
 const q=page.url.searchParams;
 go(wearPath({source:q.get('outfitId'),garment:q.get('garmentId'),archiveScope:archiveWearContext(q,undefined,userFlow.session.account?.role!=='viewer').token,outfitList:outfitListOrigin(page.url),garmentFrom:garmentDetailOriginReturn(q)}));
 pop(verified?'已核对：原穿着记录已不在，衣物状态未改':'穿着记录已删除，衣物状态不变');
}
async function checkWearDeletion(page,attempt){
 const check=app.querySelector('[data-action=m17-delete-check]');
 const active=()=>context===page&&attempt.session===userFlow.session&&attempt.b.isConnected;
 check.disabled=true;check.hidden=true;
 wearDeleteStatus('正在核对原穿着记录，不会重复删除…');
 try{
  const result=await probeWearDeletion(attempt,active);if(!active())return;
  delete page.wearDeleteCheck;
  if(result.absent){finishWearDeletion(page,true);return;}
  if(result.revision!==attempt.revision){
   page.wearDeleteChanged=true;wearDeleteStatus('原穿着记录已有变化。请重新打开详情再决定。');return;
  }
  attempt.b.disabled=false;
  if(attempt.submit)attempt.submit.disabled=attempt.wasDisabled;
  wearDeleteStatus('原穿着记录仍在，可以重新确认删除。');
 }catch{if(active()){wearDeleteStatus('暂不能确认删除结果，请先核对。');check.hidden=false;}}
 finally{if(check.isConnected)check.disabled=false;}
}
function finishReadingDeletion(before,verified=false){
 go(growthNodeReturn(before.url)||growthTimelineReturn(before.url).split('#')[0]||growthTreeReturn(before.url)||readingListReturn(before.url.searchParams.get('history'))||'/reading-logs');
 pop(verified?'已核对：原共读已不在记录中，成长来源已更新':'共读已删除，成长记录已更新');
}
async function checkReadingDeletion(form,before,attempt){
 const check=form.querySelector('[data-action=m30-delete-check]');
 const active=()=>context===before&&attempt.session===userFlow.session&&form.isConnected;
 check.disabled=true;check.hidden=true;
 reportReading(form,'正在核对原共读记录，不会重复删除…');
 try{
  const result=await probeReadingDeletion(attempt,active);
  if(!active())return;
  delete form.m30DeleteCheck;
  if(result.absent){finishReadingDeletion(before,true);return;}
  if(result.revision!==attempt.revision){
   reportReading(form,'原记录已有变化，请先载入最新版。已保留当前输入。',true);
   return;
  }
  attempt.b.disabled=false;form.querySelector('[type=submit]').disabled=false;
  reportReading(form,'原共读仍在，可以重新确认删除。');
 }catch{if(active()){
  reportReading(form,'暂不能确认删除结果。原输入仍在，请先核对。');
  check.hidden=false;
 }}
 finally{if(check.isConnected)check.disabled=false;}
}
const readingHistoryFields=['date','progress','mood','minutes','caregiver','parentReview','pages','characters','notes','growthTheme'];
function readingHistoryEdition(form){
 const {sourceKey,bookId,editionId}=form.elements,source=sourceKey?.value;
 const selected=(source==='owned'?bookId:editionId)?.selectedOptions[0];
 return JSON.stringify([source,selected?.value,selected?.dataset.editionKey]);
}
function keepReadingHistory(form){
 const id=form.dataset.requestId,receiptId=!form.dataset.id&&id&&/^[A-Za-z0-9_-]{1,100}$/.test(id)&&
  (form.m30HistoryReceipt?.id===id||form.m30SaveAttempted)?id:null;
 if(receiptId){
  const content=form.m30HistoryReceipt?readingHistoryInputs(form):form.m30ReceiptDraft;
  return {id:'',...content,receiptId};
 }
 if(form.dataset.saving||form.getAttribute('aria-busy')==='true'||form.dataset.conflict||form.m30SaveAttempted||form.pendingEdition||form.m30Deleting||form.m30DeleteCheck||form.m30Reloading)return null;
 return readingHistoryInputs(form);
}
function readingHistoryInputs(form){
 const initial=JSON.parse(form.dataset.m30Initial||'[]'),current=editorSnapshot(form);
 const a=Object.fromEntries(initial),b=Object.fromEntries(current);
 if(!initial.length||Object.keys({...a,...b}).some(k=>!readingHistoryFields.includes(k)&&a[k]!==b[k]))return null;
 const edited=readingHistoryFields.filter(k=>a[k]!==b[k]).map(k=>[k,b[k]??'']);
 return edited.length?{id:form.dataset.id,revision:form.dataset.rev,initial,edition:readingHistoryEdition(form),edited,
  panels:[...form.querySelectorAll('.m30-fold')].map(p=>p.open)}:null;
}
function restoreReadingHistory(held){
 const form=app.querySelector('form[data-form=reading]');
 if(!form||form.dataset.id!==held.id)return;
 const check=held.receiptId&&!form.dataset.id;
 const matched=Array.isArray(held.edited)&&form.dataset.rev===held.revision&&form.dataset.m30Initial===JSON.stringify(held.initial)&&readingHistoryEdition(form)===held.edition;
 if(!matched&&!check){reportReading(form,'共读记录或书目已在别处更新，未恢复旧的未保存修改。');return;}
 for(const [name,value] of matched?held.edited:[]){
  const field=form.elements.namedItem(name);
  if(!field||field.disabled)continue;
  if(name==='progress'||name==='mood')for(const input of field)input.checked=input.value===value;
  else field.value=value;
  if(name==='date'){
   const date=form.querySelector('[data-m30-date]');if(date)date.textContent=readingDateText(field.value);
  }
 }
 if(matched)[...form.querySelectorAll('.m30-fold')].forEach((section,index)=>{section.open=!!held.panels[index];});
 if(check){
  form.dataset.requestId=held.receiptId;form.m30HistoryReceipt={id:held.receiptId};
  reportReading(form,'上次尝试保存的共读尚未核对。请先核对上次保存，不会重复提交。',true);
 }else reportReading(form,'已恢复共读输入，尚未保存。');
}
function reportReading(form,message,conflict=false){
 const status=form.querySelector('[data-m30-status]'),refresh=form.querySelector('[data-action=m30-refresh]');
 if(status){status.hidden=false;status.textContent=message;}
 if(conflict&&refresh){
  refresh.hidden=false;refresh.textContent=form.m30HistoryReceipt?'核对上次保存':'载入最新记录';
  form.dataset.conflict='yes';form.querySelector('button[type=submit]').disabled=true;
 }
}
function syncM39TemporalField(input){
 const f=input.form;
 if(input.name==='birth'&&f?.id==='m39-profile'){
  const label=f.querySelector('[data-m39-birth]');
  if(label)label.textContent=displaySetupMonth(input.value);
  const help=f.querySelector('[data-m39-birth-help]');
  if(help&&input.hasAttribute('aria-invalid')&&setupBirthIsValid(input.value)){
   input.removeAttribute('aria-invalid');help.textContent=help.dataset.m39BirthHelp;
  }
 }else if(input.name==='date'&&['m39-measure','m39-measure-revise'].includes(f?.dataset.form)){
  const label=f.querySelector('[data-m39-measure-date]');
  if(label)label.textContent=readingDateText(input.value);
 }
}
function syncNativePeriod(input){
 if(input.name==='month'){
  const label=input.closest?.('.native-month-picker')?.querySelector('[data-native-month]');
  if(label)label.textContent=input.value?displaySetupMonth(input.value):'请选择月份';
 }else if(input.type==='date'){
  const label=input.closest('.native-date-picker')?.querySelector('[data-native-date]');
  if(label)label.textContent=readingDateText(input.value);
 }
}
function syncM17Date(input){
 if(input.name!=='date'||input.form?.dataset.form!=='wear')return;
 const label=input.form.querySelector('[data-m17-date]');
 if(label)label.textContent=readingDateText(input.value);
}
document.addEventListener('change',e=>{
 syncM17Date(e.target);
 syncNativePeriod(e.target);
 syncM39TemporalField(e.target);
 const f=e.target.closest('[data-form=reading]');
 if(f&&e.target.name==='date'){const display=f.querySelector('[data-m30-date]');if(display)display.textContent=readingDateText(e.target.value);return;}
 if(!f||!['sourceKey','bookId','editionId'].includes(e.target.name))return;
 if(f.pendingEdition){
  f.pendingEdition=null;f.querySelector('[data-action=m30-accept-edition]').hidden=true;
  reportReading(f,'已更改关联。输入仍保留，请核对后保存。');
 }
 const key=f.elements.sourceKey.value,outside=key!=='owned';
 const own=f.querySelector('[data-m30-owned]'),catalog=f.querySelector('[data-m30-outside]'),newEdition=f.querySelector('[data-m30-new-edition]');
 own.hidden=own.disabled=outside;catalog.hidden=catalog.disabled=!outside;
 newEdition.hidden=newEdition.disabled=!outside||!!f.elements.editionId.value;
 const book=outside?one('editions',f.elements.editionId.value):one('books',f.elements.bookId.value);
 const header=app.querySelector('.m30-book');if(!header)return;
 const previous=context.id&&one('reading',context.id);
 const same=previous&&(outside?previous.editionId===f.elements.editionId.value:previous.bookId===f.elements.bookId.value);
 const title=same?previous.name:book?.name;
 const heading=header.querySelector('h2');
 heading.textContent=title?'《'+title+'》':'选择一本书';
 if(!context.id){
  const current=isbnKey(book?.isbn),summary=header.querySelector('[data-m30-edition-summary]');
  if(!current)summary?.remove();
  else{
   const line=summary||document.createElement('small');
   line.setAttribute('data-m30-edition-summary','');
   line.textContent='ISBN '+current;
   if(!summary)heading.after(line);
  }
 }
 const old=header.querySelector('.m30-cover'),photo=pic(book?.photo);
 const keep=same&&isbnKey(previous.isbn)&&isbnKey(previous.isbn)!==isbnKey(book?.isbn);
 const next=document.createElement(photo&&!keep?'img':'span');next.className='m30-cover'+(next.tagName==='SPAN'?' m30-placeholder':'');
 if(next.tagName==='IMG'){next.src=photo;next.alt='';}else next.textContent='封面待补';
 old?.replaceWith(next);
});
const purchaseEditSnapshot=f=>JSON.stringify([...new FormData(f)].filter(([k])=>k!=='search'));
function purchaseEditorSync(f){
 if(!f)return;
 const mode=f.elements.source.value,paid=mode==='购买';
 for(const b of f.querySelectorAll('[data-m35-type]'))b.setAttribute('aria-pressed',String(b.dataset.m35Type===mode));
 f.querySelector('[data-m35-paid]').hidden=!paid;
 const unpriced=f.querySelector('[data-m35-unpriced]');
 unpriced.hidden=paid;unpriced.textContent=mode==='礼物'?'礼物不计入支出。':'价格留空，不计入支出。';
 const query=f.elements.search.value.trim().toLocaleLowerCase('zh-CN'),category=f.elements.category.value;
 const choices=[...f.querySelectorAll('[data-m35-choice]')];
 const selected=choices.filter(row=>row.querySelector('input').checked);
 const chosen=new Set(selected.flatMap(row=>(row.dataset.m35Claims||'').split(' ').filter(Boolean)));
 for(const row of choices){
  const control=row.querySelector('input'),checked=control.checked,billed=row.hasAttribute('data-m35-billed');
  const conflict=!checked&&!billed&&(row.dataset.m35Claims||'').split(' ').some(k=>chosen.has(k));
  row.hidden=!checked&&(row.dataset.cat!==category||query&&!row.dataset.search.includes(query));
  row.querySelector('[data-m35-duplicate]').hidden=!conflict;
  if(!f.dataset.saving)control.disabled=billed||conflict;
 }
 const key=new Set(selected.map(l=>l.dataset.key));
 const priceNote=f.querySelector('[data-m35-price-note]'),copyPrice=priceNote?.querySelector('[data-m35-copy-price]');
 if(priceNote&&copyPrice){
  priceNote.hidden=!paid||selected.length!==1||!key.has(copyPrice.dataset.m35PriceItem);
  copyPrice.disabled=priceNote.hidden||!!f.elements.amount.value.trim();
 }
 const current=selected[0];
 f.querySelector('[data-m35-linked]').textContent=current?current.dataset.cat==='图书'?'已关联图书':'已关联衣物':'未关联库存';
 const title=f.querySelector('[data-m35-title]');
 title.textContent=current?current.dataset.name:'选择一件或多件物品';
 const setCount=Number(current?.dataset.setCount);
 const count=selected.length>1?'等 '+selected.length+' 件':Number.isSafeInteger(setCount)&&setCount>0?'· 共'+setCount+'册':'';
 if(count){
  const mark=document.createElement('span');mark.className='m35-title-meta';mark.textContent=count;title.append(' ',mark);
 }
 const cover=f.querySelector('[data-m35-cover]'),src=current?.dataset.thumb;
 if(src&&cover.dataset.pic!==src){const im=new Image();im.src=src;im.alt='';im.className='m35-cover';cover.replaceChildren(im);cover.dataset.pic=src;}
 if(!src&&(!cover.dataset.ready||cover.dataset.pic)){const fallback=document.createElement('span');fallback.className='m35-cover m35-cover-icon';fallback.innerHTML=icon(current?.dataset.kind==='garments'?'wallet':'book-set');cover.replaceChildren(fallback);cover.dataset.pic='';}
 cover.dataset.ready='1';
 f.querySelector('[data-m35-pick]').textContent=current?'更换 ›':'选择 ›';
 const d=f.elements.date.value;
 const dateCaption=f.querySelector('[data-m35-date]');
 if(dateCaption)dateCaption.textContent=d?d.replace(/^(\d+)-(\d+)-(\d+)$/,(_,y,m,v)=>y+'年'+Number(m)+'月'+Number(v)+'日'):'日期待补';
 let left=null,badAllocation=false;
 try{left=paid?purchaseCents(f.elements.amount.value):null;}catch{}
 for(const row of f.querySelectorAll('[data-m35-allocation]')){
  const input=row.querySelector('input'),active=key.has(row.dataset.m35Allocation);
  row.hidden=!active;input.disabled=!active||!paid;
  if(active&&paid)try{const cents=purchaseCents(input.value);if(left!=null)left-=cents??0;}catch{badAllocation=true;}
 }
 // A field-specific error should not describe an amount this payment no longer uses.
 const inactiveError=[...f.querySelectorAll('[aria-invalid="true"][aria-describedby="m35-editor-status"]')].find(el=>
  el.name==='amount'&&!paid||el.name==='lineCents'&&el.disabled);
 if(inactiveError){
  inactiveError.removeAttribute('aria-invalid');
  inactiveError.removeAttribute('aria-describedby');
  const status=f.querySelector('[data-m35-status]');
  status.hidden=true;status.textContent='';
 }
 const hint=f.querySelector('[data-m35-unallocated]');
 hint.textContent=!selected.length?'先选择要关联的库存物品。':!paid?'此付款类型不分配金额。':badAllocation?'有一项分摊金额格式不正确，请核对后再计算余额。':left==null?'填好实付后就能看到待分摊金额。':left<0?'分摊合计不能超过实付。':left===0?'已全部分摊。':'待分摊 ¥'+moneyInput(left);
}
app.addEventListener('input',ev=>{
 const f=ev.target.closest('#m35-editor');if(!f)return;
 if(ev.target.matches('[aria-invalid="true"][aria-describedby="m35-editor-status"]'))try{
  const value=purchaseCents(ev.target.value);
  if(ev.target.name!=='amount'||value!=null){
   ev.target.removeAttribute('aria-invalid');ev.target.removeAttribute('aria-describedby');
   f.querySelector('[data-m35-status]').hidden=true;
  }
 }catch{}
 purchaseEditorSync(f);
});
app.addEventListener('change',ev=>{const f=ev.target.closest('#m35-editor');if(!f)return;
 if(ev.target.name==='linked'&&ev.target.checked&&f.querySelectorAll('[name=linked]:checked').length>purchaseLineLimit){ev.target.checked=false;pop('一笔最多关联 '+purchaseLineLimit+' 件物品');}
 if(ev.target.name==='category'){
  const previous=f.dataset.m35Category,next=ev.target.value;
  const removed=[...f.querySelectorAll('[data-m35-choice]')].filter(l=>l.dataset.cat!==next&&l.querySelector('input').checked);
  if(removed.length&&previous&&previous!==next&&!confirm('切换类别将取消 '+removed.length+' 个已选物品的关联。继续？')){
   ev.target.value=previous;purchaseEditorSync(f);return;
  }
  removed.forEach(l=>l.querySelector('input').checked=false);
  f.dataset.m35Category=next;
 }
 purchaseEditorSync(f);
});
app.addEventListener('click',ev=>{
 const check=ev.target.closest('[data-m35-history-check]');
 if(check){ev.preventDefault();void verifyPurchaseHistory(check);return;}
 const checkRefund=ev.target.closest('[data-m36-history-check]');
 if(checkRefund){ev.preventDefault();void verifyRefundHistory(checkRefund);return;}
 const refresh=ev.target.closest('[data-m36-reload]');
 if(refresh){
  ev.preventDefault();ev.stopImmediatePropagation();
  if(refresh.dataset.m36Reload==='refund')void refreshRefundPanel(refresh);
  else if(refresh.dataset.m36Reload==='price')void refreshPricePanel(refresh);else location.reload();
  return;
 }
 const b=ev.target.closest('[data-m35-type],[data-m35-pick],[data-m35-close],[data-m35-copy-price]'),f=b?.closest('#m35-editor');if(!f||f.dataset.saving)return;
 if(b.hasAttribute('data-m35-copy-price')){
  const selected=[...f.querySelectorAll('[name=linked]:checked')];
  if(b.disabled||f.elements.source.value!=='购买'||f.elements.amount.value.trim()||selected.length!==1||selected[0].value!==b.dataset.m35PriceItem)return;
  f.elements.amount.value=b.dataset.m35CopyPrice;
  f.elements.amount.dispatchEvent(new Event('input',{bubbles:true}));f.elements.amount.focus({preventScroll:true});return;
 }
 if(b.dataset.m35Type){f.elements.source.value=b.dataset.m35Type;purchaseEditorSync(f);return;}
 const panel=f.querySelector('[data-m35-picker]'),open=b.hasAttribute('data-m35-pick')&&panel.hidden;
 panel.hidden=!open;f.querySelector('[data-m35-pick]').setAttribute('aria-expanded',String(open));
 if(open)f.elements.search.focus();else f.querySelector('[data-m35-pick]').focus();
});
const purchaseHistoryFields=['name','amount','date','channel','notes','discountNote','category','source','beneficiary'];
function purchaseHistoryInputs(form){
 const linked=Boolean(form.querySelector('[name=linked]:checked'));
 return {linked,child:purchaseChildId(state.settings)||'',input:linked?null:Object.fromEntries(
  purchaseHistoryFields.map(name=>[name,form.elements.namedItem(name).value]))};
}
function keepPurchaseHistory(form){
 const id=form.dataset.intent,prior=form.m35HistoryReceipt||form.m35LastAttempt;
 if(form.dataset.id||!id||!/^[A-Za-z0-9_-]{1,100}$/.test(id)||prior?.id!==id)return null;
 const now=form.dataset.saving?prior:purchaseHistoryInputs(form);
 return {id,linked:prior.linked||now.linked,child:prior.child,input:prior.linked||now.linked||now.child!==prior.child?null:now.input};
}
function restorePurchaseHistory(held){
 const f=app.querySelector('#m35-editor'),status=f?.querySelector('[data-m35-status]');
 if(!f||f.dataset.id||!status)return;
 const scopeMatches=(purchaseChildId(state.settings)||'')===held.child;
 for(const input of f.querySelectorAll('[name=linked]:checked'))input.checked=false;
 if(held.input&&scopeMatches){
  for(const [key,value] of Object.entries(held.input))f.elements.namedItem(key).value=value;
  f.dataset.m35Category=f.elements.category.value;
 }
 purchaseEditorSync(f);
 f.dataset.intent=held.id;f.m35HistoryReceipt=held;f.dataset.m35ReceiptPending='';
 f.querySelector('[type=submit]').disabled=true;
 const check=document.createElement('button');check.type='button';check.className='btn';check.dataset.m35HistoryCheck='';
 check.textContent='核对上次保存';
 status.hidden=false;status.textContent='上次保存尚未确认。先核对原记录，不会重复记账。';status.after(check);
}
async function verifyPurchaseHistory(button){
 const f=button.closest('#m35-editor'),held=f?.m35HistoryReceipt,before=context,session=userFlow.session;
 if(before.page?.id!=='M35'||!held||button.disabled)return;
 const active=()=>before===context&&session===userFlow.session&&f.isConnected&&f.m35HistoryReceipt===held;
 const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
 const status=f.querySelector('[data-m35-status]');
 status.textContent='正在核对原记录，不会再次提交…';button.disabled=true;
 try{
  const {purchase,neverCreated}=await purchaseHistoryReceipt(held.id,scope,active);
  if(!active())return;
  if(purchase){
   const back=before.url,target='/spending/purchases/'+encodeURIComponent(purchase.id);
   const filters=transactionParams(transactionQuery(back.searchParams));filters.set('fromLedger','1');
   const link=document.createElement('a');link.className='btn';link.dataset.m35HistoryFound='';
   link.href=transactionReturn(back)?target+'?'+filters:purchaseDetailURL(purchase.id,back);
   link.textContent='查看已保存的购买记录';button.replaceWith(link);
   status.textContent='已找到原记录，不会重复记账。';
  }else if(neverCreated&&(purchaseChildId(state.settings)||'')===held.child){
   delete f.m35HistoryReceipt;delete f.dataset.m35ReceiptPending;f.m35LastAttempt=held;f.querySelector('[type=submit]').disabled=false;button.remove();
   status.textContent=held.linked?'未查到已保存的记录。请重新确认金额、关联物品和分摊，再用原编号保存。':
    '未查到已保存的记录。核对金额后可用原编号继续保存。';
  }else{
   button.remove();status.textContent=neverCreated?'当前孩子已切换，不能从此页继续原来的记账。':
    '这个编号的记录已不在账本中，不会重新创建。';
  }
 }catch{if(active())status.textContent='暂时无法核对，未重复提交。请重试核对。';}
 finally{if(button.isConnected)button.disabled=false;}
}
async function savePurchaseEditor(f,o,id){
 if(f.dataset.saving||f.m35HistoryReceipt)return;
 const before=context,status=f.querySelector('[data-m35-status]'),locked=[],session=userFlow.session;
 const active=()=>context===before&&userFlow.session===session&&f.isConnected;
 let invalidField=null,allocationIssue=false,attempted=false;
 const report=(msg)=>{status.hidden=false;status.textContent=msg;pop(invalidField?.name==='date'?'请核对购买日期。':invalidField?'请核对标出的金额。':msg);};
 const wrong=(field,msg)=>{invalidField=field;throw Error(msg);};
 for(const el of f.querySelectorAll('[aria-describedby="m35-editor-status"]')){el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby');}
 status.hidden=true;
 try{
  const prev=id&&one('purchases',id);
  if(id&&(!prev||baseRev(prev)!==Number(f.dataset.rev)))throw Error('这笔记录已更新或移除，请先核对最新账目。');
  if(o.date&&!isoDate(o.date))wrong(f.elements.date,'请输入真实的购买日期，格式为年-月-日。不确定时可以留空。');
  const paid=o.source==='购买',gift=o.source==='礼物';
  let amount=null;
  if(paid)try{amount=purchaseCents(o.amount);}catch(err){wrong(f.elements.amount,err.message);}
  if(paid&&amount===null)wrong(f.elements.amount,'请输入实付金额；不知道价格时请选择「价格未知」。');
  const selected=[...f.querySelectorAll('[data-m35-choice]')].filter(l=>l.querySelector('input').checked);
  const map=new Map([...f.querySelectorAll('[name=lineCents]')].map(v=>[v.dataset.key,v]));
  const lines=selected.map(l=>{
   const [kind,item]=l.dataset.key.split(':'),input=map.get(l.dataset.key);
   let share=null;
   if(paid)try{share=purchaseCents(input?.value);}catch(err){wrong(input,`「${l.dataset.name}」分摊：${err.message}`);}
   return {kind,id:item,amount:share};
  });
  const name=o.name.trim()||(selected[0]?.dataset.name??'');
  if(!name)throw Error('请选一个物品，或在渠道与折扣备注里填写购买名称。');
  if(!ledgerCategories.includes(o.category)||selected.some(l=>l.dataset.cat!==o.category))throw Error('同一笔购买请关联同类物品。');
  if(paid&&lines.reduce((n,l)=>n+(l.amount??0),0)>amount){
   allocationIssue=true;
   throw Error('物品分摊合计不能超过实付。');
  }
  const row={...prev,id:id||(f.dataset.intent??=uid()),_rev:Number(f.dataset.rev),purchaseEntry:1,name,
   category:o.category,source:o.source,amount,gift,date:o.date,channel:o.channel.trim(),notes:o.notes.trim(),
   discountNote:o.discountNote.trim(),beneficiary:o.beneficiary,
   beneficiaryChildId:o.beneficiary==='child'?(prev?.beneficiary==='child'?prev.beneficiaryChildId:purchaseChildId(state.settings)):null,lines};
  if(refundHistory(prev).length){const problem=refundIssue(row);if(problem)throw Error('已有退款：'+problem);}
  if(!id)f.m35LastAttempt={id:row.id,...purchaseHistoryInputs(f)};
  f.dataset.saving='yes';f.setAttribute('aria-busy','true');
  status.hidden=false;status.textContent='正在保存这笔购买，请稍等。';
  for(const field of f.elements)if('disabled' in field&&!field.disabled){locked.push(field);field.disabled=true;}
  let saved;attempted=true;
  try{saved=await save('purchases',row,{optimistic:true,signal:deadlineSignal(10000)});}
  catch(error){
   if(!active()||error.status&&error.status<500)throw error;
   status.textContent='未收到回执，正在只读核对这笔购买…';
   const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   saved=await purchaseReadback(row,active,captureScope).catch(()=>null);
   if(!saved)throw error;
  }
  if(!active())return;
  const target='/spending/purchases/'+encodeURIComponent(saved.id),directBackfill=id&&directBackfillEditReturn(before.url,saved);
  if(directBackfill){go(directBackfill);return;}
  const refundId=id?purchaseEditorRefund(saved,before.url.searchParams):'';
  if(refundId||id&&backfillPurchaseBack(before.url,id)){
   go(purchaseDetailURL(saved.id,before.url,{refundId}));return;
  }
  if(transactionReturn(before.url)){
   const q=transactionParams(transactionQuery(before.url.searchParams));q.set('fromLedger','1');
   go(target+'?'+q);return;
  }
  const g=before.url.searchParams.get('garmentId');
  const back=g&&before.url.searchParams.get('editorReturn')==='1'&&purchaseHas(saved,'garments',g)?garmentEditorURL(true,g,before.url.searchParams):'';
  const originBook=purchaseBookOrigin(before.url.searchParams),originGarment=!originBook&&(id?purchaseGarmentOrigin(before.url.searchParams):purchaseNewGarmentOrigin(before.url.searchParams));
  const creatingFromBook=!id&&originBook&&before.url.searchParams.get('bookId')===originBook.id&&
   one('books',originBook.id)&&purchaseHas(saved,'books',originBook.id);
  const keepBook=(id||creatingFromBook)&&originBook&&bookPurchaseCanReturn(saved,list('purchases'),[...list('books'),...list('books',{archive:true})],originBook.id);
  const keepGarment=originGarment&&one('garments',originGarment.id)&&purchaseHas(saved,'garments',originGarment.id);
  go(back||(overviewPurchaseBack(before.url)||keepBook||keepGarment?purchaseDetailURL(saved.id,before.url):target));
 }catch(err){
  if(context!==before)return;
  report(attempted&&!err.status?'没收到保存确认。当前内容仍保留，重试不会重复新增。':err.message);
  if(invalidField){
   const details=invalidField.closest('details');if(details)details.open=true;
   invalidField.setAttribute('aria-invalid','true');invalidField.setAttribute('aria-describedby',status.id);
   invalidField.focus();
  }else if(allocationIssue){
   const hint=f.querySelector('[data-m35-unallocated]'),group=hint?.closest('details'),summary=group?.querySelector('summary');
   if(summary){
    group.open=true;
    hint.id='m35-allocation-status';
    summary.setAttribute('aria-describedby',hint.id);
    summary.focus();
   }
  }
 }finally{
  delete f.dataset.saving;f.removeAttribute('aria-busy');
  for(const field of locked)field.disabled=false;
 }
}
const refundHistoryFields=['refund','refundDate','reason','lineId'];
function refundHistoryInputs(form){
 return Object.fromEntries(refundHistoryFields.map(name=>[name,form.elements.namedItem(name).value]));
}
function keepRefundHistory(){
 const form=app.querySelector('form[data-form=refund]'),held=context.m36HistoryReceipt||form?.m36LastAttempt;
 if(!held||context.id!==held.id||form?.dataset.key||!/^[A-Za-z0-9_-]{1,64}$/.test(held.key)||
    form&&form.dataset.intent!==held.key)return null;
 return !form||form.dataset.saving||form.dataset.rev!==held.revision?held:{...held,values:refundHistoryInputs(form)};
}
function restoreRefundHistory(held){
 const form=app.querySelector('form[data-form=refund]');
 if(form&&(form.dataset.key||form.dataset.id!==held.id))return;
 const container=form||app.querySelector('#m36-panel')||app.querySelector('main');
 if(!container)return;
 const status=form?.querySelector('[data-m36-panel-status]')||document.createElement('p');
 status.dataset.m36HistoryStatus='';status.setAttribute('role','status');status.hidden=false;
 if(!status.parentElement)container.prepend(status);
 status.textContent='上次退款尚未确认。先核对原退款，不会重复登记。';
 const button=document.createElement('button');button.type='button';button.className='btn';button.dataset.m36HistoryCheck='';
 button.textContent='核对上次退款';status.after(button);
 context.m36HistoryReceipt=held;
 if(!form)return;
 form.dataset.intent=held.key;form.dataset.m36ReceiptPending='';
 form.querySelector('[type=submit]').disabled=true;
 const line=form.elements.lineId;
 if(form.dataset.rev===held.revision&&[...line.options].some(o=>o.value===held.values.lineId&&!o.disabled)){
  for(const name of refundHistoryFields)form.elements[name].value=held.values[name];
  syncNativePeriod(form.elements.refundDate);
 }
 form.m36ReceiptFields=refundHistoryFields.map(name=>form.elements[name]).filter(field=>!field.disabled);
 form.m36ReceiptFields.forEach(field=>{field.disabled=true;});
}
async function verifyRefundHistory(button){
 const before=context,held=before.m36HistoryReceipt,session=userFlow.session;
 if(before.page?.id!=='M36'||!held||button.disabled)return;
 const form=button.closest('form[data-form=refund]'),status=button.previousElementSibling;
 const active=()=>context===before&&userFlow.session===session&&status.isConnected&&before.m36HistoryReceipt===held;
 const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
 button.disabled=true;status.textContent='正在核对退款，不会再次提交…';
 try{
  const result=await refundHistoryReceipt(held.id,held.key,scope,active);
  if(!active())return;
  if(result.found){
   const link=document.createElement('a');link.className='btn';link.dataset.m36HistoryFound='';
   link.href=purchaseDetailURL(held.id,before.url,{refundId:refundEventId(held.id,held.key)});link.textContent='查看已保存的原退款';button.replaceWith(link);
   status.textContent='已找到原退款，不会重复登记。';
  }else if(result.neverCreated&&form&&String(baseRev(result.purchase))===form.dataset.rev){
   delete before.m36HistoryReceipt;delete form.dataset.m36ReceiptPending;form.m36LastAttempt=held;
   form.m36ReceiptFields.forEach(field=>{field.disabled=false;});delete form.m36ReceiptFields;
   form.querySelector('[type=submit]').disabled=false;button.remove();
   status.textContent='未查到已保存的退款。核对退款对象和金额后可用原编号继续保存。';
  }else{
   const link=document.createElement('a');link.className='btn';
   if(result.purchase){link.href=purchaseDetailURL(held.id,before.url);link.dataset.m36HistoryLatest='';link.textContent='查看最新购买与退款';button.replaceWith(link);}else button.remove();
   status.textContent=result.neverCreated?'原购买已有更新，未登记这笔退款。请先核对最新的可退金额。':
    '原购买或退款已不在账本中，没有重新登记。';
  }
 }catch{if(active())status.textContent='暂时无法核对，未重复提交。请重试核对。';}
 finally{if(button.isConnected)button.disabled=false;}
}
async function refreshRefundPanel(link){
 const f=link.closest('form[data-form=refund]'),before=context,session=userFlow.session;
 if(!f||before.page?.id!=='M36'||f.dataset.id!==before.id||f.dataset.saving||f.dataset.refreshing)return;
 const status=f.querySelector('[data-m36-panel-status]'),active=()=>before===context&&session===userFlow.session&&f.isConnected;
 const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
 f.dataset.refreshing='yes';link.setAttribute('aria-busy','true');
 try{
  await refreshExactPurchase(before.id,active,captureScope);if(!active())return;
  const raw=Object.fromEntries(new FormData(f)),oldId=f.dataset.id,oldKey=f.dataset.key,intent=f.dataset.intent;
  render(false);
  const now=app.querySelector('form[data-form=refund]');
  if(!now||now.dataset.id!==oldId||now.dataset.key!==oldKey){pop('这笔退款已无法编辑，未重复登记。');return;}
  for(const k of ['refund','refundDate','reason'])now.elements[k].value=raw[k];
  syncNativePeriod(now.elements.refundDate);
  if(intent)now.dataset.intent=intent;
  const valid=[...now.elements.lineId.options].some(o=>o.value===raw.lineId&&!o.disabled);
  if(valid)now.elements.lineId.value=raw.lineId;else now.elements.lineId.selectedIndex=-1;
  const freshStatus=now.querySelector('[data-m36-panel-status]');
  freshStatus.hidden=false;
  freshStatus.textContent=valid?'已更新可退金额，填好的日期、金额与原因仍在，请核对后再保存。':'原退款对象已不可用，输入仍在，请重新选择退款对象。';
 }catch{
  if(active()){status.hidden=false;const retry=link.cloneNode(true);retry.removeAttribute('aria-busy');status.replaceChildren('没能读取最新购买，输入仍保留。 ',retry);}
 }finally{delete f.dataset.refreshing;if(link.isConnected)link.removeAttribute('aria-busy');}
}
async function saveRefundPanel(f,o,id){
 if(f.dataset.saving||context.m36HistoryReceipt)return;
 if(f.dataset.refreshing){pop('正在读取可退金额，核对完再保存。');return;}
 const before=context,current=one('purchases',id),status=f.querySelector('[data-m36-panel-status]'),locked=[],session=userFlow.session;
 const active=()=>before===context&&f.isConnected&&session===userFlow.session;
 if(!current||baseRev(current)!==Number(f.dataset.rev)||userFlow.session.account?.role==='viewer')return pop('这笔购买已发生变化，请核对后重试。');
 status.hidden=true;
 try{
  const editing=f.dataset.key||'',key=editing||(f.dataset.intent??=uid());
  const prior=refundHistory(current).find(r=>r.key===editing);
  const amount=purchaseCents(o.refund),lineId=o.lineId==='order'?null:o.lineId;
  if(!amount||!isoDate(o.refundDate))throw Error('请输入大于零的退款金额和实际退款日期。');
  const option=refundBudget(current,prior).find(v=>v.id===lineId);
  if(!option||option.limit==null||amount>option.limit)throw Error('退款金额不能超过这笔购买或该物品剩余可退金额。');
  if(!editing)f.m36LastAttempt={id,key,revision:f.dataset.rev,values:refundHistoryInputs(f)};
  f.dataset.saving='yes';f.setAttribute('aria-busy','true');
  status.hidden=false;status.textContent='正在保存这笔退款，请稍等。';
  for(const field of f.elements)if('disabled' in field&&!field.disabled){locked.push(field);field.disabled=true;}
  const attempt={intent:editing?'edit':'new',amount,date:o.refundDate,reason:o.reason.trim(),lineId};
  const canReadBack=Number.isSafeInteger(current._rev)&&!current.demo;
  let row;
  try{row=await changePurchaseRefund(id,key,Number(f.dataset.rev),attempt,canReadBack?deadlineSignal(10000):undefined);}
  catch(err){
   if(!canReadBack||!active()||!(err instanceof TypeError||err.name==='TimeoutError'||err.status>=500||err.message==='没有收到有效退款确认。'))throw err;
   status.textContent='未收到回执，正在核对原退款记录…';
   const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   row=await refundReadback(current,key,attempt,active,captureScope).catch(()=>null);
   if(!row){if(active())status.textContent='暂时无法确认退款是否已记录。本页输入仍保留，请先核对退款历史。';return;}
  }
  if(!active())return;
  go(purchaseDetailURL(row.id,before.url,{refundId:refundEventId(row.id,key)}),{replace:true});pop(editing?'退款已更正':'退款已记录');
 }catch(err){
  if(before===context){
   status.hidden=false;
   status.textContent=err instanceof TypeError?'没收到保存确认。保留本页内容，重试不会重复记退款。':err.message;
   if(err.status===409){const link=document.createElement('a');link.textContent='重新读取这笔购买';link.href=before.url.pathname+before.url.search;link.dataset.m36Reload='refund';status.append(' ',link);}
  }
 }finally{
  delete f.dataset.saving;f.removeAttribute('aria-busy');
  for(const field of locked)field.disabled=false;
 }
}
function snapshotPriceForm(f){
 return new Map([...f.querySelectorAll('.m37-row')].map(el=>[el.dataset.m37Key,{
   rev:el.dataset.m37Rev,picked:el.querySelector('[data-m37-pick]')?.checked,amount:el.querySelector('[data-m37-amount]')?.value,
   date:el.querySelector('[data-m37-date]')?.value,gift:el.querySelector('[data-action=m37-gift]')?.getAttribute('aria-pressed')==='true'
  }]));
}
function restorePriceForm(now,snapshot){
 if(!now)return 0;
 let retained=0;
 for(const el of now.querySelectorAll('.m37-row')){
   const pick=el.querySelector('[data-m37-pick]'),previous=snapshot.get(el.dataset.m37Key);
   if(!pick)continue;
   if(!previous||el.dataset.m37Rev!==previous.rev){pick.checked=false;continue;}
   const amount=el.querySelector('[data-m37-amount]'),date=el.querySelector('[data-m37-date]'),gift=el.querySelector('[data-action=m37-gift]');
   pick.checked=!!previous.picked;
   if(amount){amount.value=previous.amount||'';amount.disabled=previous.gift;}
   if(date){date.value=previous.date||'';syncNativePeriod(date);}
   if(gift)gift.setAttribute('aria-pressed',String(previous.gift));
   if(previous.picked||previous.amount||previous.date||previous.gift)retained++;
  }
 return retained;
}
async function refreshPricePanel(link){
 const before=context,f=link.closest('form[data-form=m37]');
 if(!f||before.page?.id!=='M37'||f.dataset.saving||f.dataset.refreshing)return;
 const status=f.querySelector('[data-m37-status]'),active=()=>before===context&&f.isConnected;
 f.dataset.refreshing='yes';link.setAttribute('aria-busy','true');
 try{
  await refreshPriceBackfill(active,deadlineSignal(8000));if(!active())return;
  const snapshot=snapshotPriceForm(f);
  const changed=[...snapshot.values()].filter(x=>x.picked||x.amount||x.date||x.gift).length;
  render(false);
  const now=app.querySelector('form[data-form=m37]'),retained=restorePriceForm(now,snapshot);
  const fresh=now.querySelector('[data-m37-status]');fresh.hidden=false;
  fresh.textContent='已读取最新待补记录，未写入账本。保留 '+retained+' 条未变化的填写。'+(changed>retained?' 另有 '+(changed-retained)+' 条已变化，请重新核对。':'');
 }catch{
  if(active()){status.hidden=false;const retry=link.cloneNode(true);retry.removeAttribute('aria-busy');status.replaceChildren('无法读取最新待补记录，当前输入仍保留。 ',retry);}
 }finally{delete f.dataset.refreshing;if(link.isConnected)link.removeAttribute('aria-busy');}
}
async function saveM37(f){
 if(f.dataset.saving||userFlow.session.account?.role==='viewer')return;
 if(f.dataset.refreshing){pop('正在读取待补记录，核对完再保存。');return;}
 const before=context,session=userFlow.session,status=f.querySelector('[data-m37-status]'),locked=[];
 const active=()=>before===context&&session===userFlow.session;
 const report=(message,conflict=false)=>{
  status.hidden=false;status.textContent=message;
  if(conflict){const a=document.createElement('a');a.href=before.url.pathname+before.url.search;a.dataset.m36Reload='price';a.textContent='重新读取待补记录';status.append(' ',a);}
 };
 status.hidden=true;
 try{
  const rows=[];let missing=0;
  for(const el of f.querySelectorAll('.m37-row')){
   if(!el.querySelector('[data-m37-pick]')?.checked)continue;
   const gift=el.querySelector('[data-action=m37-gift]')?.getAttribute('aria-pressed')==='true';
   const money=el.querySelector('[data-m37-amount]'),fieldDate=el.querySelector('[data-m37-date]');
   let amount,date;const title=el.querySelector('h2').textContent;
   try{amount=gift||!money?null:purchaseCents(money.value);}
   catch(e){money.focus();throw Error(title+'：'+e.message);}
   if(fieldDate?.validity.badInput||fieldDate?.value&&!isoDate(fieldDate.value)){fieldDate.focus();throw Error(title+'：请核对购买日期。');}
   date=fieldDate?.value;
   if(!gift&&amount===null&&!date)continue;
   const {m37Kind:kind,m37Id:id,m37Rev:rev}=el.dataset;
   if(kind!=='purchases'&&!gift&&amount===null){money.focus();throw Error(title+'：新建购买需要实付金额或标记礼物。');}
   if(kind!=='purchases')missing++;
   rows.push({kind,id,rev:Number(rev),...(kind!=='purchases'?{confirmed:true}:{}),...(gift?{gift:true}:amount!==null?{amount}:{}),...(date?{date}:{})});
  }
  if(!rows.length)throw Error(f.hasAttribute('data-m37-date-only')?'请选择并填写至少一条实际购买日期。':'请选择并填写至少一条价格、礼物或实际购买日期。');
  if(rows.length>priceBatchLimit)throw Error('每次最多保存 '+priceBatchLimit+' 条，请减少所选项目。');
  const signature=JSON.stringify(rows);
  if(f.dataset.signature!==signature||!f.dataset.intent){
   if(missing&&!confirm('为 '+missing+' 件尚无购买记录的物品新建账目？已有购买只更新原记录。'))return;
   const intent=uid();
   f.dataset.signature=signature;f.dataset.intent=intent;
  }
  const snapshot=snapshotPriceForm(f);
  for(const row of rows)snapshot.delete(row.kind+':'+row.id);
  f.dataset.saving='yes';f.setAttribute('aria-busy','true');
  status.hidden=false;status.textContent='正在保存所选待补记录，请稍等。';
  for(const field of f.elements)if('disabled' in field&&!field.disabled){locked.push(field);field.disabled=true;}
  const out=await savePriceBackfill(f.dataset.intent,rows);
  if(!active())return;
  render(false);
  const now=app.querySelector('form[data-form=m37]'),retained=restorePriceForm(now,snapshot);
  const message=out.ids.length!==out.rows.length?'此前已处理，部分记录后来已移除，请核对账本。':'已保存 '+out.ids.length+' 条'+(out.created?'，新建 '+out.created+' 笔购买':'');
  if(retained&&now){const feedback=now.querySelector('[data-m37-status]');feedback.hidden=false;feedback.textContent=message+'。保留 '+retained+' 条未提交的选择或填写。';}
  pop(message);
 }catch(e){
  if(active())report(e.status===403?'登录账号、小屋或角色已变化，尚未保存。所填内容保留，请回到原小屋后再试。':e instanceof TypeError||e.name==='TimeoutError'?'没收到保存确认，所填内容已保留。原样重试不会重复建账。':e.message,e.status===409);
 }finally{
  delete f.dataset.saving;f.removeAttribute('aria-busy');
  for(const field of locked)field.disabled=false;
 }
}
const reportDates=o=>o.from&&o.to?(o.from>o.to?'日期待核对：开始晚于结束':o.from+' 至 '+o.to):o.from?'从 '+o.from+' 开始':o.to?'截至 '+o.to:'全部时间';
function reportScope(o){
 const dates=reportDates(o);
 const kind=o.format==='csv'?'CSV 报表，不含照片':o.assets==='media'?'ZIP 记录和照片':o.assets==='list'?'JSON 记录和图片清单，不含照片':'JSON 记录，不含照片';
 return dates+' · '+kind+((o.from||o.to)&&o.format!=='csv'&&['list','media'].includes(o.assets)?' · 只含所选记录关联的照片':'');
}
function reportDateIssue(f,o){
 for(const [key,name] of [['from','开始日期'],['to','结束日期']])
  if(f.elements[key]?.validity.badInput||o[key]&&!isoDate(o[key]))return {key,message:'请填写有效的'+name+'，例如 2026-06-01。'};
 if(o.from&&o.to&&o.from>o.to)return {key:'to',message:'结束日期不能早于开始日期。请修改其中一个日期。'};
 return null;
}
function updateReportScope(f){
 const scope=f.querySelector('[data-m45-scope]');if(!scope)return;
 const options=Object.fromEntries(new FormData(f)),dates=f.querySelector('[data-m45-dates]');
 for(const field of ['from','to']){
  const label=f.querySelector('[data-m45-date-text="'+field+'"]');
  if(label)label.textContent=readingDateText(options[field]);
 }
 const issue=reportDateIssue(f,options);
 if(dates)dates.textContent=issue?'请核对范围':reportDates(options);
 const includesOriginals=options.format==='json'&&options.assets==='media';
 scope.textContent=issue?issue.message:'当前选项：'+reportScope(options)+'。'+(includesOriginals?'原图可能保留拍摄地点等信息，分享前请核对。':'');
}
const exportScope=session=>JSON.stringify([session.account?.id,session.mode==='local'?null:session.account?.home]);
function reportDateError(f,issue=null){
 const line=f.querySelector('#m45-date-error');
 if(!line)return;
 for(const key of ['from','to']){
  f.elements[key]?.removeAttribute('aria-invalid');
  f.elements[key]?.removeAttribute('aria-describedby');
 }
 line.hidden=!issue;
 if(issue){
  line.textContent=issue.message;
  f.querySelector('.m45-export-range').open=true;updateReportScope(f);
  const field=f.elements[issue.key];
  field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby',line.id);field.focus();
 }
}
function paintRecentExport(form,{options,format,detailCount},restored=false){
 const last=app.querySelector('[data-m45-recent]'),repeat=app.querySelector('[data-action=m45-repeat]'),status=app.querySelector('[data-export-status]');
 if(last){
  last.querySelector('[data-m45-report-kind]').textContent=format==='zip'?'照片与记录 · ZIP':'家庭记录 · '+format.toUpperCase();
  last.querySelector('[data-m45-report-scope]').textContent=reportDates(options)+' · '+detailCount;
  last.hidden=false;
 }
 form.dataset.lastExport=JSON.stringify(options);
 if(repeat){
  repeat.hidden=false;
  repeat.textContent='按上次范围生成 '+format.toUpperCase()+' · '+reportDates(options);
  repeat.setAttribute('aria-label','使用当前记录按上次选项重新生成：'+reportScope(options));
 }
 if(restored&&status)status.textContent='本次会话中曾发起 '+format.toUpperCase()+' 下载。原文件请在浏览器下载记录中查看；重新生成使用当前记录。';
}
async function downloadReport(f,o){
 const status=document.querySelector('[data-export-status]'),repeat=document.querySelector('[data-action=m45-repeat]'),cancel=document.querySelector('[data-action=m45-cancel]');
 if(!f||!status||f.dataset.exportBusy)return;
 const session=userFlow.session,before=context,active=()=>before===context&&session===userFlow.session&&f.isConnected&&status.isConnected;
 const ctl=new AbortController(),signal=ctl.signal;f.reportLoad=ctl;
 let timedOut=false;
 const clock=setTimeout(()=>{if(!signal.aborted){timedOut=true;ctl.abort();}},25000);
 const checkActive=()=>{if(signal.aborted)throw signal.reason||new DOMException('已取消','AbortError');};
 const submit=f.querySelector('button[type=submit]'),label=submit?.textContent,wasDisabled=submit?.disabled;
 f.dataset.exportBusy='yes';f.setAttribute('aria-busy','true');if(repeat)repeat.disabled=true;if(cancel)cancel.hidden=false;
 if(submit){submit.disabled=true;submit.textContent='正在生成…';}
 status.classList.remove('ready');status.textContent='正在生成：'+reportScope(o)+'。'
 try{
  const query=new URLSearchParams(o);
  if(o.format==='csv')query.delete('assets');
  const r=await fetch('/api/export?'+query,{method:'POST',cache:'no-store',signal,headers:{'x-he-export-scope':exportScope(session)}});
  checkActive();
  if(!r.ok)throw Error((await r.json().catch(()=>null))?.error||'暂时不能导出，请重试');
  const blob=await r.blob();checkActive();if(!active())return;
  const url=URL.createObjectURL(blob),a=document.createElement('a'),format=o.format==='json'&&o.assets==='media'?'zip':o.format;
  a.href=url;a.download='小鲸成长屋-'+(format==='zip'?'照片与记录':'记录')+'-'+day()+'.'+format;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  const rawCount=r.headers.get('X-He-Desk-Records')||'',detailCount=/^\d+$/.test(rawCount)?rawCount+' 条记录':'未返回记录数';
  status.classList.add('ready');status.textContent='已发起 '+format.toUpperCase()+' 下载 · '+detailCount+'。请在浏览器的下载中查看。';
  const receipt={scope:exportScope(session),options:{...o},format,detailCount};
  recentReportBySession.set(session,receipt);
  paintRecentExport(f,receipt);
 }catch(e){if(active())status.textContent=timedOut?'生成超时，尚未发起下载，保留所选范围。':signal.aborted?'已取消本次下载，保留所选范围。':e.message+'。';}
 finally{
  clearTimeout(clock);delete f.dataset.exportBusy;delete f.reportLoad;f.removeAttribute('aria-busy');if(repeat)repeat.disabled=false;
  if(submit){submit.disabled=wasDisabled;submit.textContent=label;}
  if(cancel){if(cancel===document.activeElement){status.tabIndex=-1;status.focus({preventScroll:true});}cancel.hidden=true;}
 }
}
const sharedPreferenceFields=data=>Object.fromEntries([...data].filter(([k])=>k!=='displayScale'&&k!=='motion'));
function dateFilterIssue(f,values,startLabel,endLabel){
 const {from,to}=f.elements;
 for(const field of [from,to]){field.removeAttribute('aria-invalid');field.removeAttribute('aria-describedby');}
 if(from.validity.badInput||values.from&&!isoDate(values.from))return {field:from,message:'请填写有效的'+startLabel+'。'};
 if(to.validity.badInput||values.to&&!isoDate(values.to))return {field:to,message:'请填写有效的'+endLabel+'。'};
 if(values.from&&values.to&&values.from>values.to)return {field:to,message:endLabel+'不能早于'+startLabel+'。'};
 return null;
}
function flagDateFilter(issue,status){
 status.hidden=false;
 status.textContent=issue.message+'已保留原筛选。';
 issue.field.setAttribute('aria-invalid','true');
 issue.field.setAttribute('aria-describedby',status.id);
 issue.field.focus();
}
async function submitted(e){
 const f=e.target.closest('form[data-form]');if(!f)return;e.preventDefault();const data=new FormData(f),o=Object.fromEntries(data),id=f.dataset.id||null,m=f.dataset.form;
 if(m==='family-invite'&&userFlow.invitePending.has(inviteScope()))return;
 if(m==='preferences'&&f.m43HistoryReceipt||m==='weather'&&f.m18HistoryReceipt||m==='book'&&context.m23IntakeHistory||m==='garment'&&f.intakeCheck)return;
 if(m==='book-custody'&&context.m24CustodyHistory)return;
 if(m==='m53-notes'){
  const x=one('wishlist',id),before=context,session=userFlow.session;
  if(!x||before.page?.id!=='M53'||session.account?.role==='viewer'||baseRev(x)!==Number(f.dataset.revision)||f.dataset.saving)return;
  const input=f.elements.notes,button=f.querySelector('[type=submit]'),status=f.querySelector('[data-m53-note-status]'),notes=String(o.notes||'').trim().slice(0,400);
  const active=()=>context===before&&session===userFlow.session&&f.isConnected&&sheet.open;
  const report=value=>{status.hidden=false;status.textContent=value;};
  const finish=()=>{if(active()){sheet.close();render();pop('备注已保存');}};
  const snapshot=row=>JSON.stringify(Object.keys(row).filter(k=>k!=='_rev'&&k!=='notes').sort().map(k=>[k,row[k]]));
  let noLongerAvailable=false;
  f.dataset.saving='yes';f.setAttribute('aria-busy','true');input.readOnly=true;button.disabled=true;
  report('正在保存备注…');
  try{
   await save('wishlist',{...x,notes},{optimistic:true,signal:deadlineSignal(8000)});
   finish();
  }catch(e){
   if(!active())return;
   const uncertain=!e.status||e.status>=500;
   if(!uncertain&&e.status!==409){report(e.message||'未能保存备注。当前输入仍保留。');return;}
   report('正在核对同一条收藏，不会重复提交。');
   try{
    const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
    await refreshExactWishlistNote(id,active,captureScope);
    if(!active())return;
    const latest=one('wishlist',id);
    if(!latest){noLongerAvailable=true;report('这条收藏已不在清单，当前输入仍保留，可先复制备注。');return;}
    if(uncertain&&baseRev(latest)===baseRev(x)+1&&latest.notes===notes&&snapshot(latest)===snapshot(x)){finish();return;}
    f.dataset.revision=baseRev(latest);
    const retainedNotes=input.value;input.defaultValue=latest.notes||'';input.value=retainedNotes;
    report(baseRev(latest)!==baseRev(x)?'另一页已更新。当前输入仍保留。最新已保存的备注：'+(latest.notes||'无')+'。请核对后再保存。':'没有确认保存成功，当前输入仍保留。可核对后手动重试。');
   }catch{if(active())report('没有读到最新收藏，当前输入仍保留。请稍后核对后再试。');}
  }finally{
   delete f.dataset.saving;f.removeAttribute('aria-busy');input.readOnly=false;button.disabled=noLongerAvailable;
  }
  return;
 }
 if(m==='m48-restore'){
  if(context.page?.id!=='M48'||userFlow.session.account?.role==='viewer'||o.reviewed!=='on'||f.dataset.saving)return;
  const [kind,id]=f.dataset.id.split(':'),row=['garments','books'].includes(kind)&&list(kind,{archive:true}).find(x=>x.id===id);
  if(!row||baseRev(row)!==Number(f.dataset.revision))throw Error('记录已更新，请返回确认后再恢复。');
  if(kind==='garments'&&(!fitStates.includes(o.fit)||!careStates.includes(o.care))||kind==='books'&&(!bookInventoryStates.includes(o.inventoryStatus)||o.inventoryStatus==='借出'))throw Error('请选择当前的可用状态');
  const before=context,session=userFlow.session,status=f.querySelector('[data-m48-restore-status]');
  const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
  const active=()=>context===before&&session===userFlow.session&&f.isConnected&&sheet.open;
  const attempt={...row,archived:false,archiveReason:null,...(kind==='garments'?{fit:o.fit,care:o.care,fitCheckedAt:o.fit==='待复查'?null:day()}:{inventoryStatus:o.inventoryStatus})};
  delete attempt.archivedOn;
  const fields=[...f.elements].filter(e=>'disabled' in e&&!e.disabled);
  const report=text=>{status.hidden=false;status.textContent=text;};
  f.dataset.saving='yes';f.setAttribute('aria-busy','true');fields.forEach(e=>e.disabled=true);
  report('正在恢复原记录…');
  try{
   try{await save(kind,attempt,{optimistic:true,scoped:true,signal:deadlineSignal(8000)});}
   catch(e){
    if(!active()||e.status&&e.status<500)throw e;
    report('未收到回执，正在核对原记录，不会重复提交。');
    const confirmed=await archiveRestoreReadback(kind,attempt,active,captureScope).catch(()=>null);
    if(!confirmed){if(active())report('未能确认恢复，请先核对收藏箱和原物品。本次选择仍保留。');return;}
   }
   if(active()){sheet.close();render();pop('已恢复，账本与历史记录保留');}
  }catch(e){
   if(!active())return;
   if(e.status===409){
    try{
     if(kind==='garments')await refreshEditorRows(id,true,captureScope,active);
     else await refreshExactBooks([id],active,captureScope);
     if(active()){sheet.close();render();pop('收藏记录已变化，请核对最新状态后再试');}
    }catch{if(active())report('收藏记录已变化，暂未读到最新状态。请先返回核对，本次没有恢复。');}
   }else report(e.message||'未能恢复原记录。');
  }finally{
   delete f.dataset.saving;f.removeAttribute('aria-busy');fields.forEach(e=>e.disabled=false);
  }
  return;
 }
 if(m==='media-cleanup-review'){
  if(context.page?.id!=='M46'||context.m46CleanupPending)return;
  if(context.m46NeedsRefresh){pop('请先重新核对照片列表，没有再次提交。');void fetchMedia();return;}
  const ids=[...new Set(data.getAll('asset'))],photos=ids.map(id=>mediaRows?.find(x=>x.id===id));
  if(!ids.length||ids.length>12||photos.some(x=>!x))throw Error('请选择 1 至 12 张照片后查看清理范围');
  reviewPhotoCleanup(photos);
  return;
 }
 if(m==='media-cleanup-confirm'){
  if(context.page?.id!=='M46'||o.confirmed!=='on'||context.m46CleanupPending||context.m46NeedsRefresh)return;
  const before=context,session=userFlow.session,photos=JSON.parse(o.photos);
  before.m46CleanupPending=true;
  const submit=f.querySelector('[type=submit]'),line=document.createElement('p');
  line.setAttribute('role','status');line.textContent='正在提交，未确认前不会再次清理。';
  f.append(line);f.setAttribute('aria-busy','true');submit.disabled=true;
  const active=()=>before===context&&session===userFlow.session;
  const scope=JSON.stringify([session.account?.id,session.mode==='local'?null:session.account?.home]);
  const closeCurrent=()=>{if(f.isConnected&&sheet.open)sheet.close();};
  let result;
  try{
   try{result=await info('media/batch-remove',{photos},deadlineSignal(8000),{'x-he-cleanup-scope':scope});}
   catch(e){
    if(!active())return;
    if(e.status&&e.status<500){closeCurrent();await fetchMedia();if(active())pop(e.message);return;}
   }
   if(!active())return;
   line.textContent='正在核对照片列表，不会再次提交清理。';
   let rows;
   try{
    const response=await fetch('/api/media',{signal:deadlineSignal(4000),cache:'no-store',headers:{'x-he-cleanup-scope':scope}});
    if(!response.ok)throw Error('未能核对素材列表');
    rows=await response.json();
    if(!Array.isArray(rows))throw Error('未能核对素材列表');
   }catch{
    if(active()){
     closeCurrent();before.m46NeedsRefresh=true;
     const main=app.querySelector('main');
     main.querySelector('[data-media-error]')?.remove();
     const msg=result?'已收到清理确认，暂未刷新照片列表。':'未收到清理回执，暂无法核对照片列表；没有再次提交。';
     main.insertAdjacentHTML('afterbegin','<p data-media-error class="notice" role="status">'+tx(msg)+' '+control('重新核对照片','media-refresh','','tiny')+'</p>');
     main.querySelector('[data-media-error] button')?.focus();
    }
    return;
   }
   if(!active())return;
   const missing=photos.filter(p=>!rows.some(r=>r.id===p.id)).length;
   let recordsSynced=true;
   if(result||missing)try{await refreshCleanupRecords(scope,active);}catch{recordsSynced=false;}
   if(!active())return;
   closeCurrent();paintMedia(before,rows);
   const msg=result?'已清理 '+result.removed+' 张照片，关联记录保留':
    missing===photos.length?'所选照片已不在列表，未再次提交清理。':
    missing?'有 '+missing+' 张所选照片已不在列表，其余请重新核对。':'所选照片仍在列表，未再次提交清理。';
   pop(msg+(recordsSynced?'':' 关联记录暂未刷新，请重新加载。'));
  }finally{delete before.m46CleanupPending;f.removeAttribute('aria-busy');submit.disabled=false;line.remove();}
  return;
 }
 if(['m39-profile','m39-measure','m39-measure-revise'].includes(m)){
  if(f.dataset.saving||f.m39HistoryReceipt)return;
  if(context.m39Saving){pop('正在保存宝宝资料或测量，请等结果。');return;}
  const newMeasurement=m==='m39-profile'?app.querySelector('#m39-add form[data-form=m39-measure]'):null;
  if(newMeasurement?.m39Receipt||newMeasurement?.m39HistoryReceipt){pop('请先核对上次的测量保存结果。');return;}
  const birth=f.elements.birth;
  if(m==='m39-profile'&&birth?.type==='text'&&!setupBirthIsValid(birth.value)){
   birth.setAttribute('aria-invalid','true');
   f.querySelector('[data-m39-birth-help]').textContent='请输入有效的出生月份，不能晚于当前月份。';
   birth.focus();return;
  }
  const target=context,correction=m==='m39-measure-revise',measurement=m!=='m39-profile',locked=[];
  // Unsupported preview origins must fail before taking the input lock.
  if(measurement&&!correction&&!f.dataset.intent){
   try{f.dataset.intent=uid();}
   catch(error){pop(error.message);return;}
  }
  target.m39Saving=f;
  f.dataset.saving='yes';f.setAttribute('aria-busy','true');
  const pending=document.createElement('p');pending.className='m39-save-state';pending.setAttribute('role','status');pending.textContent=measurement?'正在保存测量，请稍等。':'正在保存资料，请稍等。';f.append(pending);
  for(const field of f.elements)if('disabled' in field&&!field.disabled){locked.push(field);field.disabled=true;}
  const session=userFlow.session,before=childProfile(state.settings);
  const active=()=>context===target&&userFlow.session===session&&childProfile(state.settings).id===before.id;
  const scope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home,before.id]);
  const payload={...o,action:correction?'measurement-revise':measurement?'measurement':'profile',childId:f.dataset.child,revision:Number(f.dataset.revision),...(measurement?{measurementId:f.dataset.intent}:{})};
  const historyAttempt=measurement&&!correction&&measurementInput(payload);
  if(historyAttempt)f.m39HistoryDraft={scope,childId:before.id,revision:before.revision,attempt:historyAttempt,appearance:m39ProfileAppearance(before)};
  const report=message=>{if(context!==target)return;const line=f.querySelector('[data-m39-revise-status]');if(line)line.textContent=message;pop(message);};
  try{
   let recovered;
   if(f.m39ProfileReceipt){
    const receipt=f.m39ProfileReceipt;
    if(receipt.scope!==scope)throw Error('小屋或宝宝已变化，没有再次提交。');
    const checked=await profileReadback(receipt,active);
    delete f.m39ProfileReceipt;
    if(checked&&JSON.stringify(profilePatch(payload))!==JSON.stringify(receipt.fields)){
     report('上次填写的资料已保存，后来改的内容没有提交。请重新打开宝宝资料后核对。');return;
    }
    recovered=checked;
   }
   if(f.m39Receipt){
    if(f.m39Receipt.scope!==scope)throw Error('小屋或宝宝已变化，没有重新提交。');
    const receipt=f.m39Receipt;
    recovered=await measurementReadback(receipt,active,()=>JSON.stringify(measurementInput(payload))===JSON.stringify(receipt.attempt));
    delete f.m39Receipt;
   }
   if(!recovered){
    try{
     const household=householdReadScope(session),records=state.list,prior=records.settings;
     const r=await fetch('/api/records/child/profile',{method:'POST',signal:deadlineSignal(8000),headers:{'content-type':'application/json',...(household?{'x-he-record-scope':household}:{})},body:JSON.stringify(payload)});
     const result=await r.json();
     if(!r.ok){if(r.status===422&&!correction)delete f.dataset.intent;throw Object.assign(Error(result.error||'未能保存'),{status:r.status});}
     if(!active())return;
     const same=(x,y)=>JSON.stringify(x)===JSON.stringify(y);
     const attempt=measurement?measurementInput(payload):profilePatch(payload);
     const valid=result?.id===before.id&&Array.isArray(result.history)&&attempt&&
      (measurement?same(result.history.find(row=>row.id===attempt.id),attempt)&&
       (result.revision===before.revision+1||result.revision===before.revision&&same(before.history.find(row=>row.id===attempt.id),attempt)):
       result.revision===before.revision+1&&Object.entries(attempt).every(([key,v])=>result[key]===v));
     if(!valid)throw Error('暂未核对到宝宝资料。');
     if(!applyChildSaveReceipt({records,prior,scope,result})){
      report('已保存，但本页资料已刷新。请重新打开宝宝资料后核对。');return;
     }
    }catch(error){
     const attempt=measurement&&measurementInput(payload);
     if(!active())return;
     if(payload.revision!==before.revision||error.status&&error.status<500)throw error;
     if(!measurement){
      const fields=profilePatch(payload);
      if(!fields)throw error;
      f.m39ProfileReceipt={scope,before,fields};
      recovered=await profileReadback(f.m39ProfileReceipt,active);
      delete f.m39ProfileReceipt;
      if(!recovered){report('宝宝资料尚未更新。输入仍保留，可手动重试。');return;}
     }else{
      if(!attempt)throw error;
      f.m39Receipt={scope,before,attempt};
      recovered=await measurementReadback(f.m39Receipt,active);
      if(!recovered){report('原测量未收到本次更新。输入仍保留，可手动重试。');return;}
      delete f.m39Receipt;
     }
    }
   }
   if(context!==target)return;
   const currentSession=userFlow.session;
   const sameScope=scope===JSON.stringify([currentSession.mode,currentSession.account?.id,currentSession.mode==='local'?null:currentSession.account?.home,childProfile(state.settings).id]);
   const pendingMeasurement=correction?app.querySelector('#m39-add form[data-form=m39-measure]'):newMeasurement;
   const measurementFields=['date',...measurementKeys].map(key=>pendingMeasurement?.elements[key]).filter(Boolean);
   const measurementDraft=sameScope&&pendingMeasurement?.dataset.child===before.id&&!pendingMeasurement.dataset.saving&&!pendingMeasurement.m39Receipt
    &&measurementFields.some(field=>field.value!==field.defaultValue)
    ?measurementFields.map(field=>[field.name,field.value]):[];
   if(!measurement&&!measurementDraft.length)go('/settings');
   else{
    // Read unsaved sibling fields immediately before repainting; do not replay untouched old profile data.
    const sibling=measurement?document.getElementById('m39-profile'):null,focused=sibling?.contains(document.activeElement)?document.activeElement:null;
    const dirty=sibling?[...sibling.elements].filter(field=>{
     if(!field.name||!('value'in field)||field.disabled)return false;
     const original=field.tagName==='SELECT'?Array.from(field.options).find(o=>o.defaultSelected)?.value??field.options[0]?.value:field.defaultValue;
     return field.value!==original;
    }).map(field=>[field.name,field.value]):[];
    const wasExpanded=measurementDraft.length&&pendingMeasurement.closest('details').open;
    const focusName=focused?.name,start=focused?.selectionStart,end=focused?.selectionEnd;
    render(!focusName&&!(correction&&sameScope)&&!measurementDraft.length);
    if(measurementDraft.length){
     const nextMeasurement=document.querySelector('#m39-add form[data-form=m39-measure]');
     if(nextMeasurement?.dataset.child===before.id){
      for(const [key,value] of measurementDraft){
       nextMeasurement.elements[key].value=value;
       syncM39TemporalField(nextMeasurement.elements[key]);
      }
      if(pendingMeasurement.dataset.intent)nextMeasurement.dataset.intent=pendingMeasurement.dataset.intent;
      nextMeasurement.closest('details').open=wasExpanded;
     }
    }
    const newForm=document.getElementById('m39-profile');
    if(newForm&&sibling&&newForm.dataset.child===sibling.dataset.child){
     for(const [key,value] of dirty)if(newForm.elements[key]){
      newForm.elements[key].value=value;
      syncM39TemporalField(newForm.elements[key]);
     }
     const focus=focusName&&newForm.elements[focusName];
     if(focus){focus.focus({preventScroll:true});if(typeof start==='number')focus.setSelectionRange(start,end);}
    }
    const history=document.getElementById('m39-history');
    if(history&&measurement){
     history.open=true;
     if(correction&&sameScope&&!focusName){
      const edited=[...history.querySelectorAll('[data-action=m39-revise]')].find(button=>button.dataset.value===payload.measurementId);
      if(edited){edited.focus({preventScroll:true});edited.scrollIntoView({block:'nearest'});}
     }
    }
   }
   pop(correction?'测量已更正':measurement?'测量已保存':measurementDraft.length?'宝宝资料已保存。测量输入已保留，尚未提交。':recovered?'已核对宝宝资料':'资料已保存');
  }catch(error){report((error.status?error.message+'。本页输入保留。':error.message)||'未能保存，当前输入仍保留。');}
  finally{
   if(target.m39Saving===f)delete target.m39Saving;
   delete f.dataset.saving;f.removeAttribute('aria-busy');pending.remove();
   for(const field of locked)field.disabled=false;
  }
  return;
 }
 if(m==='m37'){await saveM37(f);return;}
 if(m==='purchase'){await savePurchaseEditor(f,o,id);return;}
 if(m==='refund'){if(context.m36RefundDelete||context.m36Delete){pop('请先核对正在处理的删除。');return;}await saveRefundPanel(f,o,id);return;}
 if(m==='observation'){await saveObservation(f);return;}
 if(m==='outfit'){await saveOutfitEdit(f,e.submitter?.value||'save');return;}
 if(m==='wear'&&(context.wearDeleting||context.wearDeleteCheck||context.wearDeleteChanged))return;
 if(['garment','wear','weather','book','reading'].includes(m)&&f.dataset.saving)return;
 if(['garment','wear','weather','book','reading'].includes(m))f.dataset.saving='yes';
 if(m==='spending-period'){
  const u=new URL(location.href),prior=ledgerQuery(u.searchParams,day()),period=o.period;
  if(!['month','year','all'].includes(period)||period==='month'&&!validMonth(o.month)||period==='year'&&!validYear(o.year))throw Error('请选择有效的账本月份或年份');
  u.searchParams.set('period',period);u.searchParams.set('month',validMonth(o.month)?o.month:prior.month);
  u.searchParams.set('year',validYear(o.year)?o.year:prior.year);go(u.pathname+u.search);return;
 }
 if(m==='reading-filter'){
  const status=f.querySelector('[data-m29-date-error]');
  if(status){
   const issue=dateFilterIssue(f,o,'开始日期','结束日期');
   if(issue){flagDateFilter(issue,status);return;}
   status.hidden=true;
  }
  const p=new URLSearchParams(context.url.search);
  if(Object.hasOwn(o,'readingScope')){
   const [kind,key]=o.readingScope.split('~');
   const bookId=kind==='bookId'?key||'':'',editionId=kind==='editionId'?key||'':'';
   if(bookId===(p.get('bookId')||'')&&editionId===(p.get('editionId')||'')){
    // Applying the already selected scope should not drop the route back to the originating book.
    const details=f.closest('details');if(details)details.open=false;
    return;
   }
   for(const k of ['bookId','editionId','returnTo','archiveScope'])p.delete(k);
   if(bookId)p.set('bookId',bookId);if(editionId)p.set('editionId',editionId);
  }
  for(const k of ['from','to','reaction','caregiver'])if(Object.hasOwn(o,k))o[k]?p.set(k,o[k]):p.delete(k);
  go('/reading-logs'+(p.size?'?'+p:''));return;
 }
 if(m==='m34-search'){
  const current=transactionQuery(context.url.searchParams);go(transactionPath({...current,q:o.q.trim().slice(0,140)}),{replace:true});return;
 }
 if(m==='m34-dates'){
  const status=f.querySelector('[data-m34-date-status]'),current=transactionQuery(context.url.searchParams);
  if(e.submitter?.value==='month'){
   if(!validMonth(o.month)){status.textContent='请选择月份。';return;}
   const dates=transactionQuery(new URLSearchParams({period:'month',month:o.month}));
   go(transactionPath({...current,from:dates.from,to:dates.to}));return;
  }
  const issue=dateFilterIssue(f,o,'起始日','截止日');
  if(issue){flagDateFilter(issue,status);return;}
  const dates=transactionQuery(new URLSearchParams({from:o.from,to:o.to}));
  go(transactionPath({...current,from:dates.from,to:dates.to}));return;
 }
 if(m==='growth-month'){const u=new URL(location.href);o.month?u.searchParams.set('month',o.month):u.searchParams.delete('month');go(timelinePath(u.searchParams));return;}
 if(m==='m08-find'){
  if(context.page?.id==='M08'){
   const p=context.url.searchParams,q=String(o.q||'').trim().slice(0,140);
   go(wardrobeURL('/wardrobe',p,{q,...(q===String(p.get('q')||'').trim()?{}:{page:''})}));
  }
  return;
 }
 if(m==='book-check'){
  const scope=context,status=app.querySelector('[data-m26-sync]'),results=app.querySelector('[data-m26-results]'),button=f.querySelector('button[type=submit]');
  if(button.disabled)return;
  const u=new URL(scope.url);u.searchParams.delete('isbn');u.searchParams.delete('candidateId');
  const text=String(o.q||'').trim().slice(0,140);
  if(text)u.searchParams.set('q',text);else u.searchParams.delete('q');
  button.disabled=true;status.hidden=false;status.textContent='正在核对当前藏书…';results.hidden=true;
  const active=()=>context===scope&&f.isConnected;
  try{
   await refreshBookCheck(active);if(!active())return;
   if(f.elements.q.value.trim()!==text){status.textContent='已保留新输入，请再点查重。';return;}
   go(u.pathname+u.search,{replace:true});
  }
  catch{if(context===scope)status.textContent='暂时无法核对藏书。搜索已保留，请重试；不能判断是否重复。';}
  finally{if(button.isConnected)button.disabled=false;}
  return;
 }
 if(m==='search'){let u=new URL(location.href);if(context.page?.id==='M22')u.searchParams.delete('pick');if(['/books','/bookshelf','/wardrobe/items'].includes(u.pathname))u.searchParams.delete('page');o.q.trim()?u.searchParams.set('q',o.q.trim()):u.searchParams.delete('q');go(u.pathname+u.search,{replace:true});return;}
 if(m==='export-records'){
  if(f.dataset.exportBusy)return;
  const issue=reportDateIssue(f,o);if(issue){reportDateError(f,issue);return;}
  reportDateError(f);await downloadReport(f,o);return;
 }
 const button=m==='catalog-lookup'?e.submitter||f.querySelector('[type=submit]'):m==='book'?e.submitter||f.querySelector('.m23-submit'):m==='garment'?e.submitter||f.querySelector('.m11-confirm'):['garment-batch','set-member'].includes(m)?null:(f.querySelector('button[type=submit]')||f.querySelector('button'));if(button)button.disabled=true;
 try{
  if(m==='garment'){await saveEditor(f,o,e.submitter?.value||'confirm');return;}
  if(m==='model-prepare'){
   const x=await info('models/'+encodeURIComponent(id)+'/prepare',o);
   go('/wardrobe/items/'+encodeURIComponent(id)+'/model?mode=review&versionId='+encodeURIComponent(x.id));return;
  }
  if(m==='model-activate'){
   const scope=context,anchor=document.querySelector('#tryon-stage');
   if(!stage||!JSON.parse(anchor?.dataset.mounted||'[]').some(x=>x.version===o.version))throw Error('请先加载并检查这个 3D 版本');
   await info('models/'+encodeURIComponent(id)+'/activate',{version:o.version,reviewed:o.reviewed==='on',expected:mediaRows.active});
   await reloadFamily();
   if(context===scope){go('/wardrobe/items/'+encodeURIComponent(id)+'/model?mode=view&versionId='+encodeURIComponent(o.version),{replace:true});pop('已启用，试穿将使用此版本');}
   return;
  }
  if(m==='family-login'){
   if(f.dataset.verifying)return;
   const scope=context,address=loginAddress(o.email),item=loginState(address);
   if(item.pending)return;
   f.dataset.verifying='yes';f.elements.email.readOnly=true;delete item.error;delete item.verifyError;updateCode();
   let verified=false,sessionChecked=false,receiptMissing=false;
   try{
    try{await familyRequest('verify',{email:address,code:o.code},deadlineSignal(10000));}
    catch(error){
     if(error.status&&error.status<500)throw error;
     if(scope!==context)return;
     receiptMissing=true;
     // A dropped response can still have set the cookie. Check this address without resending the code.
     const current=await familyRequest('session',undefined,deadlineSignal(8000)).catch(()=>null);
     if(scope!==context)return;
     if(current?.mode!=='mail'||typeof current.account?.email!=='string'||loginAddress(current.account.email)!==address)throw error;
     userFlow.session=current;sessionChecked=true;
    }
    verified=true;
    userFlow.address='';userFlow.consent=false;userFlow.loginCodes.clear();userFlow.setupEdits={};
    if(sessionChecked)await init(!!userFlow.session.account?.home,deadlineSignal(11000),householdReadScope(userFlow.session));
    else await reloadFamily(deadlineSignal(11000));
    if(scope===context)go(loginDestination(routes,o.returnTo),{replace:true});else render();
   }catch(e){
    if(verified){
     if(scope===context){
      startupFallback('offline');
      const status=document.createElement('p');
      status.className='family-soft';
      status.setAttribute('role','status');
      status.textContent='验证码已验证，暂时没能载入小屋资料。重新加载只会读取资料。';
      app.querySelector('main').prepend(status);
     }
    }else{
     item.error=receiptMissing?'未收到验证确认。请重试；如果验证码已失效，可重新获取。':e.status?e.message:'暂时无法验证，请检查网络后重试';
     item.verifyError=!receiptMissing&&!!e.status;
    }
   }finally{
    delete f.dataset.verifying;f.elements.email.readOnly=false;updateCode();
   }
   return;
  }
  if(m==='family-setup'){await saveStep(f,({family:'child',child:'preferences',preferences:'done'})[o.step]);return;}
  if(m==='family-invite'){
   const before=context,session=userFlow.session,scope=inviteScope(session);
   if(!scope||userFlow.invitePending.has(scope))return;
   const active=()=>before===context&&session===userFlow.session&&inviteScope()===scope&&f.isConnected;
   const status=f.querySelector('[data-m41-invite-progress]'),resume=pauseSubmittedInputs(f);
   userFlow.invitePending.add(scope);
   const known=new Set((userFlow.page?.invites||[]).map(x=>x.id));
   const headers={'x-he-invite-scope':scope};
   clearInviteShare();app.querySelector('.m41-share-result')?.remove();
   status.hidden=false;status.textContent='正在生成邀请链接，请稍等。';
   let generated;
   try{
    const x=await familyRequest('new-invite',o,deadlineSignal(10000),headers);
    if(!active())return;
    generated=x;
   }catch(error){
    if(!active())return;
    if(error.status&&error.status<500){status.textContent=error.message;return;}
    status.textContent='未收到邀请链接，正在核对待接受列表，不会重新生成。';
    const fresh=await familyRequest('members',undefined,deadlineSignal(8000),headers).catch(()=>null);
    if(!active())return;
    if(fresh?.role==='admin'&&Array.isArray(fresh.invites)&&userFlow.page){
     userFlow.page={...userFlow.page,invites:fresh.invites};
     const panel=app.querySelector('[data-m41-invites]');if(panel)panel.innerHTML=familyInviteRows(fresh.invites);
     status.textContent=fresh.invites.some(x=>!known.has(x.id))?
      '列表已更新。这次未收到可复制的链接，请先核对待接受邀请。':
      '未看到新增的待接受邀请。表单仍保留，没有重新生成。';
    }else status.textContent='暂未确认是否生成。请先核对待接受邀请，没有自动重发。';
   }finally{
    userFlow.invitePending.delete(scope);resume();
    // A return to the same house while the old request was pending may have rendered a disabled replacement.
    if(!active()&&context.page?.id==='M41'&&inviteScope()===scope&&app.querySelector('[data-form=family-invite][aria-busy=true]'))render(false);
   }
   if(generated&&active()){
    userFlow.inviteId=generated.id;userFlow.inviteLink=new URL(generated.path,location.origin).href;userFlow.inviteExpires=generated.expires;render();
   }
   return;
  }
  if(m==='family-role'){
   const scope=inviteScope(),page=context,expectedRole=f.dataset.expectedRole,button=f.querySelector('[type=submit]'),status=f.querySelector('[data-m41-role-status]');
   if(!scope||page.page?.id!=='M41'||f.dataset.saving||f.dataset.blocked||!['admin','editor','viewer'].includes(expectedRole))return;
   if(o.role===expectedRole){sheet.close();return;}
   if(o.role==='remove'&&!confirm('移除后，此家长将立即失去对小屋的访问权限。继续？'))return;
   const active=()=>page===context&&f.isConnected&&sheet.open;
   const report=text=>{if(active()){status.hidden=false;status.textContent=text;}};
   f.dataset.saving='yes';
   const resume=pauseSubmittedInputs(f);
   let saved=false,blocked=false;
   try{
    await familyRequest('member',{role:o.role,id,expectedRole},deadlineSignal(12000),{'x-he-invite-scope':scope});
    saved=true;
    if(active()){await reloadFamily(deadlineSignal(11000));if(active()){render();pop('成员权限已更新');}}
   }catch(err){
    if(!active())return;
    if(saved){blocked=true;report('角色已保存，成员列表暂未刷新。请重新读取成员。');}
    else if(err.status===409){render();pop(err.message);}
    else if(!err.status||err.status>=500){blocked=true;report('没有收到确认。没有自动重试，请重新读取成员核对。');}
    else report(err.message);
   }finally{
    resume();delete f.dataset.saving;
    if(blocked&&button.isConnected){f.dataset.blocked='yes';button.disabled=true;f.querySelector('[data-action=m41-reload-members]').hidden=false;}
   }
   return;
  }
  if(m==='family-paste'){
   let u;try{u=new URL(o.url,location.origin);}catch{throw Error('请粘贴有效的家庭邀请链接');}
   if(u.origin!==location.origin||!/^\/invite\/[\w-]{43}$/.test(u.pathname))throw Error('请粘贴属于当前小屋服务的邀请链接');
   go(u.pathname);return;
  }
  if(m==='family-rename'){
   const page=context,session=userFlow.session,old=session.account,name=String(o.name||'').trim();
   if(page.page?.id!=='M41'||!old?.home||old.role!=='admin'||f.dataset.saving)return;
   if(!name)throw Error('请填写小屋名称');
   const active=()=>context===page&&session===userFlow.session&&f.isConnected;
   const status=f.querySelector('[data-m41-rename-status]');
   const report=message=>{if(active()&&status){status.hidden=false;status.textContent=message;}};
   f.dataset.saving='yes';
   const resume=pauseSubmittedInputs(f);
   try{
    report('正在保存小屋名称，请稍等。');
    let written=false;
    try{await familyRequest('rename',{name},deadlineSignal(9000),householdActionHeaders());written=true;}
    catch(error){if(error.status&&error.status<500)throw error;}
    if(!active())return;
    const next=await familyRequest('session',undefined,deadlineSignal(5500)).catch(()=>null);
    if(!active())return;
    const same=next?.mode===session.mode&&next.account?.id===old.id&&next.account.home===old.home&&next.account.role===old.role;
    if(same&&next.account.name===name&&await refreshHouseholdLabel(name,active,deadlineSignal(5500)).catch(()=>false)&&active()){
     userFlow.session=next;render();pop('小屋名称已保存');return;
    }
    report(written?'名称已提交，暂时无法核对当前显示。输入仍保留，请先重新打开家庭成员页核对。':'没收到保存确认。输入仍保留，不会自动再提交。');
   }catch(error){report(error.message);}
   finally{resume();delete f.dataset.saving;}
   return;
  }
  if(m==='family-security'){
   if(o.operation==='change-email'){
    const page=context,session=userFlow.session,old=session.account,target=loginAddress(o.email||'');
    if(page.page?.id!=='M49'||session.mode!=='mail'||!old?.id||!target||f.dataset.saving||f.dataset.blocked)return;
    const active=()=>context===page&&session===userFlow.session&&f.isConnected&&sheet.open;
    const status=f.querySelector('[data-m49-email-status]'),retry=f.querySelector('[data-m49-email-reload]');
    const report=(message)=>{if(active()){status.hidden=false;status.textContent=message;}};
    const pause=pauseSubmittedInputs(f);f.dataset.saving='yes';
    let written=false,blocked=false;
    try{
     report('正在更换并核对登录邮箱，请稍等。');
     try{await familyRequest('change-email',o,deadlineSignal(12000),accountContextHeaders(f.dataset.account));written=true;}
     catch(err){if(err.status&&err.status<500)throw err;}
     if(!active())return;
     const fresh=await familyRequest('session',undefined,deadlineSignal(8000)).catch(()=>null);
     if(!active())return;
     const same=fresh?.mode===session.mode&&fresh.account?.id===old.id&&fresh.account.home===old.home;
     if(same&&fresh.account.email===target){
      userFlow.session=fresh;render();pop('登录邮箱已更换');return;
     }
     if(same&&!written&&fresh.account.email===old.email){blocked=true;report('目前仍显示原邮箱。没有自动重试，请重新读取账号核对。');return;}
     blocked=true;report(written?'邮箱已更换，暂未读取到新账号状态。请重新读取。':'没有收到确认。没有自动重试，请重新读取账号核对。');
    }catch(err){report(err.message);}
    finally{
     pause();delete f.dataset.saving;
     if(blocked&&f.isConnected){f.dataset.blocked='yes';f.querySelector('[type=submit]').disabled=true;retry.hidden=false;}
    }
    return;
   }
   if(o.operation!=='delete-account'||!confirm('确定注销本站的本人账号？'))return;
   await familyRequest('delete-account',o,undefined,accountContextHeaders(f.dataset.account));await reloadFamily();
   go('/auth/login',{replace:true});pop('本人账号已注销');return;
  }
  if(m==='family-nickname'){
   const page=context,session=userFlow.session,old=session.account,target=String(o.nickname||'').trim();
   if(page.page?.id!=='M49'||session.mode!=='mail'||!old?.id||old.id!==f.dataset.account||f.dataset.saving)return;
   if(!target)throw Error('请填写家长昵称');
   const status=f.querySelector('[data-m49-nickname-status]');
   const active=()=>page===context&&session===userFlow.session&&f.isConnected;
   const report=message=>{if(active()&&status){status.hidden=false;status.textContent=message;}};
   f.dataset.saving='yes';
   const resume=pauseSubmittedInputs(f);
   try{
    report('正在保存家长昵称，请稍等。');
    let written=false;
    try{
     await familyRequest('nickname',{nickname:target},deadlineSignal(9000),accountContextHeaders(old.id));
     written=true;
    }catch(error){if(error.status&&error.status<500)throw error;}
    if(!active())return;
    const next=await familyRequest('session',undefined,deadlineSignal(5500)).catch(()=>null);
    if(!active())return;
    if(next?.mode===session.mode&&next.account?.id===old.id&&next.account.home===old.home&&next.account.nickname===target){
     userFlow.session=next;render();pop('昵称已保存');return;
    }
    report(written?'昵称已提交，暂时无法核对当前显示。输入仍保留，请先重新打开账号页核对。':'没收到保存确认。输入仍保留，不会自动再保存。');
   }catch(error){report(error.message);}
   finally{resume();delete f.dataset.saving;}
   return;
  }
  if(m==='book-filters'){
  go(booksURL('/books',context.url.searchParams,{theme:o.theme,format:o.format,inventoryStatus:o.inventoryStatus,sort:o.sort==='latest'?'':o.sort,page:''}));return;
 }
 if(m==='book-batch'){
  if(f.dataset.busy||userFlow.session.account?.role==='viewer')return;
  const scope=context,session=userFlow.session,chosen=[...f.querySelectorAll('[name=selectedBook]:checked:enabled')],op=o.bookOperation;
  if(!chosen.length)throw Error('请先选择图书');
  if(!['read','unread','store','home','archive'].includes(op))throw Error('请选择有效操作');
  if(op==='archive'&&!confirm('归档所选图书？借出的副本会保留，套装归档不影响关联单册或历史。'))return;
  f.dataset.busy='yes';for(const ctl of f.elements)ctl.disabled=true;
  const active=()=>context===scope&&userFlow.session===session&&f.isConnected;
  const deadline=deadlineSignal(10000);
  const updates=await Promise.allSettled(chosen.map(async el=>{
   const book=one('books',el.value),issue=bookBatchIssue(book,op);
   if(issue)throw Object.assign(Error(issue),{status:422});
   const patch=op==='archive'?{archived:true}:bookStates(book,op==='read'?{readingStatus:'常读'}:op==='unread'?{readingStatus:'未读'}:{inventoryStatus:op==='store'?'暂收起':'在家'});
   return save('books',{...book,...patch,_rev:Number(el.dataset.rev)},{optimistic:true,signal:deadline});
  }));
  if(!active())return;
  const failures=updates.flatMap((r,i)=>r.status==='rejected'?[{i,id:chosen[i].value,name:chosen[i].getAttribute('aria-label').slice(3),reason:r.reason}]:[]);
  let refreshed=false;
  if(failures.length)try{
   const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
   await refreshExactBooks(failures.map(x=>x.id),active,captureScope);refreshed=true;
  }catch{}
  if(!active())return;
  render();
  if(!failures.length){pop('已更新 '+chosen.length+' 项图书');return;}
  const next=app.querySelector('[data-form=book-batch]');
  const conflicts=new Set(failures.filter(x=>[409,412].includes(x.reason?.status)&&!bookBatchIssue(one('books',x.id),op)).map(x=>x.id));
  if(next&&refreshed){
   next.elements.bookOperation.value=op;
   for(const input of next.querySelectorAll('[name=selectedBook]:enabled'))input.checked=conflicts.has(input.value);
   updateBookSelection(next);
  }
  const retry=next?.querySelectorAll('[name=selectedBook]:checked:enabled').length||0;
  modal('图书批量操作结果',`<p>成功 ${chosen.length-failures.length} 项，${failures.length} 本未更新或待核对。</p><ol>${failures.map(x=>{
   const status=x.reason?.status;
   const message=!status||status>=500?'未收到保存确认，请核对当前状态再决定是否重试。':x.reason.message;
   return '<li>已选第 '+(x.i+1)+' 项 · '+tx(x.name)+'：'+tx(message)+'</li>';
  }).join('')}</ol><p>${retry?'只勾选当前页需复查的 '+retry+' 项，核对后再应用。':refreshed?'已刷新，未自动重试。请核对后选择。':'无法刷新，请重新打开列表核对。'}</p>`);
  return;
 }
 if(m==='book-custody'){
  const scope=context,book=one('books',id),action=o.action;
  if(scope.m24CustodyHistory)return;
  if(scope.page?.id!=='M24'||scope.id!==id||!book||book.format==='set'||custodyPending===scope||userFlow.session.account?.role==='viewer')return;
  const stock=bookInventory(book);
  if(!['loan','return'].includes(action)||(action==='return')!==(stock==='借出'))throw Error('库存状态已变化，请刷新图书');
  const loanNote=String(o.loanNote||'').trim().slice(0,240);
  const custody=action==='loan'?{loanNote,loanedAt:day(),returnNote:''}:{returnNote:loanNote,returnedAt:day()};
  const patch={...bookStates(book,{inventoryStatus:action==='loan'?'借出':'在家'}),...custody};
  const session=userFlow.session,active=()=>context===scope&&session===userFlow.session&&f.isConnected;
  const expected=Number(o.expected),canReadBack=!book.demo&&expected===book._rev&&Number.isSafeInteger(expected);
  if(canReadBack)scope.m24CustodyDraft={id,note:loanNote,revision:expected,patch};
  custodyPending=scope;const resume=pauseSubmittedInputs(f);
  try{
   let saved;
   try{saved=await save('books',{...book,...patch,_rev:expected},{optimistic:true,signal:canReadBack?deadlineSignal(10000):undefined});}
   catch(e){
    if(!canReadBack||!active()||(e.status&&e.status<500))throw e;
    pop('未收到回执，正在核对这册图书，不会重复提交。');
    const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
    saved=await bookCustodyReadback(book,patch,active,captureScope).catch(()=>null);
    if(!saved){if(active())pop('未能确认借阅状态。备注仍保留，请核对这册图书。');return;}
   }
   if(active()){render();showCustodyUndo(book,saved,Object.keys(patch),action);}
  }catch(e){if(active())pop(e.message+'。备注仍保留。');}
  finally{resume();if(custodyPending===scope)custodyPending=null;}
  return;
 }
 if(m==='garment-filter'){
   const q=new URL(context.url);q.searchParams.delete('page');for(const k of garmentFilters)if(k in o){o[k]?q.searchParams.set(k,o[k]):q.searchParams.delete(k);}
   go(q.pathname+q.search);return;
  }
  if(m==='garment-batch'){
   if(f.dataset.busy||userFlow.session.account?.role==='viewer')return;
   const ids=[...new Set(data.getAll('selected'))];if(!ids.length)throw Error('请先选衣物');
   const op=e.submitter?.value||o.operation;if(![...careStates,'fit','archive'].includes(op))throw Error('请选择洗护操作');
   if(op==='archive'&&!confirm('归档选中的衣物？可从收藏箱恢复，历史账目和穿着不变。'))return;
   const scope=context,session=userFlow.session;
   const active=()=>scope===context&&session===userFlow.session&&f.isConnected;
   f.dataset.busy='true';for(const c of f.elements)c.disabled=true;
   const source=ids.map(id=>one('garments',id));
   const deadline=deadlineSignal(10000);
   const statuses=await Promise.allSettled(source.map(g=>g?save('garments',{...g,...(op==='archive'?{archived:true}:op==='fit'?{fit:'待复查'}:{care:op})},{optimistic:true,signal:deadline}):Promise.reject(Object.assign(Error('衣物不存在'),{status:404}))));
   const failed=statuses.flatMap((result,i)=>result.status==='rejected'?[{id:ids[i],name:source[i]?.name||'衣物',size:source[i]?.size,reason:result.reason}]:[]);
   let refreshed=false;
   if(failed.length&&active()){try{await refreshGarments(active,deadlineSignal(8000));refreshed=true;}catch{}}
   if(!active())return;
   render();
   if(!failed.length){pop('已更新 '+ids.length+' 件衣物');return;}
   const conflicts=new Set(failed.filter(x=>x.reason.status===409||x.reason.status===412).map(x=>x.id));
   const fields=Array.from(document.querySelectorAll('input[name=selected]'));
   if(refreshed)for(const input of fields)input.checked=conflicts.has(input.value);
   updateSelection();
   const retry=fields.filter(x=>x.checked).length;
   modal('批量操作结果',`<p>成功 ${ids.length-failed.length} 件；需核对 ${failed.length} 件。</p><ol>${failed.map(x=>{
    const unknown=!x.reason.status||x.reason.status>=500;
    return '<li>第 '+(ids.indexOf(x.id)+1)+' 件 · '+tx(x.name)+(x.size?'（尺码 '+tx(x.size)+'）':'')+'：'+(unknown?'未收到保存确认，请查看当前状态后决定是否再次操作。':tx(x.reason.message))+'</li>';
   }).join('')}</ol><p>${retry?'已刷新并仅勾选当前页需要复查的 '+retry+' 件。请核对最新状态再操作。':refreshed?'已刷新当前列表。请核对后再选择，不会自动重试。':'没有刷新成功，请重新打开列表核对，避免重复操作。'}</p>`);
   return;
  }
  if(m==='isbn'){
   const x=isbnKey(o.isbn),status=f.querySelector('[data-isbn-status]');f.scanPick=null;
   if(!x){status.textContent='ISBN 校验不通过，请检查位数和末位。';f.elements.isbn.focus();return;}
   if(f.dataset.purpose==='check'){
    if(!['M03','M26'].includes(context.page?.id)||!sheet.open)return;
    const scope=context,q=scope.page.id==='M26'?new URLSearchParams(scope.url.searchParams):shelfCheckContext(scope.url.searchParams);
    q.delete('candidateId');q.delete('isbn');q.set('q',x);
    status.textContent='正在核对当前藏书…';
    const active=()=>context===scope&&f.isConnected&&sheet.open&&isbnKey(f.elements.isbn.value)===x;
    try{await refreshBookCheck(active);if(active())go('/books/check?'+q);}
    catch{if(context===scope&&f.isConnected&&sheet.open)status.textContent='暂时无法核对藏书，号码已保留。请重试。';}
    return;
   }
   status.textContent='正在保存草稿并查找本机书目…';await draft('books',{isbn:x},'matches');return;
  }
  if(m==='catalog-lookup'){
   const isbn=isbnKey(o.isbn);
   if(!isbn)throw Error('ISBN 校验未通过，请检查数字及末位');
   const source=context;
   if(e.submitter?.value!=='outside'){
    const active=()=>source===context&&f.isConnected&&isbnKey(f.elements.isbn.value)===isbn;
    const status=f.querySelector('[data-m28-local-status]'),exact=app.querySelector('.m28-exact');
    if(exact)exact.hidden=true;
    status.hidden=false;status.textContent='正在读取本机书目…';
    try{
     await refreshBookCheck(active);
     if(!active()){if(source===context&&f.isConnected)status.textContent='已保留新号码，请再点查本机。';return;}
     const u=new URL(source.url);u.searchParams.set('isbn',isbn);u.searchParams.set('checked','1');
     go(u.pathname+u.search+'#m28-lookup');
    }catch{if(source===context&&f.isConnected)status.textContent='暂时无法读取本机书目，号码已保留。请重试；不能判断是否有同版。';}
    return;
   }
   if(!manifest.catalogLookupAvailable||userFlow.session.account?.role==='viewer'){
    pop('外部目录未启用，可以查本机或手动登记。');return;
   }
   if(f.dataset.pending===isbn)return;
   f.dataset.pending=isbn;
   try{
    const x=await info('catalog/lookup',{isbn});
    if(source!==context||!f.isConnected||isbnKey(f.elements.isbn.value)!==isbn||f.dataset.pending!==isbn)return;
    if(x.status==='disabled')throw Error('外部目录未配置，可以先手动登记');
    if(x.status!=='found')throw Error('目录中未核实到同版，不代表没有这本书');
    const existing=list('editions').find(b=>isbnKey(b.isbn)===isbn);
    if(existing){go('/catalog/books/'+encodeURIComponent(existing.id));pop('已有同版馆外书目，未覆盖');return;}
    modal('核对目录返回的版本',catalogForm({...x.book,evidenceToken:x.evidenceToken}));
    sheet.querySelector('form[data-form=catalog-add]').dataset.lookupISBN=isbn;
   }catch(e){if(source===context&&f.isConnected&&isbnKey(f.elements.isbn.value)===isbn)pop(e.message);}
   finally{if(f.dataset.pending===isbn)delete f.dataset.pending;}
   return;
  }
  if(m==='catalog-add'){
   const scope=context,name=String(o.name||'').trim(),isbn=isbnKey(o.isbn);
   if(!name||o.isbn&&!isbn)throw Error('请填写书名；ISBN 可留空，但填写时须有效');
   const min=o.minMonths===''?null:Number(o.minMonths),max=o.maxMonths===''?null:Number(o.maxMonths);
   if([min,max].some(x=>x!=null&&(!Number.isInteger(x)||x<0||x>216))||min!=null&&max!=null&&min>max)throw Error('请核对适龄起点和上限');
   const referencePrice=referenceCents(o.refPrice);
   if(o.refPrice&&referencePrice==null)throw Error('请填写有效参考价格，或留空');
   const {manualCatalog,refPrice,evidenceToken,...values}=o;
   if(evidenceToken&&!manualCatalog&&isbn!==f.dataset.lookupISBN)throw Error('ISBN 已更改，请重新查询，或明确选择手动登记');
   const eid=isbn?'edition-'+isbn:uid();
   const existing=one('editions',eid);
   if(!existing){
    const x={...values,id:eid,name,isbn,minMonths:min,maxMonths:max,referencePrice,...(evidenceToken&&!manualCatalog?{evidenceToken}:{})};
    await save('editions',x,{optimistic:true});
   }
   if(scope!==context)return;
   if(sheet.open)sheet.close();
   notice.classList.remove('show');go('/catalog/books/'+eid);return;
  }
  if(m==='compare'){
   const choices=compareChoices(),a=compareBookSelection(choices,o.left),b=compareBookSelection(choices,o.right);
   if(!a||!b||a.key===b.key)throw Error('请选择两条不同的图书记录');
   const u=context.url,d=one('drafts',u.searchParams.get('draftId'));
   go(bookDraftEvidenceURL('/books/compare',u.searchParams,d,{left:a.key,right:b.key}));return;
  }
  if(m==='m27-toc'){
   if(f.dataset.conflict==='yes'||f.dataset.tocSaving)return;
   const scope=context,session=userFlow.session,x=comparisonChoice(id),status=f.querySelector('[data-m27-toc-status]'),refresh=f.querySelector('[data-action=m27-toc-refresh]');
   if(scope.page?.id!=='M27'||session.account?.role==='viewer'||!x||x.source==='archive'||typeof o.toc!=='string'||!o.toc.trim()||o.toc.length>6000)
    throw Error('请核对书目与目录；未保存');
   const expected=Number(o.revision),kind=x.source==='catalog'?'editions':'books',toc=o.toc.trim();
   const active=()=>context===scope&&session===userFlow.session&&f.isConnected&&sheet.open;
   const finish=()=>{if(active()){sheet.close();render(false);pop('目录已保存');}};
   const resume=pauseSubmittedInputs(f);f.dataset.tocSaving='yes';status.hidden=false;status.textContent='正在保存目录…';
   try{
    if(expected!==(x.book._rev??(x.book.demo?0:1)))throw Object.assign(Error('这条目录已更新'),{status:409});
    await save(kind,{...x.book,_rev:expected,toc},{optimistic:true,signal:deadlineSignal(10000)});
    finish();
   }catch(e){
    if(!active())return;
    const uncertain=!e.status||e.status>=500;
    if(uncertain&&!x.book.demo&&Number.isSafeInteger(expected)){
     status.textContent='未收到回执，正在核对这条目录…';
     const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
     let actual;
     try{actual=await refreshExactBookSource(kind,x.book.id,active,captureScope);}catch{}
     if(!active())return;
     const stable=row=>JSON.stringify(Object.keys(row).filter(k=>k!=='_rev'&&k!=='toc').sort().map(k=>[k,row[k]]));
     if(actual&&actual._rev===expected+1&&actual.toc===toc&&stable(actual)===stable(x.book)){finish();return;}
    }
    status.textContent=uncertain?'未能确认目录是否已保存。保留了你的输入，请先读回这条目录核对。':e.message+'。你的输入仍在。';
    if(uncertain||e.status===409){refresh.hidden=false;f.dataset.conflict='yes';}
   }finally{
    resume();delete f.dataset.tocSaving;
    if(f.isConnected&&f.dataset.conflict==='yes')button.disabled=true;
   }
   return;
  }
  if(m==='recommend'){
   const u=new URL(context.url),p=u.searchParams,lookup=app.querySelector('.m28-lookup [name=isbn]')?.value.trim();
   if(lookup!=null){if(isbnKey(lookup)!==isbnKey(p.get('isbn')))p.delete('checked');lookup?p.set('isbn',lookup):p.delete('isbn');}
   for(const k of ['months','tag','language','budget'])if(Object.hasOwn(o,k))p.set(k,o[k]);
   p.set('mode',f.dataset.mode);go(u.pathname+u.search);return;
  }
  if(m==='wishlist-new'){
   if(!o.name.trim())throw Error('请输入书名');
   if(o.isbn&&!isbnKey(o.isbn))throw Error('ISBN 格式不正确，可以留空');
   if(f.dataset.saving)return;
   const scope=context;f.dataset.saving='yes';const original=[...f.elements].filter(el=>!el.disabled);
   for(const el of original)el.disabled=true;
   try{
    const wish=await addWish({...o,name:o.name.trim(),isbn:isbnKey(o.isbn)},scope);
    if(scope===context&&wish){const shelf=wishlistShelfScope(scope.url.searchParams);go('/books/wishlist'+(shelf===null?'':'?'+new URLSearchParams({shelf})),{replace:true});pop(wish.created?'已加入想读':'已在想读清单，原记录保留');}
   }catch(e){if(scope===context)pop(e.message);}
   finally{delete f.dataset.saving;for(const el of original)el.disabled=false;}
   return;
  }
  if(m==='set-member'){
   const set=one('books',context.id),copy=one('books',o.bookId),button=f.querySelector('button[type=submit]');
   const command={op:o.op};
   if(o.op==='link'){
    command.index=Number(o.index);
    const member=set?.members?.[command.index];
    if(!copy||!member){reportSetOperation('请选择一个已有单册。');return;}
    if(member.name&&normText(member.name)!==normText(copy.name)){
     if(!confirm('册目是「'+member.name+'」，所选是「'+copy.name+'」。仍要关联并保留原册目名称？'))return;
     command.confirmedMismatch=true;
    }
   }else if(o.op==='add'){
    command.name=o.name||'';command.summary=o.summary||'';
    if(!copy&&!command.name.trim()){reportSetOperation('请填写册目名称，或选择已有单册。');return;}
   }
   if(copy){command.bookId=copy.id;command.copyRevision=baseRev(copy);}
   await submitSetOperation(button,command);
   return;
  }
  if(m==='book'){await saveBookEditor(f,data,e.submitter?.value||'confirm');return;
  }else if(m==='reading'){
   const readingPage=context,previous=id?one('reading',id):null,key=o.sourceKey,session=userFlow.session;
   const active=()=>context===readingPage&&userFlow.session===session&&f.isConnected;
   const status=f.querySelector('[data-m30-status]');
   let resume;
   const confirmEdition=f.querySelector('[data-action=m30-accept-edition]');
   if(f.m30Deleting||f.m30DeleteCheck){reportReading(f,'请先核对删除结果，当前输入仍保留。');return;}
   if(f.m30HistoryReceipt){reportReading(f,'请先核对上次保存，不会重复提交。',true);return;}
   if(f.m30Reloading){reportReading(f,'正在读取最新共读记录…');return;}
   if(f.pendingEdition){reportReading(f,'请先核对所选新版次；共读输入仍保留。');return;}
   reportReading(f,'正在保存共读记录…');
   try{
    if(userFlow.session.account?.role==='viewer'||id&&!previous)throw Error('这条记录已无法编辑');
    if(!Object.hasOwn(readingSources,key))throw Error('请选择图书来源');
    const selected=readingSelection(readingPage.url.searchParams,[...list('books'),...list('books',{archive:true})],[...list('editions'),...list('editions',{archive:true})]);
    if(!previous&&selected.invalid)throw Error('图书与版本不匹配，请重新选择');
    const outside=key!=='owned';
    if(!outside&&!o.bookId)throw Error('请选择家中藏书');
    if(outside&&!o.editionId&&!o.editionName?.trim())throw Error('请选择馆外书目，或填写新书名');
    if(outside&&!o.editionId&&o.editionIsbn?.trim()&&!isbnKey(o.editionIsbn))throw Error('馆外 ISBN 不正确，可以留空');
    const values=readingInput({...o,minutes:o.minutes===''?null:Number(o.minutes)});
    const select=outside?f.elements.editionId:f.elements.bookId,option=select.selectedOptions[0];
    const changed=!previous||(outside?previous.editionId!==o.editionId:!!previous.editionId||previous.bookId!==o.bookId);
    const viewedEdition=changed?option?.dataset.editionKey:undefined;
    const recordId=id||(f.dataset.requestId||=uid());
    if(!previous)f.m30ReceiptDraft=readingHistoryInputs(f);
    resume=pauseSubmittedInputs(f);
    const attempt={...previous,...values,id:recordId,readingEntry:1,source:readingSources[key],growthTheme:o.growthTheme,
     ...(viewedEdition!==undefined?{viewedEdition}:{}),
     ...(!previous?{childId:state.settings.childId||'home'}:{}),
     ...(outside?{bookId:null,editionId:o.editionId||null,...(!o.editionId?{editionName:o.editionName.trim(),editionIsbn:isbnKey(o.editionIsbn)}:{})}:{bookId:o.bookId,editionId:null})};
    // Keep the pending ID and the exact edition snapshot for a read-only receipt.
    const manualOutside=!previous&&outside&&!o.editionId&&!!attempt.editionName;
    const knownEditionId=outside&&(o.editionId||(manualOutside&&attempt.editionIsbn?'edition-'+attempt.editionIsbn:''));
    const knownTarget=!previous&&one(outside?'editions':'books',outside?knownEditionId:o.bookId);
    const receipt=previous&&!changed&&Number.isSafeInteger(previous._rev)?attempt:
     knownTarget&&knownTarget.format!=='set'?{...attempt,...readingSnapshot(knownTarget),...(outside?{editionId:knownEditionId}:{}),_rev:0}:
     manualOutside?{...attempt,_rev:0}:null;
    let r;
    try{f.m30SaveAttempted=true;r=await save('reading',attempt,{optimistic:true,signal:deadlineSignal(10000)});}
    catch(e){
     if(!receipt||!active()||!(e instanceof TypeError||e.name==='TimeoutError'||e.status>=500))throw e;
     reportReading(f,'未收到回执，正在核对这次共读记录…');
     const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
     r=await readingEditReadback(receipt,values,active,captureScope).catch(()=>null);
     if(!r){if(active())reportReading(f,previous?'暂时无法确认这次修改，当前输入仍保留。请核对原记录后再保存。':
      '暂时无法确认这次共读，当前输入仍保留。重试原内容不会重复新增。');return;}
    }
    let editionKnown=!!one('editions',r.editionId);
    if(outside&&!editionKnown){try{await refreshReadingInputs();editionKnown=!!one('editions',r.editionId);}catch{}}
    if(context!==readingPage)return;
    const q=readingPage.url.searchParams,history=readingListReturn(q.get('history'));
    const fromAssets=previous&&(session.mode==='local'||session.account?.role==='admin')?recordPhotoAssetBack(q,r):'';
    if(fromAssets){go(fromAssets);pop('已保存共读');return;}
    const returnTo=q.get('returnTo'),path='/books/'+encodeURIComponent(r.bookId);
    const fromBook=r.bookId&&returnTo&&(returnTo===path||returnTo.startsWith(path+'?'));
    const fallback=new URLSearchParams(outside&&editionKnown?{editionId:r.editionId}:r.bookId?{bookId:r.bookId}:{});
    const fromEditor=r.bookId&&bookEditReadingReturn(q,r.bookId,key=>one('books',key));
    const fromSet=r.bookId&&bookSetReadingReturn(q,r.bookId,key=>one('books',key));
    const nodeReturn=growthNodeReturn(readingPage.url);
    const selectedTheme=observationTheme(r.growthTheme),sourceFocus=observationNodeFocus(q,q.get('nodeId'));
    if(previous&&nodeReturn&&Object.hasOwn(r,'growthTheme')&&(r.growthTheme===''||selectedTheme)&&
       (selectedTheme?.tag!==q.get('nodeId')||sourceFocus&&selectedTheme?.observationFocus!==sourceFocus)){
     const view=new URL(readingPage.url);view.searchParams.set('mode','view');
     go(view.pathname+view.search,{replace:true});
     pop(r.growthTheme?'已保存，成长主题已改为「'+r.growthTheme+'」':'已保存，这条共读不再关联成长主题');
     return;
    }
    const originGrowth=nodeReturn||growthTimelineReturn(readingPage.url)||growthTreeReturn(readingPage.url);
    if(previous&&history&&!originGrowth){
     const scope=new URL(history,readingPage.url).searchParams;
     const records=list('reading').filter(row=>row.id!==previous.id);
     const sources={books:[...list('books'),...list('books',{archive:true})],editions:[...list('editions'),...list('editions',{archive:true})],childId:state.settings.childId};
     const matches=row=>filterReading([...records,row],scope,sources).rows.some(entry=>entry.id===row.id);
     if(matches(previous)&&!matches(r)){
      const view=new URL(readingPage.url);view.searchParams.set('mode','view');
      go(view.pathname+view.search,{replace:true});
      pop('已保存，这条共读不在原筛选结果中');
      return;
     }
    }
    const directNew=!previous&&readingPage.url.pathname==='/reading-logs/new';
    const fromShelf=directNew?shelfEntryReturn(q):'',fromToday=directNew&&r.bookId?todayReadingReturn(q,one('books',r.bookId)):'';
    const catalog=directNew&&outside&&r.editionId&&one('editions',r.editionId);
    const fromCatalog=catalog&&!catalog.archived&&q.getAll('fromCatalog').length===1&&q.get('fromCatalog')===catalog.id&&
     q.getAll('editionId').length===1&&q.get('editionId')===catalog.id?catalogReadingHistoryHref(catalog,q):'';
    go(originGrowth||readingHistoryReturn(history,r.id)||fromEditor||fromSet||(fromBook?returnTo:fromToday||fromShelf||fromCatalog||'/reading-logs'+(fallback.size?'?'+fallback:'')));
    pop('已保存共读');
   }catch(e){
    if(context===readingPage&&status?.isConnected){
     if(e.reason==='reading-edition-changed'&&e.edition){
      const select=key==='owned'?f.elements.bookId:f.elements.editionId,option=select.selectedOptions[0];
      f.pendingEdition={select,option,...e.edition};
      confirmEdition.hidden=false;
      reportReading(f,e.message+' 当前：'+e.edition.label);
     }else reportReading(f,e.status?e.message:e instanceof TypeError||e.name==='TimeoutError'?'未收到保存确认。保留当前内容，再点保存不会重复新增。':e.message,e.status===409);
    }
   }finally{resume?.();}
   return;
  }
  else if(m==='wear'){
   const scope=context,q=scope.url.searchParams,old=one('wear',id),ids=old?.garmentIds||data.getAll('worn'),session=userFlow.session;
   const active=()=>context===scope&&session===userFlow.session&&f.isConnected;
   const row=f.querySelector('[data-m17-status]');
   const fail=(message)=>{row.hidden=false;row.textContent=message;row.scrollIntoView({block:'nearest'});};
   if(f.m17HistoryReceipt){fail('请先核对上次保存，不会重复保存或修改洗护。');return;}
   row.hidden=true;
   if(id&&!old){fail('这条穿着记录已不存在');return;}
   if(!old&&f.dataset.child!==(state.settings.childId||'home')){fail('宝宝资料已变化，请重新打开穿着记录后再保存。');return;}
   if(!ids.length&&!old){fail('请选择本次实际穿过的衣物');return;}
   const laundry=[...f.querySelectorAll('[name=laundry]:checked:not(:disabled)')].map(input=>({id:input.value,revision:Number(input.dataset.revision)}));
   if(!isoDate(o.date)){fail('请填写有效的穿着日期。');f.elements.date.closest('details')?.setAttribute('open','');f.elements.date.focus();return;}
   if(o.date>day()&&(!old||o.date!==old.date||laundry.length)){fail('穿着日期不能晚于今天（北京时间）；请核对日期后再保存或标记待洗');return;}
   const source=q.get('outfitId')||'',recordId=id||(f.dataset.requestId||=uid());
   if(!old)f.m17ReceiptDraft=wearHistoryInputs(f)||{skippedLaundry:laundry.length>0};
   const resume=pauseSubmittedInputs(f);
   row.hidden=false;row.textContent='正在保存穿着记录，请稍等。';
   try{
    const attempt={...old,...o,id:recordId,_rev:Number(f.dataset.revision),garmentIds:ids,laundry,wearEntry:1,...(!old?{sourceOutfitId:source,wearToday:q.get('today')==='1',childId:f.dataset.child}:{})};
    let recovered=false;
    try{f.m17SaveAttempted=true;await save('wear',attempt,{optimistic:true,signal:deadlineSignal(10000)});}
    catch(e){
     if(old&&(!e.status||e.status>=500)&&active()){
      row.textContent='未收到回执，正在只读核对穿着和洗护记录…';
      const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
      recovered=await wearEditReadback(attempt,active,captureScope).catch(()=>false);
     }
     if(!recovered){
      if(active())fail(!old&&!e.status?'未收到保存确认。保留当前内容，原样再点保存不会重复新增。':e.message+'。本页输入仍保留。');
      return;
     }
    }
    let ready=true;
    if(laundry.length&&!recovered)try{await refreshGarments(active,deadlineSignal(8000));}catch{ready=false;}
    if(!active())return;
    go(wearPath({source,garment:q.get('garmentId'),archiveScope:archiveWearContext(q,id,userFlow.session.account?.role!=='viewer').token,outfitList:outfitListOrigin(scope.url),garmentFrom:garmentDetailOriginReturn(q)}));
    if(!ready){pop('穿着和洗护已保存，重新打开衣柜可查看最新状态');return;}
   }finally{resume();}
  }
  else if(m==='weather'){
   const scope=context,status=f.querySelector('[data-m18-status]'),today=day(),session=userFlow.session;
   const active=()=>context===scope&&session===userFlow.session&&f.isConnected;
   status.hidden=true;delete status.dataset.m18Edited;
   let w,kind,rev,resume,recovered=false;
   try{
    try{
     if(!o.date)throw Error('请选择出行日期');
     w=weatherInput(o,today);kind=weatherKind(w,today);
     if(!kind)throw Error('请为今天或未来计划填写天气');
     const draft=weatherHistoryInputs(f,true);
     rev=Number(kind==='plan'?f.dataset.planRev:f.dataset.homeRev);
     f.m18ReceiptDraft={id:f.dataset.id,receipt:{values:w,kind,revision:rev},draft};
     resume=pauseSubmittedInputs(f);
     status.hidden=false;status.textContent='正在保存手填天气并更新穿搭，请稍等。';
     f.m18SaveAttempted=true;
     await save('weather',{...w,id:kind,manualEntry:1,_rev:rev},{optimistic:true,signal:deadlineSignal(10000)});
    }catch(x){
     if(Number.isInteger(rev)&&(!x.status||x.status>=500)&&active()){
      status.textContent='未收到回执，正在只读核对天气记录…';
      recovered=await weatherReadback(kind,w,rev,active).catch(()=>false);
     }
     if(!recovered){
      if(active()){status.textContent=x.message+'。本页输入仍保留。';status.hidden=false;status.scrollIntoView({block:'nearest'});}
      return;
     }
    }
    if(!active())return;
    let cityFailed=false;
    const account=userFlow.session.account,settings=state.settings;
    if(!recovered&&kind==='home'&&settings.city!==w.city&&(userFlow.session.mode==='local'||account?.role==='admin')){
      try{await save('settings',{...settings,id:'home',city:w.city,_rev:one('settings','home')?settings._rev??1:0},{optimistic:true});}
      catch{cityFailed=true;}
    }
    if(context!==scope)return;
    go('/weather'+(kind==='plan'?'?plan=1':''),{replace:true});
    const suggestion=app.querySelector('#m18-suggestion-title');if(suggestion){suggestion.focus({preventScroll:true});suggestion.scrollIntoView({block:'start'});}
    if(recovered&&kind==='home'&&settings.city!==w.city)pop('已核对手填天气；未更改家庭默认城市。');
    else if(cityFailed)pop('穿搭已生成；家庭城市没有更新，可到设置中修改。');
    return;
   }finally{resume?.();}
  }
  else if(m==='preferences'){
   if(f.dataset.saving||f.m43HistoryReceipt)return;
   const expected=context,session=userFlow.session,account=session.account,shared=sharedPreferenceFields(data),status=f.querySelector('[data-m43-save-status]');
   const initial=Object.fromEntries(JSON.parse(f.dataset.m43Initial||'[]'));
   const mode=userFlow.session.mode;
   const active=()=>context===expected&&f.isConnected&&userFlow.session.mode===mode&&
    userFlow.session.account?.id===account?.id&&userFlow.session.account?.home===account?.home;
   let resume,deviceSaved,recovered=false;
   try{
    if(account?.role!=='viewer'&&JSON.stringify(shared)!==f.dataset.m43Shared){
     const draft=preferenceHistoryInputs(f);
     f.dataset.saving='yes';resume=pauseSubmittedInputs(f);
     status.hidden=false;status.textContent='正在保存家庭偏好，请稍等。';
     const household=householdReadScope(session),scopeHeaders=household?{'x-he-record-scope':household}:{};
     const childId=f.dataset.child,revision=Number(f.dataset.revision),values=childPreferences(shared,{local:mode==='local'});
     const url='/api/records/child/preferences';
     if(draft&&values)f.m43ReceiptDraft={...draft,receipt:{childId,revision,values}};
     try{
      f.m43SaveAttempted=true;
      const r=await fetch(url,{method:'POST',signal:deadlineSignal(10000),headers:{'content-type':'application/json',...scopeHeaders},body:JSON.stringify({...shared,childId,revision})});
      const result=await r.json();if(!r.ok)throw Object.assign(Error(result.error||'未能保存偏好'),{status:r.status});
     }catch(error){
      if(!active())return;
      if(!values||error.status&&error.status<500)throw error;
      status.textContent='没有收到保存回执，正在核对这次的家庭偏好。';
      let checked;
      try{
       const response=await fetch(url,{cache:'no-store',headers:scopeHeaders,signal:deadlineSignal(5000)});
       if(response.ok)checked=await response.json();
      }catch{}
      if(!active())return;
      if(checked?.childId!==childId||!Number.isInteger(checked.revision)||!checked.values)
       throw Error('暂未核对到保存结果，没有再次提交');
      if(checked.revision===revision)throw Error('家庭偏好尚未保存，可手动重试');
      if(checked.revision!==revision+1||Object.entries(values).some(([key,value])=>JSON.stringify(checked.values[key])!==JSON.stringify(value)))
       throw Error('家庭偏好已有其他更新，无法确认本次保存，请重新载入后核对');
      recovered=true;
     }
     if(!active())return;
     deviceSaved=saveDeviceDisplayEdits(account?.id,initial,o);
     try{await reloadFamily(deadlineSignal(11000));}
     catch{
      if(context===expected){
       const sameScope=active();
       startupFallback('offline');
       if(sameScope){
        const saved=document.createElement('p');saved.className='family-soft';saved.setAttribute('role','status');
        saved.textContent='家庭偏好已保存，暂时没能载入。重新加载只会读取资料。'+(deviceSaved===false?' 当前浏览器不允许保存本机显示偏好。':'');
        app.querySelector('main').prepend(saved);
       }
      }
      return;
     }
    }
    if(!active())return;
    if(!(deviceSaved??saveDeviceDisplayEdits(account?.id,initial,o)))pop('当前浏览器不允许保存本机显示偏好。');
    go(reminderPreferencesBack(expected.url.searchParams)||'/settings');
    if(recovered)pop('已核对家庭偏好保存结果。');
    return;
   }catch(err){
    if(context===expected){status.hidden=false;status.textContent=(err instanceof TypeError||err.name==='TimeoutError'||err.name==='AbortError'?'暂未确认家庭偏好已保存':err.message)+'。当前填写仍保留。';}
   }finally{delete f.dataset.saving;resume?.();}
  }
  pop('已保存');
 }finally{if(['garment','wear','weather','book','reading'].includes(m))delete f.dataset.saving;if(button?.isConnected){if(m==='family-login')updateCode();else if(!f.dataset.conflict&&!f.m30Deleting&&!f.m30DeleteCheck&&!f.m30Reloading)button.disabled=false;}}
}
function syncM18Date(f){
 const label=f?.querySelector('[data-m18-date-text]');
 if(label)label.textContent=f.elements.date.value?readingDateText(f.elements.date.value):'请选择日期';
}
function hasM18Edits(f){return !!f?.dataset.m18Initial&&f.dataset.m18Initial!==JSON.stringify([...new FormData(f)]);}
const weatherHistoryFields=['date','period','minutes','activity','space','temp','rain'];
function keepWeatherHistory(form){
 return form.m18HistoryReceipt||form.m18ReceiptDraft||(!form.m18SaveAttempted?weatherHistoryInputs(form):null);
}
function weatherHistoryInputs(form,duringSubmit=false){
 const line=form.querySelector('[data-m18-status]');
 // Display-only forecasts are not part of the saved manual field snapshot.
 if(!hasM18Edits(form)||!duringSubmit&&form.dataset.saving||form.m18CityBefore||
    form.querySelector('.m18-fields')?.disabled||line?.dataset.m18ForecastApplied)return null;
 const initial=Object.fromEntries(JSON.parse(form.dataset.m18Initial)),current=Object.fromEntries(editorSnapshot(form));
 if(current.city!==initial.city)return null;
 const edits=weatherHistoryFields.filter(key=>current[key]!==initial[key]).map(key=>[key,current[key]??'']);
 return edits.length?{id:form.dataset.id,homeRev:form.dataset.homeRev,planRev:form.dataset.planRev,initial:form.dataset.m18Initial,edits,
  manualOpen:!!form.querySelector('.m18-manual[open]')}:null;
}
function restoreWeatherHistory(held){
 const form=app.querySelector('form[data-form=weather]');
 if(!form||form.dataset.id!==held.id||form.querySelector('.m18-fields')?.disabled)return;
 const status=form.querySelector('[data-m18-status]');
 if(held.receipt){
  const check=document.createElement('button');check.type='button';check.className='btn';
  check.dataset.action='m18-history-check';check.textContent='核对上次保存';
  const fields=[...form.elements].filter(x=>x.matches('input,select,textarea,button')&&!x.disabled);
  for(const input of fields)input.disabled=true;
  form.m18ReceiptFields=fields;form.m18HistoryReceipt=held;form.dataset.m18HistoryPending='';
  for(const action of app.querySelectorAll('.weather-suggestion .m18-advice-action'))action.hidden=true;
  const previous=app.querySelector('.weather-suggestion [data-m18-saved-advice]');if(previous)previous.hidden=false;
  status.hidden=false;status.textContent='上次手填天气尚未确认。先核对，不会再次保存或更新家庭城市。';status.after(check);
  return;
 }
 if(form.dataset.homeRev!==held.homeRev||form.dataset.planRev!==held.planRev||form.dataset.m18Initial!==held.initial){
  status.hidden=false;status.textContent='天气条件已在别处更新，未恢复旧的未保存修改。';return false;
 }
 for(const [key,value] of held.edits){
  const field=form.elements.namedItem(key);if(field&&!field.disabled)field.value=value;
 }
 form.dataset.date=form.elements.date.value;
 form.dataset.period=form.elements.period.value;
 form.querySelector('.m18-manual').open=held.manualOpen;
 syncM18Date(form);syncM18Suggestion(form);
 status.hidden=false;status.textContent='已恢复手填条件，尚未保存；请核对后再生成建议。';return true;
}
async function verifyWeatherHistory(button){
 const form=button.closest('form[data-form=weather]'),held=form?.m18HistoryReceipt,before=context,session=userFlow.session;
 if(before.page?.id!=='M18'||!held?.receipt||button.disabled)return;
 const {kind,values,revision}=held.receipt;
 const active=()=>context===before&&userFlow.session===session&&form.isConnected&&form.m18HistoryReceipt===held;
 const captureScope=JSON.stringify([session.mode,session.account?.id,session.mode==='local'?null:session.account?.home]);
 const status=form.querySelector('[data-m18-status]');
 status.hidden=false;status.textContent='正在只读核对天气，不会重新保存…';button.disabled=true;
 try{
  const result=await weatherHistoryReceipt(kind,values,revision,captureScope,active);
  if(!active())return;
  const formRevision=Number(kind==='plan'?form.dataset.planRev:form.dataset.homeRev);
  if(result==='not-written'&&formRevision===revision){
   for(const input of form.m18ReceiptFields)input.disabled=false;
   delete form.m18ReceiptFields;delete form.m18HistoryReceipt;delete form.m18ReceiptDraft;delete form.m18SaveAttempted;
   delete form.dataset.m18HistoryPending;button.remove();
   const restored=held.draft&&restoreWeatherHistory(held.draft);
   if(!restored)syncM18Suggestion(form);
   status.textContent=restored?'未查到上次保存。已恢复手填条件，请核对后重新生成。':
    '未查到上次保存。请核对城市、日期和温度，再手动生成。';
  }else{
   button.dataset.action='m18-history-open';button.textContent=result==='saved'?'查看已保存的天气':'查看最新天气条件';
   status.textContent=result==='saved'?'已找到上次手填的天气，不会重复保存。':'当前天气条件已变化，没有重复保存或覆盖。';
  }
 }catch{if(active())status.textContent='暂时无法核对手填天气。没有重复保存，请重试核对。';}
 finally{if(button.isConnected)button.disabled=false;}
}
function syncM18Suggestion(f){
 if(!f||f.dataset.saving)return;
 const suggestion=app.querySelector('.weather-suggestion'),status=f.querySelector('[data-m18-status]');
 if(!suggestion||!status)return;
 const changed=hasM18Edits(f);
 if(!changed)suggestion.hidden=false;
 suggestion.querySelector('[data-m18-saved-advice]').hidden=!changed;
 for(const el of suggestion.querySelectorAll('.m18-advice-action'))el.hidden=changed;
 if(changed&&(status.hidden||status.dataset.m18Edited==='yes')){
  status.dataset.m18Edited='yes';status.textContent='条件已改，重新生成后可操作。';status.hidden=false;
 }else if(!changed&&status.dataset.m18Edited){status.hidden=true;delete status.dataset.m18Edited;}
}
function clearM18Forecast(){
 weatherForecastLoad?.abort();weatherForecastLoad=null;
 const form=app.querySelector('form[data-form=weather]');
 if(form){delete form.m18ForecastSnapshot;delete form.m18ForecastDisplay;}
 const result=app.querySelector('[data-m18-forecast-result]'),status=app.querySelector('[data-m18-forecast-status]');
 if(result){result.replaceChildren();delete result.dataset.m18ForecastOld;}
 if(status){status.hidden=true;status.textContent='';}
 const button=app.querySelector('[data-action=weather-forecast]');if(button)button.disabled=false;
}
let stopCurrentWeather;
function bindCurrentWeather(){
 stopCurrentWeather?.();
 const target=app.querySelector('[data-current-weather]');
 if(!target)return;
 const session=userFlow.session,detail=app.querySelector('[data-current-detail]'),select=app.querySelector('[data-current-city]');
 let city=target.dataset.currentWeather,load,timer;
 const active=()=>target.isConnected&&session===userFlow.session;
 const refresh=async()=>{
  clearTimeout(timer);load?.abort();
  if(!active())return;
  const ctl=load=new AbortController(),date=day();
  if(!manifest.forecastCities.includes(city)){
   target.textContent=city?`${city} · 暂无预报`:detail?'选个城市，看实时穿搭建议':'选择城市';
   if(detail){
    const popular=['北京','上海','杭州','广州','深圳','成都','南京','武汉','重庆','西安'].filter(c=>manifest.forecastCities.includes(c));
    const picks=(popular.length?popular:manifest.forecastCities.slice(0,8)).map(c=>`<button type="button" class="chip now-city-chip" data-pick-city="${tx(c)}">${tx(c)}</button>`).join('');
    detail.innerHTML=`<section class="now-city-quick"><h2>常用城市</h2><p class="muted">点一下即可查看今日逐时预报和穿搭建议，也可以手动填写天气。</p><div class="now-city-grid">${picks}</div></section>`;
    for(const btn of detail.querySelectorAll('[data-pick-city]'))btn.onclick=()=>{
     if(!select)return;select.value=btn.dataset.pickCity;select.dispatchEvent(new Event('change'));
    };
   }
   return;
  }
  const timeLimit=setTimeout(()=>ctl.abort(),6500);
  try{
   const res=await fetch('/api/weather/hourly?'+new URLSearchParams({city,date}),{signal:ctl.signal,cache:'no-store'});
   if(!res.ok)throw Error();
   const data=await res.json();
   if(!active()||load!==ctl)return;
   if(data.city!==city||data.date!==date||date!==day())throw Error();
   const now=new Date(),hour=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Asia/Shanghai'}).format(now)+':00';
   const current=data.hours.find(x=>x.time===hour);
   if(!Number.isFinite(current?.temp))throw Error();
   const [sky,kind]=hourlyWeatherLabel(current.code),stale=data.stale||!forecastTemperatureFresh(Date.parse(data.fetchedAt));
   const mark=({sun:'☀️',cloud:'☁️',fog:'🌫️',rain:'🌧️',snow:'❄️',storm:'⛈️'})[kind]||'';
   if(!detail){
    target.innerHTML=`<strong>${mark} ${tx(city)} ${current.temp}℃</strong><small>${stale?'缓存 · ':''}${sky}</small>`;
   }else{
    const temps=data.hours.map(x=>x.temp).filter(Number.isFinite);
    const rainChance=x=>Number.isFinite(x.rainChance)?`降水 ${x.rainChance}%`:'降水未知';
    target.innerHTML=`<div class="m18-temp"><strong>${current.temp}<sup>℃</sup></strong><b>${sky}</b></div><p>今日 ${Math.min(...temps)}° ~ ${Math.max(...temps)}° · ${rainChance(current)}</p><p>${tx(date)} ${hour} 预报${stale?' · 过期缓存':''}</p>`;
    const hours=data.hours.map(x=>`<li ${x===current?'aria-current="time"':''}><time>${tx(x.time)}</time><span>${hourlyWeatherLabel(x.code)[0]}</span><b>${Number.isFinite(x.temp)?x.temp+'°':'—'}</b><small>${rainChance(x)}</small></li>`).join('');
    detail.innerHTML=`<section class="now-hours"><h2>逐时预报</h2><ol>${hours}</ol></section>`+(stale?'<p>当前为过期缓存，请手动填写天气获取穿搭建议。</p>':forecastOutfit(current,kind));
    const track=detail.querySelector('ol'),slot=track.querySelector('[aria-current]');
    track.scrollLeft=slot.getBoundingClientRect().left-track.getBoundingClientRect().left;
   }
   const nextHour=3600000-now.getTime()%3600000;
   timer=setTimeout(refresh,Math.min(nextHour+500,stale?60000:Math.max(30000,Date.parse(data.fetchedAt)+20*60000-Date.now()+500)));
  }catch{
   if(!active()||load!==ctl)return;
   target.textContent=city+' · 暂无预报';
   if(detail)detail.innerHTML='<p>暂时无法获取当前小时的天气，可手动填写或稍后重试。</p><button type="button" class="btn tiny">重新获取</button>';
   if(detail)detail.querySelector('button').onclick=refresh;
  }finally{clearTimeout(timeLimit);}
 };
 stopCurrentWeather=()=>{clearTimeout(timer);load?.abort();stopCurrentWeather=null;};
 if(select)select.onchange=async()=>{
  const next=select.value,settings=state.settings;
  if(!manifest.forecastCities.includes(next))return;
  select.disabled=true;
  try{
   if(session.mode==='local'||session.account?.role==='admin'){
    await save('settings',{...settings,id:'home',city:next,_rev:one('settings','home')?settings._rev??1:0},{optimistic:true,signal:deadlineSignal(8000)});
   }else pop('仅本次查看，家庭默认城市可由管理员修改');
   if(!active())return;
   city=next;target.dataset.currentWeather=city;target.textContent='正在获取预报…';detail.replaceChildren();refresh();
  }catch{if(active()){select.value=city;pop('未能保存城市，请刷新后重试');}}
  finally{select.disabled=false;}
 };
 refresh();
}
function forecastOutfit(current,kind){
 const wet=['rain','storm','snow'].includes(kind),settings=state.settings;
 const advice=outfitAdvice(list('garments'),{temp:current.temp,rain:wet?'light':'unknown',space:'室外',minutes:60,activity:settings.activity||'日常'},settings);
 const pieces=advice.rows.map(r=>r.item);
 const items=pieces.map(g=>`<a href="/wardrobe/items/${encodeURIComponent(g.id)}">${pic(g.photo)?`<img alt="" src="${tx(pic(g.photo))}">`:''}<small>${tx(g.category)}</small><b>${tx(g.name)}</b></a>`).join('');
 const tryLink=pieces.length&&pieces.every(canPreview3D)?`<a class="btn tiny" href="/try-on?${tx(new URLSearchParams(pieces.map(g=>['pick',g.category+':'+g.id])).toString())}">试穿这套</a>`:'';
 return `<section class="now-outfit"><div class="line"><h2>穿搭建议</h2>${tryLink}</div><p>${tx(advice.reasons[1])}。${wet?'外出注意防水防滑。':tx(advice.reasons[2])+'。'}${current.rainChance>=50&&!wet?'降水概率较高，建议带伞。':''}</p><div>${items}</div>${advice.missing.length?`<small>衣柜暂缺可穿的${tx(advice.missing.join('、'))}</small>`:''}</section>`;
}
async function fetchM18Forecast(button){
 const scope=context,session=userFlow.session,form=app.querySelector('form[data-form=weather]');
 const output=app.querySelector('[data-m18-forecast-result]'),status=app.querySelector('[data-m18-forecast-status]');
 if(scope.page?.id!=='M18'||button.disabled||!form||!output||!status||manifest.weatherForecast!==true)return;
 const city=form.elements.city.value.trim().replace(/市$/,''),date=form.elements.date.value;
 const tell=message=>{status.hidden=false;status.textContent=message;};
 const discardDisplay=()=>{delete form.m18ForecastDisplay;delete form.m18ForecastSnapshot;delete output.dataset.m18ForecastOld;output.replaceChildren();};
 if(!manifest.forecastCities?.includes(city)){
  discardDisplay();tell('该城市未接入。可从城市设置选择支持的城市，或继续手填。');
  if(!form.querySelector('.m18-fields')?.disabled){
   form.querySelector('#m18-location').open=true;
   const cities=form.querySelector('.m18-forecast-cities');if(cities)cities.open=true;
  }
  return;
 }
 if(!isoDate(date)){discardDisplay();tell('请先填写有效的出行日期。');return;}
 const period=form.elements.period.value,shown=form.m18ForecastDisplay;
 const age=Date.now()-shown?.at;
 const keep=shown?.city===city&&shown?.date===date&&shown?.period===period&&age>=-60000&&age<=6*60*60000&&!!output.querySelector('.m18-forecast-hours');
 const ctl=new AbortController();weatherForecastLoad=ctl;
 const active=()=>context===scope&&session===userFlow.session&&weatherForecastLoad===ctl&&form.elements.city.value.trim().replace(/市$/,'')===city&&form.elements.date.value===date&&form.elements.period.value===period;
 const deadline=setTimeout(()=>ctl.abort(),5500);
 button.disabled=true;
 delete form.m18ForecastSnapshot;
 if(keep){output.querySelector('.m18-forecast-apply')?.remove();output.dataset.m18ForecastOld='yes';}
 else discardDisplay();
 tell(keep?'正在重新读取，下方是上次预报…':'正在读取逐时预报…');
 try{
  const response=await fetch('/api/weather/hourly?'+new URLSearchParams({city,date}),{signal:ctl.signal,cache:'no-store'});
  const data=await response.json();
  if(!active())return;
  if(!response.ok)throw Error(data.error||'暂未取得逐时预报。');
  if(data.city!==city||data.date!==date||!Array.isArray(data.hours)||!data.hours.length||data.hours.length>24)throw Error('预报的城市或日期不匹配。');
  const local=new Date(data.fetchedAt);
  if(!Number.isFinite(local.valueOf()))throw Error('预报没有可核对的获取时间。');
  const stamp=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'short',timeStyle:'short'}).format(local);
  const makeRow=e=>{
   const [label,sky]=hourlyWeatherLabel(e.code);
   return '<li><time>'+tx(e.time)+'</time><span class="m18-hour-sky" data-sky="'+sky+'">'+
    (sky!=='unknown'?'<img alt="" src="/assets/decorations/decoration-'+(sky==='sun'?'sun':'cloud')+'.svg">':'')+
    tx(label)+'</span><b>'+(Number.isFinite(e.temp)?tx(e.temp)+'°C':'温度未知')+
    '</b><small>'+(Number.isFinite(e.rainChance)?'降雨 '+tx(e.rainChance)+'%':'降雨未知')+'</small></li>';
  };
  const times=period;
  const selected={morning:[8,9,10,11],afternoon:[14,15,16],evening:[18,19,20,21],all:[8,11,14,18]}[times]||[8,11,14,18];
  const chosen=data.hours.filter(h=>selected.includes(Number(h.time?.slice?.(0,2))));
  const rows=(chosen.length?chosen:data.hours).slice(0,4);
  const fresh=forecastTemperatureFresh(local.getTime());
  const temperatureChoices=data.stale||!fresh||form.querySelector('.m18-fields')?.disabled?[]:data.hours.filter(h=>Number.isFinite(h.temp));
  form.m18ForecastSnapshot={city,date,at:local.getTime(),choices:temperatureChoices};
  form.m18ForecastDisplay={city,date,period,stamp,at:local.getTime()};delete output.dataset.m18ForecastOld;
  const opts=temperatureChoices.map(h=>'<option value="'+tx(h.time)+'"'+(rows.find(x=>Number.isFinite(x.temp))?.time===h.time?' selected':'')+'>'+tx(h.time)+' · '+tx(h.temp)+'°C</option>').join('');
  const apply=opts?'<div class="m18-forecast-apply"><label>带入哪个小时 <select data-m18-forecast-choice>'+opts+'</select></label>'+control('带入温度','weather-forecast-use','','tiny')+'</div>':'';
  output.innerHTML='<p class="m18-forecast-stamp">'+tx(city)+' · '+tx(date)+' · <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a></p>'+
   '<ul class="m18-forecast-hours">'+rows.map(makeRow).join('')+'</ul>'+
   (data.hours.length>rows.length?'<details class="m18-forecast-all"><summary>查看这一天的逐时预报</summary><ul>'+data.hours.map(makeRow).join('')+'</ul></details>':'')+apply;
  tell((data.stale?'服务暂不可用，显示缓存 · ':!fresh?'预报已过期，请重新读取或手填 · ':'预报 · ')+'获取于 '+stamp+'。不会自动改动手填条件。');
 }catch(e){if(active()){
  if(keep)tell((e.name==='AbortError'?'读取超时':'暂未取得新预报')+'，显示上次预报 · 获取于 '+shown.stamp+'。仍可手动填写。');
  else{discardDisplay();tell(e.name==='AbortError'?'读取超时，仍可手动填写。':
   e instanceof TypeError||e instanceof SyntaxError?'暂未读取到预报，仍可手动填写。':e.message);}
 }}
 finally{clearTimeout(deadline);if(weatherForecastLoad===ctl){weatherForecastLoad=null;if(button.isConnected)button.disabled=false;}}
}
function useM18ForecastTemperature(){
 const form=app.querySelector('form[data-form=weather]'),choice=app.querySelector('[data-m18-forecast-choice]');
 if(context.page?.id!=='M18'||!form||form.dataset.saving||form.querySelector('.m18-fields')?.disabled||!choice)return;
 const snapshot=form.m18ForecastSnapshot;
 if(!snapshot||snapshot.city!==form.elements.city.value.trim().replace(/市$/,'')||snapshot.date!==form.elements.date.value)return;
 if(!forecastTemperatureFresh(snapshot.at)){
  delete form.m18ForecastSnapshot;
  choice.closest('.m18-forecast-apply')?.remove();
  const status=app.querySelector('[data-m18-forecast-status]');
  if(status){status.hidden=false;status.textContent='这次预报已过期，请重新读取或手填。已填写的条件不变。';}
  return;
 }
 const hour=snapshot.choices.find(x=>x.time===choice.value);
 if(!hour||!Number.isFinite(hour.temp))return;
 form.elements.temp.value=String(hour.temp);
 form.querySelector('.m18-manual').open=true;
 syncM18Suggestion(form);
 const status=form.querySelector('[data-m18-status]');
 delete status.dataset.m18Edited;status.dataset.m18ForecastApplied='yes';status.hidden=false;
 status.textContent='已带入 '+hour.time+' 的温度，可手动修改；不会改动降雨，也还没有保存。';
}
function clearM18Weather(f,reason){
 clearM18Forecast();
 f.elements.temp.value='';f.elements.rain.value='unknown';
 f.querySelector('.m18-manual').open=true;
 const status=f.querySelector('[data-m18-status]');
 delete status.dataset.m18ForecastApplied;
 status.hidden=false;status.textContent=reason+'已更改，请重新填写天气。';
 const previous=app.querySelector('.weather-suggestion');
 if(previous)previous.hidden=true;
}
document.addEventListener('toggle',e=>{
 if(!e.target.matches?.('[data-alert-card]'))return;
 const main=e.target.closest('.m19-main');
 if(!main)return;
 // Maintain one current reminder even if the browser does not group details by name.
 if(e.target.open)for(const other of main.querySelectorAll('[data-alert-card][open]'))if(other!==e.target)other.open=false;
 const selected=main.querySelector('[data-alert-card][open]'),button=main.querySelector('.m19-done');
 const current=main.querySelector('[data-m19-current]'),pending=selected?.dataset.alertState==='pending',title=selected?.dataset.alertTitle||'';
 if(button){button.hidden=!pending;button.dataset.value=selected?.dataset.alertId||'';button.setAttribute('aria-label',pending&&title?'标记「'+title+'」已处理':'标记当前提醒已处理');}
 if(current){current.hidden=!button||!pending||!title;current.textContent=current.hidden?'':'只处理「'+title+'」。 ';}
},true);
document.addEventListener('change',e=>{
 const forecast=e.target.form;
 if(forecast?.dataset.form==='book'&&['format','purchaseSource'].includes(e.target.name))updateBookEditor(forecast);
 if(forecast?.dataset.form==='weather'&&['date','period'].includes(e.target.name)&&e.target.value!==forecast.dataset[e.target.name]){
  forecast.dataset[e.target.name]=e.target.value;clearM18Weather(forecast,e.target.name==='period'?'目标时段':'出行日期');
 }
 if(forecast?.dataset.form==='weather'){if(e.target.name==='date')syncM18Date(forecast);syncM18Suggestion(forecast);}
 if(e.target.matches('.m17-main [name=worn]')){
  const f=e.target.form,check=e.target,rows=[...f.querySelectorAll('[name=laundry]')];
  const match=rows.find(el=>el.value===check.value);
  if(match){match.closest('.m17-wash-row').hidden=!check.checked;match.disabled=!check.checked||match.dataset.eligible!=='yes';if(match.disabled)match.checked=false;}
  const chosen=rows.filter(el=>!el.closest('.m17-wash-row').hidden);
  const before=f.querySelector('.m17-outfit').firstElementChild;
  const next=document.createElement(chosen.length?'div':'p');next.className=chosen.length?'m17-thumbs':'m17-no-thumbs';
  if(chosen.length){next.dataset.count=String(Math.min(4,chosen.length));for(const el of chosen.slice(0,4))next.append(el.parentElement.querySelector('.m15-thumb').cloneNode(true));}
  else next.textContent='选择本次穿过的衣物';
  before.replaceWith(next);
 }
 if(e.target.matches('[data-m14-season]')&&context.page?.id==='M14'){
  const u=new URL(context.url),value=e.target.value;
  seasons.includes(value)?u.searchParams.set('season',value):u.searchParams.delete('season');
  navigateOutfitFilters(u);return;
 }
 const editor=e.target.closest('#m11-editor'),summary=editor?.querySelector('[data-m11-fit]');
 if(summary&&['fit','care'].includes(e.target.name))summary.textContent=(editor.elements.fit.value||'待复查')+' · '+(editor.elements.care.value||'洗护待确认');
 const f=e.target.closest('form[data-form=export-records]');
 if(!f||!['format','assets','from','to'].includes(e.target.name))return;
 if(['from','to'].includes(e.target.name))reportDateError(f);
 if(e.target.name==='format'){
  const assets=f.elements.assets;
  assets.disabled=f.elements.format.value==='csv';
 }
 updateReportScope(f);
});
function rememberM18City(form){
 if(form?.dataset.form!=='weather'||form.m18CityBefore||form.dataset.saving)return;
 const fields=form.elements,status=form.querySelector('[data-m18-status]');
 form.m18CityBefore={city:fields.city.value,temp:fields.temp.value,rain:fields.rain.value,date:fields.date.value,period:fields.period.value,
  manualOpen:form.querySelector('.m18-manual').open,statusHidden:status.hidden,statusText:status.textContent,statusEdited:status.dataset.m18Edited};
}
document.addEventListener('focusin',e=>{
 if(e.target.name==='city')rememberM18City(e.target.form);
});
document.addEventListener('input',e=>{
 const input=e.target;
 syncM17Date(input);
 syncNativePeriod(input);
 syncM39TemporalField(input);
 if(input.form?.id==='m11-editor'&&input.name==='color'){
  const marker=input.form.querySelector('[data-m11-color]'),swatch=garmentColorSwatch(input.value);
  if(marker){marker.hidden=!swatch;if(swatch)marker.style.setProperty('--m11-color',swatch);else marker.style.removeProperty('--m11-color');}
 }
 if(input.form?.id==='m11-editor'&&input.name==='material'){
  const badge=input.form.querySelector('.m11-unconfirmed');
  if(badge)badge.hidden=!!input.value.trim();
 }
 if(input.form?.dataset.form==='catalog-add'&&['isbn','manualCatalog'].includes(input.name)){
  const f=input.form,proof=f.querySelector('[data-catalog-proof]');
  if(proof)proof.textContent=f.elements.manualCatalog.checked?'将按手动登记保存，不保留查询凭据或来源链接。':
   isbnKey(f.elements.isbn.value)!==f.dataset.lookupISBN?'ISBN 已更改。请重新查询，或勾选手动登记。':'Open Library 已匹配 ISBN。修改书名等字段会标为手动。';
 }
 if(input.form?.dataset.form==='weather'&&input.name==='city'&&input.value.trim()!==input.form.dataset.city){
  input.form.dataset.city=input.value.trim();clearM18Weather(input.form,'城市');
 }
 if(input.form?.dataset.form==='weather'){
  if(input.name==='date')syncM18Date(input.form);
  const status=input.form.querySelector('[data-m18-status]');
  if(input.name==='temp'&&status?.dataset.m18ForecastApplied==='yes'){
   delete status.dataset.m18ForecastApplied;status.hidden=true;
  }
  syncM18Suggestion(input.form);
 }
 if(input.matches('[data-m15-search]')){
  const matchesText=garmentSearchMatcher(input.value,{includeSeason:true});let matches=0;
  for(const row of sheet.querySelectorAll('[data-m15-match]')){
   const garment=one('garments',row.dataset.value);
   row.hidden=!garment||!matchesText(garment);if(!row.hidden)matches++;
  }
  const hint=sheet.querySelector('[data-m15-no-match]');if(hint)hint.hidden=!!matches;
 }else if(input.name==='scene'&&input.closest('#m15-editor')){
  const label=app.querySelector('[data-m15-scene-label]');if(label)label.textContent=input.value.trim()||'添加场景';
 }
});
document.addEventListener('invalid',e=>{if(e.target.closest('#m11-editor,.m17-main,.m18-form,#m23-editor'))for(let node=e.target.closest('details');node;node=node.parentElement.closest('details'))node.open=true;},true);
document.addEventListener('submit',e=>submitted(e).catch(x=>pop(x.message)));
function renderHelpWithoutHousehold(session){
 if(!manifest)return false;
 const target=match(new URL(location.href));
 if(target.page?.id!=='M50')return false;
 // Public help does not depend on a working login or on private household records.
 context=target;
 publicHelpOnly=startupBlocked=true;
 const display=readDeviceDisplay(session?.account?.id);
 document.documentElement.dataset.scale=display.displayScale;
 document.documentElement.dataset.motion=display.motion;
 app.innerHTML='<main class="m50-main">'+view({...target,settingsIdentity:session||{mode:'mail',account:null},appVersion:manifest.appVersion})+'</main>';
 pageFrame(target);
 const hash=target.url.hash.slice(1);
 if(hash)requestAnimationFrame(()=>document.getElementById(hash)?.scrollIntoView());
 return true;
}
let firstSession;
try{
 if(!manifest){firstRead.abort();startupFallback();}
 else if(match(new URL(location.href)).page?.id==='M50'){
  // Direct help is public. Give the session a short chance to choose
  // the appropriate back link, but never make help wait for a stalled login.
  let timer;
  const budget=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),800);});
  const initial=await Promise.race([firstSessionRead,budget]).finally(()=>clearTimeout(timer));
  if(initial?.ok){firstSession=initial.session;userFlow.session=firstSession;}
  else if(!initial)firstRead.abort();
  renderHelpWithoutHousehold(firstSession);
 }else{
  const initial=await firstSessionRead;
  if(!initial.ok)throw initial.error;
   firstSession=initial.session;userFlow.session=firstSession;
   syncCDN(firstSession);
   await init(firstSession.mode==='local'||!!firstSession.account?.home,firstRead.signal,householdReadScope(firstSession));
  render();
 }
}catch{if(!renderHelpWithoutHousehold(firstSession))startupFallback();}finally{clearTimeout(firstReadTimer);}
