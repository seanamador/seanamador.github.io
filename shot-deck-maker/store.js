/* Saving. On claude.ai decks live in the page's database and pictures in its uploads;
   opened anywhere else, everything stays in this browser (IndexedDB). */
const canon=o=>JSON.stringify(o,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const VIDEO=/\.(mp4|m4v|mov|webm|avi|mkv)$/i;
const Store={
  mode:'local',db:null,assets:null,downloads:null,urls:{},blobs:{},saved:{},metaSaved:'',lastFlush:0,busy:false,again:false,unsub:[],
  async init(){
    const use=window.claude?.use;
    if(use){
      const lim=(p,ms)=>Promise.race([p.catch(()=>null),new Promise(r=>setTimeout(r,ms,null))]);
      const late=claude.use('assets'),dl=claude.use('downloads');
      late.then(a=>this.assets=a,()=>{});dl.then(a=>this.downloads=a,()=>{});
      this.db=await lim(claude.use('db'),12000);
      if(this.db){this.mode='db';return}
    }
    this.idb=await new Promise(r=>{try{const q=indexedDB.open('shot-deck-maker',1);q.onupgradeneeded=()=>q.result.createObjectStore('kv');q.onsuccess=()=>r(q.result);q.onerror=()=>r(null)}catch{r(null)}});
    if(!this.idb)this.mode='none';else navigator.storage?.persist?.().catch(()=>{}); // ask the browser not to clear decks
  },
  kv(m,...a){return new Promise((r,j)=>{const w=m==='put'||m==='delete',t=this.idb.transaction('kv',w?'readwrite':'readonly'),q=t.objectStore('kv')[m](...a);if(w)t.oncomplete=()=>r(q.result);else q.onsuccess=()=>r(q.result);t.onerror=()=>j(t.error);t.onabort=()=>j(t.error)})},
  async list(){
    if(this.mode==='db'){const s=await this.db.collection('decks').get();return s.docs.map(d=>({id:d.id,name:d.data().name,at:d.data().at||0})).sort((a,b)=>b.at-a.at)}
    if(this.mode==='none')return[];
    const ks=(await this.kv('getAllKeys')).filter(k=>k.startsWith('deck:')),o=[];
    for(const k of ks){const d=await this.kv('get',k);o.push({id:d.id,name:d.name,at:d.at||0})}
    return o.sort((a,b)=>b.at-a.at)},
  meta(d){const{slides,at,...m}=d;return{...m,order:slides.map(s=>s.id)}},
  forget(){this.unsub.forEach(f=>f());this.unsub=[];this.saved={};this.metaSaved=''},
  async load(id){
    this.forget();
    if(this.mode==='db'){
      const ref=this.db.doc('decks/'+id),[m,s]=await Promise.all([ref.get(),ref.collection('slides').get()]);
      if(!m.exists)return null;
      const by=Object.fromEntries(s.docs.map(x=>[x.id,x.data()]));
      return this.adopt(JSON.parse(JSON.stringify(m.data())),by)}
    const d=await this.kv('get','deck:'+id);if(!d)return null;
    const used=new Set(JSON.stringify(d).match(/l:[a-z0-9]+/g)||[]);
    for(const u of used)if(!this.urls[u]){const b=await this.kv('get','img:'+u);if(b)this.urls[u]=URL.createObjectURL(b)}
    this.metaSaved=canon(d);return d},
  adopt(m,by){
    const{order=[],at,...rest}=m,slides=order.filter(i=>by[i]).map(i=>JSON.parse(JSON.stringify(by[i])));
    const d={...rest,slides};slides.forEach(s=>this.saved[s.id]=canon(s));this.metaSaved=canon(this.meta(d));return d},
  watch(id,cb){ // live changes from other people or devices
    if(this.mode!=='db')return;
    const ref=this.db.doc('decks/'+id);let m,by;const go=()=>m&&by&&cb(m,by);
    const err=e=>console.warn('live updates stopped',e.code);
    this.unsub=[ref.onSnapshot(s=>{if(s.exists&&!s.metadata.fromCache&&!s.metadata.hasPendingWrites){m=s.data();go()}},err),
      ref.collection('slides').onSnapshot(s=>{if(!s.metadata.fromCache&&!s.metadata.hasPendingWrites){by=Object.fromEntries(s.docs.map(x=>[x.id,x.data()]));go()}},err)]},
  dirty(d){return this.mode==='db'?canon(this.meta(d))!==this.metaSaved||d.slides.some(s=>canon(s)!==this.saved[s.id]):canon(d)!==this.metaSaved},
  async save(d,say){
    if(this.busy){this.again=true;return}
    this.busy=true;
    try{do{this.again=false;
      const c=JSON.parse(JSON.stringify(d));
      if(this.mode==='none'){say('Not saved: storage is off');break}
      if(!this.dirty(c)){say(this.mode==='db'?'Saved':'Saved in this browser');continue}
      say('Saving…');
      if(this.mode==='db'){
        const ref=this.db.doc('decks/'+c.id),live=new Set(c.slides.map(s=>s.id));
        for(const s of c.slides){const j=canon(s);if(j!==this.saved[s.id]){const old=this.saved[s.id];this.saved[s.id]=j;try{await ref.collection('slides').doc(s.id).set(s)}catch(e){this.saved[s.id]=old;throw e}}}
        await ref.set({...this.meta(c),at:Date.now()});this.metaSaved=canon(this.meta(c));
        for(const k of Object.keys(this.saved))if(!live.has(k)){await ref.collection('slides').doc(k).delete();delete this.saved[k]}
      }else{await this.kv('put',{...c,at:Date.now()},'deck:'+c.id);this.metaSaved=canon(c)}
      this.lastFlush=Date.now();say(this.mode==='db'?'Saved':'Saved in this browser');
    }while(this.again)}
    catch(e){console.warn(e);say(e.code==='invalid_argument'?'View only: not saved':'Not saved. Export a deck file to keep it')}
    finally{this.busy=false}},
  async remove(id){
    if(this.mode==='db'){const ref=this.db.doc('decks/'+id),s=await ref.collection('slides').get();for(const x of s.docs)await ref.collection('slides').doc(x.id).delete();await ref.delete()}
    else if(this.idb)await this.kv('delete','deck:'+id)},
  url(src){if(!src)return'';const k=src.slice(2);if(src[0]==='s')return sceneURL[k]||'';if(src[0]==='a')return this.urls[src]||(/^[\w.~-]+$/.test(k)?'/_blob/'+k:'');return this.urls[src]||''},
  async put(blob){ // store bytes as they are, returns the src
    if(this.mode==='db'){
      if(!this.assets)this.assets=await claude.use('assets');
      if(!this.assets)throw Error('You need edit access to add files here.');
      const a=await this.assets.upload(blob);this.blobs['a:'+a.id]=blob;return'a:'+a.id}
    const id='l:'+uid();this.urls[id]=URL.createObjectURL(blob);if(this.idb)await this.kv('put',blob,'img:'+id);this.blobs[id]=blob;return id},
  /* a still from a video, for thumbnails and for exports that can't move */
  async still(blob,at,name='that video'){
    const u=URL.createObjectURL(blob),v=document.createElement('video'),bad=Error('This browser can’t play '+name+'. Export it as an H.264 MP4 and try again.');
    const on=ev=>new Promise((r,j)=>{const t=setTimeout(()=>j(bad),20000);v.addEventListener(ev,()=>{clearTimeout(t);r()},{once:true});v.addEventListener('error',()=>{clearTimeout(t);j(bad)},{once:true})});
    v.muted=v.playsInline=true;v.preload='auto';
    try{
      let p=on('loadeddata');v.src=u;await p;const iw=v.videoWidth,ih=v.videoHeight,dur=isFinite(v.duration)?v.duration:0;if(!iw)throw bad;
      at=Math.max(0,Math.min(at??Math.min(1,dur/4),dur-.05));if(at){p=on('seeked');v.currentTime=at;await p}
      const k=Math.min(1,1600/Math.max(iw,ih)),c=document.createElement('canvas');c.width=Math.round(iw*k);c.height=Math.round(ih*k);c.getContext('2d').drawImage(v,0,0,c.width,c.height);
      return{iw,ih,dur,at,poster:await this.put(await new Promise(r=>c.toBlob(r,'image/jpeg',.88)))}}
    finally{v.removeAttribute('src');v.load();URL.revokeObjectURL(u)}},
  async addVideo(file){
    const name=file.name||'that video';
    if(file.type!=='video/mp4'&&!/\.mp4$/i.test(name))throw Error('Video has to be MP4. Export '+name+' as MP4 and try again.');
    if(file.size>32*1048576)throw Error(name+' is over 32 MB. Trim or compress it and try again.');
    const blob=file.type==='video/mp4'?file:new Blob([file],{type:'video/mp4'}),s=await this.still(blob,undefined,name);
    return{src:await this.put(blob),vid:true,...s}},
  async blob(src){return this.blobs[src]||=await(await fetch(this.url(src))).blob()},
  /* takes a File or Blob, returns {src,iw,ih} */
  async addImage(file){
    if(/^video\//.test(file.type)||VIDEO.test(file.name||''))return this.addVideo(file);
    if(!/^image\//.test(file.type))throw Error('That file isn’t an image.');
    const u=URL.createObjectURL(file),im=new Image();im.src=u;
    try{await im.decode()}catch{URL.revokeObjectURL(u);throw Error('This browser can’t read '+(file.name||'that image')+'. Save it as JPEG or PNG first.')}
    let iw=im.naturalWidth||1600,ih=im.naturalHeight||1000,blob=file;
    const k=Math.min(1,2400/Math.max(iw,ih));
    const gif=file.type==='image/gif'; // GIFs keep their original bytes, or they would stop moving
    if(gif&&file.size>32*1048576){URL.revokeObjectURL(u);throw Error('That GIF is over 32 MB. Shrink it and try again.')}
    if(!gif&&(k<1||file.size>2.5e6||!/png|jpeg|webp/.test(file.type))){
      const c=document.createElement('canvas');c.width=iw=Math.round(iw*k);c.height=ih=Math.round(ih*k);c.getContext('2d').drawImage(im,0,0,iw,ih);
      blob=await new Promise(r=>c.toBlob(r,/png|svg|webp|gif/.test(file.type)?'image/webp':'image/jpeg',.88))}
    URL.revokeObjectURL(u);
    return{src:await this.put(blob),iw,ih,gif}},
  async bytes(src){ // original file as a data: URL
    const b=await this.blob(src);
    return new Promise((r,j)=>{const f=new FileReader();f.onload=()=>r(f.result);f.onerror=()=>j(f.error);f.readAsDataURL(b)})}
};
