import {solved,parseMoves,applyMove} from './cube-preview.js?v=lab23';
export const inverse=alg=>alg.trim().split(/\s+/).filter(Boolean).reverse().map(t=>t.endsWith('2')?t:t.endsWith("'")?t.slice(0,-1):t+"'").join(' ');
const turns=[...'URFDLB'].flatMap(f=>[f,f+"'",f+'2']);
const edges=solved(3).filter(s=>s.p.filter(x=>x===0).length===1);
const index=s=>edges.findIndex(e=>e.p.join()===s.p.join()&&e.n.join()===s.n.join());
const transitions=turns.map(t=>{
 const next=structuredClone(edges);
 applyMove(next,3,parseMoves(t)[0]);
 return next.map(index);
});
const home=edges.filter(e=>e.color==='D').reduce((v,e)=>v*24+index(e),0);
function step(v,t){
 const m=transitions[t];
 return m[v%24]+24*m[Math.floor(v/24)%24]+576*m[Math.floor(v/576)%24]+13824*m[Math.floor(v/13824)];
}
// Breadth-first in the four oriented edge positions, counting a half turn as one.
let back;
function build(){
 back=new Int8Array(24**4).fill(-1);
 const queue=new Uint32Array(back.length);
 queue[0]=home;back[home]=-2;
 let end=1;
 for(let i=0;i<end;i++)for(let t=0;t<18;t++){
  const next=step(queue[i],t);
  if(back[next]!==-1)continue;
  back[next]=t%3===2?t:t%3===1?t-1:t+1;
  queue[end++]=next;
 }
}
export function cross(alg){
 if(!back)build();
 let v=home;
 for(const token of alg.trim().split(/\s+/).filter(Boolean)){
  const t=turns.indexOf(token);
  if(t<0)throw Error('Unsupported cross move');
  v=step(v,t);
 }
 const result=[];
 while(v!==home){const t=back[v];result.push(turns[t]);v=step(v,t)}
 return result.join(' ');
}
