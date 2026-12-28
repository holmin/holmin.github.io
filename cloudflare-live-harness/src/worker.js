import { Counter } from './counter.js';

export { Counter };

const encoder = new TextEncoder();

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
  return env.COOKIE_NAME || 'live_session';
}

function sessionTtl(env) {
  const configured = Number(env.SESSION_TTL_SECONDS || 604800);
  return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 604800;
}

function toBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value) {
  const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '='));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}

async function sign(value, secret) {
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return toBase64Url(new Uint8Array(signature));
}

function safeEqual(left, right) {
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index++) difference |= a[index] ^ b[index];
  return difference === 0;
}

async function createSession(env) {
  const payload = toBase64Url(encoder.encode(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + sessionTtl(env),
    nonce: crypto.randomUUID()
  })));
  return `${payload}.${await sign(payload, env.SESSION_SECRET)}`;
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
  if (!env.SESSION_SECRET) return false;
  try {
    const parts = sessionToken(request, env).split('.');
    if (parts.length !== 2 || !parts[0] || !parts[1]) return false;
    const expected = await sign(parts[0], env.SESSION_SECRET);
    if (!safeEqual(parts[1], expected)) return false;
    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(parts[0])));
    return typeof payload.exp === 'number' && payload.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

function sessionCookie(env, token) {
  return `${cookieName(env)}=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=${sessionTtl(env)}`;
}

function clearedSessionCookie(env) {
  return `${cookieName(env)}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`;
}

function loginPage(env, status = 200) {
  const name = escapeHtml(env.APP_NAME || 'Private app');
  const error = status === 401 ? '<p>Invalid passcode.</p>' : '';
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
${error}
<form method="post" action="/login">
<label>Passcode <input type="password" name="passcode" autocomplete="current-password" required autofocus></label>
<button type="submit">Sign in</button>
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

async function counterRequest(env, name, endpoint, method) {
  const stub = env.COUNTERS.get(env.COUNTERS.idFromName(name));
  return stub.fetch(new Request(`https://counter/${endpoint}`, { method }));
}

async function route(request, env) {
  const path = new URL(request.url).pathname;

  if (path === '/login' && request.method === 'GET') {
    if (await hasSession(request, env)) return redirect('/');
    return loginPage(env);
  }

  if (path === '/login' && request.method === 'POST') {
    if (!env.APP_PASSCODE || !env.SESSION_SECRET) {
      return new Response('Server is not configured', { status: 503 });
    }
    const form = await request.formData();
    if (form.get('passcode') !== env.APP_PASSCODE) return loginPage(env, 401);
    const token = await createSession(env);
    return new Response(null, {
      status: 303,
      headers: {
        Location: '/',
        'Set-Cookie': sessionCookie(env, token)
      }
    });
  }

  if (path === '/logout' && request.method === 'POST') {
    return new Response(null, {
      status: 303,
      headers: {
        Location: '/login',
        'Set-Cookie': clearedSessionCookie(env)
      }
    });
  }

  if (!await hasSession(request, env)) {
    if (path.startsWith('/api/')) return json({ error: 'Unauthorized' }, 401);
    return redirect('/login');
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
