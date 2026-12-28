/* The public presentation page: one HTML file, view only. It carries the drawing code from
   app.js, the shown slides and their media, and nothing that can edit. */
const PUBLIC_CSS=`:root{color-scheme:dark}*{box-sizing:border-box;min-width:0}[hidden]{display:none!important}
html,body{height:100%}body{margin:0;background:#1f1f1e;color:#efefec;font:15px/1.4 system-ui,sans-serif;overflow:hidden;display:grid;grid-template-rows:minmax(0,1fr) auto}
button{font:inherit;color:inherit;border:0;background:none;border-radius:8px;min-width:44px;min-height:44px;padding:0;display:grid;place-items:center;cursor:pointer}
button:hover{background:#3d3d3a}button:disabled{opacity:.3;cursor:default;background:none}button[aria-pressed=true]{background:#efefec;color:#1b1b1a}
svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;display:block}
:focus-visible{outline:2px solid #ff8a7e;outline-offset:2px}
#stage{position:relative;overflow:hidden;outline:none;cursor:pointer;touch-action:pinch-zoom;user-select:none;-webkit-user-select:none}
.sl{position:absolute;left:50%;top:50%;overflow:hidden;visibility:hidden}.sl.on{visibility:visible}
#bar{background:#1b1b1a;padding:0 max(12px,env(safe-area-inset-right)) env(safe-area-inset-bottom) max(12px,env(safe-area-inset-left))}
#prog{display:flex;gap:3px;margin:0 -12px}#prog button{flex:1;min-width:0;min-height:0;height:14px;border-radius:0;padding:5px 0;background:none}
#prog button::before{content:"";display:block;width:100%;height:4px;background:#4a4a47}#prog button.done::before{background:#efefec}#prog button:hover::before{background:#ff8a7e}
#ctl{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:12px;height:56px}
h1{margin:0;font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mid,.end{display:flex;align-items:center;gap:4px}.end{justify-content:flex-end}#at{min-width:62px;text-align:center;font-variant-numeric:tabular-nums}
#grid{position:fixed;inset:0;z-index:5;background:#1b1b1a;overflow:auto;padding:16px max(16px,4vw) 40px}
#grid header{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}#grid h2{margin:0;font-size:20px}
#cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(240px,44vw),1fr));gap:18px 14px}
#cards button{display:block;width:100%;text-align:left;border-radius:4px;min-height:0;font-variant-numeric:tabular-nums}#cards button:hover{background:none}
#cards .page{position:absolute;left:0;top:0}#cards .th{position:relative;width:100%;overflow:hidden;margin-bottom:6px;box-shadow:0 0 0 1px #4a4a47}#cards button:hover .th{box-shadow:0 0 0 3px #a5a5a0}#cards [aria-current=true] .th{box-shadow:0 0 0 3px #ff8a7e}
.full{background:#000}.full #bar{position:fixed;inset:auto 0 0;z-index:3;background:#1b1b1aeb;transition:opacity .25s}.full #stage{position:fixed;inset:0}
.full.idle #stage{cursor:none}.full.idle #bar:not(:focus-within){opacity:0;pointer-events:none}
@media(max-width:600px){#ctl{grid-template-columns:auto minmax(0,1fr);height:auto;padding:2px 0 8px;gap:0}h1{grid-column:1/-1;padding:4px 0 2px}}
@media(prefers-reduced-motion:reduce){.full #bar{transition:none}}
.page{position:relative;text-align:left;white-space:normal;font-weight:400;line-height:1.4;overflow:hidden;transform-origin:0 0;font-synthesis:weight style}
.el{position:absolute}.el.text{display:flex;flex-direction:column}.tx{white-space:pre-wrap;overflow-wrap:break-word;width:100%}
.el.img{overflow:hidden}.el.img img,.td img,.el.img video,.td video{position:absolute;max-width:none;pointer-events:none}.hint{display:none}
.el.table{height:auto!important}.tr{display:grid}.td{position:relative;overflow:hidden;overflow-wrap:break-word;border-bottom:1px solid;display:flex;flex-direction:column;justify-content:center}
.td .tx{line-height:1.25;min-height:1.25em}.td.im{min-height:70px}.el.swatch{display:flex;flex-direction:column}.el.swatch .chip{flex:1;min-height:0}.el.swatch .tx{line-height:1.3;padding-top:8px}`;

function publicViewer(){
  const $=s=>document.querySelector(s),body=document.body,stage=$('#stage'),N=deck.slides.length,calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
  let now=Math.min(N,Math.max(1,parseInt(location.hash.slice(1))||1))-1,full=false,run=!calm,loud=false,turned=false,idle;
  const build=(s,mode)=>{const p=document.createElement('div');p.className='page';p.style.cssText=`width:${deck.w}px;height:${deck.h}px;background:${color(s.bg)||'#fff'}`;p.append(...s.els.map(e=>playing(e,mode)));p.querySelectorAll('video').forEach(v=>v.preload='none');return p};
  // pictures fill table rows that text made taller
  const cells=(p,s)=>{for(const e of s.els)if(e.t==='table')p.querySelector(`[data-id="${CSS.escape(e.id)}"]`).querySelectorAll('.td.im :is(img,video)').forEach(i=>{const q=i.parentNode,w=q.clientWidth,h=q.clientHeight,v=e.rows[q.parentNode.dataset.r]?.c[e.cols[q.dataset.c].id];if(!v?.iw||!w)return;const k=Math.max(w/v.iw,h/v.ih)*(v.z||1);Object.assign(i.style,{width:v.iw*k+'px',height:v.ih*k+'px',left:(w-v.iw*k)*(v.fx??.5)+'px',top:(h-v.ih*k)*(v.fy??.5)+'px'})})};
  const boxes=deck.slides.map(s=>{const b=document.createElement('div');b.className='sl';b.append(build(s,'edit'));stage.append(b);return b});
  const all=()=>boxes.forEach((b,i)=>cells(b,deck.slides[i]));
  const segs=boxes.map((b,i)=>{const q=document.createElement('button');q.tabIndex=-1;q.setAttribute('aria-label','Slide '+(i+1));q.onclick=()=>go(i);$('#prog').append(q);return q});
  function size(){ // on an upright phone, full screen turns a wide slide sideways
    const W=stage.clientWidth,H=stage.clientHeight,pad=full||innerWidth<=600?0:28;turned=full&&innerWidth<=600&&H>W&&deck.w>deck.h;
    const k=turned?Math.min(H/deck.w,W/deck.h):Math.min((W-2*pad)/deck.w,(H-2*pad)/deck.h);
    for(const b of boxes){b.style.cssText=`width:${deck.w*k}px;height:${deck.h*k}px;transform:translate(-50%,-50%)${turned?' rotate(90deg)':''}`;b.firstChild.style.transform=`scale(${k})`}}
  function media(){boxes.forEach((b,i)=>b.querySelectorAll('video').forEach(v=>{if(Math.abs(i-now)<2)v.preload='auto';v.muted=!(loud&&v.dataset.snd);if(i!==now||!run)v.pause()}));if(run)roll(boxes[now])}
  function draw(){boxes.forEach((b,i)=>{b.classList.toggle('on',i===now);b.inert=i!==now});segs.forEach((q,i)=>q.classList.toggle('done',i<=now));$('#at').textContent=`${now+1} / ${N}`;$('#prev').disabled=!now;$('#next').disabled=now===N-1;stage.setAttribute('aria-label',`Slide ${now+1} of ${N}`);media();try{history.replaceState(null,'','#'+(now+1))}catch{}}
  function go(i){i=Math.min(N-1,Math.max(0,i));if(i===now)return;now=i;boxes[now].querySelectorAll('video').forEach(v=>{if(v.readyState)v.currentTime=0});draw()}
  function wake(){body.classList.remove('idle');clearTimeout(idle);if(full)idle=setTimeout(()=>body.classList.add('idle'),2500)}
  function setFull(v){full=v;body.classList.toggle('full',v);$('#full').setAttribute('aria-pressed',v);if(v)document.documentElement.requestFullscreen?.().catch(()=>{});else if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});size();wake()}
  document.addEventListener('fullscreenchange',()=>{if(full&&!document.fullscreenElement)setFull(false);else size()});
  const vids=document.querySelectorAll('.sl video');$('#play').hidden=!vids.length;$('#sound').hidden=![...vids].some(v=>v.dataset.snd);
  const lab=()=>{const p=$('#play'),s=$('#sound');p.setAttribute('aria-label',run?'Pause motion':'Play motion');p.title=run?'Pause motion':'Play motion';p.innerHTML=run?'<svg viewBox="0 0 20 20"><path d="M7 4v12M13 4v12"/></svg>':'<svg viewBox="0 0 20 20"><path d="M6 4l10 6-10 6z"/></svg>';s.setAttribute('aria-pressed',loud)};
  $('#play').onclick=()=>{run=!run;lab();media()};$('#sound').onclick=()=>{loud=!loud;if(loud)run=true;lab();media()};
  $('#prev').onclick=()=>go(now-1);$('#next').onclick=()=>go(now+1);$('#full').onclick=()=>setFull(!full);
  function grid(open){const g=$('#grid');if(open){const cards=$('#cards');if(!cards.children.length)deck.slides.forEach((s,i)=>{const b=document.createElement('button'),t=document.createElement('div');t.className='th';t.append(build(s,''));b.append(t,String(i+1));b.setAttribute('aria-label','Go to slide '+(i+1));b.onclick=()=>{go(i);grid(false)};cards.append(b)});
      g.hidden=false;body.querySelectorAll('#stage,#bar').forEach(x=>x.inert=true);boxes[now].querySelectorAll('video').forEach(v=>v.pause());[...cards.children].forEach((b,i)=>{b.setAttribute('aria-current',i===now);const t=b.firstChild,w=t.clientWidth;t.style.height=w*deck.h/deck.w+'px';t.firstChild.style.transform=`scale(${w/deck.w})`;cells(t,deck.slides[i])});cards.children[now].focus()}
    else{g.hidden=true;body.querySelectorAll('#stage,#bar').forEach(x=>x.inert=false);media();$('#all').focus()}}
  $('#all').onclick=()=>grid(true);$('#shut').onclick=()=>grid(false);
  let x=0,y=0,moved=false;stage.onpointerdown=e=>{x=e.clientX;y=e.clientY;moved=false;wake()};stage.onpointermove=wake;
  stage.ontouchend=e=>{const t=e.changedTouches[0],dx=t.clientX-x,dy=t.clientY-y,d=turned?dy:dx;if(!e.touches.length&&Math.abs(d)>45&&Math.abs(d)>Math.abs(turned?dx:dy)&&(window.visualViewport?.scale||1)<1.05){moved=true;go(now+(d<0?1:-1))}};
  stage.onclick=e=>{if(moved){moved=false;return}const r=stage.getBoundingClientRect(),q=turned?(e.clientY-r.top)/r.height:(e.clientX-r.left)/r.width;go(now+(q<.3?-1:1))};
  addEventListener('keydown',e=>{const K=e.key;if(!$('#grid').hidden){if(K==='Escape')grid(false);return}if(e.metaKey||e.ctrlKey||e.altKey)return;wake();const btn=document.activeElement?.tagName==='BUTTON';
    if(K==='Escape'&&full)setFull(false);else if(K==='f'||K==='F')setFull(!full);else if(K==='g'||K==='G')grid(true);
    else if(['ArrowRight','ArrowDown','PageDown'].includes(K)||K===' '&&!btn){e.preventDefault();go(now+1)}else if(['ArrowLeft','ArrowUp','PageUp'].includes(K)){e.preventDefault();go(now-1)}else if(K==='Home')go(0);else if(K==='End')go(N-1)});
  addEventListener('hashchange',()=>{const n=parseInt(location.hash.slice(1));if(n)go(n-1)});
  new ResizeObserver(size).observe(stage);size();all();lab();draw();document.fonts.ready.then(all);document.fonts.addEventListener('loadingdone',all)}

/* shown slides only, without notes or editor-only fields; pic(o) swaps in each picture's exported file */
async function publicSlides(d,pic){const out=[];
  for(const s of d.slides){if(s.hide)continue;const{notes,hide,...r}=s,els=[];
    for(const{lock,g,...e}of s.els){if(e.t==='img')els.push(await pic(e));
      else if(e.t==='table'){const rows=[];for(const q of e.rows){const c={};for(const[k,v]of Object.entries(q.c))c[k]=v&&typeof v==='object'?await pic(v):v;rows.push({...q,c})}els.push({...e,rows})}
      else els.push(e)}
    out.push({...r,els})}
  return out}
function publicHTML(name,d,media,code){
  const esc=s=>s.replace(/[&<>"]/g,c=>`&#${c.charCodeAt(0)};`),json=o=>JSON.stringify(o).replace(/</g,'\\u003c').replace(/\u2028|\u2029/g,' '),t=esc(name.trim()||'Presentation'),ic=p=>`<svg viewBox="0 0 20 20"><path d="${p}"/></svg>`,b=(id,l,p)=>`<button id="${id}" aria-label="${l}" title="${l}">${p?ic(p):''}</button>`;
  return`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#1b1b1a">
<title>${t}</title><link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect width='16' height='16' rx='3' fill='%231b1b1a'/%3E%3Cpath d='M3 4h6v8H3zM10 4h3v3h-3zM10 8h3v4h-3z' fill='%23efefec'/%3E%3C/svg%3E">
<style>${PUBLIC_CSS}</style></head><body>
<main id="stage" tabindex="-1"></main>
<div id="bar"><div id="prog"></div><div id="ctl"><h1>${t}</h1><div class="mid">${b('prev','Previous slide','M12 4l-6 6 6 6')}<span id="at" role="status"></span>${b('next','Next slide','M8 4l6 6-6 6')}</div><div class="end">${b('play','Pause motion')}${b('sound','Sound','M3 8v4h3l4 3V5L6 8zM13 7.5a3.5 3.5 0 010 5M15.5 5a7 7 0 010 10')}${b('all','All slides','M3 4h6v5H3zM11 4h6v5h-6zM3 11h6v5H3zM11 11h6v5h-6z')}${b('full','Full screen','M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4')}</div></div></div>
<div id="grid" role="dialog" aria-modal="true" aria-label="All slides" hidden><header><h2>All slides</h2>${b('shut','Close','M5 5l10 10M15 5L5 15')}</header><div id="cards"></div></div>
<noscript>Turn on JavaScript to view this presentation.</noscript>
<script>
const MEDIA=${json(media)};let deck=${json(d)};
for(const k in MEDIA){const m=/^data:([^;,]+);base64,/.exec(MEDIA[k]);if(m){const s=atob(MEDIA[k].slice(m[0].length)),a=new Uint8Array(s.length);for(let i=0;i<a.length;i++)a[i]=s.charCodeAt(i);MEDIA[k]=URL.createObjectURL(new Blob([a],{type:m[1]}))}}
const Store={urls:{},url:s=>MEDIA[s]||(/^media\\/[\\w.-]+$/.test(s||'')?s:''),blob:async()=>{throw Error('missing file')}};
${code.replace(/<\/(script)/gi,'<\\/$1')}
(${publicViewer})();
</script></body></html>`}
