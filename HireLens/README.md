# HireLens: AI-Assisted Recruitment & Resume Screening Portal

A B2B hiring platform for small software houses: candidates apply with PDF resumes on a public careers portal. The backend reads each PDF, scores it against the job with Google Gemini (0–100 % Match Score, 2-line summary, matched and missing skills), writes 5 tailored interview questions, and automates candidate emails and WhatsApp messages as HR moves people through the pipeline.

**Team:** Mehak Fatima (FA24-BCS-051) · Shanzae Mudassar (FA24-BCS-153)

## What's in this repository

| Folder / file | Contents |
|---|---|
| [backend/](backend) | Complete Node.js + Express 5 REST API (MongoDB/Mongoose, JWT + bcrypt, Multer, pdf-parse, Gemini, Brevo, WAHA, n8n, Cloudinary) |
| [frontend-integration/](frontend-integration) | Drop-in files for your React (Vite) app: API client, every endpoint as a function, chatbot widget, `vercel.json` |
| [n8n/](n8n) | Importable workflows: **Event Router** (HR alerts) and **Daily HR Digest** |
| [waha/](waha) | WAHA (WhatsApp HTTP API) variables for Railway |
| [cloudflare/](cloudflare) | Cloudflare Worker: edge cache/CDN in front of the API |
| [render.yaml](render.yaml) | Render Blueprint (backup backend server) |
| [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md) | **Step-by-step setup of every website** (Atlas, Cloudinary, Gemini, Brevo, Railway, Render, WAHA, n8n, Vercel, Cloudflare) |
| [PROJECT_SUMMARY.docx](PROJECT_SUMMARY.docx) / `.pdf` | One-page project document (editable Word + PDF) |
| [backend/docs/API.md](backend/docs/API.md) | API reference |
| [backend/docs/HireLens.postman_collection.json](backend/docs/HireLens.postman_collection.json) | Postman collection for testing every endpoint |

## Quick start (local)

```powershell
cd backend
npm install
copy .env.example .env      # then fill in the keys (see DEPLOYMENT_GUIDE.md)
npm run seed                # admin account + 3 sample jobs
npm run dev                 # http://localhost:5000/api/health
npm run smoke               # 52 automatic end-to-end checks (temporary database, no keys needed)
```

## Backend structure

```
backend/src
├── server.js            start-up, DB connection, graceful shutdown
├── app.js               security (helmet, CORS, rate limits), routes, error handling
├── config/              env.js (all settings), db.js (MongoDB Atlas), constants.js
├── models/              User, Job, Application, ChatSession
├── middleware/          auth (JWT, roles, API key), upload (Multer → memory), validate (zod), rateLimit, error
├── validators/          request schemas
├── controllers/         auth, user, job, application, analytics, upload, chat, webhook, integration
├── routes/              REST endpoints (see docs/API.md)
├── services/            ai (Gemini), pdf (pdf-parse), storage (Cloudinary), email (Brevo/SMTP),
│                        whatsapp (WAHA), n8n, chatbot, analysis queue, notifications
└── templates/           HTML email templates
```

## Key features (backend)

- **Public careers portal API:** search/filter open jobs, apply with a PDF resume, check status with Application ID + email.
- **AI Resume Parser & Fit Scorer:** pdf-parse text extraction → Gemini structured JSON → Match Score, summary, matched/missing skills, strengths/concerns, recommendation. Includes a keyword-based fallback and prompt-injection protection.
- **Context-aware interview questions:** 5 per candidate (3 technical on their projects and gaps, 2 behavioral).
- **Pipeline automation:** Applied → Shortlisted → Interview → Offered → Hired / Rejected, with stage history, team notes, bulk moves, and an email (Brevo) + WhatsApp (WAHA) on every change.
- **HR dashboard data:** analytics overview, AI Ranking Board, candidate detail, job manager, user management.
- **Chatbot:** website widget + WhatsApp chatbot (open jobs, how to apply, status lookup) + HR Copilot. "Contact HR" sends an email through Brevo.
- **Automation:** events to n8n (`job.created`, `application.analyzed`, `application.stage_changed`, ...), plus secure endpoints n8n can call back.
- **Security:** bcrypt passwords, JWT role-based routes, zod validation, MongoDB operator stripping, rate limits, helmet, strict CORS, PDF magic-byte check, secrets only in environment variables.
