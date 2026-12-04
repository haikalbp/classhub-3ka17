const rawBaseUrl = import.meta.env.VITE_API_URL?.trim() || '';

/**
 * Base URL API backend.
 * - Jika VITE_API_URL diatur (mis. deploy terpisah di Vercel/Netlify), gunakan URL tersebut.
 * - Jika tidak diatur di production, gunakan same-origin ('') untuk hosting satu server bersama Express.
 * - Di mode development lokal (Vite dev server), default ke http://localhost:5000.
 */
export const API_BASE_URL = (
  rawBaseUrl || (import.meta.env.DEV ? 'http://localhost:5000' : '')
).replace(/\/+$/, '');

/**
 * Bangun URL endpoint API lengkap dari path relatif (mis. '/api/dashboard').
 */
export function apiUrl(path) {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}
