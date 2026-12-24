import {createHash,createHmac,randomBytes,randomInt,randomUUID,timingSafeEqual} from 'node:crypto';
import {execFile} from 'node:child_process';
const DAY=864e5, MIN=60e3;
const hash=s=>createHash('sha256').update(s).digest('hex');
const token=()=>randomBytes(32).toString('base64url');
const pass=(status,message)=>Object.assign(Error(message),{code:status});
const txt=(v,n)=>String(v??'').trim().slice(0,n);
const roles=new Set(['editor','viewer']);
const LOCAL='local-device';
const emailOf=v=>{
 const s=txt(v,255).toLowerCase();
 if(s.length>254||!/^[-a-z0-9.!#$%&'*+/=?^_{}`|~]+@(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(s))throw pass(400,'请输入有效的家长邮箱');
 return s;
};

export function sendmail(path,from){
 if(!path||!from)return null;
 from=emailOf(from);
 return (to,code)=>new Promise((ok,no)=>{
  const child=execFile(path,['-i','-t'],{timeout:8000},e=>e?no(e):ok());
  child.stdin.on('error',no);
  child.stdin.end('From: '+from+'\nTo: '+to+'\nSubject: Home verification code\nContent-Type: text/plain; charset=UTF-8\n\n小鲸成长屋验证码：'+code+'（10 分钟内有效，请勿转发）\n');
 });
}

export function familyAPI(db,{mode='local',deliver=null,secure=false,now=Date.now,setHome}){
 if(!['local','mail'].includes(mode))throw Error('HE_DESK_MODE must be local or mail');
  const local=mode==='local', key=randomBytes(32);
  db.exec(`CREATE TABLE IF NOT EXISTS server_identity (singleton INTEGER PRIMARY KEY CHECK(singleton=1),uuid TEXT NOT NULL)`);
  db.prepare('INSERT OR IGNORE INTO server_identity VALUES(1,?)').run(randomUUID());
  const instanceId=db.prepare('SELECT uuid FROM server_identity').get().uuid;
 db.exec(`
  CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY,email TEXT NOT NULL UNIQUE,nickname TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS homes (id TEXT PRIMARY KEY,name TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS memberships (user TEXT PRIMARY KEY,home TEXT NOT NULL,role TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS otp (email TEXT PRIMARY KEY,digest TEXT NOT NULL,expires INTEGER NOT NULL,tries INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS deliveries (email TEXT NOT NULL,at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY,token TEXT UNIQUE NOT NULL,user TEXT NOT NULL,created INTEGER NOT NULL,expires INTEGER NOT NULL,device TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS invites (id TEXT PRIMARY KEY, token TEXT UNIQUE NOT NULL,home TEXT NOT NULL,by_user TEXT NOT NULL,role TEXT NOT NULL,expires INTEGER NOT NULL,used_by TEXT,revoked INTEGER NOT NULL DEFAULT 0);
  CREATE TABLE IF NOT EXISTS invite_targets (invite TEXT PRIMARY KEY, email_digest TEXT NOT NULL);
  CREATE TABLE IF NOT EXISTS setup (user TEXT PRIMARY KEY,data TEXT NOT NULL);
 `);
 const statements=new Map();
 const q=s=>{if(!statements.has(s))statements.set(s,db.prepare(s));return statements.get(s);};
 const get=(s,...v)=>q(s).get(...v);
 const all=(s,...v)=>q(s).all(...v);
 const run=(s,...v)=>q(s).run(...v);
 function atomic(fn){db.exec('BEGIN IMMEDIATE');try{const x=fn();db.exec('COMMIT');return x;}catch(e){db.exec('ROLLBACK');throw e;}}
 const draft=id=>JSON.parse(get('SELECT data FROM setup WHERE user=?',id)?.data||'{}');
 function session(req){
  if(local)return {id:LOCAL,nickname:'本机家长',role:'admin',home:'',name:get('SELECT name FROM homes WHERE id=?',LOCAL)?.name};
  const raw=/(?:^|;\s*)he_session=([a-zA-Z0-9_-]{43})(?:;|$)/.exec(req.headers.cookie||'')?.[1];
  return raw&&get(`SELECT u.id,u.nickname,u.email,m.home,m.role,h.name,s.id AS session FROM sessions s
   JOIN users u ON u.id=s.user LEFT JOIN memberships m ON m.user=u.id LEFT JOIN homes h ON h.id=m.home WHERE s.token=? AND s.expires>?`,hash(raw),now());
 }
 const cookie=(v,age)=>'he_session='+v+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+age+(secure?'; Secure':'');
 const challenge=(email,code)=>createHmac('sha256',key).update(email+'\0'+code).digest();
 function checkOtp(id,code,t){
  const digits=String(code||'');
  if(!/^\d{6}$/.test(digits))throw pass(400,'请输入 6 位验证码');
  const row=get('SELECT * FROM otp WHERE email=?',id);
  if(!row||row.expires<=t)throw pass(400,'验证码已过期或未发送，请重新获取');
  if(row.tries>=5)throw pass(429,'尝试次数过多，请重新获取验证码');
  if(!timingSafeEqual(Buffer.from(row.digest,'hex'),challenge(id,digits))){
   run('UPDATE otp SET tries=tries+1 WHERE email=?',id);throw pass(400,'验证码不正确');
  }
 }
 const otpID=(email,purpose,u)=>purpose==='login'?email:purpose+':'+u.id+':'+email;
 const requireUser=u=>{if(!u)throw pass(401,'请先登录');return u;};
 const requireAdmin=u=>{if(requireUser(u).role!=='admin'||!u.home)throw pass(403,'只有家庭管理员可以管理邀请和角色');};
 const showInvite=(key,u)=>{
  const r=get(`SELECT i.*,h.name AS name,COALESCE(u.nickname,'家庭管理员') AS inviter
   FROM invites i JOIN homes h ON h.id=i.home LEFT JOIN users u ON u.id=i.by_user WHERE i.token=?`,hash(key));
  if(!r)return {status:'missing'};
  const status=r.revoked?'revoked':r.expires<=now()?'expired':r.used_by?(r.used_by===u?.id&&u.home===r.home?'member':'used'):u?.home===r.home?'member':u?.home?'other':u&&get('SELECT 1 FROM invite_targets WHERE invite=? AND email_digest<>?',r.id,hash(u.email||''))?'mismatch':'valid';
  return status==='valid'||status==='member'?{status,name:r.name,inviter:r.inviter,role:r.role,expires:r.expires}:{status};
 };
 const validBirth=s=>/^\d{4}-(0[1-9]|1[0-2])$/.test(s||'') && s>= '1900-01' && s<= new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',timeZone:'Asia/Shanghai'}).format(now());
 const normalize=d=>({name:txt(d.name,40),nickname:txt(d.nickname,32),birth:txt(d.birth,7),city:txt(d.city,32),displayScale:d.displayScale==='large'?'large':'normal',motion:d.motion==='reduce'?'reduce':'normal',avatarPreset:d.avatarPreset==='whale'?'whale':'toddler',height:txt(d.height,6),weight:txt(d.weight,6)});
 async function handle(p,req,res,body,json){
  if(!p.startsWith('/api/family/'))return false;
  const path=p.slice(12),t=now();
  let u=session(req);
  const reply=(data={ok:true})=>{json(res,200,data);return true;};
  const expectedInviteScope=req.headers['x-he-invite-scope'];
  const checkInviteScope=()=>{
   if(expectedInviteScope!==undefined&&(local||u?.role!=='admin'||expectedInviteScope!==JSON.stringify([u.id,u.home])))
    throw pass(409,'登录的小屋或权限已变化，请重新打开家庭成员。');
  };
  const sessionData=()=>({mode,mailAvailable:!!deliver&&!local,account:u?{id:u.id,nickname:u.nickname,email:u.email,role:u.role,home:local?u.name?LOCAL:null:u.home,name:u.name}:null,draft:u&&!(local?u.name:u.home)?draft(u.id):null});
  if(req.method==='GET'){
   if(path==='session')return reply({...sessionData(),instanceId});
   if(path.startsWith('invite/')){
    const account=req.headers['x-he-invite-account'];
    if(account!==undefined&&(local||!u||u.id!==account))throw pass(409,'登录账号已变化，请重新核对邀请。');
    const view=/^[\w-]{43}$/.test(path.slice(7))?showInvite(path.slice(7),u):{status:'missing'};
    return reply(account&&view.status==='member'?{...view,memberSession:sessionData()}:view);
   }
   if(path==='members'){
    requireUser(u);checkInviteScope();
    return reply({managed:!local, name:u.name, role:u.role, members:local?[{id:LOCAL,nickname:'本机家长',role:'admin'}]:
     u.role==='admin'?all('SELECT u.id,u.nickname,m.role FROM memberships m JOIN users u ON u.id=m.user WHERE m.home=? ORDER BY m.role,u.nickname',u.home):
      u.home?[{id:u.id,nickname:u.nickname,role:u.role}]:[],
     invites:u.role==='admin'&&!local?all('SELECT id,role,expires FROM invites WHERE home=? AND revoked=0 AND used_by IS NULL AND expires>? ORDER BY expires DESC',u.home,t):[]});
   }
   if(path==='devices'){
    requireUser(u);
    return reply({devices: local?[]:all('SELECT id,device,created FROM sessions WHERE user=? AND expires>? ORDER BY created DESC',u.id,t).map(s=>({...s,current:s.id===u.session}))});
   }
  }
  if(req.method!=='POST')throw pass(404,'找不到家庭功能');
  if(!req.headers['content-type']?.startsWith('application/json'))throw pass(415,'必须使用 JSON');
  const d=await body(req);u=session(req);if(!d||Array.isArray(d)||typeof d!=='object')throw pass(400,'资料格式错误');
  const expectedAccount=req.headers['x-he-account-context'];
  if(expectedAccount!==undefined&&(local||!u?.id||u.id!==expectedAccount))
   throw pass(409,path==='setup'?'登录账号已变化，请重新打开建立小屋页面':'登录账号已变化，请重新打开账号页面');
  const expectedHousehold=req.headers['x-he-household-action-scope'];
  if(expectedHousehold!==undefined&&(local||!u?.home||expectedHousehold!==JSON.stringify([u.id,u.home,u.role])))
   throw pass(409,'登录的小屋或角色已变化，请重新打开家庭成员');
  if(path==='code'){
   if(local||!deliver)throw pass(503,'邮箱服务尚未配置');
   const purpose=d.purpose||'login';
   if(!['login','confirm','change'].includes(purpose))throw pass(400,'验证用途不正确');
   const email=purpose==='confirm'?requireUser(u).email:(purpose==='change'?(requireUser(u),emailOf(d.email)):emailOf(d.email));
   if(purpose==='change'&&email===u.email)throw pass(400,'请填写不同的新邮箱');
   const id=otpID(email,purpose,u);
   run('DELETE FROM deliveries WHERE at<?',t-60*MIN);
   run('DELETE FROM otp WHERE expires<?',t);
   const latest=get('SELECT max(at) AS at FROM deliveries WHERE email=?',email).at;
   const limited=seconds=>{const retryAfter=Math.max(1,Math.ceil(seconds));res.setHeader('Retry-After',retryAfter);json(res,429,{error:'验证码发送太频繁，请稍后重试',retryAfter});return true;};
   if(latest!==null&&latest>t-MIN)return limited((latest+MIN-t)/1000);
   const count=get('SELECT count(*) AS n, min(at) AS at FROM deliveries WHERE email=?',email);
   const total=get('SELECT count(*) AS n, min(at) AS at FROM deliveries');
   if(count.n>=5||total.n>=40){
    const next=Math.max(count.n>=5?count.at+60*MIN:0,total.n>=40?total.at+60*MIN:0);return limited((next-t)/1000);
   }
   const code=String(randomInt(0,1000000)).padStart(6,'0');
   const digest=challenge(id,code).toString('hex');
   run('INSERT INTO deliveries VALUES (?,?)',email,t);
   run('INSERT OR REPLACE INTO otp VALUES (?,?,?,0)',id,digest,t+10*MIN);
   try{await deliver(email,code);}catch{run('DELETE FROM otp WHERE email=? AND digest=?',id,digest);const retryAfter=Math.max(0,Math.ceil((t+MIN-now())/1000));json(res,503,{error:'没能发送验证码，请稍后重试',retryAfter});return true;}
   return reply({retryAt:t+MIN,expires:t+10*MIN,retryAfter:Math.max(0,Math.ceil((t+MIN-now())/1000)),validFor:Math.max(0,Math.ceil((t+10*MIN-now())/1000))});
  }
  if(path==='verify'){
   if(local||!deliver)throw pass(503,'邮箱服务尚未配置');
   const email=emailOf(d.email);checkOtp(email,d.code,t);
   const secret=token();
   atomic(()=>{
    run('DELETE FROM otp WHERE email=?',email);
    let user=get('SELECT id FROM users WHERE email=?',email)?.id;
    if(!user){user=randomUUID();run('INSERT INTO users VALUES (?,?,?)',user,email,'家长');}
    run('DELETE FROM sessions WHERE expires<=? OR id=?',t,u?.session||'');
    const agent=req.headers['user-agent']||'';
    const device=/iPhone/i.test(agent)?'iPhone':/iPad/i.test(agent)?'iPad':/Android/i.test(agent)?'Android 手机':/Macintosh/i.test(agent)?'Mac':/Windows/i.test(agent)?'Windows':'浏览器';
    run('INSERT INTO sessions VALUES (?,?,?,?,?,?)',randomUUID(),hash(secret),user,t,t+30*DAY,device);
   });
   res.setHeader('Set-Cookie',cookie(secret,30*86400));
   return reply();
  }
  if(path==='setup'){
   requireUser(u);if(local?u.name:u.home)throw pass(409,'你已经有一个小屋');
   const value=normalize({...draft(u.id),...d});
   if(!d.finish){run('INSERT OR REPLACE INTO setup VALUES (?,?)',u.id,JSON.stringify(value));return reply({draft:value});}
   if(!value.name||!value.nickname||!validBirth(value.birth))throw pass(400,'请填写家庭名称、孩子昵称与有效的出生月份');
   if((value.height && !(+value.height>=20&&+value.height<=250))||(value.weight && !(+value.weight>=.5&&+value.weight<=250)))throw pass(400,'请检查填写的身高或体重');
   atomic(()=>{
    const id=local?LOCAL:randomUUID();
    run('INSERT INTO homes VALUES (?,?)',id,value.name);
    if(!local)run('INSERT INTO memberships VALUES (?,?,?)',u.id,id,'admin');
    setHome(local?'':id,{household:value.name,nickname:value.nickname,birth:value.birth,city:value.city,height:value.height,weight:value.weight,displayScale:value.displayScale,motion:value.motion,avatarPreset:value.avatarPreset,demo:false});
    run('DELETE FROM setup WHERE user=?',u.id);
   });
   return reply();
  }
  if(path==='logout'||path==='revoke-devices'){
   requireUser(u);
   if(local)throw pass(400,'本机模式没有登录会话');
   if(path==='logout'){
    run('DELETE FROM sessions WHERE id=?',u.session);res.setHeader('Set-Cookie',cookie('',0));
   }else{
    if(d.currentId!==u.session||!Array.isArray(d.deviceIds)||!d.deviceIds.length||
      d.deviceIds.some(id=>typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||id===u.session))
     throw pass(409,'设备列表已变化。请重新读取后再退出其他设备。');
    // Only end the sessions shown when the action was confirmed.
    atomic(()=>{for(const id of new Set(d.deviceIds))run('DELETE FROM sessions WHERE user=? AND id=?',u.id,id);});
   }
   return reply();
  }
  if(path==='nickname'){
   requireUser(u);if(local)throw pass(400,'本机模式没有独立账号');
   const name=txt(d.nickname,32);if(!name)throw pass(400,'请填写家长昵称');
   run('UPDATE users SET nickname=? WHERE id=?',name,u.id);return reply();
  }
  if(['leave','delete-account','change-email'].includes(path)){
   requireUser(u);if(local)throw pass(400,'本机模式没有独立账号');
   if(path!=='change-email'&&u.role==='admin'&&get("SELECT count(*) AS n FROM memberships WHERE home=? AND role='admin'",u.home).n<=1)throw pass(409,'请先将管理权交给另一位家长');
   if(path==='leave'){run('DELETE FROM memberships WHERE user=?',u.id);return reply();}
   if(!deliver)throw pass(503,'邮箱服务尚未配置');
   const email=path==='change-email'?emailOf(d.email):null;
   if(email&&get('SELECT 1 FROM users WHERE email=?',email))throw pass(409,'新邮箱已被使用或与当前邮箱相同');
   if(email)checkOtp(otpID(email,'change',u),d.newCode,t);
   checkOtp(otpID(u.email,'confirm',u),d.code,t);
   atomic(()=>{
    run('DELETE FROM otp WHERE email=?',otpID(u.email,'confirm',u));
    if(email)run('DELETE FROM otp WHERE email=?',otpID(email,'change',u));
    if(email){run('UPDATE users SET email=? WHERE id=?',email,u.id);run('DELETE FROM sessions WHERE user=? AND id<>?',u.id,u.session);}
    else{
     run('UPDATE invites SET revoked=1 WHERE by_user=? AND used_by IS NULL',u.id);
     run('DELETE FROM memberships WHERE user=?',u.id);
     run('DELETE FROM setup WHERE user=?',u.id);
     run('DELETE FROM sessions WHERE user=?',u.id);
     run('DELETE FROM users WHERE id=?',u.id);
    }
   });
   if(!email)res.setHeader('Set-Cookie',cookie('',0));
   return reply();
  }
  if(path==='new-invite'){
   requireAdmin(u);checkInviteScope();if(!roles.has(d.role))throw pass(400,'请选择编辑或只读');
   const raw=token(),id=randomUUID(),expires=t+(d.days==='1'?1:d.days==='3'?3:7)*DAY;
   const target=d.email?emailOf(d.email):null;
   atomic(()=>{
    run('INSERT INTO invites (id,token,home,by_user,role,expires) VALUES (?,?,?,?,?,?)',id,hash(raw),u.home,u.id,d.role,expires);
    if(target)run('INSERT INTO invite_targets VALUES (?,?)',id,hash(target));
   });
   return reply({id,path:'/invite/'+raw,expires});
  }
  if(path==='rename'){
   if(local){if(!u?.name)throw pass(409,'请先设置小屋');}else requireAdmin(u);
   const name=txt(d.name,40);if(!name)throw pass(400,'请填写小屋名称');
   atomic(()=>{run('UPDATE homes SET name=? WHERE id=?',name,local?LOCAL:u.home);setHome(local?'':u.home,{household:name});});
   return reply();
  }
  if(path==='revoke-invite'){
   requireAdmin(u);checkInviteScope();
   const changed=run('UPDATE invites SET revoked=1 WHERE id=? AND home=? AND revoked=0 AND used_by IS NULL AND expires>?',String(d.id||''),u.home,now());
   if(!changed.changes)throw pass(409,'这条邀请已不在待接受列表，请核对成员或有效期。');
   return reply();
  }
  if(path==='member'){
   requireAdmin(u);checkInviteScope();
   if(d.role!=='remove'&&!['admin',...roles].includes(d.role))throw pass(400,'请选择成员角色');
   const member=get('SELECT * FROM memberships WHERE user=? AND home=?',String(d.id||''),u.home);
   if(!member)throw pass(404,'成员不在此家庭');
   if(d.expectedRole!==undefined&&d.expectedRole!==member.role)throw pass(409,'该成员的角色已在另一处更改，请核对后再操作。');
   if(member.role==='admin'&&d.role!=='admin'&&get("SELECT count(*) AS n FROM memberships WHERE home=? AND role='admin'",u.home).n<=1)throw pass(409,'必须保留至少一位家庭管理员');
   if(d.role==='remove')run('DELETE FROM memberships WHERE user=?',member.user);
   else run('UPDATE memberships SET role=? WHERE user=?',d.role,member.user);
   return reply();
  }
  if(path==='accept'){
   requireUser(u);if(local)throw pass(400,'本机模式不能加入其他家庭');
   const account=req.headers['x-he-invite-account'];
   if(account!==undefined&&account!==u.id)throw pass(409,'登录账号已变化，请重新核对邀请。');
   if(!/^[\w-]{43}$/.test(d.token||''))throw pass(400,'此邀请链接无效');
   const status=showInvite(d.token,u).status;
   if(status==='member')return reply();
   if(status!=='valid')throw pass(409,'此邀请不能接受，请检查链接或当前家庭');
   atomic(()=>{
    const inv=get('SELECT * FROM invites WHERE token=?',hash(d.token));
    run('INSERT INTO memberships VALUES (?,?,?)',u.id,inv.home,inv.role);
    run('UPDATE invites SET used_by=? WHERE id=?',u.id,inv.id);
    run('DELETE FROM setup WHERE user=?',u.id);
   });
   return reply();
  }
  throw pass(404,'找不到家庭功能');
 }
 return {local,session,handle};
}
