import assert from 'node:assert/strict';
import {createLab} from './lab.mjs';
import {createCloud} from './cloud.mjs';
import {emptyLab} from './stats.mjs';
const cache=new Map(),cloud=new Map();
globalThis.localStorage={getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
globalThis.confirm=()=>true;
const base=emptyLab();
const row=i=>({ms:11000+i,event:'333',at:new Date(1750000000000+i).toISOString(),scramble:"U R'"});
base.rows=[row(1)];cache.set('cubeLab.practice.v21',JSON.stringify(base));
const flush=()=>new Promise(resolve=>setImmediate(resolve));
let identity,deny=false,offline=false,beforeWrite,missed=false;
const sdk={auth:{
 isSignedIn:()=>Boolean(identity),
 getUser:async()=>({uuid:identity,username:identity}),
 signIn:async()=>{if(deny)throw {error:'popup_blocked'};identity='solver'},
 signOut:async()=>{identity=null}
},kv:{
 list:async prefix=>{
  if(offline)throw Error('offline');
  return [...cloud].filter(([k])=>k.startsWith(prefix)).map(([key,value])=>({key,value:structuredClone(value)}));
 },
 set:async(k,v,opt)=>{
  assert.equal(opt.disableSharing,true);
  beforeWrite?.();
  if(missed)return false;
  cloud.set(k,structuredClone(v));return true;
 }
}};
globalThis.window={puter:sdk,addEventListener(){}};
globalThis.setInterval=()=>{};
function client(){
 const nodes={};
 const node=()=>({children:[],dataset:{},addEventListener(k,f){this[k]=f},setAttribute(){},blur(){},close(){this.open=false},showModal(){this.open=true},append(...xs){this.children.push(...xs)},replaceChildren(...xs){this.children=xs}});
 const $=id=>nodes[id]??=node();
 $('event').value='333';
 const doc=globalThis.document={getElementById:$,createElement:node,querySelectorAll:()=>[],head:{append:s=>s.onload()},addEventListener(){}};
 const lab=createLab(doc,()=>{});lab.render();
 let blocked=false;
 const auth=createCloud({$,lab,canUpdate:()=>!blocked,onProfile(){}});
 return {$,lab,auth,sync:()=>$('syncNow').onclick(),block:v=>blocked=v};
}
const a=client();
a.$('accountOpen').onclick();await flush();
deny=true;await a.$('signIn').onclick();
assert.match(a.$('cloudState').textContent,/pop-up/);
assert.equal(a.auth.id(),'guest');
deny=false;await a.$('signIn').onclick();
assert.equal(a.auth.id(),'solver');assert.equal(a.lab.data().rows.length,0);
a.$('copyGuest').onclick();await flush();
assert.equal(cloud.size,1);assert.equal(a.lab.data().rows.length,1);
const b=client();await flush();
assert.equal(b.auth.id(),'solver');
a.lab.add(row(2));await a.sync();
await b.sync();
assert.equal(b.lab.data().rows.length,2,'stale browser tab must not erase newer solves');
a.lab.add(row(3));b.lab.add(row(4));await b.sync();await a.sync();
assert.equal(a.lab.data().rows.length,4);
offline=true;a.lab.add(row(5));await a.sync();assert.equal(a.$('accountOpen').dataset.sync,'pending');
offline=false;missed=true;await a.sync();assert.equal(a.$('accountOpen').dataset.sync,'pending');
missed=false;
beforeWrite=()=>{beforeWrite=null;a.lab.add(row(6))};
await a.sync();await a.sync();assert.equal(a.lab.data().rows.length,6);
const num=cloud.size;
identity='someoneElse';a.lab.add(row(7));await a.sync();
assert.equal(cloud.size,num);assert.equal(a.$('accountOpen').dataset.sync,'pending');
identity='solver';await a.sync();await a.$('signOut').onclick();
assert.equal(a.auth.id(),'guest');assert.equal(a.lab.data().rows.length,1);
// A new browser has no local checkpoint or profile.
cache.clear();
const c=client();c.$('accountOpen').onclick();await flush();await c.$('signIn').onclick();
assert.equal(c.lab.data().rows.length,7);
assert.equal(c.$('accountOpen').dataset.sync,'ok');
console.log('Passed: mocked Puter auth, blocked popup, guest isolation, overlapping tabs, offline retry, failed writes, in-flight edits, account changes and fresh browser restore.');
