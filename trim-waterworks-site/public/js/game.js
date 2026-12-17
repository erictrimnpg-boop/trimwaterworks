// Binx's Game: Pipeline Dash, Pipe Panic, Leak Patrol. Plain JavaScript and <canvas>, no libraries.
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
    body: loadImg("/img/run/body.webp"), legL: loadImg("/img/run/legL.webp"), legR: loadImg("/img/run/legR.webp"), tail: loadImg("/img/run/tail.webp") };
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
  // Pipeline Dash and Leak Patrol go by score; Pipe Panic by levels cleared.
  const TIERS = { dash: [[750, 3], [1500, 5], [3000, 10]], pipes: [[3, 3], [6, 5], [10, 10]], leaks: [[300, 3], [600, 5], [1200, 10]] };
  const UNIT = { dash: "points", pipes: "levels cleared", leaks: "points" };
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
  // 1) PIPELINE DASH: three-lane runner
  // ===================================================================
  function PipelineDash() {
    const ov = overlay("dash");
    const st = Stage("dash", (w) => (w < 640 ? Math.round(w * 1.4) : Math.round(Math.min(w * 0.62, 660))));
    const { canvas, ctx } = st;
    const F = 5.2, ZMAX = 75, PZ = 1.6;
    let S = null, running = false, paused = false, raf = 0, last = 0;
    let best = store.get("tw_dash_best", 0); setBest("dash", best);

    function reset() {
      S = { t: 0, lane: 0, x: 0, y: 0, vy: 0, slide: 0, speed: 14, dist: 0, pts: 0, copper: 0, pvc: 0, gold: 0,
        hearts: 3, inv: 0, shield: 0, objs: [], parts: [], texts: [], spawnZ: 26, shake: 0, flash: 0, scroll: 0, dustT: 0, over: false, said: 0 };
    }
    reset();

    // geometry
    const G = () => {
      const W = st.W, H = st.H;
      const hy = H * (W < 640 ? 0.33 : 0.36), gy = H * 1.02;
      const roadW = Math.min(W * 0.98, H * 1.1);
      return { W, H, hy, gy, cx: W / 2, laneW: roadW / 3 };
    };
    const sOf = (z) => F / (F + Math.max(z, -F * 0.6));
    const yOf = (g, z) => g.hy + (g.gy - g.hy) * sOf(z);
    // the path winds left and right: CUR is the bend (-1..1) at a distance along the run
    const CUR = (w) => { const r = clamp((w - 90) / 140, 0, 1); return r * clamp(1.45 * Math.sin(w / 75 + 0.7 * Math.sin(w / 33)), -1, 1); };
    const ox = (g, z) => { const t = 1 - sOf(z); return CUR(S.scroll + Math.max(z, 0) * 0.7) * t * t * g.W * 0.8; };
    const cxz = (g, z) => g.cx + ox(g, z);
    const xOf = (g, lane, z) => cxz(g, z) + lane * g.laneW * sOf(z);
    const PH = (g) => g.laneW * sOf(PZ) * 1.32; // Binx's height on screen

    // spawning
    function row(z) {
      const r = Math.random(), lanes = [-1, 0, 1];
      const coinLine = (lane, z0, n = 5, arc = false) => {
        const type = Math.random() < 0.6 ? "copper" : "pvc";
        for (let i = 0; i < n; i++) S.objs.push({ type, lane, z: z0 + i * 1.7, h: arc ? Math.sin((i / (n - 1)) * Math.PI) * 0.75 + 0.15 : 0.15, ph: Math.random() * 6 });
      };
      if (S.dist < 35) { coinLine(pick(lanes), z); return; }
      if (Math.random() < 0.035) S.objs.push({ type: "gold", lane: pick(lanes), z: z + 3, h: 0.3, ph: 0 });
      if (r < 0.34) {
        const ob = pick(["geyser", "spray", "heater", "geyser", "heater"]);
        const lane = pick(lanes);
        S.objs.push({ type: ob, lane, z, ph: Math.random() * 6 });
        const free = lanes.filter((l) => l !== lane);
        coinLine(pick(free), z - 3);
        if (ob === "geyser" && Math.random() < 0.5) coinLine(lane, z - 3.4, 5, true);
      } else if (r < 0.58) {
        const open = pick(lanes);
        lanes.filter((l) => l !== open).forEach((l) => S.objs.push({ type: Math.random() < 0.7 ? "heater" : pick(["geyser", "spray"]), lane: l, z, ph: Math.random() * 6 }));
        coinLine(open, z - 2);
      } else if (r < 0.78) {
        const ob = Math.random() < 0.5 ? "geyser" : "spray";
        lanes.forEach((l) => S.objs.push({ type: ob, lane: l, z, ph: Math.random() * 6 }));
        if (ob === "geyser") coinLine(0, z - 3.4, 5, true);
      } else {
        const lane = pick(lanes);
        coinLine(lane, z, 4);
        coinLine(clamp(lane + pick([-1, 1]), -1, 1), z + 7.5, 4);
      }
    }

    // input
    function move(d) { if (!running || paused) return; const nl = clamp(S.lane + d, -1, 1); if (nl !== S.lane) { S.lane = nl; Sound.click(); } }
    function jump() {
      if (!running || paused) return;
      if (S.y <= 0.001) { S.vy = 3.3; S.slide = 0; Sound.jump(); }
    }
    function slide() {
      if (!running || paused) return;
      if (S.y > 0.001) S.vy = -7; // slam down
      if (S.slide <= 0) Sound.slide();
      S.slide = 0.78;
    }
    canvas.addEventListener("keydown", key);
    window.addEventListener("keydown", (e) => { if (running && !paused && document.activeElement !== canvas && isActive()) key(e); });
    function key(e) {
      const k = e.key;
      if (["ArrowLeft", "a", "A"].includes(k)) { move(-1); e.preventDefault(); }
      else if (["ArrowRight", "d", "D"].includes(k)) { move(1); e.preventDefault(); }
      else if (["ArrowUp", "w", "W", " "].includes(k)) { jump(); e.preventDefault(); }
      else if (["ArrowDown", "s", "S"].includes(k)) { slide(); e.preventDefault(); }
      else if (["p", "P", "Escape"].includes(k) && running) { togglePause(); e.preventDefault(); }
    }
    let sx = 0, sy = 0, st0 = 0, swiped = false;
    canvas.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; st0 = performance.now(); swiped = false; canvas.focus({ preventScroll: true }); });
    canvas.addEventListener("pointermove", (e) => {
      if (swiped || !e.buttons && e.pointerType === "mouse") return;
      const dx = e.clientX - sx, dy = e.clientY - sy, th = 28;
      if (Math.abs(dx) > th || Math.abs(dy) > th) {
        swiped = true;
        if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? 1 : -1); else if (dy < 0) jump(); else slide();
      }
    });
    canvas.addEventListener("pointerup", () => { if (!swiped && performance.now() - st0 < 350) jump(); });

    function togglePause() {
      if (!running) return;
      paused = !paused;
      if (paused) { ov.show("Paused", `${Math.floor(score()).toLocaleString()} points so far`, "Keep running"); }
      else { ov.hide(); last = performance.now(); canvas.focus({ preventScroll: true }); }
    }
    st.wrap.querySelector('[data-act="pause"]').addEventListener("click", togglePause);

    const score = () => Math.floor(S.dist) + S.pts;

    function start() {
      reset(); running = true; paused = false; ov.hide();
      say("Let’s roll! Grab the copper, skip the splash.", "shaka");
      canvas.focus({ preventScroll: true });
      last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    }
    ov.onGo(() => { if (paused) togglePause(); else start(); });

    function hit(o) {
      if (S.shield > 0) { o.dead = true; burst(o, "#fff4b8", 18); Sound.gold(); return; }
      if (S.inv > 0) return;
      S.hearts--; S.inv = 1.7; S.shake = 0.45; S.flash = 0.35; Sound.hit();
      const g = G(); splash(xOf(g, S.x, PZ), yOf(g, PZ) - PH(g) * 0.5, 30);
      say(pick(["Splash! My fur!", "Whoa, that’s a lot of water!", "Note to self: jump."]), "arms");
      if (S.hearts <= 0) gameOver();
    }
    function splash(x, y, n) {
      for (let i = 0; i < n; i++) S.parts.push({ x, y, vx: rand(-260, 260), vy: rand(-420, -80), r: rand(2, 6), c: Math.random() < 0.5 ? "#7fe0ff" : "#e9fbff", life: rand(0.4, 0.9), max: 0.9 });
    }
    function burst(o, c, n) {
      const g = G(), x = xOf(g, o.lane, o.z), y = yOf(g, o.z) - PH(g) * 0.4;
      for (let i = 0; i < n; i++) { const a = rand(0, Math.PI * 2), v = rand(80, 260); S.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: rand(2, 4.5), c, life: rand(0.3, 0.7), max: 0.7, g: 200 }); }
    }

    function gameOver() {
      running = false; S.over = true; Sound.lose();
      const sc = score(), nb = sc > best;
      if (nb) { best = sc; store.set("tw_dash_best", best); setBest("dash", best); }
      say(nb ? "New record! Fish tacos on me. (I have none.)" : "Soaked! Shake it off and go again.", nb ? "shaka" : "wave");
      setTimeout(() => ov.show("Soaked!", `${sc.toLocaleString()} points<small>${Math.floor(S.dist)} m run · ${S.copper} copper · ${S.pvc} PVC${S.gold ? " · " + S.gold + " golden" : ""}</small>${nb ? '<span class="new">New best!</span>' : `<small>Best: ${best.toLocaleString()}</small>`}${reward("dash", sc)}`, "Run again"), 700);
    }

    function update(dt) {
      S.t += dt;
      S.speed = Math.min(34, S.speed + dt * 0.22);
      const dz = S.speed * dt;
      S.dist += dz * 0.6; S.scroll += dz;
      S.bg = (S.bg || 0) + CUR(S.scroll + 20) * dz * 1.6;
      S.phase = (S.phase || 0) + dt * (8 + S.speed * 0.3);
      S.x = lerp(S.x, S.lane, 1 - Math.pow(0.0005, dt));
      if (S.y > 0 || S.vy > 0) { S.vy -= 9.5 * dt; S.y = Math.max(0, S.y + S.vy * dt); if (S.y === 0) S.vy = 0; }
      S.slide = Math.max(0, S.slide - dt); S.inv = Math.max(0, S.inv - dt); S.shield = Math.max(0, S.shield - dt);
      S.shake = Math.max(0, S.shake - dt); S.flash = Math.max(0, S.flash - dt);
      for (const o of S.objs) o.z -= dz;
      S.spawnZ -= dz;
      while (S.spawnZ < ZMAX) { S.spawnZ += clamp(17 - S.speed * 0.2, 9.5, 15) + rand(0, 4); row(S.spawnZ); }
      const g = G();
      for (const o of S.objs) {
        if (o.dead || o.done) continue;
        const near = Math.abs(o.z - PZ), inLane = Math.abs(S.x - o.lane) < 0.45;
        if (o.type === "copper" || o.type === "pvc" || o.type === "gold") {
          if (near < 0.8 && inLane && (o.h < 0.45 ? S.y < 0.75 : S.y > 0.2)) {
            o.dead = true;
            const v = o.type === "copper" ? 10 : o.type === "pvc" ? 5 : 50;
            S.pts += v; S[o.type]++;
            const x = xOf(g, o.lane, o.z), y = yOf(g, o.z) - PH(g) * (0.3 + o.h * 0.5);
            floatText(S.texts, x, y, "+" + v, o.type === "gold" ? "#ffe066" : o.type === "copper" ? "#ffc99b" : "#ffffff");
            burst(o, o.type === "copper" ? "#ffb27a" : o.type === "pvc" ? "#ffffff" : "#ffe066", 10);
            if (o.type === "gold") { S.shield = 5; Sound.gold(); say("Golden valve! I’m splash-proof!", "shaka"); }
            else (o.type === "copper" ? Sound.coin : Sound.pvc)();
          }
        } else if (near < 0.42 && inLane) {
          o.done = true;
          if (o.type === "heater") hit(o);
          else if (o.type === "geyser" && S.y < 0.34) hit(o);
          else if (o.type === "spray" && S.slide <= 0) hit(o);
          else if (S.t - S.said > 6) { S.said = S.t; say(pick(["Nailed it!", "Too slick!", "Head of Splash Quality, coming through!", "Smooth like fresh PVC."]), "shaka"); }
        }
      }
      S.objs = S.objs.filter((o) => !o.dead && o.z > -3);
      // dust
      S.dustT -= dt;
      if (S.dustT <= 0 && S.y === 0) {
        S.dustT = 0.06;
        const x = xOf(g, S.x, PZ), y = yOf(g, PZ);
        S.parts.push({ x: x + rand(-10, 10), y: y - 4, vx: rand(-40, 40), vy: rand(-60, -20), r: rand(2, 5), c: "rgba(200,180,150,.8)", life: 0.4, max: 0.4, g: 60 });
      }
      stepParticles(S.parts, dt);
    }

    // ---------- drawing ----------
    function drawSky(g) {
      const { W, hy } = g;
      const sky = ctx.createLinearGradient(0, 0, 0, hy);
      sky.addColorStop(0, "#5ec2dc"); sky.addColorStop(0.6, "#a7e1ea"); sky.addColorStop(1, "#ffe3b8");
      ctx.fillStyle = sky; ctx.fillRect(0, 0, W, hy + 2);
      // sun
      const sx = ((W * 0.72 - S.x * 8 - (S.bg || 0) * 0.25) % (W * 1.4) + W * 1.4) % (W * 1.4) - W * 0.2, sy = hy * 0.42;
      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, hy * 0.5);
      sg.addColorStop(0, "rgba(255,250,220,1)"); sg.addColorStop(0.18, "rgba(255,236,170,.95)"); sg.addColorStop(1, "rgba(255,236,170,0)");
      ctx.fillStyle = sg; ctx.fillRect(0, 0, W, hy);
      // clouds
      ctx.fillStyle = "rgba(255,255,255,.85)";
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 0.31 + S.t * 0.006 * (i + 1)) % 1.3) * W * 1.1 - W * 0.1, cy = hy * (0.18 + (i % 2) * 0.16), r = hy * 0.07;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.arc(cx + r, cy - r * 0.4, r * 1.2, 0, 7); ctx.arc(cx + r * 2.1, cy, r * 0.9, 0, 7); ctx.fill();
      }
      // hills (Sonoma)
      const hill = (col, amp, off, par) => {
        ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, hy);
        for (let x = 0; x <= W; x += 12) ctx.lineTo(x, hy - amp * (0.55 + 0.45 * Math.sin((x - S.x * par + (S.bg || 0) * par / 30) / W * 6.3 + off) * Math.sin(((x + (S.bg || 0) * par / 30) / W) * 2.1 + off * 2)));
        ctx.lineTo(W, hy); ctx.fill();
      };
      hill("#8fbf8a", hy * 0.2, 1, 12); hill("#5f9b63", hy * 0.13, 2.4, 24);
      // vineyard rows hint
      ctx.strokeStyle = "rgba(40,90,50,.25)"; ctx.lineWidth = 1;
      for (let i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(0, hy - i * 3); ctx.lineTo(W, hy - i * 3 + 1); ctx.stroke(); }
    }

    function drawGround(g) {
      const { W, H, hy, laneW } = g;
      const lawn = ctx.createLinearGradient(0, hy, 0, H);
      lawn.addColorStop(0, "#6aa95f"); lawn.addColorStop(1, "#2f7a3d");
      ctx.fillStyle = lawn; ctx.fillRect(0, hy, W, H - hy);
      const quad = (xa, xb, y1, xc, xd, y2) => { ctx.beginPath(); ctx.moveTo(xa, y1); ctx.lineTo(xb, y1); ctx.lineTo(xd, y2); ctx.lineTo(xc, y2); ctx.fill(); };
      for (let z = ZMAX; z > -2; z -= 1) {
        const z2 = z - 1, y1 = yOf(g, z), y2 = yOf(g, z2), s1 = sOf(z), s2 = sOf(z2), c1 = cxz(g, z), c2 = cxz(g, z2);
        // lawn stripes for a sense of speed
        ctx.fillStyle = Math.floor((z + S.scroll) / 3) % 2 ? "rgba(255,255,255,.05)" : "rgba(0,0,0,.04)";
        ctx.fillRect(0, y1, W, y2 - y1 + 1);
        // pool on the left: water, then tile coping
        ctx.fillStyle = Math.floor((z + S.scroll) / 3) % 2 ? "#2bb8d0" : "#33c2d8";
        quad(c1 - laneW * 4.4 * s1, c1 - laneW * 1.62 * s1, y1, c2 - laneW * 4.4 * s2, c2 - laneW * 1.62 * s2, y2);
        ctx.fillStyle = "#f3ead8";
        quad(c1 - laneW * 1.62 * s1, c1 - laneW * 1.5 * s1, y1, c2 - laneW * 1.62 * s2, c2 - laneW * 1.5 * s2, y2);
        // path pavers
        ctx.fillStyle = Math.floor((z + S.scroll) / 2) % 2 ? "#eadfc9" : "#ddcdb0";
        quad(c1 - laneW * 1.5 * s1, c1 + laneW * 1.5 * s1, y1, c2 - laneW * 1.5 * s2, c2 + laneW * 1.5 * s2, y2);
        // lane grout
        ctx.fillStyle = "rgba(150,125,90,.3)";
        [-0.5, 0.5].forEach((l) => quad(c1 + (l * laneW - 1) * s1, c1 + (l * laneW + 1) * s1, y1, c2 + (l * laneW - 1) * s2, c2 + (l * laneW + 1) * s2, y2));
        // copper pipelines along both edges
        [-1.5, 1.5].forEach((edge) => {
          const w1 = laneW * 0.07 * s1, w2 = laneW * 0.07 * s2;
          const x1 = c1 + edge * laneW * s1 + Math.sign(edge) * w1, x2 = c2 + edge * laneW * s2 + Math.sign(edge) * w2;
          const ring = Math.floor(z + S.scroll) % 6 === 0;
          ctx.fillStyle = ring ? "#7a3b12" : "#c8743a";
          ctx.beginPath(); ctx.moveTo(x1 - w1, y1 - w1 * 2.6); ctx.lineTo(x1 + w1, y1 - w1 * 0.6); ctx.lineTo(x2 + w2, y2 - w2 * 0.6); ctx.lineTo(x2 - w2, y2 - w2 * 2.6); ctx.fill();
          ctx.fillStyle = ring ? "#a65a26" : "rgba(255,214,170,.9)";
          ctx.beginPath(); ctx.moveTo(x1 - w1 * 0.5, y1 - w1 * 2.2); ctx.lineTo(x1 + w1 * 0.1, y1 - w1 * 2.2); ctx.lineTo(x2 + w2 * 0.1, y2 - w2 * 2.2); ctx.lineTo(x2 - w2 * 0.5, y2 - w2 * 2.2); ctx.fill();
        });
      }
      // shimmer on the pool
      ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.lineWidth = 1.5;
      for (let i = 0; i < 10; i++) {
        const z = ((i * 7.7 - S.scroll * 0.6) % ZMAX + ZMAX) % ZMAX, y = yOf(g, z), s = sOf(z);
        const x = cxz(g, z) - laneW * (2.2 + (i % 3) * 0.6) * s;
        ctx.beginPath(); ctx.moveTo(x - 30 * s, y); ctx.quadraticCurveTo(x, y - 6 * s, x + 30 * s, y); ctx.stroke();
      }
      const hz = ctx.createLinearGradient(0, hy, 0, hy + (H - hy) * 0.18);
      hz.addColorStop(0, "rgba(255,227,184,.85)"); hz.addColorStop(1, "rgba(255,227,184,0)");
      ctx.fillStyle = hz; ctx.fillRect(0, hy, W, (H - hy) * 0.18);
    }

    function palm(g, side, z) {
      const s = sOf(z), x = cxz(g, z) + side * g.laneW * (side > 0 ? 2.1 : 4.6) * s, y = yOf(g, z), h = g.laneW * 2.2 * s;
      ctx.strokeStyle = "#8a6a45"; ctx.lineWidth = Math.max(1, 10 * s); ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + side * h * 0.15, y - h * 0.5, x + side * h * 0.05, y - h); ctx.stroke();
      ctx.strokeStyle = "#2f7d3f"; ctx.lineWidth = Math.max(1, 7 * s);
      const tx = x + side * h * 0.05, ty = y - h;
      for (let i = 0; i < 6; i++) {
        const a = -Math.PI / 2 + (i - 2.5) * 0.55 + Math.sin(S.t * 2 + i) * 0.04;
        ctx.beginPath(); ctx.moveTo(tx, ty);
        ctx.quadraticCurveTo(tx + Math.cos(a) * h * 0.35, ty + Math.sin(a) * h * 0.35 - h * 0.08, tx + Math.cos(a) * h * 0.5, ty + Math.sin(a) * h * 0.5 + h * 0.15);
        ctx.stroke();
      }
    }

    function drawObj(g, o) {
      const s = sOf(o.z), x = xOf(g, o.lane, o.z), y = yOf(g, o.z), u = g.laneW * s, ph = g.laneW * 1.32 * s;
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
          const dx = side * k * u * 0.4, dy = top + (k * k) * jh * 1.1;
          ctx.fillStyle = "rgba(200,245,255,.9)"; ctx.beginPath(); ctx.arc(x + dx, dy, Math.max(1, 3.5 * s), 0, 7); ctx.fill();
        }
      } else if (o.type === "spray") {
        const half = u * 0.48, top = y - ph * 0.98, bottom = y - ph * 0.58;
        ctx.fillStyle = "#5d6a70"; ctx.fillRect(x - half, top, u * 0.06, ph * 0.98); ctx.fillRect(x + half - u * 0.06, top, u * 0.06, ph * 0.98);
        ctx.fillStyle = copperGrad(ctx, 0, top - u * 0.07, 0, top + u * 0.07); ctx.fillRect(x - half - u * 0.05, top - u * 0.07, half * 2 + u * 0.1, u * 0.14);
        ctx.fillStyle = "#6e3410"; ctx.fillRect(x - u * 0.05, top - u * 0.09, u * 0.1, u * 0.18);
        const curtain = ctx.createLinearGradient(0, top, 0, bottom);
        curtain.addColorStop(0, "rgba(120,215,245,.85)"); curtain.addColorStop(1, "rgba(200,245,255,.25)");
        ctx.fillStyle = curtain;
        ctx.beginPath(); ctx.moveTo(x - u * 0.05, top + u * 0.05);
        for (let i = 0; i <= 8; i++) { const fx = x - half * 0.95 + (half * 1.9 * i) / 8; ctx.lineTo(fx, bottom + Math.sin(S.t * 18 + i * 1.3 + o.ph) * u * 0.04); }
        ctx.lineTo(x + u * 0.05, top + u * 0.05); ctx.fill();
        ctx.fillStyle = "rgba(220,250,255,.9)";
        for (let i = 0; i < 8; i++) { const k = (S.t * 2 + i / 8 + o.ph) % 1; ctx.beginPath(); ctx.arc(x - half * 0.9 + (i / 7) * half * 1.8, bottom + k * (y - bottom), Math.max(1, 3 * s), 0, 7); ctx.fill(); }
        ctx.fillStyle = "rgba(40,170,210,.35)"; ctx.beginPath(); ctx.ellipse(x, y, u * 0.5, u * 0.12, 0, 0, 7); ctx.fill();
      } else if (o.type === "heater") {
        const w = u * 0.62, h = ph * 1.18, left = x - w / 2, top = y - h;
        ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.beginPath(); ctx.ellipse(x, y, w * 0.62, u * 0.1, 0, 0, 7); ctx.fill();
        const body = ctx.createLinearGradient(left, 0, left + w, 0);
        body.addColorStop(0, "#8d9aa1"); body.addColorStop(0.35, "#f4f7f8"); body.addColorStop(0.6, "#dde3e6"); body.addColorStop(1, "#7d8a91");
        ctx.fillStyle = body; rrect(ctx, left, top + w * 0.12, w, h - w * 0.12, w * 0.12); ctx.fill();
        ctx.beginPath(); ctx.ellipse(x, top + w * 0.14, w / 2, w * 0.14, 0, 0, 7); ctx.fillStyle = "#e9eef0"; ctx.fill();
        ctx.fillStyle = copperGrad(ctx, 0, 0, w, 0);
        ctx.fillRect(x - w * 0.3, top - w * 0.22, w * 0.1, w * 0.34); ctx.fillRect(x + w * 0.2, top - w * 0.22, w * 0.1, w * 0.34);
        ctx.fillStyle = "#c0392b"; ctx.beginPath(); ctx.arc(x - w * 0.25, top - w * 0.22, w * 0.07, 0, 7); ctx.fill();
        ctx.fillStyle = "#1c6fb8"; ctx.beginPath(); ctx.arc(x + w * 0.25, top - w * 0.22, w * 0.07, 0, 7); ctx.fill();
        ctx.fillStyle = "#0b3728"; rrect(ctx, left + w * 0.18, top + h * 0.35, w * 0.64, h * 0.2, w * 0.05); ctx.fill();
        if (s > 0.25) { ctx.fillStyle = "#fff"; ctx.font = `italic 800 ${Math.max(8, w * 0.17)}px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText("HOT", x, top + h * 0.45); }
        ctx.fillStyle = "#5d6a70"; ctx.fillRect(left + w * 0.08, y - w * 0.12, w * 0.84, w * 0.12);
      } else {
        const spr = SPR[o.type], sz = u * (o.type === "gold" ? 0.62 : 0.5);
        const bob = Math.sin(S.t * 4 + o.ph) * u * 0.04, hy = y - ph * (0.18 + o.h * 0.55) + bob;
        ctx.fillStyle = "rgba(0,0,0,.15)"; ctx.beginPath(); ctx.ellipse(x, y, sz * 0.3, sz * 0.08, 0, 0, 7); ctx.fill();
        const spin = Math.cos(S.t * 3.4 + o.ph);
        ctx.save(); ctx.translate(x, hy); ctx.scale(Math.max(0.25, Math.abs(spin)), 1);
        ctx.drawImage(spr, -sz / 2, -sz / 2, sz, sz); ctx.restore();
      }
    }

    function drawTim(g) {
      const ph = PH(g), y0 = yOf(g, PZ), x = xOf(g, S.x, PZ);
      const sliding = S.slide > 0 && S.y === 0, air = S.y > 0, ph2 = S.phase || 0;
      const sh = clamp(1 - S.y * 0.6, 0.35, 1);
      ctx.fillStyle = `rgba(0,0,0,${0.22 * sh})`; ctx.beginPath(); ctx.ellipse(x, y0, ph * 0.26 * sh, ph * 0.06 * sh, 0, 0, 7); ctx.fill();
      if (S.inv > 0 && Math.floor(S.inv * 12) % 2 === 0) return;
      const stride = Math.sin(ph2);
      const bob = !air && !sliding ? Math.abs(Math.cos(ph2)) * ph * 0.035 : 0;
      const lean = (S.lane - S.x) * 0.38 + CUR(S.scroll + 10) * 0.12 + (!air && !sliding ? stride * 0.035 : 0);
      const scY = sliding ? 0.5 : 1 + (S.vy > 0 ? 0.04 : 0), scX = sliding ? 1.15 : 1;
      const base = IMG.body, w = ph * ((base.naturalWidth || 397) / (base.naturalHeight || 716)), h = ph;
      const feet = y0 - S.y * ph - bob;
      ctx.save(); ctx.translate(x, feet); ctx.rotate(lean); ctx.scale(scX, scY);
      if (S.shield > 0) {
        const gl = ctx.createRadialGradient(0, -h * 0.5, h * 0.1, 0, -h * 0.5, h * 0.7);
        gl.addColorStop(0, "rgba(255,230,120,.0)"); gl.addColorStop(0.7, `rgba(255,220,90,${0.35 + Math.sin(S.t * 10) * 0.15})`); gl.addColorStop(1, "rgba(255,220,90,0)");
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(0, -h * 0.5, h * 0.7, 0, 7); ctx.fill();
      }
      if ([IMG.body, IMG.legL, IMG.legR, IMG.tail].every(ready)) {
        // legs step in turn (tucked up in the air), body rides on top, tail swings
        const lift = air ? h * 0.06 : 0;
        const lL = air ? lift : sliding ? 0 : Math.max(0, stride) * h * 0.075;
        const lR = air ? lift * 0.7 : sliding ? 0 : Math.max(0, -stride) * h * 0.075;
        ctx.drawImage(IMG.legL, -w / 2, -h - lL, w, h);
        ctx.drawImage(IMG.legR, -w / 2, -h - lR, w, h);
        ctx.drawImage(IMG.body, -w / 2, -h - (air ? h * 0.02 : 0), w, h);
        const swing = air ? -0.25 : sliding ? 0.05 : Math.sin(ph2 + 0.6) * 0.16;
        ctx.save(); ctx.translate(w * 0.01, -h * 0.41); ctx.rotate(swing); ctx.drawImage(IMG.tail, -w / 2 - w * 0.01, -h * 0.59, w, h); ctx.restore();
      } else if (ready(IMG.back)) ctx.drawImage(IMG.back, -w / 2, -h, w, h);
      ctx.restore();
    }

    function drawHUD(g) {
      const { W } = g, pad = 14, fs = W < 640 ? 26 : 34;
      ctx.textBaseline = "top"; ctx.textAlign = "left";
      ctx.font = `italic 800 ${fs}px ${DISPLAY}`;
      ctx.lineWidth = 5; ctx.strokeStyle = "rgba(11,55,40,.8)"; ctx.fillStyle = "#fff";
      const sc = score().toLocaleString();
      ctx.strokeText(sc, pad, pad); ctx.fillText(sc, pad, pad);
      ctx.font = `700 ${Math.round(fs * 0.45)}px ${BODY}`;
      const m = Math.floor(S.dist) + " m";
      ctx.lineWidth = 4; ctx.strokeText(m, pad, pad + fs + 2); ctx.fillText(m, pad, pad + fs + 2);
      // hearts
      for (let i = 0; i < 3; i++) {
        const hx = pad + i * (fs * 0.85) + fs * 0.32, hy = pad + fs * 1.75 + fs * 0.3, r = fs * 0.3;
        ctx.fillStyle = i < S.hearts ? "#2fc3d6" : "rgba(255,255,255,.35)";
        ctx.strokeStyle = "rgba(11,55,40,.8)"; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(hx, hy - r * 1.2); ctx.quadraticCurveTo(hx + r, hy, hx + r * 0.75, hy + r * 0.45); ctx.arc(hx, hy + r * 0.3, r * 0.78, 0.2, Math.PI - 0.2); ctx.quadraticCurveTo(hx - r, hy, hx, hy - r * 1.2); ctx.fill(); ctx.stroke();
      }
      // fittings count (bottom-left so the tool buttons stay clear)
      const by = g.H - pad - fs * 0.95, isz = fs * 0.95;
      [["copper", S.copper], ["pvc", S.pvc]].forEach(([k, n], i) => {
        const bx = pad + i * (isz * 2.6);
        ctx.fillStyle = "rgba(11,55,40,.65)"; rrect(ctx, bx, by - 4, isz * 2.4, isz + 8, (isz + 8) / 2); ctx.fill();
        ctx.drawImage(SPR[k], bx + 4, by, isz, isz);
        ctx.fillStyle = "#fff"; ctx.font = `italic 800 ${Math.round(fs * 0.7)}px ${DISPLAY}`; ctx.textBaseline = "middle";
        ctx.fillText(String(n), bx + isz + 10, by + isz / 2 + 1);
      });
      if (S.shield > 0) {
        const bw = Math.min(200, W * 0.4), bx = (W - bw) / 2, byy = pad + 4;
        ctx.fillStyle = "rgba(11,55,40,.65)"; rrect(ctx, bx, byy, bw, 14, 7); ctx.fill();
        ctx.fillStyle = "#ffd84a"; rrect(ctx, bx + 2, byy + 2, (bw - 4) * (S.shield / 5), 10, 5); ctx.fill();
      }
    }

    function draw() {
      const g = G();
      ctx.save();
      if (S.shake > 0) ctx.translate(rand(-1, 1) * S.shake * 18, rand(-1, 1) * S.shake * 12);
      drawSky(g); drawGround(g);
      // palms (repeat with scroll)
      for (let i = 0; i < 9; i++) {
        const z = ZMAX - (((S.scroll + i * 9) % 81)) + 6;
        if (z > -1 && z < ZMAX) { palm(g, 1, z); if (i % 2) palm(g, -1, z + 4); }
      }
      // objects far to near, Binx in between
      const list = S.objs.slice().sort((a, b) => b.z - a.z);
      let drewTim = false;
      for (const o of list) {
        if (!drewTim && o.z < PZ - 0.05) { drawTim(g); drewTim = true; }
        if (o.z < ZMAX) drawObj(g, o);
      }
      if (!drewTim) drawTim(g);
      drawParticles(ctx, S.parts);
      drawTexts(ctx, S.texts, dtLast, g.W < 640 ? 22 : 28);
      ctx.restore();
      if (S.flash > 0) { ctx.fillStyle = `rgba(120,215,245,${S.flash})`; ctx.fillRect(0, 0, g.W, g.H); }
      drawHUD(g);
    }

    let dtLast = 0;
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; dtLast = running && !paused ? dt : 0;
      if (running && !paused) update(dt);
      else if (S.over) stepParticles(S.parts, dt);
      draw();
      if (running || S.over && S.parts.length) raf = requestAnimationFrame(loop);
    }
    function idle() { draw(); }
    st.fit(); IMG.back.onload = idle; setTimeout(idle, 300);
    const isActive = () => !$("#panel-dash").hidden;
    return {
      pause() { if (running && !paused) togglePause(); },
      redraw: idle,
      debug: { get S() { return S; }, start, gameOver },
    };
  }

  // ===================================================================
  // 2) PIPE PANIC: connect the faucet to the pool before the pressure hits
  // ===================================================================
  function PipePanic() {
    const ov = overlay("pipes");
    const st = Stage("pipes", (w) => (w < 640 ? Math.round(w * 1.05) : Math.round(Math.min(w * 0.66, 600))), () => draw());
    const { canvas, ctx } = st;
    const DX = [0, 1, 0, -1], DY = [-1, 0, 1, 0];
    const BASE = { straight: [0, 2], elbow: [0, 1] };
    let L = null, level = store.get("tw_pp_level", 1), best = store.get("tw_pp_best", 0), raf = 0, last = 0, active = false;
    let cursor = { r: 0, c: 0, show: false }, parts = [], texts = [];
    setBest("pipes", best);
    let total = 0;

    const conns = (cell) => BASE[cell.type].map((d) => (d + cell.rot) % 4);

    function generate(lv) {
      const n = Math.min(4 + Math.ceil(lv / 2), 8);
      for (let tries = 0; tries < 200; tries++) {
        const sr = ri(0, n - 1), er = ri(0, n - 1);
        const seen = new Set(), path = [];
        const key = (r, c) => r * n + c;
        const dfs = (r, c) => {
          path.push([r, c]); seen.add(key(r, c));
          if (c === n - 1 && r === er && path.length >= n + Math.min(lv, 6)) return true;
          if (path.length > n * n * 0.7) { path.pop(); seen.delete(key(r, c)); return false; }
          const dirs = [0, 1, 2, 3].sort(() => Math.random() - 0.5).sort((a, b) => (b === 1) - (a === 1) + (Math.random() - 0.5) * 1.4);
          for (const d of dirs) {
            const nr = r + DY[d], nc = c + DX[d];
            if (nr < 0 || nc < 0 || nr >= n || nc >= n || seen.has(key(nr, nc))) continue;
            if (dfs(nr, nc)) return true;
          }
          path.pop(); seen.delete(key(r, c)); return false;
        };
        if (!dfs(sr, 0)) continue;
        const grid = [];
        for (let r = 0; r < n; r++) { grid.push([]); for (let c = 0; c < n; c++) grid[r].push({ type: Math.random() < 0.6 ? "elbow" : "straight", rot: ri(0, 3), ang: 0, onPath: false }); }
        path.forEach(([r, c], i) => {
          const inD = i === 0 ? 3 : dirTo(path[i], path[i - 1]);
          const outD = i === path.length - 1 ? 1 : dirTo(path[i], path[i + 1]);
          const cell = grid[r][c];
          cell.type = (inD + 2) % 4 === outD ? "straight" : "elbow"; cell.onPath = true;
          for (let k = 0; k < 4; k++) { cell.rot = k; const cs = conns(cell); if (cs.includes(inD) && cs.includes(outD)) break; }
          cell.sol = cell.rot;
        });
        // scramble
        let changed = 0;
        grid.flat().forEach((cell) => { cell.rot = ri(0, 3); cell.ang = cell.rot * Math.PI / 2; });
        path.forEach(([r, c]) => { const cell = grid[r][c]; const same = cell.type === "straight" ? cell.rot % 2 === cell.sol % 2 : cell.rot === cell.sol; if (!same) changed++; });
        if (changed < Math.ceil(path.length * 0.6)) continue;
        const time = Math.max(22, 50 - lv * 2.5);
        return { n, grid, sr, er, time, timeLeft: time, moves: 0, leaks: 0, state: "play", flow: null, poolFill: 0, valveAng: 0, pathLen: path.length };
      }
    }
    function dirTo(a, b) { for (let d = 0; d < 4; d++) if (a[0] + DY[d] === b[0] && a[1] + DX[d] === b[1]) return d; return -1; }

    function trace() {
      const { n, grid, sr, er } = L, chain = [];
      let r = sr, c = 0, inD = 3;
      for (let k = 0; k < n * n + 2; k++) {
        if (r < 0 || c < 0 || r >= n || c >= n) return { chain, end: "out", r, c, inD };
        const cell = grid[r][c], cs = conns(cell);
        if (!cs.includes(inD)) return { chain, end: "gap", r, c, inD };
        const outD = cs.find((d) => d !== inD);
        chain.push({ r, c, inD, outD });
        if (c === n - 1 && r === er && outD === 1) return { chain, end: "pool" };
        r += DY[outD]; c += DX[outD]; inD = (outD + 2) % 4;
      }
      return { chain, end: "gap" };
    }

    function layout() {
      const W = st.W, H = st.H, n = L.n, top = 58;
      const cell = Math.floor(Math.min((W - 24) / (n + 2.4), (H - top - 16) / n));
      const gw = cell * n, x0 = Math.round((W - gw) / 2 + cell * 0.05), y0 = Math.round(top + (H - top - 16 - gw) / 2);
      return { W, H, cell, x0, y0, n };
    }

    function newLevel(keep) {
      L = generate(level); parts = []; texts = [];
      cursor = { r: L.sr, c: 0, show: cursor.show };
      active = true; ov.hide(); last = performance.now();
      say(keep ? "Same job, fresh pipes. You got this." : `Level ${level}. Connect the faucet to the pool before the pressure blows!`, "wrench");
      cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
      canvas.focus({ preventScroll: true });
    }
    ov.onGo(() => { if (!L || L.state === "won" || L.state === "intro") newLevel(); else { L.state = "play"; L.timeLeft = Math.max(L.timeLeft, 15); ov.hide(); active = true; last = performance.now(); raf = requestAnimationFrame(loop); canvas.focus({ preventScroll: true }); } });

    function rotate(r, c, dir = 1) {
      if (!L || L.state !== "play") return;
      const cell = L.grid[r][c]; cell.rot = (cell.rot + dir + 4) % 4; L.moves++; Sound.click();
      if (!active) { active = true; last = performance.now(); raf = requestAnimationFrame(loop); }
    }
    function openValve() {
      if (!L || L.state !== "play") return;
      L.state = "flow"; L.flow = { res: trace(), p: 0 }; Sound.flow();
      say("Valve’s open! Fingers crossed… I mean, paws.", "clipboard");
    }
    st.wrap.querySelector('[data-act="valve"]').addEventListener("click", () => { Sound.unlock(); openValve(); canvas.focus({ preventScroll: true }); });

    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    canvas.addEventListener("pointerdown", (e) => {
      Sound.unlock(); if (!L) return;
      const rect = canvas.getBoundingClientRect(), g = layout();
      const x = e.clientX - rect.left, y = e.clientY - rect.top;
      const c = Math.floor((x - g.x0) / g.cell), r = Math.floor((y - g.y0) / g.cell);
      if (r >= 0 && c >= 0 && r < g.n && c < g.n) { cursor.r = r; cursor.c = c; cursor.show = false; rotate(r, c, e.button === 2 ? -1 : 1); }
    });
    canvas.addEventListener("keydown", (e) => {
      if (!L) return;
      const k = e.key;
      const mv = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[k];
      if (mv) { cursor.show = true; cursor.r = clamp(cursor.r + mv[0], 0, L.n - 1); cursor.c = clamp(cursor.c + mv[1], 0, L.n - 1); e.preventDefault(); kick(); }
      else if (k === " " || k === "Enter") { cursor.show = true; rotate(cursor.r, cursor.c, e.shiftKey ? -1 : 1); e.preventDefault(); }
      else if (k === "v" || k === "V") { openValve(); e.preventDefault(); }
    });
    function kick() { if (!active) { active = true; last = performance.now(); raf = requestAnimationFrame(loop); } }

    function finishFlow() {
      const res = L.flow.res, g = layout();
      if (res.end === "pool") {
        L.state = "won"; Sound.win();
        const stars = L.leaks === 0 ? (L.timeLeft >= L.time * 0.4 ? 3 : 2) : 1;
        const pts = 100 + Math.round(L.timeLeft * 6) + stars * 50 - L.leaks * 40;
        total = Math.max(0, pts); const run = store.get("tw_pp_total", 0) + total; store.set("tw_pp_total", run);
        const nb = run > best; if (nb) { best = run; store.set("tw_pp_best", best); setBest("pipes", best); }
        for (let i = 0; i < 60; i++) parts.push({ x: rand(0, g.W), y: -10, vx: rand(-60, 60), vy: rand(50, 220), r: rand(3, 6), c: pick(["#11a6ab", "#ffc99b", "#ffd84a", "#ffffff", "#0b3728"]), life: rand(1.2, 2.2), max: 2.2, g: 160 });
        say(pick(["Pool’s filling! Cannonball time!", "That’s a Head of Splash Quality approved job.", "Smooth flow. Eric would be proud."]), "shaka");
        level++; store.set("tw_pp_level", level);
        setTimeout(() => ov.show("Pool filled!", `${"★".repeat(stars)}${"☆".repeat(3 - stars)}<small>+${total} points · ${L.moves} turns · ${Math.ceil(L.timeLeft)}s left</small><small>Total: ${run.toLocaleString()}${nb ? " · new best!" : ""}</small>${reward("pipes", level - 1)}`, `Level ${level}`), 1300);
      } else {
        L.state = "leak"; L.leaks++; Sound.splash();
        const last = res.chain[res.chain.length - 1];
        let px, py, d;
        if (last) { d = last.outD; px = g.x0 + (last.c + 0.5 + DX[d] * 0.5) * g.cell; py = g.y0 + (last.r + 0.5 + DY[d] * 0.5) * g.cell; }
        else { d = 1; px = g.x0; py = g.y0 + (L.sr + 0.5) * g.cell; }
        L.leakAt = { x: px, y: py, d, t: 1.4 };
        say("Leak! Water everywhere! Find the gap.", "arms");
        setTimeout(() => {
          L.flow = null; L.state = "pause";
          ov.show("Leak!", `The water found a gap.<small>Turn the pipes to close it, then open the valve again.</small>`, "Back to work");
        }, 1500);
      }
    }

    function update(dt) {
      for (const row of L.grid) for (const cell of row) {
        let target = cell.rot * Math.PI / 2;
        while (target - cell.ang > Math.PI) cell.ang += Math.PI * 2;
        while (cell.ang - target > Math.PI) cell.ang -= Math.PI * 2;
        cell.ang = lerp(cell.ang, target, 1 - Math.pow(0.00001, dt));
      }
      if (L.state === "play") {
        const prev = Math.ceil(L.timeLeft);
        L.timeLeft = Math.max(0, L.timeLeft - dt);
        if (Math.ceil(L.timeLeft) !== prev && L.timeLeft <= 5) Sound.tick();
        if (L.timeLeft <= 0) openValve();
      } else if (L.state === "flow") {
        L.valveAng += dt * 6;
        L.flow.p += dt / 0.13;
        if (L.flow.p >= L.flow.res.chain.length + 0.01) finishFlow();
      } else if (L.state === "won") {
        L.poolFill = Math.min(1, L.poolFill + dt * 0.9);
      }
      if (L.leakAt && L.leakAt.t > 0) {
        L.leakAt.t -= dt;
        const { x, y, d } = L.leakAt, g = layout();
        for (let i = 0; i < 4; i++) parts.push({ x, y, vx: DX[d] * rand(120, 320) + rand(-90, 90), vy: DY[d] * rand(120, 320) + rand(-260, -40), r: rand(2, 4.5), c: Math.random() < 0.5 ? "#6fd3f0" : "#e6fbff", life: rand(0.5, 1), max: 1, g: 700 });
      }
      stepParticles(parts, dt);
    }

    // drawing
    let brick = null;
    function brickPattern() {
      const c = document.createElement("canvas"); c.width = 120; c.height = 60; const x = c.getContext("2d");
      x.fillStyle = "#e8d9bf"; x.fillRect(0, 0, 120, 60);
      x.fillStyle = "#dccbac";
      [[0, 0, 58, 28], [62, 0, 58, 28], [-30, 30, 58, 28], [32, 30, 58, 28], [94, 30, 58, 28]].forEach((b) => { x.fillRect(b[0] + 1, b[1] + 1, b[2] - 2, b[3] - 2); });
      return ctx.createPattern(c, "repeat");
    }
    function pipePath(c, s, inD, outD) {
      const mid = (d) => [DX[d] * s / 2, DY[d] * s / 2];
      const a = mid(inD), b = mid(outD);
      c.beginPath(); c.moveTo(a[0], a[1]);
      if ((inD + 2) % 4 === outD) c.lineTo(b[0], b[1]); else c.quadraticCurveTo(0, 0, b[0], b[1]);
    }
    function drawPipe(cx, cy, s, cell, wet) {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(cell.ang);
      const [a, b] = BASE[cell.type];
      ctx.lineCap = "butt";
      pipePath(ctx, s, a, b); ctx.lineWidth = s * 0.36; ctx.strokeStyle = "#5a2a0c"; ctx.stroke();
      pipePath(ctx, s, a, b); ctx.lineWidth = s * 0.28; ctx.strokeStyle = "#c8743a"; ctx.stroke();
      ctx.save(); ctx.translate(-s * 0.04, -s * 0.04); pipePath(ctx, s, a, b); ctx.lineWidth = s * 0.07; ctx.strokeStyle = "rgba(255,214,170,.85)"; ctx.stroke(); ctx.restore();
      if (wet) { pipePath(ctx, s, a, b); ctx.lineWidth = s * 0.1; ctx.strokeStyle = "rgba(17,166,171,.45)"; ctx.stroke(); }
      // collars
      ctx.fillStyle = "#8c4a1e";
      [a, b].forEach((d) => {
        ctx.save(); ctx.rotate(d * Math.PI / 2);
        ctx.fillRect(-s * 0.21, -s / 2, s * 0.42, s * 0.09);
        ctx.fillStyle = "rgba(255,214,170,.6)"; ctx.fillRect(-s * 0.21, -s / 2, s * 0.42, s * 0.025); ctx.fillStyle = "#8c4a1e";
        ctx.restore();
      });
      ctx.restore();
    }

    function draw() {
      if (!L) { drawIntro(); return; }
      const g = layout(), { W, H, cell, x0, y0, n } = g;
      brick = brick || brickPattern();
      ctx.fillStyle = brick; ctx.fillRect(0, 0, W, H);
      const shade = ctx.createLinearGradient(0, 0, 0, H); shade.addColorStop(0, "rgba(11,55,40,.0)"); shade.addColorStop(1, "rgba(11,55,40,.18)");
      ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
      // HUD: pressure gauge + level
      const hudW = Math.min(W - 230, 420), hx = 14, hy = 16;
      ctx.fillStyle = "rgba(11,55,40,.85)"; rrect(ctx, hx, hy, Math.max(150, hudW), 30, 15); ctx.fill();
      const frac = L.timeLeft / L.time;
      const bar = ctx.createLinearGradient(hx, 0, hx + hudW, 0); bar.addColorStop(0, "#e5533d"); bar.addColorStop(0.4, "#f4c430"); bar.addColorStop(1, "#11a6ab");
      ctx.fillStyle = bar; rrect(ctx, hx + 4, hy + 4, Math.max(0, (Math.max(150, hudW) - 8) * frac), 22, 11); ctx.fill();
      ctx.fillStyle = "#fff"; ctx.font = `italic 800 17px ${DISPLAY}`; ctx.textBaseline = "middle"; ctx.textAlign = "left";
      ctx.fillText(`LEVEL ${level} · PRESSURE ${Math.ceil(L.timeLeft)}s · TURNS ${L.moves}`, hx + 12, hy + 16);
      // board base
      ctx.fillStyle = "rgba(11,55,40,.9)"; rrect(ctx, x0 - 8, y0 - 8, cell * n + 16, cell * n + 16, 16); ctx.fill();
      const tr = trace(), wetSet = new Set(tr.chain.map((k) => k.r * n + k.c));
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        const x = x0 + c * cell, y = y0 + r * cell;
        const tg = ctx.createLinearGradient(x, y, x + cell, y + cell);
        const wet = wetSet.has(r * n + c);
        tg.addColorStop(0, wet ? "#e4f7f6" : "#f7f1e6"); tg.addColorStop(1, wet ? "#c9ecea" : "#e6dcc9");
        ctx.fillStyle = tg; rrect(ctx, x + 2, y + 2, cell - 4, cell - 4, cell * 0.12); ctx.fill();
        drawPipe(x + cell / 2, y + cell / 2, cell, L.grid[r][c], wet && L.state === "play");
      }
      // flowing water
      if (L.flow) {
        const { chain } = L.flow.res, p = L.flow.p;
        for (let i = 0; i < chain.length && i < p; i++) {
          const k = chain[i], cx = x0 + (k.c + 0.5) * cell, cy = y0 + (k.r + 0.5) * cell, part = clamp(p - i, 0, 1);
          ctx.save(); ctx.translate(cx, cy);
          ctx.setLineDash([cell * 1.2 * part, cell * 3]); ctx.lineCap = "round";
          pipePath(ctx, cell, k.inD, k.outD); ctx.lineWidth = cell * 0.16; ctx.strokeStyle = "#11a6ab"; ctx.stroke();
          ctx.setLineDash([cell * 0.08, cell * 0.16]); ctx.lineDashOffset = -performance.now() / 20;
          pipePath(ctx, cell, k.inD, k.outD); ctx.lineWidth = cell * 0.06; ctx.strokeStyle = part >= 1 ? "rgba(255,255,255,.7)" : "rgba(255,255,255,0)"; ctx.stroke();
          ctx.restore();
        }
      }
      if (L.state === "won") {
        for (const k of trace().chain) {
          const cx = x0 + (k.c + 0.5) * cell, cy = y0 + (k.r + 0.5) * cell;
          ctx.save(); ctx.translate(cx, cy); pipePath(ctx, cell, k.inD, k.outD); ctx.lineWidth = cell * 0.16; ctx.strokeStyle = "#11a6ab"; ctx.stroke(); ctx.restore();
        }
      }
      // cursor
      if (cursor.show && L.state === "play") { ctx.strokeStyle = "#11a6ab"; ctx.lineWidth = 4; rrect(ctx, x0 + cursor.c * cell + 3, y0 + cursor.r * cell + 3, cell - 6, cell - 6, cell * 0.12); ctx.stroke(); }
      // faucet (left)
      const fy = y0 + (L.sr + 0.5) * cell, fx = x0 - 8;
      ctx.fillStyle = "#c79a3a"; rrect(ctx, fx - cell * 1.05, fy - cell * 0.16, cell * 1.05, cell * 0.32, cell * 0.08); ctx.fill();
      ctx.fillStyle = "#8a6420"; ctx.fillRect(fx - cell * 1.1, fy - cell * 0.38, cell * 0.18, cell * 0.76);
      ctx.save(); ctx.translate(fx - cell * 0.6, fy - cell * 0.3); ctx.rotate(L.valveAng);
      ctx.strokeStyle = "#c0392b"; ctx.lineWidth = cell * 0.08; ctx.beginPath(); ctx.arc(0, 0, cell * 0.2, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-cell * 0.2, 0); ctx.lineTo(cell * 0.2, 0); ctx.moveTo(0, -cell * 0.2); ctx.lineTo(0, cell * 0.2); ctx.stroke();
      ctx.restore();
      ctx.fillStyle = "#6b4c16"; ctx.fillRect(fx - cell * 0.6 - cell * 0.03, fy - cell * 0.3, cell * 0.06, cell * 0.16);
      // pool (right)
      const py = y0 + (L.er + 0.5) * cell, px = x0 + n * cell + 8, pw = cell * 1.1, phh = cell * 1.3;
      ctx.fillStyle = "#f3ead8"; rrect(ctx, px, py - phh / 2, pw, phh, cell * 0.18); ctx.fill();
      ctx.fillStyle = "#bfe9f0"; rrect(ctx, px + cell * 0.12, py - phh / 2 + cell * 0.12, pw - cell * 0.24, phh - cell * 0.24, cell * 0.1); ctx.fill();
      const fill = L.state === "won" ? L.poolFill : 0.12;
      const wh = (phh - cell * 0.24) * fill;
      ctx.fillStyle = "#1fb3c9"; rrect(ctx, px + cell * 0.12, py + phh / 2 - cell * 0.12 - wh, pw - cell * 0.24, wh, cell * 0.08); ctx.fill();
      ctx.fillStyle = "#0b3728"; ctx.font = `italic 800 ${Math.max(11, cell * 0.22)}px ${DISPLAY}`; ctx.textAlign = "center";
      ctx.fillText("POOL", px + pw / 2, py - phh / 2 - cell * 0.18);
      ctx.fillText("FAUCET", fx - cell * 0.55, fy - cell * 0.62);
      drawParticles(ctx, parts);
      drawTexts(ctx, texts, 0, 24);
    }
    function drawIntro() {
      const W = st.W, H = st.H; brick = brick || brickPattern();
      ctx.fillStyle = brick; ctx.fillRect(0, 0, W, H);
    }

    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (L && ov.open === false) update(dt); else if (L && L.state === "won") update(dt);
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

  // ===================================================================
  // 3) LEAK PATROL: fix leaks before the basement floods
  // ===================================================================
  function LeakPatrol() {
    const ov = overlay("leaks");
    const st = Stage("leaks", (w) => (w < 640 ? Math.round(w * 1.25) : Math.round(Math.min(w * 0.62, 620))), () => { joints = []; if (!running) draw(); });
    const { canvas, ctx } = st;
    let running = false, paused = false, raf = 0, last = 0, joints = [], parts = [], texts = [];
    let G = null, best = store.get("tw_lp_best", 0); setBest("leaks", best);
    let sel = 0, showSel = false;

    function buildJoints() {
      const W = st.W, H = st.H, rows = [0.2, 0.37, 0.54], cols = W < 640 ? [0.14, 0.38, 0.62, 0.86] : [0.12, 0.31, 0.5, 0.69, 0.88];
      joints = [];
      rows.forEach((ry, r) => cols.forEach((cx, c) => joints.push({ x: cx * W, y: ry * H, r, c, leak: null, fixT: 0, wrench: 0 })));
    }
    function reset() {
      G = { t: 0, score: 0, water: 0, combo: 0, comboT: 0, spawnT: 1.2, fixed: 0, over: false, said: 0, shake: 0 };
      parts = []; texts = []; buildJoints(); joints.forEach((j) => (j.leak = null));
    }
    function start() {
      reset(); running = true; paused = false; ov.hide();
      say("Leaks incoming! Keep my boots dry, please.", "wrench");
      canvas.focus({ preventScroll: true });
      last = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(loop);
    }
    ov.onGo(() => { if (paused) togglePause(); else start(); });
    function togglePause() {
      if (!running) return; paused = !paused;
      if (paused) ov.show("Paused", `${G.score.toLocaleString()} points so far`, "Back to patrol");
      else { ov.hide(); last = performance.now(); canvas.focus({ preventScroll: true }); }
    }
    st.wrap.querySelector('[data-act="pause"]').addEventListener("click", togglePause);

    function spawn() {
      const free = joints.filter((j) => !j.leak);
      if (!free.length) return;
      const j = pick(free), big = G.t > 15 && Math.random() < 0.22;
      j.leak = { hp: big ? 3 : 1, max: big ? 3 : 1, big, ang: rand(0, Math.PI * 2), age: 0 };
      Sound.splash();
    }
    function fix(j) {
      if (!running || paused || !j.leak) return;
      j.leak.hp--; j.wrench = 0.35; Sound.fix();
      for (let i = 0; i < 6; i++) parts.push({ x: j.x, y: j.y, vx: rand(-120, 120), vy: rand(-180, -40), r: rand(2, 3.5), c: "#ffd84a", life: 0.4, max: 0.4, g: 500 });
      if (j.leak.hp <= 0) {
        G.combo = G.comboT > 0 ? Math.min(G.combo + 1, 5) : 1; G.comboT = 1.3;
        const pts = (j.leak.big ? 30 : 10) * G.combo;
        G.score += pts; G.fixed++;
        floatText(texts, j.x, j.y - 20, (G.combo > 1 ? `x${G.combo} ` : "") + "+" + pts, G.combo > 2 ? "#ffd84a" : "#fff");
        if (G.combo > 1) Sound.combo(G.combo);
        j.leak = null;
        if (G.combo === 4 && G.t - G.said > 3) { G.said = G.t; say("Combo! You’re faster than Eric’s pipe wrench!", "shaka"); }
      }
    }
    canvas.addEventListener("pointerdown", (e) => {
      Sound.unlock(); if (!running) return;
      const rect = canvas.getBoundingClientRect(), x = e.clientX - rect.left, y = e.clientY - rect.top;
      const rad = Math.max(30, st.W * 0.06);
      let bestJ = null, bd = Infinity;
      for (const j of joints) { const d = Math.hypot(j.x - x, j.y - y); if (d < rad && d < bd) { bd = d; bestJ = j; } }
      showSel = false;
      if (bestJ) fix(bestJ);
    });
    canvas.addEventListener("keydown", (e) => {
      if (!running) return;
      const cols = joints.filter((j) => j.r === 0).length;
      const k = e.key;
      const mv = { ArrowUp: -cols, ArrowDown: cols, ArrowLeft: -1, ArrowRight: 1 }[k];
      if (mv != null) { showSel = true; sel = clamp(sel + mv, 0, joints.length - 1); e.preventDefault(); }
      else if (k === " " || k === "Enter") { showSel = true; fix(joints[sel]); e.preventDefault(); }
      else if (["p", "P", "Escape"].includes(k)) { togglePause(); e.preventDefault(); }
    });

    function gameOver() {
      running = false; G.over = true; Sound.lose();
      const nb = G.score > best; if (nb) { best = G.score; store.set("tw_lp_best", best); setBest("leaks", best); }
      say(nb ? "New record! The basement’s a pool now, but still." : "Glub glub… I’m an otter, I’ll be fine. Try again!", nb ? "shaka" : "arms");
      setTimeout(() => ov.show("Flooded!", `${G.score.toLocaleString()} points<small>${G.fixed} leaks fixed in ${Math.floor(G.t)}s</small>${nb ? '<span class="new">New best!</span>' : `<small>Best: ${best.toLocaleString()}</small>`}${reward("leaks", G.score)}`, "Patrol again"), 600);
    }

    function update(dt) {
      G.t += dt; G.comboT = Math.max(0, G.comboT - dt); G.shake = Math.max(0, G.shake - dt);
      if (G.comboT === 0) G.combo = 0;
      G.spawnT -= dt;
      if (G.spawnT <= 0) { spawn(); G.spawnT = Math.max(0.5, 1.7 - G.t * 0.02) * rand(0.7, 1.2); if (G.t > 30 && Math.random() < 0.25) spawn(); }
      let flow = 0;
      for (const j of joints) {
        j.wrench = Math.max(0, j.wrench - dt);
        if (!j.leak) continue;
        j.leak.age += dt; flow += j.leak.big ? 2.2 : 1;
        const n = j.leak.big ? 4 : 2, a = j.leak.ang;
        for (let i = 0; i < n; i++) {
          const sp = j.leak.big ? rand(180, 330) : rand(110, 220);
          parts.push({ x: j.x, y: j.y, vx: Math.cos(a) * sp + rand(-40, 40), vy: Math.sin(a) * sp + rand(-40, 40), r: rand(1.8, j.leak.big ? 4.5 : 3.2), c: Math.random() < 0.6 ? "#59c7ea" : "#d9f6ff", life: rand(0.6, 1.1), max: 1.1, g: 800, floor: true });
        }
      }
      G.water = clamp(G.water + flow * 0.0085 * dt - 0.012 * dt, 0, 1);
      const lvl = G.water;
      if (lvl > 0.45 && G.t - G.said > 6) { G.said = G.t; say(lvl > 0.75 ? "I’m floating! This is fun but also bad!" : "Uh, my boots are getting wet…", "arms"); }
      if (G.water >= 1) gameOver();
      // particles land in the water
      const surface = st.H - waterH();
      for (let i = parts.length - 1; i >= 0; i--) if (parts[i].floor && parts[i].y > surface) parts.splice(i, 1);
      stepParticles(parts, dt);
    }
    const waterH = () => (st.H * 0.4) * (G ? G.water : 0) + 6;

    let wall = null;
    function wallPattern() {
      const c = document.createElement("canvas"); c.width = 160; c.height = 80; const x = c.getContext("2d");
      x.fillStyle = "#b9b2a4"; x.fillRect(0, 0, 160, 80);
      x.fillStyle = "#c9c2b4";
      [[0, 0, 78, 38], [82, 0, 78, 38], [-40, 40, 78, 38], [42, 40, 78, 38], [124, 40, 78, 38]].forEach((b) => x.fillRect(b[0] + 2, b[1] + 2, b[2] - 4, b[3] - 4));
      return ctx.createPattern(c, "repeat");
    }

    function draw() {
      const W = st.W, H = st.H;
      if (!joints.length) buildJoints();
      wall = wall || wallPattern();
      ctx.save();
      if (G && G.shake) ctx.translate(rand(-3, 3), rand(-3, 3));
      ctx.fillStyle = wall; ctx.fillRect(0, 0, W, H);
      const vg = ctx.createRadialGradient(W / 2, H * 0.35, H * 0.1, W / 2, H * 0.5, H);
      vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(0,0,0,.35)"); ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
      // floor
      ctx.fillStyle = "#857c6c"; ctx.fillRect(0, H * 0.9, W, H * 0.1);
      // pipes
      const pw = Math.max(10, W * 0.022);
      const rowsY = [...new Set(joints.map((j) => j.y))];
      rowsY.forEach((y) => {
        ctx.fillStyle = copperGrad(ctx, 0, y - pw, 0, y + pw); ctx.fillRect(0, y - pw / 2, W, pw);
      });
      joints.forEach((j, i) => {
        if (j.r < 2 && i % 2 === 0) { const nx = j.x + W * 0.04; ctx.fillStyle = copperGrad(ctx, nx - pw, 0, nx + pw, 0); ctx.fillRect(nx - pw / 2, j.y, pw, rowsY[j.r + 1] - j.y); }
      });
      // a gauge on the wall for flavour
      // Binx (front view) standing in the room
      const img = IMG.front;
      if (img.complete && img.naturalWidth) {
        const th = H * 0.42, tw = th * img.naturalWidth / img.naturalHeight, floatUp = G ? Math.max(0, G.water - 0.55) * H * 0.35 : 0;
        const bob = G && G.water > 0.55 ? Math.sin(performance.now() / 300) * 5 : 0;
        ctx.drawImage(img, W - tw - W * 0.03, H * 0.96 - th - floatUp + bob, tw, th);
      }
      // joints
      for (let i = 0; i < joints.length; i++) {
        const j = joints[i], r = pw * 1.15;
        ctx.fillStyle = "#7a3b12"; rrect(ctx, j.x - r, j.y - r * 0.9, r * 2, r * 1.8, r * 0.3); ctx.fill();
        ctx.fillStyle = "rgba(255,210,170,.6)"; ctx.fillRect(j.x - r * 0.8, j.y - r * 0.75, r * 1.6, r * 0.25);
        if (j.leak) {
          const pulse = 1 + Math.sin(performance.now() / 120) * 0.12;
          ctx.strokeStyle = j.leak.big ? "#e5533d" : "#11a6ab"; ctx.lineWidth = j.leak.big ? 5 : 3;
          ctx.beginPath(); ctx.arc(j.x, j.y, r * 2.2 * pulse, 0, 7); ctx.stroke();
          if (j.leak.big) {
            ctx.fillStyle = "#fff"; ctx.font = `italic 800 ${Math.round(r * 1.2)}px ${DISPLAY}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
            ctx.lineWidth = 4; ctx.strokeStyle = "#7a1a10"; ctx.strokeText(String(j.leak.hp), j.x, j.y - r * 3.2); ctx.fillText(String(j.leak.hp), j.x, j.y - r * 3.2);
          }
        }
        if (j.wrench > 0) {
          ctx.save(); ctx.translate(j.x + r * 1.6, j.y - r * 1.4); ctx.rotate(-1.2 + (0.35 - j.wrench) * 6);
          ctx.fillStyle = "#3c4a50"; ctx.fillRect(-r * 0.25, 0, r * 0.5, r * 2.6);
          ctx.beginPath(); ctx.arc(0, 0, r * 0.7, Math.PI * 0.15, Math.PI * 1.85); ctx.fill();
          ctx.restore();
        }
        if (showSel && i === sel) { ctx.strokeStyle = "#ffd84a"; ctx.lineWidth = 3; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.arc(j.x, j.y, r * 3, 0, 7); ctx.stroke(); ctx.setLineDash([]); }
      }
      drawParticles(ctx, parts);
      // rising water
      const wh = waterH(), top = H - wh, t = performance.now() / 600;
      const wg = ctx.createLinearGradient(0, top, 0, H); wg.addColorStop(0, "rgba(40,180,215,.75)"); wg.addColorStop(1, "rgba(10,90,120,.85)");
      ctx.fillStyle = wg; ctx.beginPath(); ctx.moveTo(0, H);
      for (let x = 0; x <= W; x += 10) ctx.lineTo(x, top + Math.sin(x / 40 + t) * 4 + Math.sin(x / 17 - t * 1.6) * 2);
      ctx.lineTo(W, H); ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.lineWidth = 2; ctx.beginPath();
      for (let x = 0; x <= W; x += 10) ctx.lineTo(x, top + Math.sin(x / 40 + t) * 4 + Math.sin(x / 17 - t * 1.6) * 2);
      ctx.stroke();
      drawTexts(ctx, texts, dtLast, W < 640 ? 22 : 28);
      ctx.restore();
      // HUD
      if (G) {
        const fs = W < 640 ? 24 : 30;
        ctx.textAlign = "left"; ctx.textBaseline = "top"; ctx.font = `italic 800 ${fs}px ${DISPLAY}`;
        ctx.lineWidth = 5; ctx.strokeStyle = "rgba(11,55,40,.85)"; ctx.fillStyle = "#fff";
        const s1 = G.score.toLocaleString(); ctx.strokeText(s1, 14, 14); ctx.fillText(s1, 14, 14);
        ctx.font = `700 ${Math.round(fs * 0.5)}px ${BODY}`;
        const s2 = `${Math.floor(G.t)}s · ${G.fixed} fixed${G.combo > 1 ? " · combo x" + G.combo : ""}`;
        ctx.lineWidth = 4; ctx.strokeText(s2, 14, 16 + fs); ctx.fillText(s2, 14, 16 + fs);
        // flood meter
        const mw = Math.min(180, W * 0.36), mx = 14, my = 22 + fs * 1.6;
        ctx.fillStyle = "rgba(11,55,40,.75)"; rrect(ctx, mx, my, mw, 16, 8); ctx.fill();
        ctx.fillStyle = G.water > 0.7 ? "#e5533d" : "#2fc3d6"; rrect(ctx, mx + 2, my + 2, (mw - 4) * G.water, 12, 6); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.font = `700 12px ${BODY}`; ctx.textBaseline = "middle"; ctx.fillText(`FLOOD ${Math.round(G.water * 100)}%`, mx + mw + 8, my + 8);
      }
    }

    let dtLast = 0;
    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000); last = now; dtLast = running && !paused ? dt : 0;
      if (running && !paused) update(dt); else stepParticles(parts, dt);
      draw();
      if (running || parts.length) raf = requestAnimationFrame(loop);
    }
    st.fit(); setTimeout(draw, 300); IMG.front.addEventListener("load", () => { if (!running) draw(); });
    return {
      pause() { if (running && !paused) togglePause(); },
      redraw: draw,
      debug: { get G() { return G; }, get joints() { return joints; }, start, spawn },
    };
  }

  // ---------------- tabs ----------------
  const games = { dash: PipelineDash(), pipes: PipePanic(), leaks: LeakPatrol() };
  const tabs = [...document.querySelectorAll('.game-tabs [role="tab"]')];
  const lines = {
    dash: ["Pipeline Dash! Jump the leaks, slide under the sprays.", "shaka"],
    pipes: ["Pipe Panic! Hook the faucet up to the pool.", "wrench"],
    leaks: ["Leak Patrol! Keep the basement dry.", "clipboard"],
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
  if (DEBUG) window.__games = { dash: games.dash.debug, pipes: games.pipes.debug, leaks: games.leaks.debug };
})();
