import {value} from './stats.mjs';
import {createLab} from './lab.mjs';
import {display} from './solve-time.mjs';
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
function run(filename,search,screen){
 const el=()=>({value:'333',dataset:{},classList:{toggle(name,on){this[name]=on},remove(k){this[k]=false},add(k){this[k]=true}},addEventListener(k,f){this[k]=f},getContext(){return {clearRect(){},fillRect(){}}},append(){},replaceChildren(){},pause(){},setAttribute(){},blur(){},setPointerCapture(){}});
 const nodes={};
 for(const m of read(filename+'.html','utf8').matchAll(/ id="([^"]+)"/g))nodes[m[1]]={...el(),id:m[1]};
 if(filename==='phone')nodes.mat.hidden=true;
 const ctx={createLab,value,createCloud:()=>({}),createDevices:()=>null,createArena:()=>null,location:{search,pathname:'/',href:'https://1erdna.github.io/cubecam-connect/'+search},URL,pairingLink,renderPairingQr(canvas,url){canvas.link=url;renderPairingQr(canvas,url)},history:{replaceState(){}},display,TimerEngine,HandRestDetector,URLSearchParams,Peer,console,crypto,performance:{now:()=>time},navigator:{},requestAnimationFrame:f=>frame=f,setInterval(){},clearInterval(){},setTimeout(){},clearTimeout(){},addEventListener(){},matchMedia:()=>({matches:true,addEventListener(){}}),document:{getElementById:id=>nodes[id],createElement:el,addEventListener(){},querySelectorAll:q=>q==='dialog [data-close]'?[]:[nodes.left,nodes.right]}};
 if(filename==='index'){
   ctx.document.fullscreenElement=null;
   ctx.document.documentElement={requestFullscreen:async()=>{
     ctx.document.fullscreenElement=ctx.document.documentElement;
   }};
   nodes.solveStage.requestFullscreen=async()=>{ctx.document.fullscreenElement=nodes.solveStage};
   ctx.document.exitFullscreen=async()=>{ctx.document.fullscreenElement=null};
   nodes.page=ctx.document;
 }
 if(screen){
   ctx.matchMedia=()=>screen;
   nodes.mat.requestFullscreen=async()=>{
     screen.requests++;
     if(!screen.allowed)throw new Error('Gesture required');
     ctx.document.fullscreenElement=nodes.mat;
   };
   ctx.document.exitFullscreen=()=>{screen.exits++;ctx.document.fullscreenElement=null;};
 }
 ctx.window=ctx;
 vm.runInNewContext(read(filename==='index'?'app.js':'phone.js','utf8').replace(/^import .*$/gm,''),ctx);
 return nodes;
}
const flush=()=>new Promise(r=>setImmediate(r));
const d=run('index','?mode=laptop');
d.sourcePhone.click();await flush();
assert.ok(d.pairQrCanvas.width>0);
assert.equal(d.page.fullscreenElement,null);
assert.equal(d.pairCode,undefined);
assert.equal(d.copyPhoneLink,undefined);
const unpaired=run('phone','');
assert.equal(unpaired.mat.hidden,true);
assert.equal(unpaired.join,undefined);
assert.equal(unpaired.code,undefined);
const screen={matches:false,requests:0,exits:0,allowed:false,
  addEventListener(k,f){this[k]=f;},rotate(matches){this.matches=matches;this.change();}};
const p=run('phone',new URL(d.pairQrCanvas.link).search,screen);
await flush();
assert.equal(p.mat.hidden,false);
assert.equal(screen.requests,0);
screen.rotate(true);await flush();
assert.equal(screen.requests,1);
assert.equal(p.fullscreen.hidden,false);
screen.allowed=true;
await p.fullscreen.onclick();
assert.equal(p.fullscreen.hidden,true);
screen.rotate(false);await flush();
assert.equal(screen.exits,1);
screen.rotate(true);await flush();
assert.equal(screen.requests,3);
assert.equal(p.fullscreen.hidden,true);
const touch=async(side,id,k='down',delay=0)=>{time+=10;p[side]['onpointer'+k]({timeStamp:time-delay,button:0,pointerId:id,preventDefault(){}});await flush();frame(time);await flush()};
await touch('left',1);await touch('left',2);
assert.equal(p.mat.dataset.phase,'idle');
await touch('right',3);frame(time+=400);await flush();
assert.equal(p.mat.dataset.phase,'ready');
await touch('left',1,'up');await touch('right',3,'up');
assert.equal(p.mat.dataset.phase,'ready');
assert.equal(d.page.fullscreenElement,null);
assert.ok(!d.solveStage.classList.solving);
await touch('left',2,'up');
assert.equal(d.page.fullscreenElement,null);
time+=1200;
await touch('right',3);
assert.equal(p.mat.dataset.phase,'running');
assert.equal(d.page.fullscreenElement,null);
assert.equal(d.solveStage.classList.solving,true);
await touch('left',1);
assert.equal(d.solveCount.textContent,'1');
assert.equal(d.clock.textContent,'1.22');
assert.equal(d.solveStage.classList.solving,false);
assert.equal(d.page.fullscreenElement,null);
// Repeat without any laptop fullscreen support.

d.solveStage.requestFullscreen=async()=>{throw new Error('Gesture required')};
await touch('left',1,'up');await touch('right',3,'up');
await touch('left',1);await touch('right',3);frame(time+=400);await flush();
assert.equal(p.mat.dataset.phase,'ready');
await touch('left',1,'up');
assert.equal(d.solveStage.classList.solving,false);
await touch('right',3,'up');
assert.equal(d.page.fullscreenElement,null);
assert.equal(d.solveStage.classList.solving,true);
time+=1400;
await touch('left',1,'down',75);
assert.equal(d.solveStage.classList.solving,true);
await touch('right',3,'down',75);
assert.equal(d.clock.textContent, display(1420-75),'use event time despite queued callbacks');
assert.equal(d.solveStage.classList.solving,false);
assert.equal(d.solveCount.textContent,'2');

p.exit.onclick();await flush();
assert.equal(d.peerState.textContent,'Disconnected');
assert.equal(screen.exits,2);
const again=run('phone',new URL(d.pairQrCanvas.link).search,screen);
await flush();
assert.equal(screen.requests,4);
assert.equal(again.fullscreen.hidden,true);
again.exit.onclick();await flush();
d.sourceLaptop.click();
assert.equal(d.page.fullscreenElement,null);
d.manualStopStart.click();
assert.equal(d.page.fullscreenElement,null);
time+=1500;d.manualStopStart.click();
assert.equal(d.solveCount.textContent,'3');
assert.equal(d.page.fullscreenElement,null);
delete d.solveStage.requestFullscreen;
d.manualStopStart.click();await flush();
assert.equal(d.solveStage.classList.solving,true);
d.manualStopStart.click();
assert.equal(d.solveStage.classList.solving,false);
console.log('Automatic QR-link pairing, multi-pointer, stop, exit, manual passed');

assert.equal(d.sessionFull,undefined);
console.log('Laptop stays in the page across phone and manual solves.');

// A lost channel cannot simulate a lift or a stop. Finish on the laptop.
d.sourcePhone.click();await flush();
const pro=run('phone',new URL(d.pairQrCanvas.link).search,screen);await flush();
d.padHold.value='750';d.padHold.onchange();await flush();
const press=async(side,id,action)=>{
 time+=10;pro[side]['onpointer'+action]({button:0,pointerId:id,preventDefault(){}});await flush();frame(time);await flush();
};
await press('left',1,'down');await press('right',2,'down');
frame(time+=400);await flush();assert.equal(pro.mat.dataset.phase,'arming');
frame(time+=400);await flush();assert.equal(pro.mat.dataset.phase,'ready');
await press('left',1,'up');await press('right',2,'up');
assert.equal(d.solveStage.classList.solving,true);
pro.exit.onclick();await flush();frame(time+=400);
assert.equal(d.laptop.classList.linkLost,true);
assert.equal(d.solveStage.classList.solving,true);
d.manualStopStart.click();assert.equal(d.solveCount.textContent,'5');
console.log('Pro hold and connection loss fallback passed.');
