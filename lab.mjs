import {changes,merge} from './cloud.mjs?v=lab32';
import {display} from './solve-time.mjs';
import {emptyLab,validRow,value,summary,average,personal,trend,readBackup} from './stats.mjs';
const fmt=t=>t===Infinity?'DNF':display(t);
const date=at=>new Date(at).toLocaleDateString(undefined,{month:'short',day:'numeric',year:'numeric'});
const guestKey='cubeLab.practice.v21';
export function createLab(doc,reset,temporary=false){
 // Temporary practice keeps times and sessions out of regular account data.
 const memory=new Map();
 const storage=temporary?{getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v)}:{
  getItem:k=>globalThis.localStorage.getItem(k),setItem:(k,v)=>globalThis.localStorage.setItem(k,v)
 };
 const $=id=>doc.getElementById(id),el=tag=>doc.createElement(tag);
 const event=()=>$('event').value;
 let key=guestKey,guestData,notifySync=()=>{};
 let data=emptyLab(),snapshot=null,undo=null,noticeTimer,points=[],selected,blocked=false;
 const warn=message=>{$('saveWarning').hidden=false;$('saveWarning').textContent=message};
 try{
  snapshot=storage.getItem(key);
  if(snapshot!==null){
   const saved=JSON.parse(snapshot);
   if(saved.version!==21||!saved.rows.every(validRow)||!Array.isArray(saved.sessions))throw Error();
   data=saved;
  }else{
   const old=JSON.parse(storage.getItem('cubecam-connect-solves-v1')||'[]');
   data.rows=old.filter(validRow);
  }
 }catch{blocked=true;warn('Storage unavailable. Export a backup before closing.')}
 // Apply just this tab's edits on top of the most recent browser snapshot.
 // Never diff a stale tab against another tab's cloud checkpoint.
 const initial=structuredClone(data);
 function refresh(){
  if(blocked)throw Error('Storage unavailable');
  const stored=storage.getItem(key);
  if(stored===snapshot)return false;
  if(stored===null)throw Error('Storage cleared elsewhere');
  const other=JSON.parse(stored);
  if(other.version!==21||!other.rows.every(validRow)||!Array.isArray(other.sessions))throw Error('Invalid history');
  const base=snapshot?JSON.parse(snapshot):key===guestKey?initial:emptyLab();
  const patch=changes(base,data);
  data=merge([changes(emptyLab(),other),patch],data.selected);
  snapshot=stored;undo=null;
  return true;
 }
 function save(){
  if(blocked)return;
  try{
   refresh();
   const next=JSON.stringify(data);
   storage.setItem(key,next);snapshot=next;
   $('saveWarning').hidden=true;notifySync();
  }catch{warn('Could not save changes. Export a backup before closing.')}
 }
 const active=()=>data.selected[event()]||'main';
 const all=()=>data.rows.filter(r=>r.event===event());
 const current=()=>all().filter(r=>(r.session||'main')===active());
 const sessions=()=>[{name:data.defaults?.[event()]||'Practice',id:'main'},...data.sessions.filter(s=>s.event===event())];
 const name=()=>sessions().find(s=>s.id===active())?.name||'Practice';
 const goal=()=>data.goals[event()];
 function notify(text){
  clearTimeout(noticeTimer);
  $('notice').textContent=text;$('notice').hidden=false;
  noticeTimer=setTimeout(()=>$('notice').hidden=true,3500);
 }
 function render(){
  const rows=current(),s=summary(rows);
  $('session').replaceChildren(...sessions().map(item=>{
   const o=el('option');o.value=item.id;o.textContent=item.name;return o;
  }));
  $('session').value=active();
  $('inspection').setAttribute('aria-pressed',String(data.inspect));
  $('undoEdit').hidden=!undo;
  $('clearHistory').disabled=!rows.length;
  $('solveCount').textContent=String(rows.length);
  $('pb').textContent=fmt(s.best);$('mean').textContent=fmt(s.avg);
  for(const n of [5,12])$('ao'+n).textContent=fmt(average(s.times,n));
  const list=$('history');list.replaceChildren();
  if(!rows.length){const li=el('li');li.textContent='No solves yet';list.append(li)}
  let offset=0;
  function more(){
   for(const r of rows.slice(offset,offset+50)){
    const li=el('li'),button=el('button'),time=el('span'),number=rows.length-offset++;
    button.textContent='#'+number;
    button.title=r.scramble||'Edit solve';
    time.textContent=fmt(value(r))+(r.penalty==='+2'?' +2':'');
    button.append(time);
    button.addEventListener('click',()=>edit(r,number));
    li.append(button);list.append(li);
   }
   if(offset<rows.length){
    const b=el('button');b.textContent='Show older solves';
    b.onclick=()=>{b.remove();more()};list.append(b);
   }
  }
  more();
 }
 function update(){save();render()}
 function changeSession(id){
  data.selected[event()]=id;undo=null;reset();update();
 }
 function add(r){
  const prior=summary(all()).best;
  r.session=active();r.uid??=crypto.randomUUID();
  data.rows.unshift(r);update();$('history').scrollTop=0;
  if(r.penalty)notify(r.penalty==='DNF'?'Inspection · DNF':'Inspection +2 · '+fmt(value(r)));
  else if(prior!==null&&value(r)<prior)notify('✦  Personal best  ·  '+fmt(value(r)));
  else if(value(r)<goal())notify('Goal reached  ·  '+fmt(value(r)));
 }
 function edit(r,n){
  selected=r;
  $('editHeading').textContent='Solve #'+n;
  $('result').textContent=fmt(value(r));
  $('rawTime').textContent=date(r.at)+' · Raw time '+display(r.ms);
  $('solveMoves').textContent=(r.scramble||'')+(r.moves?' · Solution ('+r.moves.split(' ').length+' turns) '+r.moves:'');
  for(const [id,p] of [['clean',''],['plus','+2'],['dnf','DNF']])$(id).setAttribute('aria-pressed',String((r.penalty||'')===p));
  $('editDialog').showModal();
 }
 function remove(rows,commit=true){
  const removed=new Set(rows);
  data.rows=data.rows.filter(r=>!removed.has(r));
  undo=()=>{data.rows.push(...rows);data.rows.sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))};
  reset();if(commit)update();
 }
 for(const [id,p] of [['clean',''],['plus','+2'],['dnf','DNF']])$(id).onclick=()=>{
  const r=selected,old=r.penalty;
  undo=()=>r.penalty=old;
  r.penalty=p;$('editDialog').close();update();
 };
 $('deleteSolve').onclick=()=>{$('editDialog').close();remove([selected])};
 $('undoEdit').onclick=()=>{undo();undo=null;update()};
 $('clearHistory').onclick=()=>{
  if(confirm('Clear '+current().length+' solves in “'+name()+'” for this puzzle?'))remove(current());
 };
 $('session').onchange=()=>{changeSession($('session').value);$('session').blur()};
 $('sessions').onclick=()=>{
  $('sessionName').value='';
  $('sessionName').placeholder='Practice · '+date(Date.now());
  $('sessionInfo').textContent=name()+' · '+current().length+' solves';
  $('deleteSession').hidden=active()==='main';
  $('sessionDialog').showModal();
 };
 $('sessionForm').onsubmit=e=>{
  e.preventDefault();
  const title=$('sessionName').value.trim(),renaming=e.submitter?.value==='rename';
  if(!title||sessions().some(s=>s.name.toLowerCase()===title.toLowerCase()))return alert('Choose a unique session name.');
  let id=active();
  if(renaming){
   if(id==='main'){data.defaults??={};data.defaults[event()]=title}
   else data.sessions.find(s=>s.id===id).name=title;
  }
  else{
   id=crypto.randomUUID();
   data.sessions.push({event:event(),name:title,id});

  }
  $('sessionDialog').close();changeSession(id);
 };
 $('deleteSession').onclick=()=>{
  if(active()==='main'||!confirm('Delete “'+name()+'” and its '+current().length+' solves?'))return;
  const id=active(),s=data.sessions.find(x=>x.id===id),rows=current();
  data.sessions=data.sessions.filter(x=>x!==s);
  $('sessionDialog').close();remove(rows,false);
  const restore=undo;
  data.selected[event()]='main';
  undo=()=>{restore();data.sessions.push(s);data.selected[event()]=id};
  update();
 };
 function metric(title,num,detail){
  const box=el('div'),strong=el('strong');
  box.textContent=title;strong.textContent=num;box.append(strong);
  if(detail){const small=el('small');small.textContent=detail;box.append(small)}
  return box;
 }
 function dashboard(){
  const rows=$('scope').value==='all'?all():current(),s=summary(rows);
  $('puzzleName').textContent=$('event').selectedOptions[0].textContent+'  /  '+($('scope').value==='all'?'All sessions':name());
  $('summary').replaceChildren(metric('Attempts',rows.length),metric('Mean',fmt(s.avg)),metric('Std. dev.',fmt(s.sd)),metric('DNF',s.dnf),
   ...[5,12,50,100].map(n=>metric('Ao'+n,fmt(average(s.times,n)))));
  $('records').replaceChildren(...personal(all()).map(({n,best,at})=>metric(n===1?'Single':'Ao'+n,fmt(best),at?date(at):'')));
  const target=goal(),hits=s.times.filter(t=>t<target).length,pct=rows.length?100*hits/rows.length:0;
  $('goal').value=target?target/1000:'';
  $('goalBar').hidden=$('clearGoal').hidden=!target;
  $('goalBar').value=pct;
  $('goalText').textContent=target?hits+' of '+rows.length+' under '+fmt(target)+' · '+pct.toFixed(1)+'%':'Set a personal time target for this puzzle.';
  const period=$('period').value;
  points=trend(rows,period);
  $('trendName').textContent=period==='solve'?'Solve time':'Mean time';
  plot();
 }
 function plot(){
  const svg=$('plot'),slider=$('cursor');
  const values=points.map(p=>p.ms).filter(Number.isFinite);
  svg.replaceChildren();
  svg.hidden=slider.hidden=!values.length;
  svg.style.display=values.length?'block':'none';
  $('point').textContent='';
  $('plotHint').textContent=values.length?'':'Finish a solve to see your trend.';
  if(!values.length)return;
  const min=Math.min(...values),max=Math.max(...values),pad=Math.max(100,(max-min)*.1);
  const high=max+pad,low=Math.max(0,min-pad);
  const x=i=>points.length===1?340:68+i*558/(points.length-1);
  const y=v=>12+126*(high-v)/(high-low);
  function draw(tag,attrs,text=''){
   const node=doc.createElementNS('http://www.w3.org/2000/svg',tag);
   for(const [key,val] of Object.entries(attrs))node.setAttribute(key,val);
   node.textContent=text;svg.append(node);return node;
  }
  for(const t of [low,(low+high)/2,high]){
   draw('line',{x1:68,x2:626,y1:y(t),y2:y(t),stroke:'#243857'});
   draw('text',{x:0,y:y(t)+4,fill:'#9abbd7','font-size':12},fmt(t));
  }
  if(goal()>=low&&goal()<=high&&goal())draw('line',{x1:68,x2:626,y1:y(goal()),y2:y(goal()),stroke:'#4de7bc','stroke-dasharray':'6 5'});
  let path='',pen='M';
  points.forEach(({ms},i)=>{
   if(!Number.isFinite(ms)){pen='M';return}
   path+=pen+x(i)+' '+y(ms);pen='L';
  });
  draw('path',{d:path,fill:'none',stroke:'#48cfff','stroke-width':2.6,'stroke-linejoin':'round'});
  points.forEach(({ms},i)=>draw('circle',{cx:x(i),cy:Number.isFinite(ms)?y(ms):140,r:3,fill:Number.isFinite(ms)?'#8be6ff':'#ff8497'}));
  const dot=draw('circle',{r:6,stroke:'#d3f6ff','stroke-width':2,fill:'#087fff'});
  function show(i){
   const p=points[i];
   dot.setAttribute('cx',x(i));dot.setAttribute('cy',Number.isFinite(p.ms)?y(p.ms):140);
   $('point').textContent=p.label+' · '+fmt(p.ms)+(p.count>1?' · '+p.count+' solves':'');
   slider.value=i;slider.setAttribute('aria-valuetext',$('point').textContent);
  }
  slider.max=points.length-1;slider.hidden=points.length===1;
  slider.oninput=()=>show(Number(slider.value));
  svg.onpointermove=svg.onclick=e=>{
   const bounds=svg.getBoundingClientRect();
   const index=Math.round(((e.clientX-bounds.left)*640/bounds.width-68)/558*(points.length-1));
   show(Math.min(points.length-1,Math.max(0,index)));
  };
  $('plotHint').textContent=points[0].label+'   —   '+points.at(-1).label;
  show(points.length-1);
 }
 $('analytics').onclick=()=>{dashboard();$('dashboard').showModal()};
 $('period').onchange=$('scope').onchange=dashboard;
 $('goalForm').onsubmit=e=>{e.preventDefault();data.goals[event()]=Math.round(Number($('goal').value)*1000);save();dashboard()};
 $('clearGoal').onclick=()=>{delete data.goals[event()];save();dashboard()};
 function download(text,ext){
  const a=el('a');a.href=URL.createObjectURL(new Blob([text],{type:'text/plain'}));
  a.download='1erdna-'+new Date().toISOString().slice(0,10)+'.'+ext;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
 }
 $('exportJSON').onclick=()=>download(JSON.stringify(data),'json');
 $('exportCSV').onclick=()=>{
  const quote=v=>'"'+String(v).replace(/^[\s]*[=+@-]/,s=>"'"+s).replaceAll('"','""')+'"';
  const lines=data.rows.map(r=>[r.event,data.sessions.find(s=>s.id===r.session)?.name||data.defaults?.[r.event]||'Practice',r.at,r.ms,r.penalty||'',fmt(value(r)),r.scramble].map(quote).join(','));
  download(['Puzzle,Session,Date,Raw ms,Penalty,Result,Scramble',...lines].join('\r\n'),'csv');
 };
 $('restore').onclick=()=>$('backupFile').click();
 $('backupFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  e.target.value='';
  try{
   const imported=readBackup(JSON.parse(await file.text()),event());
   if(!confirm('Add '+imported.rows.length+' solves as new sessions? Existing sessions stay intact. Unlabeled csTimer puzzles use the current puzzle.'))return;
   data.sessions.push(...imported.sessions);
   for(const row of imported.rows)row.uid=crypto.randomUUID();
   data.rows=data.rows.concat(imported.rows).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
   data.goals={...imported.goals,...data.goals};
   undo=null;update();$('scope').value='all';dashboard();
  }catch(error){alert('Could not import this backup. '+error.message)}
 };
 const dialogs=['editDialog','sessionDialog','dashboard'].map($);
 for(const d of dialogs)d.addEventListener('close',()=>doc.activeElement?.blur?.());
 for(const button of doc.querySelectorAll('dialog [data-close]'))button.onclick=()=>button.closest('dialog').close();
 function profile(id){
  if(blocked)throw Error('Storage unavailable');
  const next=id?'1erdna.profile.'+id:guestKey;
  const text=storage.getItem(next);
  const fresh=text?JSON.parse(text):id?emptyLab():guestData;
  if(!fresh||!fresh.rows.every(validRow))throw Error('Invalid profile');
  if(id)guestData=data;
  selected=null;clearTimeout(noticeTimer);$('notice').hidden=true;
  data=fresh;snapshot=text;key=next;undo=null;reset();render();
 }
 return {add,render,profile,refresh(){if(refresh()){render();return true}return false},
  alias(name){if(data.alias!==name){data.alias=name;save()}},
  match(row){data.matches=[row,...(data.matches||[])].slice(0,25);save()},
  guest:()=>JSON.parse(storage.getItem(guestKey)||'null')||guestData,data:()=>structuredClone(data),onSave:f=>notifySync=f,
  replace(next){
   if(blocked||snapshot!==storage.getItem(key))throw Error('Storage conflict');
   const value=JSON.stringify(next);storage.setItem(key,value);snapshot=value;
   data=next;undo=null;render();
  },busy:()=>dialogs.some(d=>d.open)||$('trainer')?.open||$('analysis')?.open||$('arenaPanel')?.open||$('devicesPanel')?.open||$('accountPanel')?.open||$('wallPanel')?.open||$('musicPanel')?.open||$('localPanel')?.open,changePuzzle(){undo=null;render()},
  get inspection(){return data.inspect},
  toggleInspection(){data.inspect=!data.inspect;update();return data.inspect}};
}
