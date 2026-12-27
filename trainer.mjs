import {cases} from './cases.mjs';
import {inverse,cross} from './cross.mjs';
import {cubeState,parseMoves,buildCube} from './cube-preview.js?v=lab23';

const $=id=>document.getElementById(id);
const dialog=$('trainer'),shape=$('demo'),cube=buildCube(shape,3),orbit=$('orbit');
const pick=xs=>xs[Math.floor(Math.random()*xs.length)];
const goals={
 cross:'Solve the white cross on the bottom. Match all four side centers.',
 f2l:'Pair the white, green and red corner with its edge in the front right slot.',
 oll:'Orient the entire top face yellow. Side colors can remain mixed.',
 pll:'Permute the last layer to line up all four sides.'
};
const memoryKey='cubeLab.cfop.v1';
let stats={};
try{stats=JSON.parse(localStorage.getItem(memoryKey))||{}}catch{}
let stage,id,setup,moves,index,animation,quizStart,trialStart,clock,quizPool;
const keys=()=>Object.keys(cases[stage]||{});
const key=()=>stage+':'+id;
const info=()=>stats[key()]??={hits:0,total:0,misses:0};
const seconds=ms=>(ms/1000).toFixed(2)+' s';
function progress(){
 const s=info();
 $('practiceStats').textContent=(stage==='cross'?'Cross practice':s.hits+' / '+s.total+' recognized')+
  (s.best?'  ·  Best execution '+seconds(s.best):'')+'  ·  Drag to rotate';
 $('repeatWeak').disabled=!keys().some(k=>stats[stage+':'+k]?.misses);
}
function save(){
 try{localStorage.setItem(memoryKey,JSON.stringify(stats))}catch{}
 progress();
}
let pitch,yaw,drag;
function orient(){
 shape.style.transform='rotateX('+pitch+'deg) rotateY('+yaw+'deg)';
}
function home(){
 pitch=stage==='cross'?28:-30;yaw=-32;orient();
}
$('homeView').onclick=home;
orbit.onpointerdown=e=>{
 if(e.target.closest('button'))return;
 orbit.setPointerCapture(e.pointerId);drag=e;
};
orbit.onpointermove=e=>{
 if(drag?.pointerId!==e.pointerId)return;
 yaw+=(e.clientX-drag.clientX)*.7;pitch-=(e.clientY-drag.clientY)*.7;drag=e;orient();
};
orbit.onlostpointercapture=()=>drag=null;
orbit.onkeydown=e=>{
 if(!e.key.startsWith('Arrow'))return;
 e.preventDefault();
 yaw+=e.key==='ArrowRight'?15:e.key==='ArrowLeft'?-15:0;
 pitch+=e.key==='ArrowDown'?-15:e.key==='ArrowUp'?15:0;orient();
};
function draw(){
 const faces=cubeState(3,setup+' '+moves.slice(0,index).map(m=>m.token).join(' '));
 // White down, green front. Swap the opposite color pairs together.
 for(const f in faces)faces[f]=faces[f].map(c=>({U:'D',D:'U',R:'L',L:'R'}[c]||c));
 cube.draw(faces);
 [...$('algorithm').children].forEach((n,i)=>n.classList.toggle('activeMove',i===index));
 $('previousStep').disabled=!index;
 $('nextStep').disabled=index===moves.length;
 $('stepCount').textContent=index+' / '+moves.length+' moves'+(stage==='cross'?' · optimal in face turns':'');
 $('playDemo').textContent=animation?'Pause':index===moves.length?'Replay':'Play';
}
function pause(){
 animation?.cancel();animation=null;draw();
}
async function play(){
 if(animation)return pause();
 if(index===moves.length)index=0;
 draw();
 while(index<moves.length){
  const a=animation=cube.animate(moves[index]);
  a.playbackRate=Number($('demoRate').value);
  $('playDemo').textContent='Pause';
  try{await a.finished}catch{return}
  if(animation!==a)return;
  a.cancel();animation=null;index++;draw();
 }
}
$('playDemo').onclick=play;
$('demoRate').onchange=()=>animation?.updatePlaybackRate(Number($('demoRate').value));
$('previousStep').onclick=()=>{pause();index=Math.max(0,index-1);draw()};
$('nextStep').onclick=()=>{pause();index=Math.min(moves.length,index+1);draw()};
function crossScramble(){
 const current=$('scramble').textContent.trim();
 if(id==='current'&&$('event').value==='333'&&/^([URFDLB][2']?\s*)+$/.test(current))return current;
 const seq=[];
 while(seq.length<20){
  const f=pick([...'URFDLB']);
  if(f!==seq.at(-1)?.[0])seq.push(f+pick(['',"'",'2']));
 }
 return seq.join(' ');
}
function load(next,quiz=false){
 animation?.cancel();animation=null;index=0;id=next;
 $('feedback').textContent='';
 $('caseList').value=id;
 $('caseList').hidden=$('study').hidden=quiz;
 $('recognize').hidden=$('repeatWeak').hidden=quiz||stage==='cross';
 $('answers').hidden=!quiz;
 $('shuffleCase').textContent=quiz?'Reveal answer':stage==='cross'?'New cross':'Next case';
 $('setupDetails').open=stage==='cross';
 $('objective').textContent=goals[stage];
 let solution;
 if(stage==='cross'){
  setup=crossScramble();
  solution=cross(setup);
  if(!solution)$('feedback').textContent='Cross already solved. Try another scramble.';
 }else{
  solution=cases[stage][id];
  setup=inverse(solution);
 }
 moves=parseMoves(solution);
 $('setupAlg').textContent=setup;
 $('algorithm').replaceChildren(...moves.map((m,i)=>{
  const n=document.createElement('button');
  n.textContent=m.token;n.title='Show position before move '+(i+1);
  n.onclick=()=>{pause();index=i;draw()};
  return n;
 }));
 $('playDemo').disabled=!moves.length;
 quizStart=null;
 $('timeDrill').disabled=quiz;
 home();draw();progress();
 if(quiz){
  $('practiceStats').textContent='Choose the case shown. Drag to see the other faces.';
  const choices=new Set([id]);
  while(choices.size<4)choices.add(pick(keys()));
  $('answers').replaceChildren(...[...choices].sort(()=>Math.random()-.5).map(k=>{
   const b=document.createElement('button');b.textContent=stage.toUpperCase()+' '+k;
   b.onclick=()=>answer(k);return b;
  }));
  quizStart=performance.now();
 }
}
function choose(group){
 stage=group;
 const isCross=stage==='cross';
 for(const b of $('stages').children)b.setAttribute('aria-pressed',String(b.dataset.stage===stage));
 $('recognize').hidden=$('repeatWeak').hidden=isCross;
 const useCurrent=isCross&&$('event').value==='333'&&/^([URFDLB][2']?\s*)+$/.test($('scramble').textContent.trim());
 $('caseList').replaceChildren(...(isCross?[...(useCurrent?['current']:[]),'random']:keys()).map(k=>
  new Option(isCross?(k==='current'?'Current scramble':'Random cross'):stage.toUpperCase()+' '+k,k)));
 load($('caseList').value);
}
function quiz(weak=false){
 quizPool=keys().filter(k=>!weak||stats[stage+':'+k]?.misses);
 if(!weak&&quizPool.length>1)quizPool=quizPool.filter(k=>k!==id);
 if(!quizPool.length)return;
 const pool=quizPool.flatMap(k=>Array(1+Math.min(4,stats[stage+':'+k]?.misses||0)).fill(k));
 load(pick(pool),true);
}
function answer(k){
 const elapsed=performance.now()-quizStart,correct=k===id,s=info();
 s.total++;if(correct)s.hits++;
 s.misses=Math.max(0,s.misses+(correct?-1:2));
 save();load(id);
 $('feedback').textContent=(correct?'Correct':'Answer: '+stage.toUpperCase()+' '+id)+' · '+seconds(elapsed);
}
function timing(){
 const button=$('timeDrill');
 if(trialStart!=null){
  const elapsed=performance.now()-trialStart;
  trialStart=null;clearInterval(clock);
  for(const n of [$('stages'),$('caseList'),$('shuffleCase'),$('study'),$('recognize'),$('repeatWeak')])n.inert=false;
  const s=info();s.best=Math.min(s.best??Infinity,elapsed);
  $('feedback').textContent='Execution · '+seconds(elapsed);button.textContent='Time execution';save();return;
 }
 if(quizStart!=null)return;
 pause();index=0;draw();
 for(const n of [$('stages'),$('caseList'),$('shuffleCase'),$('study'),$('recognize'),$('repeatWeak')])n.inert=true;
 button.textContent='Stop';
 trialStart=performance.now();
 clock=setInterval(()=>$('feedback').textContent=seconds(performance.now()-trialStart),40);
}
$('timeDrill').onclick=timing;
dialog.addEventListener('keydown',e=>{
 if(e.code==='Space'&&trialStart!=null){e.preventDefault();if(!e.repeat)timing()}
});
$('caseList').onchange=()=>load($('caseList').value);
$('shuffleCase').onclick=()=>{
 if(quizStart!=null)return answer(null);
 load(stage==='cross'?'random':pick(keys().filter(k=>k!==id)));
};
$('recognize').onclick=()=>quiz();
$('repeatWeak').onclick=()=>quiz(true);
for(const b of $('stages').children)b.onclick=()=>choose(b.dataset.stage);
$('trainOpen').onclick=()=>{
 choose(stage||'cross');dialog.showModal();
};
dialog.onclose=()=>{
 animation?.cancel();animation=null;
 clearInterval(clock);trialStart=null;
 for(const n of [$('stages'),$('caseList'),$('shuffleCase'),$('study'),$('recognize'),$('repeatWeak')])n.inert=false;
 $('timeDrill').textContent='Time execution';$('trainOpen').blur();
};
