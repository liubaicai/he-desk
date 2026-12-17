import {privacyOriginPath} from './settings-origin.mjs';
import {A,tx} from './store.mjs';
export const userFlow={session:{},page:null,address:'',consent:false,loginCodes:new Map(),setupEdits:{},inviteLink:null,inviteId:null,inviteExpires:null,invitePending:new Set()};
const nav=(url,label,type='')=>`<a href="${tx(url)}" class="btn ${type}">${label}</a>`;
const button=(a,label,type='',v='')=>`<button type="button" class="btn ${type}" data-action="${a}" data-value="${tx(v)}">${label}</button>`;
const form=(n,contents,busy=false,accountId='')=>`<form class="family-form" data-form="family-${n}"${busy?' aria-busy="true"':''}${accountId?' data-account="'+tx(accountId)+'"':''}>${contents}</form>`;
const field=(name,label,value='',attrs='',type='text')=>`<label class="field">${label}<input type="${type}" name="${name}" value="${tx(value)}" ${attrs}></label>`;
const submit=(label,type='primary')=>`<button class="btn ${type}" type="submit">${label}</button>`;
const card=(label,x)=>`<section class="family-card"><h2>${label}</h2>${x}</section>`;
const role=r=>({admin:'管理员',editor:'编辑',viewer:'只读'}[r]||'未加入');
const date=d=>new Intl.DateTimeFormat('zh-CN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Shanghai'}).format(d);
const avatar=(face=false)=>`<img class="family-avatar" alt="" src="${A}${face?'samples/avatars/sample-avatar-toddler-thumb.webp':'brand/mark-light.svg'}">`;
const whale=`<img src="${A}decorations/prop-whale-plush.webp" alt="" class="family-whale">`;
const hero=title=>`<section class="family-hero">${whale}<h1>${title}</h1></section>`;
const safeRoute=(routes,value)=>{
 if(!value||!/^\/(?!\/)/.test(value)||/\\|[\u0000-\u001f]/.test(value))return '/today';
 try{const u=new URL(value,location.origin),bits=u.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  if(bits.some(x=>/[\/\\\x00-\x1f\x7f]/.test(x)))return '/today';
  if(u.origin===location.origin&&!['/auth/login','/onboarding'].includes('/'+bits.join('/'))&&routes.some(r=>r.bits.length===bits.length&&r.bits.every((b,i)=>b.startsWith(':')?bits[i]:b===bits[i])))return u.pathname+u.search+u.hash;
 }catch{}return '/today';
};
export async function familyRequest(path,input,signal,headers={}){
 const r=await fetch('/api/family/'+path,input===undefined?{signal,headers}:{method:'POST',signal,headers:{'content-type':'application/json',...headers},body:JSON.stringify(input)});
 const x=await r.json();if(!r.ok)throw Object.assign(Error(x.error||'未能打开家庭资料'),{status:r.status,retryAfter:x.retryAfter});return x;
}
let sessionRead=0;
export async function refreshUser(signal){
 const ticket=++sessionRead,before=userFlow.session;
 const current=()=>ticket===sessionRead&&userFlow.session===before;
 let next;
 try{next=await familyRequest('session',undefined,signal);}
 catch(error){if(!current())return null;throw error;}
 if(!current())return null;
 if(signal?.aborted)throw signal.reason;
 userFlow.session=next;
 return next;
}
export function flowDestination(ctx,routes){
 const s=userFlow.session,{account:u}=s,p=ctx.url.pathname, id=ctx.page?.id;
 const back=ctx.url.pathname+ctx.url.search+ctx.url.hash;
 const login='/auth/login?returnTo='+encodeURIComponent(back);
 if(p==='/')return u?.home?'/today':s.mode==='local'||!u?'/auth/login':'/onboarding';
 if(id==='M06'&&s.mode==='mail'&&u){const target=safeRoute(routes,ctx.url.searchParams.get('returnTo'));return u.home||target.startsWith('/invite/')?target:'/onboarding';}
 if(id==='M07'){
  if(s.mode==='mail'&&!u)return login;
  if(u?.home)return '/today';
  const requested=ctx.url.searchParams.get('step'),step=setupStep(ctx);
  if(requested&&requested!==step)return '/onboarding?step='+step;
  return null;
 }
 if(['M06','M42','M50','M51'].includes(id))return null;
 if(s.mode==='mail'&&!u)return login;
 if(s.mode==='mail'&&!u.home)return '/onboarding';
 return null;
}
export const isFamily=c=>['M06','M07','M41','M42','M49'].includes(c.page?.id);
const roleOptions=(current,includeAdmin=false)=>[...(includeAdmin?['admin']:[]),'editor','viewer'].map(r=>`<option value="${r}" ${r===current?'selected':''}>${role(r)}</option>`).join('');
const groupLink=(label,href)=>`<a class="family-row" href="${tx(href)}"><span>${label}</span><b aria-hidden="true">›</b></a>`;

const loginMark=(path)=>`<svg class="m06-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
const envelope=loginMark('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4.5 7 7.5 6 7.5-6"/>');
const shield=loginMark('<path d="M12 2.8 21 6v5.2c0 4.5-3.8 7.9-9 10-5.2-2.1-9-5.5-9-10V6l9-3.2Z"/><path d="m8.3 11.8 2.5 2.5 5-5"/>');
const loginAssets=`<div class="m06-art" aria-hidden="true"><img src="${A}backgrounds/bg-login-house-art.webp" width="760" height="280" alt=""></div>`;
export const loginPolicies={
 privacy:['隐私政策','家长邮箱用于登录和创建账号。家庭数据、照片原图和预览保存在小屋服务的数据库；未接入外部图片识别。邀请链接只有家长主动分享才会发给他人。'],
 terms:['服务条款','小屋供家庭管理衣物、图书及成长记录。请妥善保管验证码和邀请链接，只分享给你信任的人。3D 试穿是样式预览，不用于判断合身或实际尺寸。']
};
function login(c){
 const s=userFlow.session,local=s.mode==='local',back=c.url.searchParams.get('returnTo');
 return loginAssets+`<section class="family-welcome m06-welcome"><h1>欢迎回到小鲸成长屋</h1><p>用邮箱，安心开启家庭小屋</p></section>`+
 (local?`<div class="family-local"><b>当前是本机模式</b><small>不用邮箱，不会把家庭资料传到外部。</small></div>`+
     nav(s.account?.home?'/today':'/onboarding',s.account?.home?'进入我的小屋':'建立本机小屋','primary family-cta')+(!s.account?.home?nav('/today','先看看演示','family-secondary'):'')+
     `<p class="family-help"><a href="/help#privacy">隐私及服务说明</a></p>`:
  form('login',`<div class="m06-fields">
   <div class="m06-field">${envelope}<label>家长邮箱<input type="email" name="email" value="${tx(userFlow.address)}" required autocomplete="email" autocapitalize="none" spellcheck="false" maxlength="254" placeholder="输入家长邮箱"></label></div>
   <div class="m06-field">${shield}<label>验证码<input type="text" name="code" required inputmode="numeric" maxlength="6" pattern="[0-9]{6}" autocomplete="one-time-code" placeholder="输入 6 位验证码" aria-describedby="m06-code-status"></label>${button('family-code','发送验证码','tiny m06-send')}</div>
  </div>
  <div id="m06-code-status" class="family-code-status" role="status"></div>
  ${submit('验证并登录','primary family-cta')}
  <p class="m06-account-note">首次验证将创建家长账号</p>
  <div class="m06-consent"><label class="m06-consent-choice"><input type="checkbox" id="m06-consent" name="consent" required ${userFlow.consent?'checked':''}><span>我已阅读并同意</span></label><span class="m06-policy-links">${button('family-policy','《隐私政策》','m06-policy','privacy')} 和 ${button('family-policy','《服务条款》','m06-policy','terms')}</span></div>
  <div class="m06-recover"><span>验证码失效？</span>${button('family-code','重新获取','m06-policy m06-resend','recover')}</div>
  <input type="hidden" name="returnTo" value="${tx(back)}">`));
}
export const setupSteps=['family','child','preferences'];
export const setupAvatars={toddler:'samples/avatars/sample-avatar-toddler-thumb.webp',whale:'decorations/prop-whale-plush.webp'};
export const setupDraft=()=>({...userFlow.session.draft,...userFlow.setupEdits});
export const displaySetupMonth=(value)=>/^\d{4}-\d{2}$/.test(value||'')?value.slice(0,4)+'年'+value.slice(5)+'月':'选择出生月份';
const setupMonth=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit'}).format(new Date());
export const setupBirthIsValid=value=>/^\d{4}-(0[1-9]|1[0-2])$/.test(value||'')&&value>='1900-01'&&value<=setupMonth();
function nativeTemporalInput(type){
 if(typeof document==='undefined')return true;
 const input=document.createElement('input');input.type=type;input.value='invalid';
 return input.type===type&&input.value==='';
}
export const setupNativeMonth=()=>nativeTemporalInput('month');
export const setupNativeDate=()=>nativeTemporalInput('date');
export const manualRecordDate=(value,{id='',label='',describedBy=''}={})=>
 `<input class="date-text-fallback record-date-text" type="text" name="date"${id?' id="'+tx(id)+'"':''}${label?' aria-label="'+tx(label)+'"':''}${describedBy?' aria-describedby="'+tx(describedBy)+'"':''} value="${tx(value)}" placeholder="YYYY-MM-DD" title="日期格式：年-月-日" maxlength="10" required>`;
export function setupStep(c){
 const d=setupDraft(),requested=c.url.searchParams.get('step'),i=setupSteps.indexOf(requested);
 const hasBirth=setupBirthIsValid(d.birth);
 if(!d.name?.trim())return 'family';
 const childReady=!!d.nickname?.trim()&&hasBirth;
 if(i<0)return childReady?'preferences':'child';
 return i===2&&!childReady?'child':setupSteps[i];
}
function setup(c){
 const d=setupDraft(),step=setupStep(c),i=setupSteps.indexOf(step);
 const preset=d.avatarPreset==='whale'?'whale':'toddler';
 const thumb=`<img id="m07-avatar-img" src="${A+setupAvatars[preset]}" alt="">`;
 const house=()=>`<div class="m07-house${step==='child'?' m07-house-original':''}" aria-label="当前小屋名">${step==='child'?`<img class="m07-cabinet-art" src="${A}backgrounds/bg-onboarding-child-cabinet.webp" width="325" height="242" alt="">`:`<img src="${A}decorations/prop-house-lamp-thumb.webp" alt=""><img src="${A}decorations/prop-whale-plush.webp" alt="">`}<div><small>家庭名</small><b data-m07-house>${tx(d.name||'我的小屋')}</b></div></div>`;
 const row=(label,hint,art,element)=>`<span class="m07-summary"><img src="${A}backgrounds/bg-onboarding-child-${art}.webp" alt=""><span><b>${label}</b><small>${hint}</small></span>${element}</span>`;
 const birth=step==='child'&&(setupNativeMonth()
  ?`<label class="field">出生月份<span class="m07-birth"><input type="month" name="birth" value="${tx(d.birth)}" required min="1900-01" max="${setupMonth()}"><span aria-hidden="true" data-m07-month>${displaySetupMonth(d.birth)}</span><b aria-hidden="true">⌄</b></span></label>`
  :`<label class="field">出生月份<input type="text" name="birth" value="${tx(d.birth)}" pattern="[0-9]{4}-(0[1-9]|1[0-2])" maxlength="7" placeholder="YYYY-MM" title="请输入年月，例如 2024-06" aria-describedby="m07-birth-example" autocomplete="off" required><small id="m07-birth-example">格式：年-月，例如 2024-06</small></label>`);
 const select=(name,label,options,selected)=>`<label class="field">${label}<select name="${name}">${options.map(([value,text])=>`<option value="${value}" ${value===selected?'selected':''}>${text}</option>`).join('')}</select></label>`;
 const parts=[
  `<section class="m07-panel"><h2>给小屋起个名字</h2>${field('name','家庭名称',d.name,'required maxlength="40" placeholder="比如：小鲸的家"')}<small>这是家人加入后看到的名字。</small></section>`,
  `<section class="m07-child" aria-label="宝贝资料">
    <div class="m07-avatar"><button class="m07-avatar-pick" type="button" data-action="family-avatar" aria-label="选择内置头像">${thumb}<span aria-hidden="true">✦</span></button><small>头像可跳过</small><input type="hidden" name="avatarPreset" value="${preset}"></div>
    <div class="m07-entry">${field('nickname','昵称',d.nickname,'required maxlength="32" placeholder="比如：小鲸"')}${birth}<small>ⓘ 不需要填写具体生日</small></div>
   </section>
   <details class="m07-panel m07-measure" ${d.height||d.weight?'open':''}><summary>${row('身高体重 · 选填','记录宝贝的成长情况，后续可随时补充','measure','<b aria-hidden="true" class="m07-chevron">⌄</b>')}</summary>
   <div class="spread">${field('height','身高（厘米）',d.height,'inputmode="decimal" min="20" max="250" step="0.1"','number')}${field('weight','体重（公斤）',d.weight,'inputmode="decimal" min="0.5" max="250" step="0.1"','number')}</div></details>
   <button type="submit" class="m07-panel m07-next-note">${row('天气城市与偏好 · 下一步','设置所在城市和显示偏好','weather','<b aria-hidden="true">›</b>')}</button>`,
  `<section class="m07-panel"><h2>天气城市与偏好</h2>${field('city','所在城市（选填）',d.city,'maxlength="32" placeholder="手动输入城市"')}<small>不会请求定位，天气仍由你手动填写。</small></section>
   <section class="m07-panel"><h2>显示偏好（选填）</h2><div class="spread">
   ${select('displayScale','字体',[['normal','标准'],['large','大字']],d.displayScale||'normal')}
   ${select('motion','动态效果',[['normal','标准'],['reduce','减少动态']],d.motion||'normal')}</div></section>`
 ];
 return `<div class="m07-hint">${!c.url.searchParams.get('step')&&userFlow.session.draft?.name?'已恢复上次保存的小屋草稿，可返回修改':'返回不丢草稿，保存后可继续完善'}</div>
 <ol class="m07-steps" aria-label="建立小屋进度">${['家庭','宝贝','偏好'].map((label,n)=>`<li ${i===n?'aria-current="step"':''}><i>${n<i?'✓':n+1}</i>${label}</li>`).join('')}</ol>
 <h1 class="m07-title">${step==='child'?'<span class="m07-child-title">先认识一下小宝贝</span>':i===0?'给小屋起个名字':'让小屋更顺手'}</h1>`+
 form('setup',`<input type="hidden" name="step" value="${step}">${parts[i]}${house()}
 <p class="m07-status" role="status"></p>${submit(['继续，认识宝贝 →','继续，设置偏好 →','完成，进入小屋 →'][i],'primary family-cta')}
 ${button('family-paste','我有家庭邀请 ›','m07-invite')}`);
}
export function inviteScope(session=userFlow.session){
 const a=session?.account;return session?.mode==='mail'&&a?.id&&a.home&&a.role==='admin'?JSON.stringify([a.id,a.home]):null;
}
const familyMarks={
 members:'<circle cx="12" cy="7" r="3"/><path d="M6 20v-2a6 6 0 0 1 12 0v2zM5 6a3 3 0 0 0 0 6m14-6a3 3 0 0 1 0 6M4 15a4 4 0 0 0-2 4v1m18-5a4 4 0 0 1 2 4v1"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
 admin:'<path d="m3 7 4 3 5-5 5 5 4-3-3 11H6zM6 21h12"/>',
 editor:'<path d="m13 5 6 6M4 20l5-1L21 7l-5-5L4 14z"/>',
 viewer:'<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/>',
 mobile:'<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 5h2m-2 13h2"/>',
 tablet:'<rect x="4.5" y="2.5" width="15" height="19" rx="2"/><path d="M11 18.5h2"/>',
 desktop:'<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M12 17v3m-4 0h8"/>',
 signout:'<path d="M11 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h6m5-12 4 4-4 4m-7-4h11"/>',
 arrow:'<path d="m9 6 6 6-6 6"/>',
 link:'<path d="m9 15 6-6m-8 3-3 3a3.5 3.5 0 0 0 5 5l4-4m-2-8 4-4a3.5 3.5 0 0 1 5 5l-3 3"/>'
};
const familyMark=kind=>'<svg class="m41-mark m41-mark-'+kind+'" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(familyMarks[kind]||'')+'</svg>';
export function familyInviteRows(invites){
 const mark=familyMark('mail');
 return '<h2>'+mark+'待接受邀请（'+invites.length+'）</h2>'+
  (invites.map(x=>'<div class="m41-person"><span class="m41-mail-medallion">'+mark+'</span><span class="grow"><strong>家庭成员邀请</strong><small>'+role(x.role)+'邀请 · 有效至 '+date(x.expires)+'</small></span>'+button('family-revoke','撤销','tiny m41-revoke',x.id)+'</div>').join('')||'<p>还没有待接受邀请。</p>');
}
function members(){
 const v=userFlow.page,u=userFlow.session.account;
 if(!v)return '<p class="family-soft">正在加载家庭成员…</p>';
 const admin=v.managed&&v.role==='admin',isLocal=!v.managed,generating=userFlow.invitePending.has(inviteScope());
 const locked=generating?' disabled':'';
 const mark=(kind)=>'<img src="'+A+'icons/'+kind+'.svg" alt="">';
 const prop=(kind,c)=>'<img class="'+c+'" src="'+A+'decorations/'+kind+'.webp" alt="">';
 const why={admin:'可管理家庭、成员与邀请',editor:'可查看、添加与编辑家庭内容',viewer:'仅可查看共享内容，不能编辑'};
 const rename=admin||isLocal&&u?.home?'<details class="m41-rename"><summary aria-label="编辑小屋名称"><span>'+mark('edit')+'编辑</span></summary>'+form('rename',field('name','小屋名称',v.name,'required maxlength="40"')+'<p class="m49-hint" role="status" data-m41-rename-status hidden></p>'+submit('保存名称','tiny'))+'</details>':'';
 return '<section class="m41-home">'+prop('prop-oak-plank-thumb','m41-plank')+prop('m41-home-left-original','m41-home-left')+prop('m41-home-right-original','m41-home-right')+
 '<div class="m41-home-name"><h1>'+tx(v.name||'本机小屋')+'</h1>'+rename+
 (isLocal&&!u?.home?nav('/onboarding','设置小屋','tiny'):'')+'</div></section>'+
 '<section class="m41-box"><h2>'+familyMark('members')+'已加入（'+v.members.length+'）</h2>'+
 v.members.map(m=>'<div class="m41-person">'+avatar()+'<span class="grow"><strong>'+tx(m.nickname)+(m.id===u?.id?'（我）':'')+'</strong><span class="m41-role is-'+m.role+'">'+familyMark(m.role)+role(m.role)+'</span><small>'+why[m.role]+'</small></span>'+
 (admin?button('family-role',mark('chevron-right')+'<span class="m41-visually-hidden">管理 '+tx(m.nickname)+'</span>','tiny m41-member',m.id):'')+'</div>').join('')+'</section>'+
 (isLocal?'<p class="family-soft">目前只供此设备使用。家庭邀请需要启用邮箱登录。</p>':!admin?'<p class="family-soft">仅家庭管理员可查看完整成员及管理邀请。</p>':
 '<section class="m41-box" data-m41-invites>'+familyInviteRows(v.invites)+'</section>'+
 '<section class="m41-box m41-invite"><h2>邀请新成员</h2>'+
 form('invite','<fieldset><legend>选择成员角色</legend><div class="m41-role-picks">'+
 [['editor','可查看、添加与编辑'],['viewer','仅可查看共享内容']].map(([r,label])=>'<label><input type="radio" name="role" value="'+r+'"'+(r==='editor'?' checked':'')+locked+'>'+familyMark(r)+'<strong>'+role(r)+'</strong><small>'+label+'</small></label>').join('')+'</div></fieldset>'+
 '<details class="m41-invite-extra"><summary>有效期与指定邮箱</summary>'+field('email','指定接收邮箱（选填）','','maxlength="254"'+locked,'email')+
 '<label class="field">有效期<select name="days"'+locked+'><option value="1">1 天</option><option value="3">3 天</option><option value="7" selected>7 天</option></select></label></details>'+
 '<button type="submit" class="btn primary family-cta"'+locked+'>'+familyMark('link')+'生成邀请链接</button><p role="status" data-m41-invite-progress'+(generating?'':' hidden')+'>'+(generating?'正在生成邀请链接，请稍等。':'')+'</p><small class="m41-share-note">'+mark('info')+'链接需手动分享，不会自动发送。</small>',generating)+
 (userFlow.inviteLink&&v.invites.some(x=>x.id===userFlow.inviteId)?'<div class="m41-share-result"><label class="field">邀请链接<input id="family-share" readonly value="'+tx(userFlow.inviteLink)+'"></label>'+
 (userFlow.inviteExpires?'<small>有效至 '+date(userFlow.inviteExpires)+'</small>':'')+button('family-copy','复制链接','tiny')+'</div>':'')+
 '<p class="m41-admin-note">'+mark('warning')+'至少保留一位管理员。</p></section>')+
 '<footer class="m41-footer">'+prop('m41-footer-books-original','m41-footer-books')+prop('m41-footer-whale-original','m41-footer-whale')+
 (v.managed?button('family-leave','退出此家庭','family-secondary m41-leave'):'')+'</footer>';
}
const invitePerson=loginMark('<circle cx="12" cy="7" r="4"/><path d="M4 22v-1a8 8 0 0 1 16 0v1"/>');
const inviteInfo=loginMark('<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8v.1"/>');
const inviteIcon=(svg,kind)=>'<span class="m42-mark m42-mark-'+kind+'" aria-hidden="true">'+svg+'</span>';
const inviteErrors={missing:'找不到邀请链接',revoked:'这份邀请已经撤销',expired:'这份邀请已经过期',used:'这份邀请已经被使用',other:'你已加入另一个家庭，请先处理原家庭归属',mismatch:'这个邀请与当前登录邮箱不匹配'};
function invitation(c){
 const x=userFlow.page,s=userFlow.session,back=c.url.pathname;
 const art='<section class="m42-art"><img src="'+A+'backgrounds/bg-invite-outdoor-art.webp" width="985" height="329" alt=""><h1><span>一起记录成长</span></h1></section>';
 if(!x)return art+'<p class="family-soft" role="status">正在核对邀请…</p>';
 if(!['valid','member'].includes(x.status)){
  const canSwitch=['mismatch','other'].includes(x.status);
  return art+'<section class="m42-card m42-invalid"><h2>无法加入家庭</h2><p>'+tx(inviteErrors[x.status]||'暂时无法读取邀请')+'</p>'+
  (canSwitch?'<small>仅在改用另一个家长账号时切换；不会退出原来的家庭。</small>':'<small>如仍需加入，请让家庭管理员重新分享有效链接。</small>')+'</section>'+
  (canSwitch?button('family-switch','切换账号','primary family-cta m42-cta',back):'')+nav('/','返回小屋','family-secondary m42-secondary');
 }
 const limits=x.role==='viewer'?'加入后可查看共享家庭记录，不能修改。':'加入后可查看、添加和编辑共享内容。';
 const house='<img src="'+A+'brand/mark-light.svg" alt="">';
 if(x.status==='member'){
  const current=x.memberSession?.account,showRole=current?.id===s.account?.id&&current?.home&&['admin','editor','viewer'].includes(current.role);
  return art+'<section class="m42-card"><header>'+inviteIcon(house,'house')+'<h2>'+tx(x.name)+'</h2><span class="m42-valid">已加入</span></header>'+
   '<div class="m42-info"><p>'+inviteIcon(inviteInfo,'note')+'<span>你已是这个小屋的成员，不需要再次确认。</span></p>'+
   (showRole?'<div>'+inviteIcon(shield,'role')+'<span class="m42-label">当前角色：</span><b>'+role(current.role)+'</b></div>':'')+'</div></section>'+
   '<a data-native class="btn primary family-cta m42-cta" href="'+tx(back)+'">重试载入小屋</a>';
 }
 return art+'<section class="m42-card"><header>'+inviteIcon(house,'house')+'<h2>'+tx(x.name)+'邀请你加入</h2><span class="m42-valid">邀请有效</span></header>'+
 '<div class="m42-info"><div>'+inviteIcon(invitePerson,'person')+'<span class="m42-label">邀请者：</span><strong>'+tx(x.inviter)+'</strong></div><div>'+inviteIcon(shield,'role')+'<span class="m42-label">授予角色：</span><b>'+role(x.role)+'</b></div>'+
 '<p>'+inviteIcon(inviteInfo,'note')+'<span>'+limits+'</span></p><small>邀请有效至 '+date(x.expires)+'。加入前不会读取小屋资料。</small></div></section>'+
 (s.mode==='local'?'<p class="family-soft">本机模式不能加入其他家庭。</p>':
 (s.account?'<div class="m42-account">'+avatar()+'<strong>'+tx(s.account.nickname||'当前家长')+'</strong><span>已登录</span>'+button('family-switch','切换账号','tiny',back)+'</div>'+
 button('family-accept','确认加入家庭','primary family-cta m42-cta',c.id)+'<p class="family-soft" data-m42-accept-status role="status" hidden></p><div data-m42-recheck hidden>'+button('family-recheck-invite','重新核对邀请','family-secondary m42-secondary',c.id)+'</div>':
 nav('/auth/login?returnTo='+encodeURIComponent(back),'先登录家长账号','primary family-cta m42-cta')))+nav('/','暂不加入','family-secondary m42-secondary');
}
export function accountDeviceContent(c){
 const v=userFlow.page,local=userFlow.session.mode==='local';
 const devices=[...(v?.devices||[])].sort((a,b)=>Number(!!b.current)-Number(!!a.current));
 const deviceIcon=x=>familyMark(/iPad|平板/i.test(x.device)?'tablet':/iPhone|Android|手机/i.test(x.device)?'mobile':'desktop');
 const device=c.devicesError?'<p class="m49-hint" role="status">暂时读不到登录设备，并不表示没有其他会话。'+nav('/settings/account','重试读取','tiny m49-devices-retry')+'</p>':v?'':'<p class="m49-hint" role="status">正在读取登录设备…</p>';
 return '<h2>'+familyMark('desktop')+'登录设备</h2>'+(local?'<p class="m49-hint">当前仅在本机使用，没有可远程退出的登录设备。</p>':'<p class="m49-hint" data-m49-feedback role="status"'+(c.deviceFeedback?'':' hidden')+'>'+tx(c.deviceFeedback||'')+'</p>'+device+
 devices.map(x=>'<details class="m49-device" name="m49-device-detail"><summary>'+deviceIcon(x)+'<span class="m49-device-info"><strong>'+tx(x.device||'浏览器')+'</strong><small>登录于 '+date(x.created)+'</small></span>'+
 (x.current?'<span class="m49-device-current">当前设备</span>':'')+familyMark('arrow')+'</summary><p class="m49-hint">'+
 (x.current?'这是此页面的登录会话。退出其他设备不会结束当前会话。':'这是另一条登录会话。退出其他设备会结束该会话，不会删除家庭资料。')+'</p></details>').join('')+
 (devices.some(x=>!x.current)?button('family-devices',familyMark('signout')+'<span>退出其他设备</span>'+familyMark('arrow'),'m49-signout-others'):v?'<p class="m49-hint">没有其他有效会话。</p>':''));
}
function account(c){
 const u=userFlow.session.account,local=userFlow.session.mode==='local',admin=u?.role==='admin';
 const mark=k=>'<img class="icon" src="/assets/icons/'+k+'.svg" alt="">';
 const art=k=>'<img class="m49-prop" src="/assets/decorations/'+k+'.webp" alt="">';
 const verified=!local&&!!u?.email,illustration=verified&&u.email.length<=32;
 const loginState=verified?'<span class="m49-verified"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="currentColor"/><path d="m4.7 8.1 2 2 4.4-4.4" fill="none" stroke="white" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>已验证</span>':'<span class="m49-verified is-neutral">'+(local?'本机使用':'未登录')+'</span>';

 const warning='<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M10 4 2 19a1 1 0 0 0 1 1.5h18a1 1 0 0 0 1-1.5L14 4a2.3 2.3 0 0 0-4 0Z"/><path d="M12 9v4m0 3.8h.01"/></svg>';
 const group=(title,key,body)=>'<section class="m49-card"><h2>'+(key==='warning'?warning:mark(key))+title+'</h2>'+body+'</section>';
 const emailLabel=value=>tx(value).replace('@','<wbr>@');
 const row=(title,value,tail='')=>'<div class="m49-row">'+familyMark('mail')+'<strong>'+title+'</strong><span>'+emailLabel(value)+'</span>'+tail+'</div>';
 const link=(title,url,key)=>'<a class="m49-link" href="'+url+'">'+mark(key)+title+mark('chevron-right')+'</a>';
 const nick=!local?'<details class="m49-details m49-nick"><summary>'+inviteIcon(invitePerson,'person')+'<strong>家长昵称</strong><span class="m49-value">'+tx(u?.nickname||'家长')+'</span>'+mark('chevron-right')+'</summary>'+
  form('nickname',field('nickname','家长昵称',u?.nickname,'maxlength="32" required')+'<p class="m49-hint" data-m49-nickname-status role="status" hidden></p>'+submit('保存昵称','tiny'),false,u?.id)+'</details>':'';
 return '<section class="m49-identity'+(illustration?' m49-identity-reference':!local&&u?.email?' m49-identity-wide':'')+'">'+avatar()+'<div><h1>'+tx(u?.nickname||'家长')+'</h1><p>'+emailLabel(u?.email||'无邮箱会话')+'</p>'+loginState+'</div>'+(illustration?'<img class="m49-original-art" src="/assets/decorations/m49-account-original.webp" alt="" width="287" height="226">':local?art('prop-whale-plush'):'')+'</section>'+
 group('账号信息','observation',nick+row('登录邮箱',u?.email||'本机模式 · 无邮箱会话',!local?button('family-security','更换','tiny m49-email-change','change-email'):'')+
 '<a class="m49-link m49-household" href="/settings/family">'+mark('nav-growth-outline')+'<strong>所属家庭</strong><span class="m49-value">'+tx(u?.name||'未加入')+'</span>'+mark('chevron-right')+'</a>')+
 '<section class="m49-card" data-m49-devices tabindex="-1">'+accountDeviceContent(c)+'</section>'+
 (!local?button('family-logout','退出登录','family-secondary m49-logout'):'')+
 group('注销账号','warning','<p class="m49-danger-note">'+(local?'本机模式未创建邮箱账号。':admin?'若是唯一管理员，注销前需先交接家庭管理权。':'注销本人账号不会删除共享家庭资料。')+'</p><details class="m49-details m49-delete"><summary>查看注销说明</summary><p class="m49-hint">注销本人账号不会删除共享家庭数据。唯一管理员需先交接管理权。</p>'+
 (local?'<p class="m49-hint">本机模式未创建邮箱账号。</p>':(admin?link('先查看家庭成员与管理权','/settings/family','nav-growth-outline'):'')+button('family-security','验证并注销本人账号','tiny danger','delete-account'))+'</details>')+
 '<p class="m49-foot">共享资料不会因退出登录而删除。 '+((local||admin)?nav('/settings/data','导出记录','tiny'):'')+'</p>';
}
const titles={M06:'小鲸成长屋 · 家长登录',M07:'建立小屋',M41:'家庭成员',M42:'小鲸成长屋',M49:'家长账号'};
export function familyView(c){
 const id=c.page.id;
 let content=({M06:login,M07:setup,M41:members,M42:invitation,M49:account})[id](c);
 if(id==='M49'){
  const privacy=privacyOriginPath(c.url?.searchParams);
  return '<header class="family-header m49-head"><a href="'+(privacy||'/settings')+'" aria-label="'+(privacy?'返回隐私设置':'返回设置')+'">'+familyMark('arrow')+'</a><b>家长账号</b></header><main class="family-main family-M49" aria-label="家长账号与安全">'+content+'</main>';
 }
 if(id==='M42')return '<header class="family-header m42-head"><a href="/" aria-label="返回">‹ 返回</a><img src="'+A+'decorations/m42-brand-original.webp" alt="小鲸成长屋"></header><main class="family-main family-M42" aria-label="接受家庭邀请">'+content+'</main>';
 if(id==='M41')return '<header class="family-header m41-head"><a href="/settings" aria-label="返回设置"><img src="'+A+'icons/back.svg" alt=""></a><b>家庭成员</b><img src="'+A+'decorations/m41-brand-original.webp" alt="小鲸成长屋"></header><main class="family-main family-M41" aria-label="家庭成员">'+content+'</main>';
 if(id==='M07'){
  const previous=setupSteps[setupSteps.indexOf(setupStep(c))-1];
  return `<header class="family-header m07-header"><div>${previous?button('family-back','‹ 返回','m07-back',previous):'<a href="/help" class="m07-back" aria-label="返回帮助">‹</a>'}<b>${titles.M07}</b></div>${button('family-draft','☑ 保存草稿','m07-save')}</header>
  <main class="family-main family-M07" aria-label="${titles.M07}">${content}</main>`;
 }
 if(id==='M06'){
  const from=c.url.searchParams.get('returnTo')||'',invite=/^\/invite\/[\w-]{43}$/.test(from);
  return `<header class="family-header m06-header"><a href="${invite?tx(from):'/help'}" aria-label="${invite?'返回家庭邀请':'返回帮助'}">‹ 返回</a><b>${titles.M06}</b></header><main class="family-main family-M06" aria-label="${titles.M06}">${content}</main>`;
 }
 return `<header class="family-header"><a href="${['M41','M49'].includes(id)?'/settings':id==='M07'?'/auth/login':id==='M42'?'/':'/help'}" aria-label="返回">‹ 返回</a><b>${titles[id]}</b>${avatar()}</header>
  <main class="family-main family-${id}" aria-label="${titles[id]}">${content}</main>`;
}
export async function loadFamily(c,signal){
 const path=({M41:'members',M42:'invite/'+encodeURIComponent(c.id),M49:'devices'})[c.page?.id];
 const account=c.page?.id==='M42'&&userFlow.session.mode==='mail'?userFlow.session.account?.id:null;
 return path?familyRequest(path,undefined,signal,account?{'x-he-invite-account':account}:{}):null;
}
export function loginDestination(routes,back){const s=userFlow.session,to=safeRoute(routes,back);return s.account?.home||to.startsWith('/invite/')?to:'/onboarding';}
