/** Signs in to the gateway as the local administrator (AUTH_LOCAL_USERS) and returns a JSON API caller. */
import { readFileSync } from 'fs';

const ORIGIN = (process.env.GATEWAY_URL || 'http://localhost:3010').replace(/\/$/, '');

function localAdmin() {
  const line = readFileSync('apps/auth-service/.env', 'utf8').match(/^AUTH_LOCAL_USERS=(.+)$/m)?.[1];
  const admin = JSON.parse(line || '[]').find((u) => (u.roles || []).includes('admin'));
  if (!admin) throw new Error('No user with the admin role in AUTH_LOCAL_USERS (apps/auth-service/.env)');
  return admin;
}

export async function adminApi() {
  const { username, password } = localAdmin();
  const login = await fetch(`${ORIGIN}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });
  if (!login.ok) throw new Error(`Administrator sign-in failed (${login.status})`);
  const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

  return async (method, path, body) => {
    const res = await fetch(`${ORIGIN}/api/v1${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', cookie },
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path} → ${res.status} ${text.slice(0, 300)}`);
    const json = text ? JSON.parse(text) : null;
    return json && typeof json === 'object' && 'data' in json && 'success' in json ? json.data : json;
  };
}
