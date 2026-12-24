// Optional diagnostic: run with `node test-timer.mjs`.
import { TimerEngine } from './timer-engine.mjs';
import assert from 'node:assert/strict';
const solves=[];
const t=new TimerEngine(ms=>solves.push(ms));
function update(ms,left,right){t.feed(left,right);t.update(ms);return t.phase;}
assert.equal(update(0,false,false),'idle');
assert.equal(update(10,true,true),'arming');
assert.equal(update(700,true,true),'ready');
assert.equal(update(800,false,false),'ready');
assert.equal(update(915,false,false),'running');
assert.equal(update(5000,true,true),'running');
assert.equal(update(5424,true,true),'running');
assert.equal(update(5425,true,true),'stopped');
assert.equal(solves.length,1);
assert.ok(Math.abs(solves[0]-4200)<10);
assert.equal(update(5450,true,true),'stopped');
assert.equal(update(5500,false,false),'stopped');
assert.equal(update(5800,false,false),'idle');
assert.equal(update(5900,true,true),'arming');
t.reset();t.manualToggle(1000);t.update(2000);t.manualToggle(2500);
assert.ok(Math.abs(solves[1]-1500)<1);
console.log('Passed: arm, release, solve, stop, rearm, manual timer.');

t.reset();
t.setStopProfile('touch');
t.touch(true,true,0,50);
t.touch(false,true,200,250);
assert.equal(t.phase,'idle');
t.touch(true,true,300,350);
assert.equal(t.update(700),'ready');
t.cancelTouch();
assert.equal(t.update(1000),'idle');
t.touch(true,true,1100,1150);
assert.equal(t.update(1500),'ready');
t.touch(false,true,1600,1650);
assert.equal(t.phase,'ready');
t.touch(false,false,1700,1750);
assert.equal(t.phase,'running');
t.touch(false,true,3900,3930);
assert.equal(t.phase,'running');
t.touch(true,true,4100,4260);
assert.equal(t.phase,'stopped');
t.touch(true,true,4200,4300);
assert.deepEqual(solves,[4200,1500,2400]);
t.touch(false,false,4300,4400);
assert.equal(t.update(4700),'idle');
console.log('Passed: early release, cancellation, two-hand start/stop, network jitter, single save.');

import {display} from './solve-time.mjs';
for(const [ms,expected] of [[null,'—'],[0,'0.00'],[59994,'59.99'],[59995,'1:00.00'],
  [60000,'1:00.00'],[65230,'1:05.23'],[120000,'2:00.00'],[129080,'2:09.08'],[3600000,'60:00.00']]){
  assert.equal(display(ms),expected);
}
console.log('Passed: minute rollover and hundredths.');
