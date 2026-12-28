import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { Counter } from '../src/worker.js';

function createEnv() {
  const instances = new Map();
  const env = {
    APP_NAME: 'Test & App',
    APP_PASSCODE: 'correct horse',
    SESSION_SECRET: 'test-session-secret',
    COOKIE_NAME: 'test_session',
    SESSION_TTL_SECONDS: '3600'
  };

  env.ASSETS = {
    async fetch(request) {
      const path = new URL(request.url).pathname;
      if (path === '/download/app.apk') {
        return new Response('apk', {
          headers: { 'Content-Type': 'application/vnd.android.package-archive' }
        });
      }
      return new Response(`asset:${path}`, {
        headers: { 'Content-Type': 'text/html; charset=utf-8' }
      });
    }
  };

  env.COUNTERS = {
    idFromName(name) {
      return name;
    },
    get(name) {
      return {
        async fetch(request) {
          if (!instances.has(name)) {
            const values = new Map();
            const storage = {
              async get(key) {
                return values.get(key);
              },
              async put(key, value) {
                values.set(key, value);
              },
              async transaction(callback) {
                return callback({
                  get: async (key) => values.get(key),
                  put: async (key, value) => values.set(key, value)
                });
              }
            };
            instances.set(name, new Counter({ storage }));
          }
          return instances.get(name).fetch(request);
        }
      };
    }
  };

  return env;
}

async function login(env, passcode = 'correct horse') {
  const response = await worker.fetch(new Request('https://example.test/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ passcode })
  }), env);
  const setCookie = response.headers.get('Set-Cookie') || '';
  return { response, cookie: setCookie.split(';')[0], setCookie };
}

function authenticated(path, cookie, options = {}) {
  return new Request(`https://example.test${path}`, {
    ...options,
    headers: {
      ...(options.headers || {}),
      Cookie: cookie
    }
  });
}

test('static content and APIs require a session', async () => {
  const env = createEnv();
  let response = await worker.fetch(new Request('https://example.test/'), env);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('Location'), '/login');

  response = await worker.fetch(new Request('https://example.test/api/counters/global'), env);
  assert.equal(response.status, 401);
});

test('login rejects a wrong passcode and creates a secure session', async () => {
  const env = createEnv();
  const rejected = await login(env, 'wrong');
  assert.equal(rejected.response.status, 401);
  assert.equal(rejected.setCookie, '');

  const accepted = await login(env);
  assert.equal(accepted.response.status, 303);
  assert.equal(accepted.response.headers.get('Location'), '/');
  assert.match(accepted.setCookie, /HttpOnly/);
  assert.match(accepted.setCookie, /Secure/);
  assert.match(accepted.setCookie, /SameSite=Strict/);
  assert.match(accepted.setCookie, /Max-Age=3600/);

  const response = await worker.fetch(authenticated('/', accepted.cookie), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'asset:/');
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.match(response.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
});

test('a tampered session is rejected', async () => {
  const env = createEnv();
  const { cookie } = await login(env);
  const response = await worker.fetch(authenticated('/api/counters/global', `${cookie}tampered`), env);
  assert.equal(response.status, 401);
});

test('named counters are persistent and isolated', async () => {
  const env = createEnv();
  const { cookie } = await login(env);

  let response = await worker.fetch(authenticated('/api/counters/global', cookie), env);
  assert.deepEqual(await response.json(), { value: 0 });

  response = await worker.fetch(authenticated('/api/counters/global/increment', cookie, { method: 'POST' }), env);
  assert.deepEqual(await response.json(), { value: 1 });
  response = await worker.fetch(authenticated('/api/counters/global/increment', cookie, { method: 'POST' }), env);
  assert.deepEqual(await response.json(), { value: 2 });

  response = await worker.fetch(authenticated('/api/counters/global', cookie), env);
  assert.deepEqual(await response.json(), { value: 2 });
  response = await worker.fetch(authenticated('/api/counters/other', cookie), env);
  assert.deepEqual(await response.json(), { value: 0 });
});

test('the APK download is behind the same session check', async () => {
  const env = createEnv();
  let response = await worker.fetch(new Request('https://example.test/download/app.apk'), env);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('Location'), '/login');

  const { cookie } = await login(env);
  response = await worker.fetch(authenticated('/download/app.apk', cookie), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'apk');
});

test('unknown API routes and invalid methods do not fall through to assets', async () => {
  const env = createEnv();
  const { cookie } = await login(env);

  let response = await worker.fetch(authenticated('/api/unknown', cookie), env);
  assert.equal(response.status, 404);
  response = await worker.fetch(authenticated('/api/counters/global', cookie, { method: 'POST' }), env);
  assert.equal(response.status, 405);
  response = await worker.fetch(authenticated('/api/counters/not%20valid', cookie), env);
  assert.equal(response.status, 404);
});

test('logout clears the session cookie', async () => {
  const env = createEnv();
  const response = await worker.fetch(new Request('https://example.test/logout', { method: 'POST' }), env);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('Location'), '/login');
  assert.match(response.headers.get('Set-Cookie'), /Max-Age=0/);
});

test('the login page escapes the configured app name', async () => {
  const env = createEnv();
  env.APP_NAME = '<img src=x onerror=alert(1)>&';
  const response = await worker.fetch(new Request('https://example.test/login'), env);
  const body = await response.text();
  assert.equal(response.status, 200);
  assert.ok(body.includes('&lt;img src=x onerror=alert(1)&gt;&amp;'));
  assert.ok(!body.includes('<img src=x'));
});
