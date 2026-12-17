// Trim Waterworks: menu, footer year, reveal animations, forms
(function () {
  // fade sections in as they scroll into view
  var items = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); }
      });
    }, { rootMargin: "0px 0px -8% 0px" });
    items.forEach(function (el, i) { el.style.transitionDelay = (i % 3) * 90 + "ms"; io.observe(el); });
  } else {
    items.forEach(function (el) { el.classList.add("in"); });
  }

  // mobile menu
  var btn = document.querySelector(".menu-btn");
  var nav = document.getElementById("site-nav");
  if (btn && nav) {
    btn.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      btn.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    });
  }
  document.querySelectorAll("[data-year]").forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });


  // ---- services dropdown (click/tap; hover on desktop is CSS) ----
  document.querySelectorAll(".nav-drop .drop-btn").forEach(function (b) {
    b.addEventListener("click", function (e) {
      e.stopPropagation();
      var open = b.getAttribute("aria-expanded") !== "true";
      b.setAttribute("aria-expanded", open ? "true" : "false");
      b.parentElement.classList.toggle("open", open);
    });
  });
  document.addEventListener("click", function () {
    document.querySelectorAll(".nav-drop.open").forEach(function (d) { d.classList.remove("open"); d.querySelector(".drop-btn").setAttribute("aria-expanded", "false"); });
  });

  // ---- hero video: smaller file on phones, no motion if the visitor prefers less motion ----
  var vid = document.querySelector(".hero-video");
  if (vid) {
    var reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    var toggle = document.querySelector("[data-video-toggle]");
    if (!reduce) {
      vid.src = window.innerWidth < 760 ? vid.dataset.srcSm : vid.dataset.srcLg;
      vid.muted = true;
      vid.loop = true;
      var p = vid.play(); if (p && p.catch) p.catch(function () {});
      // belt and braces: restart if a browser ever stops at the end or stalls near it
      vid.addEventListener("ended", function () { vid.currentTime = 0; vid.play(); });
      vid.addEventListener("timeupdate", function () { if (vid.duration && vid.currentTime > vid.duration - 0.08) { vid.currentTime = 0; } });
      document.addEventListener("visibilitychange", function () { if (!document.hidden && vid.paused && !(toggle && toggle.classList.contains("paused"))) vid.play().catch(function () {}); });
    } else if (toggle) toggle.hidden = true;
    if (toggle) toggle.addEventListener("click", function () {
      if (vid.paused) { vid.play(); toggle.setAttribute("aria-label", "Pause background video"); toggle.classList.remove("paused"); }
      else { vid.pause(); toggle.setAttribute("aria-label", "Play background video"); toggle.classList.add("paused"); }
    });
  }

  // ---- "Need a hand?" helper ----
  var helper = document.querySelector("[data-helper]");
  if (helper) {
    var hb = helper.querySelector(".helper-btn"), hp = helper.querySelector(".helper-panel");
    var setH = function (open) { hp.hidden = !open; hb.setAttribute("aria-expanded", open ? "true" : "false"); helper.classList.toggle("open", open); };
    hb.addEventListener("click", function () { setH(hp.hidden); });
    helper.querySelector(".helper-x").addEventListener("click", function () { setH(false); hb.focus(); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && !hp.hidden) setH(false); });
  }

  // ---- editable settings (public/data/site-settings.json) ----
  if (document.querySelector("[data-setting], [data-review-link]")) {
    fetch("/data/site-settings.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : {}; }).then(function (cfg) {
      document.querySelectorAll("[data-setting]").forEach(function (el) {
        var v = cfg[el.dataset.setting];
        if (typeof v === "string" && v.trim()) el.textContent = v.trim();
      });
      if (cfg.poolPlanPrice && cfg.poolPlanPrice.trim()) document.querySelectorAll("[data-plan]").forEach(function (b) { b.classList.add("has-price"); });
      if (cfg.googleReviewUrl && /^https:\/\//.test(cfg.googleReviewUrl)) document.querySelectorAll("[data-review-link]").forEach(function (a) { a.href = cfg.googleReviewUrl; a.target = "_blank"; a.rel = "noopener"; a.firstChild.textContent = "Leave a Google review "; });
    }).catch(function () {});
  }

  // ---- reviews: only real ones, from Google or public/data/reviews.json ----
  var revBox = document.querySelector("[data-reviews]");
  if (revBox) {
    fetch("/api/reviews").then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.reviews || !d.reviews.length) return;
      var esc = function (t) { var x = document.createElement("div"); x.textContent = t; return x.innerHTML; };
      var cards = d.reviews.slice(0, 6).map(function (v) {
        var n = Math.max(1, Math.min(5, Math.round(v.rating || 5)));
        return '<figure class="review reveal in"><div class="stars" aria-label="' + n + ' out of 5 stars">' + "★★★★★".slice(0, n) + '<span>' + "★★★★★".slice(n) + '</span></div>' +
          '<blockquote>' + esc(v.text.length > 420 ? v.text.slice(0, 417) + "…" : v.text) + '</blockquote>' +
          '<figcaption>' + esc(v.name || "Customer") + (v.when ? ' · ' + esc(v.when) : '') + (v.source ? ' · ' + esc(v.source) : '') + '</figcaption></figure>';
      }).join("");
      revBox.insertAdjacentHTML("afterbegin", cards);
      revBox.classList.add("has-reviews");
      var badge = document.querySelector("[data-reviews-badge]");
      if (badge && d.rating) { badge.innerHTML = "<b>" + Number(d.rating).toFixed(1) + "</b> ★ on Google" + (d.count ? " · " + d.count + " reviews" : ""); badge.hidden = false; }
      if (d.url) document.querySelectorAll("[data-review-link]").forEach(function (a) { if (!/google/.test(a.href)) { a.href = d.url; a.target = "_blank"; a.rel = "noopener"; } });
    }).catch(function () {});
  }

  // ---- before & after sliders (public/data/before-after.json) ----
  var ba = document.querySelector("[data-before-after]");
  if (ba) {
    fetch("/data/before-after.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      if (!d || !d.pairs || !d.pairs.length) return;
      var safe = function (u) { return /^\/img\/[\w\/.-]+$/.test(u) ? u : ""; };
      var esc = function (t) { var x = document.createElement("div"); x.textContent = t || ""; return x.innerHTML; };
      ba.innerHTML = '<h3 class="ba-title">Before &amp; after</h3><div class="ba-grid">' + d.pairs.filter(function (p) { return safe(p.before) && safe(p.after); }).map(function (p) {
        return '<figure class="ba"><div class="ba-frame"><img src="' + safe(p.after) + '" alt="After: ' + esc(p.title) + '" loading="lazy"><div class="ba-before"><img src="' + safe(p.before) + '" alt="Before: ' + esc(p.title) + '" loading="lazy"></div>' +
          '<span class="ba-tag ba-tag-b">Before</span><span class="ba-tag ba-tag-a">After</span><input type="range" min="0" max="100" value="50" aria-label="Slide to compare before and after"></div><figcaption>' + esc(p.title) + '</figcaption></figure>';
      }).join("") + '</div>';
      ba.hidden = false;
      ba.querySelectorAll(".ba-frame").forEach(function (f) {
        var r = f.querySelector("input"), b = f.querySelector(".ba-before");
        var set = function () { b.style.clipPath = "inset(0 " + (100 - r.value) + "% 0 0)"; f.style.setProperty("--pos", r.value + "%"); };
        r.addEventListener("input", set); set();
      });
    }).catch(function () {});
  }

  // ---- portfolio: filters + lightbox ----
  var filters = document.querySelectorAll(".work-filters .chip-btn");
  filters.forEach(function (b) {
    b.addEventListener("click", function () {
      var f = b.dataset.filter;
      filters.forEach(function (x) { x.setAttribute("aria-pressed", x === b ? "true" : "false"); });
      document.querySelectorAll(".work-grid .work-tile").forEach(function (t) { t.hidden = !(f === "all" || t.dataset.cat === f); });
    });
  });
  var lb = document.getElementById("lightbox");
  if (lb) {
    var lbImg = lb.querySelector("img"), lbT = lb.querySelector("figcaption b"), lbD = lb.querySelector("figcaption span"), idx = 0, lastFocus = null;
    var visible = function () { return Array.prototype.filter.call(document.querySelectorAll(".work-open"), function (b) { return !b.closest(".work-tile").hidden; }); };
    var show = function (i) {
      var list = visible(); if (!list.length) return;
      idx = (i + list.length) % list.length; var b = list[idx];
      lbImg.src = b.dataset.full; lbImg.alt = b.dataset.title; lbT.textContent = b.dataset.title; lbD.textContent = b.dataset.desc;
    };
    var close = function () { lb.hidden = true; document.body.style.overflow = ""; if (lastFocus) lastFocus.focus(); };
    document.querySelectorAll(".work-open").forEach(function (b) {
      b.addEventListener("click", function () { lastFocus = b; show(visible().indexOf(b)); lb.hidden = false; document.body.style.overflow = "hidden"; lb.querySelector(".lb-close").focus(); });
    });
    lb.querySelector(".lb-close").addEventListener("click", close);
    lb.querySelector(".lb-prev").addEventListener("click", function () { show(idx - 1); });
    lb.querySelector(".lb-next").addEventListener("click", function () { show(idx + 1); });
    lb.addEventListener("click", function (e) { if (e.target === lb) close(); });
    document.addEventListener("keydown", function (e) {
      if (lb.hidden) return;
      if (e.key === "Escape") close(); else if (e.key === "ArrowLeft") show(idx - 1); else if (e.key === "ArrowRight") show(idx + 1);
    });
    var tx = 0;
    lb.addEventListener("touchstart", function (e) { tx = e.touches[0].clientX; }, { passive: true });
    lb.addEventListener("touchend", function (e) { var dx = e.changedTouches[0].clientX - tx; if (Math.abs(dx) > 40) show(idx + (dx < 0 ? 1 : -1)); });
  }

  // ---- game discount code: fill from ?promo= or a code won earlier on this device ----
  document.querySelectorAll('input[name="promo"]').forEach(function (promo) {
    var qp = new URLSearchParams(location.search).get("promo"), won = 0;
    try { won = JSON.parse(localStorage.getItem("tw_discount") || "0"); } catch (e) {}
    var code = (qp || (won ? "BINX" + won : "")).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    if (code) promo.value = code;
  });

  // preselect a service from ?service=pool on the estimate page
  var params = new URLSearchParams(location.search);
  var pre = params.get("service");
  if (pre) {
    var box = document.querySelector('input[data-key="' + pre.replace(/[^a-z-]/g, "") + '"]');
    if (box) box.checked = true;
  }

  // ---- photo uploads on the estimate form: shrink each photo in the browser, keep up to 6 ----
  var MAX_PHOTOS = 6;
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var max = 1600, w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, max / Math.max(w, h));
        var c = document.createElement("canvas");
        c.width = Math.round(w * k); c.height = Math.round(h * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve({ name: (file.name || "photo").replace(/\.[^.]+$/, "") + ".jpg", type: "image/jpeg", data: c.toDataURL("image/jpeg", 0.82) });
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error("unreadable")); };
      img.src = url;
    });
  }
  document.querySelectorAll(".photo-field").forEach(function (field) {
    var input = field.querySelector(".photo-input"), list = field.querySelector(".photo-list"), drop = field.querySelector(".photo-drop");
    var form = field.closest("form");
    form._photos = [];
    function render(msg) {
      list.innerHTML = "";
      form._photos.forEach(function (p, i) {
        var d = document.createElement("div"); d.className = "photo-thumb";
        var im = document.createElement("img"); im.src = p.data; im.alt = "Photo " + (i + 1);
        var b = document.createElement("button"); b.type = "button"; b.setAttribute("aria-label", "Remove photo " + (i + 1)); b.textContent = "×";
        b.addEventListener("click", function () { form._photos.splice(i, 1); render(); });
        d.appendChild(im); d.appendChild(b); list.appendChild(d);
      });
      if (form._photos.length || msg) {
        var n = document.createElement("p"); n.className = "photo-note";
        n.textContent = (form._photos.length ? form._photos.length + " of " + MAX_PHOTOS + " photos added. " : "") + (msg || "");
        list.appendChild(n);
      }
    }
    function add(files) {
      var room = MAX_PHOTOS - form._photos.length, picked = Array.prototype.slice.call(files || []).filter(function (f) { return /^image\//.test(f.type) || /\.(heic|heif)$/i.test(f.name); });
      var skipped = Math.max(0, picked.length - room);
      picked = picked.slice(0, Math.max(0, room));
      if (!picked.length) { render(skipped ? "That’s the limit of " + MAX_PHOTOS + " photos." : ""); return; }
      render("Adding photos…");
      var failed = 0;
      Promise.all(picked.map(function (f) { return shrink(f).catch(function () { failed++; return null; }); })).then(function (out) {
        out.forEach(function (p) { if (p) form._photos.push(p); });
        var msg = [];
        if (failed) msg.push(failed + " photo" + (failed > 1 ? "s" : "") + " couldn’t be read. Try a screenshot of it, or text it to (707) 508-6544.");
        if (skipped) msg.push("That’s the limit of " + MAX_PHOTOS + " photos.");
        render(msg.join(" "));
      });
      input.value = "";
    }
    input.addEventListener("change", function () { add(input.files); });
    ["dragenter", "dragover"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add("drag"); }); });
    ["dragleave", "drop"].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove("drag"); }); });
    drop.addEventListener("drop", function (e) { add(e.dataTransfer && e.dataTransfer.files); });
  });

  // forms: send as JSON, show the result in place; without JavaScript they still post normally
  document.querySelectorAll(".js-form").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var status = form.querySelector(".form-status");
      var submit = form.querySelector('[type="submit"]');
      var data = {};
      new FormData(form).forEach(function (value, key) {
        if (typeof value !== "string") return;
        if (key === "services") (data.services = data.services || []).push(value);
        else data[key] = value;
      });
      if (form._photos && form._photos.length) data.photos = form._photos;
      if (!String(data.name || "").trim()) {
        status.className = "form-status err";
        status.textContent = "Please add your name.";
        form.querySelector('[name="name"]').focus();
        return;
      }
      if (!String(data.phone || "").trim() && !String(data.email || "").trim()) {
        status.className = "form-status err";
        status.textContent = "Please add a phone number or an email so we can reach you.";
        form.querySelector('[name="phone"]').focus();
        return;
      }
      submit.disabled = true;
      status.className = "form-status";
      status.textContent = data.photos ? "Sending your request and " + data.photos.length + " photo" + (data.photos.length > 1 ? "s" : "") + "…" : "Sending…";
      fetch(form.dataset.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      })
        .then(function (r) {
          return r.json().catch(function () {
            return { ok: false };
          });
        })
        .then(function (res) {
          if (res.ok) {
            form.reset();
            if (form._photos) { form._photos.length = 0; var pl = form.querySelector(".photo-list"); if (pl) pl.innerHTML = ""; }
            status.className = "form-status ok";
            status.textContent = "Thanks! Your request is in. Eric will get back to you soon.";
          } else {
            status.className = "form-status err";
            status.textContent = res.error || "Something went wrong. Please call (707) 508-6544.";
          }
        })
        .catch(function () {
          status.className = "form-status err";
          status.textContent = "Couldn’t send right now. Please call (707) 508-6544 or email info@trimwaterworks.com.";
        })
        .finally(function () {
          submit.disabled = false;
        });
    });
  });
})();
