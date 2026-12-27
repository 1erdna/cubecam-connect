import {events} from './stats.mjs';
import {display} from './solve-time.mjs';
const cleanName=text=>String(text||'Guest').trim().slice(0,22)||'Guest';
const result=t=>t==='DNF'?t:display(t);
export function allowedScramble(event,text){
 if(!events.includes(event)||typeof text!=='string'||!text.trim()||text.length>500)return false;
 const pattern=event==='pyram'?/^[ULRBulrb]'?$/:/^[URFDLB]w?(2'?|')?$/;
 return text.trim().split(/\s+/).every(t=>pattern.test(t));
}
export function winner(a,b){
 if(a===b)return 0;
 return b==='DNF'||(a!=='DNF'&&a<b)?1:-1;
}
export function createArena({$,cloud,newScramble,setScramble,setEvent,reset,disconnectDevices,running=()=>false,temporary=false}){
 const invite=location.hash.match(/^#battle=([a-f0-9]{32})$/)?.[1];
 const panel=$('arenaPanel'),message=text=>$('raceState').textContent=text;
 let peer,channel,host,me,other,round=0,wins,losses,mine,theirs,ready,remoteReady,remoteRunning,
  active=false,go=false,ended=false,expiry,ownEvent,log=[],roundDone=false;
 let interrupted=false,sessionLog=[];
 const historyKey=()=>'1erdna.matches.'+cloud.id();
 const history=()=>{try{return temporary?sessionLog:cloud.matches?.()??(JSON.parse(localStorage.getItem(historyKey()))||[])}catch{return []}};
 function showHistory(){
  const rows=history();
  $('matchHistory').textContent=rows.length?'':'No completed battles yet.';
  for(const row of rows){
   const line=document.createElement('div');
   line.textContent=row.name+' · '+row.score+' · '+new Date(row.at).toLocaleDateString();
   const detail=document.createElement('small');
   detail.textContent=row.rounds.map(([a,b])=>result(a)+' / '+result(b)).join(' · ');
   line.append(document.createElement('br'),detail);
   $('matchHistory').append(line);
  }
 }
 function draw(){
  $('score').textContent=me+'  '+wins+' – '+losses+'  '+other;
  $('rivals').textContent='You · '+(mine!=null?result(mine):ready?'Ready':'Preparing')+
   '   /   '+other+' · '+(theirs!=null?result(theirs):remoteRunning?'Solving':remoteReady?'Ready':'Preparing');
  $('readyUp').hidden=ended||ready||go;
  $('readyUp').textContent=roundDone?'Next round':'Ready';
  $('roundText').textContent=ended?(wins>losses?'Match won':'Match lost'):
   roundDone?'Round '+round+' · '+(mine===theirs?'Tie':winner(mine,theirs)>0?'You win':'Opponent wins'):
   go?(mine!=null?'Waiting for opponent':'Go · start your solve'):
   ready?'Waiting for opponent':'Round '+round+' · Scramble, then ready up';
 }
 function send(msg){if(channel?.open)channel.send({...msg,round})}
 function stop(reason='Room closed.'){
  clearTimeout(expiry);
  if(active&&running()){
   // Losing the peer must not discard an in-progress local solve.
   interrupted=true;
   const lost=peer;peer=channel=null;lost?.destroy();
   return;
  }
  interrupted=false;
  const old=peer,wasActive=active;
  peer=channel=null;active=go=ended=false;round=0;
  old?.destroy();
  $('match').hidden=$('inviteBox').hidden=$('cancelRace').hidden=true;
  $('hostRace').disabled=$('joinRace').disabled=false;
  $('arenaOpen').disabled=false;
  if(wasActive){
   reset();setEvent(ownEvent);void newScramble();
   if(reason!=='Room closed.'){showHistory();if(!panel.open)panel.showModal()}
  }
  message(reason);
 }
 function begin(n,event,scramble){
  if(!active){ownEvent=$('event').value;if(ownEvent!==event)disconnectDevices();active=true;wins=losses=0;log=[]}
  clearTimeout(expiry);round=n;mine=theirs=null;roundDone=ready=remoteReady=remoteRunning=go=false;
  reset();setEvent(event);setScramble(scramble);
  panel.close();$('arenaOpen').disabled=true;$('match').hidden=false;draw();
 }
 async function hostRound(){
  const current=channel;
  await newScramble();
  if(!current?.open||current!==channel)return;
  const event=$('event').value,scramble=$('scramble').textContent;
  if(!allowedScramble(event,scramble))return stop('Could not load a scramble. Try again.');
  begin(round+1,event,scramble);send({type:'round',event,scramble});
 }
 function advance(){
  if(host&&ready&&remoteReady&&!go&&!ended){
   if(roundDone){draw();void hostRound();return}
   go=true;send({type:'go'});
  }
  draw();
 }
 function finish(){
  if(mine!=null&&theirs!=null&&!roundDone){
   const w=winner(mine,theirs);
   if(w>0)wins++;if(w<0)losses++;
   log.push([mine,theirs]);
   roundDone=true;go=ready=remoteReady=false;
   if(wins===3||losses===3){
    ended=true;
    const row={name:other,score:wins+' – '+losses,at:Date.now(),rounds:log};
    if(temporary)sessionLog.unshift(row);
    else if(!cloud.record?.(row))try{localStorage.setItem(historyKey(),JSON.stringify([row,...history()].slice(0,25)))}catch{}
   }
  }
  draw();
 }
 function receive(m){
  if(!m||ended)return;
  if(m.type==='hello'&&!other){
   other=cleanName(m.name);
   if(host)void hostRound();
   return;
  }
  if(m.type==='round'&&!host&&other&&m.round===round+1&&(!active||roundDone&&ready)&&allowedScramble(m.event,m.scramble)){
   begin(m.round,m.event,m.scramble);return;
  }
  if(!active||m.round!==round)return;
  if(m.type==='ready'&&!go&&!remoteReady){remoteReady=true;advance()}
  if(m.type==='go'&&!host&&ready&&remoteReady&&!roundDone){go=true;draw()}
  if(m.type==='running'&&go){remoteRunning=true;draw()}
  if(m.type==='result'&&go&&theirs==null&&(m.time==='DNF'||Number.isFinite(m.time)&&m.time>=0&&m.time<86400000)){
   theirs=m.time;finish();
  }
 }
 function attach(c){
  if(channel)return c.close();
  channel=c;
  c.on('open',()=>{if(c===channel)send({type:'hello',name:me})});
  c.on('data',m=>{if(c===channel)receive(m)});
  const lost=()=>{
   if(c!==channel)return;
   if(ended){channel=null;return}
   stop('Opponent disconnected. Create a new room to play again.');
  };
  c.on('close',lost);c.on('error',lost);
 }
 function connect(isHost){
  if(!window.Peer)return message('Peer service unavailable. Check your connection.');
  if(peer)return;
  me=cleanName($('alias').value);other='';host=isHost;cloud.setAlias?.(me);
  const code=host?crypto.randomUUID().replaceAll('-',''):invite;
  if(!code)return message('Open an invite link to join a room.');
  $('hostRace').disabled=$('joinRace').disabled=true;$('cancelRace').hidden=false;
  message('Connecting…');
  const p=peer=host?new Peer('lab31-'+code):new Peer();
  expiry=setTimeout(()=>{if(peer===p)stop('Room expired. Try a new invite.')},host?300000:20000);
  p.on('open',()=>{
   if(p!==peer)return;
   if(host){
    const url=new URL(location.href);url.hash='battle='+code;
    $('invite').value=url.href;$('inviteBox').hidden=false;
    message('Waiting for one opponent. Invite expires in five minutes.');
   }else attach(p.connect('lab31-'+code,{reliable:true}));
  });
  p.on('connection',c=>{if(host&&p===peer&&!channel)attach(c);else c.close()});
  p.on('error',()=>{if(p===peer&&!channel?.open)stop('Room unavailable or full. Try a new invite.')});
 }
 $('copyLink').onclick=async()=>{
  try{await navigator.clipboard.writeText($('invite').value);message('Invite copied · waiting for your opponent.')}
  catch{$('invite').select();message('Copy the selected invite link.')}
 };
 $('joinRace').hidden=!invite;
 $('arenaOpen').onclick=()=>{
  $('alias').value=cloud.name();showHistory();panel.showModal();
 };
 $('hostRace').onclick=()=>connect(true);
 $('joinRace').onclick=()=>connect(false);
 $('cancelRace').onclick=$('leaveRoom').onclick=()=>stop();
 panel.addEventListener('close',()=>{if(peer&&!active)stop()});
 $('readyUp').onclick=()=>{
  if(!active||ready||go||ended)return;
  ready=true;send({type:'ready'});advance();
 };
 if(invite){$('arenaOpen').click();message('You have a battle invite. Join to share your display name and round times with your opponent.')}
 return {
  lobby:()=>panel.open&&!peer,
  refreshAccount(){if(panel.open&&!peer){$('alias').value=cloud.name();showHistory()}},
  active:()=>active,
  tick(){if(interrupted&&!running())stop('Opponent disconnected. Your timer is back in solo mode.')},
  blocked:()=>active&&(!go||mine!=null),
  started(){if(active&&go&&mine==null)send({type:'running'})},
  finish(time){
   if(!active)return false;
   if(interrupted)return true;
   if(go&&mine==null){
    mine=time;send({type:'result',time});finish();
   }
   return true;
  }
 };
}
