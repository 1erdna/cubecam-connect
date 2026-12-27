import {cubeState} from './cube-preview.js?v=lab23';
export function isSolved(alg){
 const faces=cubeState(3,alg);
 return Object.entries(faces).every(([face,stickers])=>stickers.every(v=>v===face));
}
export function createDevices({$,select,start,finish,cancel,lost,running,canStart,scramble}){
 const dialog=$('devicesPanel'),status=text=>$('deviceState').textContent=text;
 let kind='',cleanup,serial=0,armed=false,tracking=false,alg='',moves=[],cableTimeout;
 let gan,other,waitForStop=false;
 const smart=()=>kind==='ganCube'||kind==='smartCube';
 const label=text=>{$('deviceText').textContent=text;status(text)};
 function disarm(){
  armed=false;
  if(smart())label('Smart cube · scramble first, then arm');
  $('armCube').textContent='Arm cube';
 }
 function disconnect(unexpected=false){
  serial++;waitForStop=false;clearTimeout(cableTimeout);
  const release=cleanup;cleanup=null;
  if(tracking&&running())lost();
  kind='';tracking=armed=false;
  $('disconnect').hidden=$('deviceStrip').hidden=true;
  $('devicesOpen').setAttribute('aria-pressed','false');
  release?.();
  status(unexpected?'Device lost. Reconnect to continue.':'No device connected.');
 }
 function installed(type,release){
  select('key');kind=type;cleanup=release;disarm();
  $('disconnect').hidden=$('deviceStrip').hidden=false;
  $('devicesOpen').setAttribute('aria-pressed','true');
  $('armCube').hidden=!smart();
  if(!smart())label(type==='wireTimer'?'Stackmat · waiting for signal':'GAN timer · ready');
  dialog.close();
 }
 function complete(ms){
  if(!tracking)return;
  tracking=false;armed=false;
  const log=moves.join(' ');
  finish(ms,smart()?log:'');
  if(smart())label('Solved · '+moves.length+' turns');
  else label(kind==='wireTimer'?'Stackmat · connected':'GAN timer · ready');
 }
 function turn(token){
  if(!armed||!smart()||!/^([URFDLB])(2|')?$/.test(token))return;
  if(!tracking){
   if(!canStart())return;
   moves=[];tracking=start(0);
   if(!tracking)return;
  }
  moves.push(token);
  if(isSolved(alg+' '+moves.join(' ')))complete();
 }
 function timer(type,ms=0){
  if(type==='stop'||type==='reset')waitForStop=false;
  if(type==='start'&&!waitForStop&&!tracking&&canStart())tracking=start(ms);
  if(type==='stop'&&tracking&&ms>0)complete(ms);
  if(type==='reset'&&tracking){tracking=false;cancel()}
 }
 $('armCube').onclick=()=>{
  if(armed)return disarm();
  if($('event').value!=='333'||!scramble())return label('Select 3×3 and wait for a scramble.');
  alg=scramble();armed=true;$('armCube').textContent='Disarm';
  label('Armed · turn to start');
 };
 function cable({header,ms}){
  clearTimeout(cableTimeout);
  cableTimeout=setTimeout(()=>{if(kind==='wireTimer')disconnect(true)},2500);
  if(!tracking)label('Stackmat · signal detected');
  if(header==='I'&&ms===0)timer('reset');
  if(header===' '&&ms>0)timer('start',ms);
  if(header==='S')timer('stop',ms);
 }
 async function audioInput(listOnly,generation){
  const id=$('audioInput').value;
  const stream=await navigator.mediaDevices.getUserMedia({audio:{deviceId:id?{exact:id}:undefined,echoCancellation:false,autoGainControl:false,noiseSuppression:false}});
  let context;
  const release=()=>{stream.getTracks().forEach(t=>t.stop());context?.close()};
  try{
   if(generation!==serial)return release();
   if(listOnly){
    const inputs=(await navigator.mediaDevices.enumerateDevices()).filter(d=>d.kind==='audioinput');
    $('audioInput').replaceChildren(...inputs.map((d,i)=>new Option(d.label||'Input '+(i+1),d.deviceId)));
    release();status('Select the input connected to your timer.');return;
   }
   context=new AudioContext();await context.resume();
   await context.audioWorklet.addModule('./stackmat.mjs?v=31');
   if(generation!==serial)return release();
   const node=new AudioWorkletNode(context,'lab-cable');
   node.port.onmessage=e=>{if(generation===serial)cable(e.data)};
   context.createMediaStreamSource(stream).connect(node);
   node.connect(context.destination); // Worklet writes silence.
   stream.getTracks()[0].onended=()=>{if(serial===generation)disconnect(true)};
   installed('wireTimer',release);
  }catch(e){release();throw e}
 }
 async function connect(type){
  disconnect();const generation=serial;
  status('Connecting…');
  try{
   if(type==='wireTimer'||type==='listInputs')return await audioInput(type==='listInputs',generation);
   if(type==='smartCube'){
    const puzzle=await other.connectSmartPuzzle();
    if(serial!==generation)return puzzle.disconnect();
    puzzle.addAlgLeafListener(e=>{if(serial===generation)turn(String(e.latestAlgLeaf))});
    puzzle.addEventListener?.('disconnect',()=>{if(serial===generation)disconnect(true)});
    installed(type,()=>puzzle.disconnect());return;
   }
   const address=$('cubeMac').value.trim();
   if(type==='ganCube'&&address&&!/^([a-f\d]{2}:){5}[a-f\d]{2}$/i.test(address))return status('Enter six address pairs separated by colons.');
   const conn=type==='ganTimer'?await gan.connectGanTimer():await gan.connectGanCube(async()=>address||null);
   if(serial!==generation)return conn.disconnect();
   const sub=conn.events$.subscribe(event=>{
    if(serial!==generation)return;
    if(type==='ganCube'){
     if(event.type==='MOVE')turn(event.move);
     if(event.type==='DISCONNECT')disconnect(true);
    }else{
     const s=gan.GanTimerState;
     if(event.state===s.RUNNING)timer('start');
     if(event.state===s.STOPPED)timer('stop',event.recordedTime?.asTimestamp);
     if(event.state===s.IDLE)timer('reset');
     if(event.state===s.DISCONNECT)disconnect(true);
    }
   });
   installed(type,()=>{sub.unsubscribe();conn.disconnect()});
  }catch(e){if(serial===generation)status(e.name==='NotFoundError'?'No device selected.':'Connection failed. '+e.message)}
 }
 $('devicesOpen').onclick=()=>{
  dialog.showModal();
  for(const id of ['ganCube','ganTimer','smartCube'])$(id).disabled=true;
  if(!navigator.bluetooth){$('bleInfo').textContent='Web Bluetooth unavailable. Try a compatible Chrome or Edge browser, or connect a wired timer.';return}
  // Load before the pairing click so the chooser has a fresh user gesture.
  import('https://esm.sh/gan-web-bluetooth@3.0.2?bundle').then(api=>{
   gan=api;$('ganCube').disabled=$('ganTimer').disabled=false;
  }).catch(()=>status('Could not load the GAN driver.'));
  import('https://cdn.cubing.net/v0/js/cubing/bluetooth').then(api=>{
   other=api;$('smartCube').disabled=false;
  }).catch(()=>status('Could not load the general cube driver.'));
 };
 for(const id of ['wireTimer','ganTimer','ganCube','smartCube','listInputs'])$(id).onclick=()=>connect(id);
 $('disconnect').onclick=()=>disconnect();
 dialog.addEventListener('close',()=>{if(!kind)serial++});
 return {disconnect,disarm,connected:()=>!!kind,tracking:()=>tracking,stopped(){if(tracking&&!smart())waitForStop=true;tracking=false;armed=false;$('armCube').textContent='Arm cube'}};
}
