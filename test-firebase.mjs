import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import {readFileSync} from 'node:fs';
import {databaseStore} from './firebase-client.mjs';
import assert from 'node:assert/strict';
const env=await initializeTestEnvironment({projectId:'demo-erdna',database:{rules:readFileSync('database.rules.json','utf8')}});
try{
 const client=(id,provider='google.com')=>env.authenticatedContext(id,{firebase:{sign_in_provider:provider}}).database();
 const first=client('owner'),second=client('owner'),other=client('other');
 const path='profiles/owner',api={ref:(db,key)=>db.ref(key),update:(r,data)=>r.update(data),onValue:(r,cb,err)=>{r.on('value',cb,err);return ()=>r.off('value',cb)}};
 const a=databaseStore(first,api),b=databaseStore(second,api);
 const read=store=>new Promise((resolve,reject)=>{const stop=store.listen('owner',rows=>{stop();resolve(rows)},reject)});
 await a.write('owner',{a:JSON.stringify([['inspect',true]])});
 assert.deepEqual((await read(b))[0].value,[['inspect',true]]);
 await b.write('owner',{b:JSON.stringify([['inspect',null]])});
 assert.equal((await read(a)).length,2);
 for(const db of [other,env.unauthenticatedContext().database(),client('owner','anonymous')]){
  await assertFails(db.ref(path).once('value'));await assertFails(db.ref(path+'/c').set('[]'));
 }
 await assertFails(first.ref(path+'/a').set('[]'));
 await assertFails(first.ref(path+'/a').remove());
 await assertFails(first.ref(path+'/bad').set({invalid:true}));
 console.log('Firebase emulator passed two-way sync, owner isolation, provider checks and immutable batches.');
}finally{await env.cleanup()}
