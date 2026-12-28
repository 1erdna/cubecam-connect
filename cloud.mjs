import {emptyLab,events,validRow} from './stats.mjs';
import {connectFirebase} from './firebase-client.mjs?v=lab32';
const token='1erdna.firebase.active';
const rowId=r=>r.uid||[r.event,r.session||'main',r.at,r.ms].join('/');
function flatten(data){
 const map=new Map();
 for(const r of data.rows)map.set('r:'+rowId(r),r);
 for(const s of data.sessions)map.set('s:'+s.id,s);
 for(const field of ['goals','defaults'])for(const e of events){
  if(data[field]?.[e]!=null)map.set(field+':'+e,data[field][e]);
 }
 if(data.inspect)map.set('inspect',true);
 if(data.alias)map.set('alias',data.alias);
 for(const match of data.matches||[])map.set('match:'+match.id,match);
 return map;
}
// Immutable deltas avoid replacing a second device's unsynced solves.
export function changes(before,after){
 const a=flatten(before),b=flatten(after),delta=[];
 for(const [k,v] of b)if(JSON.stringify(v)!==JSON.stringify(a.get(k)))delta.push([k,v]);
 for(const k of a.keys())if(!b.has(k))delta.push([k,null]);
 return delta;
}
export function merge(batches,selected={}){
 const map=new Map(),data=emptyLab();
 for(const batch of batches)for(const [k,v] of batch){
  if(v===null)map.delete(k);else map.set(k,v);
 }
 data.defaults={};
 for(const [k,v] of map){
  const [kind,id]=k.split(':');
  if(kind==='r'&&validRow(v))data.rows.push({...v});
  if(kind==='s'&&events.includes(v.event)&&typeof v.name==='string'&&id===v.id)data.sessions.push(v);
  if(kind==='goals'&&events.includes(id)&&Number.isFinite(v))data.goals[id]=v;
  if(kind==='defaults'&&events.includes(id)&&typeof v==='string')data.defaults[id]=v;
  if(kind==='alias'&&typeof v==='string')data.alias=v.slice(0,22);
  if(kind==='match'&&v?.id===id&&Array.isArray(v.rounds)&&v.rounds.every(r=>Array.isArray(r)&&r.length===2)) (data.matches??=[]).push(v);
  if(kind==='inspect')data.inspect=v===true;
 }
 if(data.matches)data.matches.sort((a,b)=>b.at-a.at).splice(25);
 const sessions=new Set(data.sessions.map(s=>s.id));
 for(const row of data.rows)if(row.session&&!sessions.has(row.session))row.session='main';
 for(const e of events)if(sessions.has(selected[e]))data.selected[e]=selected[e];
 data.rows.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 return data;
}
export function createCloud({$,lab,canUpdate,onProfile,connect=connectFirebase}){
 let api,loading,user,unsubscribe,entries,online=false,busy=false,timer,desired,authReady=false;
 let queued=false,retryMs=1200;
 const state=text=>$('cloudState').textContent=text;
 const id=()=>user?'firebase-'+user.uid:'guest';
 const pending=()=>{$('accountOpen').dataset.sync='pending'};
 const delay=(ms=750)=>{clearTimeout(timer);timer=setTimeout(resume,ms)};
 const current=uid=>user?.uid===uid&&api.current()?.uid===uid;
 function paint(){
  $('profileName').textContent=user?user.displayName||'Google account':'Guest · this browser';
  $('signedActions').hidden=!user;$('signIn').hidden=!!user;
  if(!user)delete $('accountOpen').dataset.sync;
  for(const key of ['signOut','syncNow','copyGuest','copyLegacy','signIn'])$(key).disabled=busy;
  try{$('copyLegacy').hidden=!localStorage.getItem('1erdna.cloud.user')}catch{$('copyLegacy').hidden=true}
 }
 function watch(){
  unsubscribe?.();entries=null;
  const uid=user.uid;
  unsubscribe=api.listen(uid,rows=>{
   if(!current(uid))return;
   entries=rows;
   if(busy)queued=true;
   else delay(80);
  },()=>{
   if(!current(uid))return;
   entries=null;pending();state('Cannot read your Firebase history. Check access and retry Sync now.');
  });
 }
 function resume(){
  if(busy){queued=true;return}
  if(!canUpdate()){delay(1500);return}
  try{
   if(authReady&&desired?.uid!==user?.uid){
    clearTimeout(timer);unsubscribe?.();unsubscribe=null;entries=null;
    if(user){lab.profile(null);user=null}
    if(desired){
     lab.profile('firebase-'+desired.uid);user=desired;
     localStorage.setItem(token,user.uid);pending();state('Loading your history…');watch();
    }else{
     localStorage.removeItem(token);state('Signed out. Guest history restored.');
    }
    onProfile();paint();
   }
   if(lab.refresh())onProfile();
   if(user&&entries)return sync();
  }catch{state('Storage unavailable. Export a backup before closing.')}
 }
 function load(){
  if(!loading)loading=connect().then(client=>{
   api=client;
   api.connection(ok=>{
    online=ok;
    if(!ok&&user){pending();state('Offline · changes saved on this device.')}
    if(ok){retryMs=1200;delay(100)}
   });
   api.observe(account=>{desired=account;authReady=true;resume()},()=>{
    authReady=false;pending();state('Google session unavailable. Reload to reconnect. Your local times are preserved.');
   });
   paint();
  }).catch(()=>{loading=null;state('Unable to load Firebase. Reopen Account when online.');$('signIn').disabled=false});
  return loading;
 }
 async function exchange(uid){
  if(!current(uid)||!canUpdate()||!online||!entries)throw Error('Unavailable');
  const cache='1erdna.base.firebase-'+uid,prior=localStorage.getItem(cache);
  const before=JSON.parse(prior||'null')||emptyLab();
  // The other tab may have committed to localStorage before our listener caught up.
  if(before.checkpoint&&(entries.length<before.checkpoint.count||!entries.some(e=>e.key===before.checkpoint.last))){
   delay(1000);return;
  }
  const snapshot=entries;
  const keys=entries.map(e=>e.key);
  if(!entries.length&&flatten(before).size)throw Error('Incomplete history');
  const batches=entries.map(e=>e.value);
  merge(batches);
  if(lab.refresh())onProfile();
  const sent=lab.data(),delta=changes(before,sent);
  if(delta.length){
   const stamp=Math.max(Date.now(),Number(entries.at(-1)?.key.slice(0,13)||0)+1);
   const group=stamp+'-'+crypto.randomUUID(),updates={};
   for(let i=0;i<delta.length;i+=100){
    const chunk=delta.slice(i,i+100);
    updates[group+'-'+String(i).padStart(8,'0')]=JSON.stringify(chunk);
    batches.push(chunk);keys.push(group+'-'+String(i).padStart(8,'0'));
   }
   let timeout;
   try{
    await Promise.race([api.write(uid,updates),new Promise((_,reject)=>{timeout=setTimeout(()=>reject(Error('Timeout')),15000)})]);
   }finally{clearTimeout(timeout)}
  }
  if(!current(uid)||!canUpdate()||localStorage.getItem(cache)!==prior){delay();return}
  if(lab.refresh())onProfile();
  const now=lab.data(),remote=merge(batches,now.selected),fresh=changes(sent,now);
  const combined=merge([...batches,fresh],now.selected);
  if(changes(now,combined).length){lab.replace(combined);onProfile()}
  if(keys.length)remote.checkpoint={count:keys.length,last:keys.at(-1)};
  if(changes(before,remote).length||before.checkpoint?.count!==keys.length&&keys.length)localStorage.setItem(cache,JSON.stringify(remote));
  if(fresh.length){delay();return}
  if(!online||entries!==snapshot||queued){
   pending();delay(120);return;
  }
  retryMs=1200;
  state('Synced · '+remote.rows.length+(remote.rows.length===1?' solve · ':' solves · ')+new Date().toLocaleTimeString());$('accountOpen').dataset.sync='ok';
 }
 async function sync(){
  if(!user||busy)return;
  if(!canUpdate()){delay();return}
  if(!online){pending();state('Offline · changes saved on this device.');return}
  if(!entries){state('Loading your history…');watch();return}
  const uid=user.uid;
  queued=false;busy=true;paint();state('Syncing…');
  try{
   if(navigator.locks?.request)await navigator.locks.request('lab-'+uid,()=>exchange(uid));
   else await exchange(uid);
  }catch(error){
   // Ignore the optimistic local echo of a rejected write. Retrying it
   // immediately would bypass the backoff and flood the database.
   queued=false;pending();
   if(/permission.denied/i.test(error?.code||'')){
    state('Cloud access denied. Check your signed-in account. Local changes are saved.');
   }else{
    state('Sync interrupted. Changes saved here. Retrying automatically…');
    if(online && current(uid)){delay(retryMs);retryMs=Math.min(30000,retryMs*2)}
   }
  }finally{
   busy=false;paint();
   if(desired?.uid!==user?.uid)resume();
   else if(queued){queued=false;delay(120)}
  }
 }
 $('accountPanel').addEventListener('close',()=>{
  if(document.activeElement===$('accountOpen'))$('accountOpen').blur();
 });
 $('accountOpen').onclick=()=>{
  $('accountPanel').showModal();
  if(!api){$('signIn').disabled=true;state('Loading Google sign-in…');load().then(()=>{if(api&&!user)state('Sign in to enable automatic sync.')})}
  else resume();
 };
 $('signIn').onclick=async()=>{
  if(!api){await load();return}
  busy=true;paint();state('Finish sign-in in the Google window.');
  try{await api.signIn()}
  catch(e){
   state(e.code==='auth/unauthorized-domain'?'Google sign-in is unavailable on this domain. Open the published timer or check Firebase authorized domains.':
    e.code==='auth/network-request-failed'?'Check your connection, then try Google sign-in again.':
    e.code==='auth/popup-blocked'?'Allow the Google pop-up and retry.':
    e.code==='auth/popup-closed-by-user'?'Sign-in cancelled. Guest history is unchanged.':
    'Could not sign in. Open the timer directly in Safari or Chrome and retry.');
  }finally{busy=false;paint();await resume()}
 };
 $('signOut').onclick=async()=>{
  if(busy||!user)return;
  if($('accountOpen').dataset.sync==='pending'&&!confirm('Pending changes stay here until your next sign-in. Sign out?'))return;
  busy=true;paint();
  try{await api.signOut()}catch{state('Could not sign out. Please retry.')}
  finally{busy=false;paint();await resume()}
 };
 function copy(legacy){
  if(!user||busy)return;
  try{
   const source=legacy?JSON.parse(localStorage.getItem('1erdna.profile.'+localStorage.getItem('1erdna.cloud.user'))):lab.guest();
   if(!source?.rows?.length)return state('No local solves to copy.');
   if(!source.rows.every(validRow))throw Error();
   if(!confirm('Copy '+source.rows.length+' local solves and their sessions into this Google account? Originals will stay here.'))return;
   lab.refresh();
   const data=lab.data(),rows=new Set(data.rows.map(rowId)),ids=new Set(data.sessions.map(s=>s.id));
   for(const r of source.rows)if(!rows.has(rowId(r))){data.rows.push(r);rows.add(rowId(r))}
   data.rows.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
   data.sessions.push(...source.sessions.filter(s=>!ids.has(s.id)));
   data.goals={...source.goals,...data.goals};
   data.defaults={...source.defaults,...data.defaults};
   lab.replace(data);pending();return sync();
  }catch{state('Copy failed. Check storage and retry.')}
 }
 $('copyGuest').onclick=()=>copy(false);$('copyLegacy').onclick=()=>copy(true);
 $('syncNow').onclick=sync;
 lab.onSave(()=>{if(user){pending();delay()}});
 window.addEventListener('online',()=>{if(!api)load();else resume()});
 window.addEventListener('storage',e=>{if(e.key===token&&!api)load();else if(!document.hidden)resume()});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume()});
 setInterval(()=>{if(user&&!document.hidden)resume()},60000);
 try{if(localStorage.getItem(token))load()}catch{}
 return {id,name:()=>user?lab.data().alias||'Solver':'',
  matches:()=>user?lab.data().matches||[]:null,
  setAlias:name=>{if(user)lab.alias(name)},
  record:row=>{if(!user)return false;lab.match({...row,id:crypto.randomUUID()});return true}};
}
