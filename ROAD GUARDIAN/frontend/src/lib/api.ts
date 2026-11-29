import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: Attach JWT and handle FormData
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('rg_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  // When submitting FormData (e.g. image uploads), let the browser calculate multipart boundary
  if (config.data instanceof FormData) {
    delete config.headers['Content-Type'];
  }

  return config;
});

// Response interceptor: Handle 401 Unauthorized gracefully
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      const requestUrl = err.config?.url || '';
      const isAuthEndpoint =
        requestUrl.includes('/auth/login') ||
        requestUrl.includes('/auth/register') ||
        requestUrl.includes('/auth/forgot-password');

      // Do NOT hard reload or redirect if failing login/registration/forgot-password
      if (!isAuthEndpoint) {
        localStorage.removeItem('rg_token');
        localStorage.removeItem('rg_user');

        if (typeof window !== 'undefined' && !window.location.pathname.startsWith('/login')) {
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(err);
  }
);

/**
 * Resolves relative uploaded asset paths (like /uploads/...) to fully qualified URLs
 * when VITE_API_URL is configured to a non-proxied external domain.
 */
export function getImageUrl(path?: string | null): string {
  if (!path) return '';
  if (path.startsWith('http://') || path.startsWith('https://')) return path;

  const envUrl = (import.meta.env.VITE_API_URL as string | undefined) || '';
  if (envUrl && envUrl.startsWith('http')) {
    const backendRoot = envUrl.replace(/\/api\/?$/, '');
    return `${backendRoot}${path.startsWith('/') ? '' : '/'}${path}`;
  }

  return path;
}

/**
 * Extracts a user-friendly error message from Axios errors
 */
export function getApiErrorMessage(err: unknown, fallback = 'An unexpected error occurred'): string {
  if (!err || typeof err !== 'object') return fallback;
  const axiosErr = err as { response?: { data?: { error?: string; errors?: Array<{ msg?: string }> } } };
  return axiosErr.response?.data?.error || axiosErr.response?.data?.errors?.[0]?.msg || fallback;
}

export default api;
