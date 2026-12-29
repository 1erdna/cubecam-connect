// Normalize punctuation, accents and track-number prefixes, never partial titles.
const clean=s=>String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
export function matchSongs(songs,library){
 const index=new Map(),titles=new Map();
 function add(key,t){
  if(!key)return;
  if(!index.has(key))index.set(key,new Map());
  index.get(key).set(t.name+'|'+(t.size||'')+'|'+(t.artist||''),t);
 }
 for(const t of library){
  const stem=t.name.replace(/\.[^.]+$/,'');
  for(const v of [stem,stem.replace(/^\s*\d{1,3}[. _-]+/,''),t.title]){
   if(!v)continue;
   const song=clean(v);
   if(t.artist&&v===t.title)add(clean(t.artist)+' '+song,t);
   else add(song,t);
   if(t.parent)add(clean(t.parent)+' '+song,t);
  }
 }
 for(const s of songs){
  const k=clean(s.title);
  if(!titles.has(k))titles.set(k,new Set());
  titles.get(k).add(clean(s.artists[0]));
 }
 return songs.map(s=>{
  if(s.unavailable)return null;
  const title=clean(s.title);
  if(!title)return null;
  const keys=[s.artists.join(' '),s.artists[0]].map(clean).filter(Boolean).flatMap(a=>[a+' '+title,title+' '+a]);
  if(titles.get(title).size===1)keys.push(title);
  for(const k of keys){
   const hits=index.get(k);
   if(hits?.size===1){
    const hit=hits.values().next().value;
    if(k===title&&hit.artist&&s.artists.length&&!s.artists.some(a=>clean(a)===clean(hit.artist)))continue;
    return hit;
   }
   if(hits?.size>1)return null;
  }
  return null;
 });
}
// Read bounded ID3v2.3/2.4 text frames without decoding the song.
export async function tags(file){
 if(!/\.mp3$/i.test(file.name))return {};
 const head=new Uint8Array(await file.slice(0,10).arrayBuffer());
 if(head[0]!==73||head[1]!==68||head[2]!==51||![3,4].includes(head[3]))return {};
 const size=(a,i,b)=>a.slice(i,i+4).reduce((n,v)=>n*b+v,0);
 const bytes=new Uint8Array(await file.slice(0,Math.min(size(head,6,128)+10,131072)).arrayBuffer());
 const out={};
 for(let i=10;i+10<=bytes.length;){
  const type=String.fromCharCode(...bytes.slice(i,i+4));
  const n=size(bytes,i+4,head[3]===4?128:256);
  if(!n||i+10+n>bytes.length)break;
  if(type==='TIT2'||type==='TPE1'){
   const encoding=['windows-1252','utf-16le','utf-16be','utf-8'][bytes[i+10]];
   if(encoding)out[type==='TIT2'?'title':'artist']=new TextDecoder(encoding).decode(bytes.slice(i+11,i+10+n)).split('\0')[0].trim();
  }
  i+=10+n;
 }
 return out;
}
export function readCSV(text){
 const first=text.split(/\r?\n/)[0];
 const sep=first.includes('\t')?'\t':first.split(';').length>first.split(',').length?';':',';
 const rows=[];let row=[],v='',quoted=false;
 for(let i=0;i<=text.length;i++){
  const c=text[i]??'\n';
  if(c==='"'){
   if(quoted&&text[i+1]==='"'){v+='"';i++}else quoted=!quoted;
  }else if(!quoted&&(c===sep||c==='\n'||c==='\r')){
   row.push(v.trim());v='';
   if(c!==sep){if(row.some(Boolean))rows.push(row);row=[]}
  }else v+=c;
 }
 const header=(rows.shift()||[]).map(clean);
 const col=names=>header.findIndex(k=>names.includes(k));
 const title=col(['title','name','track','track name','track title','song','song name']);
 const artist=col(['artist','artists','artist name','artist names','artist name s','track artist','artist s']);
 if(quoted||title<0||artist<0)throw Error('Choose a CSV with Title and Artist columns.');
 return rows.filter(r=>r[title]).map(r=>({title:r[title],artists:(r[artist]||'').split(/;\s*/).filter(Boolean)}));
}
