/* Exports. The slide is laid out by the browser, then its boxes, pictures and
   text lines are painted to a canvas at the same positions. */
const Exp=(()=>{
const imgs={};
async function pic(src){
  if(imgs[src])return imgs[src];
  const load=u=>new Promise((r,j)=>{const i=new Image();i.onload=()=>r(i);i.onerror=j;i.src=u});
  let u=Store.url(src);
  if(src[0]==='a'){try{u=URL.createObjectURL(await(await fetch(u)).blob())}catch{}}
  return imgs[src]=await load(u)}
function lines(t){ // text node -> visual lines
  const r=document.createRange(),out=[],s=t.data;let cur;
  for(let i=0;i<s.length;i++){if(s[i]==='\n')continue;r.setStart(t,i);r.setEnd(t,i+1);const b=r.getClientRects()[0];if(!b)continue;
    if(!cur||Math.abs(b.top-cur.top)>3){cur={top:b.top,h:b.height,s:'',xs:[],right:0};out.push(cur)}
    cur.s+=s[i];cur.xs.push(b.left);cur.right=b.right}
  return out}
function box(x,r,rad,inset=0){x.beginPath();const a=[r.left+inset,r.top+inset,r.width-2*inset,r.height-2*inset];if(rad.includes('%'))x.ellipse(r.left+r.width/2,r.top+r.height/2,a[2]/2,a[3]/2,0,0,7);else x.roundRect(...a,Math.max(0,parseFloat(rad)-inset)||0)}
async function walk(n,x){
  if(n.nodeType===3){
    const cs=getComputedStyle(n.parentNode);x.fillStyle=cs.color;x.font=`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;x.textBaseline='alphabetic';
    const up=cs.textTransform==='uppercase',ls=parseFloat(cs.letterSpacing)||0,m=x.measureText('Hg');
    for(const l of lines(n)){const extra=(l.h-m.fontBoundingBoxAscent-m.fontBoundingBoxDescent)/2,y=l.top+extra+m.fontBoundingBoxAscent;
      if(ls||up)[...l.xs].forEach((px,i)=>x.fillText(up?l.s[i].toUpperCase():l.s[i],px,y));else x.fillText(l.s,l.xs[0],y);
      if(cs.textDecorationLine.includes('underline')){const s=parseFloat(cs.fontSize);x.fillRect(l.xs[0],y+s*.1,l.right-l.xs[0],Math.max(1,s*.05))}}
    return}
  if(n.nodeType!==1||n.classList.contains('hint'))return;
  const cs=getComputedStyle(n),r=n.getBoundingClientRect();
  if(n.tagName==='IMG'){const i=await pic(n.dataset.src);x.save();if(cs.filter!=='none'&&'filter'in x)x.filter=cs.filter;
    if(n.dataset.flip){x.translate(r.left+r.right,0);x.scale(-1,1)}x.drawImage(i,r.left,r.top,r.width,r.height);x.restore();return}
  if(n.tagName==='svg'){const sc=r.width/n.viewBox.baseVal.width;for(const p of n.querySelectorAll('path')){x.save();x.translate(r.left,r.top);x.scale(sc,sc);x.fillStyle=getComputedStyle(p).fill;x.fill(new Path2D(p.getAttribute('d')));x.restore()}return}
  x.save();const rad=cs.borderTopLeftRadius;
  if(cs.backgroundColor!=='rgba(0, 0, 0, 0)'){box(x,r,rad);x.fillStyle=cs.backgroundColor;x.fill()}
  if(cs.overflow==='hidden'){box(x,r,rad);x.clip()}
  for(const c of n.childNodes)await walk(c,x);
  const bw=parseFloat(cs.borderTopWidth),bb=parseFloat(cs.borderBottomWidth);
  if(bw){box(x,r,rad,bw/2);x.lineWidth=bw;x.strokeStyle=cs.borderTopColor;x.stroke()}
  else if(bb){x.fillStyle=cs.borderBottomColor;x.fillRect(r.left,r.bottom-bb,r.width,bb)}
  x.restore()}
function host(s){const h=document.createElement('div');h.className='page show';h.style.cssText=`position:fixed;left:0;top:0;width:${deck.w}px;height:${deck.h}px;z-index:-9;visibility:visible;pointer-events:none;overflow:visible`;h.inert=true;
  for(const e of s.els){const n=node(e);n.style.transform='none';n.style.opacity=1;h.append(n)}document.body.append(h);return h}
async function fonts(){await Promise.all([...document.fonts].filter(f=>f.status==='loading').map(f=>f.loaded.catch(()=>{})));await document.fonts.ready}
async function paint(s,k=1.5){
  const h=host(s);h.getBoundingClientRect();await fonts();await new Promise(r=>setTimeout(r,60));await fonts();
  const c=document.createElement('canvas');c.width=deck.w*k;c.height=deck.h*k;const x=c.getContext('2d');x.scale(k,k);x.fillStyle=color(s.bg)||'#fff';x.fillRect(0,0,deck.w,deck.h);
  try{for(let i=0;i<s.els.length;i++){const e=s.els[i],n=h.children[i],H=n.offsetHeight;x.save();x.globalAlpha=e.o;
    x.translate(e.x+e.w/2,e.y+H/2);x.rotate(e.r*Math.PI/180);x.translate(-e.x-e.w/2,-e.y-H/2);await walk(n,x);x.restore()}}finally{h.remove()}
  return c}
const script=u=>new Promise((r,j)=>{if([...document.scripts].some(s=>s.src===u))return r();const s=document.createElement('script');s.src=u;s.onload=r;s.onerror=()=>{s.remove();j(Error('Couldn’t load the export library. Check your connection.'))};document.head.append(s)});
const fname=x=>(deck.name.replace(/[^\w -]+/g,'').replace(/ +/g,' ').trim()||'deck')+x;
async function save(name,blob){
  if(Store.downloads||window.claude?.use){const d=Store.downloads||await claude.use('downloads');if(!d)throw Error('Downloads aren’t available in this view.');
    try{await d.save({filename:name,data:blob});toast('Exported '+name)}catch(e){if(e.code!=='declined')throw e}return}
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4);toast('Exported '+name)}
const toBlob=(c,t='image/png',q)=>new Promise(r=>c.toBlob(r,t,q));
// a GIF goes into PowerPoint as the original file, cropped there, so it still plays
async function gif(S,v,img,at,extra){
  if(!v.gif||!img||img.style.filter)return false;
  let data;try{data=await Store.bytes(v.src)}catch{return false}
  if(!data.startsWith('data:image/gif'))return false;
  const n=q=>parseFloat(img.style[q])/120;
  S.addImage({data,x:at.x,y:at.y,w:n('width'),h:n('height'),rotate:at.rotate||0,flipH:!!v.flip,sizing:{type:'crop',x:v.flip?n('width')-at.w+n('left'):-n('left'),y:-n('top'),w:at.w,h:at.h},...extra});return true}
// an MP4 goes in whole too. The library can't crop or turn video, so patch() writes that into the file afterwards
let clips=[];
async function clip(S,v,img,at){
  if(!v.vid||!img||img.style.filter)return false;
  let data;try{data=await Store.bytes(v.src)}catch{return false}
  const i=await pic(v.poster),c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext('2d').drawImage(i,0,0);
  const n=q=>parseFloat(img.style[q])/120,W=n('width'),H=n('height'),L=n('left'),T=n('top'),x0=Math.max(0,L),x1=Math.min(at.w,L+W),y0=Math.max(0,T),y1=Math.min(at.h,T+H);
  const p=q=>Math.max(0,Math.round(q*1e5)),l=p((x0-L)/W),r=p((L+W-x1)/W),name=`Clip-${clips.length+1}`;
  clips.push({name,crop:`<a:srcRect l="${v.flip?r:l}" t="${p((y0-T)/H)}" r="${v.flip?l:r}" b="${p((T+H-y1)/H)}"/>`,xf:(at.rotate?` rot="${Math.round(at.rotate*6e4)}"`:'')+(v.flip?' flipH="1"':'')});
  if(v.fit==='contain'&&color(v.bg))S.addShape('rect',{...at,fill:{color:hex(color(v.bg))}});
  S.addMedia({type:'video',data,cover:c.toDataURL('image/png'),x:at.x+x0,y:at.y+y0,w:x1-x0,h:y1-y0,objectName:name});return true}
async function patch(blob){
  if(!clips.length)return blob;const z=await JSZip.loadAsync(blob);
  for(const f of Object.keys(z.files).filter(f=>/^ppt\/slides\/slide\d+\.xml$/.test(f))){let t=await z.file(f).async('string');
    t=t.replace(/<p:pic>[\s\S]*?<\/p:pic>/g,m=>{const q=clips.find(q=>m.includes(`name="${q.name}"`));return q?m.replace('<a:stretch>',q.crop+'<a:stretch>').replace('<a:xfrm','<a:xfrm'+q.xf).replace(/cNvPr id="\d+"/,`cNvPr id="${5000+clips.indexOf(q)}"`):m});z.file(f,t)}
  return z.generateAsync({type:'blob',mimeType:blob.type,compression:'DEFLATE'})}
const hex=c=>{const x=document.createElement('canvas').getContext('2d');x.fillStyle=c||'#fff';return x.fillStyle.startsWith('#')?x.fillStyle.slice(1):'999999'};
// a GIF becomes a small looping MP4 for the public page; null means keep the GIF as it is
async function shrink(blob){
  if(!window.ImageDecoder||!window.VideoEncoder)return null;let enc,dec;
  try{
    await script('https://cdn.jsdelivr.net/npm/mp4-muxer@5.2.1/build/mp4-muxer.min.js');
    dec=new ImageDecoder({data:await blob.arrayBuffer(),type:'image/gif'});await dec.tracks.ready;await dec.completed;const n=dec.tracks.selectedTrack.frameCount;if(n<2)return null;
    const c=document.createElement('canvas'),x=c.getContext('2d',{willReadFrequently:true});let mux,at=0,bad,poster;
    for(let i=0;i<n;i++){const{image:f}=await dec.decode({frameIndex:i}),dur=f.duration||1e5;
      if(!i){c.width=f.displayWidth&~1;c.height=f.displayHeight&~1;x.drawImage(f,0,0);const d=x.getImageData(0,0,c.width,c.height).data;for(let j=3;j<d.length;j+=4)if(d[j]<250)return null; // see-through GIFs stay GIFs
        const cfg={width:c.width,height:c.height,bitrate:Math.round(Math.min(6e6,Math.max(4e5,c.width*c.height*7))),framerate:Math.min(30,1e6/dur)};let ok;for(const codec of['avc1.640028','avc1.4d0028','avc1.42001f'])if((await VideoEncoder.isConfigSupported({...cfg,codec})).supported){ok=codec;break}if(!ok)return null;
        mux=new Mp4Muxer.Muxer({target:new Mp4Muxer.ArrayBufferTarget(),video:{codec:'avc',width:c.width,height:c.height},fastStart:'in-memory'});enc=new VideoEncoder({output:(k,m)=>mux.addVideoChunk(k,m),error:e=>bad=e});enc.configure({...cfg,codec:ok})}
      else x.drawImage(f,0,0,c.width,c.height);
      f.close();if(i===n>>2)poster=c.toDataURL('image/jpeg',.82);
      const v=new VideoFrame(c,{timestamp:at,duration:dur});enc.encode(v,{keyFrame:i%60===0});v.close();at+=dur;
      while(enc.encodeQueueSize>6&&!bad)await new Promise(r=>setTimeout(r,4));if(bad)throw bad}
    await enc.flush();if(bad)throw bad;mux.finalize();const out=new Blob([mux.target.buffer],{type:'video/mp4'});
    return out.size<blob.size?{blob:out,poster}:null}
  catch(e){console.warn('kept the GIF',e);return null}
  finally{if(enc&&enc.state!=='closed')enc.close();dec?.close()}}
const dataURL=b=>new Promise((r,j)=>{const f=new FileReader();f.onload=()=>r(f.result);f.onerror=()=>j(f.error);f.readAsDataURL(b)});
return{paint,pic,
async page(){
  const d=clone(deck),shown=d.slides.filter(s=>!s.hide),total=new Set(JSON.stringify(shown).match(/"src":"[al]:[^"]+/g)||[]).size,media={},done={},same={};let n=0;
  if(!shown.length)throw Error('Show at least one slide first.');
  const file=async src=>{ // adds the file once, returns what the picture should point at
    if(done[src])return done[src];
    if(src[0]==='s'){media[src]=Store.url(src);return done[src]={src}}
    toast(`Preparing picture ${Math.min(++n,total)} of ${total}…`,1);
    let b;try{b=await Store.blob(src)}catch{throw Error('A picture couldn’t be read. Check your connection and export again.')}
    const id=[...new Uint8Array(await crypto.subtle.digest('SHA-256',await b.arrayBuffer()))].slice(0,8).map(v=>v.toString(16).padStart(2,'0')).join('');if(same[id])return done[src]=same[id];
    const k='f'+id,mp=b.type==='image/gif'?await shrink(b):null;
    if(mp){media[k]=await dataURL(mp.blob);media[k+'p']=mp.poster;return done[src]=same[id]={src:k,vid:true,poster:k+'p'}}
    media[k]=await dataURL(b);return done[src]=same[id]={src:k}};
  const pics=async o=>{if(!o?.src)return o;const{gif,at,dur,poster,...r}=o,m=await file(o.src);if(o.vid){let p='';if(poster){p='p'+poster.slice(2);media[p]??=await dataURL(await Store.blob(poster))}return{...r,...m,vid:true,poster:p}}return{...r,...m}};
  const slides=await publicSlides(d,pics),code='const FONTS='+JSON.stringify(FONTS)+',loadedFonts=new Set();let live="";\n'+Object.entries({color,face,cellText,D,TX,playing,roll}).map(([k,f])=>`const ${k}=${f};`).join('\n')+'\n'+[font,place,vidEl,putImg,node].join('\n');
  const html=publicHTML(d.name,{w:d.w,h:d.h,pal:d.pal,head:d.head,body:d.body,slides},media,code),out=new Blob([html],{type:'text/html'});
  await save(fname('-public-view.html'),out)},
async png(){await save(fname(`-${cur+1}.png`),await toBlob(await paint(deck.slides[cur],2)))},
async pdf(){
  await script('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
  const o=deck.w>deck.h?'landscape':'portrait',p=new jspdf.jsPDF({orientation:o,unit:'px',format:[deck.w,deck.h],hotfixes:['px_scaling'],compress:true});
  for(let i=0;i<deck.slides.length;i++){toast(`Making page ${i+1} of ${deck.slides.length}…`,1);if(i)p.addPage([deck.w,deck.h],o);p.addImage((await paint(deck.slides[i],1.5)).toDataURL('image/jpeg',.9),'JPEG',0,0,deck.w,deck.h)}
  await save(fname('.pdf'),p.output('blob'))},
async pptx(){
  await script('https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js');
  clips=[];const P=new PptxGenJS(),I=120,pt=v=>v*.6;P.defineLayout({name:'d',width:deck.w/I,height:deck.h/I});P.layout='d';
  for(let si=0;si<deck.slides.length;si++){const s=deck.slides[si],S=P.addSlide();toast(`Making slide ${si+1} of ${deck.slides.length}…`,1);S.background={color:hex(color(s.bg))};if(s.notes)S.addNotes(s.notes);
    const h=host(s);await fonts();
    try{for(let i=0;i<s.els.length;i++){const e=s.els[i],n=h.children[i],at={x:e.x/I,y:e.y/I,w:e.w/I,h:n.offsetHeight/I,rotate:((e.r%360)+360)%360},tr=Math.round((1-e.o)*100);
      const txt=(t,o)=>S.addText(t,{fontFace:face(e.font),fontSize:pt(e.size),color:hex(color(e.color)),margin:0,...o});
      if(e.t==='text')txt(e.up?e.text.toUpperCase():e.text,{...at,bold:e.wt>=600,italic:!!e.it,underline:e.ul?{style:'sng'}:undefined,align:e.al,valign:{top:'top',center:'middle',bottom:'bottom'}[e.va],lineSpacingMultiple:Math.max(.7,e.lh/1.2),charSpacing:pt(e.ls*e.size),margin:pt(e.pad),transparency:tr,...(color(e.bg)?{fill:{color:hex(color(e.bg)),transparency:tr}}:{})});
      else if(e.t==='img'){if(!e.src){S.addShape('rect',{...at,fill:{color:hex(color(e.bg)||'#ddd')}});continue}
        if(!e.rad&&!e.bw&&(await gif(S,e,n.querySelector('img'),at,{transparency:tr})||e.o===1&&await clip(S,e,n.querySelector('img'),at)))continue;
        const c=document.createElement('canvas'),k=1.5;c.width=Math.max(1,e.w*k);c.height=Math.max(1,e.h*k);const x=c.getContext('2d');x.scale(k,k);x.translate(-e.x,-e.y);n.style.left=e.x+'px';await walk(n,x);
        const solid=!e.rad&&e.fit==='cover';S.addImage({data:c.toDataURL(solid?'image/jpeg':'image/png',.9),...at,transparency:tr})}
      else if(e.t==='swatch'){const ch=n.firstChild.offsetHeight/I;S.addShape('rect',{...at,h:ch,fill:{color:hex(color(e.fill)),transparency:tr}});txt([e.name,e.hex?color(e.fill).toUpperCase():''].filter(Boolean).join('\n'),{x:at.x,y:at.y+ch+.06,w:at.w,h:Math.max(.2,at.h-ch-.06),valign:'top'})}
      else if(e.t==='shape'){const line=e.kind==='line'||e.kind==='arrow',f=hex(color(e.fill));
        if(line)S.addShape('line',{...at,y:at.y+at.h/2,h:0,line:{color:f,width:pt(e.bw||4),transparency:tr,...(e.kind==='arrow'?{endArrowType:'triangle'}:{})}});
        else S.addShape(e.kind==='ellipse'?'ellipse':e.rad?'roundRect':'rect',{...at,...(e.rad?{rectRadius:Math.min(e.rad,e.w/2,e.h/2)/I}:{}),fill:color(e.fill)?{color:f,transparency:tr}:{type:'none'},...(e.bw?{line:{color:hex(color(e.bc)),width:pt(e.bw)}}:{})})}
      else if(e.t==='table'){const tot=e.cols.reduce((a,c)=>a+c.w,0),b=[{type:'none'},{type:'none'},{type:'solid',pt:.75,color:hex(color(e.line)||'#ccc')},{type:'none'}];
        const cell=(t,o)=>({text:String(t),options:{border:b,valign:'middle',margin:4,...o}});
        S.addTable([e.cols.map(c=>cell(c.name,{bold:true,color:hex(color(e.hc)),...(color(e.hb)?{fill:{color:hex(color(e.hb))}}:{})})),...e.rows.map((r,ri)=>e.cols.map(c=>cell(c.type==='image'?'':cellText(e,r,ri,c),color(e.alt)&&ri%2?{fill:{color:hex(color(e.alt))}}:{})))],
          {x:at.x,y:at.y,w:at.w,colW:e.cols.map(c=>at.w*c.w/tot),rowH:[...n.children].map(r=>r.offsetHeight/I),fontFace:face(e.font),fontSize:pt(e.size),color:hex(color(e.color)),autoPage:false});
        for(const im of n.querySelectorAll('.td.im')){if(!im.querySelector('img'))continue;const q=im.getBoundingClientRect(),v=e.rows[im.parentNode.dataset.r].c[e.cols[im.dataset.c].id];const box={x:q.left/I,y:q.top/I,w:q.width/I,h:q.height/I};if(await gif(S,v,im.querySelector('img'),box)||await clip(S,v,im.querySelector('img'),box))continue;const c=document.createElement('canvas');c.width=q.width*2;c.height=q.height*2;const x=c.getContext('2d');x.scale(2,2);x.translate(-q.left,-q.top);await walk(im,x);S.addImage({data:c.toDataURL('image/jpeg',.9),x:q.left/I,y:q.top/I,w:q.width/I,h:q.height/I})}}
    }}finally{h.remove()}}
  await save(fname('.pptx'),await patch(await P.write({outputType:'blob'})))},
async csv(){
  const q=v=>/[",\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v,out=[];
  for(const s of deck.slides)for(const e of s.els)if(e.t==='table'){const cs=e.cols.filter(c=>c.type!=='image');if(out.length)out.push('');out.push(cs.map(c=>q(c.name)).join(','));e.rows.forEach((r,i)=>out.push(cs.map(c=>q(String(cellText(e,r,i,c)))).join(',')))}
  if(!out.length)throw Error('This deck has no tables yet. Add a shot list first.');
  await save(fname('-shots.csv'),new Blob(['\ufeff'+out.join('\r\n')],{type:'text/csv'}))},
async json(){
  const images={};for(const u of new Set(JSON.stringify(deck).match(/"(src|poster)":"[al]:[^"]+/g)||[])){const src=u.split('"').pop();try{images[src]=await Store.bytes(src);continue}catch{}const i=await pic(src),c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;c.getContext('2d').drawImage(i,0,0);images[src]=c.toDataURL('image/webp',.9)}
  await save(fname('.json'),new Blob([JSON.stringify({kind:'shot-deck',v:1,deck,images})],{type:'application/json'}))},
async open(file){
  let j;try{j=JSON.parse(await file.text())}catch{}
  if(j?.kind!=='shot-deck'||!Array.isArray(j.deck?.slides))throw Error('That isn’t a deck file exported from here.');
  let t=JSON.stringify(j.deck);
  for(const[src,data]of Object.entries(j.images||{})){const[h,b]=data.split(','),bin=atob(b),a=new Uint8Array(bin.length);for(let i=0;i<a.length;i++)a[i]=bin.charCodeAt(i);const type=h.match(/:(.*?);/)[1],f=new Blob([a],{type}),r=type==='video/mp4'?await Store.put(f):(await Store.addImage(f)).src;t=t.split(`"${src}"`).join(`"${r}"`)}
  return{...JSON.parse(t),id:uid()}}
}})();
