// One local choice per browser. Never put media in solve history or Firebase.
const $=id=>document.getElementById(id);
const panel=$('wallPanel'),wall=$('wall'),sample=$('wallSample'),pause=$('pauseMotion');
const dim=$('wallDim'),motion=$('wallAnimate'),status=$('wallStatus');
const themes=[...$('wallThemes').querySelectorAll('button')];
const reduce=matchMedia('(prefers-reduced-motion: reduce)');
const defaults=()=>({kind:'original',dim:0,motion:!reduce.matches});
let active=defaults(),draft,request=0;
const urls=new WeakMap();
function storage(value){
 return new Promise((resolve,reject)=>{
  const open=indexedDB.open('1erdna.wallpaper',1);
  open.onupgradeneeded=()=>open.result.createObjectStore('settings');
  open.onerror=open.onblocked=()=>reject(Error('Browser storage unavailable'));
  open.onsuccess=()=>{
   const db=open.result;
   const tx=db.transaction('settings',value?'readwrite':'readonly');
   const store=tx.objectStore('settings');
   const op=value?store.put(value,'current'):store.get('current');
   tx.oncomplete=()=>resolve(op.result);
   tx.onabort=()=>reject(tx.error);
   db.close();
  };
 });
}
function release(el){
 if(!el)return;
 if(el.tagName==='VIDEO'){el.pause();el.removeAttribute('src');el.load()}
 const url=urls.get(el);
 if(url){URL.revokeObjectURL(url);urls.delete(el)}
 el.remove();
}
async function decode(choice){
 if(!choice.file)return null;
 const video=choice.kind==='video';
 const el=document.createElement(video?'video':'img');
 if(video){
  el.muted=true;el.defaultMuted=true;el.loop=true;el.playsInline=true;el.preload='auto';
 }
 const url=URL.createObjectURL(choice.file);
 urls.set(el,url);
 try{
  await new Promise((resolve,reject)=>{
   const timeout=setTimeout(reject,20000);
   el[video?'onloadeddata':'onload']=()=>{clearTimeout(timeout);resolve()};
   el.onerror=()=>{clearTimeout(timeout);reject()};
   el.src=url;
  });
  if(video&&!el.videoWidth)throw Error();
  return el;
 }catch{release(el);throw Error('Cannot display this file. Try a JPEG, PNG, MP4 or WebM.')}
}
// Keep native video playback independent of the solve clock and camera.
const saver=$('videoSaver');
function holdVideo(){
 return wall.style.display==='none';
}
new MutationObserver(()=>{
 if(active.kind==='video')animate(wall,!pause.checked&&!panel.open);
}).observe(wall,{attributeFilter:['style']});
const speed=$('wallSpeed');
const videoRate=choice=>[0.25,0.5,0.75,1].includes(choice.rate)?choice.rate:0.5;
if(speed)speed.onchange=()=>{
 if(draft?.kind!=='video')return;
 draft.rate=Number(speed.value);
 sample.querySelector('video').playbackRate=videoRate(draft);
};
function animate(host,on){
 on=on&&!document.hidden;
 host.classList.toggle('still',!on);
 const video=host.querySelector('video');
 if(video){
  if(host===wall&&holdVideo())on=false;
  if(on===!video.paused)return;
  if(on)video.play().catch(()=>{
   if((host!==wall||!holdVideo())&&video.parentNode===host&&video.paused&&!host.classList.contains('still')){
    if(host===sample){motion.checked=false;status.textContent='Playback blocked. Enable Motion to retry.'}
    else pause.checked=true;
   }
  });
  else video.pause();
 }
}
function paint(host,choice,node){
 release(host.firstElementChild);
 host.className=choice.kind;
 host.style.setProperty('--shade',choice.dim/100);
 if(node?.tagName==='VIDEO')node.playbackRate=videoRate(choice);
 if(node)host.append(node);
}
function show(choice,node){
 active=choice;
 wall.dataset.economy=String(choice.kind==='video'&&choice.saver!==false);
 paint(wall,choice,node);
 wall.hidden=choice.kind==='original';
 document.body.style.setProperty('--original-dim',choice.kind==='original'?choice.dim/100:0);
 pause.checked=!choice.motion;
 animate(wall,choice.motion);
}
// Move the current video into the preview instead of decoding a second copy.
// Restore the original rate on cancel or before previewing another choice.
let borrowed=null;
function returnVideo(){
 if(!borrowed)return;
 borrowed.pause();
 borrowed.playbackRate=videoRate(active);
 wall.append(borrowed);
 borrowed=null;
}
function preview(choice,node){
 draft=choice;paint(sample,draft,node);
 dim.value=choice.dim;$('wallValue').textContent=choice.dim+'%';
 if(saver){
  $('videoOptions').hidden=choice.kind!=='video';
  saver.checked=choice.saver!==false;
  speed.value=String(videoRate(choice));
 }
 motion.disabled=choice.kind==='photo';
 motion.checked=choice.motion&&!motion.disabled;
 animate(sample,motion.checked);
 for(const b of themes)b.setAttribute('aria-pressed',String(b.dataset.theme===choice.kind));
 for(const k of ['Photo','Video'])$('pick'+k).setAttribute('aria-pressed',String(choice.kind===k.toLowerCase()));
 status.textContent=choice.file?.name||'Choose a wallpaper or use your own file.';
}
async function choose(choice){
 const id=++request;
 $('wallApply').disabled=true;
 status.textContent='Preparing preview…';
 try{
  const node=await decode(choice);
  if(id!==request){release(node);return}
  returnVideo();
  preview(choice,node);
 }catch(e){if(id===request)status.textContent=e.message}
 finally{if(id===request)$('wallApply').disabled=!draft}
}
$('wallOpen').onclick=()=>{
 panel.showModal();animate(wall,false);
 const choice={...active,motion:!pause.checked};
 const video=wall.querySelector('video');
 if(!video){choose(choice);return}
 ++request;
 borrowed=video;
 preview(choice,video);
 $('wallApply').disabled=false;
};
$('wallClose').onclick=()=>panel.close();
panel.onclose=()=>{
 ++request;returnVideo();release(sample.firstElementChild);draft=null;
 animate(wall,!pause.checked);$('wallOpen').blur();
};
for(const b of themes)b.onclick=()=>{
 choose({...defaults(),kind:b.dataset.theme,dim:b.dataset.theme==='original'?0:32,motion:draft?.motion??!reduce.matches});
};
$('wallReset').onclick=()=>{choose(defaults())};
for(const kind of ['Photo','Video']){
 const input=$('wall'+kind);
 $('pick'+kind).onclick=()=>{input.click()};
 input.onchange=()=>{
  const file=input.files[0];input.value='';
  if(!file)return;
  choose({kind:kind.toLowerCase(),file,dim:45,motion:!reduce.matches});
 };
}
dim.oninput=()=>{
 if(!draft)return;
 draft.dim=Number(dim.value);sample.style.setProperty('--shade',draft.dim/100);
 $('wallValue').textContent=dim.value+'%';
};
motion.onchange=()=>{
 if(draft)draft.motion=motion.checked;
 animate(sample,motion.checked);
};
$('wallApply').onclick=async()=>{
 if(!draft)return;
 const choice={...draft};
 if(saver&&choice.kind==='video')choice.saver=saver.checked;
 borrowed=null;
 show(choice,sample.firstElementChild);
 panel.close();$('wallOpen').blur();
 try{await storage(choice)}
 catch{
  $('wallNotice').hidden=false;
  setTimeout(()=>$('wallNotice').hidden=true,6500);
 }
};
pause.addEventListener('change',()=>{
 ++request;active.motion=!pause.checked;
 animate(wall,active.motion);
 storage(active).catch(()=>{});
});
document.addEventListener('visibilitychange',()=>{
 animate(wall,!pause.checked&&!panel.open);
 if(panel.open)animate(sample,motion.checked);
});
async function restore(){
 const id=request;
 try{
  const choice=await storage();
  if(!choice||id!==request)return;
  if(reduce.matches)choice.motion=false;
  const node=await decode(choice);
  if(id!==request){release(node);return}
  show(choice,node);
 }catch{ /* Local media can become unavailable after site data is cleared. */ }
}
restore();
