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

  // preselect a service from ?service=pool on the estimate page
  var params = new URLSearchParams(location.search);
  var pre = params.get("service");
  if (pre) {
    var box = document.querySelector('input[data-key="' + pre.replace(/[^a-z-]/g, "") + '"]');
    if (box) box.checked = true;
  }

  // forms: send as JSON, show the result in place; without JavaScript they still post normally
  document.querySelectorAll(".js-form").forEach(function (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var status = form.querySelector(".form-status");
      var submit = form.querySelector('[type="submit"]');
      var data = {};
      new FormData(form).forEach(function (value, key) {
        if (key === "services") (data.services = data.services || []).push(value);
        else data[key] = value;
      });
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
      status.textContent = "Sending…";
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
