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
 $('Now').textContent=tracks.find(t=>t.id===current)?.name||'Add songs to get started';
 for(const button of rows.querySelectorAll('[data-song]'))button.setAttribute('aria-current',String(button.dataset.song===current));
}
function select(id){
 current=id;remember('track.'+list.value,id||'');paint();
}
async function loadList(id,keep=false){
 if(!keep)release();
 const items=await transaction(['tracks'],s=>s('tracks').index('playlist').getAll(id));
 if(id!==list.value)return;
 tracks=items.sort((a,b)=>a.order-b.order);
 bag=[];history=[];
 rows.replaceChildren();
 for(const track of tracks){
  const li=document.createElement('li'),button=document.createElement('button'),remove=document.createElement('button');
  button.textContent=track.name;button.title=track.name;button.dataset.song=track.id;
  button.onclick=()=>{bag=[];history=[];play(track.id)};
  remove.textContent='×';remove.setAttribute('aria-label','Remove '+track.name);
  remove.onclick=()=>edit(()=>removeSongs([track.id],false));
  li.append(button,remove);rows.append(li);
 }
 const last=keep?current:pref('track.'+id);
 select(tracks.some(t=>t.id===last)?last:tracks[0]?.id);
 remember('list',id);
}
async function loadLists(preferred){
 const all=await transaction(['lists'],s=>s('lists').getAllKeys());
 const names=await transaction(['lists'],s=>s('lists').getAll());
 list.replaceChildren(...all.map((key,i)=>new Option(names[i],key)));
 list.value=all.includes(preferred)?preferred:'practice';
 await loadList(list.value);
}
async function edit(fn){
 if(panel.hasAttribute('aria-busy'))return;
 panel.setAttribute('aria-busy','true');say('');
 list.disabled=$('Add').disabled=$('New').disabled=true;
 try{await fn()}
 catch(error){say(error?.name==='QuotaExceededError'?'Not enough browser storage. Try fewer songs.':'Could not update local music. Check browser storage permissions.')}
 finally{panel.removeAttribute('aria-busy');list.disabled=$('Add').disabled=$('New').disabled=!db}
}
async function removeSongs(ids,whole){
 if(whole&&!confirm('Delete this playlist and its browser copies? Original files will stay on your device.'))return;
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
 if(!db)edit(async()=>{db=await openDB();await loadLists(pref('list'))});
};
panel.onclose=()=>$('Open').blur();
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
$('Delete').onclick=()=>{if(list.value!=='practice')edit(()=>removeSongs(tracks.map(t=>t.id),true))};
$('Add').onclick=()=>$('Files').click();
$('Files').onchange=()=>{
 const files=Array.from($('Files').files).filter(f=>f.size&&(/^audio\//.test(f.type)||/\.(mp3|m4a|wav|ogg|flac|aac|opus)$/i.test(f.name)));
 $('Files').value='';
 if(!files.length){say('Choose audio files supported by your browser.');return}
 edit(async()=>{
  const playlist=list.value;
  let order=tracks.at(-1)?.order||0;
  say('Saving in this browser…');
  await write(['tracks','audio'],s=>{
   for(const file of files){
    const id=crypto.randomUUID();
    s('tracks').add({playlist,id,name:file.name,order:++order});
    s('audio').add(file,id);
   }
  });
  await loadList(playlist,true);say('Saved in this browser.');
 });
};
async function play(id){
 if(!id)return;
 if(loaded!==id)release();
 const job=++epoch;
 loading=true;select(id);say('');
 try{
  if(loaded!==id){
   const file=await transaction(['audio'],s=>s('audio').get(id));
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
