// Coordinates in CSS space, centered on the tetrahedron, in U L R B order.
const h=Math.sqrt(6)/12, z=Math.sqrt(3)/6;
const vertices=[[0,-3*h,0],[-.5,h,z],[.5,h,z],[0,h,-2*z]];
const cycles=[[0,3,1,2],[2,1,3,0],[3,0,2,1],[1,2,0,3]];
const colors=['#f8d751','#f36677','#489bff','#2ed19a'];
export const isPyramidTurn=t=>/^[ULRBulrb]'?$/.test(t);
export function pyramidMoves(text){
 return text.split(/\s+/).filter(isPyramidTurn).map(token=>({
  token,axis:'ULRB'.indexOf(token[0].toUpperCase()),
  tip:token[0]===token[0].toLowerCase(),inverse:token.endsWith("'")
 }));
}

// Each face has nine triangles. Barycentric integer coordinates avoid drift
// and let a vertex permutation identify every sticker's destination.
const tiles=[];
for(let face=0;face<4;face++){
 const [a,b,c]=[0,1,2,3].filter(i=>i!==face);
 function point(i,j){
  const v=[0,0,0,0];
  v[a]=3-i-j;v[b]=i;v[c]=j;
  return v;
 }
 function tile(...corners){
  const center=corners[0].map((_,i)=>corners.reduce((sum,p)=>sum+p[i],0));
  tiles.push({face,corners,center});
 }
 for(let i=0;i<3;i++)for(let j=0;i+j<3;j++){
  tile(point(i,j),point(i+1,j),point(i,j+1));
  if(i+j<2)tile(point(i+1,j),point(i+1,j+1),point(i,j+1));
 }
}
const indices=new Map(tiles.map(({center},i)=>[center.join(),i]));
const affected=({center},{axis,tip})=>center[axis]>(tip?6:3);
export function pyramidState(){return tiles.map(t=>t.face)}
export function turnPyramid(state,move){
 const cycle=cycles[move.axis],before=state.slice();
 tiles.forEach((tile,i)=>{
  if(!affected(tile,move))return;
  const next=[];
  tile.center.forEach((weight,k)=>{next[move.inverse?cycle[cycle[k]]:cycle[k]]=weight});
  state[indices.get(next.join())]=before[i];
 });
}
function project(weights,points){
 return points[0].map((_,axis)=>weights.reduce((s,w,i)=>s+w*points[i][axis]/3,0));
}
function drawNet(net,state){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','-2 -2 204 178');
 const base=[[100,173.2],[150,86.6],[50,86.6]];
 const tips=[[100,0],[0,173.2],[200,173.2],[0,0]];
 tiles.forEach(({face,corners},i)=>{
  const poly=document.createElementNS(svg.namespaceURI,'polygon');
  poly.setAttribute('points',corners.map(p=>project(p,[...base,tips[face]]).join(',')).join(' '));
  poly.setAttribute('fill',colors[state[i]]);
  poly.setAttribute('stroke','#06101c');
  poly.setAttribute('stroke-width','2');
  svg.append(poly);
 });
 net.replaceChildren(svg);
}
export function buildPyramid(shape,net,final){
 drawNet(net,final);
 const slice=document.createElement('div');
 slice.className='turnSlice';
 const nodes=tiles.map(({corners})=>{
  const node=document.createElement('span');
  node.className='pyTile';
  const [a,b,c]=corners.map(p=>project(p,vertices));
  const edge=p=>p.map((x,i)=>(x-a[i])*1.42);
  const u=edge(b),v=edge(c);
  const normal=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  const matrix=[...u,0,...v,0,...normal,0,...a.map(x=>142*x),1];
  node.style.transform='matrix3d('+matrix.join(',')+')';
  return node;
 });
 shape.replaceChildren(slice,...nodes);
 return {
  draw(state){nodes.forEach((n,i)=>n.style.setProperty('--color',colors[state[i]]))},
  animate(move){
   nodes.forEach((n,i)=>{
    const parent=affected(tiles[i],move)?slice:shape;
    if(n.parentNode!==parent)parent.append(n);
   });
   const rotation=d=>'rotate3d('+vertices[move.axis].join(',')+','+d+'deg)';
   return slice.animate([{transform:rotation(0)},{transform:rotation(move.inverse?-120:120)}],
    {duration:move.tip?260:380,easing:'cubic-bezier(.35,0,.2,1)',fill:'forwards'});
  }
 };
}
