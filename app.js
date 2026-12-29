import {createDevices} from './devices.mjs?v=33';
import {createArena} from './arena.mjs?v=34';
import {createCloud} from './cloud.mjs?v=lab32';
import {value} from './stats.mjs';
import { createLab } from './lab.mjs?v=lab39';
import { display } from './solve-time.mjs';
import { pairingLink, renderPairingQr } from './pair-qr.mjs';
import { TimerEngine } from './timer-engine.mjs?v=lab23';
import { HandRestDetector } from './hand-rest-detector.mjs?v=lab32';

const $ = (id) => document.getElementById(id);

const codeChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function setStatus(label, good=false) { $('linkStatus').textContent='● '+label; $('linkStatus').classList.toggle('good',good); }
let cameraSource=null;
function generateCode() {
  const b = new Uint8Array(8); crypto.getRandomValues(b);
  return Array.from(b,v => codeChars[v % codeChars.length]).join('');
}
// Laptop timer/state/statistics.
let scrambleText='',scrambleModule=null,scrambleGeneration=0;
function randomIndex(n) {const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]%n;}
function randomMoves(event) {
  const pick=items=>items[randomIndex(items.length)];
  if(event==='pyram'){
    const vertices=['U','L','R','B'];
    let last;
    const moves=Array.from({length:11},()=>{
      last=pick(vertices.filter(v=>v!==last));
      return last+pick(['',"'"]);
    });
    for(const v of vertices){
      const tip=v.toLowerCase();
      const move=pick(['',tip,tip+"'"]);
      if(move)moves.push(move);
    }
    return moves.join(' ');
  }
  const faces=event==='222'?['U','R','F']:['U','D','R','L','F','B'];
  if(event==='444')faces.push('Uw','Rw','Fw');
  if(event==='555')faces.push('Uw','Dw','Rw','Lw','Fw','Bw');
  const axes={U:0,D:0,R:1,L:1,F:2,B:2};
  const count={222:11,444:40,555:60}[event]||25;
  let last;
  return Array.from({length:count},()=>{
    const face=pick(faces.filter(f=>axes[f[0]]!==last));
    last=axes[face[0]];
    return face+pick(['',"'",'2']);
  }).join(' ');
}
let arena,devices,deviceMoves='';
function setScramble(text){
  devices?.disarm();scrambleGeneration++;
  scrambleText=text;$('scramble').textContent=text;
}
async function newScramble() {
  devices?.disarm();
  const job=++scrambleGeneration,event=$('event').value;
  scrambleText='';
  $('scramble').textContent='Generating scramble…';
  try {
    let deadline;
    const generate=async()=>{
      if(!scrambleModule)scrambleModule=await import('https://cdn.cubing.net/v0/js/cubing/scramble');
      return scrambleModule.randomScrambleForEvent(event==='mirror'?'333':event);
    };
    const timeout=new Promise((_,reject)=>{deadline=setTimeout(()=>reject(Error('Scramble timeout')),7000)});
    const alg=await Promise.race([generate(),timeout]).finally(()=>clearTimeout(deadline));
    if(job!==scrambleGeneration)return;
    scrambleText=alg.toString();$('scrambleHint').textContent='cubing.js scramble';
  } catch(err) {
    if(job!==scrambleGeneration)return;
    scrambleText=randomMoves(event);
    $('scrambleHint').textContent='Offline random-move fallback · Not official random-state';
  }
  $('scramble').textContent=scrambleText;
}
const engine=new TimerEngine(ms=>{
  const row={ms,penalty:engine.penalty,scramble:scrambleText,event:$('event').value,at:new Date().toISOString()};
  if(deviceMoves)row.moves=deviceMoves;
  deviceMoves='';devices?.stopped();
  lab.add(row);
  if(!arena?.finish(row.penalty==='DNF'?'DNF':value(row)))void newScramble();
});
const temporary=new URLSearchParams(location.search).get('practice')==='temporary';
const lab=createLab(document,()=>engine.reset(),temporary);
if(temporary){
 $('temporaryNote').hidden=false;
 $('accountOpen').hidden=true;
}
engine.inspectionEnabled=lab.inspection;
$('inspection').addEventListener('click',()=>{
  engine.reset();
  engine.inspectionEnabled=lab.toggleInspection();
  $('inspection').blur();
});
$('nextScramble').addEventListener('click',()=>{void newScramble();});
$('event').addEventListener('change',()=>{engine.reset();lab.changePuzzle();void newScramble();});
// Focus is a page state. Never change the laptop's browser display mode.
const stage=$('solveStage');
let focused=false;
function syncFocus(){
  const active=engine.phase==='running';
  if(active===focused)return;
  if(active)arena?.started();
  else $('laptop').classList.remove('externalLost');
  focused=active;
  if(!active)$('laptop').classList.remove('linkLost');
  stage.classList.toggle('solving',active);
  $('laptop').classList.toggle('inSolve',active);
  $('manualStopStart').textContent=active?'Stop':'Start';
  if(active)document.activeElement?.blur?.();
}
function manual(){
  if(arena?.blocked()||lab.busy())return;
  if(devices?.connected()&&engine.phase!=='running'&&(!engine.inspectionEnabled||engine.inspectAt!==null))return;
  engine.manualToggle(performance.now());
  syncFocus();
}
$('manualStopStart').addEventListener('click',manual);
$('resetTimer').addEventListener('click',()=>{if(devices?.tracking())devices.stopped();engine.reset()});
// Mouse selections should not steal the next Space press from the timer.
document.addEventListener('click',e=>{
  if(e.detail>0)e.target.closest('button,summary')?.blur();
});
$('event').addEventListener('change',()=>$('event').blur());
// Only keyboard starts use the pre-roll. The engine remains outside a solve
// until the first green frame, so cancelling cannot save a spurious result.
const countdown=$('countdown');
let deadline=null,greenUntil=0;
let cueAudio;
const cueSlider=$('cueVolume'),cueKey='1erdna.countdown.volume';
let cueLevel=50;
function setCueLevel(value){
  cueLevel=value;
  cueSlider.value=String(value);
  $('cueLevel').textContent=value+'%';
  cueSlider.setAttribute('aria-valuetext',value?value+' percent':'Muted');
  $('cueTest').disabled=value===0;
}
try{
  const saved=localStorage.getItem(cueKey);
  if(saved!==null&&/^([0-9]{1,2}|100)$/.test(saved))cueLevel=Number(saved);
}catch{}
setCueLevel(cueLevel);
cueSlider.addEventListener('input',()=>{
  setCueLevel(Number(cueSlider.value));
  try{localStorage.setItem(cueKey,String(cueLevel))}catch{}
});
$('cueTest').addEventListener('click',()=>countdownBeep());

// Trigger cues from the visible transitions so a cancelled count has no queued GO.
function countdownBeep(go=false){
  if(!cueLevel)return;
  // Preserve the original gain at 50% and allow extra headroom for louder cues.
  const peak=0.6*(cueLevel/100)**2;
  try{
    if(!cueAudio||cueAudio.state==='closed'){
      cueAudio=new AudioContext({latencyHint:'interactive'});
    }
    if(cueAudio.state==='suspended')cueAudio.resume().catch(()=>{});
    const tone=cueAudio.createOscillator(),volume=cueAudio.createGain();
    const start=cueAudio.currentTime,end=start+(go?0.24:0.095);
    tone.frequency.value=go?1200:600;
    volume.gain.setValueAtTime(0,start);
    volume.gain.linearRampToValueAtTime(peak,start+0.006);
    volume.gain.setValueAtTime(peak,end-0.025);
    volume.gain.linearRampToValueAtTime(0,end);
    tone.connect(volume).connect(cueAudio.destination);
    tone.onended=()=>{tone.disconnect();volume.disconnect()};
    tone.start(start);
    tone.stop(end);
  }catch{ /* Timing remains available when browser audio is disabled. */ }
}
function cancelCountdown(){
  if(deadline===null)return;
  deadline=null;
  countdown.close();
}
countdown.addEventListener('cancel',cancelCountdown);
countdown.addEventListener('click',cancelCountdown);
addEventListener('blur',cancelCountdown);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelCountdown()});
function startCountdown(){
  if(arena?.blocked()||devices?.connected())return;
  $('countNumber').textContent='3';
  countdown.showModal();
  countdownBeep();
  deadline=performance.now()+3000;
}
document.addEventListener('keydown',e=>{
  if(lab.busy()||e.code!=='Space'||e.altKey||e.ctrlKey||e.metaKey)return;
  if(deadline!==null){
    e.preventDefault();
    if(!e.repeat)cancelCountdown();
    return;
  }
  if(!focused&&document.activeElement!==cueSlider&&['INPUT','TEXTAREA','SELECT','SUMMARY','BUTTON'].includes(document.activeElement?.tagName))return;
  e.preventDefault();
  if(e.repeat)return;
  if(engine.phase==='running'||engine.inspectionEnabled)manual();
  else startCountdown();
});
let lastCall=0;
function inspectionDisplay(now){
  const elapsed=Math.max(0,now-engine.inspectAt);
  const call=elapsed>=12000?12:elapsed>=8000?8:0;
  if(call>lastCall && elapsed<15000 && window.speechSynthesis){
    try{
      const voice=new SpeechSynthesisUtterance(call+' seconds');
      voice.lang='en-US';
      window.speechSynthesis.speak(voice);
    }catch{}
  }
  lastCall=call;
  return elapsed>=17000?'DNF':elapsed>=15000?'+2':String(Math.ceil((15000-elapsed)/1000));
}
// Keep input sampling at full speed without rewriting unchanged controls every frame.
function updateControl(id,key,value){
  const node=$(id);
  if(node[key]!==value)node[key]=value;
}
let lastClockPaint=null;
const compactInput=matchMedia('(pointer: coarse), (max-width: 660px)');
function paintClock(now,phase,inspecting){
  // Limit only the running display. Input, elapsed time and final results stay full rate.
  const economical=phase==='running'&&$('wall').dataset.economy==='true';
  if(!economical||lastClockPaint===null||now-lastClockPaint>=49){
    lastClockPaint=economical?now:null;
    const time=inspecting?inspectionDisplay(now):display(engine.elapsed(now));
    const clock=$('clock');
    if(clock.textContent!==time){
      if(clock.firstChild?.nodeType===3)clock.firstChild.data=time;
      else clock.textContent=time;
    }
    const clockClass='clock'+(time.length>=8?' longTime':time.length===7?' minuteTime':'')+(phase==='ready'?' ready':phase==='arming'?' arming':phase==='running'?' running':'');
    if(clock.className!==clockClass)clock.className=clockClass;
  }
}
function laptopLoop(now) {
  if(cameraSource==='phone') checkLink(now);
  if(cameraSource==='local' && lastDetectionAt && performance.now()-lastDetectionAt>400)clearTracking();
  arena?.tick();
  const locked=arena?.active()||false,blocked=arena?.blocked()||false;
  // After the first solve frame, keyboard solves only need a clock. Keep
  // the regular path for pad timing, devices, battles and state changes.
  if(focused && engine.manual && engine.phase==='running' && stage.dataset.phase==='running'
      && cameraSource==='key' && !locked && !blocked && !devices?.connected()
      && $('wall').dataset.economy==='true'){
    if(greenUntil && now>=greenUntil){greenUntil=0;stage.classList.remove('greenStart')}
    paintClock(now,'running',false);
    requestAnimationFrame(laptopLoop);return;
  }
  const unavailable=engine.phase==='running'||engine.inspectAt!==null;
  for(const id of ['nextScramble','event'])updateControl(id,'disabled',unavailable||locked);
  const connected=devices?.connected();
  updateControl('manualStopStart','disabled',blocked||!!(connected&&engine.phase!=='running'&&(!engine.inspectionEnabled||engine.inspectAt!==null)));
  if(deadline!==null){
    if(document.hidden||blocked||connected||lab.busy()||engine.phase==='running')cancelCountdown();
    else if(now<deadline){
      const digit=String(Math.min(3,Math.ceil((deadline-now)/1000)));
      if($('countNumber').textContent!==digit){
        $('countNumber').textContent=digit;
        countdownBeep();
      }
      requestAnimationFrame(laptopLoop);return;
    }else{
      cancelCountdown();
      manual();
      if(engine.phase==='running'){
        greenUntil=performance.now()+750;
        countdownBeep(true);
      }
    }
  }
  if(engine.phase!=='running')greenUntil=0;
  stage.classList.toggle('greenStart',now<greenUntil);
  if(lab.busy()){
    if(engine.phase==='arming'||engine.phase==='ready')engine.reset();
    if(cameraSource==='phone')syncPhase();
    requestAnimationFrame(laptopLoop);return;
  }
  if(blocked){
    if(engine.phase==='arming'||engine.phase==='ready')engine.reset();
  }else engine.update(now);
  $('leftStatus').classList.toggle('on',engine.left);
  $('rightStatus').classList.toggle('on',engine.right);
  updateControl('leftStatus','textContent',engine.left?'LEFT · RESTING':'LEFT · OFF');
  updateControl('rightStatus','textContent',engine.right?'RIGHT · RESTING':'RIGHT · OFF');
  const phase=engine.phase;
  const state=engine.inspectAt!==null && phase==='idle'?'inspecting':phase;
  if(stage.dataset.phase!==state)stage.dataset.phase=state;
  if(phase==='arming'){
    const duration=cameraSource==='phone'?engine.touchHold:600;
    $('holdFill').style?.setProperty('--progress',Math.min(1,Math.max(0,(now-engine.holdAt)/duration)));
  }
  const phrases={idle:['HANDS DOWN','Place both hands in the zones.'],arming:['HOLD','Keep both hands still.'],ready:['READY','Lift hands to start.'],running:['SOLVING','Rest both hands to stop.'],stopped:['SAVED','Ready for the next solve.']};
  if(cameraSource==='key')phrases.idle=['Ready',compactInput.matches?'Tap Start to begin':'Space · 3–2–1 start'];
  if(cameraSource==='phone'){
    phrases.idle=['PHONE PADS',connection?.open?'Place a hand on each pad.':'Pair your phone or press Space to start.'];
    phrases.running[1]=engine.manual||!connection?.open?'Press Space to stop.':'Touch both pads to stop.';
    syncPhase();
  }
  if(engine.manual)phrases.running[1]='Press Space to stop';
  syncFocus();
  let phaseText=phase==='running'&&engine.stopConfirmAt!==null
    ?'CONFIRMING HAND PLACEMENT':phrases[phase][0];
  let helpText=phase==='running'&&engine.stopConfirmAt!==null
    ?'Hold both hands still.'
    :phrases[phase][1];
  const inspecting=engine.inspectAt!==null;
  if(!inspecting)lastCall=0;
  if(engine.inspectionEnabled && phase!=='running'){
    if(inspecting){
      phaseText=phase==='ready'?'Ready · lift to solve':phase==='arming'?'Hold steady':'Inspection';
      helpText=cameraSource==='key'?'Tap Start or press Space to solve':'Hold both hands, then lift to start · or press Space';
    }else if(phase==='idle'||phase==='ready'){
      helpText=cameraSource==='key'?'Tap Inspect or press Space':phase==='ready'?'Lift to inspect':'Hold and lift both hands to inspect';
    }
  }
  if(connected&&!inspecting&&phase!=='running'){
    helpText=engine.inspectionEnabled?'Press Space to inspect, then use your device':'Use your connected device to start';
  }
  if(blocked){phaseText='Battle';helpText=$('roundText').textContent}
  updateControl('phase','textContent',phaseText);
  updateControl('help','textContent',helpText);
  const buttonLabel=phase==='running'?'Stop':engine.inspectionEnabled&&!inspecting?'Inspect':'Start';
  if($('manualStopStart').textContent!==buttonLabel)$('manualStopStart').textContent=buttonLabel;
  for(const id of ['sessions','session','analytics','clearHistory','undoEdit','history','trainOpen','padPro','replayDisclosure']){
    if($(id).inert!==inspecting)$(id).inert=inspecting;
  }
  paintClock(now,phase,inspecting);
  updateControl('hostButton','disabled',phase==='running');
  for(const id of ['wallOpen','accountOpen','devicesOpen','arenaOpen','deviceStrip'])updateControl(id,'inert',inspecting||phase==='running');
  updateControl('accountOpen','disabled',locked);
  updateControl('wallOpen','disabled',locked||inspecting||phase==='running');
  requestAnimationFrame(laptopLoop);
}
lab.render();requestAnimationFrame(laptopLoop);

const video=$('cameraVideo'), overlay=$('cameraOverlay'),ctx=overlay.getContext('2d');
let stream=null, handDetector=null,cameraOn=false,front=false,cameraJob=0,frameAt=0,videoTime=-1;
let camLeft=false,camRight=false,lastSentAt=0;
let camSeenLeft=false,camSeenRight=false,camOpenLeft=false,camOpenRight=false;
const restDetector=new HandRestDetector();
let lastObserved=null,lastDetectionAt=0;
function zones(){
  if(window.CubeLabZones)return window.CubeLabZones.zones();
  const width=Number($('zoneWidth').value)/100;
  const top=Number($('zoneTop').value)/100;
  return [{x0:.012,x1:width,y0:top,y1:.988},{x0:1-width,x1:.988,y0:top,y1:.988}];
}
function effectivePads(){
  const fresh=cameraOn&&lastDetectionAt>0&&performance.now()-lastDetectionAt<420;
  return {left:fresh&&camLeft,right:fresh&&camRight};
}
function sendPads(force=false) {
  const pads=effectivePads(),now=performance.now();
  $('phoneLeft').classList.toggle('on',pads.left);$('phoneRight').classList.toggle('on',pads.right);
  const cameraLabel=(detected,seen,open)=>{
    if(detected)return 'RESTING';
    if(!cameraOn || !seen)return 'NO HAND';
    return open?'HOLD STILL':'OPEN HAND';
  };
  updateControl('phoneLeft','textContent','LEFT · '+cameraLabel(pads.left,camSeenLeft,camOpenLeft));
  updateControl('phoneRight','textContent','RIGHT · '+cameraLabel(pads.right,camSeenRight,camOpenRight));
  if(!force && now-lastSentAt<85)return;
  lastSentAt=now;
  if(cameraSource==='local') {
    if(cameraOn)engine.feed(pads.left,pads.right,{
      now,
      leftSince:pads.left?lastObserved?.leftSince:null,
      rightSince:pads.right?lastObserved?.rightSince:null
    });
  }
}
setInterval(()=>sendPads(),115);
function drawOverlay(result) {
  const W=video.videoWidth||640,H=video.videoHeight||480;
  if(overlay.width!==W||overlay.height!==H){overlay.width=W;overlay.height=H;}
  ctx.clearRect(0,0,W,H);
  const zz=zones();ctx.lineWidth=Math.max(3,W*.007);
  ctx.font=`bold ${Math.max(15,Math.round(W*.032))}px system-ui`;
  zz.forEach((z,i)=>{
    const detected=i===0?camLeft:camRight;
    const seen=i===0?camSeenLeft:camSeenRight;
    const open=i===0?camOpenLeft:camOpenRight;
    ctx.strokeStyle=detected?'#8de5ff':'#37afff';ctx.fillStyle=detected?'rgba(20,175,255,.29)':'rgba(30,125,235,.13)';
    ctx.fillRect(z.x0*W,z.y0*H,(z.x1-z.x0)*W,(z.y1-z.y0)*H);
    ctx.strokeRect(z.x0*W,z.y0*H,(z.x1-z.x0)*W,(z.y1-z.y0)*H);
    ctx.fillStyle='white';
    const label=detected?'RESTING':seen?(open?'HOLD STILL':'OPEN HAND'):(i===0?'LEFT HAND':'RIGHT HAND');
    ctx.fillText(label,z.x0*W+8,z.y0*H+25);
  });
  for(const hand of result?.landmarks||[]){
    const ids=[0,5,9,13,17];const p={x:0,y:0};
    for(const id of ids){p.x+=hand[id].x;p.y+=hand[id].y;}
    p.x/=ids.length;p.y/=ids.length;if(video.classList.contains('front'))p.x=1-p.x;
    ctx.beginPath();ctx.arc(p.x*W,p.y*H,Math.max(5,W*.008),0,Math.PI*2);
    ctx.fillStyle='#6cdbff';ctx.fill();
  }
}
function handleHands(result){
  const now=performance.now();
  if(lastDetectionAt && now-lastDetectionAt>400)clearTracking();
  const observed=restDetector.update(result.landmarks||[],zones(),now,{
    mirror:video.classList.contains('front')
  });
  lastObserved=observed;lastDetectionAt=now;
  camLeft=observed.left;camRight=observed.right;
  camSeenLeft=observed.seenLeft;camSeenRight=observed.seenRight;
  camOpenLeft=observed.openLeft;camOpenRight=observed.openRight;
  drawOverlay(result);sendPads(true);
}
async function getDetector() {
  if(handDetector)return handDetector;
  const {HandLandmarker,FilesetResolver}=await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/vision_bundle.mjs');
  const fileset=await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.32/wasm');
  const settings={baseOptions:{modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',delegate:'GPU'},runningMode:'VIDEO',numHands:2,minHandDetectionConfidence:.5,minHandPresenceConfidence:.5,minTrackingConfidence:.5};
  try {handDetector=await HandLandmarker.createFromOptions(fileset,settings);}
  catch {settings.baseOptions.delegate='CPU';handDetector=await HandLandmarker.createFromOptions(fileset,settings);}
  return handDetector;
}
// Lost frames, device changes and zone edits are never a hand lift.
function clearTracking(){
  restDetector.reset();lastObserved=null;lastDetectionAt=0;
  camLeft=camRight=camSeenLeft=camSeenRight=camOpenLeft=camOpenRight=false;
  if(cameraSource==='local'&&!engine.manual){
    engine.feed(false,false);
    engine.stopAt=engine.stopConfirmAt=engine.holdAt=engine.releaseAt=null;
    if(['arming','ready'].includes(engine.phase))engine.phase='idle';
  }
}
function releaseCamera(){
  clearTracking();
  cameraOn=false;cameraJob++;
  if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
  video.pause();video.srcObject=null;
  $('cameraFrame').classList.remove('active');$('cameraStop').disabled=true;
  ctx.clearRect(0,0,overlay.width,overlay.height);sendPads(true);
}
async function startCamera() {
  if(!navigator.mediaDevices?.getUserMedia){$('cameraMessage').textContent='Camera unavailable. Open the published HTTPS website in Safari or Chrome.';return;}
  releaseCamera();
  const job=++cameraJob;$('cameraButton').disabled=true;
  $('cameraMessage').textContent='Requesting camera permission…';
  try {
    const camConstraints={facingMode:{ideal:front?'user':'environment'},width:{ideal:640},height:{ideal:480},frameRate:{ideal:25}};
    const selectedCamera=$('cameraDevice').value;
    if(selectedCamera){delete camConstraints.facingMode;camConstraints.deviceId={exact:selectedCamera};}
    const s=await navigator.mediaDevices.getUserMedia({audio:false,video:camConstraints});
    if(job!==cameraJob){s.getTracks().forEach(t=>t.stop());return;}
    s.getVideoTracks()[0]?.addEventListener('ended',()=>{
      if(job!==cameraJob)return;
      releaseCamera();
      $('cameraMessage').textContent='Camera disconnected. Reconnect and press Start. Use Space to finish an active solve.';
    },{once:true});
    stream=s;video.srcObject=s;video.classList.toggle('front',front && !$('cameraDevice').value);await video.play();
    if(job!==cameraJob)return;
    await listCameraDevices();
    if(job!==cameraJob)return;
    const actualId=s.getVideoTracks()[0]?.getSettings()?.deviceId;
    if(actualId && Array.from($('cameraDevice').options).some(o=>o.value===actualId))$('cameraDevice').value=actualId;
    $('cameraMessage').textContent='Loading on-device hand tracking…';
    await getDetector();
    if(job!==cameraJob)return;
    cameraOn=true;videoTime=-1;frameAt=0;
    restDetector.reset();lastObserved=null;lastDetectionAt=0;
    $('cameraFrame').classList.add('active');$('cameraStop').disabled=false;
    $('cameraMessage').textContent='Ready · Rest to arm, lift to start.';
    requestAnimationFrame(now=>trackCamera(now,job));
  } catch(e) {
    if(job!==cameraJob)return;
    releaseCamera();
    $('cameraMessage').textContent='Camera error: '+String(e?.message||e)+'. Check HTTPS, permissions, internet, or another app using the camera.';
  } finally {$('cameraButton').disabled=false;}
}
function trackCamera(now,job){
  if(!cameraOn||job!==cameraJob)return;
  if(!document.hidden && video.readyState>=2 && video.currentTime!==videoTime && now-frameAt>=38) {
    frameAt=now;videoTime=video.currentTime;
    try{handleHands(handDetector.detectForVideo(video,now));}
    catch(e){
      $('cameraMessage').textContent='Detection error: '+String(e?.message||e);
      clearTracking();sendPads(true);
    }
  }

  requestAnimationFrame(next=>trackCamera(next,job));
}
$('cameraButton').addEventListener('click',()=>{void startCamera();});
$('cameraStop').addEventListener('click',()=>{
  releaseCamera();
  if(cameraSource==='local')engine.reset();
  $('cameraMessage').textContent='Camera stopped.';
});
$('switchCamera').addEventListener('click',()=>{
  front=!front;
  $('cameraDevice').value='';
  $('cameraMessage').textContent='Trying '+(front?'front':'rear')+' camera.';
  if(cameraOn)void startCamera();
});
for(const [slider,label] of [['zoneWidth','zoneWidthDisplay'],['zoneTop','zoneTopDisplay']]) $(slider).addEventListener('input',()=>{
  $(label).textContent=$(slider).value+'%';
  clearTracking();
});
$('cameraProfile').onchange=()=>{
  clearTracking();
  restDetector.setProfile($('cameraProfile').value);
  if(cameraSource==='local')engine.setStopProfile(restDetector.profile);
};
restDetector.setProfile('strict');
engine.setStopProfile('strict');
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){clearTracking();sendPads(true);}
});
async function listCameraDevices(){
  if(!navigator.mediaDevices?.enumerateDevices)return;
  try{
    const cams=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='videoinput');
    const picker=$('cameraDevice'),prior=picker.value;
    picker.replaceChildren(new Option('Default camera',''));
    cams.forEach((d,i)=>picker.add(new Option(d.label||'Camera '+(i+1),d.deviceId)));
    if(cams.some(d=>d.deviceId===prior))picker.value=prior;
  } catch(e) {
    $('cameraMessage').textContent='Cannot list cameras: '+(e?.message||e);
  }
}
function selectCameraSource(mode){
  if(!['key','phone','local'].includes(mode))return;
  if(devices?.connected())devices.disconnect();
  if(mode===cameraSource)return;
  if(engine.phase==='running'&&!confirm('Switch inputs and discard the current unfinished solve?'))return;
  closeHost();
  releaseCamera();
  engine.reset();
  cameraSource=mode;
  $('localCameraHolder').classList.toggle('hidden',mode!=='local');
  $('phonePairPanel').classList.toggle('hidden',mode!=='phone');
  for(const [button,active] of [['sourceKey',mode==='key'],['sourceLaptop',mode==='local'],['sourcePhone',mode==='phone']]){
    $(button).classList.toggle('active',active);
    $(button).setAttribute('aria-pressed',String(active));
  }
  $('cameraDock').classList.toggle('hidden',mode!=='local');
  $('inputArea').classList.toggle('hidden',mode==='key');
  $('laptop').dataset.input=mode;
  $('padGuide').classList.toggle('hidden',mode!=='phone');
  engine.setStopProfile(mode==='phone'?'touch':restDetector.profile);
  if(mode==='local'){
    $('cameraHeading').textContent='Laptop camera';
    void listCameraDevices();
    $('peerState').textContent='Not connected';
    setStatus('Laptop camera selected');
    $('dockMode').textContent='LAPTOP · DIRECT';
    $('dockSubtitle').textContent='Live webcam';
  }else if(mode==='phone'){
    setStatus('Phone pads selected');
    $('dockMode').textContent='PHONE PADS';
    startHost();
  }else{
    $('dockMode').textContent='KEYBOARD';
  }
}
$('sourceKey').addEventListener('click',()=>selectCameraSource('key'));
$('sourceLaptop').addEventListener('click',()=>selectCameraSource('local'));
$('sourcePhone').addEventListener('click',()=>selectCameraSource('phone'));
$('cameraDevice').addEventListener('change',()=>{if(cameraOn)void startCamera();});
if(navigator.mediaDevices?.addEventListener){
  navigator.mediaDevices.addEventListener('devicechange',()=>{void listCameraDevices();});
}
window.addEventListener('cubeLab:zoneChanged',event=>{
  clearTracking();sendPads(true);
});

// One ordered data channel per practice session. Never treat lost input as a lift.
let host,connection,lastSignal,lastPhase,qrReady=false;
const padPrefs={hold:350,guard:0,buzz:true};
try{
  const saved=JSON.parse(localStorage.getItem('cubeLab.padPro'));
  if([200,350,550,750].includes(saved?.hold))padPrefs.hold=saved.hold;
  if([0,60,120].includes(saved?.guard))padPrefs.guard=saved.guard;
  if(typeof saved?.buzz==='boolean')padPrefs.buzz=saved.buzz;
}catch{}
engine.touchHold=padPrefs.hold;
$('padHold').value=padPrefs.hold;
$('padGuard').value=padPrefs.guard;
$('padBuzz').checked=padPrefs.buzz;
for(const id of ['padHold','padGuard','padBuzz'])$(id).onchange=()=>{
  padPrefs.hold=engine.touchHold=Number($('padHold').value);
  padPrefs.guard=Number($('padGuard').value);
  padPrefs.buzz=$('padBuzz').checked;
  try{localStorage.setItem('cubeLab.padPro',JSON.stringify(padPrefs))}catch{}
  syncPhase(true);$(id).blur();
};
function pairing(state,hint){
  $('hostButton').classList.toggle('hidden',state!=='Unavailable');
  $('peerState').textContent=state;
  $('hostHint').textContent=hint;
}
function detach(){
  const old=connection;
  connection=null;
  if(old){
    engine.cancelTouch();
    $('latency').textContent='—';
    if(engine.phase==='running'){
      engine.manual=true;
      $('laptop').classList.add('linkLost');
    }
    old.close();
    setStatus('Phone disconnected');
    if(host&&qrReady)$('pairQr').classList.remove('hidden');
    pairing('Disconnected','Reconnecting… Scan again if needed.');
  }
}
function closeHost(){
  detach();
  const old=host;
  host=null;
  old?.destroy();
  qrReady=false;
  $('pairQr').classList.add('hidden');
  pairing('Not connected','');
}
function checkLink(now){
  if(connection && now-lastSignal>3000)detach();
}
function syncPhase(force=false,echo){
  let phase=engine.manual?'manual':engine.phase;
  if(engine.inspectionEnabled && phase==='ready')phase=engine.inspectAt===null?'inspectReady':'solveReady';
  if(engine.inspectAt!==null && phase==='idle')phase='inspect';
  if(lab.busy()||arena?.blocked())phase='paused';
  if(connection?.open && (force||phase!==lastPhase)){
    connection.send({phase,...padPrefs,echo});
    lastPhase=phase;
  }
}
function accept(c){
  if(connection||!host){c.close();return;}
  connection=c;
  lastSignal=performance.now();
  let previous=-1;
  c.on('open',()=>{
    if(connection!==c)return;
    setStatus('Phone paired',true);
    $('pairQr').classList.add('hidden');
    pairing('Connected','Keep both screens awake during practice.');
    syncPhase(true);
  });
  c.on('data',m=>{
    const now=performance.now();
    checkLink(now);
    if(connection!==c||!Number.isFinite(m?.stamp))return;
    // Heartbeats use dispatch time, pads use input time. Compare only like clocks.
    if(m.type!=='ping'){
      if(m.stamp<previous)return;
      previous=m.stamp;
    }
    lastSignal=now;
    if(m.type==='cancel')engine.cancelTouch();
    else if(m.type==='pads'&&typeof m.left==='boolean'&&typeof m.right==='boolean'){
      if(!engine.manual&&!lab.busy()&&!arena?.blocked()){
        engine.touch(m.left,m.right,m.stamp,now);
        syncFocus();
      }
    }
    if(m.type==='ping'&&Number.isFinite(m.rtt)&&m.rtt>=0&&m.rtt<5000)
      $('latency').textContent=Math.round(m.rtt)+' ms';
    syncPhase(m.type==='ping',m.type==='ping'?m.stamp:undefined);
  });
  const end=()=>{if(connection===c)detach();};
  c.on('close',end);
  c.on('error',end);
}
function startHost(){
  if(!window.Peer)return pairing('Offline','Check your internet connection and reload.');
  if(engine.phase==='running')return;
  closeHost();
  const code=generateCode();
  const peer=host=new Peer('cubepad-v2-'+code.toLowerCase());
  pairing('Connecting…','Contacting the pairing service.');
  peer.on('open',()=>{
    if(host!==peer)return;
    try{
      renderPairingQr($('pairQrCanvas'),pairingLink(code,location.href));
      qrReady=true;
      $('pairQr').classList.remove('hidden');
      pairing('Waiting','Scan with your phone’s camera and open the link to connect.');
    }catch{
      closeHost();
      pairing('Unavailable','Could not display the QR. Try again.');
    }
  });
  peer.on('connection',c=>host===peer?accept(c):c.close());
  peer.on('error',e=>{
    if(host!==peer||connection?.open)return;
    closeHost();
    pairing('Unavailable','Pairing failed · '+e.type);
  });
}
$('hostButton').onclick=startHost;
selectCameraSource('key');
void newScramble();
const cloud=temporary?{name:()=>'',id:()=>''}:createCloud({$,lab,
  canUpdate:()=>!arena?.active()&&engine.phase!=='running'&&engine.inspectAt===null&&
   (!lab.busy()||$('accountPanel').open||arena?.lobby()),
  onProfile:()=>{engine.inspectionEnabled=lab.inspection;arena?.refreshAccount()}
});
devices=createDevices({$,select:selectCameraSource,scramble:()=>scrambleText,
  running:()=>engine.phase==='running',
  canStart:()=>!lab.busy()&&!arena?.blocked()&&engine.phase!=='running'&&
    (!engine.inspectionEnabled||engine.inspectAt!==null),
  start:offset=>{
    engine.start(performance.now()-offset,null,true);syncFocus();return engine.phase==='running';
  },
  finish:(ms,log)=>{
    if(engine.phase!=='running')return;
    deviceMoves=log;
    engine.manualToggle(Number.isFinite(ms)?engine.startedAt+ms:performance.now());
    syncFocus();
  },
  cancel:()=>{engine.reset();syncFocus()},
  lost:()=>$('laptop').classList.add('externalLost')
});
arena=createArena({$,cloud,newScramble,setScramble,
  setEvent:event=>{$('event').value=event;lab.changePuzzle()},
  reset:()=>{engine.reset();syncFocus()},
  disconnectDevices:()=>devices.disconnect(),running:()=>engine.phase==='running',temporary
});
