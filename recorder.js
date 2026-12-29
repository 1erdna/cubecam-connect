// 1erdna Lab — website-only manual recording, with optional browser-tab capture.
// Website-only mode draws our own 1erdna Lab session canvas. It never sees other tabs,
// system windows, or desktop pixels. No uploads or external recording services.
const rec = id => document.getElementById(id);
const startButton = rec('startScreenRecording');
const stopButton = rec('stopScreenRecording');
const target = rec('recordingTarget');
const badge = rec('recordingBadge');
const timerLabel = rec('recordingElapsed');
const message = rec('recordingMessage');
const result = rec('recorderResult');
const player = rec('recordingPlayback');
const downloadLink = rec('recordingDownload');
const sizeText = rec('recordingSize');
const studioCanvas = rec('studioRecordingCanvas');
let studio=null;

let stream = null;
let mediaRecorder = null;
let chunks = [];
let clipUrl = null;
let pending = false;
let startedAt = 0;
let clockFrame = null;
let videoFrame = null;
let streamMode = 'website';
let lastCanvasDrawAt = 0;
let frames=0,framePeriod=1000/25,nextClock=0;
const captureHealth=()=>Math.round(frames*1000/Math.max(1,performance.now()-startedAt))+' fps drawn';

const c = {
  background: '#05070b', panel: '#0b1018', edge: '#2d4558',
  foreground: '#f1f8ff', muted: '#8da8bc', blue: '#29baff',
  bright: '#93dfff', quiet: '#0e1b28'
};

function badgeStatus(label, state='idle') {
  badge.textContent = label;
  badge.dataset.state = state;
}

function smallTime(ms) {
  const s = Math.floor(ms/1000);
  return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0');
}

function rounded(x,y,w,h,r=16) {
  r=Math.min(r,w/2,h/2);
  studio.beginPath();
  studio.moveTo(x+r,y);
  studio.lineTo(x+w-r,y);studio.quadraticCurveTo(x+w,y,x+w,y+r);
  studio.lineTo(x+w,y+h-r);studio.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  studio.lineTo(x+r,y+h);studio.quadraticCurveTo(x,y+h,x,y+h-r);
  studio.lineTo(x,y+r);studio.quadraticCurveTo(x,y,x+r,y);
  studio.closePath();
}
function panel(x,y,w,h) {
  rounded(x,y,w,h,2);
  studio.fillStyle=c.panel;studio.fill();
  studio.strokeStyle=c.edge;studio.lineWidth=1.5;studio.stroke();
}
function label(str,x,y,{size=15,color=c.muted,bold=false,align='left'}={}) {
  studio.save();
  studio.fillStyle=color;
  studio.font=(bold?'700 ':'500 ')+size+'px system-ui, sans-serif';
  studio.textAlign=align;studio.textBaseline='alphabetic';
  studio.fillText(String(str),x,y);
  studio.restore();
}
function wrapLines(str,x,y,maxWidth,lineHeight,maxLines=3) {
  studio.font='600 27px system-ui, sans-serif';
  studio.fillStyle=c.foreground;
  studio.textAlign='left';
  const words=String(str||'Waiting for scramble…').split(/\s+/);
  let line='',lineIndex=0;
  for(const word of words) {
    const next=(line?line+' ':'')+word;
    if(studio.measureText(next).width>maxWidth && line) {
      if(lineIndex<maxLines) studio.fillText(line,x,y+lineIndex*lineHeight);
      lineIndex++;line=word;
    } else line=next;
  }
  if(lineIndex<maxLines)studio.fillText(line,x,y+lineIndex*lineHeight);
}

function cameraVideo() {
  const usingLocal=rec('sourceLaptop')?.classList.contains('active');
  const video=usingLocal?rec('cameraVideo'):null;
  return {video,usingLocal};
}

function cameraFrame(x,y,w,h) {
  studio.save();
  rounded(x,y,w,h,2);studio.clip();
  studio.fillStyle='#050e1c';studio.fillRect(x,y,w,h);

  const {video,usingLocal}=cameraVideo();
  if(video && video.readyState>=2 && video.videoWidth>0 && video.videoHeight>0) {
    const ratio=Math.min(w/video.videoWidth,h/video.videoHeight);
    const dw=video.videoWidth*ratio,dh=video.videoHeight*ratio;
    const dx=x+(w-dw)/2,dy=y+(h-dh)/2;
    try {
      studio.save();
      if(video.classList.contains('front')){
        studio.translate(dx+dw,dy);studio.scale(-1,1);
        studio.drawImage(video,0,0,dw,dh);
      } else studio.drawImage(video,dx,dy,dw,dh);
      studio.restore();
      if(usingLocal){
        const overlay=rec('cameraOverlay');
        if(overlay && overlay.width>0 && overlay.height>0){
          studio.drawImage(overlay,dx,dy,dw,dh);
        }
      }
    }catch(err){
      label('Camera frame temporarily unavailable',x+w/2,y+h/2,{size:13,align:'center'});
    }
  } else if(rec('sourceKey')?.classList.contains('active')){
    label('SPACE',x+w/2,y+h/2,{size:26,bold:true,color:c.bright,align:'center'});
  } else if(!usingLocal){
    ['leftStatus','rightStatus'].forEach((id,i)=>{
      const active=rec(id).classList.contains('on');
      studio.fillStyle=active?'#006996':'#102538';
      studio.fillRect(x+i*w/2+4,y+4,w/2-8,h-8);
      label(rec(id).textContent,x+w*(.25+i*.5),y+h/2,{size:13,align:'center'});
    });
  } else {
    label('CAMERA PREVIEW',x+w/2,y+h/2-12,{size:17,bold:true,color:c.bright,align:'center'});
    label('Start your laptop camera to include video',x+w/2,y+h/2+16,{size:12,align:'center'});
  }
  studio.restore();
  rounded(x,y,w,h,2);studio.strokeStyle='#2c546d';studio.lineWidth=1.5;studio.stroke();
}

function padPill(x,y,w,left) {
  const el=rec(left?'leftStatus':'rightStatus');
  const lit=Boolean(el?.classList.contains('on'));
  rounded(x,y,w,44,2);
  studio.fillStyle=lit?'#12415d':'#0d1e2b';studio.fill();
  studio.strokeStyle=lit?'#59ccff':'#2a4765';studio.lineWidth=1;studio.stroke();
  label((left?'LEFT':'RIGHT')+(lit?' · RESTING':' · OFF'),x+w/2,y+29,{
    size:15,bold:true,align:'center',color:lit?'#b8efff':'#8ea7c2'
  });
}

function drawStudio() {
  if(!studio){
    studioCanvas.width=1280;studioCanvas.height=720;
    studio=studioCanvas.getContext('2d',{alpha:false});
    if(!studio)return;
  }
  const w=studioCanvas.width,h=studioCanvas.height;

  // Flat studio backdrop: intentionally no glassmorphism or background gradients.
  studio.fillStyle='#05070b';studio.fillRect(0,0,w,h);
  studio.fillStyle=c.blue;studio.fillRect(48,82,1184,2);

  label('1erdna Lab',48,59,{size:29,bold:true,color:c.bright});
  label('PRACTICE RECORDING',251,56,{size:13,bold:true,color:c.muted});
  label('1erdna Lab  •  VIDEO ONLY',1231,56,{size:13,color:c.blue,align:'right'});
  studio.strokeStyle='#2b4860';studio.lineWidth=1;studio.beginPath();studio.moveTo(48,84);studio.lineTo(1232,84);studio.stroke();

  panel(48,108,755,161);
  label('01  /  SCRAMBLE',74,145,{size:14,bold:true,color:c.blue});
  label(rec('event')?.selectedOptions?.[0]?.textContent||'3×3 cube',772,145,{size:13,align:'right'});
  wrapLines(rec('scramble')?.textContent,74,193,690,31,3);

  panel(48,286,755,356);
  label('02  /  LIVE TIMER',74,324,{size:14,bold:true,color:c.blue});
  const time=rec('clock')?.textContent||'0.00';
  const size=time.length>8?105:time.length>6?121:151;
  label(time,425,480,{size,bold:true,color:c.foreground,align:'center'});
  label(rec('phase')?.textContent||'WAITING FOR HANDS',425,525,{size:17,bold:true,color:c.blue,align:'center'});
  padPill(188,552,194,true);padPill(404,552,194,false);

  panel(818,108,414,383);
  label('03  /  TIMER INPUT',842,145,{size:14,bold:true,color:c.blue});
  label(rec('dockMode')?.textContent||'LIVE CAMERA',1208,145,{size:11,align:'right'});
  cameraFrame(842,164,366,256);
  label(rec('help').textContent,842,458,{size:13});

  panel(818,508,414,134);
  label('04  /  SESSION STATISTICS',842,537,{size:14,bold:true,color:c.blue});
  const fields=[['SOLVES','solveCount'],['BEST','pb'],['AO5','ao5'],['MEAN','mean']];
  fields.forEach(([title,id],i)=>{
    const x=842+i*94;
    label(title,x,568,{size:11,bold:true});
    label(rec(id)?.textContent?.trim()||'—',x,604,{size:23,bold:true,color:c.foreground});
  });

  label('1erdna Lab / BUILD SPEED. BEAT TIME.',48,685,{size:12,bold:true,color:c.muted});
  label('RECORDED LOCALLY  •  VIDEO ONLY',1230,685,{size:12,color:c.muted,align:'right'});
}

function stopDrawing() {
  if(videoFrame!==null)cancelAnimationFrame(videoFrame);
  videoFrame=null;
}
function keepDrawing(now){
  if(!mediaRecorder || mediaRecorder.state!=='recording' || streamMode!=='website')return;
  // Webcam hand tracking and the recording canvas run in the same browser tab.
  // Carry frame remainder forward. Rounding to the next animation frame
  // on every tick would turn 25 fps into 20 fps on a 60 Hz display.
  const elapsed=now-lastCanvasDrawAt;
  if(elapsed>=framePeriod){
    drawStudio();frames++;
    lastCanvasDrawAt=now-(elapsed%framePeriod);
  }
  videoFrame=requestAnimationFrame(keepDrawing);
}
function clockTick(){
  if(!mediaRecorder || mediaRecorder.state!=='recording')return;
  const now=performance.now();
  if(now>=nextClock){
    timerLabel.textContent=smallTime(now-startedAt);
    if(streamMode==='website'&&now-startedAt>=1000)message.textContent='Recording · '+captureHealth()+' · Keep this tab visible.';
    nextClock=now+250;
  }
  clockFrame=requestAnimationFrame(clockTick);
}
function stopClock(){
  if(clockFrame!==null)cancelAnimationFrame(clockFrame);
  clockFrame=null;
}
// Keep the wallpaper and picker out of this timer tab's display capture.
// A late IndexedDB restore can change wall.hidden while the picker is open.
function shieldWallpaper(on){
  const wall=rec('wall'), button=rec('wallOpen');
  if(on){
    rec('wallPanel')?.close();
    wall?.style.setProperty('display','none','important');
  }else{
    wall?.style.removeProperty('display');
  }
  if(button)button.style.visibility=on?'hidden':'';
}
function releaseCapture(){
  if(stream)for(const t of stream.getTracks())t.stop();
  stream=null;
  if(streamMode==='screen')shieldWallpaper(false);
}
function clearPreviousClip(){
  player.pause();
  player.removeAttribute('src');
  player.load();
  downloadLink.removeAttribute('href');
  if(clipUrl)URL.revokeObjectURL(clipUrl);
  clipUrl=null;
  sizeText.textContent='';
  result.classList.add('hidden');
}
function resetButtons(){
  pending=false;stopButton.disabled=true;startButton.disabled=false;target.disabled=false;
  stopClock();stopDrawing();
  refreshPreview();
}
function preferredMime(){
  const types=['video/webm;codecs=vp8','video/webm;codecs=vp9','video/webm','video/mp4'];
  return types.find(type=>MediaRecorder.isTypeSupported(type))||'';
}
function stopRecording(){
  if(!mediaRecorder || mediaRecorder.state!=='recording')return;
  stopButton.disabled=true;
  badgeStatus('FINISHING CLIP…','processing');
  message.textContent='Saving video…';
  try{mediaRecorder.stop();}
  catch(err){
    stopDrawing();releaseCapture();mediaRecorder=null;resetButtons();
    badgeStatus('RECORDING ERROR','error');
    message.textContent='Could not stop recording: '+(err?.message||err);
  }
}
async function startRecording(){
  if(pending || (mediaRecorder && mediaRecorder.state!=='inactive'))return;
  if(!window.isSecureContext || typeof MediaRecorder==='undefined'){
    badgeStatus('UNAVAILABLE','error');
    message.textContent='A secure HTTPS page and MediaRecorder support are required.';
    return;
  }
  streamMode=target.value==='screen'?'screen':'website';
  if(streamMode==='website' && typeof studioCanvas.captureStream!=='function'){
    badgeStatus('UNSUPPORTED','error');
    message.textContent='Website-only recording needs a browser with canvas.captureStream (latest Opera, Chrome, or Edge).';
    return;
  }
  if(streamMode==='screen' && !navigator.mediaDevices?.getDisplayMedia){
    badgeStatus('UNSUPPORTED','error');
    message.textContent='This browser does not support screen sharing.';
    return;
  }
  pending=true;target.disabled=true;startButton.disabled=true;stopButton.disabled=true;
  badgeStatus(streamMode==='website'?'PREPARING 1erdna Lab…':'SELECT A TAB…','processing');
  message.textContent=streamMode==='website'
    ?'Preparing…'
    :'In the browser prompt, choose the 1erdna Lab tab or window to share.';

  try{
    if(streamMode==='website'){
      drawStudio();
      stream=studioCanvas.captureStream(25);
    }else{
      // Only used when the user explicitly selects the browser-sharing fallback.
      shieldWallpaper(true);
      stream=await navigator.mediaDevices.getDisplayMedia({
        video:{frameRate:{ideal:25,max:30}},
        audio:false,
        preferCurrentTab:true,
        selfBrowserSurface:'include'
      });
    }
    if(!stream.getVideoTracks().length)throw new Error('No video track was captured.');

    const mime=preferredMime();
    let recorder;
    try{recorder=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),videoBitsPerSecond:4000000})}
    catch{recorder=new MediaRecorder(stream)}
    let interrupted=false;
    mediaRecorder=recorder;
    chunks=[];
    recorder.addEventListener('dataavailable',evt=>{
      if(evt.data?.size>0)chunks.push(evt.data);
    });
    recorder.addEventListener('error',evt=>{
      interrupted=true;
      message.textContent='Recording issue: '+(evt.error?.message||'Unknown encoder error.');
      if(recorder.state==='recording')stopRecording();
    });
    recorder.addEventListener('stop',()=>{
      if(mediaRecorder!==recorder)return;
      stopDrawing();
      releaseCapture();
      mediaRecorder=null;
      resetButtons();
      const type=recorder.mimeType||mime||'video/webm';
      const blob=new Blob(chunks,{type});
      chunks=[];
      if(!blob.size){
        badgeStatus('EMPTY CLIP','error');
        message.textContent='No video frames were saved. Keep this tab visible and try again.';
        return;
      }
      clearPreviousClip();
      clipUrl=URL.createObjectURL(blob);
      player.src=clipUrl;
      const ext=type.includes('mp4')?'mp4':'webm';
      downloadLink.href=clipUrl;
      downloadLink.download='1erdna-lab-'+new Date().toISOString().replace(/[:.]/g,'-')+'.'+ext;
      sizeText.textContent=(blob.size/(1024*1024)).toFixed(1)+' MB · '+ext.toUpperCase();
      result.classList.remove('hidden');
      // The local replay vault listens for this event. No network upload occurs.
      window.dispatchEvent(new CustomEvent('cubeLab:recordingReady',{
        detail:{blob,name:downloadLink.download}
      }));
      badgeStatus(interrupted?'PARTIAL CLIP':'CLIP READY',interrupted?'error':'ready');
      message.textContent=interrupted?'Recording interrupted. Check this clip before downloading.':
        'Video ready. '+(streamMode==='website'?captureHealth()+' · ':'')+'Download to keep it.';
    },{once:true});

    if(streamMode==='screen'){
      const track=stream.getVideoTracks()[0];
      track.addEventListener('ended',()=>{
        if(mediaRecorder===recorder && recorder.state==='recording')stopRecording();
      },{once:true});
    }
    recorder.start(1000);
    clearPreviousClip();
    frames=0;startedAt=lastCanvasDrawAt=nextClock=performance.now();
    timerLabel.textContent='00:00';
    pending=false;startButton.disabled=true;stopButton.disabled=false;
    badgeStatus('● RECORDING','recording');
    message.textContent=streamMode==='website'
      ?'Recording · Keep this tab open.'
      :'Recording tab.';
    if(streamMode==='website')videoFrame=requestAnimationFrame(keepDrawing);
    clockFrame=requestAnimationFrame(clockTick);
  }catch(error){
    stopDrawing();releaseCapture();mediaRecorder=null;resetButtons();
    if(error?.name==='NotAllowedError'||error?.name==='AbortError'){
      badgeStatus('NOT RECORDING');
      message.textContent='Sharing was cancelled. Nothing was recorded.';
    } else {
      badgeStatus('COULD NOT START','error');
      message.textContent='Recording could not start: '+(error?.message||error);
    }
  }
}

function updateTarget(){
  if(mediaRecorder || pending)return;
  const website=target.value!=='screen';
  startButton.innerHTML=website
    ?'<span aria-hidden="true">●</span> Record'
    :'<span aria-hidden="true">●</span> Record tab';
  message.textContent=website
    ?'Ready to record.'
    :'Choose this timer tab. Its background will be hidden.';
}

startButton.addEventListener('click',startRecording);
stopButton.addEventListener('click',stopRecording);
target.addEventListener('change',updateTarget);

// Only a visible preview or active recording needs a full-size canvas.
const disclosure=rec('recorderDisclosure');
let previewInterval=null;
function refreshPreview(){
  clearInterval(previewInterval);
  previewInterval=null;
  if(pending||mediaRecorder)return;
  if(!disclosure.open||document.hidden||rec('laptop').classList.contains('inSolve')){
    if(studio){studioCanvas.width=0;studioCanvas.height=0;studio=null}
    return;
  }
  drawStudio();
  previewInterval=setInterval(()=>{
    if(!pending&&!mediaRecorder)drawStudio();
  },450);
}
disclosure.addEventListener('toggle',refreshPreview);
document.addEventListener('visibilitychange',refreshPreview);
new MutationObserver(refreshPreview).observe(rec('laptop'),{attributeFilter:['class']});
refreshPreview();
if(!window.isSecureContext || typeof MediaRecorder==='undefined'){
  startButton.disabled=true;
  message.textContent='Recording requires HTTPS and a browser with MediaRecorder support.';
}
window.addEventListener('beforeunload',()=>{
  stopClock();stopDrawing();releaseCapture();
  if(clipUrl)URL.revokeObjectURL(clipUrl);
});
