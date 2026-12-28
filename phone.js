const $=id=>document.getElementById(id);
const mat=$('mat'), landscape=matchMedia('(orientation: landscape)');
const touches=new Map();
const hints={
  paused:'Close the laptop panel to resume',
  inspect:'Inspect · Place both hands to arm',inspectReady:'Lift to inspect',solveReady:'Lift to start solve',
  idle:'Place both hands',arming:'Hold steady',ready:'Ready · Lift both hands',
  running:'Touch both pads to stop',stopped:'Saved · Lift both hands',manual:'Manual timing on laptop'
};
let peer,channel,deadline,heartbeat,lastReply,wake;
let guard=0,buzz=true,rtt,retries=0,retryTimer,pendingStop,stopSent=false;
function vibrate(ms){
  if(buzz)try{navigator.vibrate?.(ms)}catch{}
}
function clearStop(){
  clearTimeout(pendingStop);pendingStop=null;
}
const session=new URLSearchParams(location.search).get('code')||'';
const fullButton=$('fullscreen');
const fullElement=()=>document.fullscreenElement||document.webkitFullscreenElement;
const requestFull=mat.requestFullscreen||mat.webkitRequestFullscreen;
function showFullButton(){
  fullButton.hidden=mat.hidden||!landscape.matches||!!fullElement()||!requestFull||
    (document.fullscreenEnabled??document.webkitFullscreenEnabled)===false;
}
function exitFull(){
  if(fullElement()!==mat)return;
  const exit=document.exitFullscreen||document.webkitExitFullscreen;
  try{exit?.call(document)?.catch(()=>{});}catch{}
}
function fullscreenChanged(){
  if(mat.hidden||!landscape.matches)exitFull();
  showFullButton();
}
async function enterFull(){
  showFullButton();
  if(fullButton.hidden||document.hidden)return;
  try{
    await requestFull.call(mat,{navigationUI:'hide'});
  }catch{
    // Rotation alone may lack user activation. Leave the tap control available.
  }
  fullscreenChanged();
}
fullButton.onclick=enterFull;
document.addEventListener('fullscreenchange',fullscreenChanged);
document.addEventListener('webkitfullscreenchange',fullscreenChanged);
// Preserve physical event intervals across delayed main-thread callbacks.
function inputTime(event){
  const now=performance.now(),stamp=event.timeStamp;
  return Number.isFinite(stamp)&&stamp>0&&stamp<=now&&now-stamp<2000?stamp:now;
}
function send(type,stamp=performance.now()){
  const sides=new Set(touches.values());
  const left=sides.has('left'),right=sides.has('right');
  $('left').classList.toggle('down',left);
  $('right').classList.toggle('down',right);
  if(!channel?.open)return;
  if(type==='pads'&&guard&&mat.dataset.phase==='running'&&!stopSent){
    if(!left||!right)clearStop();
    else{
      // Debounce locally, but preserve the phone timestamp of the second landing.
      if(!pendingStop)pendingStop=setTimeout(()=>{
        pendingStop=null;stopSent=true;
        channel?.send({type,left,right,stamp});
      },Math.max(0,guard-(performance.now()-stamp)));
      return;
    }
  }
  // Do not let a heartbeat overtake a buffered landing on the ordered link.
  if(type==='ping'&&pendingStop)return;
  channel.send({type,left,right,stamp,rtt});
}
function cancel(){
  clearStop();
  touches.clear();
  send('cancel');
}
function leave(message){
  clearTimeout(deadline);
  clearTimeout(retryTimer);clearStop();stopSent=false;
  clearInterval(heartbeat);
  const old=peer;
  peer=channel=null;
  touches.clear();
  for(const side of ['left','right'])$(side).classList.toggle('down',false);
  rtt=undefined;
  old?.destroy();
  wake?.release();
  mat.hidden=true;
  exitFull();
  $('pair').hidden=false;
  $('message').textContent=message;
  $('retry').hidden=!session;
}
async function keepAwake(){
  if(document.hidden||mat.hidden)return;
  try{wake=await navigator.wakeLock?.request('screen');}catch{}
}
function connect(){
  if(peer)return;
  clearTimeout(retryTimer);$('retry').hidden=true;
  if(!window.Peer)return leave('Check your internet connection and reload.');
  $('message').textContent='Connecting…';
  const p=peer=new Peer();
  const failed=()=>{
    if(peer!==p)return;
    leave('Connection lost. Reconnecting…');
    if(retries<5)retryTimer=setTimeout(connect,Math.min(6500,1000*2**retries++));
    else $('message').textContent='Unable to reconnect. Try again or scan the laptop QR.';
  };
  deadline=setTimeout(failed,14000);
  p.on('error',failed);
  p.on('open',()=>{
    if(peer!==p)return;
    const c=channel=p.connect('cubepad-v2-'+session.toLowerCase(),{reliable:true});
    c.on('close',failed);
    c.on('error',failed);
    c.on('open',()=>{
      if(channel!==c)return;
      lastReply=performance.now();
      heartbeat=setInterval(()=>{
        if(performance.now()-lastReply>4000)failed();
        else send('ping');
      },600);
      send('ping');
    });
    c.on('data',m=>{
      if(channel!==c||!Object.hasOwn(hints,m?.phase))return;
      lastReply=performance.now();
      retries=0;
      if(Number.isFinite(m.echo)){
        rtt=Math.max(0,lastReply-m.echo);
        $('brand').textContent='HAND PAD PRO · '+Math.round(rtt)+' ms';
      }
      if([0,60,120].includes(m.guard))guard=m.guard;
      buzz=m.buzz!==false;
      if(mat.dataset.phase!==m.phase){
        if(['ready','solveReady','inspectReady'].includes(m.phase))vibrate(32);
        if(m.phase==='stopped')vibrate([20,45,20]);
        if(m.phase==='paused')cancel();
        clearStop();stopSent=false;
      }
      if(mat.hidden){
        clearTimeout(deadline);
        $('pair').hidden=true;
        mat.hidden=false;
        send('ping');
        void keepAwake();
        void enterFull();
      }
      mat.dataset.phase=m.phase;
      $('status').textContent=hints[m.phase];
    });
  });
}
for(const pad of document.querySelectorAll('.pad')){
  pad.onpointerdown=e=>{
    if(!landscape.matches||!channel?.open||e.button!==0||mat.dataset.phase==='paused')return;
    e.preventDefault();
    try{pad.setPointerCapture(e.pointerId)}catch{return cancel()}
    touches.set(e.pointerId,pad.id);
    send('pads',inputTime(e));
    vibrate(10);
  };
  pad.onpointerup=e=>{if(touches.delete(e.pointerId))send('pads',inputTime(e));};
  pad.onlostpointercapture=pad.onpointercancel=e=>{if(touches.has(e.pointerId))cancel();};
}
$('retry').onclick=()=>{retries=0;connect()};
mat.oncontextmenu=e=>e.preventDefault();
$('exit').onclick=()=>leave('Disconnected. Scan the QR again to reconnect.');
landscape.addEventListener('change',()=>{
  cancel();
  if(landscape.matches)void enterFull();
  else fullscreenChanged();
});
window.addEventListener('blur',cancel);
window.addEventListener('pagehide',()=>leave('Scan the QR again to resume practice.'));
document.addEventListener('visibilitychange',()=>document.hidden?cancel():keepAwake());

if(/^[a-hj-np-z2-9]{8}$/i.test(session))connect();
