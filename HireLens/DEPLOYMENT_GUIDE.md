# HireLens: Complete Setup & Deployment Guide

This guide takes you from the downloaded folder to a **live website** with every service your teacher listed connected. Follow the steps in order. Each step tells you **which website to open, what to click, and which value to copy where**.

> **Tip:** Open Notepad and keep a "secrets sheet" while you work. Every key or URL you copy goes there first, then into Railway, Vercel or n8n. Never post it on GitHub or WhatsApp groups.

---

## 0. Overview: what runs where

```
                ┌──────────────── Cloudflare Worker (CDN / edge cache) ─────────────────┐
 Candidate/HR   │                                                                       │
  browser  ───► Vercel (React frontend) ──► https://hirelens-api.<you>.workers.dev ──► Railway: HireLens backend (Express)
                                                                                         │  │  │  │   │
                    MongoDB Atlas (data) ◄───────────────────────────────────────────────┘  │  │  │   │
                    Cloudinary (PDF resumes + images, URLs saved in MongoDB) ◄──────────────┘  │  │   │
                    Google Gemini (AI score, questions, chatbot) ◄─────────────────────────────┘  │   │
                    Brevo (emails via HTTPS API) ◄────────────────────────────────────────────────┘   │
                    Railway: WAHA (WhatsApp) ◄──► backend webhook (WhatsApp chatbot)                  │
                    n8n (automation)  ◄── events ──────────────────────────────────────────────────────┘
                                      ──► WAHA (alerts to HR) + backend (/integrations/n8n/*)
```

| Teacher's requirement | What we use | Section |
|---|---|---|
| Database: MongoDB Atlas + Compass | Atlas M0 free cluster, Compass to view data | 3 |
| Images/assets: URL saved in DB, not in public folder | Cloudinary (resumes + images), only URLs in MongoDB | 4 |
| Website on Vercel | React (Vite) frontend | 11 |
| Backend on Railway, server on Render | Railway = main backend, Render = backup ([render.yaml](render.yaml)) | 7, 8 |
| Supabase / Neon | Postgres database for n8n when n8n runs on Render (optional) | 10C |
| Images/Videos/PDFs: Cloudinary or UploadThing | Cloudinary | 4 |
| Email service: Brevo (Gmail SMTP gets blocked) | Brevo **HTTPS API** (Railway blocks SMTP) | 6 |
| CDN: Cloudflare | Cloudflare Worker edge proxy + cache (+ DNS if you own a domain) | 12 |
| Live, not localhost | Everything is deployed | 7–12 |
| Chatbot connected to the website | Gemini chatbot `/api/chat` + `ChatWidget.jsx` + WhatsApp chatbot | 11, 9 |
| n8n as backend | Event Router + Daily Digest workflows | 10 |
| WAHA as backend | WhatsApp notifications + incoming WhatsApp chatbot | 9 |

---

## 1. Install the tools on your laptop

| Tool | Download | Why |
|---|---|---|
| **Node.js 22 LTS** | <https://nodejs.org> → "LTS" installer | Runs the backend |
| **Git** | <https://git-scm.com/download/win> | Upload code to GitHub |
| **VS Code** | <https://code.visualstudio.com> | Edit code |
| **MongoDB Compass** | <https://www.mongodb.com/try/download/compass> | View your database |
| **Postman** (optional) | <https://www.postman.com/downloads> | Test the API (`backend/docs/HireLens.postman_collection.json`) |

After installing, open a **new** PowerShell window and check:

```powershell
node -v
git --version
```

---

## 2. Put the project together

### 2.1 Final folder layout (one GitHub repository)

```
HireLens/
├── backend/                 ← given to you (complete Express API)
├── frontend/                ← YOUR React (Vite) app goes here
├── frontend-integration/    ← files to copy into frontend/ (API client, chatbot widget, vercel.json)
├── n8n/                     ← 2 workflow files to import into n8n
├── waha/                    ← WAHA variables for Railway
├── cloudflare/              ← Cloudflare Worker (CDN) code
├── render.yaml              ← Render backup deployment
├── DEPLOYMENT_GUIDE.md      ← this file
└── README.md
```

### 2.2 Create the frontend (if you don't have one yet)

```powershell
cd HireLens
npm create vite@latest frontend -- --template react
cd frontend
npm install
npm install axios react-router-dom
```

Then copy the files from `frontend-integration/` as described in [frontend-integration/README.md](frontend-integration/README.md):
`src/api/client.js`, `src/api/hirelens.js`, `src/components/ChatWidget.jsx`, `src/components/ChatWidget.css`, `vercel.json`, and rename `.env.example` to `frontend/.env`.

### 2.3 Run the backend locally (after sections 3–6 give you the keys)

```powershell
cd HireLens\backend
npm install
copy .env.example .env
notepad .env
```

Fill in `MONGODB_URI`, `JWT_SECRET`, the Cloudinary keys, `GEMINI_API_KEY`, `BREVO_API_KEY` and `EMAIL_FROM`. Generate random secrets with:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Run this once for each secret: `JWT_SECRET`, `N8N_WEBHOOK_SECRET`, `N8N_API_KEY`, `WAHA_WEBHOOK_TOKEN`, `EDGE_SECRET`, and `WAHA_API_KEY`.

```powershell
npm run seed
npm run dev
```

Open <http://localhost:5000/api/health>. You should see `"status":"ok"`. Run the frontend in a second window with `cd frontend` then `npm run dev`.

> **Self-test:** `npm run smoke` runs 52 automatic checks of the whole API against a temporary database. It needs no keys and downloads a MongoDB test binary (~65 MB) the first time.

---

## 3. MongoDB Atlas (database) + Compass

Website: <https://www.mongodb.com/cloud/atlas/register>

1. Sign up (Google login is fine) → create a **Project** called `HireLens`.
2. **Create cluster** → choose **M0 Free** → provider AWS, region close to you (e.g. Mumbai / Bahrain) → name `HireLens` → Create.
3. **Security quickstart / Database Access** → *Add New Database User* → username `hirelens_app`, click **Autogenerate Secure Password** → **copy the password** → role *Read and write to any database* → Add User.
4. **Network Access** → *Add IP Address* → **Allow access from anywhere** (`0.0.0.0/0`) → Confirm.
   *(Railway and Render change IP addresses, so this is required. The database is still protected by the user and password.)*
5. **Database → Connect → Drivers** → copy the connection string. Replace `<db_password>` with your password and add the database name `hirelens` before the `?`:
   ```
   mongodb+srv://hirelens_app:YOUR_PASSWORD@hirelens.abcde.mongodb.net/hirelens?retryWrites=true&w=majority&appName=HireLens
   ```
   → this is **`MONGODB_URI`**.
6. **Compass:** open MongoDB Compass → *New connection* → paste the same URI → Connect. After the app runs you will see the collections `users`, `jobs`, `applications`, `chatsessions`.

> If your password contains `@ : / ? #`, regenerate it (the autogenerated ones are safe).

---

## 4. Cloudinary (PDF resumes + images; only URLs stored in MongoDB)

Website: <https://cloudinary.com/users/register_free>

1. Sign up → you land on the **Dashboard / Home**.
2. Go to **Settings (gear icon) → API Keys** (or the "Go to API Keys" button on the dashboard). Copy:
   - **Cloud name** → `CLOUDINARY_CLOUD_NAME`
   - **API Key** → `CLOUDINARY_API_KEY`
   - **API Secret** (click the eye icon) → `CLOUDINARY_API_SECRET`
3. **Important for PDFs:** **Settings → Security** → find **"Allow delivery of PDF and ZIP files"** → tick it → Save.
   *(New free accounts block PDF links by default. Without this, resumes upload but the HR "view PDF" link gives 401.)*
4. Leave `CLOUDINARY_FOLDER=hirelens`. Files appear in **Media Library → hirelens/resumes** and **hirelens/job-covers**.

How it works: the browser sends the PDF to the backend → Multer keeps it **in memory** → it is streamed to Cloudinary → MongoDB stores only `resume.url` (a `https://res.cloudinary.com/...` link). Nothing is saved in a `public` folder.

> *UploadThing* is an alternative your teacher mentioned. We use Cloudinary because it also creates PDF thumbnails and optimised images through its global CDN.

---

## 5. Google Gemini API key (AI scoring + chatbot)

Website: <https://aistudio.google.com/apikey>

1. Sign in with Google → **Create API key** → choose or create a Google Cloud project → copy the key → **`GEMINI_API_KEY`**.
2. Leave `GEMINI_MODEL=gemini-flash-latest`. This alias always points to Google's newest Flash model, so the project keeps working when old models are retired. If a model is unavailable the backend tries the fallback models automatically.
3. The free tier has rate limits. The backend analyses at most 2 resumes at a time (`AI_CONCURRENCY=2`). If Gemini is down or the key is missing, a built-in **keyword scorer** is used and the app still works (the candidate shows `source: "fallback"`).

---

## 6. Brevo (email service, HTTPS API)

Website: <https://www.brevo.com> → Sign up free

Why Brevo: Gmail SMTP is for personal use and gets blocked. **Railway (Hobby) and Render (free) block outgoing SMTP ports**, so the backend sends email through Brevo's **HTTPS API**, which works everywhere.

1. Sign up and complete the onboarding questions (company name: your project).
2. **Verify a sender:** top-right menu → **Senders, Domains & Dedicated IPs → Senders → Add a sender** → name `HireLens Recruitment`, email = your email → Brevo emails you a code/link → verify.
   That email is **`EMAIL_FROM`**.
3. **API key:** top-right menu → **SMTP & API → API Keys** tab → **Generate a new API key** → name `hirelens-backend` → copy it (shown once) → **`BREVO_API_KEY`**.
4. **Allow Railway's changing IPs:** top-right menu → **Security → Authorised IPs** → **deactivate** IP blocking.
   *(Otherwise Brevo blocks the API key the first time Railway calls it from a new IP and emails you an "unrecognised IP" warning.)*
5. Set `HR_NOTIFICATION_EMAIL` = the inbox that should receive "Contact HR" chatbot messages.
6. Free plan: 300 emails/day. Check sent emails in **Transactional → Logs** (Brevo dashboard).

> Deliverability: a Gmail address as sender works for a demo but may land in spam. If you own a domain, add it in Brevo (**Senders, Domains → Domains**) and authenticate it with the DNS records Brevo shows (easy if the domain is on Cloudflare, section 12B).

---

## 7. GitHub + Railway (backend, live)

### 7.1 Push the code to GitHub

1. Create a **private** repository on <https://github.com/new> named `hirelens` (no README).
2. In PowerShell:
   ```powershell
   cd HireLens
   git init
   git add .
   git commit -m "HireLens: backend, frontend, automation"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/hirelens.git
   git push -u origin main
   ```
   The `.gitignore` already keeps `.env` and `node_modules` out of GitHub. Check on GitHub that **no `.env` file** was uploaded.

### 7.2 Deploy on Railway

Website: <https://railway.com> → **Login with GitHub**

1. **New Project → Deploy from GitHub repo** → select `hirelens` (allow Railway access to the repo if asked).
2. Click the new service → **Settings**:
   - **Source → Root Directory:** `/backend`
   - **Config-as-code → Railway config file:** `/backend/railway.json` (sets start command + health check)
3. **Variables → Raw Editor** → paste everything from your local `.env`, then change:
   ```
   NODE_ENV=production
   FRONTEND_URL=https://YOUR-APP.vercel.app      (update after section 11)
   ```
   Don't paste `PORT` (Railway sets it) or the `SEED_ADMIN_*` lines. → **Update Variables** → Railway redeploys.
4. **Settings → Networking → Generate Domain** → you get `https://hirelens-backend-production-xxxx.up.railway.app`.
5. Open `https://YOUR-RAILWAY-DOMAIN/api/health`. It should show `"database":"connected"` and the list of services that are `true`.
6. **Create the admin account** (pick one):
   - Run `npm run seed` on your laptop (your `.env` already points to Atlas) → creates the admin and 3 sample jobs, **or**
   - In Postman, run *Auth → Register*. The first account becomes admin automatically.

> Railway gives new accounts trial credit; after that the Hobby plan is paid. Check <https://railway.com/pricing>. Logs: service → **Deployments → View logs**.

---

## 8. Render (backup server for the backend)

Website: <https://render.com> → sign up with GitHub

**Option A: Blueprint (uses [render.yaml](render.yaml))**
1. **New + → Blueprint** → pick the `hirelens` repo → Render reads `render.yaml`.
2. Fill in every variable it asks for (same values as Railway). `JWT_SECRET` is generated automatically.
3. Deploy → URL like `https://hirelens-backend.onrender.com`. Check `/api/health`.

**Option B: Manual** → New + → Web Service → repo → Root Directory `backend`, Build `npm ci --omit=dev`, Start `npm start`, Instance *Free*, add the environment variables, then Health Check Path `/api/health`.

> The Render free plan sleeps after 15 minutes without traffic (the first request then takes ~50 s). Keep **Railway as the main backend** and use Render as the backup / second "server" your teacher asked for. Both use the same Atlas database.

---

## 9. WAHA (WhatsApp HTTP API) on Railway

Docs: <https://waha.devlike.pro> · Image: `devlikeapro/waha`

> Use a **spare WhatsApp number** (WAHA links like WhatsApp Web; it's an unofficial API, so don't use your main number for bulk messages).

1. In your Railway project: **+ Create → Docker Image** → `devlikeapro/waha:latest` → Deploy.
2. Service **Variables → Raw Editor** → paste [waha/waha.env.example](waha/waha.env.example) and replace:
   - `WAHA_API_KEY`: a random string. Use the **same value** as `WAHA_API_KEY` in the backend variables.
   - dashboard/swagger passwords
   - `WHATSAPP_HOOK_URL` = `https://YOUR-BACKEND-DOMAIN/api/webhooks/waha?token=YOUR_WAHA_WEBHOOK_TOKEN`
3. **Add a Volume** (right-click the service → *Attach Volume*, or Ctrl+K → "volume") → mount path **`/app/.sessions`**. This keeps the WhatsApp login after redeploys.
4. **Settings → Networking → Generate Domain** → target port **3000** → e.g. `https://waha-production-xxxx.up.railway.app`.
5. Open `https://YOUR-WAHA-DOMAIN/dashboard` → log in with the dashboard username/password → when it asks for the server, enter the WAHA URL and your `WAHA_API_KEY`.
6. **Sessions → Start `default`** → a QR code appears → on the phone: WhatsApp → **Settings → Linked devices → Link a device** → scan. The status becomes **WORKING**.
7. Backend variables on Railway:
   ```
   WAHA_URL=https://YOUR-WAHA-DOMAIN
   WAHA_API_KEY=(same as WAHA service)
   WAHA_SESSION=default
   WAHA_WEBHOOK_TOKEN=(same token you put in WHATSAPP_HOOK_URL)
   ```
8. **Test:** send "Hi, which jobs are open?" **to the linked WhatsApp number from another phone**. The AI chatbot replies. Candidates who apply with a phone number also get WhatsApp updates on every stage change.

---

## 10. n8n (automation backend)

You need an n8n instance with a public URL. Pick **one**:

**10A. Railway template (recommended):** Railway project → **+ Create → Template** → search **"n8n"** → deploy (it includes a Postgres database). Open the generated domain and create the owner account.

**10B. n8n Cloud:** <https://n8n.io> → *Get started* (free trial) → you get `https://YOURNAME.app.n8n.cloud`.

**10C. Render + Neon/Supabase (free, uses Neon/Supabase from your list):**
1. Create a free Postgres database on **Neon** (<https://neon.com>) or **Supabase** (<https://supabase.com> → Project → *Connect*), and copy host, database, user and password.
2. Render → New + → Web Service → **Existing image** `docker.n8n.io/n8nio/n8n` → Free → environment variables:
   ```
   DB_TYPE=postgresdb
   DB_POSTGRESDB_HOST=...      DB_POSTGRESDB_PORT=5432
   DB_POSTGRESDB_DATABASE=...  DB_POSTGRESDB_USER=...  DB_POSTGRESDB_PASSWORD=...
   DB_POSTGRESDB_SSL_ENABLED=true
   N8N_ENCRYPTION_KEY=(random string, never change it)
   N8N_PORT=5678
   WEBHOOK_URL=https://YOUR-N8N.onrender.com/
   GENERIC_TIMEZONE=Asia/Karachi
   ```
   Note: the free Render service sleeps, so the 9 AM digest only runs if something wakes it.

### Import and connect the workflows

1. n8n → **Workflows → Create → ⋯ menu → Import from file** → select `n8n/01-hirelens-event-router.json`. Repeat for `02-hirelens-daily-digest.json`.
2. In **each** workflow, open the **Config** node and fill in:
   | Field | Value |
   |---|---|
   | `BACKEND_URL` | `https://YOUR-BACKEND-DOMAIN` (no `/api`) |
   | `HIRELENS_API_KEY` | same as backend `N8N_API_KEY` |
   | `WAHA_URL` / `WAHA_API_KEY` / `WAHA_SESSION` | from section 9 |
   | `HR_WHATSAPP` | HR phone with country code, digits only, e.g. `923001234567` |
   | `HR_EMAIL` | HR inbox |
   | `SCORE_THRESHOLD` | `75` (alert when a candidate scores ≥ 75) |
   | `WEBHOOK_SECRET` (router only) | same as backend `N8N_WEBHOOK_SECRET` |
3. In the Event Router, open the **HireLens Events** webhook node → **Production URL** tab → copy it (looks like `https://YOUR-N8N/webhook/hirelens-events`) → Railway backend variable **`N8N_WEBHOOK_URL`**.
4. **Save** and switch each workflow to **Active** (newer n8n versions call it **Publish**). The Production URL only works on active/published workflows.
5. **Test:** log in as admin in Postman → *Admin & Integrations → Test n8n* → in n8n, **Executions** shows the run.

What the workflows do:
- **Event Router:** top candidate analysed (score ≥ threshold) → WhatsApp alert to HR via WAHA + email via Brevo. New job posted → WhatsApp announcement. Chatbot "Contact HR" → WhatsApp to HR.
- **Daily Digest:** every day at 9 AM → fetches the last 24h from the backend → HTML email + WhatsApp summary to HR.

---

## 11. Vercel (frontend, live)

Website: <https://vercel.com> → **Continue with GitHub**

1. **Add New → Project** → import the `hirelens` repo.
2. **Root Directory:** `frontend` → Framework preset **Vite** (auto-detected). Build `npm run build`, output `dist`.
3. **Environment Variables:** `VITE_API_URL` = `https://YOUR-BACKEND-DOMAIN/api` (or your Cloudflare Worker URL + `/api` after section 12).
4. **Deploy** → you get `https://hirelens-xxxx.vercel.app`.
5. Go back to **Railway → backend → Variables** → set `FRONTEND_URL=https://hirelens-xxxx.vercel.app` (no trailing slash). This allows CORS and fixes the links inside emails.
6. Open the site → the chat bubble (bottom-right) should answer questions about your open jobs.

> If you change `VITE_API_URL` later, click **Redeploy** in Vercel (Vite bakes env vars in at build time).

---

## 12. Cloudflare (CDN)

### 12A. Cloudflare Worker CDN (free, no domain needed), recommended

Website: <https://dash.cloudflare.com/sign-up>

1. Dashboard → **Workers & Pages → Create → Create Worker** (Start with "Hello World") → name `hirelens-api` → **Deploy**.
2. **Edit code** → delete everything → paste [cloudflare/worker.js](cloudflare/worker.js) → **Deploy**.
3. Worker → **Settings → Variables and Secrets → Add**:
   - `BACKEND_ORIGIN` (Text) = `https://YOUR-BACKEND-DOMAIN`
   - `CACHE_SECONDS` (Text) = `60`
   - `EDGE_SECRET` (Secret) = same random value as backend `EDGE_SECRET`
4. Your API is now also at `https://hirelens-api.YOUR-SUBDOMAIN.workers.dev/api/health`.
5. **Vercel** → change `VITE_API_URL` to `https://hirelens-api.YOUR-SUBDOMAIN.workers.dev/api` → Redeploy.
6. Check it: open `.../api/jobs` twice and look at the response header `x-edge-cache` (MISS the first time, then **HIT**). The job board is served from Cloudflare's edge.

*(Images and PDFs are also delivered through Cloudinary's CDN with `f_auto,q_auto` optimisation.)*

### 12B. If you own a domain (optional)

1. Cloudflare → **Add a domain** → change your registrar's nameservers to the two Cloudflare gives you.
2. DNS: `www` → CNAME → `cname.vercel-dns.com` (DNS only); `api` → CNAME → your Railway domain (Proxied), and add the same custom domain in Railway → Networking.
3. Add the domain in Vercel → Settings → Domains. Then update `FRONTEND_URL` and `VITE_API_URL`.

---

## 13. Final wiring checklist (where each value goes)

| Value | Railway backend | WAHA service | n8n Config node | Vercel | Cloudflare Worker |
|---|:-:|:-:|:-:|:-:|:-:|
| `MONGODB_URI` | ✔ | | | | |
| `JWT_SECRET` | ✔ | | | | |
| Cloudinary 3 keys | ✔ | | | | |
| `GEMINI_API_KEY` | ✔ | | | | |
| `BREVO_API_KEY`, `EMAIL_FROM` | ✔ | | | | |
| `FRONTEND_URL` (Vercel URL) | ✔ | | | | |
| `WAHA_API_KEY` | ✔ | ✔ | ✔ | | |
| `WAHA_URL` | ✔ | | ✔ | | |
| `WAHA_WEBHOOK_TOKEN` | ✔ | ✔ (inside `WHATSAPP_HOOK_URL`) | | | |
| `N8N_WEBHOOK_URL` | ✔ | | (copied from webhook node) | | |
| `N8N_WEBHOOK_SECRET` | ✔ | | ✔ `WEBHOOK_SECRET` | | |
| `N8N_API_KEY` | ✔ | | ✔ `HIRELENS_API_KEY` | | |
| `EDGE_SECRET` | ✔ | | | | ✔ |
| Backend URL | | | ✔ `BACKEND_URL` | ✔ `VITE_API_URL` | ✔ `BACKEND_ORIGIN` |

After setting everything, log in as admin and call **GET `/api/integrations/status`** (Postman: *Integration status*). Every service should be `true`/`ok` and WAHA `WORKING`.

---

## 14. Demo script for your presentation (end-to-end)

1. **HR** logs in → creates the job "MERN Stack Developer" → *(n8n sends a WhatsApp "New job posted")*.
2. **Candidate** opens the Vercel site → asks the chatbot "Which jobs are open?" → applies with a PDF resume and phone number.
3. Candidate receives the **Brevo email** + **WhatsApp** confirmation with the Application ID.
4. Within seconds Gemini scores the resume → HR dashboard shows **Match Score, 2-line summary, matched/missing skills and 5 tailored interview questions** → *(score ≥ 75: n8n alerts HR on WhatsApp + email)*.
5. HR opens the **AI Ranking Board** → moves the candidate **Applied → Shortlisted → Interview** with a note → the candidate gets an email + WhatsApp each time.
6. Candidate messages the WhatsApp number "What's my status?" → the WAHA chatbot answers "Interview".
7. Show **MongoDB Compass** (data + Cloudinary URLs), **Cloudinary Media Library** (the PDF), **Brevo logs**, **n8n executions**, and the `x-edge-cache: HIT` header from Cloudflare.

---

## 15. Troubleshooting

| Problem | Fix |
|---|---|
| Railway deploy fails "Missing required environment variables" | Add the variables it names. Production needs `MONGODB_URI`, `JWT_SECRET` and the 3 Cloudinary keys |
| `/api/health` shows database disconnected | Atlas → Network Access must include `0.0.0.0/0`; check the password in `MONGODB_URI` |
| Browser console: **CORS** error | `FRONTEND_URL` on Railway must exactly equal the Vercel URL (https, no trailing slash) |
| Resume PDF link gives 401 | Cloudinary → Settings → Security → allow delivery of PDF files |
| Emails not arriving | Brevo → Transactional → Logs; sender verified? Authorised IPs blocking deactivated? Check spam folder |
| AI shows `source: fallback` | `GEMINI_API_KEY` missing or invalid, or the rate limit was hit → click **re-analyze** later (`POST /applications/:id/reanalyze`) |
| WhatsApp not sent | WAHA dashboard: session must be **WORKING**; `WAHA_URL`/`WAHA_API_KEY` must match; the phone must include the country code |
| WhatsApp chatbot doesn't reply | `WHATSAPP_HOOK_URL` token must equal `WAHA_WEBHOOK_TOKEN`; check backend logs for `/api/webhooks/waha` |
| n8n never runs | Workflow must be **Active/Published**; `N8N_WEBHOOK_URL` must be the **Production** URL (not `/webhook-test/`) |
| 429 Too Many Requests | Built-in rate limiting; wait a minute |
| Page refresh on Vercel shows 404 | `frontend/vercel.json` is missing |
