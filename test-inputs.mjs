import assert from 'node:assert/strict';
import {HandRestDetector,DETECTION_PROFILES} from './hand-rest-detector.mjs';
import {createDevices} from './devices.mjs';

const zones=[{x0:0,x1:.6,y0:0,y1:1},{x0:.4,x1:1,y0:0,y1:1}];
function hand(x,open=true){
 const points=Array.from({length:21},()=>({x,y:.5}));
 for(const base of [5,9,13,17]){
  points[base+1].y=.4;
  if(open)points[base+3].y=.3;
 }
 return points;
}
for(const [profile,{holdMs,releaseMs}] of Object.entries(DETECTION_PROFILES)){
 const detector=new HandRestDetector({profile});
 const update=(hands,t)=>detector.update(hands,zones,t,{mirror:true});
 for(const hands of [[hand(.5)],[hand(.1,false),hand(.9,false)],[hand(.9)],[hand(.1),hand(.9)]]){
  detector.reset();
  assert.equal(update(hands,0).left,false);
  const result=update(hands,holdMs);
  if(hands.length===1)assert.equal(Number(result.left)+Number(result.right),1);
  if(hands[0][0].x===.9)assert.equal(result.left,true);
  if(hands.length===2){
   const open=hands[0][8].y===.3;
   assert.equal(result.left,open);assert.equal(result.right,open);
   assert.equal(update([],holdMs+1).right,open);
   assert.equal(update([],holdMs+1+releaseMs).right,false);
  }
 }
}

let port,closed=0,starts=0,active=false;
const results=[],nodes={};
const $=id=>nodes[id]??={value:'',setAttribute(){},addEventListener(){},close(){}};
Object.defineProperty(navigator,'mediaDevices',{value:{getUserMedia:async()=>({getTracks:()=>[{stop(){}}]})},configurable:true});
globalThis.AudioContext=class {
 audioWorklet={addModule:async()=>{}};
 async resume(){}
 createMediaStreamSource(){return {connect(){}}}
 close(){closed++}
};
globalThis.AudioWorkletNode=class {port=port={};connect(){}};
const device=createDevices({$,select(){},running:()=>active,canStart:()=>!active,
 start(){starts++;return active=true},finish(ms){results.push(ms);active=false;device.stopped()},
 cancel(){active=false},lost(){assert.fail('unexpected signal loss')}});
await $('wireTimer').onclick();
const send=(header,ms)=>port.onmessage({data:{header,ms}});
send(' ',10);send(' ',100);
assert.equal(starts,1);
active=false;device.stopped(); // Manual stop while physical device still sends RUNNING.
send(' ',150);send('S',210);
assert.equal(starts,1);
assert.deepEqual(results,[]);
send('I',0);send(' ',30);send('S',12345);send('S',12345);
assert.deepEqual(results,[12345]);
send(' ',20);send('I',0);
assert.equal(active,false);
device.disconnect();send(' ',30);
assert.equal(closed,1);assert.equal(active,false);
console.log('Camera zone isolation, hold/release and wired timer lifecycle passed');

// A transient occlusion or one bad landmark must not unarm a steady hand.
{
 const {holdMs,releaseMs}=DETECTION_PROFILES.strict;
 const detector=new HandRestDetector();
 const sample=(x,t)=>detector.update(x===null?[]:[hand(x)],zones,t);
 sample(.1,0);
 assert.equal(sample(.1,holdMs).left,true);
 sample(null,holdMs+40);
 assert.equal(sample(.1,holdMs+100).leftSince,0);
 sample(.19,holdMs+140);
 assert.equal(sample(.1,holdMs+180).left,true);
 sample(null,holdMs+220);
 assert.equal(sample(null,holdMs+220+releaseMs).left,false);
 assert.equal(sample(.1,holdMs+320).left,false);
 assert.equal(sample(.1,holdMs+320+holdMs).leftSince,holdMs+320);
}
console.log('Brief occlusion, landmark jump, true lift and new hold passed');
