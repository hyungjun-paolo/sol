/* 치아마을 모험 — 양치 미니게임 모듈 (games/brushing.js) */
(function () {
  window.BOOK_GAMES = window.BOOK_GAMES || {};

  window.BOOK_GAMES.brushing = function createBrushingGame(ctx) {
    const {
      canvas: gcv,
      ctx2d: gctx,
      hud: { countEl: gcount, bannerEl: gbanner, msgEl: gmsg, nextEl: gnext, resetEl: greset },
      getLayout: getLO,
      getSize: getWH,
      getDpr,
      getSafe,
      images: IMGS,
      gameConfig: GAME,
      uiConfig: UI,
      getLang: getMode,
      onNext: goNext,
      onDirtyScreen: dropTex,
      drawPageText
    } = ctx;

    const G = {
      live: false,
      page: null,
      mons: [],
      parts: [],
      shineT: 0,
      sweepT: 0,
      bx: 0,
      by: 0,
      has: false,
      press: false,
      raf: 0,
      last: 0,
      scrubT: 0,
      done: false
    };

    const GT = {
      ko: {
        left: (n) => '남은 부스러기 ' + n,
        done: '와! 다 닦았어요!\n치아마을이 반짝반짝!',
        next: '다음 이야기로 ›',
        reset: '다시 하기'
      },
      en: {
        left: (n) => 'Crumbs left: ' + n,
        done: 'Wow, all clean!\nTooth Town is sparkling!',
        next: 'Next story ›',
        reset: 'Play again'
      }
    };

    if (UI && UI.game) {
      for (const L of ['ko', 'en']) {
        const u = UI.game[L];
        if (!u) continue;
        const g = GT[L];
        if (u.done) g.done = u.done;
        if (u.next) g.next = u.next;
        if (u.reset) g.reset = u.reset;
        if (u.left) g.left = (n) => u.left.replace('{n}', n);
      }
    }

    // 상단 다시하기 아이콘 버튼은 제거(숨김) 처리
    let bannerResetBtn = null;
    if (greset) {
      greset.style.display = 'none';
      greset.setAttribute('aria-hidden', 'true');
      greset.tabIndex = -1;
    }

    function applyUnifiedButtonStyle(btn, baseSize, targetWidth) {
      if (!btn) return;
      btn.style.display = 'flex';
      btn.style.alignItems = 'center';
      btn.style.justifyContent = 'center';
      btn.style.width = targetWidth ? `${Math.round(targetWidth)}px` : 'auto';
      btn.style.minWidth = targetWidth ? `${Math.round(targetWidth)}px` : 'auto';
      btn.style.minHeight = '42px';
      btn.style.padding = '10px 20px';
      btn.style.borderRadius = '999px';
      btn.style.fontSize = baseSize;
      btn.style.fontWeight = '700';
      btn.style.lineHeight = '1.2';
      btn.style.letterSpacing = '-0.01em';
      btn.style.whiteSpace = 'nowrap';
      btn.style.cursor = 'pointer';
    }

    function ensureBannerActions() {
      if (!gbanner) return;

      gbanner.style.flexDirection = 'column';
      gbanner.style.alignItems = 'center';
      gbanner.style.justifyContent = 'center';
      gbanner.style.gap = '12px';

      let actions = gbanner.querySelector('.game-done-actions');
      if (!actions) {
        actions = document.createElement('div');
        actions.className = 'game-done-actions';
        actions.style.display = 'flex';
        actions.style.flexDirection = 'column';
        actions.style.alignItems = 'center';
        actions.style.justifyContent = 'center';
        actions.style.gap = '10px';
        actions.style.marginTop = '4px';
        gbanner.appendChild(actions);
      } else {
        actions.style.flexDirection = 'column';
        actions.style.alignItems = 'center';
      }

      if (gnext && gnext.parentElement !== actions) {
        actions.appendChild(gnext);
      }

      if (!bannerResetBtn) {
        bannerResetBtn = document.createElement('button');
        bannerResetBtn.type = 'button';
        bannerResetBtn.className = 'game-cta-reset';
        bannerResetBtn.style.border = '1.5px solid rgba(255,255,255,.85)';
        bannerResetBtn.style.background = 'rgba(34, 48, 74, .72)';
        bannerResetBtn.style.color = '#fff';
        bannerResetBtn.style.backdropFilter = 'blur(6px)';
        bannerResetBtn.addEventListener('click', onReset);
        actions.appendChild(bannerResetBtn);
      }

      const nextCs = gnext ? getComputedStyle(gnext) : null;
      const nextSize = nextCs ? nextCs.fontSize : '15px';
      const nextFont = nextCs ? nextCs.fontFamily : 'inherit';

      // 이전 고정폭을 지우고 '다음 이야기로'의 실제 렌더 너비를 먼저 측정
      if (gnext) {
        gnext.style.width = 'auto';
        gnext.style.minWidth = 'auto';
        gnext.style.fontFamily = nextFont;
        applyUnifiedButtonStyle(gnext, nextSize, 0);
      }
      if (bannerResetBtn) {
        bannerResetBtn.style.width = 'auto';
        bannerResetBtn.style.minWidth = 'auto';
        bannerResetBtn.style.fontFamily = nextFont;
        applyUnifiedButtonStyle(bannerResetBtn, nextSize, 0);
      }

      const nextW = gnext ? gnext.getBoundingClientRect().width : 0;
      const resetW = bannerResetBtn ? bannerResetBtn.getBoundingClientRect().width : 0;
      const unifiedW = Math.max(nextW, resetW);

      if (unifiedW > 0) {
        applyUnifiedButtonStyle(gnext, nextSize, unifiedW);
        applyUnifiedButtonStyle(bannerResetBtn, nextSize, unifiedW);
      }
    }

    function syncBannerVisibility() {
      if (!gbanner) return;
      if (G.done && G.live) {
        ensureBannerActions();
        const mode = getMode();
        const t = GT[mode] || GT.ko;
        if (gmsg) gmsg.textContent = t.done;
        if (gnext) gnext.textContent = t.next;
        if (bannerResetBtn) {
          bannerResetBtn.textContent = t.reset;
          bannerResetBtn.setAttribute('aria-label', t.reset);
        }
        gbanner.style.display = 'flex';
        gbanner.style.opacity = '1';
        gbanner.style.visibility = 'visible';
        gbanner.style.pointerEvents = 'auto';
        if (gbanner.parentElement) {
          gbanner.parentElement.style.opacity = '';
          gbanner.parentElement.style.visibility = '';
        }
      } else {
        gbanner.style.display = 'none';
        gbanner.style.pointerEvents = '';
      }
    }

    function currentDpr() {
      if (typeof getDpr === 'function') return getDpr();
      const { W } = getWH();
      return W > 0 ? gcv.width / W : (window.devicePixelRatio || 1);
    }

    function ensureGame() {
      if (!G.mons.length && GAME && GAME.monsters) resetGame(true);
    }

    function resetGame(silent) {
      if (!GAME || !GAME.monsters) return;
      G.mons = GAME.monsters.map((m, i) => ({
        ...m,
        hp: 1,
        wob: i * 1.7,
        shake: 0,
        pop: 0,
        gone: false
      }));
      G.parts = [];
      G.shineT = 0;
      G.sweepT = 0;
      G.done = false;
      G.has = false;
      if (!silent) updateHud();
    }

    function normalizeLang() {
      const raw = typeof getMode === 'function' ? getMode() : 'ko';
      const s = String(raw || 'ko').toLowerCase();
      return s.startsWith('en') ? 'en' : 'ko';
    }

    function updateHud() {
      ensureGame();
      const mode = normalizeLang();
      const t = GT[mode] || GT.ko;
      const alive = G.mons.filter((m) => !m.gone).length;
      if (gcount) gcount.textContent = t.left(alive);
      syncBannerVisibility();
    }

    function getBoardRect() {
      return getLO().game;
    }

    function mpos(m) {
      const g = getBoardRect();
      return {
        x: g.x + m.cx * g.w,
        y: g.y + m.cy * g.h,
        w: m.w * g.w,
        h: m.h * g.h
      };
    }

    function drawMonster(c, m, t, anim) {
      const im = IMGS[m.key];
      if (!im) return;
      const p = mpos(m);
      const s = m.hp > 0 ? 0.62 + 0.38 * m.hp : 1 + 0.3 * Math.min(1, m.pop);
      const al = m.hp > 0 ? 1 : Math.max(0, 1 - m.pop);
      let rot = 0, ox = 0, oy = 0;
      if (anim) {
        rot = Math.sin(t * 2.1 + m.wob) * 0.035 + Math.sin(t * 38) * 0.14 * m.shake;
        ox = Math.sin(t * 41) * 4 * m.shake;
        oy = m.hp > 0 ? Math.sin(t * 1.7 + m.wob) * 2.5 : -m.pop * 34;
      }
      c.save();
      c.globalAlpha = al;
      c.translate(p.x + ox, p.y + oy);
      c.rotate(rot);
      c.scale(s, s);
      c.drawImage(im, -p.w / 2, -p.h / 2, p.w, p.h);
      c.restore();
    }

    function gameBackdrop(ctx2, im, g) {
      const { W, H } = getWH();
      const iw = im.naturalWidth, ih = im.naturalHeight;
      const sx = Math.max(0, (-g.x / g.w) * iw);
      const sw = Math.min(iw, (W / g.w) * iw);
      const c = document.createElement('canvas');
      c.width = 10;
      c.height = 18;
      const x = c.getContext('2d');
      x.imageSmoothingQuality = 'high';
      x.drawImage(im, sx, 0, sw, ih, 0, 0, 10, 18);
      ctx2.imageSmoothingEnabled = true;
      ctx2.drawImage(c, 0, 0, W, H);
    }

    function drawStaticBoard(ctx2, page) {
      if (page) G.page = page;
      ensureGame();
      const { W, H } = getWH();
      const DPR = currentDpr();
      const g = getBoardRect();
      const im = IMGS.gbg;
      if (im) {
        if (g.y > 0.5 || g.y + g.h < H - 0.5) {
          gameBackdrop(ctx2, im, g);
          const off = document.createElement('canvas');
          off.width = ctx2.canvas.width;
          off.height = ctx2.canvas.height;
          const oc = off.getContext('2d');
          oc.scale(DPR, DPR);
          oc.drawImage(im, g.x, g.y, g.w, g.h);
          oc.setTransform(1, 0, 0, 1, 0, 0);
          oc.globalCompositeOperation = 'destination-in';
          const gr = oc.createLinearGradient(0, g.y * DPR, 0, (g.y + g.h) * DPR);
          const f = 0.16;
          gr.addColorStop(0, 'rgba(0,0,0,0)');
          gr.addColorStop(f, 'rgba(0,0,0,1)');
          gr.addColorStop(1 - f, 'rgba(0,0,0,1)');
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          oc.fillStyle = gr;
          oc.fillRect(0, 0, off.width, off.height);
          ctx2.drawImage(off, 0, 0, W, H);
        } else {
          ctx2.drawImage(im, g.x, g.y, g.w, g.h);
        }
      }
      if (!G.live) {
        for (const m of G.mons) {
          if (!m.gone) drawMonster(ctx2, m, 0, false);
        }
      }
      const cw = Math.min(W, 680);
      if (typeof drawPageText === 'function' && page) {
        drawPageText(ctx2, page, { x: (W - cw) / 2, y: 0, w: cw, h: H }, { forceShow: true });
      }
    }

    function bubble(x, y, big) {
      G.parts.push({
        k: 'b',
        x,
        y,
        vx: (Math.random() - 0.5) * 50,
        vy: -25 - Math.random() * 45,
        life: 0,
        max: 0.55 + Math.random() * 0.5,
        r: (big ? 9 : 4) + Math.random() * (big ? 14 : 7)
      });
    }

    function sparkle(x, y, r, vx, vy, kind) {
      G.parts.push({
        k: kind || 's',
        x,
        y,
        vx: vx || 0,
        vy: vy || 0,
        life: 0,
        max: kind === 'g' ? 0.85 : 1.0 + Math.random() * 0.75,
        r,
        rot: Math.random() * Math.PI,
        phase: Math.random() * 6.283,
        hue: Math.random() < 0.4 ? '#fff7c2' : (Math.random() < 0.55 ? '#ffe066' : '#d8f6ff')
      });
    }

    function star(x, y, r, vx, vy) {
      sparkle(x, y, r, vx, vy, 's');
    }

    function emitCleanBurst() {
      const g = getBoardRect();
      const cx = g.x + g.w * 0.5;
      const cy = g.y + g.h * 0.48;

      sparkle(cx, cy, Math.min(g.w, g.h) * 0.09, 0, 0, 'g');

      for (let i = 0; i < 68; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp = 45 + Math.random() * 240;
        const px = g.x + (0.1 + Math.random() * 0.8) * g.w;
        const py = g.y + (0.12 + Math.random() * 0.72) * g.h;
        const kind = i % 6 === 0 ? 'g' : (i % 2 === 0 ? 's' : 't');
        sparkle(
          px,
          py,
          kind === 'g' ? 16 + Math.random() * 18 : (kind === 's' ? 11 + Math.random() * 19 : 3.5 + Math.random() * 5),
          Math.cos(a) * sp * 0.35,
          Math.sin(a) * sp * 0.35 - 38,
          kind
        );
      }
    }

    function scrub(dist) {
      const g = getBoardRect();
      const rr = g.h * 0.03;
      let hit = false;
      for (const m of G.mons) {
        if (m.gone || m.hp <= 0) continue;
        const p = mpos(m);
        const dx = (G.bx - p.x) / (p.w / 2 + rr);
        const dy = (G.by - p.y) / (p.h / 2 + rr);
        if (dx * dx + dy * dy <= 1) {
          hit = true;
          m.shake = 1;
          m.hp -= dist / (Math.max(p.w, p.h) * 1.15);
          if (Math.random() < Math.min(1, dist / 12)) {
            bubble(G.bx + (Math.random() - 0.5) * 20, G.by + (Math.random() - 0.5) * 20, false);
          }
          if (m.hp <= 0) {
            m.hp = 0;
            m.pop = 0;
            for (let i = 0; i < 9; i++) bubble(p.x, p.y, true);
            star(p.x, p.y, 16 + Math.random() * 8, 0, -30);
          }
        }
      }
      if (hit) G.scrubT = 0.3;
    }

    function checkDone() {
      if (!G.done && G.mons.length && G.mons.every((m) => m.gone)) {
        G.done = true;
        G.shineT = 4.0;
        G.sweepT = 1.25;
        emitCleanBurst();
        updateHud();
      }
    }

    function drawFourPointStar(c, r) {
      c.beginPath();
      for (let i = 0; i < 8; i++) {
        const rad = i % 2 === 0 ? r : r * 0.2;
        const an = (i * Math.PI) / 4;
        if (i === 0) c.moveTo(Math.cos(an) * rad, Math.sin(an) * rad);
        else c.lineTo(Math.cos(an) * rad, Math.sin(an) * rad);
      }
      c.closePath();
    }

    function drawCleanSweep(c, g) {
      if (G.sweepT <= 0) return;
      const prog = 1 - Math.min(1, G.sweepT / 1.25);
      const bandW = g.w * 0.34;
      const centerX = g.x - bandW + (g.w + bandW * 2) * prog;

      c.save();
      c.beginPath();
      c.rect(g.x, g.y, g.w, g.h);
      c.clip();

      const gr = c.createLinearGradient(centerX - bandW / 2, g.y, centerX + bandW / 2, g.y + g.h);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(0.5, `rgba(255,252,232,${0.36 * (1 - prog * 0.5)})`);
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = gr;
      c.fillRect(g.x, g.y, g.w, g.h);
      c.restore();
    }

    function drawParts(c, t) {
      for (const p of G.parts) {
        const prog = p.life / p.max;
        const pulse = 0.65 + 0.35 * Math.sin(t * 14 + p.phase);
        const a = Math.max(0, (1 - prog) * pulse);
        c.save();
        c.globalAlpha = a;

        if (p.k === 'b') {
          c.beginPath();
          c.arc(p.x, p.y, p.r, 0, 6.283);
          c.fillStyle = 'rgba(255,255,255,.5)';
          c.fill();
          c.lineWidth = 1.6;
          c.strokeStyle = 'rgba(120,175,230,.85)';
          c.stroke();
          c.beginPath();
          c.arc(p.x - p.r * 0.3, p.y - p.r * 0.3, p.r * 0.22, 0, 6.283);
          c.fillStyle = 'rgba(255,255,255,.9)';
          c.fill();
        } else if (p.k === 'g') {
          const rad = p.r * (0.7 + prog * 2.5);
          const gr = c.createRadialGradient(p.x, p.y, rad * 0.05, p.x, p.y, rad);
          gr.addColorStop(0, 'rgba(255,255,255,.95)');
          gr.addColorStop(0.45, 'rgba(255,240,170,.48)');
          gr.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = gr;
          c.beginPath();
          c.arc(p.x, p.y, rad, 0, 6.283);
          c.fill();
        } else if (p.k === 't') {
          c.fillStyle = '#ffffff';
          c.shadowColor = '#ffe27a';
          c.shadowBlur = 12;
          c.beginPath();
          c.arc(p.x, p.y, p.r * (1 - prog * 0.35), 0, 6.283);
          c.fill();
        } else {
          c.translate(p.x, p.y);
          c.rotate(p.rot);
          c.shadowColor = p.hue;
          c.shadowBlur = 15;
          drawFourPointStar(c, p.r * (0.78 + pulse * 0.35));
          c.fillStyle = p.hue;
          c.fill();
          c.lineWidth = 1.2;
          c.strokeStyle = 'rgba(255,255,255,.95)';
          c.stroke();
        }
        c.restore();
      }
    }

    function gameFrame(now) {
      if (!G.live) {
        G.raf = 0;
        return;
      }
      G.raf = requestAnimationFrame(gameFrame);
      if (now - G.last < 30) return;
      const dt = Math.min(0.05, (now - G.last) / 1000 || 0.016);
      G.last = now;
      const t = now / 1000;
      G.scrubT = Math.max(0, G.scrubT - dt);
      G.sweepT = Math.max(0, G.sweepT - dt);

      const before = G.mons.filter((m) => !m.gone).length;
      for (const m of G.mons) {
        m.shake = Math.max(0, m.shake - dt * 3.5);
        if (!m.gone && m.hp <= 0) {
          m.pop += dt * 2.4;
          if (m.pop >= 1) m.gone = true;
        }
      }
      if (G.mons.filter((m) => !m.gone).length !== before) updateHud();

      if (G.done && G.shineT > 0) {
        G.shineT = Math.max(0, G.shineT - dt);
        if (Math.random() < dt * 16) {
          const g = getBoardRect();
          const px = g.x + (0.12 + Math.random() * 0.76) * g.w;
          const py = g.y + (0.14 + Math.random() * 0.68) * g.h;
          sparkle(
            px,
            py,
            9 + Math.random() * 14,
            (Math.random() - 0.5) * 24,
            -18 - Math.random() * 26,
            Math.random() < 0.7 ? 's' : 't'
          );
        }
      }

      for (const p of G.parts) {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.k === 'b') p.vy -= 10 * dt;
        else p.rot += dt * 2;
      }
      G.parts = G.parts.filter((p) => p.life < p.max);
      if (G.parts.length > 180) G.parts.splice(0, G.parts.length - 180);

      checkDone();
      if (G.done) syncBannerVisibility();

      const { W, H } = getWH();
      const DPR = currentDpr();
      const c = gctx;
      c.setTransform(DPR, 0, 0, DPR, 0, 0);
      c.clearRect(0, 0, W, H);
      for (const m of G.mons) {
        if (!m.gone) drawMonster(c, m, t, true);
      }
      drawCleanSweep(c, getBoardRect());
      drawParts(c, t);
      if (!G.done && G.has && IMGS.brush && GAME && GAME.brush) {
        const b = GAME.brush;
        const bh = getBoardRect().h * 0.36;
        const bw = bh * b.aspect;
        c.save();
        c.translate(G.bx, G.by);
        c.rotate(Math.sin(t * 30) * 0.09 * Math.min(1, G.scrubT * 4) - 0.12);
        c.drawImage(IMGS.brush, -b.ax * bw, -b.ay * bh, bw, bh);
        c.restore();
      }

      if (!G.done && G.page && typeof drawPageText === 'function') {
        const cw = Math.min(W, 680);
        drawPageText(c, G.page, { x: (W - cw) / 2, y: 0, w: cw, h: H }, { forceShow: true });
      }
    }

    function gPoint(e) {
      const r = gcv.getBoundingClientRect();
      let x = e.clientX - r.left;
      let y = e.clientY - r.top;
      if (e.pointerType === 'touch') {
        x -= getBoardRect().h * 0.02;
        y -= getBoardRect().h * 0.09;
      }
      return { x, y };
    }

    function onPointerDown(e) {
      if (!G.live) return;
      e.preventDefault();
      e.stopPropagation();
      if (G.done) {
        syncBannerVisibility();
        return;
      }
      try {
        gcv.setPointerCapture(e.pointerId);
      } catch (_) {}
      G.press = true;
      const p = gPoint(e);
      G.bx = p.x;
      G.by = p.y;
      G.has = true;
      scrub(26);
    }

    function onPointerMove(e) {
      if (!G.live || G.done) return;
      e.stopPropagation();
      const p = gPoint(e);
      if (G.has && (G.press || e.pointerType === 'mouse')) {
        const d = Math.hypot(p.x - G.bx, p.y - G.by);
        if (d > 0.5) {
          G.bx = p.x;
          G.by = p.y;
          scrub(Math.min(d, 70));
          if (G.press && d > 5 && Math.random() < 0.4) bubble(G.bx, G.by, false);
        }
      } else if (!G.has || e.pointerType === 'mouse') {
        G.bx = p.x;
        G.by = p.y;
        G.has = true;
      }
    }

    function onPointerUp() {
      G.press = false;
    }

    function onReset() {
      resetGame();
      G.last = performance.now();
    }

    function onNextClick() {
      goNext();
    }

    gcv.addEventListener('pointerdown', onPointerDown);
    gcv.addEventListener('pointermove', onPointerMove);
    gcv.addEventListener('pointerup', onPointerUp);
    gcv.addEventListener('pointercancel', onPointerUp);
    if (greset) greset.addEventListener('click', onReset);
    if (gnext) gnext.addEventListener('click', onNextClick);

    return {
      mount(curScreenIndex, page) {
        if (page) G.page = page;
        ensureGame();
        if (G.live) return;
        G.live = true;
        if (typeof dropTex === 'function') dropTex(curScreenIndex);
        updateHud();
        G.last = performance.now();
        if (!G.raf) G.raf = requestAnimationFrame(gameFrame);
      },
      unmount(curScreenIndex) {
        if (!G.live) return;
        G.live = false;
        syncBannerVisibility();
        gctx.clearRect(0, 0, gcv.width, gcv.height);
        if (typeof dropTex === 'function') dropTex(curScreenIndex);
      },
      onLangChange() {
        updateHud();
        requestAnimationFrame(() => updateHud());
      },
      drawStaticBoard,
      isLive() {
        return G.live;
      },
      reset: resetGame
    };
  };
})();