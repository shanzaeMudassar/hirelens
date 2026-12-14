# HireLens API Reference

Base URL: `https://<your-backend>.up.railway.app/api` (local: `http://localhost:5000/api`)

Every response is JSON: `{ "success": true, "message"?: "...", "data": ... }`.
Errors: `{ "success": false, "message": "...", "details"?: [{ "field", "message" }] }`.

**Auth:** HR/Admin routes need the header `Authorization: Bearer <token>` (from `/auth/login`).
**n8n routes:** need `X-Api-Key: <N8N_API_KEY>`.

## Public (candidates and website)

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/health` | | Database and integration status (used by Railway health check) |
| GET | `/meta` | | Stages, job types, work modes, limits (for dropdowns) |
| GET | `/jobs` | `?q=&location=&employmentType=&workMode=&experienceLevel=&page=&limit=` | Open jobs only, paginated |
| GET | `/jobs/:idOrSlug` | | One job (draft jobs return 404) |
| POST | `/applications` | **multipart/form-data**: `jobId, name, email, phone?, location?, linkedin?, portfolio?, coverLetter?, whatsappOptIn?` + file `resume` (PDF) | Uploads the PDF to Cloudinary, extracts text, queues AI analysis, sends the confirmation email and WhatsApp message |
| GET | `/applications/status` | `?applicationId=&email=` | Candidate self-service status and timeline (no AI data) |
| POST | `/chat` | `{ message, sessionId? }` | Careers chatbot. Returns `{ sessionId, reply, source }` |
| GET | `/chat/history/:sessionId` | | Restores a website chat |
| POST | `/chat/contact` | `{ name, email, phone?, message }` | "Contact HR": emails the HR inbox via Brevo and sends an n8n event |

## Auth

| Method | Path | Body | Notes |
|---|---|---|---|
| POST | `/auth/register` | `{ name, email, password, company? }` | The **first** account becomes admin. Later sign-ups work only if `ALLOW_HR_SIGNUP=true` |
| POST | `/auth/login` | `{ email, password }` | Returns `{ token, user }` |
| GET | `/auth/me` | | Current user |
| PATCH | `/auth/me` | `{ name?, company?, phone?, avatarUrl?, currentPassword?, newPassword? }` | Profile / password |

## HR workspace (role `hr` or `admin`)

| Method | Path | Body / query | Notes |
|---|---|---|---|
| GET | `/jobs/manage/all` | `?status=&q=&page=&limit=` | All jobs with pipeline counts per stage |
| GET | `/jobs/manage/:id` | | One job with pipeline counts |
| POST | `/jobs` | `{ title, description, requiredSkills[], niceToHaveSkills?, department?, location?, employmentType?, workMode?, experienceLevel?, minExperienceYears?, responsibilities?, salary?{min,max,currency,visible}, coverImage?{url,publicId}, status?, deadline? }` | Skills may be an array or a comma-separated string |
| PATCH | `/jobs/:id` | any job fields | |
| PATCH | `/jobs/:id/status` | `{ status: "open" \| "closed" \| "draft" }` | |
| DELETE | `/jobs/:id` | | Also deletes its applications and Cloudinary files |
| GET | `/jobs/:id/ranking` | `?stage=&limit=` | **AI Ranking Board**: candidates sorted by Match Score |
| GET | `/applications` | `?jobId=&stage=&aiStatus=&minScore=&q=&sort=-score\|score\|-createdAt\|createdAt\|name&page=&limit=` | |
| GET | `/applications/:id` | | Candidate detail: resume URL, AI summary, skills, 5 questions, history, notes, notifications |
| PATCH | `/applications/:id/stage` | `{ stage, note?, notify?=true }` | Applied → Shortlisted → Interview → Offered → Hired / Rejected. Sends email and WhatsApp |
| PATCH | `/applications/bulk/stage` | `{ ids[], stage, note?, notify? }` | Bulk move |
| POST | `/applications/:id/notes` | `{ text }` | Team notes |
| DELETE | `/applications/:id/notes/:noteId` | | |
| POST | `/applications/:id/reanalyze` | | Runs the AI again |
| DELETE | `/applications/:id` | | Deletes the record and the Cloudinary PDF |
| GET | `/analytics/overview` | `?jobId=` | Totals, stage distribution, score buckets, 14-day trend, top candidates, time saved |
| POST | `/uploads/image` | multipart: `image` file + `folder` (`job-covers`/`avatars`/`company`/`misc`) | Returns a Cloudinary `url` to save on the job/user |
| DELETE | `/uploads/image` | `{ publicId }` | |
| POST | `/chat/hr` | `{ message, sessionId?, jobId?, applicationId? }` | HR Copilot with live pipeline data |

## Admin only

| Method | Path | Body | Notes |
|---|---|---|---|
| GET | `/users` | | Team list |
| POST | `/users` | `{ name, email, password, role }` | Create an HR or admin account |
| PATCH | `/users/:id` | `{ name?, role?, isActive?, company? }` | |
| DELETE | `/users/:id` | | |
| GET | `/integrations/status` | | Cloudinary, Gemini, Brevo, WAHA session, n8n |
| POST | `/integrations/test/email` | `{ to? }` | Sends a test email through Brevo |
| POST | `/integrations/test/whatsapp` | `{ to, text? }` | Sends a test WhatsApp message through WAHA |
| POST | `/integrations/test/n8n` | | Sends a `test.ping` event to n8n |

## Webhooks and n8n

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/webhooks/waha?token=<WAHA_WEBHOOK_TOKEN>` | token | WAHA sends incoming WhatsApp messages here, and the chatbot replies |
| GET | `/integrations/n8n/summary?hours=24&minScore=75` | X-Api-Key | Used by the Daily Digest workflow |
| GET | `/integrations/n8n/applications?since=&minScore=&limit=` | X-Api-Key | |
| POST | `/integrations/n8n/email` | X-Api-Key | `{ to, subject, html? \| text?, title? }`: n8n sends email through the backend's Brevo key |
| POST | `/integrations/n8n/whatsapp` | X-Api-Key | `{ to, text }` |

### Events the backend sends to n8n (`N8N_WEBHOOK_URL`)

`POST` with header `x-hirelens-secret: <N8N_WEBHOOK_SECRET>` and body `{ event, timestamp, source, data }`:

- `job.created`, `job.status_changed`: `{ jobId, title, slug, status, location, workMode, employmentType, requiredSkills, deadline, url }`
- `application.created`, `application.analyzed`, `application.stage_changed`: `{ applicationId, candidateName, candidateEmail, candidatePhone, jobId, jobTitle, stage, resumeUrl, ai: { status, score, recommendation, summary, matchedSkills, missingSkills, source }, dashboardUrl }` (+ `previousStage, note, changedBy` on stage changes)
- `chatbot.contact_request`: `{ name, email, phone, message }`
- `whatsapp.message_received`: `{ from, phone, text, hasMedia }`
- `test.ping`

## Frontend routes used in emails and alerts

The backend builds links with `FRONTEND_URL`. Your React Router app should have these routes:

| Route | Purpose |
|---|---|
| `/jobs` and `/jobs/:slug` | Careers portal / job detail and apply form |
| `/application-status?id=&email=` | Candidate status page (call `GET /applications/status`) |
| `/hr` | HR dashboard |
| `/hr/applications/:id` | Candidate detail view |
