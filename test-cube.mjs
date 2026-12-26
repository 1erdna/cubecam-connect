import assert from 'node:assert/strict';
import {cubeState} from './cube-preview.js';

// Each clockwise turn brings a strip from the source to the destination.
const transfers={R:'FU',L:'FD',U:'FL',D:'FR',F:'UR',B:'UL'};
for(const size of [2,3]){
 const solved=cubeState(size);
 const sequence="R U R' U'";
 for(const [face,[from,to]] of Object.entries(transfers)){
  const state=cubeState(size,face);
  assert.equal(state[to].filter(color=>color===from).length,size,face);
  assert.deepEqual(cubeState(size,face+" "+face+"'"),solved);
  assert.deepEqual(cubeState(size,face+'2'),cubeState(size,face+' '+face));
  assert.deepEqual(cubeState(size,face+"2'"),cubeState(size,face+'2'));
 }
 assert.notDeepEqual(cubeState(size,sequence),solved);
 assert.deepEqual(cubeState(size,(sequence+' ').repeat(6)),solved);
}
console.log('Passed: all face directions, inverses, double turns and cycle on both sizes.');
