import {persistedChildOwner,rehearsalChildRecordScope} from './child-ownership-fields.mjs';
// Test/rehearsal only. Not wired to live server routes or authentication.
const idRx=/^[-a-zA-Z0-9_]{1,100}$/;
const viewerHidden=new Set(['purchases','observations','drafts']);

export function rehearsalChildProjection(db,{
 scope,role,verifiedRoster,selectedChild,legacyInitialChild=null,legacyOwnershipAudited=false
}={}){
 if(typeof scope!=='string'||scope!==''&&!idRx.test(scope)||!['admin','editor','viewer'].includes(role)||
    !Array.isArray(verifiedRoster)||!verifiedRoster.length||
    verifiedRoster.some(id=>typeof id!=='string'||!idRx.test(id))||
    new Set(verifiedRoster).size!==verifiedRoster.length||
    !verifiedRoster.includes(selectedChild)||
    legacyInitialChild!==null&&!verifiedRoster.includes(legacyInitialChild))
  return null;
 const prefix=scope?scope+':':'',records=Object.create(null),pending={unmapped:0,unsupported:0};
 // Exact prefix, not a wildcard query. The local scope is only unprefixed rows.
 const cursor=db.prepare(scope?
   'SELECT kind,data FROM records WHERE substr(kind,1,?)=? ORDER BY updated DESC,id':
   "SELECT kind,data FROM records WHERE instr(kind,':')=0 ORDER BY updated DESC,id");
 for(const source of scope?cursor.iterate(prefix.length,prefix):cursor.iterate()){
  const kind=source.kind.slice(prefix.length);
  // Profiles will be projected separately from authenticated child rows; never reuse settings/home here.
  if(kind==='settings'||role==='viewer'&&viewerHidden.has(kind))continue;
  let value;
  try{value=JSON.parse(source.data);}catch{pending.unsupported++;continue;}
  if(!value||typeof value!=='object'||Array.isArray(value)){pending.unsupported++;continue;}
  const mode=rehearsalChildRecordScope(kind,value);
  if(mode==='unsupported'){pending.unsupported++;continue;}
  // Audit may count soft-deleted legacy rows, but neither a child view nor its
  // consumers should receive their data. Keep archived rows for history.
  if(value.deleted)continue;
  if(mode==='child'){
   const assigned=persistedChildOwner(kind,value);
   const owner=assigned===undefined&&legacyOwnershipAudited?legacyInitialChild:assigned;
   if(!verifiedRoster.includes(owner)){pending.unmapped++;continue;}
   if(owner!==selectedChild)continue;
  }
  (records[kind]??=[]).push(value);
 }
 return {records,pending};
}

// Join session selection and partition projection in the isolated P1 rehearsal.
// A stale or revoked session returns no view; it never falls back to another child.
export function rehearsalSessionRecords(db,choice,session,request={}){
 const {child,revision}=request||{};
 if(!choice.matches(session,child,revision))return null;
 const verifiedRoster=db.prepare('SELECT child FROM rehearsal_children WHERE home=? ORDER BY child').all(session.home).map(row=>row.child);
 return rehearsalChildProjection(db,{scope:session.home,role:session.role,verifiedRoster,selectedChild:child});
}
