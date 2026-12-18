// Binx's Game: Pipeline Dash and Pipe Panic. Plain JavaScript and <canvas>, no libraries.
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const ri = (a, b) => Math.floor(rand(a, b + 1));
  const pick = (a) => a[Math.floor(Math.random() * a.length)];
  const lerp = (a, b, t) => a + (b - a) * t;
  const DISPLAY = '"Barlow Condensed", "Arial Narrow", Arial, sans-serif';
  const BODY = 'Barlow, Arial, sans-serif';
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const DEBUG = /[?&]debug\b/.test(location.search);

  function loadImg(src) { const i = new Image(); i.decoding = "async"; i.src = src; return i; }
  const IMG = { back: loadImg("/img/binx-back.webp"), front: loadImg("/img/binx.webp"),
    body: loadImg("/img/run/body.webp"), water: loadImg("/img/game/water.webp"), sky: loadImg("/img/game/sky.webp"), legL: loadImg("/img/run/legL.webp"), legR: loadImg("/img/run/legR.webp"), tail: loadImg("/img/run/tail.webp") };
  const ready = (i) => i.complete && i.naturalWidth > 0;

  // ---------------- sound (synthesised, no files) ----------------
  const Sound = (() => {
    let ac = null, muted = store.get("tw_muted", false);
    function ctx() {
      if (!ac) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; ac = new C(); }
      if (ac.state === "suspended") ac.resume();
      return ac;
    }
    function tone(f, d, type = "sine", vol = 0.12, slide = 0, delay = 0) {
      if (muted) return; const a = ctx(); if (!a) return;
      const t = a.currentTime + delay, o = a.createOscillator(), g = a.createGain();
      o.type = type; o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, f + slide), t + d);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
      o.connect(g).connect(a.destination); o.start(t); o.stop(t + d + 0.03);
    }
    function noise(d, vol = 0.15, freq = 1200, delay = 0) {
      if (muted) return; const a = ctx(); if (!a) return;
      const t = a.currentTime + delay, n = Math.floor(a.sampleRate * d), b = a.createBuffer(1, n, a.sampleRate), ch = b.getChannelData(0);
      for (let i = 0; i < n; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
      s.buffer = b; f.type = "bandpass"; f.frequency.value = freq; g.gain.value = vol;
      s.connect(f).connect(g).connect(a.destination); s.start(t);
    }
    return {
      unlock() { ctx(); },
      get muted() { return muted; },
      toggle() { muted = !muted; store.set("tw_muted", muted); return muted; },
      click() { tone(540, 0.05, "square", 0.05); },
      coin() { tone(880, 0.07, "triangle", 0.1); tone(1320, 0.11, "triangle", 0.09, 0, 0.05); },
      pvc() { tone(660, 0.07, "triangle", 0.09); tone(990, 0.09, "triangle", 0.07, 0, 0.05); },
      gold() { [660, 880, 1100, 1320, 1760].forEach((f, i) => tone(f, 0.14, "triangle", 0.1, 0, i * 0.06)); },
      jump() { tone(280, 0.16, "sine", 0.12, 320); },
      slide() { noise(0.2, 0.1, 700); },
      hit() { noise(0.4, 0.3, 500); tone(170, 0.3, "sawtooth", 0.08, -90); },
      splash() { noise(0.5, 0.18, 1800); },
      win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.26, "triangle", 0.11, 0, i * 0.1)); },
      lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.26, "sawtooth", 0.06, 0, i * 0.15)); },
      fix() { tone(200, 0.06, "square", 0.08); tone(420, 0.1, "triangle", 0.09, 0, 0.05); },
      combo(n) { tone(500 + n * 120, 0.12, "triangle", 0.09); },
      flow() { noise(0.9, 0.06, 900); },
      tick() { tone(1200, 0.03, "square", 0.03); },
    };
  })();

  // ---------------- Binx's speech bubble ----------------
  const sayEl = $("#trim-say"), poseEl = $("#trim-pose");
  let sayTimer = 0;
  function say(text, pose) {
    if (!sayEl) return;
    sayEl.textContent = text;
    if (pose && poseEl) poseEl.src = "/img/pose-" + pose + ".webp";
    clearTimeout(sayTimer);
  }
  // ---------------- discount rewards ----------------
  // Pipeline Dash goes by score, Pipe Panic by levels cleared.
  const TIERS = { dash: [[750, 3], [1500, 5], [3000, 10]], pipes: [[3, 3], [6, 5], [10, 10]] };
  const UNIT = { dash: "points", pipes: "levels cleared" };
  const pctFor = (game, v) => TIERS[game].reduce((p, [t, pct]) => (v >= t ? pct : p), 0);
  function showReward() {
    const box = $("#reward-box"); if (!box) return;
    const pct = store.get("tw_discount", 0);
    box.innerHTML = pct
      ? `<p class="kicker" style="margin:0 0 4px">Your reward</p><strong>${pct}% off</strong><span>Code <b>BINX${pct}</b></span><a class="btn btn-teal" href="/estimate?promo=BINX${pct}">Use it on an estimate</a>`
      : `<p class="kicker" style="margin:0 0 4px">Play for a discount</p><strong>Up to 10% off</strong><span>Hit a target score in any game to unlock a code.</span>`;
  }
  function reward(game, v) {
    const pct = pctFor(game, v), had = store.get("tw_discount", 0);
    if (pct > had) store.set("tw_discount", pct);
    showReward();
    const next = TIERS[game].find(([t]) => v < t);
    const nextTxt = next ? `Next: ${next[0].toLocaleString()} ${UNIT[game]} for ${next[1]}% off.` : "That’s the top reward!";
    if (!pct) return `<span class="reward">${next[0].toLocaleString()} ${UNIT[game]} unlocks ${next[1]}% off. Keep going!</span>`;
    const best = Math.max(pct, had);
    return `<span class="reward"><b>${pct > had ? "Unlocked: " : ""}${best}% off</b> · code BINX${best}<br><a href="/estimate?promo=BINX${best}">Use it on a free estimate</a> · ${nextTxt}</span>`;
  }
  showReward();

  function setBest(id, v) { const el = $("#best-" + id); if (el) el.textContent = v ? v.toLocaleString() : "–"; }

  // ---------------- canvas stage (sharp on retina, follows its box) ----------------
  function Stage(id, aspect, onResize) {
    const wrap = $("#" + id + "-stage"), canvas = $("#" + id + "-canvas"), ctx = canvas.getContext("2d");
    const st = { wrap, canvas, ctx, W: 0, H: 0, dpr: 1 };
    function fit() {
      const full = document.fullscreenElement === wrap || document.webkitFullscreenElement === wrap;
      const W = Math.max(280, Math.round(full ? window.innerWidth : wrap.clientWidth));
      let H = full ? window.innerHeight : aspect(W);
      const head = document.querySelector(".site-header");
      if (!full) H = Math.min(H, Math.round(window.innerHeight - (head ? head.offsetHeight : 0) - 24));
      const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      if (W === st.W && H === st.H && dpr === st.dpr) return;
      st.W = W; st.H = H; st.dpr = dpr;
      canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
      canvas.style.width = W + "px"; canvas.style.height = H + "px";
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      onResize && onResize();
    }
    st.fit = fit;
    if ("ResizeObserver" in window) new ResizeObserver(fit).observe(wrap);
    window.addEventListener("resize", fit);
    document.addEventListener("fullscreenchange", () => setTimeout(fit, 60));
    document.addEventListener("webkitfullscreenchange", () => setTimeout(fit, 60));
    // tools
    wrap.querySelectorAll(".tool").forEach((b) => {
      const act = b.dataset.act;
      if (act === "full") {
        const can = document.fullscreenEnabled || document.webkitFullscreenEnabled;
        if (!can) { b.hidden = true; return; }
        b.addEventListener("click", () => {
          const on = document.fullscreenElement || document.webkitFullscreenElement;
          if (on) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
          else (wrap.requestFullscreen || wrap.webkitRequestFullscreen).call(wrap);
          canvas.focus();
        });
      }
      if (act === "sound") {
        b.classList.toggle("off", Sound.muted);
        b.addEventListener("click", () => {
          const m = Sound.toggle();
          document.querySelectorAll('.tool[data-act="sound"]').forEach((x) => x.classList.toggle("off", m));
          canvas.focus();
        });
      }
    });
    return st;
  }

  function focusStage(wrap) {
    const head = document.querySelector(".site-header"), r = wrap.getBoundingClientRect(), top = head ? head.offsetHeight + 10 : 10;
    if (r.top < top || r.bottom > window.innerHeight) window.scrollBy({ top: r.top - top, behavior: "smooth" });
  }
  function overlay(id) {
    const ov = $("#" + id + "-ov");
    return {
      el: ov,
      show(title, html, btn) {
        if (title) ov.querySelector(".ov-title").textContent = title;
        const sc = ov.querySelector(".ov-score");
        if (html != null) { sc.innerHTML = html; sc.hidden = false; }
        ov.querySelectorAll(".ov-text, .legend, .ov-controls").forEach((e) => (e.hidden = html != null));
        if (btn) ov.querySelector(".ov-go").textContent = btn;
        ov.hidden = false;
        setTimeout(() => ov.querySelector(".ov-go").focus({ preventScroll: true }), 50);
      },
      hide() { ov.hidden = true; },
      get open() { return !ov.hidden; },
      onGo(fn) { ov.querySelector(".ov-go").addEventListener("click", () => { Sound.unlock(); focusStage(ov.parentElement); fn(); }); },
    };
  }

  // shared particle helpers
  function stepParticles(list, dt, g = 900) {
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      p.life -= dt;
      if (p.life <= 0) { list.splice(i, 1); continue; }
      p.vy += (p.g != null ? p.g : g) * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
  }
  function drawParticles(ctx, list) {
    for (const p of list) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1) * (p.a || 1);
      ctx.fillStyle = p.c;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function floatText(list, x, y, text, color) { list.push({ x, y, text, color, life: 0.9 }); }
  function drawTexts(ctx, list, dt, size) {
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let i = list.length - 1; i >= 0; i--) {
      const t = list[i]; t.life -= dt; t.y -= 60 * dt;
      if (t.life <= 0) { list.splice(i, 1); continue; }
      ctx.globalAlpha = clamp(t.life / 0.5, 0, 1);
      ctx.font = `italic 800 ${size}px ${DISPLAY}`;
      ctx.lineWidth = Math.max(3, size / 6); ctx.strokeStyle = "rgba(11,55,40,.85)"; ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color || "#fff"; ctx.fillText(t.text, t.x, t.y);
    }
    ctx.globalAlpha = 1;
  }
  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  function copperGrad(ctx, x0, y0, x1, y1) {
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, "#6e3410"); g.addColorStop(0.35, "#d9864a"); g.addColorStop(0.5, "#ffc99b"); g.addColorStop(0.7, "#c06a30"); g.addColorStop(1, "#6e3410");
    return g;
  }

  // pre-rendered fitting sprites (crisp at any size)
  function sprite(size, draw) { const c = document.createElement("canvas"); c.width = c.height = size; draw(c.getContext("2d"), size); return c; }
  const SPR = {
    copper: sprite(160, (c, s) => {
      c.lineCap = "butt";
      c.lineWidth = s * 0.2; c.strokeStyle = copperGrad(c, 0, 0, s, s);
      c.beginPath(); c.arc(s * 0.22, s * 0.22, s * 0.48, 0, Math.PI / 2); c.stroke();
      c.lineWidth = s * 0.05; c.strokeStyle = "rgba(255,230,200,.7)";
      c.beginPath(); c.arc(s * 0.22, s * 0.22, s * 0.52, 0.12, Math.PI / 2 - 0.12); c.stroke();
      c.fillStyle = copperGrad(c, 0, 0, s, 0);
      c.fillRect(s * 0.57, s * 0.1, s * 0.26, s * 0.12); c.fillRect(s * 0.1, s * 0.57, s * 0.12, s * 0.26);
      c.strokeStyle = "#5a2a0c"; c.lineWidth = 2; c.strokeRect(s * 0.57, s * 0.1, s * 0.26, s * 0.12); c.strokeRect(s * 0.1, s * 0.57, s * 0.12, s * 0.26);
    }),
    pvc: sprite(160, (c, s) => {
      const g = c.createLinearGradient(0, s * 0.3, 0, s * 0.62);
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.5, "#eef1f2"); g.addColorStop(1, "#a9b3b8");
      c.fillStyle = g; c.strokeStyle = "#7f8b91"; c.lineWidth = 3;
      rrect(c, s * 0.08, s * 0.3, s * 0.84, s * 0.3, 10); c.fill(); c.stroke();
      const g2 = c.createLinearGradient(s * 0.36, 0, s * 0.64, 0);
      g2.addColorStop(0, "#a9b3b8"); g2.addColorStop(0.45, "#ffffff"); g2.addColorStop(1, "#a9b3b8");
      c.fillStyle = g2; rrect(c, s * 0.36, s * 0.45, s * 0.28, s * 0.45, 8); c.fill(); c.stroke();
      c.fillStyle = "#dfe5e8";
      [[s * 0.04, s * 0.27, s * 0.14, s * 0.36], [s * 0.82, s * 0.27, s * 0.14, s * 0.36], [s * 0.33, s * 0.8, s * 0.34, s * 0.14]].forEach((r) => { rrect(c, r[0], r[1], r[2], r[3], 6); c.fill(); c.stroke(); });
      c.fillStyle = "#1c5fa8"; c.font = `700 ${s * 0.12}px ${BODY}`; c.textAlign = "center"; c.fillText("PVC", s * 0.5, s * 0.49);
    }),
    gold: sprite(160, (c, s) => {
      const cx = s / 2, cy = s / 2;
      const glow = c.createRadialGradient(cx, cy, 0, cx, cy, s / 2);
      glow.addColorStop(0, "rgba(255,240,150,.8)"); glow.addColorStop(1, "rgba(255,240,150,0)");
      c.fillStyle = glow; c.fillRect(0, 0, s, s);
      const g = c.createLinearGradient(0, 0, s, s);
      g.addColorStop(0, "#fff4b8"); g.addColorStop(0.45, "#f4c430"); g.addColorStop(1, "#8a6200");
      c.strokeStyle = g; c.lineWidth = s * 0.09;
      c.beginPath(); c.arc(cx, cy, s * 0.3, 0, Math.PI * 2); c.stroke();
      c.lineWidth = s * 0.06;
      for (let i = 0; i < 4; i++) { const a = (i * Math.PI) / 2 + Math.PI / 4; c.beginPath(); c.moveTo(cx, cy); c.lineTo(cx + Math.cos(a) * s * 0.3, cy + Math.sin(a) * s * 0.3); c.stroke(); }
      c.fillStyle = g; c.beginPath(); c.arc(cx, cy, s * 0.09, 0, Math.PI * 2); c.fill();
    }),
  };

  // ===================================================================
  // PIPELINE DASH: Temple Run style. A raised stone walkway over pool water,
  // real 90 degree left/right turns, obstacles and fittings to collect.
  // ===================================================================
  function PipelineDash() {
    const ov = overlay("dash");
    const st = Stage("dash", (w) => (w < 640 ? Math.round(w * 1.45) : Math.round(Math.min(w * 0.62, 680))));
    const { canvas, ctx } = st;
    const F = 5.2, ZMAX = 70, PZ = 1.6, HALF = 1.5, SHORE = 46;
    let S = null, running = false, paused = false, raf = 0, last = 0, dtLast = 0;
    let best = store.get("tw_dash_best", 0); setBest("dash", best);

    // ---------- textures, generated once ----------
    const TX = (() => {
      const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
      const speckle = (c, w, h, n, dark, light) => {
        for (let i = 0; i < n; i++) {
          c.fillStyle = Math.random() < 0.5 ? dark : light;
          c.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
        }
      };
      // walkway: 3 units wide x 3 units long. Coping on both edges, staggered sandstone pavers.
      const [P, p] = mk(512, 512);
      p.fillStyle = "#8f7a5c"; p.fillRect(0, 0, 512, 512);
      const tones = ["#e4d2b1", "#d8c29c", "#cdb58c", "#e9dabd", "#dcc7a4", "#c8ae86", "#e0caa6"];
      const cop = 40, inner = 512 - cop * 2;
      for (let row = 0; row < 4; row++) {
        const y = row * 128, cols = row % 2 ? [0, 0.5, 1] : [0, 0.33, 0.66, 1];
        for (let i = 0; i < cols.length - 1; i++) {
          const x0 = cop + cols[i] * inner + 2, x1 = cop + cols[i + 1] * inner - 2;
          const g = p.createLinearGradient(x0, y, x1, y + 128);
          const base = tones[(row * 3 + i * 5) % tones.length];
          g.addColorStop(0, base); g.addColorStop(1, base);
          p.fillStyle = g; p.fillRect(x0, y + 2, x1 - x0, 124);
          p.fillStyle = "rgba(255,255,255,.18)"; p.fillRect(x0, y + 2, x1 - x0, 3); p.fillRect(x0, y + 2, 3, 124);
          p.fillStyle = "rgba(60,40,20,.14)"; p.fillRect(x0, y + 123, x1 - x0, 3); p.fillRect(x1 - 3, y + 2, 3, 124);
          for (let k = 0; k < 4; k++) { // natural stone veins
            p.strokeStyle = "rgba(120,95,60,.12)"; p.lineWidth = 1 + Math.random() * 2; p.beginPath();
            const sx = x0 + Math.random() * (x1 - x0), sy = y + 10 + Math.random() * 100;
            p.moveTo(sx, sy); p.quadraticCurveTo(sx + 20, sy + 15, sx + 40 - Math.random() * 80, sy + 30); p.stroke();
          }
        }
      }
      [[0, cop], [512 - cop, cop]].forEach(([x, w]) => {
        for (let y = 0; y < 512; y += 64) {
          const g = p.createLinearGradient(x, 0, x + w, 0);
          g.addColorStop(0, x ? "#f4ead6" : "#cdbb9c"); g.addColorStop(1, x ? "#cdbb9c" : "#f4ead6");
          p.fillStyle = g; p.fillRect(x + 1, y + 1, w - 2, 62);
        }
      });
      speckle(p, 512, 512, 9000, "rgba(90,70,40,.10)", "rgba(255,255,255,.10)");
      for (let i = 0; i < 40; i++) { // moss in a few grout lines
        p.fillStyle = "rgba(90,130,60,.35)"; p.fillRect(cop + Math.random() * inner, (Math.floor(Math.random() * 4) * 128) - 1, 6 + Math.random() * 14, 3);
      }
      // the same stones turned sideways, for the cross path at a corner
      const [C, c] = mk(512, 512);
      c.translate(512, 0); c.rotate(Math.PI / 2); c.drawImage(P, 0, 0);
      // pool water: tileable 256 x 256 with caustic light
      const [Wt, w] = mk(256, 256);
      const wg = w.createLinearGradient(0, 0, 256, 256);
      wg.addColorStop(0, "#1a9fbf"); wg.addColorStop(0.5, "#23b3cf"); wg.addColorStop(1, "#1897b7");
      w.fillStyle = wg; w.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 70; i++) {
        const x = Math.random() * 256, y = Math.random() * 256, r = 10 + Math.random() * 26;
        w.strokeStyle = `rgba(210,250,255,${0.12 + Math.random() * 0.22})`; w.lineWidth = 1.5 + Math.random() * 2.5;
        for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
          w.beginPath();
          for (let a = 0; a <= 6.3; a += 0.7) {
            const rr = r * (0.7 + 0.5 * Math.sin(a * 3 + i)), px = x + ox + Math.cos(a) * rr, py = y + oy + Math.sin(a) * rr * 0.8;
            a === 0 ? w.moveTo(px, py) : w.lineTo(px, py);
          }
          w.closePath(); w.stroke();
        }
      }
      speckle(w, 256, 256, 1500, "rgba(0,60,90,.08)", "rgba(255,255,255,.08)");
      // hedge leaves
      const [Hd, h] = mk(128, 128);
      h.fillStyle = "#2f6b33"; h.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 900; i++) {
        h.fillStyle = ["#3d8a40", "#2a5e2d", "#4c9a4a", "#25542a", "#5aa955"][i % 5];
        h.beginPath(); h.ellipse(Math.random() * 128, Math.random() * 128, 2 + Math.random() * 4, 1.5 + Math.random() * 2.5, Math.random() * 3, 0, 7); h.fill();
      }
      return { path: ctx.createPattern(P, "repeat"), cross: ctx.createPattern(C, "repeat"), water: ctx.createPattern(Wt, "repeat"), hedge: ctx.createPattern(Hd, "repeat") };
    })();
    let realWater = null;
    const waterPat = () => { if (!realWater && ready(IMG.water)) realWater = ctx.createPattern(IMG.water, "repeat"); return realWater || TX.water; };
    const M = (a, b, c2, d, e, f) => { try { return new DOMMatrix([a, b, c2, d, e, f]); } catch { return null; } };
    const setPat = (pat, a, d, e, f) => { const m = M(a, 0, 0, d, e, f); if (m && pat.setTransform) pat.setTransform(m); };

    function reset() {
      S = { t: 0, lane: 0, x: 0, y: 0, vy: 0, slide: 0, speed: 15, dist: 0, pts: 0, copper: 0, pvc: 0, gold: 0,
        hearts: 3, inv: 0, shield: 0, objs: [], deco: [], parts: [], texts: [], spawnZ: 24, decoZ: 2, shake: 0, flash: 0,
        scroll: 0, dustT: 0, over: false, said: 0, phase: 0, view: 0, viewT: 0, swing: 0, turns: 0,
        turn: { z: 95, dir: Math.random() < 0.5 ? -1 : 1 }, turnQ: 0 };
    }
    reset();

    const G = () => {
      const W = st.W, H = st.H, hy = H * (W < 640 ? 0.3 : 0.34);
      return { W, H, hy, gy: H * 1.02, cx: W / 2, laneW: Math.min(W * 0.25, H * 0.24) };
    };
    const sOf = (z) => F / (F + Math.max(z, -F * 0.6));
    const zOfY = (g, y) => F / ((y - g.hy) / (g.gy - g.hy)) - F;
    const yOf = (g, z) => g.hy + (g.gy - g.hy) * sOf(z);
    const xOf = (g, lane, z) => g.cx + lane * g.laneW * sOf(z);
    const PH = (g) => g.laneW * sOf(PZ) * 1.5;
    const inGap = (z) => S.objs.some((o) => o.type === "gap" && Math.abs(z - o.z) < o.len / 2);

    // ---------- spawning ----------
    function coinLine(lane, z0, n = 5, arc = false) {
      const type = Math.random() < 0.6 ? "copper" : "pvc";
      for (let i = 0; i < n; i++) S.objs.push({ type, lane, z: z0 + i * 1.6, h: arc ? Math.sin((i / (n - 1)) * Math.PI) * 0.75 + 0.15 : 0.15, ph: Math.random() * 6 });
    }
    function row(z) {
      const lanes = [-1, 0, 1], r = Math.random();
      if (S.dist < 30) { coinLine(pick(lanes), z); return; }
      if (Math.random() < 0.035) S.objs.push({ type: "gold", lane: pick(lanes), z: z + 3, h: 0.3, ph: 0 });
      if (r < 0.14) { // broken section: jump it
        S.objs.push({ type: "gap", z, len: 2.2 });
        coinLine(pick(lanes), z - 3.4, 5, true);
      } else if (r < 0.42) {
        const ob = pick(["geyser", "spray", "heater", "lowpipe", "stack"]), lane = pick(lanes);
        S.objs.push({ type: ob, lane, z, ph: Math.random() * 6 });
        coinLine(pick(lanes.filter((l) => l !== lane)), z - 3);
      } else if (r < 0.64) {
        const open = pick(lanes);
        lanes.filter((l) => l !== open).forEach((l) => S.objs.push({ type: pick(["heater", "stack", "heater", "geyser", "lowpipe"]), lane: l, z, ph: Math.random() * 6 }));
        coinLine(open, z - 2);
      } else if (r < 0.8) {
        const ob = pick(["geyser", "spray", "lowpipe"]);
        lanes.forEach((l) => S.objs.push({ type: ob, lane: l, z, ph: Math.random() * 6 }));
        if (ob !== "spray") coinLine(0, z - 3.4, 5, true);
      } else {
        const lane = pick(lanes);
        coinLine(lane, z, 4); coinLine(clamp(lane + pick([-1, 1]), -1, 1), z + 7.5, 4);
      }
    }

    // ---------- input ----------
    function move(d) {
      if (!running || paused) return;
      const tz = S.turn ? S.turn.z - PZ : 99;
      if (S.turn && tz < 20 && tz > -1 && d === S.turn.dir) { if (S.turnQ !== d) { S.turnQ = d; Sound.click(); } return; }
      const nl = clamp(S.lane + d, -1, 1);
      if (nl !== S.lane) { S.lane = nl; Sound.click(); }
    }
    function jump() { if (running && !paused && S.y <= 0.001) { S.vy = 3.4; S.slide = 0; Sound.jump(); } }
    function slide() {
      if (!running || paused) return;
      if (S.y > 0.001) S.vy = -7;
      if (S.slide <= 0) Sound.slide();
      S.slide = 0.78;
    }
    const isActive = () => !$("#panel-dash").hidden;
    function key(e) {
      const k = e.key;
      if (["ArrowLeft", "a", "A"].includes(k)) { move(-1); e.preventDefault(); }
      else if (["ArrowRight", "d", "D"].includes(k)) { move(1); e.preventDefault(); }
      else if (["ArrowUp", "w", "W", " "].includes(k)) { jump(); e.preventDefault(); }
      else if (["ArrowDown", "s", "S"].includes(k)) { slide(); e.preventDefault(); }
      else if (["p", "P", "Escape"].includes(k) && running) { togglePause(); e.preventDefault(); }
    }
    canvas.addEventListener("keydown", key);
    window.addEventListener("keydown", (e) => { if (running && !paused && document.activeElement !== canvas && isActive()) key(e); });
    let sx = 0, sy = 0, st0 = 0, swiped = false;
    canvas.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; st0 = performance.now(); swiped = false; canvas.focus({ preventScroll: true }); });
    canvas.addEventListener("pointermove", (e) => {
      if (swiped || (!e.buttons && e.pointerType === "mouse")) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 26 || Math.abs(dy) > 26) {
        swiped = true;
        if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1); else if (dy < 0) jump(); else slide();
      }
    });
    canvas.addEventListener("pointerup", () => { if (!swiped && performance.now() - st0 < 350) jump(); });

    function togglePause() {
      if (!running) return;
      paused = !paused;
      if (paused) ov.show("Paused", `${score().toLocaleString()} points so far`, "Keep running");
      else { ov.hide(); last = performance.now(); canvas.focus({ preventScroll: true }); }
    }
    st.wrap.querySelector('[data-act="pause"]').addEventListener("click", togglePause);
    const score = () => Math.floor(S.dist) + S.pts;

    function start() {
      reset(); running = true; paused = false; ov.hide();
      say("Let’s roll! Swipe into the turns, grab the copper, skip the splash.", "shaka");
      canvas.focus({ preventScroll: true });
      last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    }
    ov.onGo(() => { if (paused) togglePause(); else start(); });

    function splash(x, y, n) {
      for (let i = 0; i < n; i++) S.parts.push({ x, y, vx: rand(-260, 260), vy: rand(-420, -80), r: rand(2, 6), c: Math.random() < 0.5 ? "#7fe0ff" : "#e9fbff", life: rand(0.4, 0.9), max: 0.9 });
    }
    function burst(x, y, c, n) {
      for (let i = 0; i < n; i++) { const a = rand(0, Math.PI * 2), v = rand(80, 260); S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(2, 4.5), c, life: rand(0.3, 0.7), max: 0.7, g: 200 }); }
    }
    function hurt(msg) {
      if (S.shield > 0) { Sound.gold(); return false; }
      if (S.inv > 0) return false;
      S.hearts--; S.inv = 1.7; S.shake = 0.45; S.flash = 0.35; Sound.hit();
      const g = G(); splash(xOf(g, S.x, PZ), yOf(g, PZ) - PH(g) * 0.5, 30);
      say(msg || pick(["Splash! My fur!", "Whoa, that’s a lot of water!", "Note to self: jump."]), "arms");
      if (S.hearts <= 0) gameOver();
      return true;
    }
    function gameOver() {
      running = false; S.over = true; Sound.lose();
      const sc = score(), nb = sc > best;
      if (nb) { best = sc; store.set("tw_dash_best", best); setBest("dash", best); }
      say(nb ? "New record! Fish tacos on me. (I have none.)" : "Soaked! Shake it off and go again.", nb ? "shaka" : "wave");
      setTimeout(() => ov.show("Soaked!", `${sc.toLocaleString()} points<small>${Math.floor(S.dist)} m · ${S.turns} turns · ${S.copper} copper · ${S.pvc} PVC${S.gold ? " · " + S.gold + " golden" : ""}</small>${nb ? '<span class="new">New best!</span>' : `<small>Best: ${best.toLocaleString()}</small>`}${reward("dash", sc)}`, "Run again"), 700);
    }

    function doTurn() {
      const dir = S.turn.dir, ok = S.turnQ === dir;
      if (!ok) {
        if (!hurt("Wrong way! Straight into the pool!")) {} // shield or blink still lets him turn
        if (!running) return;
      } else {
        S.pts += 20; S.turns++;
        const g = G(); floatText(S.texts, g.cx, yOf(g, PZ) - PH(g) * 1.1, "Nice turn! +20", "#ffe066");
        if (S.turns % 3 === 0) say(pick(["Left, right… I’m basically a GPS.", "Sharp turn, sharp otter.", "Smooth cornering!"]), "shaka");
      }
      S.viewT += dir; S.swing = dir; S.objs = []; S.deco = []; S.lane = 0; S.x = 0;
      S.spawnZ = 14; S.decoZ = 2; S.turnQ = 0;
      S.turn = { z: rand(110, 190), dir: Math.random() < 0.5 ? -1 : 1 };
    }

    function update(dt) {
      S.t += dt;
      S.speed = Math.min(32, S.speed + dt * 0.2);
      const dz = S.speed * dt;
      S.dist += dz * 0.6; S.scroll += dz;
      S.phase += dt * (7.5 + S.speed * 0.3);
      S.x = lerp(S.x, S.lane, 1 - Math.pow(0.0005, dt));
      if (S.y > 0 || S.vy > 0) { S.vy -= 9.5 * dt; S.y = Math.max(0, S.y + S.vy * dt); if (S.y === 0) S.vy = 0; }
      S.slide = Math.max(0, S.slide - dt); S.inv = Math.max(0, S.inv - dt); S.shield = Math.max(0, S.shield - dt);
      S.shake = Math.max(0, S.shake - dt); S.flash = Math.max(0, S.flash - dt);
      S.view += (S.viewT - S.view) * Math.min(1, dt * 5);
      S.swing *= Math.pow(0.002, dt);
      for (const o of S.objs) o.z -= dz;
      for (const d of S.deco) d.z -= dz;
      S.spawnZ -= dz; S.decoZ -= dz;
      const limit = S.turn ? S.turn.z - 7 : ZMAX;
      while (S.spawnZ < Math.min(ZMAX, limit)) { S.spawnZ += clamp(17 - S.speed * 0.22, 9.5, 15) + rand(0, 4); if (S.spawnZ < limit) row(S.spawnZ); }
      const decoLimit = S.turn ? S.turn.z - HALF - 1 : ZMAX;
      while (S.decoZ < Math.min(ZMAX, decoLimit)) {
        S.decoZ += rand(5, 9);
        if (S.decoZ < decoLimit) S.deco.push({ type: Math.random() < 0.8 ? "palm" : "lounger", side: Math.random() < 0.5 ? -1 : 1, z: S.decoZ, off: rand(1.4, 2.6), ph: Math.random() * 6 });
      }
      if (S.turn) {
        S.turn.z -= dz;
        if (S.turn.z <= PZ + 0.15) doTurn();
        if (!running) return;
      }
      const g = G();
      for (const o of S.objs) {
        if (o.dead || o.done) continue;
        if (o.type === "gap") {
          if (Math.abs(o.z - PZ) < o.len / 2 - 0.25 && S.y < 0.12) { o.done = true; hurt("Watch the broken pavers!"); }
          continue;
        }
        const near = Math.abs(o.z - PZ), inLane = Math.abs(S.x - o.lane) < 0.45;
        if (o.type === "copper" || o.type === "pvc" || o.type === "gold") {
          if (near < 0.8 && inLane && (o.h < 0.45 ? S.y < 0.75 : S.y > 0.2)) {
            o.dead = true;
            const v = o.type === "copper" ? 10 : o.type === "pvc" ? 5 : 50;
            S.pts += v; S[o.type]++;
            const x = xOf(g, o.lane, o.z), y = yOf(g, o.z) - PH(g) * (0.3 + o.h * 0.5);
            floatText(S.texts, x, y, "+" + v, o.type === "gold" ? "#ffe066" : o.type === "copper" ? "#ffc99b" : "#ffffff");
            burst(x, y, o.type === "copper" ? "#ffb27a" : o.type === "pvc" ? "#ffffff" : "#ffe066", 10);
            if (o.type === "gold") { S.shield = 5; Sound.gold(); say("Golden valve! I’m splash-proof!", "shaka"); }
            else (o.type === "copper" ? Sound.coin : Sound.pvc)();
          }
        } else if (near < 0.42 && inLane) {
          o.done = true;
          const blocked = o.type === "heater" || o.type === "stack" ||
            ((o.type === "geyser" || o.type === "lowpipe") && S.y < 0.34) || (o.type === "spray" && S.slide <= 0);
          if (blocked) { if (S.shield > 0) { o.dead = true; burst(xOf(g, o.lane, o.z), yOf(g, o.z) - PH(g) * 0.4, "#fff4b8", 18); Sound.gold(); } else hurt(); }
          else if (S.t - S.said > 7) { S.said = S.t; say(pick(["Nailed it!", "Too slick!", "Head of Splash Quality, coming through!", "Smooth like fresh PVC."]), "shaka"); }
        }
      }
      S.objs = S.objs.filter((o) => !o.dead && o.z > -3 - (o.len || 0));
      S.deco = S.deco.filter((d) => d.z > -3);
      S.dustT -= dt;
      if (S.dustT <= 0 && S.y === 0) {
        S.dustT = 0.05;
        const x = xOf(g, S.x, PZ), y = yOf(g, PZ);
        S.parts.push({ x: x + rand(-12, 12), y: y - 3, vx: rand(-50, 50), vy: rand(-70, -20), r: rand(2, 5), c: "rgba(215,195,160,.75)", life: 0.45, max: 0.45, g: 60 });
      }
      stepParticles(S.parts, dt);
    }

    // ---------- drawing ----------
    function drawSky(g) {
      const { W, hy } = g, pan = S.view * W * 0.8;
      const sky = ctx.createLinearGradient(0, 0, 0, hy);
      sky.addColorStop(0, "#4fb3d9"); sky.addColorStop(0.55, "#9fdcec"); sky.addColorStop(1, "#ffe2b6");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hy + 2);
      const wrap = (v, m) => ((v % m) + m) % m;
      if (ready(IMG.sky)) {
        const im = IMG.sky, sc = Math.max((hy + 2) / im.naturalHeight, (W * 1.3) / im.naturalWidth), iw = im.naturalWidth * sc, ih = im.naturalHeight * sc;
        const ox = -wrap(pan * 0.25 + iw * 0.1, iw);
        for (let xx = ox; xx < W; xx += iw) ctx.drawImage(im, xx, hy + 2 - ih, iw, ih);
        const fade = ctx.createLinearGradient(0, 0, 0, hy); fade.addColorStop(0, "rgba(120,190,220,.35)"); fade.addColorStop(0.5, "rgba(255,240,210,0)"); fade.addColorStop(1, "rgba(255,226,182,.25)");
        ctx.fillStyle = fade; ctx.fillRect(0, 0, W, hy + 2);
      } else {
      const sx = wrap(W * 0.7 - pan * 0.5, W * 2) - W * 0.25, sy = hy * 0.4;
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, hy * 0.6);
      sg.addColorStop(0, "rgba(255,252,230,1)"); sg.addColorStop(0.15, "rgba(255,238,175,.95)"); sg.addColorStop(1, "rgba(255,238,175,0)");
      ctx.fillStyle = sg; ctx.fillRect(0, 0, W, hy);
      ctx.fillStyle = "rgba(255,255,255,.85)";
      for (let i = 0; i < 5; i++) {
        const cx = wrap(i * W * 0.37 + S.t * 6 * (1 + i * 0.3) - pan * 0.3, W * 1.6) - W * 0.3, cy = hy * (0.14 + (i % 3) * 0.12), r = hy * 0.06;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.arc(cx + r, cy - r * 0.45, r * 1.25, 0, 7); ctx.arc(cx + r * 2.2, cy, r * 0.95, 0, 7); ctx.fill();
      }
      }
      const hill = (col, amp, base, freq, par, seed) => {
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, hy);
        for (let x = 0; x <= W + 12; x += 12) {
          const u = (x + pan * par) / W;
          ctx.lineTo(x, hy - base - amp * (0.5 + 0.3 * Math.sin(u * freq + seed) + 0.2 * Math.sin(u * freq * 2.3 + seed * 3)));
        }
        ctx.lineTo(W, hy); ctx.fill();
      };
      hill("#9cc3a0", hy * 0.16, hy * 0.04, 5, 0.3, 1); hill("#6fa36d", hy * 0.12, 0, 7, 0.55, 2.2);
      // vineyard rows on the near hills
      ctx.strokeStyle = "rgba(40,80,40,.25)"; ctx.lineWidth = 1;
      for (let i = 1; i < 6; i++) { ctx.beginPath(); ctx.moveTo(0, hy - i * 2.5); ctx.lineTo(W, hy - i * 2.5); ctx.stroke(); }
      // far tree line
      ctx.fillStyle = "#3f7a46";
      for (let x = -20; x < W + 20; x += 9) {
        const u = x + wrap(pan * 0.8, 9), h2 = 6 + 5 * Math.abs(Math.sin(u * 0.13)) + 4 * Math.abs(Math.sin(u * 0.031));
        ctx.beginPath(); ctx.ellipse(x - wrap(pan * 0.8, 9), hy - h2 * 0.5, 6, h2 * 0.6, 0, 0, 7); ctx.fill();
      }
    }

    function drawGround(g) {
      const { W, H, hy, cx, laneW } = g;
      const yShore = yOf(g, SHORE);
      // far shore lawn with a hedge line, under the haze
      const lawn = ctx.createLinearGradient(0, hy, 0, yShore);
      lawn.addColorStop(0, "#7fb06f"); lawn.addColorStop(1, "#4f8f4a");
      ctx.fillStyle = lawn; ctx.fillRect(0, hy, W, yShore - hy + 1);
      const turn = S.turn, tz = turn ? turn.z : 1e9, dir = turn ? turn.dir : 0;
      const bandNear = tz - HALF, bandFar = tz + HALF;
      const step = 2;
      for (let y = Math.ceil(hy + 1); y < H; y += step) {
        const z0 = zOfY(g, y), z1 = zOfY(g, y + step);
        if (!(z0 > -2) || z0 > ZMAX) continue;
        const s = sOf(z0), k = laneW * s;
        if (z0 < SHORE) { // pool water
          const wv0 = (S.scroll + z0 + S.t * 0.5) * 64, wv1 = (S.scroll + z1 + S.t * 0.5) * 64, wsy = step / (wv1 - wv0);
          const WP = waterPat(), WS = WP === TX.water ? 256 : 512;
          setPat(WP, (k * 4) / WS, wsy, cx + S.view * 40, y - wsy * (wv0 % WS));
          ctx.fillStyle = WP; ctx.fillRect(0, y, W, step);
        }
        if (z0 > bandFar) continue; // nothing but water past the corner
        const gap = inGap(z0);
        const pathL = cx - HALF * k, pathR = cx + HALF * k;
        if (z0 >= bandNear && turn) {
          // the corner: path runs sideways toward the turn
          const v0 = (z0 - bandNear) * (512 / 3), v1 = (z1 - bandNear) * (512 / 3), sy2 = step / (v1 - v0);
          setPat(TX.cross, (k * 3) / 512, sy2, pathL, y - sy2 * v0);
          ctx.fillStyle = TX.cross;
          if (dir > 0) ctx.fillRect(pathL, y, W - pathL, step); else ctx.fillRect(0, y, pathR, step);
          ctx.fillStyle = "#7d6a52"; // outer wall on the far side of the corner
          if (dir > 0) ctx.fillRect(pathL - k * 0.14, y, k * 0.14, step); else ctx.fillRect(pathR, y, k * 0.14, step);
        } else if (!gap) {
          const v0 = (S.scroll + z0) * (512 / 3), v1 = (S.scroll + z1) * (512 / 3), sy2 = step / (v1 - v0);
          setPat(TX.path, (k * 3) / 512, sy2, pathL, y - sy2 * (v0 % 512));
          ctx.fillStyle = TX.path; ctx.fillRect(pathL, y, pathR - pathL, step);
          ctx.fillStyle = "#7d6a52"; ctx.fillRect(pathL - k * 0.14, y, k * 0.14, step); ctx.fillRect(pathR, y, k * 0.14, step);
          // copper pipe running along each side wall
          const ring = Math.floor(S.scroll + z0) % 6 === 0;
          ctx.fillStyle = ring ? "#6e3410" : "#c8743a"; ctx.fillRect(pathL - k * 0.11, y, k * 0.07, step); ctx.fillRect(pathR + k * 0.04, y, k * 0.07, step);
          ctx.fillStyle = ring ? "#8c4a1e" : "#f0b27f"; ctx.fillRect(pathL - k * 0.095, y, k * 0.02, step); ctx.fillRect(pathR + k * 0.055, y, k * 0.02, step);
        } else {
          // broken section: show the drop into the water
          ctx.fillStyle = "rgba(0,40,60,.35)"; ctx.fillRect(pathL, y, pathR - pathL, step);
        }
      }
      // front face of the cross path, below its near edge, on the turning side
      if (turn && bandNear > 0 && bandNear < ZMAX) {
        const y = yOf(g, bandNear), k = laneW * sOf(bandNear), face = k * 0.16;
        ctx.fillStyle = "#6f5c45";
        if (dir > 0) ctx.fillRect(cx + HALF * k + k * 0.14, y, W, face); else ctx.fillRect(0, y, cx - HALF * k - k * 0.14, face);
        ctx.fillStyle = "#c8743a";
        if (dir > 0) ctx.fillRect(cx + HALF * k + k * 0.14, y + face * 0.3, W, k * 0.06); else ctx.fillRect(0, y + face * 0.3, cx - HALF * k - k * 0.14, k * 0.06);
      }
      // gap edges: broken paver lips
      for (const o of S.objs) {
        if (o.type !== "gap" || o.z - o.len / 2 > ZMAX || o.z + o.len / 2 < -2) continue;
        const zf = o.z + o.len / 2, zn = o.z - o.len / 2;
        [[zf, "#6f5c45", 0.2], [zn, "#b39b78", 0.05]].forEach(([zz, col, hh]) => {
          if (zz < -2) return;
          const y = yOf(g, zz), k = laneW * sOf(zz);
          ctx.fillStyle = col; ctx.fillRect(cx - HALF * k, y, 2 * HALF * k, Math.max(2, k * hh));
        });
      }
      // sparkles on the water
      for (let i = 0; i < 18; i++) {
        const z = ((i * 4.3 - S.scroll * 0.5) % 40 + 40) % 40 + 1, side = i % 2 ? 1 : -1;
        const x = cx + side * (HALF + 0.6 + (i % 5) * 0.7) * laneW * sOf(z), y = yOf(g, z), a = 0.4 + 0.4 * Math.sin(S.t * 4 + i);
        ctx.fillStyle = `rgba(255,255,255,${a})`; ctx.beginPath(); ctx.ellipse(x, y, 5 * sOf(z) + 1, 1.2, 0, 0, 7); ctx.fill();
      }
      // haze over the far shore
      const hz = ctx.createLinearGradient(0, hy, 0, yShore + 20);
      hz.addColorStop(0, "rgba(255,226,182,.8)"); hz.addColorStop(1, "rgba(255,226,182,0)");
      ctx.fillStyle = hz; ctx.fillRect(0, hy, W, yShore + 20 - hy);
    }

    function palm(g, d) {
      const s = sOf(d.z), x = g.cx + d.side * (HALF + d.off) * g.laneW * s, y = yOf(g, d.z), h = g.laneW * 2.6 * s;
      if (d.type === "lounger") {
        const w = g.laneW * 0.9 * s;
        ctx.fillStyle = "rgba(0,40,60,.25)"; ctx.beginPath(); ctx.ellipse(x, y, w * 0.6, w * 0.12, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#f5f1e8"; rrect(ctx, x - w / 2, y - w * 0.22, w, w * 0.14, w * 0.05); ctx.fill();
        ctx.fillStyle = "#11a6ab"; rrect(ctx, x - w / 2, y - w * 0.22, w * 0.6, w * 0.08, w * 0.04); ctx.fill();
        return;
      }
      // round stone planter island
      const ir = h * 0.2;
      ctx.fillStyle = "rgba(0,40,60,.25)"; ctx.beginPath(); ctx.ellipse(x, y + ir * 0.12, ir * 1.1, ir * 0.3, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#b9a888"; ctx.beginPath(); ctx.ellipse(x, y + ir * 0.04, ir, ir * 0.28, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#efe4cf"; ctx.beginPath(); ctx.ellipse(x, y - ir * 0.04, ir, ir * 0.26, 0, 0, 7); ctx.fill();
      ctx.fillStyle = "#4f8f4a"; ctx.beginPath(); ctx.ellipse(x, y - ir * 0.05, ir * 0.8, ir * 0.19, 0, 0, 7); ctx.fill();
      const lean = d.side * 0.12, tx = x + d.side * h * 0.12, ty = y - h;
      const tg = ctx.createLinearGradient(x - 6 * s, 0, x + 6 * s, 0);
      tg.addColorStop(0, "#6b4f33"); tg.addColorStop(0.5, "#a7845c"); tg.addColorStop(1, "#5d442b");
      ctx.strokeStyle = tg; ctx.lineWidth = Math.max(1.5, 11 * s); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + d.side * h * 0.02, y - h * 0.55, tx, ty); ctx.stroke();
      ctx.strokeStyle = "rgba(60,40,20,.35)"; ctx.lineWidth = Math.max(1, 2 * s);
      for (let i = 1; i < 8; i++) { const yy = y - (h * i) / 8, xx = x + (tx - x) * (i / 8) ** 2; ctx.beginPath(); ctx.moveTo(xx - 5 * s, yy); ctx.lineTo(xx + 5 * s, yy); ctx.stroke(); }
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI / 2 + (i - 3.5) * 0.45 + Math.sin(S.t * 1.6 + i + d.ph) * 0.05 + lean, len = h * (0.45 + (i % 3) * 0.07);
        const ex = tx + Math.cos(a) * len, ey = ty + Math.sin(a) * len + len * 0.45;
        const mx = tx + Math.cos(a) * len * 0.55, my = ty + Math.sin(a) * len * 0.55 - len * 0.12;
        ctx.fillStyle = i % 2 ? "#2f7d3f" : "#3f9a4c";
        ctx.beginPath(); ctx.moveTo(tx, ty); ctx.quadraticCurveTo(mx - 6 * s, my - 8 * s, ex, ey); ctx.quadraticCurveTo(mx + 6 * s, my + 6 * s, tx, ty); ctx.fill();
      }
      ctx.fillStyle = "#6b4a22"; ctx.beginPath(); ctx.arc(tx - 3 * s, ty + 3 * s, 3 * s + 0.5, 0, 7); ctx.arc(tx + 3 * s, ty + 4 * s, 3 * s + 0.5, 0, 7); ctx.fill();
    }

    function drawHedgeEnd(g) {
      // dead end beyond the corner, with a painted arrow showing the way
      const t = S.turn; if (!t) return;
      const z = t.z + HALF + 0.2; if (z > ZMAX || z < 0) return;
      const s = sOf(z), k = g.laneW * s, y = yOf(g, z), x0 = g.cx - (HALF + 0.2) * k, w = (2 * HALF + 0.4) * k, h = PH(g) / sOf(PZ) * s * 0.75;
      setPat(TX.hedge, s * 1.2, s * 1.2, x0, y - h);
      ctx.fillStyle = TX.hedge; rrect(ctx, x0, y - h, w, h, k * 0.18); ctx.fill();
      ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(x0, y - h * 0.15, w, h * 0.15);
      const sx = g.cx, sy = y - h * 0.62, r = Math.min(h * 0.32, k * 0.55);
      ctx.fillStyle = "#ffd84a"; ctx.strokeStyle = "#0b3728"; ctx.lineWidth = Math.max(2, r * 0.12);
      ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = "#0b3728"; ctx.beginPath();
      const d = t.dir;
      ctx.moveTo(sx - d * r * 0.55, sy - r * 0.18); ctx.lineTo(sx + d * r * 0.05, sy - r * 0.18); ctx.lineTo(sx + d * r * 0.05, sy - r * 0.45);
      ctx.lineTo(sx + d * r * 0.6, sy); ctx.lineTo(sx + d * r * 0.05, sy + r * 0.45); ctx.lineTo(sx + d * r * 0.05, sy + r * 0.18); ctx.lineTo(sx - d * r * 0.55, sy + r * 0.18); ctx.fill();
    }

    function drawObj(g, o) {
      const s = sOf(o.z), x = xOf(g, o.lane || 0, o.z), y = yOf(g, o.z), u = g.laneW * s, ph = PH(g) / sOf(PZ) * s;
      if (o.type === "geyser") {
        ctx.fillStyle = "rgba(40,170,210,.45)"; ctx.beginPath(); ctx.ellipse(x, y, u * 0.46, u * 0.13, 0, 0, 7); ctx.fill();
        ctx.fillStyle = copperGrad(ctx, x - u * 0.09, 0, x + u * 0.09, 0); ctx.fillRect(x - u * 0.09, y - u * 0.18, u * 0.18, u * 0.18);
        ctx.fillStyle = "#7a3b12"; ctx.fillRect(x - u * 0.12, y - u * 0.2, u * 0.24, u * 0.05);
        const jh = ph * 0.52, top = y - u * 0.2 - jh;
        for (let i = 0; i < 5; i++) {
          const wob = Math.sin(S.t * 14 + i * 1.7 + o.ph) * u * 0.04;
          ctx.fillStyle = i % 2 ? "rgba(220,250,255,.75)" : "rgba(90,200,240,.6)";
          ctx.beginPath(); ctx.moveTo(x - u * (0.06 - i * 0.01), y - u * 0.2); ctx.quadraticCurveTo(x + wob, top + jh * 0.5, x + wob * 1.6, top + i * 3 * s);
          ctx.quadraticCurveTo(x + wob, top + jh * 0.5, x + u * (0.06 - i * 0.01), y - u * 0.2); ctx.fill();
        }
        for (let i = 0; i < 10; i++) {
          const k = (S.t * 1.6 + i / 10 + o.ph) % 1, side = i % 2 ? 1 : -1;
          ctx.fillStyle = "rgba(200,245,255,.9)"; ctx.beginPath(); ctx.arc(x + side * k * u * 0.4, top + k * k * jh * 1.1, Math.max(1, 3.5 * s), 0, 7); ctx.fill();
        }
      } else if (o.type === "lowpipe") {
        const half = u * 0.46, py = y - ph * 0.22, r = u * 0.07;
        ctx.fillStyle = "rgba(0,0,0,.15)"; ctx.beginPath(); ctx.ellipse(x, y, half, u * 0.07, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#5d6a70"; ctx.fillRect(x - half, py, u * 0.06, y - py); ctx.fillRect(x + half - u * 0.06, py, u * 0.06, y - py);
        ctx.fillStyle = copperGrad(ctx, 0, py - r, 0, py + r); ctx.fillRect(x - half - u * 0.04, py - r, half * 2 + u * 0.08, r * 2);
        ctx.fillStyle = "#6e3410"; ctx.fillRect(x - u * 0.12, py - r * 1.2, u * 0.06, r * 2.4); ctx.fillRect(x + u * 0.08, py - r * 1.2, u * 0.06, r * 2.4);
        ctx.fillStyle = "rgba(200,245,255,.9)";
        for (let i = 0; i < 4; i++) { const k = (S.t * 1.4 + i / 4 + o.ph) % 1; ctx.beginPath(); ctx.arc(x - u * 0.09 + (i % 2) * u * 0.2, py + r + k * (y - py - r), Math.max(1, 2.5 * s), 0, 7); ctx.fill(); }
      } else if (o.type === "spray") {
        const half = u * 0.48, top = y - ph * 0.98, bottom = y - ph * 0.58;
        ctx.fillStyle = "#5d6a70"; ctx.fillRect(x - half, top, u * 0.06, ph * 0.98); ctx.fillRect(x + half - u * 0.06, top, u * 0.06, ph * 0.98);
        ctx.fillStyle = copperGrad(ctx, 0, top - u * 0.07, 0, top + u * 0.07); ctx.fillRect(x - half - u * 0.05, top - u * 0.07, half * 2 + u * 0.1, u * 0.14);
        ctx.fillStyle = "#6e3410"; ctx.fillRect(x - u * 0.05, top - u * 0.09, u * 0.1, u * 0.18);
        const curtain = ctx.createLinearGradient(0, top, 0, bottom);
        curtain.addColorStop(0, "rgba(120,215,245,.85)"); curtain.addColorStop(1, "rgba(200,245,255,.25)");
        ctx.fillStyle = curtain; ctx.beginPath(); ctx.moveTo(x - u * 0.05, top + u * 0.05);
        for (let i = 0; i <= 8; i++) ctx.lineTo(x - half * 0.95 + (half * 1.9 * i) / 8, bottom + Math.sin(S.t * 18 + i * 1.3 + o.ph) * u * 0.04);
        ctx.lineTo(x + u * 0.05, top + u * 0.05); ctx.fill();
        ctx.fillStyle = "rgba(220,250,255,.9)";
        for (let i = 0; i < 8; i++) { const k = (S.t * 2 + i / 8 + o.ph) % 1; ctx.beginPath(); ctx.arc(x - half * 0.9 + (i / 7) * half * 1.8, bottom + k * (y - bottom), Math.max(1, 3 * s), 0, 7); ctx.fill(); }
      } else if (o.type === "heater") {
        const w = u * 0.62, h = ph * 1.2, left = x - w / 2, top = y - h;
        ctx.fillStyle = "rgba(0,0,0,.2)"; ctx.beginPath(); ctx.ellipse(x, y, w * 0.62, u * 0.1, 0, 0, 7); ctx.fill();
        const body = ctx.createLinearGradient(left, 0, left + w, 0);
        body.addColorStop(0, "#7d8a91"); body.addColorStop(0.3, "#eef2f3"); body.addColorStop(0.55, "#d3dadd"); body.addColorStop(1, "#6f7c83");
        ctx.fillStyle = body; rrect(ctx, left, top + w * 0.12, w, h - w * 0.12, w * 0.12); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x, top + w * 0.14, w / 2, w * 0.14, 0, 0, 7); ctx.fillStyle = "#e9eef0"; ctx.fill();
        ctx.fillStyle = "#b9c3c8"; ctx.fillRect(left, top + h * 0.6, w, h * 0.04);
        ctx.fillStyle = copperGrad(ctx, 0, 0, w, 0);
        ctx.fillRect(x - w * 0.3, top - w * 0.22, w * 0.1, w * 0.34); ctx.fillRect(x + w * 0.2, top - w * 0.22, w * 0.1, w * 0.34);
        ctx.fillStyle = "#c0392b"; ctx.beginPath(); ctx.arc(x - w * 0.25, top - w * 0.22, w * 0.07, 0, 7); ctx.fill();
        ctx.fillStyle = "#1c6fb8"; ctx.beginPath(); ctx.arc(x + w * 0.25, top - w * 0.22, w * 0.07, 0, 7); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.fillRect(left + w * 0.16, top + h * 0.2, w * 0.68, h * 0.24);
        ctx.fillStyle = "#c0392b"; ctx.fillRect(left + w * 0.16, top + h * 0.2, w * 0.68, h * 0.05);
        if (s > 0.25) { ctx.fillStyle = "#0b3728"; ctx.font = `italic 800 ${Math.max(8, w * 0.15)}px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("HOT", x, top + h * 0.33); }
        ctx.fillStyle = "#3c4a50"; ctx.fillRect(x - w * 0.12, top + h * 0.72, w * 0.24, h * 0.12);
        ctx.fillStyle = "#ff8a3d"; ctx.fillRect(x - w * 0.05, top + h * 0.76, w * 0.1, h * 0.04);
      } else if (o.type === "stack") {
        const r = u * 0.13, base = y - u * 0.06;
        ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(x, y, u * 0.5, u * 0.09, 0, 0, 7); ctx.fill();
        ctx.fillStyle = "#9a7146"; ctx.fillRect(x - u * 0.46, base, u * 0.92, u * 0.06);
        const rows = [[-2.6, -0.87, 0.87, 2.6], [-1.73, 0, 1.73], [-0.87, 0.87], [0]];
        rows.forEach((rw, ri) => rw.forEach((c2) => {
          const px = x + c2 * r, py = base - r - ri * r * 1.72;
          const gg = ctx.createRadialGradient(px - r * 0.3, py - r * 0.3, r * 0.1, px, py, r);
          gg.addColorStop(0, "#ffffff"); gg.addColorStop(1, "#b8c2c7");
          ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(px, py, r, 0, 7); ctx.fill();
          ctx.fillStyle = "#56636a"; ctx.beginPath(); ctx.arc(px, py, r * 0.62, 0, 7); ctx.fill();
        }));
        ctx.fillStyle = "#c79a3a"; ctx.fillRect(x - u * 0.48, base - r * 4, u * 0.04, r * 4); ctx.fillRect(x + u * 0.44, base - r * 4, u * 0.04, r * 4);
      } else if (SPR[o.type]) {
        const spr = SPR[o.type], sz = u * (o.type === "gold" ? 0.62 : 0.5);
        const bob = Math.sin(S.t * 4 + o.ph) * u * 0.04, hy2 = y - ph * (0.18 + o.h * 0.55) + bob;
        ctx.fillStyle = "rgba(0,0,0,.15)"; ctx.beginPath(); ctx.ellipse(x, y, sz * 0.3, sz * 0.08, 0, 0, 7); ctx.fill();
        const spin = Math.cos(S.t * 3.4 + o.ph);
        ctx.save(); ctx.translate(x, hy2); ctx.scale(Math.max(0.25, Math.abs(spin)), 1);
        ctx.drawImage(spr, -sz / 2, -sz / 2, sz, sz); ctx.restore();
      }
    }

    function drawBinx(g) {
      const ph = PH(g), y0 = yOf(g, PZ), x = xOf(g, S.x, PZ);
      const sliding = S.slide > 0 && S.y === 0, air = S.y > 0, p = S.phase;
      // slide amount 0..1: eases in quickly, holds, eases out as he pops back up
      const el = 0.78 - S.slide, k = sliding ? clamp(Math.min(el / 0.1, S.slide / 0.14, 1), 0, 1) : 0, ks = k * k * (3 - 2 * k);
      const sh = clamp(1 - S.y * 0.6, 0.35, 1);
      // contact shadow: stretches into a skid mark while sliding
      ctx.fillStyle = `rgba(0,30,40,${0.28 * sh + 0.08 * ks})`; ctx.beginPath(); ctx.ellipse(x - ph * 0.05 * ks, y0, ph * (0.26 + 0.14 * ks) * sh, ph * (0.06 + 0.02 * ks) * sh, 0, 0, 7); ctx.fill();
      if (ks > 0.2) { // wet skid streaks on the pavers
        ctx.strokeStyle = `rgba(255,255,255,${0.35 * ks})`; ctx.lineWidth = Math.max(1, ph * 0.012);
        for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(x + i * ph * 0.08 - ph * 0.1, y0 + ph * 0.02); ctx.lineTo(x + i * ph * 0.14 - ph * 0.12, y0 + ph * 0.16); ctx.stroke(); }
      }
      if (S.inv > 0 && Math.floor(S.inv * 12) % 2 === 0) return;
      const stride = Math.sin(p);
      const bob = !air && !sliding ? (1 - Math.abs(stride)) * ph * 0.04 : 0;
      const lean = (S.lane - S.x) * 0.38 + S.swing * 0.25;
      const w = ph * ((IMG.body.naturalWidth || 397) / (IMG.body.naturalHeight || 716)), h = ph;
      const feet = y0 - S.y * ph - bob;
      ctx.save(); ctx.translate(x, feet); ctx.rotate(lean); if (S.vy > 0) ctx.scale(1, 1.04);
      if (S.shield > 0) {
        const gl = ctx.createRadialGradient(0, -h * 0.5, h * 0.1, 0, -h * 0.5, h * 0.7);
        gl.addColorStop(0, "rgba(255,230,120,0)"); gl.addColorStop(0.7, `rgba(255,220,90,${0.35 + Math.sin(S.t * 10) * 0.15})`); gl.addColorStop(1, "rgba(255,220,90,0)");
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, -h * 0.5, h * 0.7, 0, 7); ctx.fill();
      }
      if ([IMG.body, IMG.legL, IMG.legR, IMG.tail].every(ready)) {
        const drop = h * 0.36 * ks; // hips come down to the ground
        // legs pivot at the hips: running = lift and swing; sliding = left leg kicked out along the ground, right leg tucked under
        const leg = (img, side, liftK, rot, len) => {
          const hx = side * w * 0.12, hy = -h * 0.6;
          ctx.save(); ctx.translate(hx, hy + drop * 0.92); ctx.rotate(rot); ctx.scale(1, len); ctx.translate(-hx, -hy);
          ctx.drawImage(img, -w / 2, -h - liftK * h * 0.09, w, h); ctx.restore();
        };
        const lk = air ? 0.75 : Math.max(0, stride) * (1 - ks), rk = air ? 0.55 : Math.max(0, -stride) * (1 - ks);
        leg(IMG.legR, 1, rk, (rk * 0.07) - 0.55 * ks, 1 - rk * 0.12 - 0.42 * ks);
        leg(IMG.legL, -1, lk, (-lk * 0.07) + 1.2 * ks, 1 - lk * 0.12 - 0.2 * ks);
        // body: drops, leans back and to the side like a baseball slide
        ctx.save(); ctx.translate(0, -h * 0.6 + drop); ctx.rotate((air ? 0 : -stride * 0.035 * (1 - ks)) - 0.2 * ks); ctx.scale(1 + 0.05 * ks, 1 - 0.1 * ks); ctx.translate(0, h * 0.6);
        ctx.drawImage(IMG.body, -w / 2, -h - (air ? h * 0.02 : 0), w, h);
        // tail drags flat on the ground behind him
        const swing = air ? -0.3 : (Math.sin(p + 0.7) * 0.2) * (1 - ks) + 0.45 * ks;
        ctx.save(); ctx.translate(w * 0.01, -h * 0.41); ctx.rotate(swing); ctx.scale(1, 1 - 0.3 * ks); ctx.drawImage(IMG.tail, -w / 2 - w * 0.01, -h * 0.59, w, h); ctx.restore();
        ctx.restore();
        // spray kicked up where he hits the wet pavers
        if (ks > 0.3 && running && !paused) {
          const fx = x - w * 0.55 * ks, fy = y0 - h * 0.03;
          for (let i = 0; i < 3; i++) S.parts.push({ x: fx + rand(-6, 6), y: fy, vx: rand(-260, -60), vy: rand(-300, -120), r: rand(1.5, 4), c: Math.random() < 0.5 ? "rgba(225,248,255,.95)" : "rgba(120,210,235,.85)", life: rand(0.25, 0.5), max: 0.5, g: 900 });
          for (let i = 0; i < 2; i++) S.parts.push({ x: x + w * 0.2 + rand(-6, 6), y: fy, vx: rand(60, 220), vy: rand(-240, -90), r: rand(1.5, 3.5), c: "rgba(225,248,255,.9)", life: rand(0.2, 0.4), max: 0.4, g: 900 });
        }
      } else if (ready(IMG.back)) ctx.drawImage(IMG.back, -w / 2, -h, w, h);
      ctx.restore();
    }

    function drawHUD(g) {
      const { W, H } = g, pad = 14, fs = W < 640 ? 26 : 34;
      ctx.textBaseline = "top"; ctx.textAlign = "left";
      ctx.font = `italic 800 ${fs}px ${DISPLAY}`;
      ctx.lineWidth = 5; ctx.strokeStyle = "rgba(11,55,40,.8)"; ctx.fillStyle = "#fff";
      const sc = score().toLocaleString();
      ctx.strokeText(sc, pad, pad); ctx.fillText(sc, pad, pad);
      ctx.font = `700 ${Math.round(fs * 0.45)}px ${BODY}`;
      const m = `${Math.floor(S.dist)} m · ${S.turns} turns`;
      ctx.lineWidth = 4; ctx.strokeText(m, pad, pad + fs + 2); ctx.fillText(m, pad, pad + fs + 2);
      for (let i = 0; i < 3; i++) {
        const hx = pad + i * (fs * 0.85) + fs * 0.32, hy = pad + fs * 1.75 + fs * 0.3, r = fs * 0.3;
        ctx.fillStyle = i < S.hearts ? "#2fc3d6" : "rgba(255,255,255,.35)"; ctx.strokeStyle = "rgba(11,55,40,.8)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(hx, hy - r * 1.2); ctx.quadraticCurveTo(hx + r, hy, hx + r * 0.75, hy + r * 0.45); ctx.arc(hx, hy + r * 0.3, r * 0.78, 0.2, Math.PI - 0.2); ctx.quadraticCurveTo(hx - r, hy, hx, hy - r * 1.2); ctx.fill(); ctx.stroke();
      }
      const by = H - pad - fs * 0.95, isz = fs * 0.95;
      [["copper", S.copper], ["pvc", S.pvc]].forEach(([k, n], i) => {
        const bx = pad + i * (isz * 2.6);
        ctx.fillStyle = "rgba(11,55,40,.65)"; rrect(ctx, bx, by - 4, isz * 2.4, isz + 8, (isz + 8) / 2); ctx.fill();
        ctx.drawImage(SPR[k], bx + 4, by, isz, isz);
        ctx.fillStyle = "#fff"; ctx.font = `italic 800 ${Math.round(fs * 0.7)}px ${DISPLAY}`; ctx.textBaseline = "middle";
        ctx.fillText(String(n), bx + isz + 10, by + isz / 2 + 1);
      });
      if (S.shield > 0) {
        const bw = Math.min(200, W * 0.4), bx = (W - bw) / 2;
        ctx.fillStyle = "rgba(11,55,40,.65)"; rrect(ctx, bx, pad + 4, bw, 14, 7); ctx.fill();
        ctx.fillStyle = "#ffd84a"; rrect(ctx, bx + 2, pad + 6, (bw - 4) * (S.shield / 5), 10, 5); ctx.fill();
      }
      // turn prompt
      if (running && S.turn && S.turn.z - PZ < 20 && S.turn.z - PZ > 0) {
        const ok = S.turnQ === S.turn.dir, d = S.turn.dir, cx = W / 2, cy = g.hy * 0.62, r = Math.min(W, H) * 0.07;
        const pulse = ok ? 1 : 1 + Math.sin(S.t * 14) * 0.08;
        ctx.save(); ctx.translate(cx, cy); ctx.scale(pulse, pulse);
        ctx.fillStyle = ok ? "rgba(17,166,171,.92)" : "rgba(11,55,40,.82)"; rrect(ctx, -r * 2.2, -r * 0.8, r * 4.4, r * 1.6, r * 0.8); ctx.fill();
        ctx.fillStyle = ok ? "#0b3728" : "#ffd84a"; ctx.font = `italic 800 ${Math.round(r * 0.75)}px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
        ctx.fillText(ok ? (d < 0 ? "◀ TURNING" : "TURNING ▶") : (d < 0 ? "◀ SWIPE LEFT" : "SWIPE RIGHT ▶"), 0, 2);
        ctx.restore();
      }
    }

    function draw() {
      const g = G();
      ctx.save();
      if (S.shake > 0) ctx.translate(rand(-1, 1) * S.shake * 18, rand(-1, 1) * S.shake * 12);
      drawSky(g);
      ctx.save();
      if (Math.abs(S.swing) > 0.01) { // camera swings round into the new direction
        ctx.translate(g.cx, g.H); ctx.rotate(-S.swing * 0.18); ctx.translate(-g.cx + S.swing * g.W * 0.4, -g.H);
      }
      drawGround(g);
      const list = [...S.objs.filter((o) => o.type !== "gap" && o.z < ZMAX), ...S.deco.filter((d) => d.z < ZMAX).map((d) => ({ ...d, deco: true }))].sort((a, b) => b.z - a.z);
      drawHedgeEnd(g);
      let drew = false;
      for (const o of list) {
        if (!drew && o.z < PZ - 0.05) { drawBinx(g); drew = true; }
        if (o.deco) palm(g, o); else drawObj(g, o);
      }
      if (!drew) drawBinx(g);
      drawParticles(ctx, S.parts);
      drawTexts(ctx, S.texts, dtLast, g.W < 640 ? 22 : 28);
      ctx.restore();
      // warm late-afternoon light and a soft lens vignette
      const lg = ctx.createLinearGradient(0, 0, g.W, g.H); lg.addColorStop(0, "rgba(255,214,150,.10)"); lg.addColorStop(1, "rgba(0,40,60,.08)");
      ctx.fillStyle = lg; ctx.fillRect(0, 0, g.W, g.H);
      const vg = ctx.createRadialGradient(g.W / 2, g.H * 0.55, Math.min(g.W, g.H) * 0.35, g.W / 2, g.H * 0.55, Math.max(g.W, g.H) * 0.8);
      vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,20,15,.32)"); ctx.fillStyle = vg; ctx.fillRect(0, 0, g.W, g.H);
      ctx.restore();
      if (S.flash > 0) { ctx.fillStyle = `rgba(120,215,245,${S.flash})`; ctx.fillRect(0, 0, g.W, g.H); }
      drawHUD(g);
    }

    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; dtLast = running && !paused ? dt : 0;
      if (running && !paused) update(dt); else if (S.over) stepParticles(S.parts, dt);
      draw();
      if (running || (S.over && S.parts.length)) raf = requestAnimationFrame(loop);
    }
    const idle = () => { if (!running) draw(); };
    st.fit(); [IMG.body, IMG.legL, IMG.legR, IMG.tail].forEach((i) => i.addEventListener("load", idle)); setTimeout(idle, 300);
    return {
      pause() { if (running && !paused) togglePause(); },
      redraw: idle,
      debug: { get S() { return S; }, start, gameOver, move, jump },
    };
  }

  // ===================================================================
  // PIPE PANIC: turn the copper pipes to connect the faucet to the pool
  // before the pressure gauge runs out.
  // ===================================================================
  function PipePanic() {
    const ov = overlay("pipes");
    const st = Stage("pipes", (w) => (w < 640 ? Math.round(w * 1.12) : Math.round(Math.min(w * 0.66, 620))), () => { cache = {}; draw(); });
    const { canvas, ctx } = st;
    const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
    const BASE = { straight: [0, 2], elbow: [0, 1] };
    let L = null, level = store.get("tw_pp_level", 1), best = store.get("tw_pp_best", 0), raf = 0, last = 0, active = false;
    let cursor = { r: 0, c: 0, show: false }, parts = [], cache = {};
    setBest("pipes", best);
    const conns = (cell) => BASE[cell.type].map((d) => (d + cell.rot) % 4);

    // ---------- textures ----------
    const TXP = (() => {
      const mk = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
      const speck = (x, w, h, n, a, b) => { for (let i = 0; i < n; i++) { x.fillStyle = Math.random() < 0.5 ? a : b; x.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.6, 1 + Math.random() * 1.6); } };
      // stucco wall
      const [Wl, w] = mk(256, 256);
      w.fillStyle = "#ece2d0"; w.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 2600; i++) { w.fillStyle = `rgba(${Math.random() < 0.5 ? "120,100,70" : "255,255,255"},${Math.random() * 0.08})`; w.beginPath(); w.arc(Math.random() * 256, Math.random() * 256, Math.random() * 3 + 0.5, 0, 7); w.fill(); }
      speck(w, 256, 256, 5000, "rgba(90,70,40,.08)", "rgba(255,255,255,.12)");
      // pool water
      const [Wt, t] = mk(256, 256);
      const g = t.createLinearGradient(0, 0, 256, 256); g.addColorStop(0, "#1a9fbf"); g.addColorStop(0.5, "#27b6d1"); g.addColorStop(1, "#1592b2");
      t.fillStyle = g; t.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 60; i++) {
        const x = Math.random() * 256, y = Math.random() * 256, r = 8 + Math.random() * 22;
        t.strokeStyle = `rgba(215,250,255,${0.15 + Math.random() * 0.25})`; t.lineWidth = 1.4 + Math.random() * 2;
        for (const ox of [-256, 0, 256]) for (const oy of [-256, 0, 256]) {
          t.beginPath(); for (let a = 0; a <= 6.3; a += 0.7) { const rr = r * (0.7 + 0.5 * Math.sin(a * 3 + i)); const px = x + ox + Math.cos(a) * rr, py = y + oy + Math.sin(a) * rr * 0.8; a ? t.lineTo(px, py) : t.moveTo(px, py); } t.closePath(); t.stroke();
        }
      }
      return { wall: ctx.createPattern(Wl, "repeat"), water: ctx.createPattern(Wt, "repeat") };
    })();

    // a travertine paver for each board square, drawn once per size
    function paver(c, seed) {
      const key = "pv" + c + "_" + seed; if (cache[key]) return cache[key];
      const cv = document.createElement("canvas"), d = Math.ceil(c * st.dpr); cv.width = cv.height = d; const x = cv.getContext("2d");
      const tones = ["#e6d6b8", "#dcc8a6", "#e9dcc2", "#d9c3a0"];
      const g = x.createLinearGradient(0, 0, d, d); g.addColorStop(0, "#f3e8d4"); g.addColorStop(0.5, tones[seed % 4]); g.addColorStop(1, "#c9b28c");
      x.fillStyle = g; x.fillRect(0, 0, d, d);
      let r = seed * 9301 + 49297; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
      for (let i = 0; i < d * 6; i++) { x.fillStyle = rnd() < 0.5 ? "rgba(110,85,50,.12)" : "rgba(255,255,255,.18)"; x.fillRect(rnd() * d, rnd() * d, 1 + rnd() * 2, 1 + rnd() * 2); }
      for (let i = 0; i < 3; i++) { x.strokeStyle = "rgba(130,100,60,.15)"; x.lineWidth = 1 + rnd() * 2; x.beginPath(); const sx = rnd() * d, sy = rnd() * d; x.moveTo(sx, sy); x.quadraticCurveTo(sx + d * 0.2, sy + d * 0.1, sx + d * (rnd() - 0.3), sy + d * 0.4); x.stroke(); }
      x.fillStyle = "rgba(255,255,255,.35)"; x.fillRect(0, 0, d, d * 0.03); x.fillRect(0, 0, d * 0.03, d);
      x.fillStyle = "rgba(70,50,25,.25)"; x.fillRect(0, d * 0.97, d, d * 0.03); x.fillRect(d * 0.97, 0, d * 0.03, d);
      return (cache[key] = cv);
    }
    // pipe path from one edge to another, in a cell of size s centered on 0,0 (true quarter-circle bends)
    function pipePath(c, s, a, b) {
      const mid = (d) => [DX[d] * s / 2, DY[d] * s / 2];
      const p = mid(a), q = mid(b);
      c.beginPath(); c.moveTo(p[0], p[1]);
      if ((a + 2) % 4 === b) { c.lineTo(q[0], q[1]); return; }
      const cx = (DX[a] + DX[b]) * s / 2, cy = (DY[a] + DY[b]) * s / 2; // the shared corner
      const ang = (x, y) => Math.atan2(y - cy, x - cx);
      const a0 = ang(p[0], p[1]), a1 = ang(q[0], q[1]);
      let diff = a1 - a0; while (diff > Math.PI) diff -= 2 * Math.PI; while (diff < -Math.PI) diff += 2 * Math.PI;
      c.arc(cx, cy, s / 2, a0, a1, diff < 0);
    }
    // a copper pipe piece, shaded like a round tube, cached per size and type
    function pipeSprite(type, s) {
      const key = type + s; if (cache[key]) return cache[key];
      const d = Math.ceil(s * st.dpr), cv = document.createElement("canvas"); cv.width = cv.height = d;
      const x = cv.getContext("2d"); x.scale(st.dpr, st.dpr); x.translate(s / 2, s / 2);
      const [a, b] = BASE[type];
      x.lineCap = "butt";
      // soft contact shadow on the pavers
      x.save(); x.translate(s * 0.03, s * 0.05); x.filter = `blur(${Math.max(1, s * 0.03)}px)`; pipePath(x, s, a, b); x.lineWidth = s * 0.3; x.strokeStyle = "rgba(40,25,10,.45)"; x.stroke(); x.restore();
      // tube shading: dark rim to bright center
      [[0.3, "#4a2309"], [0.27, "#7a3a14"], [0.235, "#a6561f"], [0.195, "#c56f33"], [0.15, "#dc8a4c"], [0.1, "#eba26a"]].forEach(([w, col]) => { pipePath(x, s, a, b); x.lineWidth = s * w; x.strokeStyle = col; x.stroke(); });
      // specular highlight along the upper side of the tube
      x.save(); x.translate(-s * 0.035, -s * 0.045); pipePath(x, s, a, b); x.lineWidth = s * 0.045; x.strokeStyle = "rgba(255,226,196,.85)"; x.stroke(); x.restore();
      x.save(); x.translate(s * 0.045, s * 0.05); pipePath(x, s, a, b); x.lineWidth = s * 0.03; x.strokeStyle = "rgba(60,25,5,.35)"; x.stroke(); x.restore();
      // press fittings at both ends
      [a, b].forEach((dd) => {
        x.save(); x.rotate(dd * Math.PI / 2);
        const fw = s * 0.4, fh = s * 0.13, fy = -s / 2;
        const fg = x.createLinearGradient(-fw / 2, 0, fw / 2, 0);
        fg.addColorStop(0, "#5a2a0c"); fg.addColorStop(0.25, "#b5652c"); fg.addColorStop(0.45, "#f2b47f"); fg.addColorStop(0.6, "#c8743a"); fg.addColorStop(1, "#5a2a0c");
        x.fillStyle = fg; x.fillRect(-fw / 2, fy, fw, fh);
        x.fillStyle = "rgba(0,0,0,.25)"; x.fillRect(-fw / 2, fy + fh - s * 0.02, fw, s * 0.02);
        x.fillStyle = "rgba(255,240,220,.5)"; x.fillRect(-fw / 2, fy + s * 0.025, fw, s * 0.012);
        x.restore();
      });
      return (cache[key] = cv);
    }

    // ---------- puzzle ----------
    function generate(lv) {
      const n = Math.min(4 + Math.ceil(lv / 2), 8);
      for (let tries = 0; tries < 200; tries++) {
        const sr = ri(0, n - 1), er = ri(0, n - 1), seen = new Set(), path = [], key = (r, c) => r * n + c;
        const dfs = (r, c) => {
          path.push([r, c]); seen.add(key(r, c));
          if (c === n - 1 && r === er && path.length >= n + Math.min(lv, 6)) return true;
          if (path.length > n * n * 0.7) { path.pop(); seen.delete(key(r, c)); return false; }
          const dirs = [0, 1, 2, 3].sort(() => Math.random() - 0.5).sort((a, b) => (b === 1) - (a === 1) + (Math.random() - 0.5) * 1.4);
          for (const d of dirs) { const nr = r + DY[d], nc = c + DX[d]; if (nr < 0 || nc < 0 || nr >= n || nc >= n || seen.has(key(nr, nc))) continue; if (dfs(nr, nc)) return true; }
          path.pop(); seen.delete(key(r, c)); return false;
        };
        if (!dfs(sr, 0)) continue;
        const grid = [];
        for (let r = 0; r < n; r++) { grid.push([]); for (let c = 0; c < n; c++) grid[r].push({ type: Math.random() < 0.6 ? "elbow" : "straight", rot: ri(0, 3), ang: 0, onPath: false, seed: ri(0, 50) }); }
        path.forEach(([r, c], i) => {
          const inD = i === 0 ? 3 : dirTo(path[i], path[i - 1]), outD = i === path.length - 1 ? 1 : dirTo(path[i], path[i + 1]);
          const cell = grid[r][c]; cell.type = (inD + 2) % 4 === outD ? "straight" : "elbow"; cell.onPath = true;
          for (let k = 0; k < 4; k++) { cell.rot = k; const cs = conns(cell); if (cs.includes(inD) && cs.includes(outD)) break; }
          cell.sol = cell.rot;
        });
        let changed = 0;
        grid.flat().forEach((cell) => { cell.rot = ri(0, 3); cell.ang = cell.rot * Math.PI / 2; });
        path.forEach(([r, c]) => { const cell = grid[r][c]; const same = cell.type === "straight" ? cell.rot % 2 === cell.sol % 2 : cell.rot === cell.sol; if (!same) changed++; });
        if (changed < Math.ceil(path.length * 0.6)) continue;
        const time = Math.max(22, 50 - lv * 2.5);
        return { n, grid, sr, er, time, timeLeft: time, moves: 0, leaks: 0, state: "play", flow: null, poolFill: 0, valveAng: 0 };
      }
    }
    function dirTo(a, b) { for (let d = 0; d < 4; d++) if (a[0] + DY[d] === b[0] && a[1] + DX[d] === b[1]) return d; return -1; }
    function trace() {
      const { n, grid, sr, er } = L, chain = [];
      let r = sr, c = 0, inD = 3;
      for (let k = 0; k < n * n + 2; k++) {
        if (r < 0 || c < 0 || r >= n || c >= n) return { chain, end: "out" };
        const cell = grid[r][c], cs = conns(cell);
        if (!cs.includes(inD)) return { chain, end: "gap" };
        const outD = cs.find((d) => d !== inD);
        chain.push({ r, c, inD, outD });
        if (c === n - 1 && r === er && outD === 1) return { chain, end: "pool" };
        r += DY[outD]; c += DX[outD]; inD = (outD + 2) % 4;
      }
      return { chain, end: "gap" };
    }
    function layout() {
      const W = st.W, H = st.H, n = L ? L.n : 5, top = W < 640 ? 124 : 92;
      const cell = Math.floor(Math.min((W - 24) / (n + 2.6), (H - top - 18) / n));
      const gw = cell * n, x0 = Math.round((W - gw) / 2 + cell * 0.1), y0 = Math.round(top + (H - top - 18 - gw) / 2);
      return { W, H, cell, x0, y0, n, top };
    }

    function newLevel() {
      L = generate(level); parts = [];
      cursor = { r: L.sr, c: 0, show: cursor.show };
      active = true; ov.hide(); last = performance.now();
      say(`Level ${level}. Connect the faucet to the pool before the pressure runs out!`, "wrench");
      cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
      canvas.focus({ preventScroll: true });
    }
    ov.onGo(() => {
      if (!L || L.state === "won") newLevel();
      else { L.state = "play"; L.timeLeft = Math.max(L.timeLeft, 15); ov.hide(); kick(); canvas.focus({ preventScroll: true }); }
    });
    function kick() { if (!active) { active = true; last = performance.now(); raf = requestAnimationFrame(loop); } }
    function rotate(r, c, dir = 1) {
      if (!L || L.state !== "play") return;
      const cell = L.grid[r][c]; cell.rot = (cell.rot + dir + 4) % 4; L.moves++; Sound.click(); kick();
    }
    function openValve() {
      if (!L || L.state !== "play") return;
      L.state = "flow"; L.flow = { res: trace(), p: 0 }; Sound.flow(); kick();
      say("Valve’s open! Fingers crossed… I mean, paws.", "clipboard");
    }
    st.wrap.querySelector('[data-act="valve"]').addEventListener("click", () => { Sound.unlock(); openValve(); canvas.focus({ preventScroll: true }); });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointerdown", (e) => {
      Sound.unlock(); if (!L) return;
      const rect = canvas.getBoundingClientRect(), g = layout();
      const c = Math.floor((e.clientX - rect.left - g.x0) / g.cell), r = Math.floor((e.clientY - rect.top - g.y0) / g.cell);
      if (r >= 0 && c >= 0 && r < g.n && c < g.n) { cursor.r = r; cursor.c = c; cursor.show = false; rotate(r, c, e.button === 2 ? -1 : 1); }
    });
    canvas.addEventListener("keydown", (e) => {
      if (!L) return;
      const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key];
      if (mv) { cursor.show = true; cursor.r = clamp(cursor.r + mv[0], 0, L.n - 1); cursor.c = clamp(cursor.c + mv[1], 0, L.n - 1); e.preventDefault(); kick(); }
      else if (e.key === " " || e.key === "Enter") { cursor.show = true; rotate(cursor.r, cursor.c, e.shiftKey ? -1 : 1); e.preventDefault(); }
      else if (e.key === "v" || e.key === "V") { openValve(); e.preventDefault(); }
    });

    function finishFlow() {
      const res = L.flow.res, g = layout();
      if (res.end === "pool") {
        L.state = "won"; Sound.win();
        const stars = L.leaks === 0 ? (L.timeLeft >= L.time * 0.4 ? 3 : 2) : 1;
        const pts = Math.max(0, 100 + Math.round(L.timeLeft * 6) + stars * 50 - L.leaks * 40);
        const run = store.get("tw_pp_total", 0) + pts; store.set("tw_pp_total", run);
        const nb = run > best; if (nb) { best = run; store.set("tw_pp_best", best); setBest("pipes", best); }
        for (let i = 0; i < 70; i++) parts.push({ x: rand(0, g.W), y: -10, vx: rand(-60, 60), vy: rand(50, 220), r: rand(3, 6), c: pick(["#11a6ab", "#ffc99b", "#ffd84a", "#ffffff", "#0b3728"]), life: rand(1.2, 2.2), max: 2.2, g: 160 });
        say(pick(["Pool’s filling! Cannonball time!", "That’s a Head of Splash Quality approved job.", "Smooth flow. Eric would be proud."]), "shaka");
        level++; store.set("tw_pp_level", level);
        setTimeout(() => ov.show("Pool filled!", `${"★".repeat(stars)}${"☆".repeat(3 - stars)}<small>+${pts} points · ${L.moves} turns · ${Math.ceil(L.timeLeft)}s left</small><small>Total: ${run.toLocaleString()}${nb ? " · new best!" : ""}</small>${reward("pipes", level - 1)}`, `Level ${level}`), 1300);
      } else {
        L.state = "leak"; L.leaks++; Sound.splash();
        const lastK = res.chain[res.chain.length - 1];
        let px, py, d;
        if (lastK) { d = lastK.outD; px = g.x0 + (lastK.c + 0.5 + DX[d] * 0.5) * g.cell; py = g.y0 + (lastK.r + 0.5 + DY[d] * 0.5) * g.cell; }
        else { d = 1; px = g.x0; py = g.y0 + (L.sr + 0.5) * g.cell; }
        L.leakAt = { x: px, y: py, d, t: 1.4 };
        say("Leak! Water everywhere! Find the gap.", "arms");
        setTimeout(() => { L.flow = null; L.state = "pause"; ov.show("Leak!", `The water found a gap.<small>Turn the pipes to close it, then open the valve again.</small>`, "Back to work"); }, 1500);
      }
    }
    function update(dt) {
      for (const row of L.grid) for (const cell of row) {
        const target = cell.rot * Math.PI / 2;
        while (target - cell.ang > Math.PI) cell.ang += Math.PI * 2;
        while (cell.ang - target > Math.PI) cell.ang -= Math.PI * 2;
        cell.ang = lerp(cell.ang, target, 1 - Math.pow(0.00001, dt));
      }
      if (L.state === "play") {
        const prev = Math.ceil(L.timeLeft); L.timeLeft = Math.max(0, L.timeLeft - dt);
        if (Math.ceil(L.timeLeft) !== prev && L.timeLeft <= 5) Sound.tick();
        if (L.timeLeft <= 0) openValve();
      } else if (L.state === "flow") {
        L.valveAng += dt * 6; L.flow.p += dt / 0.13;
        if (L.flow.p >= L.flow.res.chain.length + 0.01) finishFlow();
      } else if (L.state === "won") L.poolFill = Math.min(1, L.poolFill + dt * 0.9);
      if (L.leakAt && L.leakAt.t > 0) {
        L.leakAt.t -= dt; const { x, y, d } = L.leakAt;
        for (let i = 0; i < 5; i++) parts.push({ x, y, vx: DX[d] * rand(120, 320) + rand(-90, 90), vy: DY[d] * rand(120, 320) + rand(-260, -40), r: rand(1.5, 4.5), c: Math.random() < 0.5 ? "#6fd3f0" : "#e6fbff", life: rand(0.5, 1), max: 1, g: 700 });
      }
      stepParticles(parts, dt);
    }

    // ---------- drawing ----------
    function drawGauge(x, y, r, frac) {
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      g.addColorStop(0, "#f6f8f9"); g.addColorStop(1, "#c9d1d5");
      ctx.fillStyle = "#6f7c83"; ctx.beginPath(); ctx.arc(x, y, r * 1.12, 0, 7); ctx.fill();
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
      const a0 = Math.PI * 0.8, a1 = Math.PI * 2.2;
      ctx.lineWidth = r * 0.14; ctx.lineCap = "butt";
      [["#e5533d", 0, 0.25], ["#f4c430", 0.25, 0.5], ["#11a6ab", 0.5, 1]].forEach(([c, f0, f1]) => { ctx.strokeStyle = c; ctx.beginPath(); ctx.arc(x, y, r * 0.78, a0 + (a1 - a0) * f0, a0 + (a1 - a0) * f1); ctx.stroke(); });
      ctx.strokeStyle = "#33403a"; ctx.lineWidth = 1.5;
      for (let i = 0; i <= 10; i++) { const a = a0 + (a1 - a0) * i / 10; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r * 0.58, y + Math.sin(a) * r * 0.58); ctx.lineTo(x + Math.cos(a) * r * 0.68, y + Math.sin(a) * r * 0.68); ctx.stroke(); }
      const a = a0 + (a1 - a0) * frac;
      ctx.strokeStyle = "#c0392b"; ctx.lineWidth = r * 0.07; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7); ctx.stroke();
      ctx.fillStyle = "#33403a"; ctx.beginPath(); ctx.arc(x, y, r * 0.1, 0, 7); ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.beginPath(); ctx.ellipse(x - r * 0.25, y - r * 0.4, r * 0.5, r * 0.2, -0.4, 0, 7); ctx.fill();
    }
    function drawFaucet(x, y, s, flowing) {
      // brass hose bib on the wall, with a copper stub running into the board
      ctx.save(); ctx.translate(x, y);
      const flange = ctx.createRadialGradient(-s * 0.05, -s * 0.05, s * 0.02, 0, 0, s * 0.32);
      flange.addColorStop(0, "#fff0b8"); flange.addColorStop(0.5, "#c9a03a"); flange.addColorStop(1, "#6b4e12");
      ctx.fillStyle = flange; ctx.beginPath(); ctx.arc(-s * 0.55, 0, s * 0.3, 0, 7); ctx.fill();
      const body = ctx.createLinearGradient(0, -s * 0.18, 0, s * 0.18);
      body.addColorStop(0, "#7a5a16"); body.addColorStop(0.35, "#f3d98a"); body.addColorStop(0.6, "#c9a03a"); body.addColorStop(1, "#5e430d");
      ctx.fillStyle = body; rrect(ctx, -s * 0.55, -s * 0.16, s * 0.6, s * 0.32, s * 0.08); ctx.fill();
      ctx.fillRect(-s * 0.2, -s * 0.34, s * 0.14, s * 0.22);
      ctx.save(); ctx.translate(-s * 0.13, -s * 0.38); ctx.rotate(L ? L.valveAng : 0);
      ctx.fillStyle = "#c0392b"; ctx.strokeStyle = "#7a1a10"; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) { ctx.rotate(Math.PI / 2); rrect(ctx, -s * 0.05, -s * 0.24, s * 0.1, s * 0.24, s * 0.04); ctx.fill(); ctx.stroke(); }
      ctx.beginPath(); ctx.arc(0, 0, s * 0.06, 0, 7); ctx.fillStyle = "#9a2a1c"; ctx.fill();
      ctx.restore();
      if (flowing) { ctx.fillStyle = "rgba(160,225,245,.8)"; ctx.fillRect(0, -s * 0.06, s * 0.1, s * 0.12); }
      ctx.restore();
    }
    function drawPool(x, y, w, h, fill) {
      ctx.save();
      ctx.fillStyle = "rgba(0,0,0,.25)"; rrect(ctx, x + 4, y + 6, w, h, h * 0.18); ctx.fill();
      const cop = ctx.createLinearGradient(x, y, x + w, y + h); cop.addColorStop(0, "#f6ecda"); cop.addColorStop(1, "#d8c6a6");
      ctx.fillStyle = cop; rrect(ctx, x, y, w, h, h * 0.18); ctx.fill();
      const ix = x + w * 0.12, iy = y + h * 0.1, iw = w * 0.76, ih = h * 0.8;
      ctx.fillStyle = "#1e5f86"; rrect(ctx, ix, iy, iw, ih, h * 0.08); ctx.fill();
      ctx.fillStyle = "#2a7aa8"; for (let i = 0; i < 12; i++) ctx.fillRect(ix + (iw / 12) * i + 1, iy + 1, iw / 12 - 2, ih * 0.06);
      const wh = ih * (0.15 + fill * 0.8);
      ctx.save(); rrect(ctx, ix, iy, iw, ih, h * 0.08); ctx.clip();
      setPatT(TXP.water, 0.6, 0.6, performance.now() / 60, performance.now() / 90);
      ctx.fillStyle = TXP.water; ctx.fillRect(ix, iy + ih - wh, iw, wh);
      ctx.fillStyle = "rgba(255,255,255,.35)"; ctx.fillRect(ix, iy + ih - wh, iw, 2);
      ctx.restore();
      ctx.restore();
    }
    const setPatT = (p, sx, sy, tx, ty) => { try { if (p.setTransform) p.setTransform(new DOMMatrix([sx, 0, 0, sy, tx, ty])); } catch {} };

    function draw() {
      const W = st.W, H = st.H;
      ctx.fillStyle = TXP.wall; setPatT(TXP.wall, 1, 1, 0, 0); ctx.fillRect(0, 0, W, H);
      const lg = ctx.createLinearGradient(0, 0, 0, H); lg.addColorStop(0, "rgba(255,240,210,.25)"); lg.addColorStop(1, "rgba(60,40,20,.18)");
      ctx.fillStyle = lg; ctx.fillRect(0, 0, W, H);
      if (!L) return;
      const g = layout(), { cell, x0, y0, n } = g;
      // HUD: real pressure gauge + level plate
      const gr = Math.min(32, g.top * 0.36);
      drawGauge(18 + gr, 12 + gr, gr, L.timeLeft / L.time);
      const small = W < 640, px = small ? 14 : 30 + gr * 2, pyy = small ? 18 + gr * 2 + 6 : 14, pw = small ? W - 28 : Math.min(W - gr * 2 - 190, 360);
      ctx.fillStyle = "rgba(11,55,40,.88)"; rrect(ctx, px, pyy, pw, small ? 36 : 44, 12); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.textAlign = "left"; ctx.textBaseline = "middle";
      ctx.font = `italic 800 ${small ? 16 : 19}px ${DISPLAY}`;
      ctx.fillText(`LEVEL ${level} · ${Math.ceil(L.timeLeft)}S PRESSURE · ${L.moves} TURNS`, px + 12, pyy + (small ? 19 : 23));
      // board: raised paver deck with a shadow
      ctx.fillStyle = "rgba(40,25,10,.35)"; rrect(ctx, x0 - 6, y0 - 2, cell * n + 12, cell * n + 12, 14); ctx.fill();
      ctx.fillStyle = "#8f7a5c"; rrect(ctx, x0 - 6, y0 - 6, cell * n + 12, cell * n + 12, 14); ctx.fill();
      const tr = trace(), wet = new Set(tr.chain.map((k) => k.r * n + k.c));
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const x = x0 + c * cell, y = y0 + r * cell, cl = L.grid[r][c];
        ctx.drawImage(paver(Math.round(cell), cl.seed), x + 1.5, y + 1.5, cell - 3, cell - 3);
        if (wet.has(r * n + c) && L.state === "play") { ctx.fillStyle = "rgba(17,166,171,.14)"; ctx.fillRect(x + 1.5, y + 1.5, cell - 3, cell - 3); }
        ctx.save(); ctx.translate(x + cell / 2, y + cell / 2); ctx.rotate(cl.ang);
        ctx.drawImage(pipeSprite(cl.type, Math.round(cell)), -cell / 2, -cell / 2, cell, cell); ctx.restore();
      }
      // water running inside the pipes
      const drawWater = (k, part) => {
        const cx = x0 + (k.c + 0.5) * cell, cy = y0 + (k.r + 0.5) * cell;
        ctx.save(); ctx.translate(cx, cy); ctx.lineCap = "round";
        ctx.setLineDash([cell * 1.6 * part, cell * 3]);
        pipePath(ctx, cell, k.inD, k.outD); ctx.lineWidth = cell * 0.11; ctx.strokeStyle = "rgba(40,190,220,.9)"; ctx.stroke();
        if (part >= 1) { ctx.setLineDash([cell * 0.06, cell * 0.14]); ctx.lineDashOffset = -performance.now() / 18; pipePath(ctx, cell, k.inD, k.outD); ctx.lineWidth = cell * 0.04; ctx.strokeStyle = "rgba(255,255,255,.8)"; ctx.stroke(); }
        ctx.restore();
      };
      if (L.flow) { const { chain } = L.flow.res, p = L.flow.p; for (let i = 0; i < chain.length && i < p; i++) drawWater(chain[i], clamp(p - i, 0, 1)); }
      if (L.state === "won") trace().chain.forEach((k) => drawWater(k, 1));
      if (cursor.show && L.state === "play") { ctx.strokeStyle = "#11a6ab"; ctx.lineWidth = 4; rrect(ctx, x0 + cursor.c * cell + 3, y0 + cursor.r * cell + 3, cell - 6, cell - 6, cell * 0.12); ctx.stroke(); }
      // faucet and pool
      const fy = y0 + (L.sr + 0.5) * cell;
      ctx.fillStyle = copperGrad(ctx, 0, fy - cell * 0.1, 0, fy + cell * 0.1); ctx.fillRect(x0 - cell * 0.5, fy - cell * 0.1, cell * 0.5, cell * 0.2);
      drawFaucet(x0 - cell * 0.55, fy, cell, L.state === "flow" || L.state === "won");
      const py = y0 + (L.er + 0.5) * cell;
      ctx.fillStyle = copperGrad(ctx, 0, py - cell * 0.1, 0, py + cell * 0.1); ctx.fillRect(x0 + n * cell, py - cell * 0.1, cell * 0.25, cell * 0.2);
      drawPool(x0 + n * cell + cell * 0.18, py - cell * 0.75, cell * 1.15, cell * 1.5, L.state === "won" ? L.poolFill : 0);
      drawParticles(ctx, parts);
    }
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (L && (!ov.open || L.state === "won")) update(dt);
      draw();
      const busy = L && (L.state === "play" || L.state === "flow" || L.state === "leak" || (L.state === "won" && (parts.length || L.poolFill < 1)));
      if (busy) raf = requestAnimationFrame(loop); else active = false;
    }
    st.fit(); draw();
    return {
      pause() { if (L && L.state === "play") { L.state = "pause"; ov.show("Paused", "Pressure’s holding.", "Back to work"); } },
      redraw: draw,
      debug: { get L() { return L; }, solve() { L.grid.flat().forEach((c) => { if (c.onPath) c.rot = c.sol; }); }, openValve, newLevel },
    };
  }

  // ---------------- tabs ----------------
  const games = { dash: PipelineDash(), pipes: PipePanic() };
  const tabs = [...document.querySelectorAll('.game-tabs [role="tab"]')];
  const lines = {
    dash: ["Pipeline Dash! Jump the leaks, slide under the sprays.", "shaka"],
    pipes: ["Pipe Panic! Hook the faucet up to the pool.", "wrench"],
  };
  function select(tab) {
    tabs.forEach((t) => {
      const on = t === tab, id = t.id.replace("tab-", "");
      t.setAttribute("aria-selected", on); t.tabIndex = on ? 0 : -1;
      $("#panel-" + id).hidden = !on;
      if (!on) games[id].pause();
    });
    const id = tab.id.replace("tab-", "");
    say(...lines[id]);
    requestAnimationFrame(() => games[id].redraw());
    try { history.replaceState(null, "", "#" + id); } catch {}
  }
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t));
    t.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { const n = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); select(n); }
    });
  });
  const hash = location.hash.replace("#", "");
  if (games[hash]) select($("#tab-" + hash));
  document.addEventListener("visibilitychange", () => { if (document.hidden) Object.values(games).forEach((g) => g.pause()); });
  if (document.fonts && document.fonts.load) document.fonts.load(`italic 800 20px ${DISPLAY}`).then(() => Object.values(games).forEach((g) => g.redraw()));
  if (DEBUG) window.__games = { dash: games.dash.debug, pipes: games.pipes.debug };
})();
