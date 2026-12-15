/* 솔이의 치아마을 모험 — 이북 뷰어 (data/book.json + images/ 를 읽어서 그려요)
   뷰어 코드는 보통 수정할 필요가 없어요. 글은 data/book.json, 그림은 images/ 폴더를 바꾸세요. */
window.startViewer=function(DATA){
/* =====================================================================
   1. DATA  — book.json (pages, spreads) + assets (id -> image)
   ===================================================================== */
const BOOK=DATA,ASSET=DATA.assets,GAME=DATA.game,UI=DATA.ui||{};
const resolveAsset=p=>(window.__ASSET_DATA__&&window.__ASSET_DATA__[p])||p;
const QS=new URLSearchParams(location.search);
/* ---- personalization: Korean name + josa --------------------------- */
const CH={ko:QS.get('name')||BOOK.child.ko,en:QS.get('en')||BOOK.child.en};
function hasJong(n){const c=n.trim().slice(-1).charCodeAt(0);return c>=0xAC00&&c<=0xD7A3&&(c-0xAC00)%28!==0}
function josa(n,pair){if(pair==='으로/로'){const c=n.trim().slice(-1).charCodeAt(0);const r=c>=0xAC00&&c<=0xD7A3&&(c-0xAC00)%28===8;return hasJong(n)&&!r?'으로':'로'}const a=pair.split('/');return hasJong(n)?a[0]:a[1]}
CH.call=QS.get('call')||(hasJong(CH.ko)?CH.ko+'이':CH.ko);
function fill(t,lang){if(!t)return'';if(lang!=='ko')return t.replace(/\{n(?::[^}]+)?\}/g,CH.en);const c=CH.call;return t.replace(/\{n(?::([^}]+))?\}/g,(m,j)=>j?c+josa(c,j):c)}
const PAGES=BOOK.pages.map(p=>({...p,ko:fill(p.ko,'ko'),en:fill(p.en,'en')}));
const PAGE_BY_ID=Object.fromEntries(PAGES.map(p=>[p.id,p]));
const SPREAD_BY_ID=Object.fromEntries(BOOK.spreads.map(s=>[s.id,s]));
const STORY_N=PAGES.filter(p=>p.type==='story').length;
const FONT='"Gowun Batang","Noto Serif KR","Nanum Myeongjo","AppleMyungjo","Batang",serif';
const LABELS=UI.labels||{ko:{cover:'표지',endpaper:'속표지',endpaper2:'뒷속표지',back:'뒤표지',game:'양치 게임'},en:{cover:'Cover',endpaper:'Front endpaper',endpaper2:'Back endpaper',back:'Back cover',game:'Brushing game'}};

/* =====================================================================
   2. STATE  — current page id, language, layout
   ===================================================================== */
const app=document.getElementById('app'),cv=document.getElementById('cv'),sr=document.getElementById('sr');
const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
let curId=PAGES[0].id,mode='ko',showUI=true,W=0,H=0,DPR=1,SAFE=[0,0],LO=null,SCREENS=[],busy=false,drag=null,moved=false,pendingTurns=[];
const IMGS={},texCache=new Map();

/* =====================================================================
   3. LAYOUT ENGINE  — one page vs two-page spread, aspect-safe
   ===================================================================== */
function aspects(){const s=IMGS[BOOK.spreads[0].image],c=IMGS[PAGES[0].image];
 return{page:s?s.naturalWidth/(2*s.naturalHeight):BOOK.pageAspect,cover:c?c.naturalWidth/c.naturalHeight:BOOK.coverAspect}}
function computeLayout(){
 const ca=(IMGS.cover&&IMGS.cover.naturalWidth/IMGS.cover.naturalHeight)||BOOK.coverAspect,two=W>=640&&W/H>=1.15,o={two,ca};
 o.stage={x:0,y:0,w:W,h:H};
 {const ga=IMGS.gbg?IMGS.gbg.naturalWidth/IMGS.gbg.naturalHeight:GAME.bgAspect;if(two){let w=W,h=W/ga;if(h<H){h=H;w=H*ga}o.game={x:(W-w)/2,y:(H-h)/2,w,h}}else{const w=W/.5,h=w/ga;o.game={x:-.46*w,y:(H-h)/2,w,h}}}
 if(two){o.left={x:0,y:0,w:W/2,h:H};o.right={x:W/2,y:0,w:W/2,h:H};const ch=H,cw=Math.min(W,H*ca);o.center={x:(W-cw)/2,y:0,w:cw,h:ch}}
 else{o.page={x:0,y:0,w:W,h:H};o.center=o.page}
 return o}

/* =====================================================================
   4. NAVIGATION MODEL  — pages -> screens (1 page or 1 spread)
   ===================================================================== */
function buildScreens(two){
 if(!two)return PAGES.map(p=>({ids:[p.id],kind:p.type==='game'?'game':'single'}));
 const out=[],seen=new Set();
 PAGES.forEach(p=>{if(seen.has(p.id))return;
  if(p.type==='game'){seen.add(p.id);out.push({ids:[p.id],kind:'game'});return}
  if(p.spread){const s=SPREAD_BY_ID[p.spread];s.pages.forEach(i=>seen.add(i));out.push({ids:s.pages.slice(),kind:'spread'})}
  else{seen.add(p.id);out.push({ids:[p.id],kind:'single'})}});
 return out}
function screenIndexOf(id){const k=SCREENS.findIndex(s=>s.ids.includes(id));return k<0?0:k}
let cur=0; // index into SCREENS
function pageLabel(s){const ids=s.ids,ps=ids.map(i=>PAGE_BY_ID[i]);
 const st=ps.filter(p=>p.type==='story');
 if(st.length){const nums=st.map(p=>PAGES.filter(q=>q.type==='story').indexOf(p)+1);return(nums.length>1?nums[0]+'–'+nums[1]:nums[0])+' / '+STORY_N}
 return LABELS[mode][ps[0].label]||''}

/* =====================================================================
   5. PAGE RENDERER  — draws one screen into a stage-size canvas
   ===================================================================== */
function wrap(ctx,text,maxW){const out=[];text.split('\n').forEach(par=>{let line='';par.split(' ').forEach(w=>{const t=line?line+' '+w:w;if(!line||ctx.measureText(t).width<=maxW)line=t;else{out.push(line);line=w}});out.push(line)});return out}
function rr(ctx,x,y,w,h,r){ctx.beginPath();ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath()}
function glow(ctx,s,x,y){ctx.shadowColor='rgba(251,245,234,.95)';ctx.shadowBlur=6;ctx.fillText(s,x,y);ctx.fillText(s,x,y);ctx.shadowBlur=0}
function pageText(p){return mode==='ko'?p.ko:p.en}
function coverFit(ctx,im,r,fx,fy,sx0,sw0){ // draw im (or its sub-rect) cover-fitted into r, focal point (fx,fy)
 const iw=sw0||im.naturalWidth,ih=im.naturalHeight,k=Math.max(r.w/iw,r.h/ih),sw=r.w/k,sh=r.h/k;
 ctx.drawImage(im,(sx0||0)+(iw-sw)*fx,(ih-sh)*fy,sw,sh,r.x,r.y,r.w,r.h)}
function drawPageArt(ctx,p,r){
 ctx.save();ctx.beginPath();ctx.rect(r.x,r.y,r.w,r.h);ctx.clip();
 const key=p.type==='story'?SPREAD_BY_ID[p.spread].image:p.image,im=key&&IMGS[key];
 if(im){
  if(p.type==='story'){const left=p.position==='left';
   if(LO.two){const k=Math.max(W/im.naturalWidth,H/im.naturalHeight),sw=W/k,sh=H/k,sx0=(im.naturalWidth-sw)/2,sy0=(im.naturalHeight-sh)*.4;
    ctx.drawImage(im,sx0+(left?0:sw/2),sy0,sw/2,sh,r.x,r.y,r.w,r.h)}
   else{const half=im.naturalWidth/2;coverFit(ctx,im,r,left?.8:.2,.4,left?0:half,half)}}
  else coverFit(ctx,im,r,.5,.4)
 }else{
  const g=ctx.createLinearGradient(r.x,r.y,r.x+r.w,r.y+r.h);
  if(p.type==='story'){g.addColorStop(0,'#f1c3a5');g.addColorStop(1,'#a8bca0')}else{g.addColorStop(0,'#f7f0e1');g.addColorStop(1,'#e2d6bd')}
  ctx.fillStyle=g;ctx.fillRect(r.x,r.y,r.w,r.h);
  if(p.type==='story'){ctx.fillStyle='rgba(70,62,50,.75)';ctx.textAlign='center';ctx.font='13px '+FONT;
   ctx.fillText('PAGE '+(PAGES.filter(q=>q.type==='story').indexOf(p)+1),r.x+r.w/2,r.y+r.h*.38);wrap(ctx,SPREAD_BY_ID[p.spread].scene||'',r.w-48).forEach((l,k)=>ctx.fillText(l,r.x+r.w/2,r.y+r.h*.38+22+k*18))}
 }
 ctx.restore()}
function drawPageText(ctx,p,r){
 if(!showUI)return;const t=pageText(p);if(!t)return;
 ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle='#3E3A34';
 if(p.type==='cover'){const fs=Math.max(26,Math.min(46,r.w/12))*(mode==='ko'?1:.8),lh=fs*1.35;ctx.font='700 '+fs+'px '+FONT;
  const lines=wrap(ctx,t,r.w-40);let y=r.y+SAFE[0]+44+fs;lines.forEach(l=>{glow(ctx,l,r.x+r.w/2,y);y+=lh});return}
 const fs=Math.max(18,Math.min(26,r.w/21)),lh=fs*1.65;ctx.font='700 '+fs+'px '+FONT;
 const m=Math.max(12,r.w*.03),lines=wrap(ctx,t,r.w-2*m-36),ch=lines.length*lh+32,cy=r.y+r.h-(LO.two?m+8:76+SAFE[1])-ch;
 ctx.save();ctx.shadowColor='rgba(60,50,30,.14)';ctx.shadowBlur=18;ctx.shadowOffsetY=4;ctx.fillStyle='rgba(251,245,234,.55)';rr(ctx,r.x+m,cy,r.w-2*m,ch,20);ctx.fill();ctx.restore();
 ctx.fillStyle='#3E3A34';lines.forEach((l,k)=>glow(ctx,l,r.x+r.w/2,cy+16+k*lh+lh*.72))}
function drawScreen(si){
 const s=SCREENS[si],c=document.createElement('canvas');c.width=Math.round(W*DPR);c.height=Math.round(H*DPR);
 const ctx=c.getContext('2d');ctx.scale(DPR,DPR);
 ctx.fillStyle='#F3EBDC';ctx.fillRect(0,0,W,H);
 const ps=s.ids.map(i=>PAGE_BY_ID[i]);
 if(s.kind==='game'){drawGameScreen(ctx,ps[0]);return c}
 if(LO.two&&s.kind==='spread'){
  drawPageArt(ctx,ps[0],LO.left);drawPageArt(ctx,ps[1],LO.right);
  const g1=ctx.createLinearGradient(W/2-26,0,W/2,0);g1.addColorStop(0,'rgba(40,28,12,0)');g1.addColorStop(1,'rgba(40,28,12,.13)');ctx.fillStyle=g1;ctx.fillRect(W/2-26,0,26,H);
  const g2=ctx.createLinearGradient(W/2,0,W/2+26,0);g2.addColorStop(0,'rgba(40,28,12,.15)');g2.addColorStop(1,'rgba(40,28,12,0)');ctx.fillStyle=g2;ctx.fillRect(W/2,0,26,H);
  drawPageText(ctx,ps[0],LO.left);drawPageText(ctx,ps[1],LO.right);
 }else{const r=LO.two?LO.center:LO.page;drawPageArt(ctx,ps[0],r);drawPageText(ctx,ps[0],r)}
 return c}

/* =====================================================================
   6. WEBGL PAGE-CURL  — leaf rect, fold line, diagonal peel
   ===================================================================== */
const gl=cv.getContext('webgl',{alpha:false,antialias:false,preserveDrawingBuffer:true});
let U={},glOK=false,ctx2=null;
const VS='attribute vec2 a;varying vec2 v;void main(){v=vec2((a.x+1.)*.5,(1.-a.y)*.5);gl_Position=vec4(a,0.,1.);}';
const FS=`precision highp float;
uniform sampler2D uA,uB;uniform vec2 uSize,uN,uP;uniform vec4 uLeaf;uniform float uF,uR,uMode,uFlip,uProg;varying vec2 v;
const float PI=3.14159265;
vec3 tx(sampler2D t,vec2 q){vec2 u=q/uSize;if(uFlip>.5)u.x=1.-u.x;return texture2D(t,u).rgb;}
float rd(vec2 p){return min(min(p.x-uLeaf.x,uLeaf.z-p.x),min(p.y-uLeaf.y,uLeaf.w-p.y));}
void main(){
 vec2 q=v*uSize;if(uFlip>.5)q.x=uSize.x-q.x;
 vec2 n=uN;float s=dot(q-uP,n),R=max(uR,.001),f=uF;
 float env=sin(PI*uProg);
 bool inLeaf=q.x>=uLeaf.x&&q.x<=uLeaf.z&&q.y>=uLeaf.y&&q.y<=uLeaf.w;
 vec3 col;
 if(inLeaf)col=(s<f)?tx(uA,q):tx(uB,q);
 else col=mix(tx(uA,q),tx(uB,q),uMode>.5?0.:uProg);
 /* lifted sheet, lower layer: the FRONT (current page picture) while it rises */
 if(s>=f&&s<=f+R){
  float x=clamp((s-f)/R,0.,1.),th=asin(x),so=f+R*th;vec2 qo=q+(so-s)*n;
  float a1=clamp(rd(qo)+.5,0.,1.)*clamp(f+R-s+.5,0.,1.);
  col=mix(col,tx(uA,qo)*(1.-.2*x*x),a1);}
 /* upper layer: BACK of the sheet (roll crest + flat flap lying over the page) */
 float a=0.,shade=1.,so2=0.;bool has=false;
 if(s>=f){if(s<=f+R){float th=PI-asin(clamp((s-f)/R,0.,1.));so2=f+R*th;vec2 nn=vec2(sin(th),-cos(th));float lit=clamp(dot(nn,normalize(vec2(-.5,.85))),0.,1.);shade=mix(1.,.78+.1*lit,sqrt(env));has=true;}}
 else{so2=2.*f+PI*R-s;shade=1.-.12*env;has=true;}
 if(has){vec2 qo=q+(so2-s)*n;a=clamp(rd(qo)+.5,0.,1.);if(s>=f)a*=clamp(f+R-s+.5,0.,1.);
  vec2 qm=(uMode>.5)?vec2(2.*uLeaf.x-qo.x,qo.y):vec2(uLeaf.x+uLeaf.z-qo.x,qo.y);
  vec3 verso=mix(tx(uB,qm),vec3(.93,.90,.84),.2);
  col=mix(col,verso*shade,a);}
 gl_FragColor=vec4(col,1.);
}`;
function sh(t,src){const o=gl.createShader(t);gl.shaderSource(o,src);gl.compileShader(o);if(!gl.getShaderParameter(o,gl.COMPILE_STATUS))throw gl.getShaderInfoLog(o);return o}
if(gl){try{const pr=gl.createProgram();gl.attachShader(pr,sh(gl.VERTEX_SHADER,VS));gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,FS));gl.linkProgram(pr);gl.useProgram(pr);
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const al=gl.getAttribLocation(pr,'a');gl.enableVertexAttribArray(al);gl.vertexAttribPointer(al,2,gl.FLOAT,false,0,0);
 ['uA','uB','uSize','uN','uP','uLeaf','uF','uR','uMode','uFlip','uProg'].forEach(k=>U[k]=gl.getUniformLocation(pr,k));glOK=true}catch(e){console.error(e)}}
if(!glOK)ctx2=cv.getContext('2d');
function tex(si){si=Math.max(0,Math.min(SCREENS.length-1,si));let t=texCache.get(si);if(t)return t;const c=drawScreen(si);
 if(glOK){const x=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,x);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,c);
  [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]].forEach(a=>gl.texParameteri(gl.TEXTURE_2D,a[0],a[1]));t={t:x}}
 else t={c};texCache.set(si,t);
 while(texCache.size>6){const k=texCache.keys().next().value,o=texCache.get(k);if(glOK&&o.t)gl.deleteTexture(o.t);texCache.delete(k)}
 return t}
function clearTex(){if(glOK)texCache.forEach(o=>gl.deleteTexture(o.t));texCache.clear()}
/* transition = which leaf lifts, spread-mode vs single-mode curl, flipped for "prev" */
function makeTransition(from,to){
 const X=SCREENS[from],Y=SCREENS[to],next=to>from;
 const spreadMode=LO.two&&X.kind==='spread'&&Y.kind==='spread';
 let leaf;
 if(!LO.two||X.kind==='game')leaf={x:0,y:0,w:W,h:H};
 else if(spreadMode)leaf=next?LO.right:LO.left;
 else leaf=X.kind==='spread'?(next?LO.right:LO.left):LO.center;
 const flip=!next;if(flip)leaf={x:W-leaf.x-leaf.w,y:leaf.y,w:leaf.w,h:leaf.h};
 return{from,to,next,flip,spreadMode,leaf}}
const AL0=14*Math.PI/180;
function renderT(T,p){const A=tex(T.from),B=tex(T.to),lf=T.leaf;
 if(glOK){gl.viewport(0,0,cv.width,cv.height);
  const env=Math.sin(Math.PI*p);let al,f,R;
  if(T.spreadMode){al=AL0*(1-p);R=lf.w*.2*Math.pow(env,.8);f=(lf.w*Math.cos(al)+lf.h/2*Math.sin(al))*(1-p)}
  else{al=AL0;R=lf.w*(.085+.05*env);const f0=lf.w*Math.cos(al)+lf.h/2*Math.sin(al);const f1=-(lf.x+lf.h/2*Math.sin(al)+lf.w*.15+10);f=f0+(f1-f0)*p}
  gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,A.t);gl.uniform1i(U.uA,0);
  gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,B.t);gl.uniform1i(U.uB,1);
  gl.uniform2f(U.uSize,W,H);gl.uniform2f(U.uN,Math.cos(al),Math.sin(al));gl.uniform2f(U.uP,lf.x,lf.y+lf.h/2);
  gl.uniform4f(U.uLeaf,lf.x,lf.y,lf.x+lf.w,lf.y+lf.h);gl.uniform1f(U.uF,f);gl.uniform1f(U.uR,R);
  gl.uniform1f(U.uMode,T.spreadMode?1:0);gl.uniform1f(U.uFlip,T.flip?1:0);gl.uniform1f(U.uProg,p);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4)}
 else{const c=ctx2;c.clearRect(0,0,cv.width,cv.height);c.globalAlpha=1;c.drawImage(A.c,0,0,cv.width,cv.height);c.globalAlpha=p;c.drawImage(B.c,0,0,cv.width,cv.height);c.globalAlpha=1}}
function renderStatic(){const T=makeTransition(cur,Math.min(cur+1,SCREENS.length-1));renderT(T,0)}

/* =====================================================================
   7. CONTROLLER  — settle, turn, drag, language, resize
   ===================================================================== */
function settle(){
 const s=SCREENS[cur];curId=s.ids[0];
 document.getElementById('label').textContent=pageLabel(s);
 document.querySelector('#bar i').style.width=(SCREENS.length>1?cur/(SCREENS.length-1)*100:0)+'%';
 const isCover=PAGE_BY_ID[s.ids[0]].type==='cover';
 app.classList.toggle('is-cover',isCover);app.classList.toggle('not-cover',!isCover);app.classList.remove('busy');
 prev.disabled=cur==0;next.disabled=cur==SCREENS.length-1;
 {const m=document.getElementById('msg');if(m&&m.dataset.err!=='1')m.style.display='none'}
 sr.textContent=s.ids.map(i=>pageText(PAGE_BY_ID[i])).join('\n');
 if(PAGE_BY_ID[s.ids[0]].type==='game')enterGame();else leaveGame();
 renderStatic()}
function anim(T,from,to,done){
 if(reduce||from==to){renderT(T,to);done();return}
 const dur=340*Math.abs(to-from),t0=performance.now();busy=true;
 const ease=x=>-(Math.cos(Math.PI*x)-1)/2;
 (function step(now){const u=Math.min(1,(now-t0)/dur),p=from+(to-from)*ease(u);renderT(T,p);
  if(u<1)requestAnimationFrame(step);else{busy=false;done()}})(t0)}
function turn(dir){
 if(drag)return;
 if(busy){if(pendingTurns.length<12)pendingTurns.push(dir);return}
 const to=cur+(dir=='next'?1:-1);if(to<0||to>=SCREENS.length)return;
 if(G.live)leaveGame();if(SCREENS[to].ids[0]==='game'&&to>cur)resetGame(true);
 app.classList.add('busy');const T=makeTransition(cur,to);tex(cur);tex(to);
 anim(T,0,1,()=>{cur=to;settle();if(pendingTurns.length){const queued=pendingTurns.shift();turn(queued)}})
}
function setMode(m){mode=m;lk.setAttribute('aria-pressed',m=='ko');le.setAttribute('aria-pressed',m=='en');
 document.querySelectorAll('[data-m]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.m==m));clearTex();if(!busy&&!drag&&SCREENS.length)settle();if(typeof G!=='undefined'&&G.live)updateHud()}
function relayout(){W=app.clientWidth;H=app.clientHeight;DPR=Math.min(2,window.devicePixelRatio||1);if(W*H*DPR*DPR>3.5e6)DPR=Math.sqrt(3.5e6/(W*H));cv.width=Math.round(W*DPR);cv.height=Math.round(H*DPR);gcv.width=cv.width;gcv.height=cv.height;
 const d=document.createElement('div');d.style.cssText='position:fixed;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden';document.body.append(d);const cs=getComputedStyle(d);SAFE=[parseFloat(cs.paddingTop)||0,parseFloat(cs.paddingBottom)||0];d.remove();
 clearTex();LO=computeLayout();SCREENS=buildScreens(LO.two);cur=screenIndexOf(curId);if(!busy&&!drag)settle()}
document.querySelector('.clang').addEventListener('click',e=>{const b=e.target.closest('[data-m]');if(b)setMode(b.dataset.m)});
prev.onclick=()=>turn('prev');next.onclick=()=>turn('next');
lk.onclick=()=>setMode('ko');le.onclick=()=>setMode('en');
app.addEventListener('click',e=>{if(moved){moved=false;return}if(busy||e.target===gcv||e.target.closest('button,.clang'))return;
 app.classList.toggle('ui-off');showUI=!app.classList.contains('ui-off');clearTex();renderStatic()});
document.onkeydown=e=>{if(e.key=='ArrowRight')turn('next');if(e.key=='ArrowLeft')turn('prev')};
let x0=0,t0d=0,down=false,y0=0;
app.addEventListener('pointerdown',e=>{if(busy||e.target===gcv||e.target.closest('button,.clang'))return;down=true;x0=e.clientX;y0=e.clientY;t0d=performance.now();moved=false});
app.addEventListener('pointermove',e=>{if(!down||busy)return;const dx=e.clientX-x0,dy=e.clientY-y0;
 if(!drag){if(Math.abs(dx)<10||Math.abs(dx)<Math.abs(dy))return;const dir=dx<0?'next':'prev',to=cur+(dir=='next'?1:-1);
  if(to<0||to>=SCREENS.length){down=false;return}
  if(G.live)leaveGame();if(SCREENS[to].ids[0]==='game'&&to>cur)resetGame(true);
  app.classList.add('busy');const T=makeTransition(cur,to);tex(cur);tex(to);drag={T,to,p:0};moved=true;try{app.setPointerCapture(e.pointerId)}catch(_){}}
 drag.p=Math.max(0,Math.min(1,Math.abs(dx)/(drag.T.leaf.w*.9)));drag.v=Math.abs(dx)/Math.max(1,performance.now()-t0d);renderT(drag.T,drag.p)});
function endDrag(){if(!down)return;down=false;if(!drag)return;const d=drag;drag=null;
 const complete=d.p>.3||d.v>.5,to=complete?1:0;anim(d.T,d.p,to,()=>{if(complete)cur=d.to;settle()})}
app.addEventListener('pointerup',endDrag);app.addEventListener('pointercancel',endDrag);
addEventListener('resize',relayout);
addEventListener('orientationchange',()=>setTimeout(relayout,180));
if(window.visualViewport)window.visualViewport.addEventListener('resize',relayout);


/* =====================================================================
   7b. GAME — brushing minigame (scrub the plaque monsters away)
   ===================================================================== */
const gcv=document.getElementById('gcv'),gctx=gcv.getContext('2d');
const gcount=document.getElementById('gcount'),gbanner=document.getElementById('gbanner'),gmsg=document.getElementById('gmsg'),gnext=document.getElementById('gnext'),greset=document.getElementById('greset');
const G={live:false,mons:[],parts:[],bx:0,by:0,has:false,press:false,raf:0,last:0,scrubT:0,done:false};
const GT={ko:{left:n=>'남은 부스러기 '+n,done:'와! 다 닦았어요!\n치아마을이 반짝반짝!',next:'다음 이야기로 ›',reset:'다시 하기'},en:{left:n=>'Crumbs left: '+n,done:'Wow, all clean!\nTooth Town is sparkling!',next:'Next story ›',reset:'Play again'}};
if(UI.game){for(const L of ['ko','en']){const u=UI.game[L];if(!u)continue;const g=GT[L];if(u.done)g.done=u.done;if(u.next)g.next=u.next;if(u.reset)g.reset=u.reset;if(u.left)g.left=n=>u.left.replace('{n}',n)}}
function ensureGame(){if(!G.mons.length&&GAME.monsters)resetGame(true)}
function resetGame(silent){G.mons=GAME.monsters.map((m,i)=>({...m,hp:1,wob:i*1.7,shake:0,pop:0,gone:false}));G.parts=[];G.done=false;G.has=false;if(!silent)updateHud()}
function updateHud(){const t=GT[mode],alive=G.mons.filter(m=>!m.gone).length;gcount.textContent=t.left(alive);greset.title=t.reset;greset.setAttribute('aria-label',t.reset);
 if(G.done){gmsg.textContent=t.done;gnext.textContent=t.next;gbanner.style.display='flex'}else gbanner.style.display='none'}
function dropTex(si){const o=texCache.get(si);if(o){if(glOK&&o.t)gl.deleteTexture(o.t);texCache.delete(si)}}
function enterGame(){if(G.live)return;ensureGame();G.live=true;app.classList.add('game-live');dropTex(cur);updateHud();G.last=performance.now();if(!G.raf)G.raf=requestAnimationFrame(gameFrame)}
function leaveGame(){if(!G.live)return;G.live=false;app.classList.remove('game-live');gbanner.style.display='none';gctx.clearRect(0,0,gcv.width,gcv.height);dropTex(cur)}
function mpos(m){const g=LO.game;return{x:g.x+m.cx*g.w,y:g.y+m.cy*g.h,w:m.w*g.w,h:m.h*g.h}}
function drawMonster(c,m,t,anim){const im=IMGS[m.key];if(!im)return;const p=mpos(m);
 const s=m.hp>0?.62+.38*m.hp:1+.3*Math.min(1,m.pop),al=m.hp>0?1:Math.max(0,1-m.pop);
 let rot=0,ox=0,oy=0;if(anim){rot=Math.sin(t*2.1+m.wob)*.035+Math.sin(t*38)*.14*m.shake;ox=Math.sin(t*41)*4*m.shake;oy=m.hp>0?Math.sin(t*1.7+m.wob)*2.5:-m.pop*34}
 c.save();c.globalAlpha=al;c.translate(p.x+ox,p.y+oy);c.rotate(rot);c.scale(s,s);c.drawImage(im,-p.w/2,-p.h/2,p.w,p.h);c.restore()}
function gameBackdrop(ctx,im,g){ // soft, blurred copy of the visible picture stretched over the whole screen (full-bleed look)
 const iw=im.naturalWidth,ih=im.naturalHeight,sx=Math.max(0,-g.x/g.w*iw),sw=Math.min(iw,W/g.w*iw);
 const c=document.createElement('canvas');c.width=10;c.height=18;const x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(im,sx,0,sw,ih,0,0,10,18);
 ctx.imageSmoothingEnabled=true;ctx.drawImage(c,0,0,W,H)}
function drawGameScreen(ctx,page){
 ensureGame();const g=LO.game,im=IMGS.gbg;
 if(im){
  if(g.y>.5||g.y+g.h<H-.5){
   gameBackdrop(ctx,im,g);
   const off=document.createElement('canvas');off.width=ctx.canvas.width;off.height=ctx.canvas.height;const oc=off.getContext('2d');
   oc.scale(DPR,DPR);oc.drawImage(im,g.x,g.y,g.w,g.h);oc.setTransform(1,0,0,1,0,0);oc.globalCompositeOperation='destination-in';
   const gr=oc.createLinearGradient(0,g.y*DPR,0,(g.y+g.h)*DPR),f=.22;
   gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(f,'rgba(0,0,0,1)');gr.addColorStop(1-f,'rgba(0,0,0,1)');gr.addColorStop(1,'rgba(0,0,0,0)');
   oc.fillStyle=gr;oc.fillRect(0,0,off.width,off.height);ctx.drawImage(off,0,0,W,H)
  }else ctx.drawImage(im,g.x,g.y,g.w,g.h)}
 if(!G.live)for(const m of G.mons)if(!m.gone)drawMonster(ctx,m,0,false);
 const cw=Math.min(W,680);drawPageText(ctx,page,{x:(W-cw)/2,y:0,w:cw,h:H})}
function bubble(x,y,big){G.parts.push({k:'b',x,y,vx:(Math.random()-.5)*50,vy:-25-Math.random()*45,life:0,max:.55+Math.random()*.5,r:(big?9:4)+Math.random()*(big?14:7)})}
function star(x,y,r,vx,vy){G.parts.push({k:'s',x,y,vx:vx||0,vy:vy||0,life:0,max:.9+Math.random()*.6,r,rot:Math.random()*3})}
function scrub(dist){
 const g=LO.game,rr=g.h*.03;let hit=false;
 for(const m of G.mons){if(m.gone||m.hp<=0)continue;const p=mpos(m);
  const dx=(G.bx-p.x)/(p.w/2+rr),dy=(G.by-p.y)/(p.h/2+rr);
  if(dx*dx+dy*dy<=1){hit=true;m.shake=1;m.hp-=dist/(Math.max(p.w,p.h)*1.15);
   if(Math.random()<Math.min(1,dist/12))bubble(G.bx+(Math.random()-.5)*20,G.by+(Math.random()-.5)*20,false);
   if(m.hp<=0){m.hp=0;m.pop=0;for(let i=0;i<9;i++)bubble(p.x,p.y,true);star(p.x,p.y,14+Math.random()*8,0,-30)}}}
 if(hit)G.scrubT=.3}
function checkDone(){if(!G.done&&G.mons.length&&G.mons.every(m=>m.gone)){G.done=true;const g=LO.game,cx=g.x+.72*g.w,cy=g.y+.5*g.h;
  for(let i=0;i<46;i++){const a=Math.random()*6.283,sp=60+Math.random()*220;star(cx+(Math.random()-.5)*g.w*.18,cy+(Math.random()-.5)*g.h*.3,8+Math.random()*16,Math.cos(a)*sp,Math.sin(a)*sp-40)}
  updateHud()}}
function drawParts(c){for(const p of G.parts){const a=Math.max(0,1-p.life/p.max);c.save();c.globalAlpha=a;
  if(p.k==='b'){c.beginPath();c.arc(p.x,p.y,p.r,0,6.283);c.fillStyle='rgba(255,255,255,.5)';c.fill();c.lineWidth=1.6;c.strokeStyle='rgba(120,175,230,.85)';c.stroke();c.beginPath();c.arc(p.x-p.r*.3,p.y-p.r*.3,p.r*.22,0,6.283);c.fillStyle='rgba(255,255,255,.9)';c.fill()}
  else{c.translate(p.x,p.y);c.rotate(p.rot);c.beginPath();for(let i=0;i<8;i++){const rad=i%2?p.r*.3:p.r,an=i*Math.PI/4;c.lineTo(Math.cos(an)*rad,Math.sin(an)*rad)}c.closePath();c.fillStyle='#ffe27a';c.fill();c.strokeStyle='rgba(255,255,255,.9)';c.lineWidth=1.2;c.stroke()}
  c.restore()}}
function gameFrame(now){
 if(!G.live){G.raf=0;return}G.raf=requestAnimationFrame(gameFrame);
 if(now-G.last<30)return;
 const dt=Math.min(.05,(now-G.last)/1000||.016);G.last=now;const t=now/1000;
 G.scrubT=Math.max(0,G.scrubT-dt);
 let before=G.mons.filter(m=>!m.gone).length;
 for(const m of G.mons){m.shake=Math.max(0,m.shake-dt*3.5);if(!m.gone&&m.hp<=0){m.pop+=dt*2.4;if(m.pop>=1)m.gone=true}}
 if(G.mons.filter(m=>!m.gone).length!==before)updateHud();
 for(const p of G.parts){p.life+=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;if(p.k==='b')p.vy-=10*dt;else p.rot+=dt*2}
 G.parts=G.parts.filter(p=>p.life<p.max);if(G.parts.length>140)G.parts.splice(0,G.parts.length-140);
 checkDone();
 const c=gctx;c.setTransform(DPR,0,0,DPR,0,0);c.clearRect(0,0,W,H);
 for(const m of G.mons)if(!m.gone)drawMonster(c,m,t,true);
 drawParts(c);
 if(G.has&&IMGS.brush){const b=GAME.brush,bh=LO.game.h*.36,bw=bh*b.aspect;c.save();c.translate(G.bx,G.by);c.rotate(Math.sin(t*30)*.09*Math.min(1,G.scrubT*4)-.12);c.drawImage(IMGS.brush,-b.ax*bw,-b.ay*bh,bw,bh);c.restore()}}
function gPoint(e){const r=gcv.getBoundingClientRect();let x=e.clientX-r.left,y=e.clientY-r.top;if(e.pointerType==='touch'){x-=LO.game.h*.02;y-=LO.game.h*.09}return{x,y}}
gcv.addEventListener('pointerdown',e=>{if(!G.live)return;e.preventDefault();e.stopPropagation();try{gcv.setPointerCapture(e.pointerId)}catch(_){}
 G.press=true;const p=gPoint(e);G.bx=p.x;G.by=p.y;G.has=true;scrub(26)});
gcv.addEventListener('pointermove',e=>{if(!G.live)return;e.stopPropagation();const p=gPoint(e);
 if(G.has&&(G.press||e.pointerType==='mouse')){const d=Math.hypot(p.x-G.bx,p.y-G.by);if(d>.5){G.bx=p.x;G.by=p.y;scrub(Math.min(d,70));if(G.press&&d>5&&Math.random()<.4)bubble(G.bx,G.by,false)}}
 else if(!G.has||e.pointerType==='mouse'){G.bx=p.x;G.by=p.y;G.has=true}});
gcv.addEventListener('pointerup',()=>{G.press=false});gcv.addEventListener('pointercancel',()=>{G.press=false});
greset.onclick=()=>{resetGame();G.last=performance.now()};
gnext.onclick=()=>turn('next');

/* =====================================================================
   8. BOOT  — load images, start
   ===================================================================== */
function showMsg(s){const m=document.getElementById('msg');if(m){m.style.display='flex';m.textContent=s}}
window.addEventListener('error',e=>showMsg('뷰어를 불러오지 못했어요.\nSafari에서 링크로 다시 열어 주세요.\n('+(e.message||'오류')+')'));
window.addEventListener('unhandledrejection',e=>showMsg('뷰어를 불러오지 못했어요.\n('+((e.reason&&e.reason.message)||e.reason||'오류')+')'));
if(UI.loading){const m=document.getElementById('msg');if(m)m.textContent=UI.loading}
if(UI.coverLanguage){const s=document.querySelector('.clang span');if(s)s.textContent=UI.coverLanguage}
if(BOOK.title&&BOOK.title.en)document.title=fill(BOOK.title.en,'en');
setMode('ko');
const keys=Object.keys(ASSET);
Promise.all(keys.map(k=>new Promise(r=>{const im=new Image();im.onload=()=>{IMGS[k]=im;r()};im.onerror=()=>r();im.src=resolveAsset(ASSET[k])}))).then(()=>{relayout()});
if(document.fonts&&document.fonts.load)Promise.all([document.fonts.load('700 20px "Gowun Batang"'),document.fonts.ready]).then(()=>{clearTex();if(!busy&&!drag&&SCREENS.length)settle()}).catch(()=>{});
};
