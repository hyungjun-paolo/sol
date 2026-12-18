/* 이북 뷰어 (data/book.json + images/ 를 읽어서 그려요)
   뷰어 코드는 보통 수정할 필요가 없어요. 글은 data/book.json, 그림은 images/ 폴더를 바꾸세요. */
   window.startViewer = function (DATA) {
    /* =====================================================================
       1. DATA  — book.json (pages, spreads) + assets (id -> image)
       ===================================================================== */
    const BOOK = DATA, ASSET = DATA.assets, GAME = DATA.game, UI = DATA.ui || {};
    const resolveAsset = p => (window.__ASSET_DATA__ && window.__ASSET_DATA__[p]) || p;
    const QS = new URLSearchParams(location.search);
    /* ---- personalization: Korean name + josa --------------------------- */
    const CH = { ko: QS.get('name') || BOOK.child.ko, en: QS.get('en') || BOOK.child.en };
    function hasJong(n) { const c = n.trim().slice(-1).charCodeAt(0); return c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 !== 0; }
    function josa(n, pair) {
      if (pair === '으로/로') {
        const c = n.trim().slice(-1).charCodeAt(0);
        const r = c >= 0xAC00 && c <= 0xD7A3 && (c - 0xAC00) % 28 === 8;
        return hasJong(n) && !r ? '으로' : '로';
      }
      const a = pair.split('/');
      return hasJong(n) ? a[0] : a[1];
    }
    CH.call = QS.get('call') || (hasJong(CH.ko) ? CH.ko + '이' : CH.ko);
    function fill(t, lang) {
      if (!t) return '';
      if (lang !== 'ko') return t.replace(/\{n(?::[^}]+)?\}/g, CH.en);
      const c = CH.call;
      return t.replace(/\{n(?::([^}]+))?\}/g, (m, j) => j ? c + josa(c, j) : c);
    }
    const PAGES = BOOK.pages.map(p => ({ ...p, ko: fill(p.ko, 'ko'), en: fill(p.en, 'en') }));
    const PAGE_BY_ID = Object.fromEntries(PAGES.map(p => [p.id, p]));
    const SPREAD_BY_ID = Object.fromEntries(BOOK.spreads.map(s => [s.id, s]));
    const STORY_N = PAGES.filter(p => p.type === 'story').length;
    const FONT = '"Gowun Batang","Noto Serif KR","Nanum Myeongjo","AppleMyungjo","Batang",serif';
    const LABELS = UI.labels || {
      ko: { cover: '표지', endpaper: '속표지', endpaper2: '뒷속표지', back: '뒤표지', game: '양치 게임' },
      en: { cover: 'Cover', endpaper: 'Front endpaper', endpaper2: 'Back endpaper', back: 'Back cover', game: 'Brushing game' }
    };
  
    /* =====================================================================
       2. STATE  — current page id, language, layout
       ===================================================================== */
    const app = document.getElementById('app'), cv = document.getElementById('cv'), gcv = document.getElementById('gcv'), sr = document.getElementById('sr');
    const prev = document.getElementById('prev'), next = document.getElementById('next'), lk = document.getElementById('lk'), le = document.getElementById('le');
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let curId = PAGES[0].id, mode = 'ko', showUI = true, W = 0, H = 0, DPR = 1, SAFE = [0, 0], LO = null, SCREENS = [], busy = false, drag = null, moved = false, pendingTurns = [];
    const IMGS = {}, texCache = new Map();
  
    /* =====================================================================
       3. LAYOUT ENGINE  — one page vs two-page spread, aspect-safe
       ===================================================================== */
    function aspects() {
      const s = IMGS[BOOK.spreads[0].image], c = IMGS[PAGES[0].image];
      return {
        page: s ? s.naturalWidth / (2 * s.naturalHeight) : BOOK.pageAspect,
        cover: c ? c.naturalWidth / c.naturalHeight : BOOK.coverAspect
      };
    }
    function computeLayout() {
      const a = aspects();
      const ca = (IMGS.cover && IMGS.cover.naturalWidth / IMGS.cover.naturalHeight) || BOOK.coverAspect;
      const two = W >= 640 && W / H >= 1.0;
      const o = { two, ca };
      o.stage = { x: 0, y: 0, w: W, h: H };
  
      const ga = IMGS.gbg ? IMGS.gbg.naturalWidth / IMGS.gbg.naturalHeight : GAME.bgAspect;
      let gw = W, gh = W / ga;
      if (gh < H) { gh = H; gw = H * ga; }
      o.game = { x: (W - gw) / 2, y: (H - gh) / 2, w: gw, h: gh };
  
      const cw0 = H * ca;
      const useFitW = cw0 > W;
      const cw = useFitW ? W : cw0;
      const ch = useFitW ? W / ca : H;
      o.center = { x: (W - cw) / 2, y: (H - ch) / 2, w: cw, h: ch };
      o.page = o.center;
  
      if (two) {
        o.left = { x: 0, y: 0, w: W / 2, h: H };
        o.right = { x: W / 2, y: 0, w: W / 2, h: H };
      } else {
        o.left = o.center;
        o.right = o.center;
      }
  
      return o;
    }
  
    /* =====================================================================
       4. NAVIGATION MODEL  — pages -> screens (1 page or 1 spread)
       ===================================================================== */
    function buildScreens(two) {
      if (!two) return PAGES.map(p => ({ ids: [p.id], kind: p.type === 'game' ? 'game' : 'single' }));
      const out = [], seen = new Set();
      PAGES.forEach(p => {
        if (seen.has(p.id)) return;
        if (p.type === 'game') { seen.add(p.id); out.push({ ids: [p.id], kind: 'game' }); return; }
        if (p.spread) { const s = SPREAD_BY_ID[p.spread]; s.pages.forEach(i => seen.add(i)); out.push({ ids: s.pages.slice(), kind: 'spread' }); }
        else { seen.add(p.id); out.push({ ids: [p.id], kind: 'single' }); }
      });
      return out;
    }
    function screenIndexOf(id) { const k = SCREENS.findIndex(s => s.ids.includes(id)); return k < 0 ? 0 : k; }
    let cur = 0; // index into SCREENS
    function pageLabel(s) {
      const ids = s.ids, ps = ids.map(i => PAGE_BY_ID[i]);
      const st = ps.filter(p => p.type === 'story');
      if (st.length) {
        const nums = st.map(p => PAGES.filter(q => q.type === 'story').indexOf(p) + 1);
        return (nums.length > 1 ? nums[0] + '–' + nums[1] : nums[0]) + ' / ' + STORY_N;
      }
      return LABELS[mode][ps[0].label] || '';
    }
  
    /* =====================================================================
       5. PAGE RENDERER  — draws one screen into a stage-size canvas
       ===================================================================== */
    function wrap(ctx, text, maxW) {
      const out = [];
      text.split('\n').forEach(par => {
        let line = '';
        par.split(' ').forEach(w => {
          const t = line ? line + ' ' + w : w;
          if (!line || ctx.measureText(t).width <= maxW) line = t;
          else { out.push(line); line = w; }
        });
        out.push(line);
      });
      return out;
    }
    function rr(ctx, x, y, w, h, r) {
      ctx.beginPath(); ctx.moveTo(x + r, y);
      ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
      ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
    }
    function glow(ctx, s, x, y) { ctx.shadowColor = 'rgba(251,245,234,.9)'; ctx.shadowBlur = 3; ctx.fillText(s, x, y); ctx.shadowBlur = 0; }
    function pageText(p) { return mode === 'ko' ? p.ko : p.en; }
    function coverFit(ctx, im, r, fx, fy, sx0, sw0) {
      const iw = sw0 || im.naturalWidth, ih = im.naturalHeight, k = Math.max(r.w / iw, r.h / ih), sw = r.w / k, sh = r.h / k;
      ctx.drawImage(im, (sx0 || 0) + (iw - sw) * fx, (ih - sh) * fy, sw, sh, r.x, r.y, r.w, r.h);
    }
    function drawPageArt(ctx, p, r) {
      ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip();
      const key = p.type === 'story' ? SPREAD_BY_ID[p.spread].image : p.image, im = key && IMGS[key];
      if (im) {
        if (p.type === 'story') {
          const left = p.position === 'left';
          if (LO.two) {
            const k = Math.max(W / im.naturalWidth, H / im.naturalHeight), sw = W / k, sh = H / k, sx0 = (im.naturalWidth - sw) / 2, sy0 = (im.naturalHeight - sh) * .4;
            ctx.drawImage(im, sx0 + (left ? 0 : sw / 2), sy0, sw / 2, sh, r.x, r.y, r.w, r.h);
          } else {
            const half = im.naturalWidth / 2;
            coverFit(ctx, im, r, left ? .8 : .2, .4, left ? 0 : half, half);
          }
        } else coverFit(ctx, im, r, .5, .4);
      } else {
        const g = ctx.createLinearGradient(r.x, r.y, r.x + r.w, r.y + r.h);
        if (p.type === 'story') { g.addColorStop(0, '#f1c3a5'); g.addColorStop(1, '#a8bca0'); }
        else { g.addColorStop(0, '#f7f0e1'); g.addColorStop(1, '#e2d6bd'); }
        ctx.fillStyle = g; ctx.fillRect(r.x, r.y, r.w, r.h);
        if (p.type === 'story') {
          ctx.fillStyle = 'rgba(70,62,50,.75)'; ctx.textAlign = 'center'; ctx.font = '13px ' + FONT;
          ctx.fillText('PAGE ' + (PAGES.filter(q => q.type === 'story').indexOf(p) + 1), r.x + r.w / 2, r.y + r.h * .38);
          wrap(ctx, SPREAD_BY_ID[p.spread].scene || '', r.w - 48).forEach((l, k) => ctx.fillText(l, r.x + r.w / 2, r.y + r.h * .38 + 22 + k * 18));
        }
      }
      ctx.restore();
    }
    function drawPageText(ctx, p, r, opt) {
      const forceShow = !!(opt && opt.forceShow);
      if (!showUI && !forceShow) return;
      const t = pageText(p); if (!t) return;
      ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = '#3E3A34';
      if (p.type === 'cover') {
        const fs = Math.max(26, Math.min(46, r.w / 12)) * (mode === 'ko' ? 1 : .8), lh = fs * 1.35;
        ctx.font = '600 ' + fs + 'px ' + FONT;
        const lines = wrap(ctx, t, r.w - 40);
        let y = r.y + SAFE[0] + 44 + fs;
        lines.forEach(l => { glow(ctx, l, r.x + r.w / 2, y); y += lh; });
        return;
      }
      const fs = Math.max(18, Math.min(26, r.w / 21)), lh = fs * 1.65;
      ctx.font = '600 ' + fs + 'px ' + FONT;
      const m = Math.max(12, r.w * .03), lines = wrap(ctx, t, r.w - 2 * m - 36), ch = lines.length * lh + 32;
      const cy = (opt && opt.top != null) ? opt.top : (r.y + r.h - (LO.two ? m + 8 : 76 + SAFE[1]) - ch);
      ctx.save(); ctx.shadowColor = 'rgba(60,50,30,.18)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
      ctx.fillStyle = 'rgba(246,238,224,.82)'; rr(ctx, r.x + m, cy, r.w - 2 * m, ch, 20); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#3E3A34';
      lines.forEach((l, k) => glow(ctx, l, r.x + r.w / 2, cy + 16 + k * lh + lh * .72));
    }
    function drawScreen(si) {
      const s = SCREENS[si], c = document.createElement('canvas');
      c.width = Math.round(W * DPR); c.height = Math.round(H * DPR);
      const ctx = c.getContext('2d'); ctx.scale(DPR, DPR);
      ctx.fillStyle = '#F3EBDC'; ctx.fillRect(0, 0, W, H);
      const ps = s.ids.map(i => PAGE_BY_ID[i]);
      if (s.kind === 'game') { drawGameScreen(ctx, ps[0]); return c; }
      if (LO.two && s.kind === 'spread') {
        drawPageArt(ctx, ps[0], LO.left); drawPageArt(ctx, ps[1], LO.right);
        const g1 = ctx.createLinearGradient(W / 2 - 26, 0, W / 2, 0);
        g1.addColorStop(0, 'rgba(40,28,12,0)'); g1.addColorStop(1, 'rgba(40,28,12,.13)');
        ctx.fillStyle = g1; ctx.fillRect(W / 2 - 26, 0, 26, H);
        const g2 = ctx.createLinearGradient(W / 2, 0, W / 2 + 26, 0);
        g2.addColorStop(0, 'rgba(40,28,12,.15)'); g2.addColorStop(1, 'rgba(40,28,12,0)');
        ctx.fillStyle = g2; ctx.fillRect(W / 2, 0, 26, H);
        drawPageText(ctx, ps[0], LO.left); drawPageText(ctx, ps[1], LO.right);
      } else {
        const r = LO.two ? LO.center : LO.page;
        drawPageArt(ctx, ps[0], r); drawPageText(ctx, ps[0], r);
      }
      return c;
    }
  
    /* =====================================================================
       6. WEBGL PAGE-CURL  — leaf rect, fold line, diagonal peel
       ===================================================================== */
    const gl = cv.getContext('webgl', { alpha: false, antialias: false, preserveDrawingBuffer: true });
    let U = {}, glOK = false, ctx2 = null;
    const VS = 'attribute vec2 a;varying vec2 v;void main(){v=vec2((a.x+1.)*.5,(1.-a.y)*.5);gl_Position=vec4(a,0.,1.);}';
    const FS = `precision highp float;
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
     if(s>=f&&s<=f+R){
      float x=clamp((s-f)/R,0.,1.),th=asin(x),so=f+R*th;vec2 qo=q+(so-s)*n;
      float a1=clamp(rd(qo)+.5,0.,1.)*clamp(f+R-s+.5,0.,1.);
      col=mix(col,tx(uA,qo)*(1.-.2*x*x),a1);}
     float a=0.,shade=1.,so2=0.;bool has=false;
     if(s>=f){if(s<=f+R){float th=PI-asin(clamp((s-f)/R,0.,1.));so2=f+R*th;vec2 nn=vec2(sin(th),-cos(th));float lit=clamp(dot(nn,normalize(vec2(-.5,.85))),0.,1.);shade=mix(1.,.78+.1*lit,sqrt(env));has=true;}}
     else{so2=2.*f+PI*R-s;shade=1.-.12*env;has=true;}
     if(has){vec2 qo=q+(so2-s)*n;a=clamp(rd(qo)+.5,0.,1.);if(s>=f)a*=clamp(f+R-s+.5,0.,1.);
      vec2 qm=(uMode>.5)?vec2(2.*uLeaf.x-qo.x,qo.y):vec2(uLeaf.x+uLeaf.z-qo.x,qo.y);
      vec3 verso=mix(tx(uB,qm),vec3(.93,.90,.84),.2);
      col=mix(col,verso*shade,a);}
     gl_FragColor=vec4(col,1.);
    }`;
    function sh(t, src) {
      const o = gl.createShader(t); gl.shaderSource(o, src); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw gl.getShaderInfoLog(o);
      return o;
    }
    if (gl) {
      try {
        const pr = gl.createProgram();
        gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
        gl.linkProgram(pr); gl.useProgram(pr);
        const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const al = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(al); gl.vertexAttribPointer(al, 2, gl.FLOAT, false, 0, 0);
        ['uA', 'uB', 'uSize', 'uN', 'uP', 'uLeaf', 'uF', 'uR', 'uMode', 'uFlip', 'uProg'].forEach(k => U[k] = gl.getUniformLocation(pr, k));
        glOK = true;
      } catch (e) { console.error(e); }
    }
    if (!glOK) ctx2 = cv.getContext('2d');
    function tex(si) {
      si = Math.max(0, Math.min(SCREENS.length - 1, si));
      let t = texCache.get(si); if (t) return t;
      const c = drawScreen(si);
      if (glOK) {
        const x = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, x);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
        [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]
          .forEach(a => gl.texParameteri(gl.TEXTURE_2D, a[0], a[1]));
        t = { t: x };
      } else t = { c };
      texCache.set(si, t);
      while (texCache.size > 6) {
        const k = texCache.keys().next().value, o = texCache.get(k);
        if (glOK && o.t) gl.deleteTexture(o.t);
        texCache.delete(k);
      }
      return t;
    }
    function clearTex() { if (glOK) texCache.forEach(o => gl.deleteTexture(o.t)); texCache.clear(); }
    function makeTransition(from, to) {
      const X = SCREENS[from], Y = SCREENS[to], nextDir = to > from;
      const spreadMode = LO.two && X.kind === 'spread' && Y.kind === 'spread';
      let leaf;
      if (!LO.two || X.kind === 'game') leaf = { x: 0, y: 0, w: W, h: H };
      else if (spreadMode) leaf = nextDir ? LO.right : LO.left;
      else leaf = X.kind === 'spread' ? (nextDir ? LO.right : LO.left) : LO.center;
      const flip = !nextDir;
      if (flip) leaf = { x: W - leaf.x - leaf.w, y: leaf.y, w: leaf.w, h: leaf.h };
      return { from, to, next: nextDir, flip, spreadMode, leaf };
    }
    const AL0 = 14 * Math.PI / 180;
    function renderT(T, p) {
      const A = tex(T.from), B = tex(T.to), lf = T.leaf;
      if (glOK) {
        gl.viewport(0, 0, cv.width, cv.height);
        const env = Math.sin(Math.PI * p); let al, f, R;
        if (T.spreadMode) {
          al = AL0 * (1 - p); R = lf.w * .2 * Math.pow(env, .8);
          f = (lf.w * Math.cos(al) + lf.h / 2 * Math.sin(al)) * (1 - p);
        } else {
          al = AL0; R = lf.w * (.085 + .05 * env);
          const f0 = lf.w * Math.cos(al) + lf.h / 2 * Math.sin(al);
          const f1 = -(lf.x + lf.h / 2 * Math.sin(al) + lf.w * .15 + 10);
          f = f0 + (f1 - f0) * p;
        }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, A.t); gl.uniform1i(U.uA, 0);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, B.t); gl.uniform1i(U.uB, 1);
        gl.uniform2f(U.uSize, W, H); gl.uniform2f(U.uN, Math.cos(al), Math.sin(al)); gl.uniform2f(U.uP, lf.x, lf.y + lf.h / 2);
        gl.uniform4f(U.uLeaf, lf.x, lf.y, lf.x + lf.w, lf.y + lf.h); gl.uniform1f(U.uF, f); gl.uniform1f(U.uR, R);
        gl.uniform1f(U.uMode, T.spreadMode ? 1 : 0); gl.uniform1f(U.uFlip, T.flip ? 1 : 0); gl.uniform1f(U.uProg, p);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } else {
        const c = ctx2; c.clearRect(0, 0, cv.width, cv.height);
        c.globalAlpha = 1; c.drawImage(A.c, 0, 0, cv.width, cv.height);
        c.globalAlpha = p; c.drawImage(B.c, 0, 0, cv.width, cv.height);
        c.globalAlpha = 1;
      }
    }
    function renderStatic() { const T = makeTransition(cur, Math.min(cur + 1, SCREENS.length - 1)); renderT(T, 0); }
  
    /* =====================================================================
       7. CONTROLLER  — settle, turn, drag, language, resize
       ===================================================================== */
    function settle() {
      const s = SCREENS[cur]; curId = s.ids[0];
      document.getElementById('label').textContent = pageLabel(s);
      document.querySelector('#bar i').style.width = (SCREENS.length > 1 ? cur / (SCREENS.length - 1) * 100 : 0) + '%';
      const isCover = PAGE_BY_ID[s.ids[0]].type === 'cover';
      app.classList.toggle('is-cover', isCover); app.classList.toggle('not-cover', !isCover); app.classList.remove('busy');
      prev.disabled = cur == 0; next.disabled = cur == SCREENS.length - 1;
      { const m = document.getElementById('msg'); if (m && m.dataset.err !== '1') m.style.display = 'none'; }
      sr.textContent = s.ids.map(i => pageText(PAGE_BY_ID[i])).join('\n');
      if (PAGE_BY_ID[s.ids[0]].type === 'game') enterGame(PAGE_BY_ID[s.ids[0]]); else leaveGame();
      renderStatic();
    }
    function anim(T, from, to, done) {
      if (reduce || from == to) { renderT(T, to); done(); return; }
      const dur = 600 * Math.abs(to - from), t0 = performance.now(); busy = true;
      const ease = x => -(Math.cos(Math.PI * x) - 1) / 2;
      (function step(now) {
        const u = Math.min(1, (now - t0) / dur), p = from + (to - from) * ease(u); renderT(T, p);
        if (u < 1) requestAnimationFrame(step); else { busy = false; done(); }
      })(t0);
    }
    function turn(dir) {
      if (drag) return;
      if (busy) { if (pendingTurns.length < 12) pendingTurns.push(dir); return; }
      const to = cur + (dir == 'next' ? 1 : -1); if (to < 0 || to >= SCREENS.length) return;
      if (window.__ACTIVE_GAME_MOD && typeof window.__ACTIVE_GAME_MOD.isLive === 'function' && window.__ACTIVE_GAME_MOD.isLive()) leaveGame();
      if (SCREENS[to].ids[0] === 'game' && to > cur && window.__ACTIVE_GAME_MOD && typeof window.__ACTIVE_GAME_MOD.reset === 'function') window.__ACTIVE_GAME_MOD.reset(true);
      app.classList.add('busy'); const T = makeTransition(cur, to); tex(cur); tex(to);
      anim(T, 0, 1, () => { cur = to; settle(); if (pendingTurns.length) { const queued = pendingTurns.shift(); turn(queued); } });
    }
    function setMode(m) {
      mode = m;
      document.documentElement.lang = m;
      lk.setAttribute('aria-pressed', m == 'ko'); le.setAttribute('aria-pressed', m == 'en');
      document.querySelectorAll('[data-m]').forEach(b => b.setAttribute('aria-pressed', b.dataset.m == m));
      if (window.__ACTIVE_GAME_MOD && typeof window.__ACTIVE_GAME_MOD.onLangChange === 'function') {
        window.__ACTIVE_GAME_MOD.onLangChange(m);
      }
      clearTex();
      if (!busy && !drag && SCREENS.length) settle();
    }
    function relayout() {
      W = app.clientWidth; H = app.clientHeight;
      DPR = Math.min(2, window.devicePixelRatio || 1);
      if (W * H * DPR * DPR > 3.5e6) DPR = Math.sqrt(3.5e6 / (W * H));
      cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
      gcv.width = cv.width; gcv.height = cv.height;
      const d = document.createElement('div');
      d.style.cssText = 'position:fixed;padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom);visibility:hidden';
      document.body.append(d); const cs = getComputedStyle(d);
      SAFE = [parseFloat(cs.paddingTop) || 0, parseFloat(cs.paddingBottom) || 0]; d.remove();
      clearTex(); LO = computeLayout(); SCREENS = buildScreens(LO.two); cur = screenIndexOf(curId);
      if (!busy && !drag) settle();
    }
    document.querySelector('.clang').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) setMode(b.dataset.m); });
    prev.onclick = () => turn('prev'); next.onclick = () => turn('next');
    lk.onclick = () => setMode('ko'); le.onclick = () => setMode('en');
    app.addEventListener('click', e => {
      if (moved) { moved = false; return; }
      if (busy || e.target === gcv || e.target.closest('button,.clang,#ghud,#gbanner')) return;
      if (app.classList.contains('game-live') || (window.__ACTIVE_GAME_MOD && typeof window.__ACTIVE_GAME_MOD.isLive === 'function' && window.__ACTIVE_GAME_MOD.isLive())) {
        forceGameHudVisible(true);
        return;
      }
      app.classList.toggle('ui-off'); showUI = !app.classList.contains('ui-off'); clearTex(); renderStatic();
    });
    document.onkeydown = e => { if (e.key == 'ArrowRight') turn('next'); if (e.key == 'ArrowLeft') turn('prev'); };
    let x0 = 0, t0d = 0, down = false, y0 = 0;
    app.addEventListener('pointerdown', e => {
      if (busy || e.target === gcv || e.target.closest('button,.clang,#ghud,#gbanner')) return;
      down = true; x0 = e.clientX; y0 = e.clientY; t0d = performance.now(); moved = false;
    });
    app.addEventListener('pointermove', e => {
      if (!down || busy) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (!drag) {
        if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(dy)) return;
        const dir = dx < 0 ? 'next' : 'prev', to = cur + (dir == 'next' ? 1 : -1);
        if (to < 0 || to >= SCREENS.length) { down = false; return; }
        if (window.__ACTIVE_GAME_MOD && typeof window.__ACTIVE_GAME_MOD.isLive === 'function' && window.__ACTIVE_GAME_MOD.isLive()) leaveGame();
        if (SCREENS[to].ids[0] === 'game' && to > cur && window.__ACTIVE_GAME_MOD && typeof window.__ACTIVE_GAME_MOD.reset === 'function') window.__ACTIVE_GAME_MOD.reset(true);
        app.classList.add('busy'); const T = makeTransition(cur, to); tex(cur); tex(to);
        drag = { T, to, p: 0 }; moved = true; try { app.setPointerCapture(e.pointerId); } catch (_) {}
      }
      drag.p = Math.max(0, Math.min(1, Math.abs(dx) / (drag.T.leaf.w * .9)));
      drag.v = Math.abs(dx) / Math.max(1, performance.now() - t0d);
      renderT(drag.T, drag.p);
    });
    function endDrag() {
      if (!down) return; down = false; if (!drag) return;
      const d = drag; drag = null;
      const complete = d.p > .3 || d.v > .5, to = complete ? 1 : 0;
      anim(d.T, d.p, to, () => { if (complete) cur = d.to; settle(); });
    }
    app.addEventListener('pointerup', endDrag); app.addEventListener('pointercancel', endDrag);
    addEventListener('resize', relayout);
    addEventListener('orientationchange', () => setTimeout(relayout, 180));
    if (window.visualViewport) window.visualViewport.addEventListener('resize', relayout);
  
    /* =====================================================================
       7b. GAME MODULE BRIDGE — delegates minigames to window.GAME_REGISTRY
       ===================================================================== */
    function dropTex(si) { const o = texCache.get(si); if (o) { if (glOK && o.t) gl.deleteTexture(o.t); texCache.delete(si); } }
    function resolveGameKey(page) { return (page && page.gameId) || BOOK.minigame || 'brushing'; }
    function getGameModule(page) {
      const key = resolveGameKey(page);
      let mod = window.__ACTIVE_GAME_MOD;
      if (!mod || mod._key !== key) {
        const registry = window.GAME_REGISTRY || window.BOOK_GAMES;
        const factory = registry && registry[key];
        if (!factory) return null;
        const inst = factory({
          canvas: document.getElementById('gcv'),
          ctx2d: document.getElementById('gcv').getContext('2d'),
          hud: {
            countEl: document.getElementById('gcount'),
            bannerEl: document.getElementById('gbanner'),
            msgEl: document.getElementById('gmsg'),
            nextEl: document.getElementById('gnext'),
            resetEl: document.getElementById('greset')
          },
          getLayout: () => LO,
          getSize: () => ({ W, H }),
          getDpr: () => DPR,
          getSafe: () => SAFE,
          images: IMGS,
          gameConfig: GAME,
          uiConfig: UI,
          getLang: () => mode,
          onNext: () => turn('next'),
          onDirtyScreen: dropTex,
          drawPageText: (ctx, p, r, opt) => drawPageText(ctx, p, r, { ...(opt || {}), forceShow: true })
        });
        mod = Object.assign(inst, { _key: key });
        window.__ACTIVE_GAME_MOD = mod;
      }
      return mod;
    }
    function drawGameScreen(ctx, page) {
      const mod = getGameModule(page);
      if (mod && typeof mod.drawStaticBoard === 'function') { mod.drawStaticBoard(ctx, page); return; }
      const cw = Math.min(W, 680);
      drawPageText(ctx, page, { x: (W - cw) / 2, y: 0, w: cw, h: H }, { forceShow: true });
    }
    function forceGameHudVisible(isGamePage) {
      const hudEl = document.getElementById('ghud')
        || document.getElementById('gcount')?.closest('[id*="hud"], [class*="hud"]')
        || document.getElementById('gcount')?.parentElement;
      if (!hudEl) return;
  
      if (!isGamePage) {
        hudEl.style.removeProperty('opacity');
        hudEl.style.removeProperty('visibility');
        hudEl.style.removeProperty('pointer-events');
        return;
      }
  
      const apply = () => {
        hudEl.classList.remove('hidden', 'is-hidden', 'fade-out');
        hudEl.style.setProperty('opacity', '1', 'important');
        hudEl.style.setProperty('visibility', 'visible', 'important');
        hudEl.style.setProperty('pointer-events', 'auto', 'important');
      };
      apply();
      requestAnimationFrame(apply);
    }
    function enterGame(page) {
      const mod = getGameModule(page);
      const wasOff = app.classList.contains('ui-off') || !showUI;
      app.classList.remove('ui-off');
      app.classList.add('game-live');
      forceGameHudVisible(true);
      if (mod && typeof mod.mount === 'function') mod.mount(cur, page);
      if (mod && typeof mod.onLangChange === 'function') mod.onLangChange(mode);
      if (wasOff) dropTex(cur);
    }
    function leaveGame() {
      app.classList.remove('game-live');
      forceGameHudVisible(false);
      app.classList.toggle('ui-off', !showUI);
      if (window.__ACTIVE_GAME_MOD && typeof window.__ACTIVE_GAME_MOD.unmount === 'function') window.__ACTIVE_GAME_MOD.unmount(cur);
    }
  
    /* =====================================================================
       8. BOOT  — load images, pre-warm full-book fonts, start
       ===================================================================== */
    function showMsg(s) { const m = document.getElementById('msg'); if (m) { m.style.display = 'flex'; m.textContent = s; } }
    window.addEventListener('error', e => showMsg('뷰어를 불러오지 못했어요.\nSafari에서 링크로 다시 열어 주세요.\n(' + (e.message || '오류') + ')'));
    window.addEventListener('unhandledrejection', e => showMsg('뷰어를 불러오지 못했어요.\n(' + ((e.reason && e.reason.message) || e.reason || '오류') + ')'));
    if (UI.loading) { const m = document.getElementById('msg'); if (m) m.textContent = UI.loading; }
    if (UI.coverLanguage) { const s = document.querySelector('.clang span'); if (s) s.textContent = UI.coverLanguage; }
    if (BOOK.title && BOOK.title.en) document.title = fill(BOOK.title.en, 'en');
    setMode('ko');
  
    const allText = [
      BOOK.title && BOOK.title.ko,
      BOOK.title && BOOK.title.en,
      CH.ko, CH.en, CH.call,
      ...Object.values(LABELS.ko || {}),
      ...Object.values(LABELS.en || {}),
      ...PAGES.map(p => (p.ko || '') + (p.en || ''))
    ].filter(Boolean).join('');
    const uniqueChars = [...new Set(allText.replace(/\s+/g, ''))].join('') || '가나다라마바사아자차카타파하';
  
    const keys = Object.keys(ASSET);
    const imgsReady = Promise.all(keys.map(k => new Promise(r => { const im = new Image(); im.onload = () => { IMGS[k] = im; r(); }; im.onerror = () => r(); im.src = resolveAsset(ASSET[k]); })));
    const fontReady = (document.fonts && document.fonts.load)
      ? Promise.all([
          document.fonts.load('400 20px "Gowun Batang"', uniqueChars),
          document.fonts.load('600 24px "Gowun Batang"', uniqueChars),
          document.fonts.load('700 24px "Gowun Batang"', uniqueChars),
          document.fonts.ready
        ]).catch(() => {})
      : Promise.resolve();
  
    let fontRefreshTimer = null;
    function refreshAfterFonts() {
      if (fontRefreshTimer) clearTimeout(fontRefreshTimer);
      fontRefreshTimer = setTimeout(() => {
        clearTex();
        if (!SCREENS.length || busy || drag) return;
        const curScreen = SCREENS[cur];
        if (curScreen && curScreen.kind === 'game') {
          dropTex(cur);
          if (window.__ACTIVE_GAME_MOD && typeof window.__ACTIVE_GAME_MOD.onLangChange === 'function') {
            window.__ACTIVE_GAME_MOD.onLangChange(mode);
          }
        }
        renderStatic();
      }, 80);
    }
  
    if (document.fonts && document.fonts.addEventListener) {
      document.fonts.addEventListener('loadingdone', refreshAfterFonts);
    }
  
    imgsReady.then(() => { relayout(); });
    Promise.all([imgsReady, fontReady]).then(() => {
      if (W && H) { relayout(); }
      refreshAfterFonts();
    });
  };