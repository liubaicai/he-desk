import {A,tx} from './store.mjs';
export const userFlow={session:{},page:null,address:'',consent:false,loginCodes:new Map(),inviteLink:null};
const nav=(url,label,type='')=>`<a href="${tx(url)}" class="btn ${type}">${label}</a>`;
const button=(a,label,type='',v='')=>`<button type="button" class="btn ${type}" data-action="${a}" data-value="${tx(v)}">${label}</button>`;
const form=(n,contents)=>`<form class="family-form" data-form="family-${n}">${contents}</form>`;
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
 try{const u=new URL(value,location.origin),bits=u.pathname.split('/').slice(1);
  if(u.origin===location.origin&&!['/auth/login','/onboarding'].includes(u.pathname)&&routes.some(r=>r.bits.length===bits.length&&r.bits.every((b,i)=>b.startsWith(':')?bits[i]:b===bits[i])))return u.pathname+u.search;
 }catch{}return '/today';
};
export async function familyRequest(path,input,signal){
 const r=await fetch('/api/family/'+path,input===undefined?{signal}:{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)});
 const x=await r.json();if(!r.ok)throw Object.assign(Error(x.error||'未能打开家庭资料'),{status:r.status,retryAfter:x.retryAfter});return x;
}
export async function refreshUser(){userFlow.session=await familyRequest('session');return userFlow.session;}
export function flowDestination(ctx,routes){
 const s=userFlow.session,{account:u}=s,p=ctx.url.pathname, id=ctx.page?.id;
 const back=ctx.url.pathname+ctx.url.search;
 const login='/auth/login?returnTo='+encodeURIComponent(back);
 if(p==='/')return u?.home?'/today':s.mode==='local'||!u?'/auth/login':'/onboarding';
 if(id==='M06'&&s.mode==='mail'&&u){const target=safeRoute(routes,ctx.url.searchParams.get('returnTo'));return u.home||target.startsWith('/invite/')?target:'/onboarding';}
 if(id==='M07')return s.mode==='mail'&&!u?login:u?.home?'/today':null;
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
  <div class="m06-consent"><input type="checkbox" id="m06-consent" name="consent" required ${userFlow.consent?'checked':''}><span><label for="m06-consent">我已阅读并同意</label> ${button('family-policy','《隐私政策》','m06-policy','privacy')} 和 ${button('family-policy','《服务条款》','m06-policy','terms')}</span></div>
  <div class="m06-recover"><span>验证码失效？</span>${button('family-code','重新获取','m06-policy m06-resend','recover')}</div>
  <input type="hidden" name="returnTo" value="${tx(back)}">`));
}
const steps=['family','child','preferences'];
function setup(c){
 const d=userFlow.session.draft||{},step=c.url.searchParams.get('step'),i=Math.max(0,steps.indexOf(step));
 return hero(['一起建立小屋','先认识一下小宝贝','让小屋更顺手'][i])+
  `<ol class="family-steps">${['家庭','宝贝','偏好'].map((x,n)=>`<li class="${n===i?'on':''}">${n+1} ${x}</li>`).join('')}</ol>`+
  form('setup',`<input type="hidden" name="step" value="${steps[i]}">`+[
   card('给小屋起个名字',field('name','家庭名称',d.name,'required maxlength="40" placeholder="比如：小鲸之家"')),
   card('宝贝资料',`<div class="line family-child">${avatar(true)}<div class="grow">${field('nickname','昵称',d.nickname,'required maxlength="32" placeholder="小鲸"')}${field('birth','出生月份',d.birth,'required','month')}</div></div><small>只需填写月份，不需要具体出生日期。</small>`)+
    `<details class="family-card"><summary>身高体重 · 选填</summary>${field('height','身高（厘米）',d.height,'inputmode="decimal" min="20" max="250" step="0.1"','number')}${field('weight','体重（公斤）',d.weight,'inputmode="decimal" min="0.5" max="250" step="0.1"','number')}</details><div class="family-soft">天气城市与偏好 · 下一步</div>`,
   card('天气城市与偏好',field('city','手动填写城市（选填）',d.city,'maxlength="32" placeholder="输入城市，不请求定位"')+
    '<small>使用项目内通用头像。此步骤不会读取或上传孩子照片；天气目前支持手填。</small>')
  ][i]+
  submit(['继续，认识宝贝','继续，设置偏好','完成，进入小屋'][i],'primary family-cta')+
  `<div class="line between">${i?button('family-back','上一步','tiny',steps[i-1]):button('family-paste','我有家庭邀请','tiny')}${button('family-draft','保存草稿','tiny')}</div>`);
}
function members(){
 const v=userFlow.page, u=userFlow.session.account;
 if(!v)return '<p class="family-soft">正在加载家庭成员…</p>';
 return `<section class="family-home">${whale}<h1>${tx(v.name||'本机小屋')}</h1>${v.managed?'<span class="pillcount">'+role(v.role)+'</span>':nav(u?.home?'编辑小屋资料':'设置小屋',u?.home?'/settings/children/home':'/onboarding','tiny')}</section>`+
 (v.managed&&v.role==='admin'?card('小屋名称',form('rename',field('name','小屋名称',v.name,'required maxlength="40"')+submit('保存名称','tiny'))):'')+
 card('已加入（'+v.members.length+'）',v.members.map(m=>`<div class="family-row">${avatar()}<span class="grow"><b>${tx(m.nickname)}${m.id===u.id?'（我）':''}</b><small>${role(m.role)}</small></span>${v.managed&&v.role==='admin'?button('family-role','管理','tiny',m.id):''}</div>`).join('')||'<p>还没有加入家庭。</p>')+
  (!v.managed?'<p class="family-soft">目前只供此设备使用。家庭邀请需要启用邮箱登录。</p>':v.role!=='admin'?'<p class="family-soft">仅家庭管理员可查看完整成员及管理邀请。</p>':
  card('待接受邀请（'+v.invites.length+'）',v.invites.map(x=>`<div class="family-row"><span class="grow">${role(x.role)}邀请<small>${date(x.expires)} 到期</small></span>${button('family-revoke','撤销','tiny',x.id)}</div>`).join('')||'<p>还没有待接受邀请。</p>')+
  card('邀请新成员',form('invite',`<div class="spread family-roles"><label><input type="radio" name="role" value="editor" checked> 编辑<small>可新增与更新记录</small></label><label><input type="radio" name="role" value="viewer"> 只读<small>只查看可分享内容</small></label></div>
  ${field('email','指定接收邮箱（选填）','','maxlength="254" placeholder="不填写则任何持有链接的人都可申请加入"','email')}<label class="field">有效期<select name="days"><option value="1">1 天</option><option value="3">3 天</option><option value="7" selected>7 天</option></select></label>${submit('生成邀请链接','primary family-cta')}<small>不会自动发送。请只发给要邀请的家人。</small>`)+
  (userFlow.inviteLink?`<div class="family-soft"><label class="field">邀请链接<input id="family-share" readonly value="${tx(userFlow.inviteLink)}"></label>${button('family-copy','复制链接','tiny')}</div>`:'')))+
 (v.managed?button('family-leave','退出此家庭','family-secondary'):'');
}
const inviteErrors={missing:'找不到邀请链接',revoked:'这份邀请已经撤销',expired:'这份邀请已经过期',used:'这份邀请已经被使用',other:'你已加入另一个家庭，请先处理原家庭归属',mismatch:'这个邀请与当前登录邮箱不匹配'};
function invitation(c){
 const x=userFlow.page,s=userFlow.session,back=c.url.pathname;
 return hero('一起记录成长')+(!x?'<p class="family-soft">正在核对邀请…</p>':x.status==='valid'||x.status==='member'?
   card(`${tx(x.name)}邀请你加入`,`<div class="family-row">邀请者：${tx(x.inviter)}</div><div class="family-row">授予角色：<span class="pillcount">${role(x.role)}</span></div><small>有效期至 ${date(x.expires)}。加入前不会读取小屋资料。</small>`)+
   (x.status==='member'?nav('/today','进入我的小屋','primary family-cta'):s.mode==='local'?'<p class="family-soft">本机模式不能加入其他家庭。</p>':
    s.account?card('当前登录家长',`<div class="family-row">${avatar()}<span class="grow">${tx(s.account.nickname)}<small>${tx(s.account.email)}</small></span>${button('family-switch','切换账号','tiny',back)}</div>`)+button('family-accept','确认加入家庭','primary family-cta',c.id):
    nav('/auth/login?returnTo='+encodeURIComponent(back),'先登录家长账号','primary family-cta'))+
   nav('/','暂不加入','family-secondary'):
   card('无法加入家庭',`<p>${inviteErrors[x.status]||'暂时无法读取邀请'}</p>`)+(['mismatch','other'].includes(x.status)?button('family-switch','切换账号','primary family-cta',back):'')+nav('/','返回小屋','family-secondary'));
}
function account(){
 const v=userFlow.page,u=userFlow.session.account,local=userFlow.session.mode==='local';
 return `<section class="family-home">${avatar()}<div class="grow"><h1>${tx(u?.nickname||'家长')}</h1><small>${tx(u?.email||'本机模式 · 无邮箱会话')}</small></div>${whale}</section>`+
 card('账号信息',(!local?form('nickname',field('nickname','家长昵称',u?.nickname,'maxlength="32" required')+submit('保存昵称','tiny')):'')+
 `<div class="family-row">登录邮箱 <span class="grow"></span><small>${tx(u?.email||'未启用')}</small>${!local?button('family-security','更换','tiny','change-email'):''}</div>`+groupLink('所属家庭','/settings/family'))+
 card('登录设备',local?'<p>此设备仅本机使用。</p>':(v?.devices||[]).map(x=>`<div class="family-row"><span class="grow">${tx(x.device)}<small>${date(x.created)}</small></span>${x.current?'<span class="pillcount">当前设备</span>':''}</div>`).join('')+
 button('family-devices','退出其他设备','tiny'))+
 (!local?button('family-logout','退出登录','family-secondary'):'')+
 card('账号注销',`<p>注销本人账号不等于删除全家数据。唯一管理员需先交接家庭管理权。</p><small>${local?'本机模式未创建邮箱账号。':''}</small>${!local?button('family-security','验证并注销本人账号','tiny danger','delete-account'):''}`);
}
const titles={M06:'小鲸成长屋 · 家长登录',M07:'建立小屋',M41:'家庭成员',M42:'小鲸成长屋',M49:'家长账号'};
export function familyView(c){
 const id=c.page.id;
 let content=({M06:login,M07:setup,M41:members,M42:invitation,M49:account})[id](c);
 if(id==='M06'){
  const from=c.url.searchParams.get('returnTo')||'',invite=/^\/invite\/[\w-]{43}$/.test(from);
  return `<header class="family-header m06-header"><a href="${invite?tx(from):'/help'}" aria-label="${invite?'返回家庭邀请':'返回帮助'}">‹ 返回</a><b>${titles.M06}</b></header><main class="family-main family-M06" aria-label="${titles.M06}">${content}</main>`;
 }
 return `<header class="family-header"><a href="${['M41','M49'].includes(id)?'/settings':id==='M07'?'/auth/login':id==='M42'?'/':'/help'}" aria-label="返回">‹ 返回</a><b>${titles[id]}</b>${avatar()}</header>
  <main class="family-main family-${id}" aria-label="${titles[id]}">${content}</main>`;
}
export async function loadFamily(c,signal){
 const path=({M41:'members',M42:'invite/'+encodeURIComponent(c.id),M49:'devices'})[c.page?.id];
 return path?familyRequest(path,undefined,signal):null;
}
export function loginDestination(routes,back){const s=userFlow.session,to=safeRoute(routes,back);return s.account?.home||to.startsWith('/invite/')?to:'/onboarding';}
