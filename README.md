# Trim Waterworks website

Pool Service & Maintenance · Plumbing · Power Washing — Sonoma & Marin Counties
(707) 508-6544 · info@trimwaterworks.com

Plain HTML/CSS/JS served by a tiny Node server (`server.js`, no dependencies, Node 18+).
Pages: Home, About, Services (+ Pool Service, Plumbing and Power Washing pages), Our Work, Free Estimate, Contact, Binx's Game (Pipeline Dash, Pipe Panic).

## Run it on your computer (optional)
    npm start        # then open http://localhost:3000

## Put an update live (GitHub + Railway)
1. Unzip the new version.
2. In your GitHub repo, click **Add file → Upload files** and drag in everything that is
   *inside* the `trim-waterworks-site` folder (server.js, package.json, railway.json, README.md,
   .gitignore and the `public` folder). Replace the old files when asked.
3. Click **Commit changes**. Railway sees the commit and redeploys by itself in 1–2 minutes.
4. Hard-refresh your site (Ctrl+Shift+R on a computer, or close and reopen the tab on a phone).

## Easy edits (no coding)
Edit these in GitHub (open the file, click the pencil, change the text, Commit). Railway updates the site.

- `public/data/site-settings.json`
  - `googleReviewUrl`: your Google "write a review" link, for the Leave a review button.
- `public/data/reviews.json`: paste real customer reviews (with their OK). They show on the home page.
- `public/data/before-after.json`: list before/after photo pairs (photos go in `public/img/work/`).
- `public/js/facts.js`: the Binx Facts list at the top. Add, edit or remove a line in quotes to change the facts. The popup shows once per visit after about 14 seconds, and from the "Need a hand?" bubble.
- `public/video/trim-waterworks-hero.mp4`: the homepage banner video. To swap it, upload a new .mp4 with the same name (H.264, under about 20 MB).

## Google reviews (automatic)
In Railway → Variables add `GOOGLE_PLACES_API_KEY` (Google Cloud, Places API (New)) and `GOOGLE_PLACE_ID`
(your business's Place ID). Your real Google rating and reviews then appear on the home page, refreshed every 6 hours.

## Where form submissions go
Every estimate and contact request goes to **info@trimwaterworks.com** and is also written
to the Railway logs (Deployments → View logs).

Railway variables (your service → **Variables**):

| Variable | What it does | Default |
|---|---|---|
| `NOTIFY_EMAIL` | Inbox for requests | info@trimwaterworks.com |
| `SITE_URL` | Your web address | https://www.trimwaterworks.com |
| `RESEND_API_KEY` + `FROM_EMAIL` | Send through Resend (most reliable) | not set |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM` | Also text each request to your phone | not set |
| `NOTIFY_SMS` | Phone that gets the text | +17075086544 |
| `FORMSUBMIT` | Set to `off` to stop using FormSubmit | on |

**Email with no setup (FormSubmit):** after deploying, send one test from your own estimate
form. FormSubmit emails info@trimwaterworks.com an "Activate Form" message — click the button.
That first test won't come through (the site will show the "please call" message); every
request after that arrives as an email.

**Resend (recommended later):** make a free account at resend.com, add the domain
trimwaterworks.com, add the DNS records Resend shows you in GoDaddy, then set
`RESEND_API_KEY` and `FROM_EMAIL` (e.g. `website@trimwaterworks.com`) in Railway.

**Texts to your phone (optional):** needs a Twilio account and a Twilio phone number
(paid, and US texting requires Twilio's business registration). Then set the three
`TWILIO_` variables.

If nothing can be delivered, the visitor sees a message asking them to call or text
(707) 508-6544 instead, so no request is lost silently.

## Estimate photos
Customers can add up to 6 photos on the Free Estimate form (resized on their phone first).
Each request email lists a private link to every photo; with Resend they are also attached.
Photos are deleted after 90 days.

**Keep photos through redeploys:** Railway wipes the server's files on every redeploy. In Railway,
open your service → **Settings → Volumes → Add Volume**, mount path `/data`, then add the variable
`UPLOAD_DIR` = `/data`. Without a volume, photo links stop working after your next update
(the rest of the email is unaffected).

## Game discount codes
Scores in Binx's Game unlock BINX3 (3%), BINX5 (5%) or BINX10 (10%). Targets:
Pipeline Dash 750 / 1,500 / 3,000 points · Pipe Panic 3 / 6 / 10 levels cleared.
Codes are entered on the estimate form and show up in the request email. Change targets in `public/js/game.js` (TIERS).

## Fonts
Barlow and Barlow Condensed (SIL Open Font License), self-hosted in `public/fonts`.
