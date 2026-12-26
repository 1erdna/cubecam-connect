import assert from 'node:assert/strict';
import {cubeState} from './cube-preview.js';

// Each clockwise turn brings a strip from the source to the destination.
const transfers={R:'FU',L:'FD',U:'FL',D:'FR',F:'UR',B:'UL'};
for(const size of [2,3,4,5]){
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
console.log('Passed: all face directions, inverses, double turns and cycle on 2×2 through 5×5.');

import {mirrorAfter} from './cube-preview.js';
import {pyramidMoves,pyramidState,turnPyramid} from './pyraminx.mjs';
for(const size of [4,5]){
 for(const [face,[from,to]] of Object.entries(transfers)){
  const state=cubeState(size,face+'w');
  assert.equal(state[to].filter(v=>v===from).length,2*size);
  assert.deepEqual(cubeState(size,face+'w '+face+"w'"),cubeState(size));
  assert.deepEqual(cubeState(size,face+'w2'),cubeState(size,face+'w '+face+'w'));
 }
}
const solvedMirror=mirrorAfter('');
assert.notDeepEqual(mirrorAfter('U R F2'),solvedMirror);
const normalize=state=>JSON.parse(JSON.stringify(state)); // normalize signed zeros
assert.deepEqual(normalize(mirrorAfter("U R F2 F2 R' U'")),normalize(solvedMirror));
const start=pyramidState();
for(const token of 'ULRBulrb'){
 const state=start.slice();
 const [move,inverse]=pyramidMoves(token+' '+token+"'");
 turnPyramid(state,move);
 assert.equal(state.filter((v,i)=>v!==start[i]).length,move.tip?3:12);
 turnPyramid(state,inverse);
 assert.deepEqual(state,start);
 for(let i=0;i<3;i++)turnPyramid(state,move);
 assert.deepEqual(state,start);
}
console.log('Passed: wide turns, mirror blocks, Pyraminx layers and tips.');
