// Measures server-side response time and whether the login request actually completes.
const base = 'http://localhost:3129';
async function timed(label, fn) {
  const t = Date.now();
  const r = await fn();
  console.log(label, r, (Date.now() - t) + 'ms');
}
await timed('GET login.html', async () => (await fetch(base + '/app/login.html')).status);
await timed('GET shell.js', async () => (await fetch(base + '/app/js/shell.js')).status);
await timed('POST login', async () => {
  const res = await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'sysadmin', password: 'Correct-Horse-9' }) });
  return res.status + ' ' + (res.headers.get('set-cookie') || '').slice(0, 30);
});
await timed('GET me', async () => (await fetch(base + '/api/auth/me')).status);
