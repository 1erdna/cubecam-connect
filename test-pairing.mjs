import vm from 'node:vm';
import {readFileSync as read} from 'node:fs';
import assert from 'node:assert/strict';
import {TimerEngine} from './timer-engine.mjs';
import {HandRestDetector} from './hand-rest-detector.mjs';
import {pairingLink,renderPairingQr} from './pair-qr.mjs';
import {EventEmitter} from 'node:events';
let host,time=100,frame;
class Peer extends EventEmitter{
 constructor(id){super();if(id){host=this;this.id=id;}queueMicrotask(()=>this.emit('open'))}
 connect(id){assert.equal(id,host.id);const a=new EventEmitter(),b=new EventEmitter();
 for(const [own,other] of [[a,b],[b,a]]){
 own.send=data=>queueMicrotask(()=>other.emit('data',data));
 own.close=()=>{if(!own.open)return;own.open=other.open=false;other.emit('close')};
 }
 this.c=a;
 queueMicrotask(()=>{host.emit('connection',b);a.open=b.open=true;a.emit('open');b.emit('open')});return a}
 destroy(){this.c?.close()}
}
function run(filename,search){
 const el=()=>({value:'333',dataset:{},classList:{toggle(){},remove(){},add(){}},addEventListener(k,f){this[k]=f},getContext(){return {clearRect(){},fillRect(){}}},append(){},replaceChildren(){},pause(){},setAttribute(){},blur(){},setPointerCapture(){}});
 const nodes={};
 for(const m of read(filename+'.html','utf8').matchAll(/ id="([^"]+)"/g))nodes[m[1]]={...el(),id:m[1]};
 if(filename==='phone')nodes.mat.hidden=true;
 const ctx={location:{search,pathname:'/',href:'https://1erdna.github.io/cubecam-connect/'+search},URL,pairingLink,renderPairingQr(canvas,url){canvas.link=url;renderPairingQr(canvas,url)},history:{replaceState(){}},TimerEngine,HandRestDetector,URLSearchParams,Peer,console,crypto,performance:{now:()=>time},navigator:{},requestAnimationFrame:f=>frame=f,setInterval(){},clearInterval(){},setTimeout(){},clearTimeout(){},addEventListener(){},matchMedia:()=>({matches:true,addEventListener(){}}),document:{getElementById:id=>nodes[id],createElement:el,addEventListener(){},querySelectorAll:()=>[nodes.left,nodes.right]}};
 ctx.window=ctx;
 vm.runInNewContext(read(filename==='index'?'app.js':'phone.js','utf8').replace(/^import .*$/gm,''),ctx);
 return nodes;
}
const flush=()=>new Promise(r=>setImmediate(r));
const d=run('index','?mode=laptop');
d.sourcePhone.click();await flush();
assert.ok(d.pairQrCanvas.width>0);
assert.equal(d.pairCode,undefined);
assert.equal(d.copyPhoneLink,undefined);
const unpaired=run('phone','');
assert.equal(unpaired.mat.hidden,true);
assert.equal(unpaired.join,undefined);
assert.equal(unpaired.code,undefined);
const p=run('phone',new URL(d.pairQrCanvas.link).search);
await flush();
assert.equal(p.mat.hidden,false);
const touch=async(side,id,k='down')=>{time+=10;p[side]['onpointer'+k]({button:0,pointerId:id,preventDefault(){}});await flush();frame(time);await flush()};
await touch('left',1);await touch('left',2);
assert.equal(p.mat.dataset.phase,'idle');
await touch('right',3);frame(time+=400);await flush();
assert.equal(p.mat.dataset.phase,'ready');
await touch('left',1,'up');await touch('right',3,'up');
assert.equal(p.mat.dataset.phase,'ready');
await touch('left',2,'up');time+=1200;
await touch('right',3);
assert.equal(p.mat.dataset.phase,'running');
await touch('left',1);
assert.equal(d.solveCount.textContent,'1');
assert.equal(d.clock.textContent,'1.22');
p.exit.onclick();await flush();
assert.equal(d.peerState.textContent,'Disconnected');
d.sourceLaptop.click();d.manualStopStart.click();time+=1500;d.manualStopStart.click();
assert.equal(d.solveCount.textContent,'2');
console.log('Automatic QR-link pairing, multi-pointer, stop, exit, manual passed');
