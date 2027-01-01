function json(value, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

export class Counter {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    if (request.method === 'GET' && path === '/value') {
      return json({ value: await this.read() });
    }
    if (request.method === 'POST' && path === '/increment') {
      const value = await this.state.storage.transaction(async (transaction) => {
        const current = (await transaction.get('value')) || 0;
        const next = current + 1;
        await transaction.put('value', next);
        return next;
      });
      return json({ value });
    }
    return new Response('Not found', { status: 404 });
  }

  async read() {
    return (await this.state.storage.get('value')) || 0;
  }
}
