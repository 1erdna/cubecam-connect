// Original cube-facelet visualization for Cube Lab. No external code or packages.
const FACE_ORDER=['U','L','F','R','B','D'];
const PALETTE={U:'#f3f8ff',D:'#f8d751',F:'#2ed19a',B:'#489bff',L:'#ffab53',R:'#f36677'};
// A clockwise turn is negative about the outward normal (Y points up).
const META={
 U:{axis:1,layer:1},D:{axis:1,layer:-1},
 R:{axis:0,layer:1},L:{axis:0,layer:-1},
 F:{axis:2,layer:1},B:{axis:2,layer:-1}
};
const isTurn=token=>/^[URFDLB](2'?|')?$/.test(token);
function parseMoves(algorithm){
 return String(algorithm).trim().split(/\s+/).filter(isTurn).map(token=>{
  const {axis,layer}=META[token[0]];
  const quarters=token.includes('2')?2:token.endsWith("'")?-1:1;
  return {token,axis,layer,turn:-layer*quarters};
 });
}
const facesPos=(face,row,col,size)=>{
 const v=i=>2*i-(size-1),last=size-1;
 switch(face){
  case 'U':return {p:[v(col),last,v(row)],n:[0,1,0]};
  case 'D':return {p:[v(col),-last,v(size-1-row)],n:[0,-1,0]};
  case 'F':return {p:[v(col),v(size-1-row),last],n:[0,0,1]};
  case 'B':return {p:[v(size-1-col),v(size-1-row),-last],n:[0,0,-1]};
  case 'R':return {p:[last,v(size-1-row),v(size-1-col)],n:[1,0,0]};
  case 'L':return {p:[-last,v(size-1-row),v(col)],n:[-1,0,0]};
 }
};
const rotate=(v,axis,dir)=>{
 const [x,y,z]=v;
 if(axis===0)return dir===1?[x,-z,y]:[x,z,-y];
 if(axis===1)return dir===1?[z,y,-x]:[-z,y,x];
 return dir===1?[-y,x,z]:[y,-x,z];
};
const key=(p,n)=>p.join(',')+'|'+n.join(',');
function solved(size){
 const stickers=[];
 for(const face of FACE_ORDER){
  for(let r=0;r<size;r++)for(let col=0;col<size;col++)stickers.push({...facesPos(face,r,col,size),color:face});
 }
 return stickers;
}
function applyMove(stickers,size,{axis,layer,turn}){
 for(const sticker of stickers){
  if(sticker.p[axis]!==layer*(size-1))continue;
  for(let k=0;k<Math.abs(turn);k++){
   sticker.p=rotate(sticker.p,axis,Math.sign(turn));
   sticker.n=rotate(sticker.n,axis,Math.sign(turn));
  }
 }
}
export function cubeState(size=3,algorithm=''){
 const stickers=solved(size);
 for(const move of parseMoves(algorithm))applyMove(stickers,size,move);
 return faceColors(stickers,size);
}
function faceColors(stickers,size){
 const byKey=new Map(stickers.map(s=>[key(s.p,s.n),s.color]));
 const result={};
 for(const face of FACE_ORDER){
  result[face]=[];
  for(let r=0;r<size;r++)for(let col=0;col<size;col++){
   const {p,n}=facesPos(face,r,col,size);
   result[face].push(byKey.get(key(p,n))||'?');
  }
 }
 return result;
}
function faceNode(name,colors,size){
 const face=document.createElement('div');
 face.className='cubeFace cubeFace-'+name;
 face.style.setProperty('--grid-size',String(size));
 face.setAttribute('aria-label',name+' face');
 for(const value of colors){
  const sticker=document.createElement('span');
  sticker.className='cubeSticker';
  sticker.style.backgroundColor=PALETTE[value]||'#1b2738';
  face.appendChild(sticker);
 }
 return face;
}
// Each tile sits in its own face's local coordinates. Only tiles in the
// moving slice share the animated parent, leaving the orbit angle independent.
const orientation={U:'rotateX(90deg)',D:'rotateX(-90deg)',R:'rotateY(90deg)',
 L:'rotateY(-90deg)',B:'rotateY(180deg)',F:'rotateY(0deg)'};
function buildCube(shape,size){
 const slice=document.createElement('div');
 slice.className='turnSlice';
 const tiles=solved(size).map(({p,color:face},index)=>{
  const node=document.createElement('span');
  node.className='turnTile';
  const i=index%(size*size);
  const x=i%size-(size-1)/2,y=Math.floor(i/size)-(size-1)/2;
  node.style.transform=orientation[face]+' translate3d('+x*100+'%,'+y*100+'%,calc(var(--cube-size)/2))';
  return {node,p,face,i};
 });
 shape.style.setProperty('--pitch','calc(var(--cube-size) / '+size+')');
 shape.replaceChildren(slice,...tiles.map(t=>t.node));
 function draw(colors){
  for(const {node,face,i} of tiles)node.style.backgroundColor=PALETTE[colors[face][i]];
 }
 function animate({axis,layer,turn,token}){
  for(const {p,node} of tiles){
   const parent=p[axis]===layer*(size-1)?slice:shape;
   if(node.parentNode!==parent)parent.append(node);
  }
  // Cap both sides of the cut so no light shows through mid-turn.
  const cap=orientation[token[0]]+' translateZ(calc(var(--cube-size)/2 - var(--pitch)))';
  shape.style.setProperty('--cut',cap);
  // Reflecting world Y into downward CSS Y reverses X and Z rotations.
  const degrees=90*turn*(axis===1?1:-1);
  const rotateBy=a=>'rotate'+'XYZ'[axis]+'('+a+'deg)';
  return slice.animate([{transform:rotateBy(0)},{transform:rotateBy(degrees)}],
   {duration:Math.abs(turn)===2?420:300,easing:'cubic-bezier(.35,0,.2,1)',fill:'forwards'});
 }
 return {draw,animate};
}

const preview=globalThis.document?.getElementById('scramblePreview');
if(preview){
 const byId=id=>document.getElementById(id);
 const net=byId('scrambleNet'),shape=byId('scramble3D'),mode=byId('scrambleViewMode');
 const controls=byId('turnControls'),label=byId('moveLabel'),button=byId('playTurns');
 const source=byId('scramble'),laptop=byId('laptop');
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const speed=byId('turnSpeed');
 const speedKey='cubeLab.turnSpeed';
 try{
  const saved=localStorage.getItem(speedKey);
  if([...speed.options].some(option=>option.value===saved))speed.value=saved;
 }catch{}
 speed.addEventListener('change',()=>{
  if(motion)motion.updatePlaybackRate(Number(speed.value));
  try{localStorage.setItem(speedKey,speed.value)}catch{}
 });
 let size,moves,finalFaces,cube,motion,active;
 function mark(node){
  active?.removeAttribute('aria-current');
  active=node;
  active?.setAttribute('aria-current','step');
 }
 function wrapMoves(text){
  // Keep whitespace and plain text intact for copying and recording.
  const nodes=text.split(/(\s+)/).map(token=>{
   if(!isTurn(token))return token;
   const span=document.createElement('span');
   span.textContent=token;
   return span;
  });
  source.replaceChildren(...nodes);
  // Ignore our own markup change, but observe the next scramble.
  observer.takeRecords();
 }
 function finish(){
  motion?.cancel();
  motion=null;
  mark(null);
  cube.draw(finalFaces);
  label.textContent=moves.length+' moves';
  button.textContent='Replay';
 }
 async function play(){
  finish();
  const threeD=mode.value==='3d';
  net.classList.toggle('hidden',threeD);
  shape.parentElement.classList.toggle('hidden',!threeD);
  controls.hidden=!threeD || !moves.length || reduced.matches || !shape.animate;
  if(controls.hidden || laptop.classList.contains('inSolve'))return;
  button.textContent='Skip';
  const stickers=solved(size);
  for(const [i,move] of moves.entries()){
   cube.draw(faceColors(stickers,size));
   label.textContent=(i+1)+' / '+moves.length+'  ·  '+move.token;
   mark(source.children[i]);
   const step=motion=cube.animate(move);
   step.playbackRate=Number(speed.value);
   try{await step.finished}catch(error){
    if(error.name==='AbortError')return;
    throw error;
   }
   if(step!==motion)return;
   step.cancel();
   applyMove(stickers,size,move);
  }
  finish();
 }
 function paint(){
  motion?.cancel();
  size=byId('event').value==='222'?2:3;
  moves=parseMoves(source.textContent);
  finalFaces=cubeState(size,source.textContent);
  if(moves.length)wrapMoves(source.textContent);
  net.replaceChildren(...FACE_ORDER.map(n=>faceNode(n,finalFaces[n],size)));
  cube=buildCube(shape,size);
  play();
 }
 button.addEventListener('click',()=>motion?finish():play());
 mode.addEventListener('change',play);
 reduced.addEventListener('change',play);
 new MutationObserver(()=>{
  if(motion && laptop.classList.contains('inSolve'))finish();
 }).observe(laptop,{attributes:true,attributeFilter:['class']});
 const observer=new MutationObserver(paint);
 observer.observe(source,{childList:true,characterData:true,subtree:true});
 paint();
}
