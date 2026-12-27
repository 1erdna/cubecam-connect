const $=id=>document.getElementById(id);
const mat=$('mat'), landscape=matchMedia('(orientation: landscape)');
const touches=new Map();
const hints={
  inspect:'Inspect · Place both hands to arm',inspectReady:'Lift to inspect',solveReady:'Lift to start solve',
  idle:'Place both hands',arming:'Hold steady',ready:'Ready · Lift both hands',
  running:'Touch both pads to stop',stopped:'Saved · Lift both hands',manual:'Manual timing on laptop'
};
let peer,channel,deadline,heartbeat,lastReply,wake;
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
function send(type){
  const sides=new Set(touches.values());
  const left=sides.has('left'),right=sides.has('right');
  $('left').classList.toggle('down',left);
  $('right').classList.toggle('down',right);
  if(channel?.open)channel.send({type,left,right,stamp:performance.now()});
}
function cancel(){
  touches.clear();
  send('cancel');
}
function leave(message){
  clearTimeout(deadline);
  clearInterval(heartbeat);
  const old=peer;
  peer=channel=null;
  touches.clear();
  old?.destroy();
  wake?.release();
  mat.hidden=true;
  exitFull();
  $('pair').hidden=false;
  $('message').textContent=message;
}
async function keepAwake(){
  if(document.hidden||mat.hidden)return;
  try{wake=await navigator.wakeLock?.request('screen');}catch{}
}
function connect(){
  if(peer)return;
  if(!window.Peer)return leave('Check your internet connection and reload.');
  $('message').textContent='Connecting…';
  const p=peer=new Peer();
  const failed=()=>{if(peer===p)leave('Unable to connect. Scan the QR on your laptop again.');};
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
    if(!landscape.matches||!channel?.open||e.button!==0)return;
    e.preventDefault();
    pad.setPointerCapture(e.pointerId);
    touches.set(e.pointerId,pad.id);
    send('pads');
  };
  pad.onpointerup=e=>{if(touches.delete(e.pointerId))send('pads');};
  pad.onlostpointercapture=pad.onpointercancel=e=>{if(touches.has(e.pointerId))cancel();};
}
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
