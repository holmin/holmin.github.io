const [command, ...args] = process.argv.slice(2);
const workerUrl = (process.env.WORKER_URL || 'https://hej-live.eightyx.workers.dev').replace(/\/$/, '');
const adminToken = process.env.ADMIN_TOKEN;

function usage() {
  console.error('Usage: node tools/invites.mjs create <name> | list | revoke <invite-url-or-token>');
}

async function api(path, options = {}) {
  const headers = { Authorization: `Bearer ${adminToken}` };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  const response = await fetch(workerUrl + path, {
    method: options.method || 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${response.status}: ${data.error || 'Request failed'}`);
  return data;
}

async function main() {
  if (!adminToken) throw new Error('Set ADMIN_TOKEN in your local environment');

  if (command === 'create') {
    const name = args.join(' ').trim();
    if (!name) {
      usage();
      process.exitCode = 1;
      return;
    }
    const data = await api('/admin/invites', { method: 'POST', body: { name } });
    console.log(data.inviteUrl);
    return;
  }

  if (command === 'list') {
    const data = await api('/admin/invites');
    for (const invite of data.invites) {
      console.log(`${invite.id}\t${invite.revoked ? 'revoked' : 'active'}\t${invite.name}`);
    }
    return;
  }

  if (command === 'revoke' && args[0]) {
    await api('/admin/revoke', { method: 'POST', body: { invite: args[0] } });
    console.log('Invite revoked');
    return;
  }

  usage();
  process.exitCode = 1;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
