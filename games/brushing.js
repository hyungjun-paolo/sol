/* 양치 미니게임 모듈 — 밸런스 수치는 config.js 의 game, 몬스터 좌표는 data/book.json 의 game */
(() => {
  const K = window.CONFIG.game, $ = id => document.getElementById(id);
  const TAU = Math.PI * 2, rnd = (a, b) => a + Math.random() * (b - a);

  (window.BOOK_GAMES ||= {}).brushing = function ({ canvas: gcv, images: IMGS, gameConfig: GAME, ui: UI, getView, onNext, onDirtyScreen: dropTex, drawPageText }) {
    const gctx = gcv.getContext('2d');
    const gcount = $('gcount'), gbanner = $('gbanner'), gmsg = $('gmsg'), gnext = $('gnext'), greset = $('greset');
    const G = { live: false, page: null, mons: [], parts: [], shineT: 0, sweepT: 0, scrubT: 0, bx: 0, by: 0, has: false, press: false, raf: 0, last: 0, done: false };

    const board = () => getView().layout.game;
    const mpos = m => { const g = board(); return { x: g.x + m.cx * g.w, y: g.y + m.cy * g.h, w: m.w * g.w, h: m.h * g.h }; };

    /* ---------- 상태 · HUD ---------- */
    function updateHud() {
      const t = UI[getView().lang], show = G.done && G.live;
      gcount.textContent = t.left.replace('{n}', G.mons.filter(m => !m.gone).length);
      gbanner.classList.toggle('show', show);
      if (show) { gmsg.textContent = t.done; gnext.textContent = t.next; greset.textContent = t.reset; }
    }
    function resetGame(silent) {
      G.mons = GAME.monsters.map((m, i) => ({ ...m, hp: 1, wob: i * K.monster.wobbleStep, shake: 0, pop: 0, gone: false }));
      Object.assign(G, { parts: [], shineT: 0, sweepT: 0, done: false, has: false });
      if (!silent) updateHud();
    }
    resetGame(true);

    /* ---------- 그리기 ---------- */
    function drawMonster(c, m, t, animate) {
      const im = IMGS[m.key]; if (!im) return;
      const p = mpos(m), M = K.monster, alive = m.hp > 0;
      let rot = 0, ox = 0, oy = 0;
      if (animate) {
        rot = Math.sin(t * 2.1 + m.wob) * .035 + Math.sin(t * 38) * .14 * m.shake;
        ox = Math.sin(t * 41) * 4 * m.shake;
        oy = alive ? Math.sin(t * 1.7 + m.wob) * 2.5 : -m.pop * M.popRise;
      }
      const s = alive ? M.minScale + (1 - M.minScale) * m.hp : 1 + M.popScale * Math.min(1, m.pop);
      c.save(); c.globalAlpha = alive ? 1 : Math.max(0, 1 - m.pop);
      c.translate(p.x + ox, p.y + oy); c.rotate(rot); c.scale(s, s);
      c.drawImage(im, -p.w / 2, -p.h / 2, p.w, p.h); c.restore();
    }
    function drawStaticBoard(c, page) {  // 책 속 정지 화면 (배경 + 몬스터). 글자는 뷰어가 덧그림
      if (page) G.page = page;
      const g = board();
      if (IMGS.gbg) c.drawImage(IMGS.gbg, g.x, g.y, g.w, g.h);
      if (!G.live) G.mons.forEach(m => { if (!m.gone) drawMonster(c, m, 0, false); });
    }
    function drawStar(c, r) {
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 ? r * .2 : r, a = i * Math.PI / 4;
        c[i ? 'lineTo' : 'moveTo'](Math.cos(a) * rad, Math.sin(a) * rad);
      }
      c.closePath();
    }
    function drawSweep(c, g) {
      if (G.sweepT <= 0) return;
      const prog = 1 - Math.min(1, G.sweepT / K.finish.sweepSec), bw = g.w * .34, cx = g.x - bw + (g.w + bw * 2) * prog;
      c.save(); c.beginPath(); c.rect(g.x, g.y, g.w, g.h); c.clip();
      const gr = c.createLinearGradient(cx - bw / 2, g.y, cx + bw / 2, g.y + g.h);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(.5, `rgba(255,252,232,${.36 * (1 - prog * .5)})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gr; c.fillRect(g.x, g.y, g.w, g.h); c.restore();
    }
    function drawParts(c, t) {
      for (const p of G.parts) {
        const prog = p.life / p.max, pulse = .65 + .35 * Math.sin(t * 14 + p.phase);
        c.save(); c.globalAlpha = Math.max(0, (1 - prog) * pulse);
        if (p.k === 'b') {          // 비눗방울
          c.beginPath(); c.arc(p.x, p.y, p.r, 0, TAU); c.fillStyle = 'rgba(255,255,255,.5)'; c.fill();
          c.lineWidth = 1.6; c.strokeStyle = 'rgba(120,175,230,.85)'; c.stroke();
          c.beginPath(); c.arc(p.x - p.r * .3, p.y - p.r * .3, p.r * .22, 0, TAU); c.fillStyle = 'rgba(255,255,255,.9)'; c.fill();
        } else if (p.k === 'g') {   // 빛 번짐
          const rad = p.r * (.7 + prog * 2.5), gr = c.createRadialGradient(p.x, p.y, rad * .05, p.x, p.y, rad);
          gr.addColorStop(0, 'rgba(255,255,255,.95)'); gr.addColorStop(.45, 'rgba(255,240,170,.48)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = gr; c.beginPath(); c.arc(p.x, p.y, rad, 0, TAU); c.fill();
        } else if (p.k === 't') {   // 반짝 점
          c.fillStyle = '#fff'; c.shadowColor = '#ffe27a'; c.shadowBlur = 12;
          c.beginPath(); c.arc(p.x, p.y, p.r * (1 - prog * .35), 0, TAU); c.fill();
        } else {                    // 별
          c.translate(p.x, p.y); c.rotate(p.rot); c.shadowColor = p.hue; c.shadowBlur = 15;
          drawStar(c, p.r * (.78 + pulse * .35)); c.fillStyle = p.hue; c.fill();
          c.lineWidth = 1.2; c.strokeStyle = 'rgba(255,255,255,.95)'; c.stroke();
        }
        c.restore();
      }
    }

    /* ---------- 파티클 ---------- */
    const bubble = (x, y, big) => G.parts.push({
      k: 'b', x, y, vx: rnd(-25, 25), vy: rnd(-70, -25), life: 0, max: rnd(.55, 1.05), r: big ? rnd(9, 23) : rnd(4, 11)
    });
    const sparkle = (x, y, r, vx, vy, k = 's') => G.parts.push({
      k, x, y, vx, vy, life: 0, max: k === 'g' ? .85 : rnd(1, 1.75), r, rot: rnd(0, Math.PI), phase: rnd(0, TAU),
      hue: Math.random() < .4 ? '#fff7c2' : Math.random() < .55 ? '#ffe066' : '#d8f6ff'
    });
    function cleanBurst() {
      const g = board();
      sparkle(g.x + g.w / 2, g.y + g.h * .48, Math.min(g.w, g.h) * .09, 0, 0, 'g');
      for (let i = 0; i < K.finish.burst; i++) {
        const a = rnd(0, TAU), sp = rnd(45, 285) * .35, k = i % 6 === 0 ? 'g' : i % 2 ? 't' : 's';
        sparkle(g.x + rnd(.1, .9) * g.w, g.y + rnd(.12, .84) * g.h,
          k === 'g' ? rnd(16, 34) : k === 's' ? rnd(11, 30) : rnd(3.5, 8.5), Math.cos(a) * sp, Math.sin(a) * sp - 38, k);
      }
    }

    /* ---------- 게임 로직 ---------- */
    function scrub(dist) {
      const S = K.scrub, rr = board().h * S.radiusRatio; let hit = false;
      for (const m of G.mons) {
        if (m.gone || m.hp <= 0) continue;
        const p = mpos(m), dx = (G.bx - p.x) / (p.w / 2 + rr), dy = (G.by - p.y) / (p.h / 2 + rr);
        if (dx * dx + dy * dy > 1) continue;
        hit = true; m.shake = 1; m.hp -= dist / (Math.max(p.w, p.h) * S.hpPerPx);
        if (Math.random() < Math.min(1, dist / S.bubbleDist)) bubble(G.bx + rnd(-10, 10), G.by + rnd(-10, 10));
        if (m.hp <= 0) {
          m.hp = 0; m.pop = 0;
          for (let i = 0; i < 9; i++) bubble(p.x, p.y, true);
          sparkle(p.x, p.y, rnd(16, 24), 0, -30);
        }
      }
      if (hit) G.scrubT = .3;
    }
    function frame(now) {
      if (!G.live) { G.raf = 0; return; }
      G.raf = requestAnimationFrame(frame);
      if (now - G.last < K.frameMs) return;
      const dt = Math.min(K.maxDt, (now - G.last) / 1000 || .016), t = now / 1000, M = K.monster;
      G.last = now; G.scrubT = Math.max(0, G.scrubT - dt); G.sweepT = Math.max(0, G.sweepT - dt);

      const before = G.mons.filter(m => !m.gone).length;
      for (const m of G.mons) {
        m.shake = Math.max(0, m.shake - dt * M.shakeDecay);
        if (!m.gone && m.hp <= 0 && (m.pop += dt * M.popSpeed) >= 1) m.gone = true;
      }
      if (G.mons.filter(m => !m.gone).length !== before) updateHud();

      if (G.done && G.shineT > 0) {
        G.shineT = Math.max(0, G.shineT - dt);
        if (Math.random() < dt * 16) {
          const g = board();
          sparkle(g.x + rnd(.12, .88) * g.w, g.y + rnd(.14, .82) * g.h, rnd(9, 23), rnd(-12, 12), rnd(-44, -18), Math.random() < .7 ? 's' : 't');
        }
      }
      for (const p of G.parts) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; if (p.k === 'b') p.vy -= 10 * dt; else p.rot += dt * 2; }
      G.parts = G.parts.filter(p => p.life < p.max).slice(-K.maxParticles);

      if (!G.done && G.mons.every(m => m.gone)) {
        G.done = true; G.shineT = K.finish.shineSec; G.sweepT = K.finish.sweepSec; cleanBurst(); updateHud();
      }

      const { W, H, DPR, layout } = getView(), c = gctx;
      c.setTransform(DPR, 0, 0, DPR, 0, 0); c.clearRect(0, 0, W, H);
      G.mons.forEach(m => { if (!m.gone) drawMonster(c, m, t, true); });
      drawSweep(c, layout.game); drawParts(c, t);
      if (!G.done && G.has && IMGS.brush) {
        const b = GAME.brush, B = K.brush, bh = layout.game.h * B.heightRatio, bw = bh * b.aspect;
        c.save(); c.translate(G.bx, G.by);
        c.rotate(Math.sin(t * 30) * B.wiggle * Math.min(1, G.scrubT * 4) + B.tilt);
        c.drawImage(IMGS.brush, -b.ax * bw, -b.ay * bh, bw, bh); c.restore();
      }
      if (!G.done && G.page && typeof drawPageText === 'function') {
        const cw = Math.min(W, K.textMaxW || 680);
        drawPageText(c, G.page, { x: (W - cw) / 2, y: 0, w: cw, h: H }, { forceShow: true });
      }
    }

    /* ---------- 입력 ---------- */
    function point(e) {
      const r = gcv.getBoundingClientRect(), h = board().h, touch = e.pointerType === 'touch';
      return { x: e.clientX - r.left - (touch ? h * K.touchOffset.x : 0), y: e.clientY - r.top - (touch ? h * K.touchOffset.y : 0) };
    }
    gcv.addEventListener('pointerdown', e => {
      if (!G.live) return;
      e.preventDefault(); e.stopPropagation();
      if (G.done) return;
      try { gcv.setPointerCapture(e.pointerId); } catch (_) {}
      const p = point(e); G.press = G.has = true; G.bx = p.x; G.by = p.y;
      scrub(K.scrub.tapStrength);
    });
    gcv.addEventListener('pointermove', e => {
      if (!G.live || G.done) return;
      e.stopPropagation();
      const p = point(e), d = Math.hypot(p.x - G.bx, p.y - G.by), mouse = e.pointerType === 'mouse';
      if (G.has && (G.press || mouse)) {
        if (d <= .5) return;
        G.bx = p.x; G.by = p.y; scrub(Math.min(d, K.scrub.maxStep));
        if (G.press && d > 5 && Math.random() < .4) bubble(G.bx, G.by);
      } else if (!G.has || mouse) { G.bx = p.x; G.by = p.y; G.has = true; }
    });
    const release = () => { G.press = false; };
    gcv.addEventListener('pointerup', release); gcv.addEventListener('pointercancel', release);
    greset.addEventListener('click', () => { resetGame(); G.last = performance.now(); });
    gnext.addEventListener('click', onNext);

    /* ---------- 뷰어에 노출하는 인터페이스 ---------- */
    return {
      mount(si, page) {
        if (page) G.page = page;
        if (!G.live) {
          G.live = true; dropTex(si); G.last = performance.now();
          if (!G.raf) G.raf = requestAnimationFrame(frame);
        }
        updateHud();
      },
      unmount(si) {
        if (!G.live) return;
        G.live = false; updateHud();
        gctx.clearRect(0, 0, gcv.width, gcv.height); dropTex(si);
      },
      refresh: updateHud,
      drawStaticBoard,
      isLive: () => G.live,
      reset: resetGame
    };
  };
})();