import {allowPlaylists,playlistMetadata} from './spotify.mjs?v=3';
import {matchSongs,tags,readCSV} from './song-match.mjs?v=1';
let imported=null,entries=[],playlists=new Map();
// Audio never leaves this profile. The playlist index contains no media bytes.
const $=id=>document.getElementById('local'+id);
const panel=$('Panel'),list=$('List'),slider=$('Volume'),rows=$('Tracks');
const audio=new Audio();
audio.preload='none';
let db,tracks=[],current=null,url='',loaded=null,epoch=0,loading=false,bag=[],history=[];
const say=message=>$('Status').textContent=message;
function pref(key,fallback=''){
 try{return localStorage.getItem('1erdna.localMusic.'+key)??fallback}catch{return fallback}
}
function remember(key,value){
 try{localStorage.setItem('1erdna.localMusic.'+key,value)}catch{}
}
function openDB(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('1erdna.localMusic',1);
  req.onupgradeneeded=()=>{
   const d=req.result;
   d.createObjectStore('lists').put('Practice','practice');
   d.createObjectStore('tracks',{keyPath:'id'}).createIndex('playlist','playlist');
   d.createObjectStore('audio');
  };
  req.onsuccess=()=>resolve(req.result);
  req.onerror=req.onblocked=()=>reject(req.error);
 });
}
function transaction(stores,fn,mode='readonly'){
 return new Promise((resolve,reject)=>{
  const tx=db.transaction(stores,mode);
  tx.onabort=()=>reject(tx.error);
  const result=fn(name=>tx.objectStore(name));
  tx.oncomplete=()=>resolve(result?.result);
 });
}
const write=(names,fn)=>transaction(names,fn,'readwrite');
function release(){
 epoch++;loading=false;
 audio.pause();audio.removeAttribute('src');audio.load();
 if(url)URL.revokeObjectURL(url);
 url='';loaded=null;
}
function paint(){
 const playing=loading||!audio.paused;
 $('Open').classList.toggle('playing',playing);
 $('Play').textContent=playing?'Pause':'Play';
 for(const button of [$('Prev'),$('Play'),$('Next')])button.disabled=!tracks.length;
 $('Delete').disabled=list.value==='practice';
 $('Count').textContent=tracks.length?('Track '+(tracks.findIndex(t=>t.id===current)+1)+' of '+tracks.length):'No tracks';
 $('Now').textContent=tracks.find(t=>t.id===current)?.name||(imported?'Add a folder to find your songs':'Add songs to get started');
 for(const button of rows.querySelectorAll('[data-song]'))button.setAttribute('aria-current',String(button.dataset.song===current));
}
function select(id){
 current=id;remember('track.'+list.value,id||'');paint();
}
async function loadList(id,keep=false){
 if(!keep)release();
 const info=playlists.get(id);
 const source=typeof info==='object'?info:null;
 const items=await transaction(['tracks'],s=>source?s('tracks').getAll():s('tracks').index('playlist').getAll(id));
 if(id!==list.value)return;
 imported=source;
 $('Report').hidden=!source;
 $('Missing').checked=false;
 $('Hint').textContent=source?'Add songs or a folder to Practice to match by filename or MP3 tags. Missing songs are skipped.':'Folder imports include subfolders. Only audio copies are saved in this browser.';
 if(source){
  const matches=matchSongs(source.songs,items);
  entries=source.songs.map((song,i)=>({
   id:id+'-'+i,audioId:matches[i]?.id,missing:!matches[i],uri:song.uri,
   name:[song.title,song.artists.join(', ')].filter(Boolean).join(' — ')
  }));
  tracks=entries.filter(t=>!t.missing);
  $('Totals').textContent=tracks.length+' matched · '+(entries.length-tracks.length)+' missing';
  $('Source').hidden=!source.link;
  if(source.link)$('Source').href=source.link;
 }else entries=tracks=items.sort((a,b)=>a.order-b.order);
 bag=[];history=[];
 rows.replaceChildren();
 for(const track of entries){
  const li=document.createElement('li'),button=document.createElement('button'),remove=document.createElement('button');
  button.textContent=track.name;button.title=track.name;button.dataset.song=track.id;
  button.onclick=()=>{bag=[];history=[];play(track.id)};
  remove.textContent='×';remove.setAttribute('aria-label','Remove '+track.name);
  remove.onclick=()=>edit(()=>removeSongs([track.id],false));
  li.append(button);
  if(!source)li.append(remove);
  if(track.missing){
   li.className='missing';button.disabled=true;
   button.textContent='Missing · '+track.name;
  }
  if(track.uri&&/^[a-zA-Z0-9]{22}$/.test(track.uri)){
   const a=document.createElement('a');
   a.href='https://open.spotify.com/track/'+track.uri;a.textContent='Spotify ↗';
   a.rel='noopener noreferrer';a.target='_blank';li.append(a);
  }
  rows.append(li);
 }
 const last=keep?current:pref('track.'+id);
 select(tracks.some(t=>t.id===last)?last:tracks[0]?.id);
 remember('list',id);
}
async function loadLists(preferred){
 const all=await transaction(['lists'],s=>s('lists').getAllKeys());
 const names=await transaction(['lists'],s=>s('lists').getAll());
 playlists=new Map(all.map((key,i)=>[key,names[i]]));
 list.replaceChildren(...all.map((key,i)=>new Option(names[i]?.name||names[i],key)));
 list.value=all.includes(preferred)?preferred:'practice';
 await loadList(list.value);
}
async function edit(fn){
 if(panel.hasAttribute('aria-busy'))return;
 panel.setAttribute('aria-busy','true');say('');
 list.disabled=$('Folder').disabled=$('CSV').disabled=$('Fetch').disabled=$('Add').disabled=$('New').disabled=true;
 try{await fn()}
 catch(error){say(error?.name==='QuotaExceededError'?'Not enough browser storage. Try fewer songs.':'Could not update local music. Check browser storage permissions.')}
 finally{panel.removeAttribute('aria-busy');list.disabled=$('Folder').disabled=$('CSV').disabled=$('Fetch').disabled=$('Add').disabled=$('New').disabled=!db}
}
async function removeSongs(ids,whole){
 if(whole&&!confirm(imported?'Remove this imported list? Your audio stays in the library.':'Delete this playlist and its browser copies? Imported lists using those copies may show missing songs. Original files stay on your device.'))return;
 const id=list.value;
 await write(['tracks','audio','lists'],s=>{
  for(const key of ids){s('tracks').delete(key);s('audio').delete(key)}
  if(whole)s('lists').delete(id);
 });
 if(whole)await loadLists('practice');
 else await loadList(id,!ids.includes(current));
}
$('Open').onclick=()=>{
 panel.showModal();
 if(!$('URL').value){
  try{const link=localStorage.getItem('lab.spotify.link');if(link?.includes('/playlist/'))$('URL').value=link}catch{}
 }
 if(!db)edit(async()=>{db=await openDB();await loadLists(pref('list'))});
};
panel.onclose=()=>$('Open').blur();
panel.addEventListener('click',()=>{if(!panel.open)$('Open').blur()});
const capture=document.getElementById('recordingTarget');
function protect(){
 $('Open').disabled=capture.disabled&&capture.value==='screen';
 if($('Open').disabled&&panel.open)panel.close();
}
new MutationObserver(protect).observe(capture,{attributeFilter:['disabled']});
protect();
list.onchange=()=>edit(()=>loadList(list.value));
$('New').onclick=()=>{$('Form').hidden=false;$('Name').focus()};
$('Cancel').onclick=()=>{$('Form').hidden=true};
$('Form').onsubmit=e=>{
 e.preventDefault();
 const name=$('Name').value.trim();
 if(!name||Array.from(list.options).some(o=>o.text.toLowerCase()===name.toLowerCase())){say('Choose a new playlist name.');return}
 edit(async()=>{
  const id=crypto.randomUUID();
  await write(['lists'],s=>s('lists').add(name,id));
  $('Name').value='';$('Form').hidden=true;
  await loadLists(id);
 });
};
$('Delete').onclick=()=>{if(list.value!=='practice')edit(()=>removeSongs(imported?[]:tracks.map(t=>t.id),true))};
$('Add').onclick=()=>$('Files').click();
$('Missing').onchange=()=>{
 for(const li of rows.children)li.hidden=$('Missing').checked&&!li.classList.contains('missing');
};
$('Folder').onclick=()=>$('Directory').click();
$('Directory').onchange=$('Files').onchange=e=>{
 const files=Array.from(e.target.files).filter(f=>f.size&&(/^audio\//.test(f.type)||/\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(f.name)));
 e.target.value='';
 if(!files.length){say('No audio files found.');return}
 edit(async()=>{
  const playlist=imported?'practice':list.value;
  const old=await transaction(['tracks'],s=>s('tracks').index('playlist').getAll(playlist));
  const seen=new Set(old.map(t=>JSON.stringify([t.name,t.size,t.modified])));
  let order=old.reduce((max,t)=>Math.max(max,t.order),0),added=0;
  try{
   for(let i=0;i<files.length;i+=20){
    say('Checking '+Math.min(i+20,files.length)+' of '+files.length+' files…');
    const batch=[];
    for(const file of files.slice(i,i+20)){
     const key=JSON.stringify([file.name,file.size,file.lastModified]);
     if(seen.has(key))continue;
     seen.add(key);
     const meta=await tags(file).catch(()=>({}));
     batch.push({file,track:{playlist,id:crypto.randomUUID(),name:file.name,size:file.size,modified:file.lastModified,
      parent:file.webkitRelativePath?.split('/').at(-2)||'',order:++order,...meta}});
    }
    if(!batch.length)continue;
    await write(['tracks','audio'],s=>{
     for(const {track,file} of batch){
      s('tracks').add(track);
      s('audio').add(file,track.id);
     }
    });
    added+=batch.length;
   }
  }finally{await loadList(list.value,true)}
  say(added+' added · '+(files.length-added)+' duplicates skipped.');
 });
};
async function importList(get){
 say('Reading playlist…');
 let info;
 try{info=await get()}catch(e){say(e.message);return}
 if(!info.songs.length){say('No tracks in this playlist.');return}
 const id=crypto.randomUUID();
 const original=info.name;
 for(let n=2;Array.from(list.options).some(o=>o.text===info.name);n++)info.name=original+' ('+n+')';
 await write(['lists'],s=>s('lists').add(info,id));
 await loadLists(id);$('Import').open=false;
 say('Imported '+info.songs.length+' entries. Add a music folder to match more.');
}
$('Allow').onclick=()=>{
 if(!allowPlaylists())say('Connect from the Spotify panel first, then allow playlist access here.');
};
$('Fetch').onclick=()=>edit(()=>importList(()=>playlistMetadata($('URL').value)));
$('CSV').onclick=()=>$('Sheet').click();
$('Sheet').onchange=()=>{
 const file=$('Sheet').files[0];$('Sheet').value='';
 if(file)edit(()=>importList(async()=>({name:file.name.replace(/\.csv$/i,''),songs:readCSV(await file.text())})));
};
async function play(id){
 if(!id)return;
 if(loaded!==id)release();
 const job=++epoch;
 loading=true;select(id);say('');
 try{
  if(loaded!==id){
   const source=tracks.find(t=>t.id===id)?.audioId||id;
   const file=await transaction(['audio'],s=>s('audio').get(source));
   if(job!==epoch)return;
   url=URL.createObjectURL(file);audio.src=url;loaded=id;
  }
  await audio.play();
 }catch(error){
  if(job===epoch)say(error.name==='NotAllowedError'?'Press Play to start audio.':'Cannot play this file. Try another track.');
 }finally{if(job===epoch){loading=false;paint()}}
}
let shuffle=pref('shuffle')==='true';
$('Shuffle').setAttribute('aria-pressed',String(shuffle));
$('Shuffle').onclick=()=>{
 shuffle=!shuffle;bag=[];history=[];
 $('Shuffle').setAttribute('aria-pressed',String(shuffle));remember('shuffle',shuffle);
};
function step(direction){
 if(!tracks.length)return;
 if(shuffle&&tracks.length>1){
  if(direction<0&&history.length){bag.push(current);play(history.pop());return}
  if(!bag.length){
   bag=tracks.map(t=>t.id).filter(id=>id!==current);
   for(let i=bag.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [bag[i],bag[j]]=[bag[j],bag[i]];
   }
  }
  history.push(current);if(history.length>tracks.length)history.shift();
  play(bag.pop());return;
 }
 const i=tracks.findIndex(t=>t.id===current);
 if(tracks.length===1&&loaded)audio.currentTime=0;
 play(tracks[(i+direction+tracks.length)%tracks.length].id);
}
$('Prev').onclick=()=>step(-1);
$('Next').onclick=()=>step(1);
$('Play').onclick=()=>{
 if(!loading&&audio.paused){play(current);return}
 epoch++;loading=false;audio.pause();paint();
};
audio.onended=()=>step(1);
audio.onpause=audio.onplaying=paint;
slider.value=pref('volume','60');
function adjust(){
 audio.volume=Number(slider.value)/100;
 $('Percent').textContent=slider.value+'%';
}
slider.oninput=()=>{adjust();remember('volume',slider.value)};
adjust();paint();
