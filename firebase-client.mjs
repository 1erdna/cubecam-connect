// Public web application identifiers. Database access is enforced by database.rules.json.
export const config={
 apiKey:'AIzaSyDRGjNwBygMtVkvAJvdBEruG6-jlXp9mhg',
 authDomain:'erdna-lab.firebaseapp.com',
 projectId:'erdna-lab',
 appId:'1:437112616226:web:cfdc456bb09888ff75217b',
 databaseURL:'https://erdna-lab-default-rtdb.asia-southeast1.firebasedatabase.app'
};
export function databaseStore(db,api){
 const path=uid=>api.ref(db,'profiles/'+uid);
 return {
  listen(uid,receive,failed){
   return api.onValue(path(uid),snapshot=>{
    try{receive(Object.entries(snapshot.val()||{}).sort(([a],[b])=>a.localeCompare(b)).map(([key,v])=>({key,value:JSON.parse(v)})))}
    catch(e){failed(e)}
   },failed);
  },
  write(uid,batches){return api.update(path(uid),batches)}
 };
}
export async function connectFirebase(){
 const root='https://www.gstatic.com/firebasejs/12.7.0/';
 const [appSDK,a,d]=await Promise.all(['app','auth','database'].map(id=>import(root+'firebase-'+id+'.js')));
 const app=appSDK.getApps().length?appSDK.getApp():appSDK.initializeApp(config);
 const auth=a.getAuth(app),db=d.getDatabase(app);
 const provider=new a.GoogleAuthProvider();
 provider.setCustomParameters({prompt:'select_account'});
 return {
  ...databaseStore(db,d),
  current:()=>auth.currentUser,
  observe:(callback,failed)=>a.onAuthStateChanged(auth,callback,failed),
  signIn:()=>a.signInWithPopup(auth,provider),
  signOut:()=>a.signOut(auth),
  connection:callback=>d.onValue(d.ref(db,'.info/connected'),snap=>callback(snap.val()===true))
 };
}
