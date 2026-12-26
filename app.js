import { display } from './solve-time.mjs';
import { pairingLink, renderPairingQr } from './pair-qr.mjs';
import { TimerEngine } from './timer-engine.mjs?v=pads-1';
import { HandRestDetector } from './hand-rest-detector.mjs?v=pads-1';

const $ = (id) => document.getElementById(id);

const codeChars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const storageKey = 'cubecam-connect-solves-v1';
function setStatus(label, good=false) { $('linkStatus').textContent='● '+label; $('linkStatus').classList.toggle('good',good); }
let cameraSource=null;
function generateCode() {
  const b = new Uint8Array(8); crypto.getRandomValues(b);
  return Array.from(b,v => codeChars[v % codeChars.length]).join('');
}
// Laptop timer/state/statistics.
let records=[];
try {const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(saved))records=saved.filter(x=>Number.isFinite(x.ms)&&typeof x.event==='string');}catch{}
let scrambleText = '', scrambleModule = null, scrambleGeneration=0;
const average = arr => arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:null;
const currentRecords = () => records.filter(r=>r.event===$('event').value);
const averageOf = n => {const arr=currentRecords().slice(0,n).map(r=>r.ms).sort((a,b)=>a-b);return arr.length===n?average(arr.slice(1,-1)):null;};
function renderStats() {
  const list=currentRecords(),times=list.map(r=>r.ms);
  $('solveCount').textContent=String(list.length);
  $('pb').textContent=display(times.length?Math.min(...times):null);
  $('ao5').textContent=display(averageOf(5));
  $('ao12').textContent=display(averageOf(12));
  $('mean').textContent=display(average(times));
  const ul=$('history');ul.replaceChildren();
  if(!list.length){const li=document.createElement('li');li.textContent='No solves yet';ul.append(li);}
  for(const [i,r] of list.slice(0,30).entries()) {
    const li=document.createElement('li'); li.title=r.scramble||'';
    li.textContent='#'+(list.length-i);
    const span=document.createElement('span');span.textContent=display(r.ms);li.append(span);ul.append(li);
  }
}
function randomIndex(n) {const a=new Uint32Array(1);crypto.getRandomValues(a);return a[0]%n;}
function randomMoves(event) {
  const faces=event==='222'?['U','R','F']:['U','D','R','L','F','B'];
  const axes={U:0,D:0,R:1,L:1,F:2,B:2};
  const endings=['',"'",'2'];let last=-1;
  return Array.from({length:event==='222'?11:25},()=>{
    const options=faces.filter(f=>axes[f]!==last);const f=options[randomIndex(options.length)];
    last=axes[f];return f+endings[randomIndex(3)];
  }).join(' ');
}
async function newScramble() {
  const job=++scrambleGeneration,event=$('event').value;
  $('scramble').textContent='Generating scramble…';
  try {
    if(!scrambleModule) scrambleModule=await import('https://cdn.cubing.net/v0/js/cubing/scramble');
    const alg=await scrambleModule.randomScrambleForEvent(event);
    if(job!==scrambleGeneration)return;
    scrambleText=alg.toString();$('scrambleHint').textContent='cubing.js · Random-state scramble';
  } catch(err) {
    if(job!==scrambleGeneration)return;
    scrambleText=randomMoves(event);
    $('scrambleHint').textContent='Offline random-move fallback · Not official random-state';
  }
  $('scramble').textContent=scrambleText;
}
function recordSolve(ms) {
  records.unshift({ms,scramble:scrambleText,event:$('event').value,at:new Date().toISOString()});
  try{localStorage.setItem(storageKey,JSON.stringify(records));}catch{}
  renderStats();void newScramble();
}
const engine=new TimerEngine(recordSolve);
$('nextScramble').addEventListener('click',()=>{void newScramble();});
$('event').addEventListener('change',()=>{engine.reset();renderStats();void newScramble();});
// Always use the viewport during solves. Native fullscreen additionally hides
// browser controls where the start event carries user activation.
const stage=$('solveStage'), root=document.documentElement;
let focused=false,phoneFullscreen=false;
// Only the laptop click supplies user activation. Keep fullscreen through
// successive wireless solves, leaving existing session fullscreen untouched.
async function enterPhoneFullscreen(){
  if(document.fullscreenElement||!root?.requestFullscreen)return;
  try{
    await root.requestFullscreen({navigationUI:'hide'});
    if(document.fullscreenElement!==root)return;
    if(cameraSource!=='phone'){exitScreen();return;}
    phoneFullscreen=true;
  }catch{
    // The timer still fills the viewport if native fullscreen is denied.
  }
}
function requestScreen(element){
  if(document.fullscreenElement||!element?.requestFullscreen)return;
  try{element.requestFullscreen({navigationUI:'hide'}).catch(()=>{});}catch{}
}
function exitScreen(){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
}
function syncFocus(){
  const active=engine.phase==='running';
  if(active===focused)return;
  focused=active;
  stage.classList.toggle('solving',active);
  $('laptop').classList.toggle('inSolve',active);
  $('manualStopStart').textContent=active?'Stop':'Start';
  if(active&&cameraSource!=='phone')requestScreen(stage);
  else if(document.fullscreenElement===stage)exitScreen();
}
$('sessionFull').addEventListener('click',()=>{
  if(document.fullscreenElement)exitScreen();
  else requestScreen(root);
});
document.addEventListener('fullscreenchange',()=>{
  if(document.fullscreenElement!==root)phoneFullscreen=false;
  $('sessionFull').setAttribute('aria-pressed',String(document.fullscreenElement===root));
  if(!focused&&document.fullscreenElement===stage)exitScreen();
});
function manual(){
  engine.manualToggle(performance.now());
  syncFocus();
}
$('manualStopStart').addEventListener('click',manual);
$('resetTimer').addEventListener('click',()=>engine.reset());
$('clearHistory').addEventListener('click',()=>{
  if(!confirm('Delete all times saved on this laptop?'))return;
  records=[];try{localStorage.setItem(storageKey,'[]');}catch{}renderStats();
});
// Mouse selections should not steal the next Space press from the timer.
document.addEventListener('click',e=>{
  if(e.detail>0)e.target.closest('button,summary')?.blur();
});
$('event').addEventListener('change',()=>$('event').blur());
document.addEventListener('keydown',e=>{
  if(e.code!=='Space'||e.altKey||e.ctrlKey||e.metaKey)return;
  if(!focused&&['INPUT','TEXTAREA','SELECT','SUMMARY','BUTTON'].includes(document.activeElement?.tagName))return;
  e.preventDefault();
  if(!e.repeat)manual();
});
function laptopLoop(now) {
  if(cameraSource==='phone') checkLink(now);
  engine.update(now);
  $('leftStatus').classList.toggle('on',engine.left);
  $('rightStatus').classList.toggle('on',engine.right);
  $('leftStatus').textContent=engine.left?'LEFT · RESTING':'LEFT · OFF';
  $('rightStatus').textContent=engine.right?'RIGHT · RESTING':'RIGHT · OFF';
  const phase=engine.phase;
  const phrases={idle:['HANDS DOWN','Place both hands in the zones.'],arming:['HOLD','Keep both hands still.'],ready:['READY','Lift hands to start.'],running:['SOLVING','Rest both hands to stop.'],stopped:['SAVED','Ready for the next solve.']};
  if(cameraSource==='key')phrases.idle=['Ready','Press Space to start'];
  if(cameraSource==='phone'){
    phrases.idle=['PHONE PADS',connection?.open?'Place a hand on each pad.':'Pair your phone or press Space to start.'];
    phrases.running[1]=engine.manual||!connection?.open?'Press Space to stop.':'Touch both pads to stop.';
    syncPhase();
  }
  if(engine.manual)phrases.running[1]='Press Space to stop';
  syncFocus();
  $('phase').textContent=phase==='running'&&engine.stopConfirmAt!==null
    ?'CONFIRMING HAND PLACEMENT':phrases[phase][0];
  $('help').textContent=phase==='running'&&engine.stopConfirmAt!==null
    ?'Hold both hands still.'
    :phrases[phase][1];
  const time=display(engine.elapsed(now));
  $('clock').textContent=time;
  $('clock').className='clock'+(time.length>=8?' longTime':time.length===7?' minuteTime':'')+(phase==='ready'?' ready':phase==='arming'?' arming':phase==='running'?' running':'');
  $("hostButton").disabled=phase==='running';
  $('nextScramble').disabled=phase==='running';$('event').disabled=phase==='running';
  requestAnimationFrame(laptopLoop);
}
renderStats();requestAnimationFrame(laptopLoop);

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
  $('phoneLeft').textContent='LEFT · '+cameraLabel(pads.left,camSeenLeft,camOpenLeft);
  $('phoneRight').textContent='RIGHT · '+cameraLabel(pads.right,camSeenRight,camOpenRight);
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
function releaseCamera(){
  cameraOn=false;cameraJob++;
  if(stream){stream.getTracks().forEach(t=>t.stop());stream=null;}
  video.pause();video.srcObject=null;
  restDetector.reset();lastObserved=null;lastDetectionAt=0;
  camLeft=camRight=camSeenLeft=camSeenRight=camOpenLeft=camOpenRight=false;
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
    stream=s;video.srcObject=s;video.classList.toggle('front',front && !$('cameraDevice').value);await video.play();
    await listCameraDevices();
    const actualId=s.getVideoTracks()[0]?.getSettings()?.deviceId;
    if(actualId && Array.from($('cameraDevice').options).some(o=>o.value===actualId))$('cameraDevice').value=actualId;
    $('cameraMessage').textContent='Loading on-device hand tracking…';
    await getDetector();
    if(job!==cameraJob)return;
    cameraOn=true;videoTime=-1;frameAt=0;
    restDetector.reset();lastObserved=null;lastDetectionAt=0;
    $('cameraFrame').classList.add('active');$('cameraStop').disabled=false;
    $('cameraMessage').textContent='Ready · Rest to arm, lift to start.';
    requestAnimationFrame(trackCamera);
  } catch(e) {
    releaseCamera();
    $('cameraMessage').textContent='Camera error: '+String(e?.message||e)+'. Check HTTPS, permissions, internet, or another app using the camera.';
  } finally {$('cameraButton').disabled=false;}
}
function trackCamera(now){
  if(!cameraOn)return;
  if(!document.hidden && video.readyState>=2 && video.currentTime!==videoTime && now-frameAt>=65) {
    frameAt=now;videoTime=video.currentTime;
    try{handleHands(handDetector.detectForVideo(video,now));}
    catch(e){
      $('cameraMessage').textContent='Detection error: '+String(e?.message||e);
      restDetector.reset();lastObserved=null;lastDetectionAt=0;
      camLeft=camRight=camSeenLeft=camSeenRight=false;sendPads(true);
    }
  }
  if(lastDetectionAt&&now-lastDetectionAt>450){
    restDetector.reset();lastObserved=null;lastDetectionAt=0;
    camLeft=camRight=camSeenLeft=camSeenRight=camOpenLeft=camOpenRight=false;
    sendPads(true);
  }
  requestAnimationFrame(trackCamera);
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
  restDetector.reset();lastObserved=null;lastDetectionAt=0;
});
// Never restore old zone-only / balanced / responsive choices.
restDetector.setProfile('strict');
engine.setStopProfile('strict');
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){restDetector.reset();lastObserved=null;lastDetectionAt=0;camLeft=camRight=camSeenLeft=camSeenRight=false;sendPads(true);if(cameraSource==='local'&&engine.phase!=='running')engine.reset();}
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
  if(!['key','phone','local'].includes(mode)||mode===cameraSource)return;
  if(engine.phase==='running'&&!confirm('Switch inputs and discard the current unfinished solve?'))return;
  closeHost();
  releaseCamera();
  engine.reset();
  cameraSource=mode;
  if(mode!=='phone'&&phoneFullscreen){
    phoneFullscreen=false;
    if(document.fullscreenElement===root)exitScreen();
  }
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
  engine.setStopProfile(mode==='phone'?'touch':'strict');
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
$('sourcePhone').addEventListener('click',()=>{
  selectCameraSource('phone');
  if(cameraSource==='phone')void enterPhoneFullscreen();
});
$('cameraDevice').addEventListener('change',()=>{if(cameraOn)void startCamera();});
if(navigator.mediaDevices?.addEventListener){
  navigator.mediaDevices.addEventListener('devicechange',()=>{void listCameraDevices();});
}
window.addEventListener('cubeLab:zoneChanged',event=>{
  restDetector.reset();lastObserved=null;lastDetectionAt=0;
  camLeft=camRight=camSeenLeft=camSeenRight=camOpenLeft=camOpenRight=false;
  sendPads(true);
});

// One ordered data channel per practice session. Never treat lost input as a lift.
let host,connection,lastSignal,lastPhase,qrReady=false;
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
    if(engine.phase==='running')engine.manual=true;
    old.close();
    setStatus('Phone disconnected');
    if(host&&qrReady)$('pairQr').classList.remove('hidden');
    pairing('Disconnected','Scan again to reconnect.');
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
function syncPhase(force=false){
  const phase=engine.manual?'manual':engine.phase;
  if(connection?.open && (force||phase!==lastPhase)){
    connection.send({phase});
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
    if(connection!==c||!Number.isFinite(m?.stamp)||m.stamp<previous)return;
    previous=m.stamp;
    lastSignal=now;
    if(m.type==='cancel')engine.cancelTouch();
    else if(m.type==='pads'&&typeof m.left==='boolean'&&typeof m.right==='boolean'){
      if(!engine.manual)
        engine.touch(m.left,m.right,m.stamp,now);
    }
    syncPhase(m.type==='ping');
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
