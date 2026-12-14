// Axios instance that talks to the HireLens backend.
// Put VITE_API_URL in frontend/.env (local) and in Vercel -> Settings -> Environment Variables.
import axios from 'axios';

export const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const TOKEN_KEY = 'hirelens_token';

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

const api = axios.create({ baseURL: API_URL, timeout: 60000 });

// Attach the JWT to every request
api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Unwrap { success, data } and turn errors into readable messages
api.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const status = error.response?.status;
    const message = error.response?.data?.message || error.message || 'Network error';
    if (status === 401) {
      tokenStore.clear();
      window.dispatchEvent(new Event('hirelens:logout'));
    }
    return Promise.reject(Object.assign(new Error(message), { status, details: error.response?.data?.details }));
  },
);

export default api;
