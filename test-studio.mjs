import assert from 'node:assert/strict';
import {cases} from './cases.mjs';
import {cross,inverse} from './cross.mjs';
import {cubeState,parseMoves} from './cube-preview.js?v=lab23';
import {ordered,splits} from './analysis.mjs';
const solved=cubeState();
for(const [group,expected] of Object.entries({f2l:41,oll:57,pll:21})){
 const signatures=new Set();
 for(const [id,alg] of Object.entries(cases[group])){
  assert.equal(parseMoves(alg).length,alg.split(' ').length);
  const setup=inverse(alg);
  const state=cubeState(3,setup);
  assert.deepEqual(cubeState(3,setup+' '+alg),solved);
  for(const [face,arr] of Object.entries(state))arr.forEach((v,i)=>{
   if(group==='f2l'&&['D2','R3','R6','F5','F8'].includes(face+i))return;
   if(face==='U'&&group!=='pll'||face!=='D'&&face!=='U'&&i<3)return;
   assert.equal(v,face,group+' '+id);
  });
  const variants=['',' U',' U2'," U'"].map(u=>{
   const c=cubeState(3,setup+u);
   if(group==='oll')return Object.values(c).flat().map(x=>x==='U'?1:0).join('');
   if(group==='pll'){
    const sides=[...'RFLB'].flatMap(f=>c[f].slice(0,3));
    return sides.map(v=>sides.indexOf(v)).join(',');
   }
   const positions=['U8R0F2','U6F0L2','U0L0B2','U2B0R2','D2F8R6','U5R1','U7F1','U3L1','U1B1','F5R3'];
   return positions.map(p=>{
    const colors=p.match(/../g).map(([f,i])=>c[f][i]).join('');
    return ['DFR','FR'].includes([...colors].sort().join(''))?colors:'-';
   }).join('/');
  });
  signatures.add(variants.sort()[0]);
 }
 assert.equal(signatures.size,expected);
 console.log(group,expected,'distinct cases, setup and solve verified');
}
for(const scramble of ['','D','F2',"R2 U F' L2 R U D2 B","F U2 R2 D2 L F R' B2 L D"]){
 const solution=cross(scramble);
 const c=cubeState(3,scramble+' '+solution);
 for(const i of [1,3,5,7])assert.equal(c.D[i],'D');
 for(const f of 'FRBL')assert.equal(c[f][7],f);
}
assert.equal(cross('R'),"R'");
assert.equal(cross("U2"),'');
assert.deepEqual(splits([200,3200,9900,11800,15000]),[null,3000,6700,1900,3200]);
assert.ok(!ordered([0,null,400,300,null]));
assert.ok(ordered([0,1,null,3,4]));
console.log('Cross and split checks passed');
