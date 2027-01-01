import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { Access, Counter } from '../src/worker.js';

function storageFor(values) {
  return {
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
    },
    async list(options = {}) {
      const result = new Map();
      for (const [key, value] of values) {
        if (!options.prefix || key.startsWith(options.prefix)) result.set(key, value);
      }
      return result;
    }
  };
}

function createEnv() {
  const counters = new Map();
  const access = new Access({ storage: storageFor(new Map()) });
  const env = {
    APP_NAME: 'Test & App',
    ADMIN_TOKEN: 'test-admin-token',
    COOKIE_NAME: 'test_invite',
    COOKIE_TTL_SECONDS: '315360000'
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

  env.ACCESS = {
    idFromName() {
      return 'access';
    },
    get() {
      return { fetch: (request) => access.fetch(request) };
    }
  };

  env.COUNTERS = {
    idFromName(name) {
      return name;
    },
    get(name) {
      return {
        async fetch(request) {
          if (!counters.has(name)) {
            counters.set(name, new Counter({ storage: storageFor(new Map()) }));
          }
          return counters.get(name).fetch(request);
        }
      };
    }
  };

  return env;
}

function adminRequest(path, options = {}) {
  const headers = {};
  if (options.token !== null) headers.Authorization = `Bearer ${options.token || 'test-admin-token'}`;
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  return new Request(`https://example.test${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
}

async function createInvite(env, name = 'Samuel') {
  const response = await worker.fetch(adminRequest('/admin/invites', {
    method: 'POST',
    body: { name }
  }), env);
  assert.equal(response.status, 201);
  const data = await response.json();
  const token = new URL(data.inviteUrl).pathname.split('/').pop();
  return { response, data, token };
}

async function acceptInvite(env, token, query = '') {
  const response = await worker.fetch(new Request(`https://example.test/invite/${token}${query}`), env);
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

test('public content requires an invite and enrollment uses no password', async () => {
  const env = createEnv();
  let response = await worker.fetch(new Request('https://example.test/'), env);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('Location'), '/enroll');

  response = await worker.fetch(new Request('https://example.test/enroll'), env);
  const body = await response.text();
  assert.equal(response.status, 200);
  assert.ok(body.includes('name="invite"'));
  assert.ok(body.includes('type="text"'));
  assert.ok(!body.includes('type="password"'));

  response = await worker.fetch(new Request('https://example.test/api/counters/global'), env);
  assert.equal(response.status, 401);
});

test('admin routes require the admin token', async () => {
  const env = createEnv();
  let response = await worker.fetch(adminRequest('/admin/invites', {
    method: 'POST',
    body: { name: 'Samuel' },
    token: null
  }), env);
  assert.equal(response.status, 401);

  response = await worker.fetch(adminRequest('/admin/invites', {
    method: 'POST',
    body: { name: 'Samuel' },
    token: 'wrong'
  }), env);
  assert.equal(response.status, 401);
});

test('admin creates unique invites with long-lived automatic enrollment', async () => {
  const env = createEnv();
  const first = await createInvite(env, 'Samuel');
  const second = await createInvite(env, 'Ebba');
  assert.notEqual(first.data.inviteUrl, second.data.inviteUrl);
  assert.equal(first.token.length, 43);

  const download = await acceptInvite(env, first.token);
  assert.equal(download.response.status, 303);
  assert.equal(download.response.headers.get('Location'), '/download/app.apk');
  assert.match(download.setCookie, /HttpOnly/);
  assert.match(download.setCookie, /Secure/);
  assert.match(download.setCookie, /SameSite=Strict/);
  assert.match(download.setCookie, /Max-Age=315360000/);

  const app = await acceptInvite(env, first.token, '?app=1');
  assert.equal(app.response.headers.get('Location'), '/');
  const response = await worker.fetch(authenticated('/', app.cookie), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'asset:/');
  assert.equal(response.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.match(response.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
});

test('enrollment accepts a full invite URL and rejects an invalid one', async () => {
  const env = createEnv();
  const invite = await createInvite(env);
  let response = await worker.fetch(new Request('https://example.test/enroll', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ invite: invite.data.inviteUrl })
  }), env);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('Location'), '/');
  const cookie = (response.headers.get('Set-Cookie') || '').split(';')[0];
  response = await worker.fetch(authenticated('/', cookie), env);
  assert.equal(response.status, 200);

  response = await worker.fetch(new Request('https://example.test/enroll', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ invite: 'not-an-invite' })
  }), env);
  assert.equal(response.status, 403);
  assert.match(await response.text(), /Invalid or revoked invite/);
});

test('named counters are persistent and isolated', async () => {
  const env = createEnv();
  const invite = await createInvite(env);
  const { cookie } = await acceptInvite(env, invite.token, '?app=1');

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

test('revoking one invite immediately blocks only that invite', async () => {
  const env = createEnv();
  const samuel = await createInvite(env, 'Samuel');
  const ebba = await createInvite(env, 'Ebba');
  const samuelSession = await acceptInvite(env, samuel.token, '?app=1');
  const ebbaSession = await acceptInvite(env, ebba.token, '?app=1');

  let response = await worker.fetch(adminRequest('/admin/revoke', {
    method: 'POST',
    body: { invite: samuel.data.inviteUrl }
  }), env);
  assert.equal(response.status, 200);

  response = await worker.fetch(authenticated('/api/counters/global', samuelSession.cookie), env);
  assert.equal(response.status, 401);
  response = await worker.fetch(authenticated('/api/counters/global', ebbaSession.cookie), env);
  assert.equal(response.status, 200);
  response = await acceptInvite(env, samuel.token, '?app=1');
  assert.equal(response.response.status, 403);
});

test('a tampered invite cookie is rejected', async () => {
  const env = createEnv();
  const invite = await createInvite(env);
  const { cookie } = await acceptInvite(env, invite.token, '?app=1');
  const response = await worker.fetch(authenticated('/api/counters/global', `${cookie}tampered`), env);
  assert.equal(response.status, 401);
});

test('the APK download requires a valid invite', async () => {
  const env = createEnv();
  let response = await worker.fetch(new Request('https://example.test/download/app.apk'), env);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('Location'), '/enroll');

  const invite = await createInvite(env);
  const { cookie } = await acceptInvite(env, invite.token);
  response = await worker.fetch(authenticated('/download/app.apk', cookie), env);
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'apk');
});

test('admin list shows status without exposing raw invite tokens', async () => {
  const env = createEnv();
  const invite = await createInvite(env, 'Samuel');
  let response = await worker.fetch(adminRequest('/admin/invites'), env);
  let data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.invites.length, 1);
  assert.equal(data.invites[0].name, 'Samuel');
  assert.equal(data.invites[0].revoked, false);
  assert.equal(data.invites[0].id.length, 12);
  assert.ok(!JSON.stringify(data).includes(invite.token));

  await worker.fetch(adminRequest('/admin/revoke', {
    method: 'POST',
    body: { invite: invite.token }
  }), env);
  response = await worker.fetch(adminRequest('/admin/invites'), env);
  data = await response.json();
  assert.equal(data.invites[0].revoked, true);
});

test('unknown API routes and invalid methods do not fall through to assets', async () => {
  const env = createEnv();
  const invite = await createInvite(env);
  const { cookie } = await acceptInvite(env, invite.token, '?app=1');

  let response = await worker.fetch(authenticated('/api/unknown', cookie), env);
  assert.equal(response.status, 404);
  response = await worker.fetch(authenticated('/api/counters/global', cookie, { method: 'POST' }), env);
  assert.equal(response.status, 405);
  response = await worker.fetch(authenticated('/api/counters/not%20valid', cookie), env);
  assert.equal(response.status, 404);
});

test('the enrollment page escapes the configured app name', async () => {
  const env = createEnv();
  env.APP_NAME = '<img src=x onerror=alert(1)>&';
  const response = await worker.fetch(new Request('https://example.test/enroll'), env);
  const body = await response.text();
  assert.equal(response.status, 200);
  assert.ok(body.includes('&lt;img src=x onerror=alert(1)&gt;&amp;'));
  assert.ok(!body.includes('<img src=x'));
});
