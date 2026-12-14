// Every backend endpoint as a ready-to-use function.
// Each call resolves to the backend JSON: { success, message?, data }.
import api, { tokenStore } from './client';

/* ---------- Auth ---------- */
export const auth = {
  async login(email, password) {
    const res = await api.post('/auth/login', { email, password });
    tokenStore.set(res.data.token);
    return res.data.user;
  },
  async register({ name, email, password, company }) {
    const res = await api.post('/auth/register', { name, email, password, company });
    tokenStore.set(res.data.token);
    return res.data.user;
  },
  me: () => api.get('/auth/me'),
  updateMe: (body) => api.patch('/auth/me', body),
  logout: () => tokenStore.clear(),
  isLoggedIn: () => Boolean(tokenStore.get()),
};

/* ---------- Meta (dropdown values) ---------- */
export const meta = () => api.get('/meta');

/* ---------- Jobs ---------- */
export const jobs = {
  // public careers page: { q, location, employmentType, workMode, experienceLevel, page, limit }
  list: (params) => api.get('/jobs', { params }),
  get: (idOrSlug) => api.get(`/jobs/${idOrSlug}`),
  // HR job manager
  listAll: (params) => api.get('/jobs/manage/all', { params }),
  getManaged: (id) => api.get(`/jobs/manage/${id}`),
  create: (job) => api.post('/jobs', job),
  update: (id, job) => api.patch(`/jobs/${id}`, job),
  setStatus: (id, status) => api.patch(`/jobs/${id}/status`, { status }),
  remove: (id) => api.delete(`/jobs/${id}`),
  ranking: (id, params) => api.get(`/jobs/${id}/ranking`, { params }), // AI Ranking Board
};

/* ---------- Applications ---------- */
export const applications = {
  /**
   * Public apply form.
   * fields: { jobId, name, email, phone?, location?, linkedin?, portfolio?, coverLetter?, whatsappOptIn? }
   * file:   the PDF File object from <input type="file" accept="application/pdf">
   */
  apply(fields, file, onProgress) {
    const form = new FormData();
    Object.entries(fields).forEach(([k, v]) => v !== undefined && v !== null && form.append(k, v));
    form.append('resume', file);
    return api.post('/applications', form, {
      onUploadProgress: (e) => onProgress && e.total && onProgress(Math.round((e.loaded / e.total) * 100)),
    });
  },
  status: (applicationId, email) => api.get('/applications/status', { params: { applicationId, email } }),
  // HR
  list: (params) => api.get('/applications', { params }), // { jobId, stage, aiStatus, minScore, q, sort, page, limit }
  get: (id) => api.get(`/applications/${id}`),
  updateStage: (id, stage, note = '', notify = true) => api.patch(`/applications/${id}/stage`, { stage, note, notify }),
  bulkStage: (ids, stage, note = '', notify = true) => api.patch('/applications/bulk/stage', { ids, stage, note, notify }),
  addNote: (id, text) => api.post(`/applications/${id}/notes`, { text }),
  deleteNote: (id, noteId) => api.delete(`/applications/${id}/notes/${noteId}`),
  reanalyze: (id) => api.post(`/applications/${id}/reanalyze`),
  remove: (id) => api.delete(`/applications/${id}`),
};

/* ---------- Analytics ---------- */
export const analytics = {
  overview: (jobId) => api.get('/analytics/overview', { params: jobId ? { jobId } : {} }),
};

/* ---------- Uploads (Cloudinary; save the returned url in your job/user) ---------- */
export const uploads = {
  image(file, folder = 'job-covers') {
    const form = new FormData();
    form.append('folder', folder);
    form.append('image', file);
    return api.post('/uploads/image', form);
  },
  deleteImage: (publicId) => api.delete('/uploads/image', { data: { publicId } }),
};

/* ---------- Chatbot ---------- */
export const chat = {
  send: (message, sessionId) => api.post('/chat', { message, sessionId }),
  history: (sessionId) => api.get(`/chat/history/${sessionId}`),
  contactHr: ({ name, email, phone, message, sessionId }) => api.post('/chat/contact', { name, email, phone, message, sessionId }),
  hr: (message, { sessionId, jobId, applicationId } = {}) => api.post('/chat/hr', { message, sessionId, jobId, applicationId }),
};

/* ---------- Users (admin) ---------- */
export const users = {
  list: () => api.get('/users'),
  create: (user) => api.post('/users', user),
  update: (id, body) => api.patch(`/users/${id}`, body),
  remove: (id) => api.delete(`/users/${id}`),
};

/* ---------- Integrations (admin) ---------- */
export const integrations = {
  status: () => api.get('/integrations/status'),
  testEmail: (to) => api.post('/integrations/test/email', { to }),
  testWhatsapp: (to, text) => api.post('/integrations/test/whatsapp', { to, text }),
  testN8n: () => api.post('/integrations/test/n8n'),
};
