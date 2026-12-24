const $=id=>document.getElementById(id);
const mat=$('mat'), landscape=matchMedia('(orientation: landscape)');
const touches=new Map();
const hints={
  idle:'Place both hands',arming:'Hold steady',ready:'Ready · Lift both hands',
  running:'Touch both pads to stop',stopped:'Saved · Lift both hands',manual:'Manual timing on laptop'
};
let peer,channel,deadline,heartbeat,lastReply,wake;
$('code').value=new URLSearchParams(location.search).get('code')||'';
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
  $('pair').hidden=false;
  $('join').disabled=false;
  $('message').textContent=message;
}
async function keepAwake(){
  if(document.hidden||mat.hidden)return;
  try{wake=await navigator.wakeLock?.request('screen');}catch{}
}
function connect(){
  if(peer)return;
  const code=$('code').value.trim().toLowerCase();
  if(!/^[a-hj-np-z2-9]{8}$/.test(code))return leave('Check the eight characters on your laptop.');
  if(!window.Peer)return leave('Check your internet connection and reload.');
  $('join').disabled=true;
  $('message').textContent='Connecting…';
  const p=peer=new Peer();
  const failed=()=>{if(peer===p)leave('Connection lost. Check the laptop code and reconnect.');};
  deadline=setTimeout(failed,14000);
  p.on('error',failed);
  p.on('open',()=>{
    if(peer!==p)return;
    const c=channel=p.connect('cubepad-v2-'+code,{reliable:true});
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
        $('code').blur();
        $('pair').hidden=true;
        mat.hidden=false;
        send('ping');
        void keepAwake();
      }
      mat.dataset.phase=m.phase;
      $('status').textContent=hints[m.phase];
    });
  });
}
$('pair').onsubmit=e=>{e.preventDefault();connect();};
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
$('exit').onclick=()=>leave('Disconnected. Connect again when ready.');
landscape.addEventListener('change',cancel);
window.addEventListener('blur',cancel);
window.addEventListener('pagehide',()=>leave('Reconnect to resume practice.'));
document.addEventListener('visibilitychange',()=>document.hidden?cancel():keepAwake());

// A valid code in a scanned or copied link connects without form submission.
if(/^[a-hj-np-z2-9]{8}$/i.test($('code').value))connect();
