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
  if(kind==='r'&&validRow(v))data.rows.push(v);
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
 let api,user,loading,busy=false,timer;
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
 async function sync(){
  if(!user||busy||!canUpdate())return;
  busy=true;paint();state('Syncing…');
  try{
   if(!api.auth.isSignedIn()||(await api.auth.getUser()).uuid!==user.uuid)throw Error('Sign in again.');
   const cache='1erdna.base.'+user.uuid;
   const before=JSON.parse(localStorage.getItem(cache)||'null')||emptyLab();
   const entries=await api.kv.list(prefix,true);
   if(!Array.isArray(entries)||entries.some(entry=>!Array.isArray(entry.value)))throw Error('Unexpected sync response');
   if(!entries.length&&localStorage.getItem(cache)&&flatten(before).size)throw Error('Cloud state unavailable');
   const keys=entries.sort((a,b)=>a.key.localeCompare(b.key));
   const delta=changes(before,lab.data());
   const stamp=Math.max(Date.now(),1+Number(keys.at(-1)?.key.slice(prefix.length,prefix.length+13)||0));
   const group=prefix+stamp+'-'+crypto.randomUUID();
   const batches=keys.map(entry=>entry.value);
   for(let i=0;i<delta.length;i+=100){
    const chunk=delta.slice(i,i+100);
    if(!api.auth.isSignedIn())throw Error();
    const ok=await api.kv.set(group+'-'+String(i).padStart(8,'0'),chunk,{disableSharing:true});
    if(ok===false)throw Error();
    batches.push(chunk);
   }
   if(!canUpdate()){delay();return}
   // Preserve edits made while the network requests were in flight.
   const current=lab.data(),remote=merge(batches,current.selected);
   const fresh=changes(merge([changes(emptyLab(),before),delta]),current);
   const combined=merge([...batches,fresh],current.selected);
   if(changes(current,combined).length){
    lab.replace(combined);onProfile();
   }
   localStorage.setItem(cache,JSON.stringify(remote));
   if(fresh.length){delay();return}
   state('Synced · '+new Date().toLocaleTimeString());$('accountOpen').dataset.sync='ok';
  }catch{
   state('Sync paused. Changes stay on this device. Check your connection and retry.');
   $('accountOpen').dataset.sync='pending';
  }finally{busy=false;paint()}
 }
 async function start(restore=false){
  if(busy||user)return;
  busy=true;paint();
  try{
   if(!api?.auth.isSignedIn()){
    if(restore)return;
    await api.auth.signIn();
   }
   const account=await api.auth.getUser();
   if(!account?.uuid||!canUpdate()||(restore&&localStorage.getItem(token)!==account.uuid))return;
   localStorage.setItem(token,account.uuid);
   lab.profile(account.uuid);
   user=account;onProfile();$('accountOpen').dataset.sync='pending';
  }catch{state('Sign-in did not finish. Retry or keep practicing as a guest.')}
  finally{busy=false;paint()}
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
  clearTimeout(timer);localStorage.removeItem(token);user=null;
  lab.profile(null);onProfile();paint();state('Signed out. Guest history restored.');
  await api.auth.signOut();
 };
 $('copyGuest').onclick=()=>{
  const guest=lab.guest();
  if(!guest||!guest.rows.length)return state('No guest solves on this device.');
  if(!confirm('Copy guest solves, sessions and missing goals to this account and sync them to Puter?'))return;
  const data=lab.data(),rows=new Set(data.rows.map(rowId)),ids=new Set(data.sessions.map(s=>s.id));
  data.rows.push(...guest.rows.filter(r=>!rows.has(rowId(r))));
  data.rows.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  data.sessions.push(...guest.sessions.filter(s=>!ids.has(s.id)));
  data.goals={...guest.goals,...data.goals};lab.replace(data);sync();
 };
 $('syncNow').onclick=sync;
 window.addEventListener('online',sync);
 setInterval(()=>{if(!document.hidden)sync()},60000);
 try{if(localStorage.getItem(token))load().then(()=>start(true)).catch(()=>state('Offline. Continue as guest.'))}catch{}
 return {name:()=>user?.username||'',id:()=>user?.uuid||'guest'};
}
