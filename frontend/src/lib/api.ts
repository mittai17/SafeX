export const API_BASE = process.env.NEXT_PUBLIC_API_BASE || 'http://localhost:8000';

export const buildApiUrl = (path: string) => {
    if (path.startsWith('http')) return path;
    if (!path.startsWith('/')) return `${API_BASE}/${path}`;
    return `${API_BASE}${path}`;
};

export const getToken = () => {
    if (typeof window === 'undefined') return null;
    return localStorage.getItem('token');
};

type ApiFetchOptions = RequestInit & {
    auth?: boolean;
    json?: any;
};

export async function apiFetch(path: string, options: ApiFetchOptions = {}) {
    const { auth, json, headers, ...rest } = options;
    const finalHeaders = new Headers(headers || {});
    if (json !== undefined && !finalHeaders.has('Content-Type')) {
        finalHeaders.set('Content-Type', 'application/json');
    }
    if (auth) {
        const token = getToken();
        if (token) {
            finalHeaders.set('Authorization', `Bearer ${token}`);
        }
    }
    const body = json !== undefined ? JSON.stringify(json) : rest.body;
    return fetch(buildApiUrl(path), {
        ...rest,
        headers: finalHeaders,
        body
    });
}
