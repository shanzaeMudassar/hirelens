# Frontend integration kit (React + Vite)

These files connect **your** React frontend to the HireLens backend. They don't contain pages or UI features, only the wiring.

## Where to put each file

| File in this folder | Copy it to | What it does |
|---|---|---|
| `src/api/client.js` | `frontend/src/api/client.js` | Axios instance: base URL, JWT header, error messages |
| `src/api/hirelens.js` | `frontend/src/api/hirelens.js` | One function per backend endpoint (`jobs.list()`, `applications.apply()`, ...) |
| `src/components/ChatWidget.jsx` + `.css` | `frontend/src/components/` | Floating careers chatbot connected to `/api/chat` |
| `vercel.json` | `frontend/vercel.json` | Makes React Router pages work after a refresh on Vercel |
| `.env.example` | `frontend/.env` (rename it) | `VITE_API_URL` = backend URL ending in `/api` |

## Install and use

```powershell
cd frontend
npm install axios react-router-dom
```

```jsx
// src/App.jsx
import ChatWidget from './components/ChatWidget';
// ...your <Routes> here...
export default function App() {
  return (
    <>
      {/* your routes */}
      <ChatWidget />
    </>
  );
}
```

```jsx
// Example: apply form submit handler
import { applications } from './api/hirelens';
const res = await applications.apply({ jobId, name, email, phone }, pdfFile, setProgress);
alert(res.message); // "Application submitted successfully! ..."
```

## Routes your app should have

The backend puts these links in emails and WhatsApp alerts:

- `/jobs` and `/jobs/:slug`: careers portal and job detail with the apply form
- `/application-status?id=...&email=...`: candidate status page (`applications.status(id, email)`)
- `/hr`: HR dashboard (`analytics.overview()`)
- `/hr/applications/:id`: candidate detail (`applications.get(id)`). Embed the PDF with `<iframe src={app.resume.url} />`

## Images

Upload a picture with `uploads.image(file, 'job-covers')`. It returns `data.url` (a Cloudinary CDN link). Save that URL on the job (`coverImage: { url, publicId }`). Never put images in the `public/` folder.
