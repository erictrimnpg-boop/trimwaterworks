# Trim Waterworks website

Pool service & maintenance, plumbing and power washing in Sonoma & Marin Counties.
(707) 508-6544 · info@trimwaterworks.com

Pages: Home, About (company overview, Eric’s story, Trimothy), Services, Free Estimate, Contact, and **Trimothy’s Game** (Pipe Panic + Leak Patrol).

No build step and no packages to install: it’s plain HTML/CSS/JS served by a tiny Node server (`server.js`).

---

## 1. Put it on GitHub (no coding needed)

1. Go to **github.com** → sign in → click **+** (top right) → **New repository**.
2. Name it `trim-waterworks-site`, keep it **Private** if you like, click **Create repository**.
3. On the new repo page click **uploading an existing file**.
4. Unzip `trim-waterworks-site.zip` on your computer, open the `trim-waterworks-site` folder, select **everything inside it** (including the `public` folder, `server.js`, `package.json`), and drag it into the GitHub page.
5. Click **Commit changes**.

## 2. Put it live on Railway

1. Go to **railway.com** → sign in with GitHub.
2. **New Project** → **Deploy from GitHub repo** → pick `trim-waterworks-site`.
3. Railway detects Node and runs `npm start` automatically. Wait for the green “Success”.
4. Open the service → **Settings** → **Networking** → **Generate Domain**. That’s your live link.
5. To use your own domain (e.g. trimwaterworks.com): **Settings → Networking → Custom Domain**, then add the DNS record Railway shows you at your domain registrar.

Every time you change a file on GitHub, Railway redeploys automatically.

## 3. Getting estimate requests by email (recommended)

Out of the box, every estimate and contact form is saved to the server log (Railway → your service → **Deployments → View logs**). To also get each one by email:

1. Make a free account at **resend.com**, add and verify your domain, and create an API key.
2. In Railway → your service → **Variables**, add:
   - `RESEND_API_KEY` = your Resend key
   - `NOTIFY_EMAIL` = `info@trimwaterworks.com`
   - `FROM_EMAIL` = something on your verified domain, e.g. `website@trimwaterworks.com`
3. Railway redeploys. Submit a test estimate on the live site and check your inbox.

## 4. Things to fill in

- `public/about.html` and `public/index.html`: swap the “Photo of Eric” boxes for a real photo (put it in `public/img/` and replace the `<div class="photo-slot">…</div>` with an `<img>`).
- Read Eric’s story on the About page and edit anything that doesn’t sound right.

## Run it on your computer (optional)

Install Node 18+ and run:

```
npm start
```

then open http://localhost:3000.

## What’s inside

```
server.js            web server + form handling (no dependencies)
package.json         tells Railway how to start the site
railway.json         Railway settings (start command + health check)
public/              everything visitors see
  index.html about.html services.html estimate.html contact.html game.html thanks.html 404.html
  css/styles.css     brand styles
  js/site.js         menu + forms
  js/game.js         Trimothy’s Game
  img/               logo, Trimothy, poses, service images
  fonts/             Barlow + Barlow Condensed (SIL Open Font License)
```
