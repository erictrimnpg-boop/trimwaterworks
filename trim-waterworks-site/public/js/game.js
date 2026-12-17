// Trimothy's Game: Pipe Panic (rotate-the-pipes puzzle) and Leak Patrol (tap the leaks)
(function () {
  "use strict";
  var poseEl = document.getElementById("trim-pose");
  var sayEl = document.getElementById("trim-say");
  var POSES = { wave: "pose-wave", shaka: "pose-shaka", arms: "pose-arms", clip: "pose-clipboard", wrench: "pose-wrench", neutral: "pose-neutral" };
  function trim(pose, line) {
    if (pose && POSES[pose]) poseEl.src = "/img/" + POSES[pose] + ".webp";
    if (line) sayEl.textContent = line;
  }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- tabs
  var tabs = [document.getElementById("tab-pipes"), document.getElementById("tab-leaks")];
  var panels = [document.getElementById("panel-pipes"), document.getElementById("panel-leaks")];
  function showTab(i) {
    tabs.forEach(function (t, j) {
      t.setAttribute("aria-selected", i === j ? "true" : "false");
      t.tabIndex = i === j ? 0 : -1;
      panels[j].hidden = i !== j;
    });
    if (i === 0) { stopLeaks(); trim("wave", "Turn the pipes so water reaches the pool!"); }
    else trim("arms", "Leaks everywhere! Tap them before the bucket fills.");
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { showTab(i); });
    t.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        var n = (i + (e.key === "ArrowRight" ? 1 : 1)) % 2;
        tabs[n].focus(); showTab(n);
      }
    });
  });

  // =====================================================================
  // PIPE PANIC
  // Directions as bits: N=1 E=2 S=4 W=8. A tile is a set of openings; rotating shifts the bits.
  var N = 1, E = 2, S = 4, W = 8;
  var DIRS = [[N, -1, 0, S], [E, 0, 1, W], [S, 1, 0, N], [W, 0, -1, E]];
  function rot(m) { return ((m << 1) | (m >> 3)) & 15; }
  var board = document.getElementById("pp-board");
  var leftCap = document.getElementById("pp-left");
  var rightCap = document.getElementById("pp-right");
  var level = 1, moves = 0, grid = [], size = 4, startRow = 0, endRow = 0, won = false, minMoves = 0;

  function makePath(n) {
    // random self-avoiding walk from left column to right column
    for (var attempt = 0; attempt < 500; attempt++) {
      var r = Math.floor(Math.random() * n), c = 0;
      var path = [[r, c]], seen = {}; seen[r + "," + c] = true;
      var ok = false;
      for (var steps = 0; steps < n * n * 2; steps++) {
        if (c === n - 1 && Math.random() < 0.55) { ok = true; break; }
        var opts = [[r - 1, c], [r + 1, c], [r, c + 1], [r, c + 1]].filter(function (p) {
          return p[0] >= 0 && p[0] < n && p[1] >= 0 && p[1] < n && !seen[p[0] + "," + p[1]];
        });
        if (!opts.length) break;
        var nx = pick(opts); r = nx[0]; c = nx[1];
        seen[r + "," + c] = true; path.push([r, c]);
      }
      if (ok && path.length >= n + 1) return path;
    }
    var straight = []; for (var i = 0; i < n; i++) straight.push([0, i]); return straight;
  }
  function dirBetween(a, b) {
    if (b[0] < a[0]) return N; if (b[0] > a[0]) return S; if (b[1] > a[1]) return E; return W;
  }
  function opp(d) { return d === N ? S : d === S ? N : d === E ? W : E; }

  function newPuzzle() {
    size = Math.min(4 + level - 1, 8);
    var path = makePath(size);
    startRow = path[0][0]; endRow = path[path.length - 1][0];
    grid = [];
    for (var r = 0; r < size; r++) { grid.push([]); for (var c = 0; c < size; c++) grid[r].push(null); }
    path.forEach(function (p, i) {
      var inDir = i === 0 ? W : opp(dirBetween(path[i - 1], p));
      var outDir = i === path.length - 1 ? E : dirBetween(p, path[i + 1]);
      grid[p[0]][p[1]] = { mask: inDir | outDir, solved: inDir | outDir };
    });
    for (r = 0; r < size; r++) for (c = 0; c < size; c++) if (!grid[r][c]) {
      var shapes = [N | S, N | E, N | E | S, N | E];
      grid[r][c] = { mask: pick(shapes) };
    }
    // scramble
    minMoves = 0;
    for (r = 0; r < size; r++) for (c = 0; c < size; c++) {
      var t = grid[r][c], k = Math.floor(Math.random() * 4);
      for (var i = 0; i < k; i++) t.mask = rot(t.mask);
      if (t.solved) {
        var m = t.mask, need = 0; while (m !== t.solved && need < 4) { m = rot(m); need++; }
        if ((t.solved === (N | S) || t.solved === (E | W)) && need >= 2) need -= 2;
        minMoves += need;
      }
    }
    moves = 0; won = false;
    if (flow().done) return newPuzzle(); // never hand out a solved board
    draw();
    document.getElementById("pp-win").hidden = true;
    document.getElementById("pp-level").textContent = "Level " + level;
    document.getElementById("pp-moves").textContent = "Moves: 0";
    var best = store.get("tw-pipes-best");
    document.getElementById("pp-best").textContent = "Best: " + (best ? "level " + best : "–");
  }

  function flow() {
    var wet = {}, q = [];
    if (grid[startRow][0].mask & W) { q.push([startRow, 0]); wet[startRow + ",0"] = true; }
    var done = false;
    while (q.length) {
      var p = q.shift(), t = grid[p[0]][p[1]];
      if (p[0] === endRow && p[1] === size - 1 && (t.mask & E)) done = true;
      DIRS.forEach(function (d) {
        if (!(t.mask & d[0])) return;
        var r = p[0] + d[1], c = p[1] + d[2];
        if (r < 0 || r >= size || c < 0 || c >= size) return;
        if (wet[r + "," + c]) return;
        if (grid[r][c].mask & d[3]) { wet[r + "," + c] = true; q.push([r, c]); }
      });
    }
    return { wet: wet, done: done };
  }

  function pipeSVG(mask, isWet) {
    var col = isWet ? "#11a6ab" : "#b9bfbb", s = "";
    var seg = { 1: "M50 50 V0", 2: "M50 50 H100", 4: "M50 50 V100", 8: "M50 50 H0" };
    [1, 2, 4, 8].forEach(function (b) {
      if (mask & b) s += '<path d="' + seg[b] + '" stroke="#0d1612" stroke-width="30" stroke-linecap="square"/><path d="' + seg[b] + '" stroke="' + col + '" stroke-width="20" stroke-linecap="square"/>';
    });
    s += '<circle cx="50" cy="50" r="15" fill="' + col + '" stroke="#0d1612" stroke-width="5"/>';
    return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' + s + "</svg>";
  }
  function capSVG(kind) {
    if (kind === "faucet") return '<svg viewBox="0 0 60 60" width="48" height="48" aria-hidden="true"><rect x="2" y="20" width="36" height="20" rx="4" fill="#b9bfbb" stroke="#0d1612" stroke-width="4"/><rect x="10" y="6" width="16" height="16" rx="3" fill="#11a6ab" stroke="#0d1612" stroke-width="4"/><rect x="38" y="24" width="20" height="12" fill="#11a6ab" stroke="#0d1612" stroke-width="4"/></svg>';
    return '<svg viewBox="0 0 60 60" width="48" height="48" aria-hidden="true"><rect x="2" y="16" width="56" height="34" rx="8" fill="' + (won ? "#11a6ab" : "#e6f7f7") + '" stroke="#0d1612" stroke-width="4"/><path d="M10 30 q8 -6 16 0 t16 0" stroke="#fff" stroke-width="4" fill="none"/></svg>';
  }
  var NAMES = { 5: "straight pipe", 10: "straight pipe", 3: "elbow", 6: "elbow", 12: "elbow", 9: "elbow" };
  function draw() {
    var f = flow();
    board.style.gridTemplateColumns = "repeat(" + size + ", 1fr)";
    board.innerHTML = "";
    leftCap.style.gridTemplateRows = rightCap.style.gridTemplateRows = "repeat(" + size + ", 1fr)";
    leftCap.innerHTML = rightCap.innerHTML = "";
    for (var r = 0; r < size; r++) {
      var lc = document.createElement("div"); lc.className = "cap"; if (r === startRow) lc.innerHTML = capSVG("faucet"); leftCap.appendChild(lc);
      var rc = document.createElement("div"); rc.className = "cap"; if (r === endRow) rc.innerHTML = capSVG("pool"); rightCap.appendChild(rc);
      for (var c = 0; c < size; c++) {
        (function (r, c) {
          var t = grid[r][c], b = document.createElement("button");
          var wet = !!f.wet[r + "," + c];
          b.type = "button";
          b.className = "tile-btn" + (wet ? " wet" : "");
          b.innerHTML = pipeSVG(t.mask, wet);
          b.setAttribute("aria-label", "Row " + (r + 1) + ", column " + (c + 1) + ": " + (NAMES[t.mask] || "tee") + (wet ? ", has water" : "") + ". Turn");
          b.addEventListener("click", function () { turn(r, c); });
          board.appendChild(b);
        })(r, c);
      }
    }
    board.classList.toggle("won", won);
  }
  var cheer = ["Nice turn!", "Water’s moving!", "Keep going!", "That’s the stuff!", "Almost there…"];
  function turn(r, c) {
    if (won) return;
    grid[r][c].mask = rot(grid[r][c].mask);
    moves++;
    document.getElementById("pp-moves").textContent = "Moves: " + moves;
    var f = flow();
    var idx = r * size + c;
    draw();
    var btns = board.querySelectorAll(".tile-btn"); if (btns[idx]) btns[idx].focus();
    if (f.done) return win();
    var wetCount = Object.keys(f.wet).length;
    if (moves % 4 === 0) trim(wetCount > size ? "clip" : "neutral", pick(cheer));
  }
  function win() {
    won = true;
    draw();
    var stars = moves <= minMoves + 2 ? 3 : moves <= minMoves + 8 ? 2 : 1;
    var best = parseInt(store.get("tw-pipes-best") || "0", 10);
    if (level > best) store.set("tw-pipes-best", String(level));
    document.getElementById("pp-win-text").textContent = "Level " + level + " done in " + moves + " moves. " + "★★★".slice(0, stars) + "☆☆☆".slice(stars) ;
    document.getElementById("pp-win").hidden = false;
    document.getElementById("pp-next").focus();
    trim("shaka", pick(["Cannonball approved!", "Pool’s full. Shaka!", "You’re a natural plumber!", "Eric’s going to want to hire you."]));
    confetti();
  }
  document.getElementById("pp-next").addEventListener("click", function () { level++; newPuzzle(); trim("wrench", "Level " + level + ". Bigger pipes, bigger problems."); });
  document.getElementById("pp-reset").addEventListener("click", function () { newPuzzle(); trim("wave", "Fresh puzzle. You’ve got this."); });

  // =====================================================================
  // LEAK PATROL
  var wall = document.getElementById("lp-wall");
  var JOINTS = 12, joints = [], running = false, fixed = 0, bucket = 0, t0 = 0, tick = null, spawnTimer = null, elapsed = 0;
  var jointSVG = '<svg viewBox="0 0 100 100" aria-hidden="true"><path d="M0 50 H100 M50 0 V100" stroke="#0d1612" stroke-width="26"/><path d="M0 50 H100 M50 0 V100" stroke="#b9bfbb" stroke-width="16"/><rect x="34" y="34" width="32" height="32" rx="6" fill="#d4924a" stroke="#0d1612" stroke-width="5"/></svg>';
  for (var j = 0; j < JOINTS; j++) {
    (function (j) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "joint"; b.innerHTML = jointSVG + '<span class="drop"></span>';
      b.setAttribute("aria-label", "Pipe joint " + (j + 1) + ", dry");
      b.addEventListener("click", function () { fix(j); });
      wall.appendChild(b); joints.push({ el: b, leaking: false });
    })(j);
  }
  function setLeak(j, on) {
    joints[j].leaking = on;
    joints[j].el.classList.toggle("leaking", on);
    joints[j].el.setAttribute("aria-label", "Pipe joint " + (j + 1) + (on ? ", leaking. Fix it" : ", dry"));
  }
  function fix(j) {
    if (!running || !joints[j].leaking) return;
    setLeak(j, false); fixed++;
    document.getElementById("lp-score").textContent = "Fixed: " + fixed;
    if (fixed % 5 === 0) trim(pick(["wrench", "shaka", "clip"]), pick(["Tight as a drum!", "Nice wrench work!", "Five more down!", "Inspector Quackers is impressed."]));
  }
  function spawn() {
    if (!running) return;
    var dry = joints.map(function (x, i) { return x.leaking ? -1 : i; }).filter(function (i) { return i >= 0; });
    if (dry.length) setLeak(pick(dry), true);
    var delay = Math.max(380, 1300 - elapsed * 22);
    spawnTimer = setTimeout(spawn, delay);
  }
  function updateBucket() {
    var pct = Math.min(100, Math.round(bucket));
    document.getElementById("lp-fill").style.width = pct + "%";
    document.getElementById("lp-pct").textContent = pct + "%";
  }
  function startLeaks() {
    joints.forEach(function (_, i) { setLeak(i, false); });
    running = true; fixed = 0; bucket = 0; elapsed = 0; t0 = Date.now();
    document.getElementById("lp-score").textContent = "Fixed: 0";
    document.getElementById("lp-over").hidden = true;
    trim("arms", "Here they come…");
    updateBucket();
    spawn();
    tick = setInterval(function () {
      elapsed = (Date.now() - t0) / 1000;
      document.getElementById("lp-time").textContent = "Time: " + Math.floor(elapsed) + "s";
      var leaking = joints.filter(function (x) { return x.leaking; }).length;
      bucket += leaking * 0.55;
      bucket = Math.max(0, bucket - 0.15);
      updateBucket();
      if (bucket >= 100) endLeaks();
    }, 200);
  }
  function stopLeaks() {
    running = false; clearInterval(tick); clearTimeout(spawnTimer);
  }
  function endLeaks() {
    stopLeaks();
    var best = parseInt(store.get("tw-leaks-best") || "0", 10);
    var newBest = fixed > best;
    if (newBest) store.set("tw-leaks-best", String(fixed));
    document.getElementById("lp-best").textContent = "Best: " + Math.max(best, fixed);
    document.getElementById("lp-title").textContent = "Bucket overflowed!";
    document.getElementById("lp-text").textContent = "You fixed " + fixed + " leaks in " + Math.floor(elapsed) + " seconds." + (newBest ? " New best!" : "");
    document.getElementById("lp-start").textContent = "Play again";
    document.getElementById("lp-over").hidden = false;
    document.getElementById("lp-start").focus();
    trim(fixed >= 25 ? "shaka" : "neutral", fixed >= 40 ? "Legendary! You out-plumbed me." : fixed >= 25 ? "Great job! That’s real plumber speed." : "Not bad! Want another round?");
    if (newBest && fixed > 0) confetti();
  }
  document.getElementById("lp-start").addEventListener("click", startLeaks);
  var lb = store.get("tw-leaks-best"); if (lb) document.getElementById("lp-best").textContent = "Best: " + lb;

  // ---------- confetti (skipped for reduced motion)
  function confetti() {
    if (reduceMotion) return;
    var c = document.createElement("canvas"); c.className = "confetti";
    c.width = innerWidth; c.height = innerHeight; document.body.appendChild(c);
    var ctx = c.getContext("2d"), cols = ["#11a6ab", "#0b3728", "#d4924a", "#e5c59a", "#ffffff"], ps = [];
    for (var i = 0; i < 120; i++) ps.push({ x: Math.random() * c.width, y: -20 - Math.random() * c.height * 0.4, vy: 2 + Math.random() * 4, vx: -2 + Math.random() * 4, s: 6 + Math.random() * 8, c: pick(cols), r: Math.random() * 6 });
    var frames = 0;
    (function loop() {
      ctx.clearRect(0, 0, c.width, c.height);
      ps.forEach(function (p) { p.x += p.vx; p.y += p.vy; p.r += 0.1; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6); ctx.restore(); });
      if (++frames < 150) requestAnimationFrame(loop); else c.remove();
    })();
  }

  newPuzzle();
  if (/[?&]debug\b/.test(location.search)) window.__pp = { grid: function () { return grid; }, turn: turn };
})();
