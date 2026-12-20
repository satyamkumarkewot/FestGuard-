import axios from 'axios';

function resolveBaseURL() {
  const raw = (import.meta.env.VITE_API_URL || '').trim();
  if (!raw) return '/api';
  const cleaned = raw.replace(/\/+$/, '');
  return cleaned.endsWith('/api') ? cleaned : `${cleaned}/api`;
}

const api = axios.create({
  baseURL: resolveBaseURL(),
  timeout: 45000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('festguard_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => {
    const ct = res.headers?.['content-type'] || '';
    if (typeof res.data === 'string' && ct.includes('text/html')) {
      return Promise.reject(
        new Error('API endpoint returned HTML instead of JSON. Check VITE_API_URL in your deployment environment variables.')
      );
    }
    return res;
  },
  (err) => {
    if (err.response?.status === 401 && !window.location.pathname.startsWith('/login')) {
      localStorage.removeItem('festguard_token');
      localStorage.removeItem('festguard_user');
      window.dispatchEvent(new Event('festguard:unauthorized'));
    }
    return Promise.reject(err);
  }
);

export default api;
