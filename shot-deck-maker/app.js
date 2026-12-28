/* The editor. deck = {id,name,w,h,pal[6],head,body,slides:[{id,bg,notes,els:[]}]} */
const $=s=>document.querySelector(s),stage=$('#stage'),wrap=$('#wrap'),page=$('#page'),ov=$('#ov'),insp=$('#insp');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`),clamp=(v,a,b)=>Math.min(b,Math.max(a,v)),clone=o=>JSON.parse(JSON.stringify(o));
let deck=null,cur=0,sel=[],cell=null,crop=null,editing=null,k=1,zoom=1,undo=[],redo=[],snap='',drag=null,fileFor=null,deckList=[],saveT,sampleNote=false;
const S=()=>deck.slides[cur],el=id=>S().els.find(e=>e.id===id),picked=()=>S().els.filter(e=>sel.includes(e.id));
const color=c=>/^p[0-5]$/.test(c||'')?deck.pal[+c[1]]:(c||'');
const face=f=>f==='head'?deck.head:f==='body'?deck.body:f;
const loadedFonts=new Set();
function font(f){const n=face(f);if(n in FONTS&&!loadedFonts.has(n)){loadedFonts.add(n);const l=document.createElement('link');l.rel='stylesheet';l.href=`https://fonts.googleapis.com/css2?family=${n.replace(/ /g,'+')}${FONTS[n]?':wght@'+FONTS[n]:''}&display=swap`;document.head.append(l)}return`"${String(n).replace(/["\\;]/g,'')}",sans-serif`}
const cellText=(e,r,i,c)=>{const v=r.c[c.id];return c.type==='num'?(v||i+1):(typeof v==='string'?v:'')};

/* ---------- drawing ---------- */
const D=(c,p)=>{const d=document.createElement('div');d.className=c;p?.append(d);return d};
const TX=(t,p)=>{const d=D('tx',p);d.textContent=t;return d};
function place(d,e){Object.assign(d.style,{left:e.x+'px',top:e.y+'px',width:e.w+'px',height:e.h+'px',transform:e.r?`rotate(${e.r}deg)`:'none',opacity:e.o})}
let live=''; // 'edit' or 'show' while drawing a slide that plays video; thumbnails and exports use the still
const playing=(e,mode)=>{live=mode;try{return node(e)}finally{live=''}};
const roll=box=>box.querySelectorAll('video').forEach(v=>{if(v.paused)v.play().catch(()=>{if(!v.muted){v.muted=true;v.play().catch(()=>{})}})});
function vidEl(e){const v=document.createElement('video');v.muted=!(live==='show'&&e.snd);v.loop=v.playsInline=true;v.preload='auto';v.disablePictureInPicture=true;v.poster=Store.url(e.poster);v.dataset.src=e.src;v.src=Store.url(e.src);if(e.snd)v.dataset.snd=1;
  v.addEventListener('error',async()=>{try{Store.urls[e.src]=URL.createObjectURL(await Store.blob(e.src));v.src=Store.urls[e.src];await v.play()}catch(x){console.warn('video',x)}},{once:true});return v}
function putImg(d,e,w,h){
  let i;if(e.vid&&live)i=vidEl(e);else{const src=e.vid?e.poster:e.src;i=document.createElement('img');i.decoding='sync';i.alt='';i.draggable=false;i.dataset.src=src;i.src=Store.url(src)}
  const s=(e.fit==='contain'?Math.min:Math.max)(w/e.iw,h/e.ih)*(e.z||1),W=e.iw*s,H=e.ih*s;
  Object.assign(i.style,{width:W+'px',height:H+'px',left:(w-W)*(e.fx??.5)+'px',top:(h-H)*(e.fy??.5)+'px'});
  if(e.flip){i.style.transform='scaleX(-1)';i.dataset.flip=1}
  if(e.gray||(e.bri??1)!==1||(e.con??1)!==1||(e.sat??1)!==1)i.style.filter=`grayscale(${e.gray||0}) brightness(${e.bri}) contrast(${e.con}) saturate(${e.sat})`;
  d.append(i)}
function node(e){
  const d=D('el '+e.t),s=d.style;d.dataset.id=e.id;place(d,e);
  if('font'in e)Object.assign(s,{fontFamily:font(e.font),fontSize:e.size+'px',color:color(e.color)});
  if(e.t==='text'){Object.assign(s,{fontWeight:e.wt,fontStyle:e.it?'italic':'normal',textDecoration:'none',textTransform:e.up?'uppercase':'none',textAlign:e.al,justifyContent:{top:'flex-start',center:'center',bottom:'flex-end'}[e.va],lineHeight:e.lh,letterSpacing:e.ls?e.ls+'em':'normal',padding:e.pad+'px',borderRadius:e.rad+'px',background:color(e.bg)||'transparent'});const t=TX(e.text,d);if(e.ul)t.style.textDecoration='underline'}
  else if(e.t==='img'){Object.assign(s,{borderRadius:e.rad+'px',background:e.src&&e.fit==='cover'?'transparent':color(e.bg)||'transparent',border:e.bw?`${e.bw}px solid ${color(e.bc)||'transparent'}`:'0'});if(e.src)putImg(d,e,e.w-2*e.bw,e.h-2*e.bw);else{const h=D('hint',d);h.textContent=e.w>240&&e.h>90?'Drop an image, GIF or MP4\nor double-click':'+';h.style.whiteSpace='pre'}}
  else if(e.t==='shape'){
    if(e.kind==='line'||e.kind==='arrow'){const b=e.bw||4,a=e.kind==='arrow',y=e.h/2,hw=a?b*3.2:0,ns='http://www.w3.org/2000/svg',v=document.createElementNS(ns,'svg');v.setAttribute('viewBox',`0 0 ${e.w} ${e.h}`);v.style.cssText='width:100%;height:100%;stroke:none;display:block;overflow:visible';const p=document.createElementNS(ns,'path');p.setAttribute('d',`M0 ${y-b/2}H${e.w-hw}V${y+b/2}H0Z`+(a?`M${e.w-hw} ${y-hw*.6}L${e.w} ${y}L${e.w-hw} ${y+hw*.6}Z`:''));p.style.fill=color(e.fill)||'transparent';v.append(p);d.append(v)}
    else Object.assign(s,{background:color(e.fill)||'transparent',borderRadius:e.kind==='ellipse'?'50%':e.rad+'px',border:e.bw?`${e.bw}px solid ${color(e.bc)||'transparent'}`:'0'})}
  else if(e.t==='swatch'){const c=D('chip',d);c.style.background=color(e.fill);c.style.borderRadius=e.rad+'px';if(e.name||e.hex){const t=TX(e.name+(e.hex?(e.name?'\n':'')+color(e.fill).toUpperCase():''),d);t.dataset.k='name'}}
  else if(e.t==='table'){
    const g=e.cols.map(c=>`minmax(0,${c.w}fr)`).join(' '),row=(cls,f)=>{const r=D('tr '+cls,d);r.style.gridTemplateColumns=g;e.cols.forEach((c,i)=>{const q=D('td',r);q.dataset.c=i;q.style.borderColor=color(e.line)||'transparent';q.style.padding=`${e.size*.35}px ${e.size*.5}px`;f(q,c,i)});return r};
    const h=row('hd',(q,c)=>{q.style.fontWeight=600;TX(c.name,q)});h.dataset.r=-1;h.style.background=color(e.hb)||'transparent';h.style.color=color(e.hc);
    const tot=e.cols.reduce((a,c)=>a+c.w,0);
    e.rows.forEach((r,ri)=>{const n=row('',(q,c)=>{q.style.minHeight=e.rowH+'px';const v=r.c[c.id];if(c.type==='image'){q.classList.add('im');q.style.minHeight=e.rowH+'px';if(v?.src)putImg(q,{...v,fit:'cover',z:v.z||1},e.w*c.w/tot,e.rowH);else{const p=D('hint',q);p.textContent='+';p.style.inset='6px'}}else TX(cellText(e,r,ri,c),q)});n.dataset.r=ri;if(ri%2&&color(e.alt))n.style.background=color(e.alt)})}
  return d}
const domOf=id=>page.querySelector(`:scope>[data-id="${CSS.escape(id)}"]`);
function measure(){for(const e of S().els)if(e.t==='table'){const n=domOf(e.id);if(n)e.h=n.offsetHeight;// pictures fill rows that text made taller
  if(n)n.querySelectorAll('.td.im :is(img,video)').forEach(i=>{const q=i.parentNode,h=q.clientHeight,w=q.clientWidth,r=e.rows[q.parentNode.dataset.r],c=e.cols[q.dataset.c],v=r?.c[c.id];if(v?.iw){const s=Math.max(w/v.iw,h/v.ih)*(v.z||1);Object.assign(i.style,{width:v.iw*s+'px',height:v.ih*s+'px',left:(w-v.iw*s)*(v.fx??.5)+'px',top:(h-v.ih*s)*(v.fy??.5)+'px'})}})}}
// keep the same <img> or <video> across redraws so they don't jump back to their first frame
function keepImgs(old,fresh){const pool=[...old];for(const n of fresh)for(const i of n.querySelectorAll('img,video')){const j=pool.findIndex(o=>o.dataset.src===i.dataset.src);if(j<0)continue;const[o]=pool.splice(j,1);o.style.cssText=i.style.cssText;if(i.dataset.flip)o.dataset.flip=1;else delete o.dataset.flip;i.replaceWith(o)}return fresh}
function draw(){if(!deck)return;page.style.width=deck.w+'px';page.style.height=deck.h+'px';page.style.background=color(S().bg)||'#fff';page.replaceChildren(...keepImgs(page.querySelectorAll('img,video'),S().els.map(e=>playing(e,'edit'))));if(show.hidden)roll(page);measure();fit()}
function redraw(es){for(const e of es){const o=domOf(e.id);if(o)o.replaceWith(...keepImgs(o.querySelectorAll('img,video'),[playing(e,'edit')]))};roll(page);measure();overlay()}
function fit(){const cs=getComputedStyle(stage),w=stage.clientWidth-2*parseFloat(cs.paddingLeft),h=stage.clientHeight-2*parseFloat(cs.paddingTop);k=Math.max(.05,Math.min(w/deck.w,h/deck.h)*zoom);page.style.transform=`scale(${k})`;wrap.style.width=deck.w*k+'px';wrap.style.height=deck.h*k+'px';$('#zlab').textContent=zoom===1?'Fit':Math.round(k*100)+'%';overlay()}
function mini(s,w,mode=''){const m=D('mini'),p=D('page',m),q=w/deck.w;m.style.cssText=`width:${w}px;height:${deck.h*q}px`;p.style.cssText=`width:${deck.w}px;height:${deck.h}px;transform:scale(${q});background:${color(s.bg)||'#fff'}`;p.append(...s.els.map(e=>playing(e,mode)));return m}
const thumbCache=new Map();
function thumbs(){
  const box=$('#thumbs'),row=getComputedStyle(box).flexDirection==='row',w=row?112:Math.max(90,box.clientWidth-20),style=JSON.stringify([deck.pal,deck.head,deck.body,deck.w,deck.h,w]);
  const out=deck.slides.map((s,i)=>{const key=JSON.stringify(s)+style;let c=thumbCache.get(s.id);
    if(!c||c.key!==key){const b=document.createElement('button');b.className='th';b.draggable=true;b.dataset.id=s.id;b.append(mini(s,w));if(s.hide){b.classList.add('off');const o=D('eye',b);o.innerHTML=ic(EYE)}const n=document.createElement('b');b.append(n);c={key,b};thumbCache.set(s.id,c)}
    c.b.lastChild.textContent=i+1;c.b.setAttribute('aria-label','Slide '+(i+1)+(s.hide?', hidden from public view':''));c.b.setAttribute('aria-current',i===cur);return c.b});
  const same=out.length===box.children.length&&out.every((b,i)=>box.children[i]===b);
  if(!same){const f=document.activeElement?.closest?.('.th')?.dataset.id;box.replaceChildren(...out);if(f)box.querySelector(`[data-id="${f}"]`)?.focus()}}
const bounds=es=>{const a=es.map(e=>{const t=e.r*Math.PI/180,c=Math.abs(Math.cos(t)),s=Math.abs(Math.sin(t)),w=e.w*c+e.h*s,h=e.w*s+e.h*c,x=e.x+e.w/2-w/2,y=e.y+e.h/2-h/2;return[x,y,x+w,y+h]});const x=Math.min(...a.map(b=>b[0])),y=Math.min(...a.map(b=>b[1]));return{x,y,w:Math.max(...a.map(b=>b[2]))-x,h:Math.max(...a.map(b=>b[3]))-y}};
function overlay(){
  ov.replaceChildren();if(!deck)return;const es=picked();
  const bx=(e,c='')=>{const b=D('bx '+c,ov);b.style.cssText=`left:${e.x*k}px;top:${e.y*k}px;width:${e.w*k}px;height:${e.h*k}px;transform:rotate(${e.r||0}deg)`;return b};
  const H=(b,hx,hy,cls='')=>{const h=D('h '+cls,b);h.dataset.h=hx+','+hy;h.style.left=(hx+1)*50+'%';h.style.top=(hy+1)*50+'%';h.style.cursor=cls?'grab':!hx?'ns-resize':!hy?'ew-resize':hx===hy?'nwse-resize':'nesw-resize';return h};
  if(crop){const e=el(crop);if(e)bx(e,'cr');return}
  if(es.length===1){const e=es[0],b=bx(e,e.lock?'lk':'');
    if(!e.lock&&editing?.id!==e.id){const small=e.w*k<44||e.h*k<44;for(const hx of[-1,0,1])for(const hy of[-1,0,1]){if(!hx&&!hy)continue;if(e.t==='table'&&hy)continue;if(e.t==='shape'&&/line|arrow/.test(e.kind)&&hy)continue;if(small&&(!hx||!hy)&&e.t!=='table'&&!/line|arrow/.test(e.kind))continue;H(b,hx,hy)}
      if(e.t!=='table'){const r=H(b,0,-1,'rot');r.dataset.h='rot';r.style.top='-24px'}}
    if(cell&&e.t==='table'){const q=cellNode();if(q&&!e.r){const a=q.getBoundingClientRect(),o=ov.getBoundingClientRect(),c=D('cell',ov);c.style.cssText=`left:${a.left-o.left}px;top:${a.top-o.top}px;width:${a.width}px;height:${a.height}px`}}}
  else if(es.length){es.forEach(e=>bx(e,e.lock?'lk':'').style.borderWidth='1px');if(!es.some(e=>e.lock)){const b=bx(bounds(es));for(const a of[-1,1])for(const c of[-1,1])H(b,a,c)}}}
const cellNode=()=>domOf(sel[0])?.querySelector(`[data-r="${cell.r}"]>[data-c="${cell.c}"]`);

/* ---------- history and saving ---------- */
function status(t){const b=$('#status');if(/^(Not saved|View only)/.test(t)&&b.textContent!==t)toast(t);b.textContent=t}
function commit(ui=true){
  if(!deck)return;const j=JSON.stringify(deck);
  if(j!==snap){undo.push(snap);if(undo.length>120)undo.shift();redo=[];snap=j;queueSave()}
  thumbs();chrome();if(ui)panel()}
function queueSave(){clearTimeout(saveT);status('Editing…');saveT=setTimeout(()=>{saveT=0;Store.save(deck,status)},700)}
function flush(){if(saveT){clearTimeout(saveT);saveT=0;Store.save(deck,status)}}
function step(a,b){if(editing)editing.done();if(!a.length)return;b.push(snap);const sid=S().id;snap=a.pop();deck=JSON.parse(snap);cur=Math.max(0,deck.slides.findIndex(s=>s.id===sid));if(cur>=deck.slides.length)cur=0;sel=sel.filter(el);cell=null;crop=null;draw();thumbs();chrome();panel();queueSave()}
function chrome(){$('#deckName').textContent=deck.name;document.title=deck.name;$('#undo').disabled=!undo.length;$('#redo').disabled=!redo.length;$('[data-sl=del]').disabled=deck.slides.length<2;$('[data-sl=up]').disabled=!cur;$('[data-sl=down]').disabled=cur===deck.slides.length-1}
function go(i){if(editing)editing.done();cur=clamp(i,0,deck.slides.length-1);sel=[];cell=null;crop=null;zoom=1;draw();thumbs();chrome();panel();$('.th[aria-current=true]')?.scrollIntoView({block:'nearest',inline:'nearest'})}
function pick(ids){if(ids.join()!==sel.join())cell=null;sel=ids;crop=null;overlay();panel()}
let toastT;function toast(t,hold){const b=$('#toast');b.textContent=t;b.hidden=false;clearTimeout(toastT);if(!hold)toastT=setTimeout(()=>b.hidden=true,3800)}
const attempt=async f=>{try{await f()}catch(e){console.warn(e);toast(e.message||'That didn’t work.')}};
function setDeck(d){
  deck=d;cur=0;sel=[];cell=crop=null;undo=[];redo=[];zoom=1;$('#loading').hidden=true;wrap.hidden=false;draw();snap=JSON.stringify(deck);thumbs();chrome();panel();
  try{localStorage.setItem('sdm-last',d.id)}catch{}
  let pend,t;const apply=()=>{
    if(!pend||deck.id!==d.id)return;const quiet=!Store.busy&&!saveT&&Date.now()-Store.lastFlush>3500&&!drag&&!editing&&!insp.contains(document.activeElement);
    if(!quiet){clearTimeout(t);t=setTimeout(apply,2000);return}
    if(Store.dirty(deck))return;const{m,by}=pend;pend=null;
    const inc=Store.adopt(clone(m),by);inc.id=deck.id;if(!inc.slides.length||canon(inc)===canon(deck))return;
    const sid=S().id;deck=inc;cur=Math.max(0,deck.slides.findIndex(s=>s.id===sid));sel=sel.filter(el);cell=null;draw();snap=JSON.stringify(deck);thumbs();chrome();panel()};
  Store.watch(d.id,(m,by)=>{pend={m,by};apply()})}
async function openDeck(id){flush();while(Store.busy)await new Promise(r=>setTimeout(r,60));const d=await Store.load(id);if(!d||!d.slides.length){toast('That deck couldn’t be opened.');return}setDeck(d);status(Store.mode==='db'?'Saved':'Saved in this browser')}
async function startDeck(d){flush();while(Store.busy)await new Promise(r=>setTimeout(r,60));Store.forget();setDeck(d);snap=JSON.stringify(deck);queueSave()}

/* ---------- element changes ---------- */
const expand=ids=>{const g=new Set(S().els.filter(e=>ids.includes(e.id)&&e.g).map(e=>e.g));return S().els.filter(e=>ids.includes(e.id)||g.has(e.g)).map(e=>e.id)};
function add(es){S().els.push(...es);sel=es.map(e=>e.id);cell=null;draw();commit()}
function scaleEl(e,q){e.w*=q;e.h*=q;for(const p of['size','rad','bw','pad','rowH'])if(e[p])e[p]*=q}
function copies(es){const m={};return es.map(e=>{const c=clone(e);c.id=uid();if(c.g)c.g=m[c.g]??=uid();return c})}
const round=es=>es.forEach(e=>{for(const p of['x','y','w','h','size','rowH'])if(e[p]!=null)e[p]=Math.round(e[p]*10)/10});
const acts={
 del(){if(!sel.length)return;S().els=S().els.filter(e=>!sel.includes(e.id));sel=[];cell=null;draw();commit()},
 dup(){if(sel.length)add(copies(picked()).map(e=>({...e,x:e.x+30,y:e.y+30,lock:false})))},
 group(){const g=uid();picked().forEach(e=>e.g=g);commit()},ungroup(){picked().forEach(e=>delete e.g);commit()},
 lock(){const v=!picked().every(e=>e.lock);picked().forEach(e=>e.lock=v);overlay();commit()},
 front(){S().els=[...S().els.filter(e=>!sel.includes(e.id)),...picked()];draw();commit()},
 back(){S().els=[...picked(),...S().els.filter(e=>!sel.includes(e.id))];draw();commit()},
 fwd(){const a=S().els;for(let i=a.length-2;i>=0;i--)if(sel.includes(a[i].id)&&!sel.includes(a[i+1].id))[a[i],a[i+1]]=[a[i+1],a[i]];draw();commit()},
 bwd(){const a=S().els;for(let i=1;i<a.length;i++)if(sel.includes(a[i].id)&&!sel.includes(a[i-1].id))[a[i],a[i-1]]=[a[i-1],a[i]];draw();commit()},
 replace(){fileFor={id:sel[0]};$('#file').click()},
 snd(){const o=media();o.snd=!o.snd;commit()},
 client(){hideSlide(cur)},pubexport(){publicDialog()},
 preview(){const l=deck.slides.map((s,i)=>i).filter(i=>!deck.slides[i].hide);if(!l.length){toast('Every slide is hidden. Show at least one first.');return}startShow(l,Math.max(0,l.indexOf(cur)))},
 crop(){crop=crop?null:sel[0];overlay();panel()},
 flip(){picked().forEach(e=>e.flip=!e.flip);redraw(picked());commit()},
 resetimg(){picked().forEach(e=>Object.assign(e,{gray:0,bri:1,con:1,sat:1,z:1,fx:.5,fy:.5,flip:false}));redraw(picked());commit()},
 fill(){const e=el(sel[0]);Object.assign(e,{x:0,y:0,w:deck.w,h:deck.h,r:0});draw();commit()},
 clearimg(){picked().forEach(e=>{plain(e);e.src=''});redraw(picked());commit()},
 mosaic(){const es=picked().filter(e=>e.t==='img'),b=es.length===S().els.filter(e=>e.t==='img').length?{x:0,y:0,w:deck.w,h:deck.h}:bounds(es);mosaic(es,b);draw();commit()},
 pull(){pull(el(sel[0]))},pulldeck(){pull(el(sel[0]),true)},
 ...Object.fromEntries(['l','c','r','t','m','b'].map(a=>['al_'+a,()=>{const es=picked(),B=es.length>1?bounds(es):{x:0,y:0,w:deck.w,h:deck.h};for(const e of es){const b=bounds([e]),dx={l:B.x-b.x,c:B.x+B.w/2-b.x-b.w/2,r:B.x+B.w-b.x-b.w}[a]||0,dy={t:B.y-b.y,m:B.y+B.h/2-b.y-b.h/2,b:B.y+B.h-b.y-b.h}[a]||0;e.x+=dx;e.y+=dy}draw();commit()}])),
 dist_h(){dist('x','w')},dist_v(){dist('y','h')},
 slidebg(){fileFor={bg:1};$('#file').click()},
 /* table */
 rowa(){rowOp((e,i)=>e.rows.splice(i+1,0,{id:uid(),c:Object.fromEntries(e.cols.map(c=>[c.id,'']))}),1)},
 rowd(){const e=el(sel[0]);if(e.rows.length<2)return;rowOp((e,i)=>e.rows.splice(i,1),0)},
 rowdup(){rowOp((e,i)=>{const r=clone(e.rows[i]);r.id=uid();e.rows.splice(i+1,0,r)},1)},
 rowu(){rowOp((e,i)=>{if(i)[e.rows[i],e.rows[i-1]]=[e.rows[i-1],e.rows[i]]},-1)},
 rown(){rowOp((e,i)=>{if(i<e.rows.length-1)[e.rows[i],e.rows[i+1]]=[e.rows[i+1],e.rows[i]]},1)},
 cola(){colOp((e,i)=>{const c={id:uid(),name:'New column',w:1,type:'text'};e.cols.splice(i+1,0,c);e.rows.forEach(r=>r.c[c.id]='')},1)},
 cold(){colOp((e,i)=>{if(e.cols.length<2)return;const[c]=e.cols.splice(i,1);e.rows.forEach(r=>delete r.c[c.id])},0)},
 coll(){colOp((e,i)=>{if(i)[e.cols[i],e.cols[i-1]]=[e.cols[i-1],e.cols[i]]},-1)},
 colr(){colOp((e,i)=>{if(i<e.cols.length-1)[e.cols[i],e.cols[i+1]]=[e.cols[i+1],e.cols[i]]},1)},
 cellimg(){fileFor={cell:{...cell},id:sel[0]};$('#file').click()},cellclear(){const e=el(sel[0]);e.rows[cell.r].c[e.cols[cell.c].id]='';redraw([e]);commit()},
 split(){const e=el(sel[0]),n=domOf(e.id),keep=[...n.children].filter(r=>r.dataset.r>=0&&e.y+r.offsetTop+r.offsetHeight<=deck.h-20).length||1;const s=clone(S());s.id=uid();s.els=copies(S().els);const t=s.els[S().els.indexOf(e)];t.rows=t.rows.slice(keep);e.rows=e.rows.slice(0,keep);
  const off=t.cols.find(c=>c.type==='num');if(off)t.rows.forEach((r,i)=>r.c[off.id]||=String(keep+i+1));deck.slides.splice(cur+1,0,s);cell=null;draw();commit();toast('Moved the remaining rows to a new slide.')},
 boards(){const e=el(sel[0]),im=e.cols.find(c=>c.type==='image'),long=e.cols.filter(c=>c.type==='text').sort((a,b)=>b.w-a.w)[0],picks=e.cols.filter(c=>c.type==='pick').slice(0,3),out=[];
  for(let i=0;i<e.rows.length;i+=6){const rs=e.rows.slice(i,i+6);const els=board(6,rs.map((r,j)=>({img:im&&r.c[im.id]?.src?r.c[im.id]:{},cap:[`${cellText(e,r,i+j,e.cols[0])}. ${picks.map(p=>r.c[p.id]).filter(Boolean).join(', ')}`,long?r.c[long.id]:''].join('\n')}))).slice(0,rs.length*2);const s=slide([head(80,50,1100,70,'Storyboard',{size:56}),...els]);adapt(s);out.push(s)}
  deck.slides.splice(cur+1,0,...out);commit(false);go(cur+1);toast('Storyboard added from the shot list.')}
};
const hideSlide=i=>{const s=deck.slides[i];if(s.hide)delete s.hide;else s.hide=true;commit()};
function dist(p,d){const es=picked().sort((a,b)=>a[p]-b[p]);if(es.length<3)return;const L=es.at(-1),tot=es.reduce((a,e)=>a+e[d],0),gap=(L[p]+L[d]-es[0][p]-tot)/(es.length-1);let at=es[0][p];for(const e of es){e[p]=at;at+=e[d]+gap}draw();commit()}
function rowOp(f,mv){const e=el(sel[0]);if(!e)return;const i=cell&&cell.r>=0?cell.r:e.rows.length-1;f(e,i);cell={r:clamp(i+mv,0,e.rows.length-1),c:cell?.c||0};redraw([e]);commit()}
function colOp(f,mv){const e=el(sel[0]);if(!e)return;const i=cell?.c??e.cols.length-1;f(e,i);cell={r:cell?.r??0,c:clamp(i+mv,0,e.cols.length-1)};redraw([e]);commit()}
function mosaic(es,b,g=10){ // justified rows that fill box b
  const n=es.length;if(!n)return;let best;
  for(let r=1;r<=n;r++){const rows=Array.from({length:r},()=>[]);es.forEach((e,i)=>rows[Math.floor(i*r/n)].push(e));
    const hs=rows.map(R=>(b.w-g*(R.length-1))/R.reduce((a,e)=>a+(e.src?e.iw/e.ih:e.w/e.h),0)),H=hs.reduce((a,c)=>a+c,0),off=Math.abs(Math.log(H/(b.h-g*(r-1))));if(!best||off<best.off)best={rows,hs,H,off}}
  let y=b.y;const f=(b.h-g*(best.rows.length-1))/best.H;best.rows.forEach((R,i)=>{const h=best.hs[i]*f;let x=b.x;for(const e of R){const w=best.hs[i]*(e.src?e.iw/e.ih:e.w/e.h);Object.assign(e,{x,y,w,h,r:0});x+=w+g}y+=h+g});round(es)}
async function pull(e,all){ // k-means on a small copy of the picture
  await attempt(async()=>{const im=await Exp.pic(e.vid?e.poster:e.src),c=document.createElement('canvas');c.width=c.height=56;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(im,0,0,56,56);const d=x.getImageData(0,0,56,56).data,px=[];for(let i=0;i<d.length;i+=4)if(d[i+3]>200)px.push([d[i],d[i+1],d[i+2]]);
    const lum=p=>p[0]*.3+p[1]*.59+p[2]*.11,D2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2;const mid=px[px.length>>1];let cs=[mid];while(cs.length<6)cs.push(px.reduce((b,p)=>{const v=Math.min(...cs.map(q=>D2(p,q)));return v>b[0]?[v,p]:b},[-1,mid])[1]);
    for(let t=0;t<10;t++){const s=cs.map(()=>[0,0,0,0]);for(const p of px){let bi=0,bv=1e9;cs.forEach((q,i)=>{const v=D2(p,q);if(v<bv)bv=v,bi=i});const a=s[bi];a[0]+=p[0];a[1]+=p[1];a[2]+=p[2];a[3]++}cs=s.map((a,i)=>a[3]?[a[0]/a[3],a[1]/a[3],a[2]/a[3]]:cs[i])}
    const hx=cs.sort((a,b)=>lum(a)-lum(b)).map(p=>'#'+p.map(v=>Math.round(v).toString(16).padStart(2,'0')).join(''));
    if(all){const sat=h=>{const v=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));return Math.max(...v)-Math.min(...v)};const m=hx.slice(1,5).sort((a,b)=>sat(b)-sat(a));deck.pal=[hx[0],hx[5],...m];draw();commit();toast('Deck colours now come from this image.');return}
    const w=Math.min(130,e.w/6-8),y=e.y+e.h+14+w*1.35>deck.h?Math.max(10,e.y+e.h-w*1.35-14):e.y+e.h+14,g=uid();add(hx.map((h,i)=>mk.swatch(e.x+i*(w+8),y,w,w*1.35,h,'',{size:16,g})))})}
function adapt(s){if(deck.w===1600&&deck.h===900)return s;resize(s.els,1600,900,deck.w,deck.h);return s}
function resize(els,w,h,W,H){const q=Math.min(W/w,H/h),ox=(W-w*q)/2,oy=(H-h*q)/2;for(const e of els){const full=e.x<=0&&e.y<=0&&e.x+e.w>=w&&e.y+e.h>=h;if(full){Object.assign(e,{x:0,y:0,w:W,h:H});continue}e.x=e.x*q+ox;e.y=e.y*q+oy;scaleEl(e,q)}round(els)}

/* ---------- images and video in ---------- */
const plain=e=>{for(const p of['gif','vid','poster','dur','at','snd'])delete e[p];return e};
const media=()=>{const e=el(sel[0]);return cell&&e?.t==='table'?e.rows[cell.r]?.c[e.cols[cell.c].id]:e}; // the picked frame, or the picture in the picked cell
async function takeFiles(files,at){
  files=[...files].filter(f=>f.type.startsWith('image/')||/\.(heic|avif|jpe?g|png|webp|gif)$/i.test(f.name)||f.type.startsWith('video/')||VIDEO.test(f.name));if(!files.length){toast('Those files aren’t images or MP4 video.');return}
  const sl=S(),t=at||{},got=[];let err='';
  for(let i=0;i<files.length;i++){toast(`Adding file ${i+1} of ${files.length}…`,1);try{got.push(await Store.addImage(files[i]))}catch(e){console.warn(e);err=e.message||'That file couldn’t be added.'}}
  if(err)toast(err);else $('#toast').hidden=true;if(!got.length)return;
  if(sl!==S()&&!deck.slides.includes(sl))return;const E=id=>sl.els.find(e=>e.id===id);
  const setPic=(e,p)=>Object.assign(plain(e),p,{fx:.5,fy:.5,z:1});let q=[...got],ids=[];
  if(t.bg){const e=mk.img(0,0,deck.w,deck.h,'',{...q.shift(),lock:true});sl.els.unshift(e);ids.push(e.id)}
  else if(t.cell&&E(t.id)){const e=E(t.id),im=e.cols[t.cell.c];for(let r=t.cell.r;r<e.rows.length&&q.length;r++)e.rows[r].c[im.id]=q.shift();ids=[e.id]}
  else if(t.id&&E(t.id)?.t==='img'){setPic(E(t.id),q.shift());ids.push(t.id)}
  for(const e of sl.els)if(q.length&&e.t==='img'&&!e.src){setPic(e,q.shift());ids.push(e.id)}
  if(q.length){const fresh=q.map((p,i)=>{const s=Math.min(700/p.iw,560/p.ih),w=p.iw*s,h=p.ih*s,cx=t.x??deck.w/2,cy=t.y??deck.h/2;return mk.img(cx-w/2+i*30,cy-h/2+i*30,w,h,'',p)});
    if(q.length>1&&!sl.els.length)mosaic(fresh,{x:0,y:0,w:deck.w,h:deck.h});sl.els.push(...fresh);round(fresh);ids.push(...fresh.map(e=>e.id))}
  if(sl===S()){sel=ids;if(!t.cell)cell=null;draw()}commit()}
$('#file').onchange=e=>{const f=[...e.target.files];e.target.value='';if(f.length)takeFiles(f,fileFor);fileFor=null};
$('#file').addEventListener('cancel',()=>fileFor=null);
const pt=e=>{const r=page.getBoundingClientRect();return{x:(e.clientX-r.left)/k,y:(e.clientY-r.top)/k}};
function target(e){const n=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('.el');if(!n||!page.contains(n))return null;const o=el(n.dataset.id);if(!o)return null;const q=document.elementFromPoint(e.clientX,e.clientY).closest('.td.im');return o.t==='img'?{n,at:{id:o.id}}:o.t==='table'&&q?{n:q,at:{id:o.id,cell:{r:+q.parentNode.dataset.r,c:+q.dataset.c}}}:null}
stage.ondragover=e=>{e.preventDefault();document.querySelector('.drop')?.classList.remove('drop');target(e)?.n.classList.add('drop')};
stage.ondragleave=()=>document.querySelector('.drop')?.classList.remove('drop');
stage.ondrop=e=>{e.preventDefault();document.querySelector('.drop')?.classList.remove('drop');if(!e.dataTransfer.files.length){if(!e.dataTransfer.types.includes('text/slide'))toast('Save the file to your computer first, then drop it here.');return}takeFiles(e.dataTransfer.files,target(e)?.at||pt(e))};
addEventListener('dragover',e=>e.preventDefault());addEventListener('drop',e=>e.preventDefault());

/* ---------- pointer ---------- */
const SN=7;
function snapTo(vals,axis,skip){const c=axis==='x'?[0,deck.w/2,deck.w,80,deck.w-80]:[0,deck.h/2,deck.h,80,deck.h-80];for(const e of S().els)if(!skip.includes(e.id)&&!e.r){const a=e[axis],d=axis==='x'?e.w:e.h;c.push(a,a+d/2,a+d)}
  let b=null;for(const v of vals)for(const q of c){const d=q-v;if(Math.abs(d)<SN/k&&(!b||Math.abs(d)<Math.abs(b.d)))b={d,q}}return b}
function guide(axis,q){const g=D('gd',ov);g.style.cssText=axis==='x'?`left:${q*k}px;top:0;width:1px;height:100%`:`top:${q*k}px;left:0;height:1px;width:100%`}
stage.addEventListener('pointerdown',e=>{
  if(!deck||e.button)return;if(e.target.closest('.opts')||e.target.closest('[contenteditable]'))return;
  if(editing)editing.done();$('#menu').hidden=true;stage.focus({preventScroll:true});
  const h=e.target.closest('.h'),p=pt(e);
  const start=(type,o)=>{drag={type,sx:p.x,sy:p.y,cx:e.clientX,cy:e.clientY,moved:false,orig:clone(picked()),...o};stage.setPointerCapture(e.pointerId)};
  if(h){start(h.dataset.h==='rot'?'rot':'size',{hd:h.dataset.h.split(',').map(Number)});e.preventDefault();return}
  const n=e.target.closest('.el'),o=n&&page.contains(n)?el(n.dataset.id):null;
  if(crop){if(o?.id===crop){start('pan');return}crop=null;overlay();panel()}
  const td=e.target.closest('.td'),was=o&&sel.length===1&&sel[0]===o.id;
  if(o){const inSel=sel.includes(o.id);
    if(e.shiftKey){const g=expand([o.id]);pick(inSel?sel.filter(i=>!g.includes(i)):[...sel,...g]);if(!sel.length)return}
    else if(!inSel)pick(expand([o.id]));
    if(o.lock){start('mq',{base:[],click:o.id});return}
    start('move',{was,td:td&&{r:+td.parentNode.dataset.r,c:+td.dataset.c},id:o.id})}
  else{if(!e.shiftKey)pick([]);start('mq',{base:e.shiftKey?sel:[]})}
});
stage.addEventListener('pointermove',e=>{
  if(!drag)return;const p=pt(e);let dx=p.x-drag.sx,dy=p.y-drag.sy;
  if(!drag.moved&&Math.hypot(e.clientX-drag.cx,e.clientY-drag.cy)<4)return;
  if(!drag.moved){drag.moved=true;if(drag.type==='move'&&e.altKey){const c=copies(drag.orig);S().els.push(...c);sel=c.map(x=>x.id);drag.orig=clone(c);draw()}}
  const es=picked(),O=drag.orig,G=[];
  if(drag.type==='move'){
    if(e.shiftKey)Math.abs(dx)>Math.abs(dy)?dy=0:dx=0;const b=bounds(O);
    if(!(e.metaKey||e.ctrlKey)){const sx=snapTo([b.x+dx,b.x+b.w/2+dx,b.x+b.w+dx],'x',sel),sy=snapTo([b.y+dy,b.y+b.h/2+dy,b.y+b.h+dy],'y',sel);if(sx&&!(e.shiftKey&&!dx)){dx+=sx.d;G.push(['x',sx.q])}if(sy&&!(e.shiftKey&&!dy)){dy+=sy.d;G.push(['y',sy.q])}}
    es.forEach((a,i)=>{if(a.lock)return;a.x=O[i].x+dx;a.y=O[i].y+dy;place(domOf(a.id),a)});overlay();G.forEach(g=>guide(...g))}
  else if(drag.type==='size'){const[hx,hy]=drag.hd;
    if(es.length>1){const b=bounds(O),ax=hx<0?b.x+b.w:b.x,ay=hy<0?b.y+b.h:b.y,q=Math.max(.05,((b.w+hx*dx)/b.w+(b.h+hy*dy)/b.h)/2);es.forEach((a,i)=>{Object.assign(a,clone(O[i]));a.x=ax+(a.x-ax)*q;a.y=ay+(a.y-ay)*q;scaleEl(a,q)});redraw(es)}
    else{const a=es[0],o=O[0],t=o.r*Math.PI/180,c=Math.cos(t),s=Math.sin(t);let lx=dx*c+dy*s,ly=-dx*s+dy*c;
      if(!o.r&&!(e.metaKey||e.ctrlKey)){if(hx){const q=snapTo([(hx>0?o.x+o.w:o.x)+lx],'x',sel);if(q){lx+=q.d;G.push(['x',q.q])}}if(hy){const q=snapTo([(hy>0?o.y+o.h:o.y)+ly],'y',sel);if(q){ly+=q.d;G.push(['y',q.q])}}}
      let w=Math.max(16,o.w+hx*lx),h=Math.max(12,o.h+hy*ly);if(e.shiftKey&&hx&&hy){const q=Math.max(w/o.w,h/o.h);w=o.w*q;h=o.h*q}
      const mx=hx*(w-o.w)/2,my=hy*(h-o.h)/2,X=o.x+o.w/2+mx*c-my*s,Y=o.y+o.h/2+mx*s+my*c;a.w=w;a.h=h;a.x=X-w/2;a.y=Y-h/2;redraw([a]);G.forEach(g=>guide(...g))}}
  else if(drag.type==='rot'){const a=es[0];let d=Math.atan2(p.y-(a.y+a.h/2),p.x-(a.x+a.w/2))*180/Math.PI+90;const q=Math.round(d/15)*15;if(e.shiftKey||Math.abs(d-Math.round(d/90)*90)<3)d=e.shiftKey?q:Math.round(d/90)*90;a.r=Math.round(((d+540)%360-180)*10)/10;place(domOf(a.id),a);overlay()}
  else if(drag.type==='pan'){const a=el(crop),o=O[0],s=(a.fit==='contain'?Math.min:Math.max)(a.w/a.iw,a.h/a.ih)*a.z,rx=a.w-a.iw*s,ry=a.h-a.ih*s;if(Math.abs(rx)>1)a.fx=clamp(o.fx+dx/rx,0,1);if(Math.abs(ry)>1)a.fy=clamp(o.fy+dy/ry,0,1);redraw([a])}
  else if(drag.type==='mq'){const x=Math.min(p.x,drag.sx),y=Math.min(p.y,drag.sy),w=Math.abs(dx),h=Math.abs(dy);sel=[...new Set([...drag.base,...expand(S().els.filter(a=>{const b=bounds([a]);return!a.lock&&b.x<x+w&&b.x+b.w>x&&b.y<y+h&&b.y+b.h>y}).map(a=>a.id))])];overlay();D('mq',ov).style.cssText=`left:${x*k}px;top:${y*k}px;width:${w*k}px;height:${h*k}px`}
});
function endDrag(e){if(!drag)return;const d=drag;drag=null;
  if(d.moved){if(d.type==='mq'){overlay();panel()}else{round(picked());draw();commit()}}
  else if(d.type==='move'&&e.type==='pointerup'&&!e.shiftKey){const o=el(d.id);if(d.was&&d.td&&o.t==='table'){cell=d.td;overlay();panel()}}}
stage.addEventListener('pointerup',endDrag);stage.addEventListener('pointercancel',endDrag);
stage.addEventListener('dblclick',e=>{
  if(!deck||editing)return;const hit=document.elementsFromPoint(e.clientX,e.clientY).find(n=>page.contains(n)&&n!==page),n=hit?.closest('.el');if(!n)return;const o=el(n.dataset.id);if(!o||o.lock)return;pick([o.id]);
  if(o.t==='table'){const td=hit.closest('.td');if(td){cell={r:+td.parentNode.dataset.r,c:+td.dataset.c};editCell()}}
  else if(o.t==='text'||o.t==='swatch')editText(o);else if(o.t==='img'){if(o.src)acts.crop();else acts.replace()}});
stage.addEventListener('wheel',e=>{
  if(crop){e.preventDefault();const a=el(crop);a.z=clamp(a.z*(1-e.deltaY*.002),1,6);redraw([a]);clearTimeout(stage.wt);stage.wt=setTimeout(commit,300)}
  else if(e.ctrlKey||e.metaKey){e.preventDefault();zoom=clamp(zoom*(1-e.deltaY*.01),.3,6);fit()}},{passive:false});
$('#zoom').onclick=e=>{const z=e.target.closest('button')?.dataset.z;if(z==null)return;zoom=z==='0'?1:clamp(zoom*(z>0?1.25:.8),.3,6);fit()};

/* ---------- typing on the slide ---------- */
function editable(t,id,done){
  t.contentEditable='true';t.classList.add('editing');t.focus();getSelection().selectAllChildren(t);
  const fin=save=>{if(!editing)return;editing=null;t.contentEditable='false';t.classList.remove('editing');ov.querySelector('.opts')?.remove();done(save?t.innerText.replace(/\n$/,'').replace(/\u00a0/g,' '):null)};
  editing={id,t,done:()=>fin(true)};
  t.onblur=()=>fin(true);t.onpaste=e=>{e.preventDefault();e.stopPropagation();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'))};
  t.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();fin(true);stage.focus()}
    else if(e.key==='Enter'&&e.shiftKey===false&&cell){e.preventDefault();fin(true);stage.focus()}
    else if(e.key==='Tab'){e.preventDefault();fin(true);if(cell)moveCell(e.shiftKey?-1:1,true);else stage.focus()}
    else if((e.metaKey||e.ctrlKey)&&/^[biu]$/.test(e.key))e.preventDefault()}}
function editText(o){const t=domOf(o.id).querySelector('.tx');if(!t){toast('Turn on the label in the panel to edit it.');return}
  if(o.t==='swatch')t.textContent=o.name;overlay();
  editable(t,o.id,v=>{o[o.t==='swatch'?'name':'text']=v;if(o.t==='text'&&t.scrollHeight+2*o.pad>o.h){const g=t.scrollHeight+2*o.pad-o.h;if(o.va==='bottom')o.y-=g;else if(o.va==='center')o.y-=g/2;o.h+=g}redraw([o]);commit()})}
function editCell(){const o=el(sel[0]),c=o.cols[cell.c],r=o.rows[cell.r];if(c.type==='image'&&r){acts.cellimg();return}
  const n=cellNode(),t=n.querySelector('.tx'),set=v=>{if(r)r.c[c.id]=c.type==='num'&&v===String(cell.r+1)?'':v;else c.name=v};
  overlay();editable(t,o.id,v=>{set(v);redraw([o]);commit()});
  if(r&&c.type==='pick'&&c.opts?.length){const a=n.getBoundingClientRect(),q=ov.getBoundingClientRect(),m=D('opts',ov);m.style.left=clamp(a.left-q.left,0,Math.max(0,q.width-232))+'px';const up=a.bottom-q.top>q.height*.7;m.style[up?'bottom':'top']=(up?q.bottom-a.top+4:a.bottom-q.top+4)+'px';
    c.opts.forEach(v=>{const b=document.createElement('button');b.textContent=v;b.onpointerdown=e=>{e.preventDefault();e.stopPropagation();t.textContent=v;editing.done();stage.focus()};m.append(b)})}}
function moveCell(d,edit){const o=el(sel[0]);let i=(cell.r+1)*o.cols.length+cell.c+d;if(i>=(o.rows.length+1)*o.cols.length){acts.rowa();cell={r:o.rows.length-1,c:0}}else if(i>=0)cell={r:Math.floor(i/o.cols.length)-1,c:i%o.cols.length};overlay();panel();if(edit&&o.cols[cell.c].type!=='image')editCell();else stage.focus()}

/* ---------- properties panel ---------- */
const IC={al_l:'M3 2v12M5 5h8M5 10h5',al_c:'M8 2v12M4 5h8M5.5 10h5',al_r:'M13 2v12M3 5h8M6 10h5',al_t:'M2 3h12M5 5v8M10 5v5',al_m:'M2 8h12M5 4v8M10 5.5v5',al_b:'M2 13h12M5 3v8M10 6v5',dist_h:'M2 2v12M14 2v12M6.5 5h3v6h-3z',dist_v:'M2 2h12M2 14h12M5 6.5h6v3H5z',left:'M3 4h10M3 8h6M3 12h8',center:'M3 4h10M5 8h6M4 12h8',right:'M3 4h10M7 8h6M5 12h8',top:'M3 2h10M8 5v9M5 8l3-3 3 3',middle:'M2 8h12M8 1v4M8 15v-4',bottom:'M3 14h10M8 2v9M5 8l3 3 3-3'};
const EYE='M2 2l12 12M6.5 4.2A6.6 6.6 0 018 4c3.5 0 5.6 2.6 6.4 4a10 10 0 01-1.9 2.3M4.2 5.2A10 10 0 001.6 8C2.4 9.4 4.5 12 8 12a6.5 6.5 0 003-.7M6.6 6.6a2 2 0 002.8 2.8';
const ic=(p)=>`<svg viewBox="0 0 16 16"><path d="${p}"/></svg>`;
const get=(o,key)=>o?.[key];
const F={
 num:(l,key,v,o={})=>`<label class="f">${l}<input type="number" id="f-${o.s||'e'}-${key}" data-s="${o.s||'e'}" data-key="${key}" data-ty="num" value="${v==null?'':Math.round(v*100)/100}" step="${o.step||1}" ${o.min!=null?`min="${o.min}"`:''} ${o.max!=null?`max="${o.max}"`:''}></label>`,
 range:(l,key,v,a,b,st=.01,s='e')=>`<label class="f">${l}<input type="range" id="f-${s}-${key}" data-s="${s}" data-key="${key}" data-ty="num" min="${a}" max="${b}" step="${st}" value="${v}"></label>`,
 text:(l,key,v,s='e')=>`<label class="f">${l}<input type="text" id="f-${s}-${key}" data-s="${s}" data-key="${key}" value="${esc(v)}"></label>`,
 area:(l,key,v,s='e')=>`<label>${l?`<h2>${l}</h2>`:''}<textarea id="f-${s}-${key}" aria-label="${l||'Text'}" data-s="${s}" data-key="${key}">${esc(v)}</textarea></label>`,
 sel:(l,key,v,opts,s='e')=>`<label class="f">${l}<select id="f-${s}-${key}" data-s="${s}" data-key="${key}" ${/^\d/.test(opts[0][0])?'data-ty="num"':''}>${opts.map(([a,b])=>`<option value="${esc(a)}" ${String(a)===String(v)?'selected':''}>${esc(b)}</option>`).join('')}</select></label>`,
 fonts:(l,key,v,s='e')=>F.sel(l,key,v,[...(s==='e'?[['head','Deck heading ('+deck.head+')'],['body','Deck body ('+deck.body+')']]:[]),...Object.keys(FONTS).map(f=>[f,f])],s),
 col:(l,key,v,none,s='e')=>`<div class="f"><div style="font-size:13px;color:var(--dim);margin-bottom:4px">${l}</div><div class="cols">${deck.pal.map((c,i)=>`<button data-s="${s}" data-col="${key}" data-v="p${i}" id="c-${s}-${key}-${i}" aria-pressed="${v==='p'+i}" aria-label="Deck colour ${i+1}" title="${esc(c)}" style="background:${esc(c)}"></button>`).join('')}${none?`<button class="none" data-s="${s}" data-col="${key}" data-v="" aria-pressed="${!v}" aria-label="No colour" title="None"></button>`:''}<label class="cust"><input type="color" id="f-${s}-${key}" data-s="${s}" data-key="${key}" value="${/^#[0-9a-f]{6}/i.test(color(v))?color(v).slice(0,7):'#888888'}" aria-label="Custom ${l}">Custom</label></div></div>`,
 btn:(a,t,o={})=>`<button data-act="${a}" id="b-${a}" ${o.p!=null?`aria-pressed="${!!o.p}"`:''}>${t}</button>`,
 icb:(a,t)=>`<button class="ic" data-act="${a}" id="b-${a}" aria-label="${t}" title="${t}">${ic(IC[a])}</button>`,
 tog:(key,val,cur,t,i)=>`<button class="${i?'ic':''}" data-tog="${key}" data-v="${esc(JSON.stringify(val))}" id="t-${key}-${val}" aria-pressed="${cur===val||(val===true&&!!cur)}" aria-label="${t}" title="${t}">${i?ic(IC[i]):t}</button>`
};
const clipUI=o=>o?.vid&&o.src?`<label class="f">Still frame<input type="range" id="f-still" min="0" max="${o.dur||0}" step="any" value="${o.at||0}"></label><p>The still is used in PDF, PNG and thumbnails.</p>`+btns(F.btn('snd','Sound in Present',{p:!!o.snd})):'';
const sec=(t,b)=>`<section>${t?`<h2>${t}</h2>`:''}${b}</section>`,btns=(...b)=>`<div class="btns">${b.join('')}</div>`;
function panel(){
  if(!deck)return;const es=picked(),e=es[0],top=insp.scrollTop,keep=document.activeElement?.closest?.('#insp')?document.activeElement.id:'';let h='';
  if(!e){const s=S();
    h=sec('Slide',F.col('Background','bg',s.bg,false,'s')+btns(F.btn('slidebg','Set background image')))
     +sec('Public view',btns(F.btn('client',s.hide?'Show this slide':'Hide this slide'),F.btn('preview','Preview'),F.btn('pubexport','Export page…'))+`<div class="chips" role="group" aria-label="Slides shown in the public view">${deck.slides.map((x,i)=>`<button data-client="${i}" id="cl-${i}" aria-pressed="${!x.hide}" aria-label="Show slide ${i+1} in the public view">${i+1}</button>`).join('')}</div><p>${deck.slides.filter(x=>!x.hide).length} of ${deck.slides.length} slides show in the public view. Click a number to show or hide it.</p>`)
     +sec('',F.area('Slide notes','notes',s.notes,'s'))
     +sec('Deck colours',`<div class="pal">${deck.pal.map((c,i)=>`<input type="color" id="pal-${i}" data-pal="${i}" value="${esc(c)}" aria-label="Deck colour ${i+1}" title="Deck colour ${i+1}">`).join('')}</div><p>Change one and everything using it follows.</p>`)
     +sec('Deck type',F.fonts('Headings','head',deck.head,'d')+F.fonts('Body','body',deck.body,'d')
      +`<label class="f">Slide size<select id="f-size">${[[1600,900,'16:9 screen'],[1200,900,'4:3'],[1600,1131,'A4 landscape'],[1600,1236,'US Letter'],[900,1600,'9:16 vertical'],[1200,1200,'Square']].map(([w,q,n])=>`<option value="${w},${q}" ${deck.w===w&&deck.h===q?'selected':''}>${n}</option>`).join('')}</select></label>`)
     +sec('','<p>Click anything on the slide to change it. Double-click to type or reframe a picture. Drop images, GIFs or MP4s anywhere.</p>')}
  else{
    const one=es.length===1,all=t=>es.every(x=>x.t===t);
    if(!one)h+=sec(`${es.length} selected`,btns(F.btn('group','Group'),es.some(x=>x.g)?F.btn('ungroup','Ungroup'):'',es.some(x=>x.t==='img')?F.btn('mosaic','Arrange as mosaic'):''));
    if(all('text')){
      if(one)h+=sec('',F.area('Text','text',e.text));
      h+=sec('Type',F.fonts('Font','font',e.font)+`<div class="g2">${F.num('Size','size',e.size,{min:4})}${F.sel('Weight','wt',e.wt,[[400,'Regular'],[500,'Medium'],[600,'Semibold'],[700,'Bold'],[800,'Heavy']])}${F.num('Line','lh',e.lh,{step:.05,min:.6})}${F.num('Track','ls',e.ls,{step:.01})}</div>`
       +btns(F.tog('al','left',e.al,'Align left','left'),F.tog('al','center',e.al,'Align centre','center'),F.tog('al','right',e.al,'Align right','right'),F.tog('va','top',e.va,'Align top','top'),F.tog('va','center',e.va,'Align middle','middle'),F.tog('va','bottom',e.va,'Align bottom','bottom'))
       +btns(F.tog('it',true,e.it,'Italic'),F.tog('ul',true,e.ul,'Underline'),F.tog('up',true,e.up,'Capitals')))
      +sec('Colour',F.col('Text','color',e.color)+F.col('Fill','bg',e.bg,true)+`<div class="g2">${F.num('Pad','pad',e.pad,{min:0})}${F.num('Round','rad',e.rad,{min:0})}</div>`)}
    if(all('img')){
      if(one)h+=sec('Image',btns(F.btn('replace',e.src?'Replace':'Choose image, GIF or MP4'),e.src?F.btn('crop',crop?'Done':'Reframe',{p:!!crop}):'',F.btn('fill','Fill slide'),e.src?F.btn('clearimg','Empty'):'')+(crop?'<p>Drag the picture to move it inside the frame. Scroll to zoom.</p>':'')+(e.src?btns(F.btn('pull','Pull swatches'),F.btn('pulldeck','Use as deck colours')):'')+clipUI(e));
      h+=sec('Look',F.range('Zoom','z',e.z,1,6)+F.sel('Fit','fit',e.fit,[['cover','Fill the frame'],['contain','Show whole image']])+F.range('Brightness','bri',e.bri,.3,1.8)+F.range('Contrast','con',e.con,.3,1.8)+F.range('Saturation','sat',e.sat,0,2)+F.range('Mono','gray',e.gray,0,1)+btns(F.btn('flip','Flip'),F.btn('resetimg','Reset look')))
      +sec('Frame',`<div class="g2">${F.num('Round','rad',e.rad,{min:0})}${F.num('Border','bw',e.bw,{min:0})}</div>`+F.col('Border colour','bc',e.bc)+F.col('Frame fill','bg',e.bg,true))}
    if(all('shape'))h+=sec('Shape',(one?F.sel('Kind','kind',e.kind,[['rect','Rectangle'],['ellipse','Ellipse'],['line','Line'],['arrow','Arrow']]):'')+F.col('Colour','fill',e.fill,true)+(/line|arrow/.test(e.kind)?F.num('Thickness','bw',e.bw||4,{min:1}):`<div class="g2">${F.num('Border','bw',e.bw,{min:0})}${F.num('Round','rad',e.rad,{min:0})}</div>`+F.col('Border colour','bc',e.bc)));
    if(all('swatch'))h+=sec('Swatch',(one?F.text('Name','name',e.name):'')+F.col('Colour','fill',e.fill)+btns(F.tog('hex',!e.hex,!e.hex?false:null,e.hex?'Hide hex code':'Show hex code'))+F.fonts('Font','font',e.font)+`<div class="g2">${F.num('Size','size',e.size,{min:4})}${F.num('Round','rad',e.rad,{min:0})}</div>`+F.col('Label colour','color',e.color));
    if(one&&e.t==='table'){
      const over=e.y+e.h>deck.h+2;
      h+=sec('Shot table',(over?'<p style="color:var(--hot)">This table runs off the slide.</p>'+btns(F.btn('split','Continue on a new slide')):'')+btns(F.btn('rowa','Add row'),F.btn('cola','Add column'),F.btn('boards','Make storyboard'))+'<p>Click a cell to pick it, double-click to type. Paste rows straight from a spreadsheet.</p>');
      if(cell){const c=e.cols[cell.c];
        if(cell.r>=0)h+=sec('Row '+(cell.r+1),(c.type==='image'?btns(F.btn('cellimg','Choose image, GIF or MP4'),e.rows[cell.r].c[c.id]?F.btn('cellclear','Remove'):'')+clipUI(e.rows[cell.r].c[c.id]):'')+btns(F.btn('rowu','Move up'),F.btn('rown','Move down'),F.btn('rowdup','Duplicate'),F.btn('rowd','Delete row')));
        h+=sec('Column',F.text('Name','name',c.name,'c')+F.sel('Type','type',c.type,[['text','Text'],['pick','Pick list'],['num','Shot number'],['image','Image']],'c')+(c.type==='pick'?F.area('Choices, one per line','opts',(c.opts||[]).join('\n'),'c'):'')+F.range('Width','w',c.w,.3,6,.05,'c')+btns(F.btn('coll','Move left'),F.btn('colr','Move right'),F.btn('cold','Delete column')))}
      h+=sec('Table look',F.fonts('Font','font',e.font)+`<div class="g2">${F.num('Size','size',e.size,{min:6})}${F.num('Row','rowH',e.rowH,{min:20})}</div>`+F.col('Text','color',e.color)+F.col('Header fill','hb',e.hb,true)+F.col('Header text','hc',e.hc)+F.col('Lines','line',e.line,true)+F.col('Alternate rows','alt',e.alt,true))}
    h+=sec('Arrange',(one?`<div class="g2">${F.num('X','x',e.x)}${F.num('Y','y',e.y)}${F.num('Width','w',e.w,{min:10})}${e.t==='table'?'':F.num('Height','h',e.h,{min:4})}${e.t==='table'?'':F.num('Turn','r',e.r)}</div>`:'')+F.range('Opacity','o',e.o,0,1)
      +btns(...['l','c','r','t','m','b'].map((a,i)=>F.icb('al_'+a,'Align '+['left','centre','right','top','middle','bottom'][i])),es.length>2?F.icb('dist_h','Space evenly across')+F.icb('dist_v','Space evenly down'):'')
      +btns(F.btn('front','To front'),F.btn('fwd','Forward'),F.btn('bwd','Backward'),F.btn('back','To back')))
     +sec('',btns(F.btn('dup','Duplicate'),F.btn('lock',es.every(x=>x.lock)?'Unlock':'Lock',{p:es.every(x=>x.lock)}),one&&e.g?F.btn('ungroup','Ungroup'):'',F.btn('del','Delete')))}
  insp.innerHTML=h;insp.scrollTop=top;if(keep)document.getElementById(keep)?.focus({preventScroll:true})}
function assign(s,key,v,live){
  if(s==='s'){S()[key]=v;if(key==='bg')page.style.background=color(v)}
  else if(s==='d'){deck[key]=v;draw()}
  else if(s==='c'){const e=el(sel[0]),c=e.cols[cell.c];if(key==='opts')v=v.split('\n').map(x=>x.trim()).filter(Boolean);if(key==='type'&&(v==='image')!==(c.type==='image'))e.rows.forEach(r=>r.c[c.id]='');c[key]=v;if(key==='type'&&v==='pick')c.opts??=['Yes','No'];redraw([e])}
  else{for(const e of picked()){if(key==='wt'||key in e||['it','ul','up'].includes(key))e[key]=v;if(e.t==='shape'&&key==='kind'&&/line|arrow/.test(v)&&!e.bw)e.bw=4;if(key==='size'&&e.t==='text'){redraw([e]);const t=domOf(e.id).querySelector('.tx');if(t.scrollHeight+2*e.pad>e.h)e.h=t.scrollHeight+2*e.pad}}redraw(picked())}}
const liveVid=()=>cell?cellNode()?.querySelector('video'):domOf(sel[0])?.querySelector('video');
async function setStill(at){const o=media(),sl=S().id,id=sel[0],c=cell&&{...cell},src=o.src;
  await attempt(async()=>{const{poster}=await Store.still(await Store.blob(src),at);
    const e=deck.slides.find(s=>s.id===sl)?.els.find(e=>e.id===id),v=c?e?.rows[c.r]?.c[e.cols[c.c]?.id]:e;if(v?.src!==src)return;v.poster=poster;v.at=at;commit(false);toast('Still frame set.')});roll(page)}
insp.addEventListener('input',e=>{const t=e.target,d=t.dataset;if(t.id==='f-still'){const v=liveVid();if(v){v.pause();v.currentTime=+t.value}return}if(d.pal!=null){deck.pal[d.pal]=t.value;draw();return}if(!d.key)return;let v=t.value;if(d.ty==='num'){v=parseFloat(v);if(!isFinite(v)||(t.min!==''&&v<+t.min))return}assign(d.s,d.key,v,true)});
insp.addEventListener('change',e=>{const t=e.target;if(t.id==='f-still'){setStill(+t.value);return}if(t.id==='f-size'){const[w,h]=t.value.split(',').map(Number);deck.slides.forEach(s=>resize(s.els,deck.w,deck.h,w,h));deck.w=w;deck.h=h;draw();commit();return}
  if(t.dataset.ty==='num'&&t.type==='number'&&(!isFinite(parseFloat(t.value))||(t.min!==''&&+t.value<+t.min))){panel();return}
  commit(/^(SELECT)$/.test(t.tagName)||t.type==='color')});
insp.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.client!=null)hideSlide(+d.client);else if(d.act)acts[d.act]();else if(d.col!=null){assign(d.s,d.col,d.v);commit()}else if(d.tog){const v=JSON.parse(d.v),on=picked().every(x=>x[d.tog]);assign('e',d.tog,v===true&&d.tog!=='hex'?!on:v);commit()}});
insp.addEventListener('keydown',e=>{if(e.key==='Escape')stage.focus()});

/* ---------- toolbar, menus, slides ---------- */
const TOOLS=[['text','Text','M3 4V3h10v1M8 3v10M6 13h4'],['img','Image','M2 3h12v10H2zM2 11l4-4 3 3 2-2 3 3M10.5 6h.01'],['rect','Shape','M3 3h10v10H3z'],['arrow','Arrow','M2 8h11M9 4l4 4-4 4'],['swatch','Swatch','M3 2h10v8H3zM3 13h6'],['table','Shot table','M2 3h12v10H2zM2 6h12M2 9.5h12M6 3v10']];
$('#tools').innerHTML=TOOLS.map(([a,t,p])=>`<button data-add="${a}" id="add-${a}" title="Add ${t.toLowerCase()}" aria-label="Add ${t.toLowerCase()}">${ic(p)}<span>${t}</span></button>`).join('');
const readable=()=>{const c=color(S().bg)||'#fff',v=[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));return v[0]*.3+v[1]*.59+v[2]*.11<120?'p1':'p0'};
$('#tools').onclick=e=>{const a=e.target.closest('button')?.dataset.add;if(!a||!deck)return;if(editing)editing.done();const X=deck.w/2,Y=deck.h/2,ink=readable();
  if(a==='text'){add([mk.text(X-300,Y-40,600,60,'Type here',{size:40,color:ink})]);editText(el(sel[0]))}
  else if(a==='img'){fileFor=picked().length===1&&picked()[0].t==='img'?{id:sel[0]}:{};$('#file').click()}
  else if(a==='rect')add([mk.shape(X-150,Y-100,300,200,'rect')]);
  else if(a==='arrow')add([mk.shape(X-150,Y-20,300,40,'arrow',{bw:6})]);
  else if(a==='swatch')add([mk.swatch(X-90,Y-130,180,260,'p2','Name',{color:ink})]);
  else{const c=shotCols(),w=deck.w-160;add([mk.table(80,120,w,c,mkRows(c,[[],[],[]]),{color:ink,hb:ink,hc:ink==='p0'?'p1':'p0',line:ink==='p0'?'#00000030':'#ffffff40',size:Math.round(w/76)})])}};
function openMenu(btn,items){const m=$('#menu');m.innerHTML='';for(const i of items){if(!i){m.append(document.createElement('hr'));continue}if(i.note){const p=document.createElement('p');p.textContent=i.note;m.append(p);continue}const b=document.createElement('button');b.role='menuitem';b.textContent=i.t;if(i.on)b.setAttribute('aria-current',true);b.onclick=()=>{m.hidden=true;attempt(i.f)};m.append(b)}
  m.hidden=false;const r=btn.getBoundingClientRect();m.style.top=r.bottom+6+'px';m.style.left=clamp(r.left,8,innerWidth-m.offsetWidth-8)+'px';m.querySelector('button')?.focus()}
addEventListener('pointerdown',e=>{if(!e.target.closest('#menu,#deckBtn,#exportBtn'))$('#menu').hidden=true},true);
$('#menu').onkeydown=e=>{const b=[...$('#menu').querySelectorAll('button')],i=b.indexOf(document.activeElement);if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();b[(i+(e.key==='ArrowDown'?1:-1)+b.length)%b.length].focus()}if(e.key==='Escape'){$('#menu').hidden=true;stage.focus()}e.stopPropagation()};
function ask(title,body,ok,f){const d=$('#dlg');d.className='sm';d.innerHTML=`<form method="dialog"><h2>${esc(title)}</h2>${body}<div class="dend"><button type="button" id="no">Cancel</button><button class="pri" id="yes">${ok}</button></div></form>`;d.showModal();$('#no').onclick=()=>d.close();d.querySelector('form').onsubmit=e=>{e.preventDefault();const v=d.querySelector('input')?.value;d.close();attempt(()=>f(v))};const i=d.querySelector('input');i?.select()}
$('#deckBtn').onclick=async e=>{if(!deck)return;const b=e.currentTarget;try{deckList=await Store.list()}catch{deckList=[]}
  openMenu(b,[{t:'Rename deck',f:()=>ask('Rename deck',`<input type="text" id="nm" aria-label="Deck name" value="${esc(deck.name)}">`,'Rename',v=>{if(v.trim()){deck.name=v.trim();commit()}})},
   {t:'Duplicate deck',f:()=>startDeck({...clone(deck),id:uid(),name:deck.name+' copy',slides:deck.slides.map(s=>({...clone(s),id:uid()}))})},
   {t:'Delete deck',f:()=>ask('Delete this deck?',`<p>“${esc(deck.name)}” will be deleted for good. Export a deck file first if you might want it back.</p>`,'Delete deck',async()=>{clearTimeout(saveT);saveT=0;while(Store.busy)await new Promise(r=>setTimeout(r,60));const id=deck.id;Store.forget();await Store.remove(id);const l=await Store.list();if(l[0])await openDeck(l[0].id);else blankDeck()})},null,
   {t:'New deck',f:blankDeck},{t:'New from sample',f:()=>startDeck(starterDeck())},{t:'Open a deck file…',f:()=>$('#proj').click()},
   ...(online?[{t:'Get a fresh copy of the online deck',f:()=>attempt(async()=>{const d=await copyOnline(s=>toast(s,1));await startDeck(d);toast('Opened a new copy. Your other decks are unchanged.')})}]:[]),
   ...(deckList.length?[null,{note:'Your decks'},...deckList.map(d=>({t:d.id===deck.id?deck.name:d.name,on:d.id===deck.id,f:()=>d.id!==deck.id&&openDeck(d.id)}))]:[])])};
function publicDialog(){ // choose what the public sees, then export
  const d=$('#dlg');d.className='pub';d.innerHTML='<h2>Public view page</h2><p>Click a slide to show or hide it. Hidden slides and slide notes are left out of the file.</p><div class="btns"><button id="pall">Show all</button><button id="pnone">Hide all</button></div><div class="lay"></div><div class="dend"><span id="pn" role="status"></span><button id="no">Cancel</button><button id="pv">Preview</button><button class="pri" id="yes">Export page</button></div>';
  d.showModal();const lay=d.querySelector('.lay'),paint=()=>{[...lay.children].forEach((b,i)=>{const off=!!deck.slides[i].hide;b.setAttribute('aria-pressed',!off);b.classList.toggle('off',off);b.lastChild.textContent=`${i+1} ${off?'Hidden':'Shown'}`});const n=deck.slides.filter(s=>!s.hide).length;$('#pn').textContent=`${n} of ${deck.slides.length} shown`;$('#yes').disabled=$('#pv').disabled=!n};
  deck.slides.forEach((s,i)=>{const b=document.createElement('button');b.append(document.createElement('div'),document.createElement('span'));b.setAttribute('aria-label',`Show slide ${i+1} on the public page`);b.onclick=()=>{hideSlide(i);paint()};lay.append(b)});
  [...lay.children].forEach((b,i)=>b.firstChild.replaceWith(mini(deck.slides[i],b.clientWidth)));paint();
  const every=h=>{deck.slides.forEach(s=>{if(h)s.hide=true;else delete s.hide});commit();paint()};$('#pall').onclick=()=>every(false);$('#pnone').onclick=()=>every(true);
  $('#no').onclick=()=>d.close();$('#pv').onclick=()=>{d.close();acts.preview()};$('#yes').onclick=()=>{d.close();attempt(Exp.page)}}
const blankDeck=()=>startDeck({...newDeck(),slides:[LAYOUTS[0][1](),LAYOUTS[1][1](),LAYOUTS[3][1](),LAYOUTS[6][1](),LAYOUTS[8][1]()]});
$('#proj').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f)attempt(async()=>{toast('Opening…',1);const d=await Exp.open(f);await startDeck(d);toast('Opened '+d.name)})};
$('#exportBtn').onclick=e=>deck&&(editing?.done(),openMenu(e.currentTarget,[{t:'Public view page…',f:publicDialog},null,{t:'PDF, all slides',f:Exp.pdf},{t:'PowerPoint, editable',f:Exp.pptx},{t:'PNG, this slide',f:Exp.png},{t:'Shot lists as CSV',f:Exp.csv},null,{t:'Deck file, to back up or move',f:Exp.json}]));
$('#undo').onclick=()=>step(undo,redo);$('#redo').onclick=()=>step(redo,undo);
$('#addSlide').onclick=()=>{if(!deck)return;const d=$('#dlg');d.className='';d.innerHTML='<h2>Add a slide</h2><div class="lay"></div><div class="dend"><button id="no">Cancel</button></div>';d.showModal();$('#no').onclick=()=>d.close();
  LAYOUTS.forEach(([n,f])=>{const b=document.createElement('button'),s=adapt(f());b.append(mini(s,180),n);b.onclick=()=>{d.close();deck.slides.splice(cur+1,0,s);go(cur+1);commit()};d.querySelector('.lay').append(b);const w=b.clientWidth;b.firstChild.replaceWith(mini(s,w))})};
$('#dlg').addEventListener('click',e=>{if(e.target===$('#dlg'))$('#dlg').close()});
$('#railbar').onclick=e=>{const a=e.target.closest('[data-sl]')?.dataset.sl;if(!a||!deck)return;const s=deck.slides;
  if(a==='del'){if(s.length>1){s.splice(cur,1);go(Math.min(cur,s.length-1));commit();toast('Slide deleted. Undo brings it back.')}}
  else if(a==='dup'){const c=clone(S());c.id=uid();c.els=copies(c.els);s.splice(cur+1,0,c);go(cur+1);commit()}
  else{const j=cur+(a==='up'?-1:1);if(s[j]){[s[cur],s[j]]=[s[j],s[cur]];cur=j;commit()}}};
$('#thumbs').onclick=e=>{const b=e.target.closest('.th');if(b)go(deck.slides.findIndex(s=>s.id===b.dataset.id))};
$('#thumbs').ondragstart=e=>{const b=e.target.closest('.th');if(b){e.dataTransfer.setData('text/slide',b.dataset.id);e.dataTransfer.effectAllowed='move'}};
$('#thumbs').ondragover=e=>{e.preventDefault();$('.th.over')?.classList.remove('over');e.target.closest('.th')?.classList.add('over')};
$('#thumbs').ondragleave=$('#thumbs').ondragend=()=>$('.th.over')?.classList.remove('over');
$('#thumbs').ondrop=e=>{e.preventDefault();$('.th.over')?.classList.remove('over');const id=e.dataTransfer.getData('text/slide'),b=e.target.closest('.th'),s=deck.slides,i=s.findIndex(x=>x.id===id);if(i<0)return;const[m]=s.splice(i,1),j=b&&b.dataset.id!==id?s.findIndex(x=>x.id===b.dataset.id):b?i:s.length;s.splice(j,0,m);go(j);commit()};

/* ---------- present ---------- */
let showI=0,showList=[];const show=$('#show');
function showDraw(){const w=Math.min(innerWidth,innerHeight*deck.w/deck.h),m=mini(deck.slides[showList[showI]],w,'show');m.classList.add('show');show.replaceChildren(m);roll(show)}
function showEnd(){if(show.hidden)return;show.hidden=true;show.replaceChildren();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});go(showList[showI])}
function startShow(list,i){editing?.done();showList=list;showI=i;show.hidden=false;page.querySelectorAll('video').forEach(v=>v.pause());showDraw();document.activeElement.blur();show.requestFullscreen?.().catch(()=>{})}
$('#present').onclick=()=>deck&&startShow(deck.slides.map((s,i)=>i),cur);
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement)showEnd()});
show.onclick=e=>{const n=showI+(e.clientX<innerWidth*.3?-1:1);if(n>=showList.length)showEnd();else{showI=Math.max(0,n);showDraw()}};

/* ---------- keyboard and clipboard ---------- */
const typing=()=>/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName)||document.activeElement?.isContentEditable||$('#dlg').open;
addEventListener('keydown',e=>{
  if(!deck)return;const K=e.key,m=e.metaKey||e.ctrlKey;
  if(!show.hidden){if(['ArrowRight',' ','PageDown','ArrowDown'].includes(K)){if(showI<showList.length-1){showI++;showDraw()}}else if(['ArrowLeft','PageUp','ArrowUp'].includes(K)){if(showI){showI--;showDraw()}}else if(K==='Escape')showEnd();e.preventDefault();return}
  if(typing())return;
  if(m&&K.toLowerCase()==='z'){e.preventDefault();e.shiftKey?step(redo,undo):step(undo,redo);return}
  if(m&&K.toLowerCase()==='y'){e.preventDefault();step(redo,undo);return}
  if(m&&K==='d'){e.preventDefault();acts.dup();return}
  if(m&&K==='a'){e.preventDefault();pick(S().els.filter(x=>!x.lock).map(x=>x.id));return}
  if(m&&K.toLowerCase()==='g'){e.preventDefault();sel.length&&(e.shiftKey?acts.ungroup():acts.group());return}
  if(m)return;
  const onBtn=document.activeElement?.tagName==='BUTTON';
  if(K==='Escape'){if(crop){crop=null;overlay();panel()}else if(cell){cell=null;overlay();panel()}else pick([]);return}
  if(K==='PageDown'||K==='PageUp'){e.preventDefault();go(cur+(K==='PageDown'?1:-1));return}
  if(K==='Delete'||K==='Backspace'){e.preventDefault();if(cell){const o=el(sel[0]),r=o.rows[cell.r];if(r){r.c[o.cols[cell.c].id]='';redraw([o]);commit()}}else acts.del();return}
  if(K===']')return acts.fwd();if(K==='[')return acts.bwd();
  const A={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[K];
  if(A){e.preventDefault();if(cell){const o=el(sel[0]);cell={r:clamp(cell.r+A[1],-1,o.rows.length-1),c:clamp(cell.c+A[0],0,o.cols.length-1)};overlay();panel()}
    else if(sel.length){const q=e.shiftKey?10:1;picked().forEach(o=>{if(!o.lock){o.x+=A[0]*q;o.y+=A[1]*q;place(domOf(o.id),o)}});overlay();clearTimeout(stage.nt);stage.nt=setTimeout(commit,350)}
    else go(cur+(A[0]+A[1]));return}
  if(onBtn)return;
  if(cell){if(K==='Tab'){e.preventDefault();moveCell(e.shiftKey?-1:1);return}if(K==='Enter'){e.preventDefault();editCell();return}if(K.length===1){const o=el(sel[0]);if(o.cols[cell.c].type!=='image')editCell()}}
  else if(K==='Enter'&&sel.length===1){e.preventDefault();const o=el(sel[0]);if(o.lock)return;if(/text|swatch/.test(o.t))editText(o);else if(o.t==='img')o.src?acts.crop():acts.replace();else if(o.t==='table'){cell={r:0,c:0};overlay();panel()}}
});
const MARK='shot-deck-elements:';
function copy(e,cut){if(!deck||typing()||!sel.length||getSelection().toString())return;e.preventDefault();if(cell){const o=el(sel[0]),r=o.rows[cell.r];e.clipboardData.setData('text/plain',r?cellText(o,r,cell.r,o.cols[cell.c]):o.cols[cell.c].name);return}e.clipboardData.setData('text/plain',MARK+JSON.stringify(picked()));if(cut)acts.del()}
addEventListener('copy',e=>copy(e));addEventListener('cut',e=>copy(e,true));
addEventListener('paste',e=>{
  if(!deck||typing())return;const f=[...e.clipboardData.files];if(f.length){e.preventDefault();const o=picked()[0];takeFiles(f,sel.length===1&&o.t==='img'?{id:o.id}:cell&&o.cols[cell.c].type==='image'&&cell.r>=0?{id:o.id,cell}:null);return}
  const t=e.clipboardData.getData('text/plain');if(!t)return;e.preventDefault();
  if(t.startsWith(MARK)){try{add(copies(JSON.parse(t.slice(MARK.length))).map(x=>({...x,x:x.x+30,y:x.y+30})))}catch{}return}
  const tb=picked()[0];
  if(cell&&tb?.t==='table'){const g=t.replace(/\r?\n$/,'').split(/\r?\n/).map(r=>r.split('\t'));let r=Math.max(0,cell.r);g.forEach((row,i)=>{while(tb.rows.length<=r+i)tb.rows.push({id:uid(),c:Object.fromEntries(tb.cols.map(c=>[c.id,'']))});row.forEach((v,j)=>{const c=tb.cols[cell.c+j];if(c&&c.type!=='image')tb.rows[r+i].c[c.id]=v})});redraw([tb]);commit()}
  else add([mk.text(deck.w/2-350,deck.h/2-60,700,120,t.slice(0,4000),{size:28,color:readable()})])});

/* ---------- start ---------- */
let rs;addEventListener('resize',()=>{if(!deck)return;fit();if(!show.hidden)showDraw();clearTimeout(rs);rs=setTimeout(thumbs,200)});
new ResizeObserver(()=>deck&&fit()).observe(stage);
document.fonts.addEventListener('loadingdone',()=>{if(deck&&!editing&&!drag){measure();overlay()}});
addEventListener('pagehide',flush);document.addEventListener('visibilitychange',()=>document.hidden&&flush());
wrap.hidden=true;
/* a site can put a deck.json beside the editor: first visits open a copy of it, saved in that visitor's browser */
let online=null;
async function findOnline(){if(Store.mode==='db')return;try{const r=await fetch('deck.json',{cache:'no-cache'}),j=r.ok&&await r.json();if(j&&j.kind==='shot-deck'&&j.deck?.slides?.length)online=j}catch{}}
async function copyOnline(say){
  const t=JSON.stringify(online.deck),all=[...new Set(t.match(/"m:[^"]+"/g)||[])],todo=[...all],got={};let n=0;
  await Promise.all(Array.from({length:6},async()=>{for(let k;k=todo.shift();){const r=await fetch(online.base+k.slice(3,-1));if(!r.ok)throw Error('Some pictures didn’t download. Reload to try again.');got[k]=await Store.put(await r.blob());say(`Getting pictures and video, ${++n} of ${all.length}`)}}));
  return{...JSON.parse(t.replace(/"m:[^"]+"/g,k=>`"${got[k]}"`)),id:uid()}}
async function boot(kept){
  await Store.init();
  if(kept?.deck){await Store.load(kept.deck.id).catch(()=>null);setDeck(kept.deck);go(kept.cur||0);queueSave();return}
  let l=[];
  try{l=await Store.list()}catch(e){console.warn(e);$('#loading').textContent='Your saved decks can’t be reached right now. Reload to try again.';return}
  let last='';try{last=localStorage.getItem('sdm-last')}catch{}
  const id=(l.find(d=>d.id===last)||l[0])?.id,d=id&&await Store.load(id).catch(()=>null);
  if(d?.slides.length){setDeck(d);if(kept?.cur)go(kept.cur);status(Store.mode==='db'?'Saved':'Saved in this browser')}
  else if(l.length){$('#loading').textContent='That deck couldn’t be opened. Reload to try again.'}
  else{
    await findOnline();
    if(online)try{await startDeck(await copyOnline(s=>$('#loading').textContent=s));return}catch(e){console.warn(e);toast('The online deck didn’t load. Reload to try again.')}
    setDeck(starterDeck());status('Sample. Saves once you edit');return}
  findOnline()}
const hot=window.claude?.hot;hot?.snapshot?.(()=>deck?{cur,...(Store.dirty(deck)&&undo.length?{deck}:{})}:{});
if(hot?.ready)hot.ready(boot);else boot(hot?.data);
