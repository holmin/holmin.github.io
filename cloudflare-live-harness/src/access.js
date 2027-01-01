function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function validHash(value) {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}

export class Access {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;

    if (request.method === 'PUT' && path === '/invite') {
      const body = await request.json();
      if (!validHash(body.tokenHash) || typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 80) {
        return json({ error: 'Invalid invite' }, 400);
      }
      const key = `invite:${body.tokenHash}`;
      if (await this.state.storage.get(key)) return json({ error: 'Invite already exists' }, 409);
      await this.state.storage.put(key, {
        name: body.name.trim(),
        createdAt: new Date().toISOString(),
        revoked: false
      });
      return json({ ok: true }, 201);
    }

    if (request.method === 'POST' && path === '/validate') {
      const body = await request.json();
      if (!validHash(body.tokenHash)) return json({ valid: false });
      const record = await this.state.storage.get(`invite:${body.tokenHash}`);
      return json({ valid: Boolean(record && !record.revoked) });
    }

    if (request.method === 'POST' && path === '/revoke') {
      const body = await request.json();
      if (!validHash(body.tokenHash)) return json({ error: 'Invalid invite' }, 400);
      const key = `invite:${body.tokenHash}`;
      const record = await this.state.storage.get(key);
      if (!record) return json({ error: 'Invite not found' }, 404);
      await this.state.storage.put(key, {
        ...record,
        revoked: true,
        revokedAt: new Date().toISOString()
      });
      return json({ revoked: true });
    }

    if (request.method === 'GET' && path === '/invites') {
      const entries = await this.state.storage.list({ prefix: 'invite:' });
      const invites = [];
      for (const [key, record] of entries) {
        invites.push({
          id: key.slice('invite:'.length, 'invite:'.length + 12),
          name: record.name,
          createdAt: record.createdAt,
          revoked: Boolean(record.revoked)
        });
      }
      invites.sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.name.localeCompare(right.name));
      return json({ invites });
    }

    return new Response('Not found', { status: 404 });
  }
}
