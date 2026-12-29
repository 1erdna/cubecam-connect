// No audio, SDK, polling or requests until the user initiates Spotify access.
const $=id=>document.getElementById(id);
const panel=$('musicPanel'), client=$('musicClient'), link=$('musicLink');
const home='https://open.spotify.com/';
const redirect=new URL('spotify-return.html',location.href).href;
$('musicReturn').textContent=redirect;
const note=text=>{
 $('musicStatus').textContent=text;
 const status=$('localStatus');
 if(status&&$('localPanel').open&&$('localImport').open)status.textContent=text;
};
function read(key){try{return localStorage.getItem('lab.spotify.'+key)||''}catch{return ''}}
function save(key,value){
 try{localStorage.setItem('lab.spotify.'+key,value);return true}catch{return false}
}
function spotifyLink(value){
 const match=value.trim().match(/^https:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?(playlist|album|track|artist|episode|show)\/([a-zA-Z0-9]{22})\/?(?:[?#].*)?$/);
 return match?home+match[1]+'/'+match[2]:'';
}
function shortcut(value){
 link.value=value;
 $('musicLaunch').href=value||home;
 $('musicLaunch').textContent=value?'Open saved link ↗':'Open Spotify ↗';
 $('musicClear').hidden=!value;
}
shortcut(spotifyLink(read('link')));
$('musicSave').onclick=()=>{
 const url=spotifyLink(link.value);
 if(!url){note('Paste a full open.spotify.com link from Share → Copy link.');return}
 shortcut(url);note(save('link',url)?'Saved in this browser.':'Available until you reload.');
};
$('musicClear').onclick=()=>{shortcut('');save('link','');note('Shortcut removed.')};
$('musicOpen').onclick=()=>{if(!$('laptop').classList.contains('inSolve'))panel.showModal()};
panel.onclose=()=>$('musicOpen').blur();
panel.addEventListener('click',()=>{if(!panel.open)$('musicOpen').blur()});
client.value=read('client');
const connect=$('musicConnect'), controls=$('musicControls');
const base64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const random=()=>base64(crypto.getRandomValues(new Uint8Array(32)));
let auth=null, pending=null, timeout, busy=false, retryAt=0;
// Keep the access token in memory. Serialize refreshes across timer tabs
// because Spotify may replace a refresh token on use.
const exclusive=fn=>navigator.locks?navigator.locks.request('1erdna.spotify',fn):fn();
function vault(action,value){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('1erdna.spotify',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('remote');
  open.onerror=open.onblocked=()=>reject(Error('Local storage unavailable'));
  open.onsuccess=()=>{
   const db=open.result;
   const tx=db.transaction('remote',action==='get'?'readonly':'readwrite');
   const store=tx.objectStore('remote');
   const op=action==='put'?store.put(value,'current'):store[action]('current');
   tx.oncomplete=()=>resolve(op.result);
   tx.onabort=()=>reject(Error('Cannot save Spotify access'));
   db.close();
  };
 });
}
async function persist(session){
 if(!session.refresh)throw Error('Missing refresh token');
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const bytes=new TextEncoder().encode(session.refresh);
 const data=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes);
 await vault('put',{key,iv,data,id:session.id});
}
async function renew(old){
 return exclusive(async()=>{
  const saved=await vault('get');
  if(!saved||saved.id!==old.id||read('client')!==old.id)throw Error('Reconnect Spotify.');
  const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv:saved.iv},saved.key,saved.data);
  const refresh=new TextDecoder().decode(bytes);
  let next;
  try{next=await tokens({grant_type:'refresh_token',refresh_token:refresh},saved.id)}
  catch(err){
   if(err.expired)await vault('delete');
   throw err;
  }
  if(next.refresh&&next.refresh!==refresh)await persist(next);
  next.refresh ||= refresh;
  next.saved=true;
  return next;
 });
}
function connected(session){
 auth=session;clearPending();$('musicSetup').hidden=true;controls.hidden=false;
 note(session.saved?'Connected · Auto-reconnect is on for this browser.':'Connected for this visit. Browser storage unavailable.');
}
async function restore(){
 if(!client.value||auth||pending)return;
 const attempt={id:client.value,saved:true};
 auth=attempt;connect.disabled=client.disabled=true;
 note('Reconnecting to Spotify…');
 try{
  const session=await renew(attempt);
  if(auth===attempt)connected(session);
 }catch(err){
  if(auth!==attempt)return;
  reset(err.expired?'Spotify authorization expired. Connect again.':'Connect once to enable automatic reconnection.');
  $('musicSetup').open=true;
 }
}
function clearPending(){
 clearTimeout(timeout);pending?.close();pending=null;
}
function reset(message){
 clearPending();auth=null;controls.hidden=true;
 $('musicSetup').hidden=false;connect.disabled=false;client.disabled=false;
 $('musicCancel').hidden=true;note(message);
}
async function tokens(fields,id){
 const response=await fetch('https://accounts.spotify.com/api/token',{
  method:'POST',body:new URLSearchParams({...fields,client_id:id}),referrerPolicy:'no-referrer'
 });
 if(!response.ok){
  const err=Error('Spotify authorization failed. Try connecting again.');
  err.expired=response.status===400&&(await response.json().catch(()=>({}))).error==='invalid_grant';
  throw err;
 }
 const data=await response.json();
 if(!data.access_token)throw Error('Spotify did not return an access token.');
 return {access:data.access_token,refresh:data.refresh_token,until:Date.now()+data.expires_in*1000-30000,id};
}
$('musicCancel').onclick=()=>reset('Connection cancelled.');
connect.onclick=()=>authorize(false);
export function allowPlaylists(){
 if(!client.value||pending)return false;
 authorize(true);return true;
}
async function authorize(playlists){
 const id=client.value.trim();
 if(!/^[a-f0-9]{32}$/i.test(id)){note('Enter the 32-character public Client ID. Never paste a secret.');return}
 const popup=window.open('about:blank','_blank','popup,width=520,height=720');
 if(!popup){note('Allow pop-ups for this timer and retry.');return}
 popup.opener=null;
 const verifier=random(), state=random();
 const channel=pending=new BroadcastChannel('1erdna-spotify-'+state);
 connect.disabled=client.disabled=true;$('musicCancel').hidden=false;
 note('Finish signing in with Spotify in the new window.');
 timeout=setTimeout(()=>reset('Sign-in timed out. Try again.'),180000);
 channel.onmessage=async({data})=>{
  if(channel!==pending)return;
  channel.close();
  if(!data.code||data.error){reset('Spotify access was declined.');return}
  try{
   const session=await tokens({grant_type:'authorization_code',code:data.code,code_verifier:verifier,redirect_uri:redirect},id);
   if(channel!==pending)return;
   save('client',id);
   try{
    await exclusive(()=>persist(session));
    session.saved=true;
   }catch{session.saved=false}
   if(channel===pending)connected(session);
  }catch(e){if(channel===pending)reset(e.message)}
 };
 try{
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  const params=new URLSearchParams({response_type:'code',client_id:id,redirect_uri:redirect,
   scope:'user-modify-playback-state'+(playlists?' playlist-read-private playlist-read-collaborative':''),state,code_challenge_method:'S256',code_challenge:base64(new Uint8Array(digest))});
  popup.location.replace('https://accounts.spotify.com/authorize?'+params);
 }catch{popup.close();reset('Could not start Spotify sign-in. Use HTTPS and allow pop-ups.')}
};
$('musicDisconnect').onclick=async()=>{
 save('client','');client.value='';reset('Disconnected from this timer.');
 try{await exclusive(()=>vault('delete'))}catch{note('Disconnected. Could not clear browser storage.')}
};
window.addEventListener('storage',e=>{
 if(e.key==='lab.spotify.client'&&!e.newValue){client.value='';reset('Disconnected from this browser.')}
});
window.addEventListener('online',restore);
restore();
async function command(action){
 if(!auth||busy)return;
 if(Date.now()<retryAt){note('Spotify is busy. Wait a moment before trying again.');return}
 busy=true;
 let session=auth;
 try{
  if(Date.now()>=session.until){
   if(!session.refresh){reset('Session expired. Connect again.');return}
   const next=session.saved?await renew(session):await tokens({grant_type:'refresh_token',refresh_token:session.refresh},session.id);
   if(session!==auth)return;
   next.refresh ||= session.refresh;session=auth=next;
  }
  const response=await fetch('https://api.spotify.com/v1/me/player/'+action,{
   method:['play','pause'].includes(action)?'PUT':'POST',headers:{Authorization:'Bearer '+session.access},referrerPolicy:'no-referrer'
  });
  if(session!==auth)return;
  if(response.status===401){reset('Session expired. Connect again.');return}
  if(response.status===429)retryAt=Date.now()+1000*(Number(response.headers.get('Retry-After'))||30);
  note(response.ok?'Sent to Spotify.':({
   403:'Check Premium, app access and device restrictions.',
   404:'Start playing something in Spotify first.',
   429:'Spotify is busy. Please wait before trying again.'
  }[response.status]||'Spotify could not complete that command.'));
 }catch(e){if(auth===session){if(e.expired)reset('Spotify authorization expired. Connect again.');else note(e.message)}}
 finally{busy=false}
}
for(const button of controls.querySelectorAll('[data-command]'))button.onclick=()=>command(button.dataset.command);

// Request playlist access only when the user selects the import feature.
export async function playlistMetadata(link){
 const id=spotifyLink(link).match(/playlist\/([A-Za-z0-9]{22})$/)?.[1];
 if(!id)throw Error('Paste a full open.spotify.com/playlist/ link.');
 if(!auth?.access)throw Error('Connect Spotify first, then try again or use CSV.');
 if(Date.now()>=auth.until){
  const previous=auth;
  const renewed=previous.saved?await renew(previous):await tokens({grant_type:'refresh_token',refresh_token:previous.refresh},previous.id);
  if(auth!==previous)throw Error('Account changed. Retry import.');
  renewed.refresh ||= previous.refresh;
  auth=renewed;
 }
 const session=auth;
 async function get(path){
  const response=await fetch('https://api.spotify.com/v1/playlists/'+id+path,{
   headers:{Authorization:'Bearer '+session.access},referrerPolicy:'no-referrer',cache:'no-store'
  });
  if(auth!==session)throw Error('Spotify connection changed. Try again.');
  if(!response.ok)throw Error(({
   401:'Reconnect Spotify or use CSV.',
   403:'Spotify refused access. Allow playlist access or use CSV.',
   404:'Playlist unavailable. Check the link and permissions or use CSV.',
   429:'Spotify is busy. Try later or use CSV.'
  })[response.status]||'Spotify could not read this playlist. Try CSV.');
  return response.json();
 }
 const meta=await get('?fields=name');
 const songs=[];
 for(let offset=0;;){
  const page=await get('/items?limit=50&offset='+offset);
  if(!Array.isArray(page.items))throw Error('Unexpected Spotify playlist response.');
  for(const row of page.items){
   const t=row?.item??row?.track;
   songs.push(t?.name&&(!t.type||t.type==='track')?{title:t.name,artists:(t.artists||[]).map(a=>a.name),uri:t.id||''}:{title:'Unavailable item',artists:[],unavailable:true});
  }
  if(!page.next)break;
  if(!page.items.length)throw Error('Spotify returned an incomplete playlist. Try again.');
  offset+=page.items.length;
 }
 return {name:meta.name||'Spotify playlist',link:spotifyLink(link),songs};
}
