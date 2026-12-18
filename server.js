// Trim Waterworks website server.
// Zero dependencies: runs on Node 18+ with `npm start` (Railway runs this automatically).
//
// Estimate and contact forms POST to /api/estimate and /api/contact.
// Every request is also printed to the server log (Railway > Deployments > View logs).
//
// WHERE SUBMISSIONS GO (set these in Railway > your service > Variables):
//   NOTIFY_EMAIL   inbox for requests. Default: info@trimwaterworks.com
//   Email option A (no account): FormSubmit is used automatically. The first request triggers
//                  an "Activate form" email to NOTIFY_EMAIL; click it once and every request after
//                  that arrives as an email.
//   Email option B (recommended for the long run): Resend.
//     RESEND_API_KEY  your API key from resend.com
//     FROM_EMAIL      a sender on a domain you verified in Resend, e.g. website@trimwaterworks.com
//   Text messages to your phone (optional, Twilio):
//     TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM (your Twilio number, e.g. +17075550123)
//     NOTIFY_SMS      phone that gets the text. Default: +17075086544
//   SITE_URL       your site address. Default: https://www.trimwaterworks.com
//   FORMSUBMIT     set to "off" to stop using FormSubmit
//   Google reviews (optional): GOOGLE_PLACES_API_KEY and GOOGLE_PLACE_ID show your real Google reviews
//                  on the homepage. Without them, reviews come from public/data/reviews.json.
//   UPLOAD_DIR     where estimate photos are saved. Default: ./uploads. On Railway, add a Volume
//                  mounted at /data and set UPLOAD_DIR=/data so photos survive redeploys.
//
// Estimate photos: each email lists a private link to every photo (and Resend also attaches them).
// Photos are deleted automatically after 90 days.

const http = require("http");
const fs = require("fs");
const path = require("path");

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, "public");
const crypto = require("crypto");
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || path.join(__dirname, "uploads"));
const MAX_PHOTOS = 6, MAX_PHOTO_BYTES = 6 * 1024 * 1024, KEEP_DAYS = 90;
try { fs.mkdirSync(UPLOAD_DIR, { recursive: true }); } catch (e) { console.error("Cannot create upload folder:", e.message); }

// Accepts [{name, type, data: "data:image/jpeg;base64,..."}], keeps real JPEG/PNG/WebP images only.
function savePhotos(list) {
  const saved = [];
  for (const p of [].concat(list || []).slice(0, MAX_PHOTOS)) {
    try {
      const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(p && p.data || ""));
      if (!m) continue;
      const buf = Buffer.from(m[2], "base64");
      if (!buf.length || buf.length > MAX_PHOTO_BYTES) continue;
      const isJpg = buf[0] === 0xff && buf[1] === 0xd8, isPng = buf.slice(0, 4).toString("hex") === "89504e47",
        isWebp = buf.slice(0, 4).toString() === "RIFF" && buf.slice(8, 12).toString() === "WEBP";
      const ext = isJpg ? "jpg" : isPng ? "png" : isWebp ? "webp" : null;
      if (!ext) continue;
      const id = crypto.randomBytes(16).toString("hex") + "." + ext;
      fs.writeFileSync(path.join(UPLOAD_DIR, id), buf);
      saved.push({ id, ext, buf, url: `${SITE_URL}/uploads/${id}` });
    } catch (e) {
      console.error("Photo save error:", e.message);
    }
  }
  return saved;
}
function cleanupUploads() {
  fs.readdir(UPLOAD_DIR, (err, files) => {
    if (err) return;
    const cutoff = Date.now() - KEEP_DAYS * 864e5;
    files.forEach((f) => fs.stat(path.join(UPLOAD_DIR, f), (e, st) => { if (!e && st.mtimeMs < cutoff) fs.unlink(path.join(UPLOAD_DIR, f), () => {}); }));
  });
}
cleanupUploads();
setInterval(cleanupUploads, 864e5).unref();
function serveUpload(req, res) {
  const m = /^\/uploads\/([a-f0-9]{32}\.(jpg|png|webp))$/.exec(req.url.split("?")[0]);
  if (!m) return send(res, 404, "Not found", "text/plain");
  fs.readFile(path.join(UPLOAD_DIR, m[1]), (err, data) => {
    if (err) return send(res, 404, "Photo not found (photos are kept for 90 days)", "text/plain");
    send(res, 200, data, m[2] === "jpg" ? "image/jpeg" : "image/" + m[2], { "Cache-Control": "private, max-age=86400", "X-Robots-Tag": "noindex" });
  });
}

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".mp4": "video/mp4",
};

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "X-Frame-Options": "SAMEORIGIN",
};

// Pretty URLs: /services -> public/services.html
function resolveFile(urlPath) {
  let p = decodeURIComponent(urlPath.split("?")[0]);
  if (p === "/") p = "/index.html";
  if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
  if (!path.extname(p)) p += ".html";
  const full = path.normalize(path.join(PUBLIC_DIR, p));
  if (!full.startsWith(PUBLIC_DIR)) return null; // block path traversal
  return full;
}

function send(res, status, body, type, extra = {}) {
  res.writeHead(status, { "Content-Type": type, ...SECURITY_HEADERS, ...extra });
  res.end(body);
}

function serveStatic(req, res) {
  const file = resolveFile(req.url);
  if (!file) return send(res, 400, "Bad request", "text/plain");
  fs.stat(file, (se, stat) => {
    const lastMod = se ? null : stat.mtime.toUTCString();
    // video: answer byte-range requests (Safari and iPhone need this to play the hero video)
    if (!se && path.extname(file).toLowerCase() === ".mp4") {
      const size = stat.size, range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || "");
      const head = { "Content-Type": "video/mp4", "Accept-Ranges": "bytes", "Cache-Control": "public, max-age=86400", ...SECURITY_HEADERS };
      if (range) {
        let start = range[1] === "" ? size - Number(range[2]) : Number(range[1]);
        let end = range[1] !== "" && range[2] !== "" ? Number(range[2]) : size - 1;
        if (isNaN(start) || start < 0 || start >= size || end < start) { res.writeHead(416, { "Content-Range": `bytes */${size}`, ...SECURITY_HEADERS }); return res.end(); }
        end = Math.min(end, size - 1);
        res.writeHead(206, { ...head, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": end - start + 1 });
        if (req.method === "HEAD") return res.end();
        return fs.createReadStream(file, { start, end }).pipe(res);
      }
      res.writeHead(200, { ...head, "Content-Length": size });
      if (req.method === "HEAD") return res.end();
      return fs.createReadStream(file).pipe(res);
    }
    if (lastMod && req.headers["if-modified-since"] === lastMod) {
      res.writeHead(304, { ...SECURITY_HEADERS, "Last-Modified": lastMod });
      return res.end();
    }
  fs.readFile(file, (err, data) => {
    if (err) {
      const notFound = path.join(PUBLIC_DIR, "404.html");
      return fs.readFile(notFound, (e2, d2) =>
        send(res, 404, e2 ? "Not found" : d2, "text/html; charset=utf-8")
      );
    }
    const ext = path.extname(file).toLowerCase();
    // HTML always rechecks; fonts keep a week; images, CSS and JS recheck after an hour so updates show up quickly
    const cache = ext === ".html" ? "no-cache" : ext === ".woff2" ? "public, max-age=604800" : "public, max-age=3600, must-revalidate";
    send(res, 200, data, TYPES[ext] || "application/octet-stream", { "Cache-Control": cache, ...(lastMod ? { "Last-Modified": lastMod } : {}) });
  });
  });
}

// --- simple in-memory rate limit: 5 submissions per IP per 10 minutes
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  list.push(now);
  hits.set(ip, list);
  return list.length > 5;
}

function readBody(req, limit = 40000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("too large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function parseForm(raw, contentType) {
  if ((contentType || "").includes("application/json")) return JSON.parse(raw || "{}");
  const params = new URLSearchParams(raw);
  const out = Object.fromEntries(params);
  out.services = params.getAll("services");
  out._html = true; // plain form post (no JavaScript): answer with a page, not JSON
  return out;
}

const clean = (v, max = 2000) => String(v == null ? "" : v).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max);
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const NOTIFY_EMAIL = process.env.NOTIFY_EMAIL || "info@trimwaterworks.com";
const NOTIFY_SMS = process.env.NOTIFY_SMS || "+17075086544";
const SITE_URL = (process.env.SITE_URL || "https://www.trimwaterworks.com").replace(/\/$/, "");
const timeout = (ms) => (AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined);

async function viaResend(subject, fields, photos = []) {
  const { RESEND_API_KEY, FROM_EMAIL } = process.env;
  if (!RESEND_API_KEY || !FROM_EMAIL) return false;
  const html = `<h2>${escapeHtml(subject)}</h2><table cellpadding="6">${Object.entries(fields)
    .map(([k, v]) => `<tr><td><b>${escapeHtml(k)}</b></td><td>${escapeHtml(String(v)).replace(/\n/g, "<br>")}</td></tr>`)
    .join("")}</table>`;
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: FROM_EMAIL,
        to: [NOTIFY_EMAIL],
        reply_to: fields.Email && fields.Email !== "-" ? fields.Email : undefined,
        subject,
        html,
        text: Object.entries(fields).map(([k, v]) => `${k}: ${v}`).join("\n"),
        attachments: photos.length ? photos.map((p, i) => ({ filename: `photo-${i + 1}.${p.ext}`, content: p.buf.toString("base64") })) : undefined,
      }),
      signal: timeout(10000),
    });
    if (!r.ok) { console.error("Resend failed:", r.status, await r.text()); return false; }
    return true;
  } catch (e) {
    console.error("Resend error:", e.message);
    return false;
  }
}

async function viaFormSubmit(subject, fields) {
  if ((process.env.FORMSUBMIT || "").toLowerCase() === "off") return false;
  try {
    const body = { _subject: subject, _template: "table", _captcha: "false", ...fields };
    if (fields.Email && fields.Email !== "-") body._replyto = fields.Email;
    const r = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(NOTIFY_EMAIL)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json", Origin: SITE_URL, Referer: SITE_URL + "/" },
      body: JSON.stringify(body),
      signal: timeout(12000),
    });
    const j = await r.json().catch(() => ({}));
    const ok = r.ok && (j.success === true || j.success === "true");
    if (!ok) console.error("FormSubmit did not deliver:", r.status, JSON.stringify(j).slice(0, 300));
    return ok;
  } catch (e) {
    console.error("FormSubmit error:", e.message);
    return false;
  }
}

async function viaTwilio(text) {
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM: from } = process.env;
  if (!sid || !token || !from) return false;
  try {
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
      method: "POST",
      headers: { Authorization: "Basic " + Buffer.from(`${sid}:${token}`).toString("base64"), "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ To: NOTIFY_SMS, From: from, Body: text.slice(0, 1500) }).toString(),
      signal: timeout(10000),
    });
    if (!r.ok) { console.error("Twilio failed:", r.status, await r.text()); return false; }
    return true;
  } catch (e) {
    console.error("Twilio error:", e.message);
    return false;
  }
}

// Sends the request by email (Resend first, FormSubmit as backup) and by text if Twilio is set up.
// Returns true if at least one of them got through.
async function notify(subject, fields, photos = []) {
  const lines = Object.entries(fields).map(([k, v]) => `${k}: ${v}`);
  console.log(`\n=== ${subject} ===\n${lines.join("\n")}\n`);
  const sms = viaTwilio(`${subject}\n${lines.filter((l) => !l.endsWith(": -")).join("\n")}`);
  let emailed = await viaResend(subject, fields, photos);
  if (!emailed) emailed = await viaFormSubmit(subject, fields);
  const texted = await sms;
  console.log(`Delivery: email ${emailed ? "sent" : "NOT sent"}, text ${texted ? "sent" : "not sent"}`);
  return emailed || texted;
}


// ---- reviews: real Google reviews when configured, otherwise public/data/reviews.json ----
let reviewCache = { at: 0, data: null };
async function getReviews() {
  if (reviewCache.data && Date.now() - reviewCache.at < 6 * 3600e3) return reviewCache.data;
  const { GOOGLE_PLACES_API_KEY: key, GOOGLE_PLACE_ID: placeId } = process.env;
  let data = null;
  if (key && placeId) {
    try {
      const r = await fetch(`https://places.googleapis.com/v1/places/${encodeURIComponent(placeId)}`, {
        headers: { "X-Goog-Api-Key": key, "X-Goog-FieldMask": "rating,userRatingCount,reviews,googleMapsUri" },
        signal: timeout(8000),
      });
      if (r.ok) {
        const j = await r.json();
        data = {
          source: "google", rating: j.rating || null, count: j.userRatingCount || 0, url: j.googleMapsUri || "",
          reviews: (j.reviews || []).map((v) => ({
            name: (v.authorAttribution && v.authorAttribution.displayName) || "Google user",
            photo: (v.authorAttribution && v.authorAttribution.photoUri) || "",
            rating: v.rating || 5, text: (v.text && v.text.text) || (v.originalText && v.originalText.text) || "",
            when: v.relativePublishTimeDescription || "", source: "Google",
          })).filter((v) => v.text),
        };
      } else console.error("Google reviews failed:", r.status, (await r.text()).slice(0, 200));
    } catch (e) { console.error("Google reviews error:", e.message); }
  }
  if (!data) {
    try {
      const j = JSON.parse(fs.readFileSync(path.join(PUBLIC_DIR, "data", "reviews.json"), "utf8"));
      data = { source: "site", reviews: (j.reviews || []).filter((v) => v && v.text) };
    } catch { data = { source: "site", reviews: [] }; }
  }
  reviewCache = { at: Date.now(), data };
  return data;
}

async function handleForm(req, res, kind) {
  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
  let html = false;
  const json = (status, obj) => {
    if (html) {
      if (obj.ok) return send(res, 303, "", "text/plain", { Location: "/thanks" });
      return send(res, status, `<p>${escapeHtml(obj.error)}</p><p><a href="javascript:history.back()">Go back</a></p>`, TYPES[".html"]);
    }
    send(res, status, JSON.stringify(obj), TYPES[".json"]);
  };
  if (rateLimited(ip)) return json(429, { ok: false, error: "Too many requests. Please call (707) 508-6544." });
  let data;
  try {
    data = parseForm(await readBody(req, kind === "estimate" ? 14 * 1024 * 1024 : 40000), req.headers["content-type"]);
    html = !!data._html;
  } catch {
    return json(400, { ok: false, error: "Something went wrong. Please try again." });
  }
  if (clean(data.company_website)) return json(200, { ok: true }); // honeypot: bots fill this hidden field

  const name = clean(data.name, 120);
  const phone = clean(data.phone, 40);
  const email = clean(data.email, 160);
  const message = clean(data.message, 3000);
  if (!name || (!phone && !email)) {
    return json(400, { ok: false, error: "Please add your name and a phone number or email." });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return json(400, { ok: false, error: "That email address doesn’t look right." });
  }
  const fields = { Name: name, Phone: phone || "-", Email: email || "-" };
  let delivered = false;
  if (kind === "estimate") {
    const services = [].concat(data.services || []).map((s) => clean(s, 60)).filter(Boolean);
    Object.assign(fields, {
      Address: clean(data.address, 200) || "-",
      City: clean(data.city, 80) || "-",
      Services: services.join(", ") || clean(data.service, 60) || "-",
      "Best way to reach": clean(data.contact_pref, 20) || "-",
      "Game discount": (() => {
        const code = clean(data.promo, 12).toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (!code) return "-";
        const pct = { BINX3: 3, BINX5: 5, BINX10: 10 }[code];
        return pct ? `${code} (${pct}% off, won in Binx's Game)` : `${code} (not a recognized code)`;
      })(),
      Details: message || "-",
    });
    const photos = savePhotos(data.photos);
    const tried = Array.isArray(data.photos) ? Math.min(data.photos.length, MAX_PHOTOS) : 0;
    if (tried) {
      fields.Photos = photos.length
        ? photos.map((p, i) => `Photo ${i + 1}: ${p.url}`).join("\n")
        : "The customer tried to attach photos but none could be read.";
      if (photos.length && photos.length < tried) fields.Photos += `\n(${tried - photos.length} photo(s) could not be read)`;
    }
    delivered = await notify(`New free estimate request from ${name}${photos.length ? ` (${photos.length} photo${photos.length > 1 ? "s" : ""})` : ""}`, fields, photos);
  } else {
    fields.Message = message || "-";
    delivered = await notify(`New website message from ${name}`, fields);
  }
  if (!delivered) {
    return json(502, { ok: false, error: "Sorry, we couldn’t send that right now. Please call or text (707) 508-6544 or email info@trimwaterworks.com." });
  }
  json(200, { ok: true });
}

const server = http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/api/estimate") return handleForm(req, res, "estimate");
  if (req.method === "POST" && req.url === "/api/contact") return handleForm(req, res, "contact");
  if (req.url === "/health") return send(res, 200, "ok", "text/plain");
  if (req.method === "GET" && req.url.split("?")[0] === "/api/reviews") {
    return getReviews().then((d) => send(res, 200, JSON.stringify(d), "application/json; charset=utf-8", { "Cache-Control": "public, max-age=600" }));
  }
  if ((req.method === "GET" || req.method === "HEAD") && req.url.startsWith("/uploads/")) return serveUpload(req, res);
  if (req.method === "GET" || req.method === "HEAD") return serveStatic(req, res);
  send(res, 405, "Method not allowed", "text/plain");
});

server.listen(PORT, () => console.log(`Trim Waterworks site running on port ${PORT}`));
