import {isPyramidTurn,pyramidMoves,pyramidState,turnPyramid,buildPyramid} from './pyraminx.mjs?v=1';
// Original cube-facelet visualization for Cube Lab. No external code or packages.
const FACE_ORDER=['U','L','F','R','B','D'];
const PALETTE={U:'#f3f8ff',D:'#f8d751',F:'#2ed19a',B:'#489bff',L:'#ffab53',R:'#f36677'};
// A clockwise turn is negative about the outward normal (Y points up).
const META={
 U:{axis:1,layer:1},D:{axis:1,layer:-1},
 R:{axis:0,layer:1},L:{axis:0,layer:-1},
 F:{axis:2,layer:1},B:{axis:2,layer:-1}
};
const isTurn=token=>/^[URFDLB]w?(2'?|')?$/.test(token);
export function parseMoves(algorithm){
 return String(algorithm).trim().split(/\s+/).filter(isTurn).map(token=>{
  const {axis,layer}=META[token[0]];
  const quarters=token.includes('2')?2:token.endsWith("'")?-1:1;
  return {token,axis,layer,width:token.includes('w')?2:1,turn:-layer*quarters};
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
export function solved(size){
 const stickers=[];
 for(const face of FACE_ORDER){
  for(let r=0;r<size;r++)for(let col=0;col<size;col++)stickers.push({...facesPos(face,r,col,size),color:face});
 }
 return stickers;
}
function inSlice(p,size,{axis,layer,width}){
 return p[axis]*layer>=size-1-2*(width-1);
}
export function applyMove(stickers,size,move){
 const {axis,turn}=move;
 for(const sticker of stickers){
  if(!inSlice(sticker.p,size,move))continue;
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
export function faceColors(stickers,size){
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
export function buildCube(shape,size){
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
 function animate(move){
  const {width,token}=move;
  for(const {p,node} of tiles){
   const parent=inSlice(p,size,move)?slice:shape;
   if(node.parentNode!==parent)parent.append(node);
  }
  // Cap both sides of the cut so no light shows through mid-turn.
  const cap=orientation[token[0]]+' translateZ(calc(var(--cube-size)/2 - '+width+' * var(--pitch)))';
  shape.style.setProperty('--cut',cap);
  return rotateSlice(slice,move);
 }
 return {draw,animate};
}

function rotateSlice(slice,{axis,turn}){
  // Reflecting world Y into downward CSS Y reverses X and Z rotations.
  const degrees=90*turn*(axis===1?1:-1);
  const rotateBy=a=>'rotate'+'XYZ'[axis]+'('+a+'deg)';
  return slice.animate([{transform:rotateBy(0)},{transform:rotateBy(degrees)}],
   {duration:Math.abs(turn)===2?420:300,easing:'cubic-bezier(.35,0,.2,1)',fill:'forwards'});
}

// Six different distances from the core to the outside of the mirror blocks.
// Rotate both the offset and the dimensions of each block with the layer.
export function mirrorState(){
 const widths=[[12,25,38],[33,25,17],[21,25,29]];
 const blocks=[];
 for(let x=-1;x<=1;x++)for(let y=-1;y<=1;y++)for(let z=-1;z<=1;z++){
  if(!x&&!y&&!z)continue;
  const p=[x,y,z].map(k=>k*2);
  const dims=p.map((k,i)=>widths[i][1+k/2]);
  const center=p.map((k,i)=>Math.sign(k)*(25+dims[i])/2);
  blocks.push({p,dims,center});
 }
 return blocks;
}
function turnMirror(blocks,move){
 const {axis,turn}=move;
 for(const block of blocks){
  if(!inSlice(block.p,3,move))continue;
  for(let i=0;i<Math.abs(turn);i++){
   block.p=rotate(block.p,axis,Math.sign(turn));
   block.center=rotate(block.center,axis,Math.sign(turn));
   block.dims=rotate(block.dims,axis,1).map(Math.abs);
  }
 }
}
function buildMirror(shape){
 const slice=document.createElement('div');
 slice.className='turnSlice';
 const panels=mirrorState().map(()=>FACE_ORDER.map(face=>{
  const node=document.createElement('span');
  node.className='mirrorTile';
  return node;
 }));
 shape.replaceChildren(slice,...panels.flat());
 let current;
 return {
  draw(blocks){
   current=blocks;
   blocks.forEach(({p,dims,center},i)=>FACE_ORDER.forEach((face,j)=>{
    const {axis,layer}=META[face],node=panels[i][j];
    const w=dims[axis===0?2:0],height=dims[axis===1?2:1];
    const [x,y,z]=center;
    node.classList.toggle('silver',p[axis]===2*layer);
    node.style.width=w+'px';
    node.style.height=height+'px';
    node.style.transform='translate(-50%,-50%) translate3d('+x+'px,'+(-y)+'px,'+z+'px) '+
     orientation[face]+' translateZ('+dims[axis]/2+'px)';
   }));
  },
  animate(move){
   current.forEach(({p},i)=>{
    const parent=inSlice(p,3,move)?slice:shape;
    for(const node of panels[i])if(node.parentNode!==parent)parent.append(node);
   });
   return rotateSlice(slice,move);
  }
 };
}
export function mirrorAfter(moves){
 const blocks=mirrorState();
 for(const move of parseMoves(moves))turnMirror(blocks,move);
 return blocks;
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
 let size,moves,finalFaces,cube,motion,active,pyramid,mirror;
 function mark(node){
  active?.removeAttribute('aria-current');
  active=node;
  active?.setAttribute('aria-current','step');
 }
 function wrapMoves(text){
  // Keep whitespace and plain text intact for copying and recording.
  const nodes=text.split(/(\s+)/).map(token=>{
   if(!(pyramid?isPyramidTurn:isTurn)(token))return token;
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
  byId('mirrorNote').hidden=threeD || !mirror;
  shape.parentElement.classList.toggle('hidden',!threeD);
  controls.hidden=!threeD || !moves.length || reduced.matches || !shape.animate;
  if(controls.hidden || laptop.classList.contains('inSolve'))return;
  button.textContent='Skip';
  const stickers=pyramid?pyramidState():mirror?mirrorState():solved(size);
  for(const [i,move] of moves.entries()){
   cube.draw(pyramid||mirror?stickers:faceColors(stickers,size));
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
   if(pyramid)turnPyramid(stickers,move);
   else if(mirror)turnMirror(stickers,move);
   else applyMove(stickers,size,move);
  }
  finish();
 }
 function paint(){
  motion?.cancel();
  const event=byId('event').value,text=source.textContent;
  pyramid=event==='pyram';
  mirror=event==='mirror';
  size=Number(event[0])||3;
  shape.classList.toggle('special',pyramid||mirror);
  shape.classList.toggle('large',size>3);
  net.classList.toggle('large',size>3);
  net.classList.toggle('pyramid',pyramid);
  const puzzle=byId('event').selectedOptions[0].textContent;
  shape.setAttribute('aria-label',puzzle+' scramble');
  shape.parentElement.setAttribute('aria-label',puzzle+'. Drag or use arrow keys to rotate. Press R to reset.');
  moves=pyramid?pyramidMoves(text):parseMoves(text);
  if(moves.length)wrapMoves(text);
  if(pyramid){
   finalFaces=pyramidState();
   for(const move of moves)turnPyramid(finalFaces,move);
   cube=buildPyramid(shape,net,finalFaces);
  }else{
   const faces=cubeState(size,text);
   net.replaceChildren(...FACE_ORDER.map(n=>faceNode(n,faces[n],size)));
   finalFaces=mirror?mirrorAfter(text):faces;
   cube=mirror?buildMirror(shape):buildCube(shape,size);
  }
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
