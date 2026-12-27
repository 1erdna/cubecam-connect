import {emptyLab,events,validRow} from './stats.mjs';
const prefix='1erdna-lab-v3-';
const token='1erdna.cloud.user';
const rowId=r=>r.uid||[r.event,r.session||'main',r.at,r.ms].join('/');
function flatten(data){
 const map=new Map();
 for(const r of data.rows)map.set('r:'+rowId(r),r);
 for(const s of data.sessions)map.set('s:'+s.id,s);
 for(const field of ['goals','defaults'])for(const e of events){
  if(data[field]?.[e]!=null)map.set(field+':'+e,data[field][e]);
 }
 if(data.inspect)map.set('inspect',true);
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
  if(kind==='inspect')data.inspect=v===true;
 }
 const sessions=new Set(data.sessions.map(s=>s.id));
 for(const row of data.rows)if(row.session&&!sessions.has(row.session))row.session='main';
 for(const e of events)if(sessions.has(selected[e]))data.selected[e]=selected[e];
 data.rows.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
 return data;
}
export function createCloud({$,lab,canUpdate,onProfile}){
 let api,user,loading,busy=false,timer,restoring=false;
 const state=text=>$('cloudState').textContent=text;
 function load(){
  if(!loading)loading=new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src='https://js.puter.com/v2/';
   script.onload=()=>{api=window.puter;resolve(api)};
   script.onerror=()=>{loading=null;reject(Error('Sign-in service unavailable.'))};
   document.head.append(script);
  });
  return loading;
 }
 function paint(){
  $('profileName').textContent=user?'@'+user.username:'Guest · this browser';
  $('signedActions').hidden=!user;$('signIn').hidden=!!user;
  if(!user)delete $('accountOpen').dataset.sync;
  for(const id of ['signOut','syncNow','copyGuest','signIn'])$(id).disabled=busy;
 }
 const delay=()=>{clearTimeout(timer);timer=setTimeout(sync,1800)};
 lab.onSave(()=>{
  if(!user)return;
  $('accountOpen').dataset.sync='pending';delay();
 });
 function assertSession(id){
  if(user?.uuid!==id||localStorage.getItem(token)!==id||!api.auth.isSignedIn())throw Error('Account changed');
 }
 async function verify(id){
  assertSession(id);
  const current=await api.auth.getUser();
  if(current?.uuid!==id)throw Error('Account changed');
  assertSession(id);
 }
 async function exchange(id){
  await verify(id);
  if(!canUpdate()){delay();return}
  const cache='1erdna.base.'+id;
  const entries=await api.kv.list(prefix,true);
  assertSession(id);
  if(!canUpdate()){delay();return}
  if(!Array.isArray(entries)||entries.some(e=>!e.key?.startsWith(prefix)||!Array.isArray(e.value)))throw Error('Unexpected sync response');
  const keys=entries.sort((a,b)=>a.key.localeCompare(b.key));
  const prior=localStorage.getItem(cache);
  const before=JSON.parse(prior||'null')||emptyLab();
  if(!entries.length&&flatten(before).size)throw Error('Cloud state unavailable');
  if(lab.refresh())onProfile();
  const sent=lab.data(),delta=changes(before,sent);
  const stamp=Math.max(Date.now(),1+Number(keys.at(-1)?.key.slice(prefix.length,prefix.length+13)||0));
  const group=prefix+stamp+'-'+crypto.randomUUID();
  const batches=keys.map(entry=>entry.value);
  // Verify the entire remote log before writing anything.
  merge(batches);
  for(let i=0;i<delta.length;i+=100){
   const chunk=delta.slice(i,i+100);
   await verify(id);
   const ok=await api.kv.set(group+'-'+String(i).padStart(8,'0'),chunk,{disableSharing:true});
   if(ok===false)throw Error('Write failed');
   batches.push(chunk);
  }
  assertSession(id);
  if(!canUpdate()||localStorage.getItem(cache)!==prior){delay();return}
  if(lab.refresh())onProfile();
  const current=lab.data(),remote=merge(batches,current.selected);
  const fresh=changes(sent,current);
  const combined=merge([...batches,fresh],current.selected);
  if(changes(current,combined).length){
   lab.replace(combined);onProfile();
  }
  localStorage.setItem(cache,JSON.stringify(remote));
  if(fresh.length){delay();return}
  state('Synced · '+new Date().toLocaleTimeString());$('accountOpen').dataset.sync='ok';
 }
 async function sync(){
  if(!user||busy)return;
  if(!canUpdate()){delay();return}
  const id=user.uuid;
  busy=true;paint();state('Syncing…');
  try{
   if(navigator.locks?.request)await navigator.locks.request(prefix+id,()=>exchange(id));
   else await exchange(id);
  }catch(error){
   state(error.message==='Account changed'?'Account changed. Sign out here and sign in again.':'Sync paused. Changes stay on this device. Check your connection and retry.');
   $('accountOpen').dataset.sync='pending';
  }finally{busy=false;paint()}
 }
 async function start(restore=false){
  if(busy||user)return;
  if(restore&&!canUpdate()){restoring=true;return}
  busy=true;paint();
  try{
   if(!api?.auth.isSignedIn()){
    if(restore){state('Your session expired. Sign in again to sync.');return}
    await api.auth.signIn({attempt_temp_user_creation:false});
   }
   const account=await api.auth.getUser();
   if(!account?.uuid||!api.auth.isSignedIn())throw Error('No user');
   if(restore&&localStorage.getItem(token)!==account.uuid)return;
   if(!canUpdate()){
    restoring=restore;
    state('Open Account after your solve to resume sign-in.');return;
   }
   lab.profile(account.uuid);
   try{localStorage.setItem(token,account.uuid)}catch(error){lab.profile(null);throw error}
   user=account;restoring=false;onProfile();$('accountOpen').dataset.sync='pending';
  }catch(error){
   state(error?.error==='popup_blocked'?'Allow the sign-in pop-up, then retry.':'Sign-in did not finish. Retry or keep practicing as a guest.');
  }finally{busy=false;paint()}
  await sync();
 }
 $('accountOpen').onclick=()=>{
  $('accountPanel').showModal();
  if(!api){
   state('Loading Puter…');$('signIn').disabled=true;
   load().then(()=>{paint();state('Sign in to enable automatic sync.')}).catch(()=>state('Unable to load Puter. Reopen this panel to retry.'));
  }
 };
 $('signIn').onclick=()=>start();
 $('signOut').onclick=async()=>{
  if(busy||!user)return;
  if($('accountOpen').dataset.sync==='pending'&&!confirm('Unsynced changes will remain in this browser for your next sign-in. Sign out?'))return;
  const owner=localStorage.getItem(token)===user.uuid;
  busy=true;paint();
  try{
   clearTimeout(timer);lab.profile(null);user=null;onProfile();paint();
   if(owner){localStorage.removeItem(token);await api.auth.signOut()}
   state('Signed out. Guest history restored.');
  }catch{state('Could not complete sign-out. Reload and check your account.')}
  finally{busy=false;paint()}
 };
 $('copyGuest').onclick=()=>{
  const guest=lab.guest();
  if(!guest||!guest.rows.length)return state('No guest solves on this device.');
  if(!confirm('Copy guest solves, sessions and missing goals to this account and sync them to Puter?'))return;
  lab.refresh();
  const data=lab.data(),rows=new Set(data.rows.map(rowId)),ids=new Set(data.sessions.map(s=>s.id));
  data.rows.push(...guest.rows.filter(r=>!rows.has(rowId(r))));
  data.rows.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  data.sessions.push(...guest.sessions.filter(s=>!ids.has(s.id)));
  data.goals={...guest.goals,...data.goals};
  try{lab.replace(data);$('accountOpen').dataset.sync='pending';sync()}catch{state('Copy failed. Check storage and retry.')}
 };
 $('syncNow').onclick=sync;
 window.addEventListener('online',sync);
 function resume(){
  if(document.hidden||busy||!canUpdate())return;
  if(restoring)return start(true);
  if(user&&localStorage.getItem(token)!==user.uuid){
   clearTimeout(timer);lab.profile(null);user=null;onProfile();paint();
   state('Signed out in another tab. Guest history restored.');return;
  }
  try{if(lab.refresh())onProfile()}catch{state('Storage unavailable. Export a backup before closing.')}
 }
 window.addEventListener('storage',resume);
 document.addEventListener('visibilitychange',resume);
 setInterval(()=>{if(!document.hidden){resume();sync()}},60000);
 try{if(localStorage.getItem(token))load().then(()=>start(true)).catch(()=>state('Offline. Continue as guest.'))}catch{}
 return {name:()=>user?.username||'',id:()=>user?.uuid||'guest'};
}
