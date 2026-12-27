export const events=['222','333','444','555','mirror','pyram'];
export const sizes=[5,12,50,100];
export const value=r=>r.penalty==='DNF'?Infinity:Math.round(r.ms/10)*10+(r.penalty==='+2'?2000:0);
export const mean=xs=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
export function average(times,n){
 if(times.length<n)return null;
 const k=Math.ceil(n/20);
 return mean(times.slice(0,n).sort((a,b)=>a-b).slice(k,-k));
}
export function summary(rows){
 const times=rows.map(value),valid=times.filter(Number.isFinite),avg=mean(valid);
 const sd=valid.length>1?Math.sqrt(mean(valid.map(t=>(t-avg)**2))):null;
 return {times,avg,sd,best:valid.length?valid.reduce((a,b)=>Math.min(a,b)):null,dnf:rows.length-valid.length};
}
export function personal(rows){
 const times=rows.map(value);
 return [1,...sizes].map(n=>{
  let best=null,at=null;
  for(let i=0;i+n<=times.length;i++){
   const v=n===1?times[i]:average(times.slice(i,i+n),n);
   if(Number.isFinite(v)&&(best===null||v<best)){best=v;at=rows[i].at}
  }
  return {n,best,at};
 });
}
export function trend(rows,period){
 if(period==='solve')return rows.slice(0,50).map((r,i)=>({label:'#'+(rows.length-i),ms:value(r),count:1})).reverse();
 const groups=new Map();
 for(const row of rows){
  const d=new Date(row.at);
  if(period==='week')d.setDate(d.getDate()-(d.getDay()+6)%7);
  const label=d.toLocaleDateString('en-US',{month:'short',day:period==='month'?undefined:'numeric',year:'2-digit'});
  if(!groups.has(label))groups.set(label,[]);
  groups.get(label).push(value(row));
 }
 return Array.from(groups,([label,ts])=>({label,count:ts.length,ms:mean(ts.filter(Number.isFinite))??Infinity})).slice(0,30).reverse();
}
export function emptyLab(){
 return {version:21,rows:[],sessions:[],selected:{},goals:{},inspect:false};
}
export function validRow(r){
 return r && events.includes(r.event)&&Number.isFinite(r.ms)&&r.ms>=0&&Number.isFinite(Date.parse(r.at))&&
   ['',undefined,'+2','DNF'].includes(r.penalty)&&typeof (r.scramble??'')==='string';
}
// Import into new sessions so existing times and preferences stay intact.
export function readBackup(data,fallback){
 const rows=[],sessions=[],goals={};
 const session=(event,name)=>{
  const id='import-'+crypto.randomUUID();
  sessions.push({event,id,name:String(name).slice(0,38)});
  return id;
 };
 if(data.version===21){
  if(!data.rows.every(validRow))throw Error('Invalid solve');
  const ids=new Map();
  for(const s of data.sessions){
   if(!events.includes(s.event))throw Error('Invalid puzzle');
   ids.set(s.event+'/'+s.id,session(s.event,s.name));
  }
  for(const r of data.rows){
   const key=r.event+'/'+(r.session||'main');
   if(!ids.has(key))ids.set(key,session(r.event,data.defaults?.[r.event]||'Imported practice'));
   rows.push({...r,session:ids.get(key)});
  }
  for(const event of events)if(Number.isFinite(data.goals?.[event])&&data.goals[event]>0)goals[event]=data.goals[event];
 }else{
  const parse=x=>typeof x==='string'?JSON.parse(x):x;
  const meta=parse(data.properties?.sessionData)||{};
  for(const [key,entries] of Object.entries(data)){
   if(!/^session\d+$/.test(key)||!entries.length)continue;
   const info=meta[key.slice(7)],type=info?.opt?.scrType;
   const event=type?events.find(e=>type.startsWith(e)):fallback;
   if(!event)throw Error('Unsupported csTimer puzzle: '+type);
   const id=session(event,info?.name||key);
   for(const [[penalty,ms],scramble,,date] of parse(entries)){
    const r={event,session:id,ms,scramble,at:new Date(date*1000).toISOString(),penalty:penalty===-1?'DNF':penalty===2000?'+2':''};
    if(!validRow(r)||![0,-1,2000].includes(penalty))throw Error('Invalid csTimer solve');
    rows.push(r);
   }
  }
 }
 if(!rows.length&&!sessions.length&&!Object.keys(goals).length)throw Error('No practice data found');
 return {rows,sessions,goals};
}
