const counter = document.querySelector('#counter');
const increment = document.querySelector('#increment');
const status = document.querySelector('#status');

async function request(path, options) {
  const response = await fetch(path, options);
  if (response.status === 401) {
    window.location.assign('/enroll');
    throw new Error('Unauthorized');
  }
  if (!response.ok) throw new Error('Request failed');
  return response.json();
}

function showError() {
  status.textContent = 'Could not update the counter.';
}

async function refresh() {
  const data = await request('/api/counters/global');
  counter.textContent = data.value;
  status.textContent = '';
}

increment.addEventListener('click', async () => {
  increment.disabled = true;
  try {
    const data = await request('/api/counters/global/increment', { method: 'POST' });
    counter.textContent = data.value;
    status.textContent = '';
  } catch {
    showError();
  } finally {
    increment.disabled = false;
  }
});

refresh().catch(showError);
