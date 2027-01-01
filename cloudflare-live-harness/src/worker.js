import { Access } from './access.js';
import { Counter } from './counter.js';

export { Access, Counter };

const encoder = new TextEncoder();
const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function redirect(location) {
  return new Response(null, { status: 303, headers: { Location: location } });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  })[character]);
}

function cookieName(env) {
  return env.COOKIE_NAME || 'live_invite';
}

function cookieTtl(env) {
  const configured = Number(env.COOKIE_TTL_SECONDS || 315360000);
  return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 315360000;
}

function toBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function safeEqual(left, right) {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index++) difference |= a[index] ^ b[index];
  return difference === 0;
}

function createToken() {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

async function hashToken(token) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(token));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function tokenFromInvite(value) {
  const text = String(value || '').trim();
  if (tokenPattern.test(text)) return text;
  try {
    const match = new URL(text).pathname.match(/^\/invite\/([A-Za-z0-9_-]{43})$/);
    return match ? match[1] : '';
  } catch {
    return '';
  }
}

function inviteCookie(env, token) {
  return `${cookieName(env)}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${cookieTtl(env)}`;
}

function enrollmentPage(env, status = 200) {
  const name = escapeHtml(env.APP_NAME || 'Private app');
  const error = status === 403 ? '<p>Invalid or revoked invite.</p>' : '';
  return new Response(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${name}</title>
</head>
<body>
<main>
<h1>${name}</h1>
<p>Copy your private invite link, then paste it here. You only need to do this once.</p>
${error}
<form method="post" action="/enroll">
<label>Private invite link <input type="text" name="invite" autocomplete="off" required autofocus></label>
<button type="submit">Continue</button>
</form>
</main>
</body>
</html>`, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }
  });
}

function secure(response) {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Frame-Options', 'DENY');
  if (!headers.has('Cache-Control')) headers.set('Cache-Control', 'no-cache');
  if ((headers.get('Content-Type') || '').includes('text/html')) {
    headers.set('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers
  });
}

async function accessRequest(env, path, method = 'GET', body) {
  const stub = env.ACCESS.get(env.ACCESS.idFromName('access'));
  const options = { method };
  if (body !== undefined) {
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
  }
  return stub.fetch(new Request(`https://access${path}`, options));
}

async function validateToken(env, token) {
  if (!tokenPattern.test(token)) return false;
  const response = await accessRequest(env, '/validate', 'POST', { tokenHash: await hashToken(token) });
  if (!response.ok) throw new Error('Access validation failed');
  const result = await response.json();
  return result.valid === true;
}

function sessionToken(request, env) {
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() === cookieName(env)) {
      return part.slice(separator + 1).trim();
    }
  }
  return '';
}

async function hasSession(request, env) {
  return validateToken(env, sessionToken(request, env));
}

async function completeEnrollment(env, token, app) {
  if (!await validateToken(env, token)) return enrollmentPage(env, 403);
  return new Response(null, {
    status: 303,
    headers: {
      Location: app ? '/' : '/download/app.apk',
      'Set-Cookie': inviteCookie(env, token)
    }
  });
}

function adminAuthorized(request, env) {
  const header = request.headers.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice('Bearer '.length) : '';
  return Boolean(env.ADMIN_TOKEN) && safeEqual(token, env.ADMIN_TOKEN);
}

async function adminRoute(request, env, url) {
  if (!adminAuthorized(request, env)) return json({ error: 'Unauthorized' }, 401);
  const path = url.pathname;

  if (path === '/admin/invites' && request.method === 'GET') {
    return accessRequest(env, '/invites');
  }

  if (path === '/admin/invites' && request.method === 'POST') {
    const body = await request.json();
    if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 80) {
      return json({ error: 'Invalid name' }, 400);
    }
    const name = body.name.trim();
    const token = createToken();
    const response = await accessRequest(env, '/invite', 'PUT', {
      tokenHash: await hashToken(token),
      name
    });
    if (!response.ok) return json({ error: 'Could not create invite' }, response.status);
    return json({ name, inviteUrl: new URL(`/invite/${token}`, url).href }, 201);
  }

  if (path === '/admin/revoke' && request.method === 'POST') {
    const body = await request.json();
    const token = tokenFromInvite(body.invite);
    if (!token) return json({ error: 'Invalid invite' }, 400);
    return accessRequest(env, '/revoke', 'POST', { tokenHash: await hashToken(token) });
  }

  return json({ error: 'Not found' }, 404);
}

async function counterRequest(env, name, endpoint, method) {
  const stub = env.COUNTERS.get(env.COUNTERS.idFromName(name));
  return stub.fetch(new Request(`https://counter/${endpoint}`, { method }));
}

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname;

  if (path.startsWith('/admin/')) return adminRoute(request, env, url);

  if (path === '/enroll' && request.method === 'GET') {
    if (await hasSession(request, env)) return redirect('/');
    return enrollmentPage(env);
  }

  if (path === '/enroll' && request.method === 'POST') {
    const form = await request.formData();
    return completeEnrollment(env, tokenFromInvite(form.get('invite')), true);
  }

  const invite = path.match(/^\/invite\/([A-Za-z0-9_-]{43})$/);
  if (invite && request.method === 'GET') {
    return completeEnrollment(env, invite[1], url.searchParams.get('app') === '1');
  }

  if (!await hasSession(request, env)) {
    if (path.startsWith('/api/')) return json({ error: 'Unauthorized' }, 401);
    return redirect('/enroll');
  }

  const counter = path.match(/^\/api\/counters\/([A-Za-z0-9_-]{1,64})$/);
  const increment = path.match(/^\/api\/counters\/([A-Za-z0-9_-]{1,64})\/increment$/);
  if (counter && request.method === 'GET') {
    return counterRequest(env, counter[1], 'value', 'GET');
  }
  if (increment && request.method === 'POST') {
    return counterRequest(env, increment[1], 'increment', 'POST');
  }
  if (counter || increment) return new Response('Method not allowed', { status: 405 });
  if (path.startsWith('/api/')) return json({ error: 'Not found' }, 404);

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response('Method not allowed', { status: 405 });
  }
  return env.ASSETS.fetch(request);
}

export default {
  async fetch(request, env) {
    try {
      return secure(await route(request, env));
    } catch {
      return secure(json({ error: 'Internal server error' }, 500));
    }
  }
};
