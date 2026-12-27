import {EventEmitter} from 'node:events';
import assert from 'node:assert/strict';
import {createArena,winner,allowedScramble} from './arena.mjs';
import {merge,changes} from './cloud.mjs';
import {emptyLab} from './stats.mjs';
import {packet,Decoder} from './stackmat.mjs';
import {isSolved} from './devices.mjs';

const base=emptyLab();
const row={event:'333',at:'2026-07-06T10:20:00Z',ms:13000,session:'main'};
const a={...base,rows:[row],goals:{333:16000}};
const b={...base,rows:[{...row,ms:14000}],inspect:true};
const deltas=[changes(base,a),changes(base,b)];
const joined=merge(deltas);
assert.equal(joined.rows.length,2);assert.equal(joined.goals[333],16000);assert.equal(joined.inspect,true);
assert.equal(merge([...deltas,changes(a,base)]).rows.length,1);
assert.equal(merge([...deltas,changes(a,{...a,rows:[{...row,penalty:'DNF'}]})]).rows.find(r=>r.ms===13000).penalty,'DNF');
assert.equal(isSolved("R U U' R'"),true);assert.equal(isSolved('R'),false);
assert.equal(packet('S012345A\r'),null);
for(const hz of [44100,48000])for(const sign of [-1,1]){
 const out=[],d=new Decoder(hz,p=>out.push(p));
 const bits=[1,1,1];
 for(const c of 'S012345O\r\n'){
  bits.push(0);
  for(let bit=0;bit<8;bit++)bits.push((c.charCodeAt(0)>>bit)&1);
  bits.push(1);
 }
 const buffer=Float32Array.from({length:Math.floor(bits.length*hz/1200)},(_,i)=>sign*(bits[Math.floor(i*1200/hz)]?1:-1));
 for(let i=0;i<buffer.length;i+=128)d.feed(buffer.slice(i,i+128));
 assert.deepEqual(out,[{header:'S',ms:12345}]);
}
assert.equal(winner('DNF','DNF'),0);
assert.equal(winner(15000,'DNF'),1);assert(!allowedScramble('333','not a scramble'));
let host;
class Peer extends EventEmitter{
 constructor(id){super();if(id)host=this;queueMicrotask(()=>this.emit('open'))}
 connect(){
  const a=new EventEmitter(),b=new EventEmitter();
  for(const [l,r] of [[a,b],[b,a]]){
   l.open=true;l.send=m=>queueMicrotask(()=>r.emit('data',m));l.close=()=>r.emit('close');
  }
  queueMicrotask(()=>{host.emit('connection',b);a.emit('open');b.emit('open')});
  return a;
 }
 destroy(){}
}
globalThis.window={Peer};globalThis.Peer=Peer;
globalThis.localStorage={getItem(){return null},setItem(){}};
const flush=()=>new Promise(r=>setImmediate(r));
function player(name,url){
 globalThis.location=new URL(url);
 const nodes={},$=id=>nodes[id]??={value:'',addEventListener(){},close(){},showModal(){},click(){this.onclick()}};
 $('event').value='333';
 const arena=createArena({$,cloud:{name:()=>name,id:()=>name},newScramble:async()=>{$('scramble').textContent="F U R'"},setScramble:s=>$('scramble').textContent=s,setEvent:e=>$('event').value=e,reset(){},disconnectDevices(){}});
 return {$,arena};
}
const left=player('Left','https://example.test/');
left.$('arenaOpen').click();left.$('hostRace').click();await flush();
const right=player('Right',left.$('invite').value);
right.$('joinRace').click();await flush();
for(let i=1;i<=3;i++){
 assert(left.arena.active()&&right.arena.active());
 assert.equal(left.$('scramble').textContent,right.$('scramble').textContent);
 assert(left.arena.blocked());
 left.$('readyUp').click();right.$('readyUp').click();await flush();
 assert(!left.arena.blocked()&&!right.arena.blocked());
 left.arena.started();right.arena.started();
 left.arena.finish(12000);left.arena.finish(16000);right.arena.finish(13000);await flush();
 assert(left.arena.blocked()&&right.arena.blocked());
 if(i<3){right.$('readyUp').click();left.$('readyUp').click();await flush()}
}
assert.equal(left.$('roundText').textContent,'Match won');
assert.equal(right.$('roundText').textContent,'Match lost');
console.log('Passed: simulated private battle, duplicate results, cloud merge, cable signal decoding, cube turns.');
