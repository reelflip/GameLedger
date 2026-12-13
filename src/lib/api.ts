import { auth } from './firebase.ts';

let guestTokenMemory: string | null = null;

export function setGuestTokenMemory(token: string | null) {
  guestTokenMemory = token;
}

export async function apiFetch<T = unknown>(
  url: string,
  init: RequestInit = {},
): Promise<{ ok: boolean; status: number; data: T }> {
  await auth.authStateReady();
  const user = auth.currentUser;

  const headers = new Headers(init.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (guestTokenMemory) {
    headers.set('X-Guest-Session', guestTokenMemory);
  }
  if (user) {
    try {
      const token = await user.getIdToken();
      headers.set('Authorization', `Bearer ${token}`);
    } catch {
      // Ignore if token refresh fails
    }
  }
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...init,
    headers,
    credentials: 'include',
  });

  let parsed: unknown = {};
  const text = await res.text();
  if (text) {
    try {
      parsed = JSON.parse(text);
    } catch {
      parsed = { error: text };
    }
  }

  return {
    ok: res.ok,
    status: res.status,
    data: parsed as T,
  };
}

export async function initGuestSession(): Promise<{
  guestToken: string;
  ratedGamesCount: number;
}> {
  const res = await apiFetch<{ guestToken: string; ratedGamesCount: number }>('/api/guest/session');
  if (res.ok && res.data.guestToken) {
    guestTokenMemory = res.data.guestToken;
  }
  return res.data;
}
