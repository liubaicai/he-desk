// Isolated P1 rehearsal only. Receives a trusted familyAPI session shape;
// never construct this context from request query parameters or localStorage.
const id=/^[-a-zA-Z0-9_]{1,100}$/;

export function rehearsalChildSessionChoice(db){
 db.exec(`CREATE TABLE IF NOT EXISTS rehearsal_children (
  home TEXT NOT NULL, child TEXT NOT NULL, PRIMARY KEY(home,child));
 CREATE TABLE IF NOT EXISTS rehearsal_child_choice (
  session TEXT NOT NULL PRIMARY KEY,home TEXT NOT NULL,user TEXT NOT NULL,
  child TEXT,revision INTEGER NOT NULL);
 CREATE TRIGGER IF NOT EXISTS rehearsal_invalidate_retired_child
 AFTER DELETE ON rehearsal_children BEGIN
  UPDATE rehearsal_child_choice SET child=NULL,revision=revision+1
   WHERE home=OLD.home AND child=OLD.child;
 END;`);
 const known=db.prepare('SELECT child FROM rehearsal_children WHERE home=? AND child=?');
 const selected=db.prepare('SELECT home,user,child,revision FROM rehearsal_child_choice WHERE session=?');
 const create=db.prepare('INSERT INTO rehearsal_child_choice(session,home,user,child,revision) SELECT ?,?,?,?,1 WHERE EXISTS (SELECT 1 FROM rehearsal_children WHERE home=? AND child=?) ON CONFLICT(session) DO NOTHING');
 const replace=db.prepare('UPDATE rehearsal_child_choice SET child=?,revision=revision+1 WHERE session=? AND home=? AND user=? AND revision=? AND EXISTS (SELECT 1 FROM rehearsal_children WHERE home=? AND child=?)');
 const valid=s=>s&&['admin','editor','viewer'].includes(s.role)&&[s.session,s.home,s.id].every(key=>typeof key==='string'&&id.test(key));
 function sessionRow(s){
  if(!valid(s))return undefined;
  const row=selected.get(s.session);
  return !row||row.home===s.home&&row.user===s.id?row:null;
 }
 // Only trusted server session context may obtain the current generation.
 function generation(s){
  if(!valid(s))return null;
  const row=sessionRow(s);
  return row===null?null:row?.revision??0;
 }
 function current(s){
  const row=sessionRow(s);
  return row?.child&&known.get(s.home,row.child)?{child:row.child,revision:row.revision}:null;
 }
 function choose(s,child,expected){
  if(!valid(s)||typeof child!=='string'||!id.test(child)||!known.get(s.home,child)||
    !Number.isSafeInteger(expected)||expected<0||expected===Number.MAX_SAFE_INTEGER)return null;
  if(expected===0){
   if(create.run(s.session,s.home,s.id,child,s.home,child).changes!==1)return null;
  }else if(replace.run(child,s.session,s.home,s.id,expected,s.home,child).changes!==1)return null;
  return current(s);
 }
 // A lost, stale or invalid selection is never replaced with some other child.
 function matches(s,child,revision){
  const x=current(s);
  return !!x&&x.child===child&&x.revision===revision;
 }
 return {current,choose,matches,generation};
}
