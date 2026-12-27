import {display} from './solve-time.mjs';
const names=['Start','Cross','F2L','OLL','PLL'];
export function splits(marks){
 return names.map((_,i)=>i&&marks[i]!=null&&marks[i-1]!=null?marks[i]-marks[i-1]:null);
}
export function ordered(marks){
 const values=marks.filter(t=>t!=null);
 return values.every((t,i)=>Number.isFinite(t)&&t>=0&&(!i||t>values[i-1]));
}
export function analysis({get,saveMarks,clips}){
 const $=id=>document.getElementById(id);
 const dialog=$('analysis'),a=$('primaryClip'),b=$('secondClip'),note=$('reviewNote');
 let item,marks,previous,second,recording,frame,urls=[],generation=0;
 const ms=()=>Math.round(a.currentTime*1000);
 const comparing=()=>!$('comparePanel').hidden;
 const speed=()=>Number($('reviewRate').value);
 function pause(){a.pause();b.pause()}
 function seek(video,t){
  if(video.readyState)video.currentTime=Math.max(0,Math.min(t,video.duration||Infinity));
 }
 function align(){
  if(comparing())seek(b,a.currentTime+((second?.marks?.[0]??0)-(marks[0]??0))/1000);
 }
 function update(){
  $('position').textContent=display(ms());
  if(comparing()&&!a.paused){
   const target=a.currentTime+((second?.marks?.[0]??0)-(marks[0]??0))/1000;
   if(target<0||target>=b.duration){b.pause();return}
   if(Math.abs(b.currentTime-target)>.15)seek(b,target);
   if(b.paused)b.play().catch(()=>{});
  }
 }
 function render(){
  const durations=splits(marks);
  $('splits').replaceChildren(...names.map((name,i)=>{
   const button=document.createElement('button'),time=document.createElement('strong'),split=document.createElement('small');
   button.textContent=name;
   time.textContent=display(marks[i]);
   split.textContent=i&&durations[i]!=null?'+'+display(durations[i]):i?'End':'Offset';
   button.append(time,split);
   button.onclick=()=>{
    if(!a.readyState||recording)return;
    pause();
    const next=marks.slice();next[i]=ms();
    if(!ordered(next)){note.textContent='Marks must increase from Start through PLL. Move the playhead or clear old marks.';return}
    previous=marks;marks=next;commit();
   };
   return button;
  }));
  $('stageBar').replaceChildren(...durations.flatMap((d,i)=>{
   if(!d)return [];
   const node=document.createElement('span');
   node.style.flex=String(d);node.title=names[i]+' '+display(d);return [node];
  }));
  $('undoMark').disabled=!previous;
  $('clearMarks').disabled=!marks.some(t=>t!=null);
 }
 function commit(){
  render();align();
  const total=marks[0]!=null&&marks[4]!=null?'Solve '+display(marks[4]-marks[0])+' · ':'';
  note.textContent=total+(item.id?'Marks saved in this browser.':'File preview only. Marks last until you close.');
  if(item.id)saveMarks(item.id,marks).catch(()=>note.textContent='Could not save marks on this device.');
 }
 $('undoMark').onclick=()=>{if(previous){marks=previous;previous=null;commit()}};
 $('clearMarks').onclick=()=>{previous=marks;marks=Array(5).fill(null);commit()};
 function load(video,entry){
  const url=URL.createObjectURL(entry.blob);
  urls.push(url);video.src=url;video.playbackRate=speed();
  video.onloadedmetadata=()=>{
   // MediaRecorder WebM files may need a seek to discover their duration.
   if(video.duration===Infinity){
    video.addEventListener('seeked',()=>seek(video,0),{once:true});
    seek(video,1e8);
   }
  };
  video.onerror=()=>note.textContent='This browser could not decode the video. Try MP4 or WebM.';
 }
 function compare(entry){
  pause();second=entry;
  $('comparePanel').hidden=!entry;
  if(!entry){b.removeAttribute('src');b.load();return}
  load(b,entry);$('compareName').textContent=entry.name;
  b.onloadeddata=align;
 }
 $('compare').onchange=async()=>{
  const id=Number($('compare').value);
  if(!id)return compare(null);
  try{const entry=await get(id);if(dialog.open&&id===Number($('compare').value))compare(entry)}
  catch{note.textContent='Unable to open comparison video.'}
 };
 $('localCompare').onclick=()=>$('compareFile').click();
 $('compareFile').onchange=e=>{
  const file=e.target.files[0];if(!file)return;
  $('compare').value='';compare({name:file.name,blob:file});e.target.value='';
 };
 $('reviewRate').onchange=()=>{a.playbackRate=b.playbackRate=speed()};
 a.ontimeupdate=update;
 a.onseeked=()=>{align();update()};
 a.onplay=()=>{$('playBoth').textContent='Pause';align();if(comparing())b.play().catch(()=>{})};
 a.onpause=()=>{$('playBoth').textContent='Play';b.pause()};
 $('playBoth').onclick=()=>a.paused?a.play().catch(()=>note.textContent='Video unavailable.'):pause();
 function step(delta){pause();seek(a,a.currentTime+delta/Number($('frameRate').value))}
 $('goBack').onclick=()=>step(-1);$('goForward').onclick=()=>step(1);
 dialog.addEventListener('keydown',e=>{
  if(recording||e.target.matches('select,input,video'))return;
  if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();step(e.key==='ArrowLeft'?-1:1)}
 });
 function stopExport(cancel=false){
  if(!recording)return;
  const job=recording;
  job.cancelled=cancel;
  cancelAnimationFrame(frame);
  if(job.recorder.state!=='inactive')job.recorder.stop();
  job.stream.getTracks().forEach(t=>t.stop());
  recording=null;pause();a.playbackRate=speed();a.controls=true;
  for(const n of dialog.querySelectorAll('.actions,#splits'))n.inert=false;
  if(cancel)note.textContent='Export canceled.';
 }
 $('overlayExport').onclick=async()=>{
  if(recording||!a.readyState)return;
  if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){note.textContent='This browser does not support video export.';return}
  pause();compare(null);$('compare').value='';
  const canvas=document.createElement('canvas');
  const ratio=Math.min(1,1280/Math.max(a.videoWidth,a.videoHeight));
  canvas.width=2*Math.round(a.videoWidth*ratio/2);canvas.height=2*Math.round(a.videoHeight*ratio/2);
  const ctx=canvas.getContext('2d'),chunks=[],start=marks[0]??0,stop=marks[4]??Infinity;
  const version=generation;
  try{
   const stream=canvas.captureStream(30);
   const recorder=new MediaRecorder(stream);
   const job=recording={stream,recorder};
   recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   recorder.onstop=()=>{
    if(job.cancelled||version!==generation)return;
    if(!chunks.length){note.textContent='No frames captured. Try another format.';return}
    const blob=new Blob(chunks,{type:recorder.mimeType});
    const link=elLink(blob);
    note.replaceChildren(link);link.click();
   };
   recorder.onerror=()=>{stopExport(true);note.textContent='Export failed. Try a different browser.'};
   function elLink(blob){
    const link=document.createElement('a');link.href=URL.createObjectURL(blob);urls.push(link.href);
    link.download='1erdna-lab-analysis.'+(blob.type.includes('mp4')?'mp4':'webm');
    link.textContent='Download silent video with timer';return link;
   }
   function paint(){
    if(job!==recording)return;
    const now=ms(),w=canvas.width,h=canvas.height,font=Math.round(Math.min(w,h)*.048);
    ctx.drawImage(a,0,0,w,h);
    ctx.fillStyle='#031024e6';ctx.fillRect(0,h-font*2,w,font*2);
    ctx.font='600 '+font+'px monospace';ctx.fillStyle='#7edeff';
    const phase=names.slice(1).find((_,i)=>marks[i+1]==null||marks[i+1]>now);
    ctx.fillText('LAB  /  '+display(Math.max(0,now-start))+'  '+(phase||'Finish'),font*.5,h-font*.65);
    if(now>=stop||a.ended)stopExport();else frame=requestAnimationFrame(paint);
   }
   for(const n of dialog.querySelectorAll('.actions,#splits'))n.inert=true;
   a.controls=false;a.playbackRate=1;
   note.textContent='Exporting in real time without audio. Stay on this tab. Close to cancel.';
   seek(a,start/1000);
   await a.play();
   if(recording!==job)return;
   recorder.start();paint();
  }catch{stopExport(true);note.textContent='Export failed. Check playback support.'}
 };
 dialog.addEventListener('close',()=>{
  generation++;stopExport(true);pause();
  for(const v of [a,b]){v.onerror=null;v.removeAttribute('src');v.load()}
  urls.forEach(url=>URL.revokeObjectURL(url));urls=[];
  document.activeElement?.blur?.();
 });
 return function open(entry){
  if(!entry)return;
  item=entry;marks=item.marks?.slice()||Array(5).fill(null);previous=null;
  $('clipName').textContent=entry.name;
  $('compare').replaceChildren(new Option('Compare with another replay…',''),...clips().filter(c=>c.id!==entry.id).map(c=>new Option(c.name,c.id)));
  compare(null);load(a,item);render();
  note.textContent='Frame steps use the selected FPS. Comparison aligns saved start marks. Exports are silent.';
  dialog.showModal();
 };
}
