const base = 'http://localhost:3113';
let cookie = '';
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  const set = res.headers.getSetCookie?.() || [];
  if (set.length) cookie = set[0].split(';')[0];
  const text = await res.text();
  return { status: res.status, body: text };
}
const PW = 'Correct-Horse-9';
const FINAL = 'Dbg-Rotated-Pass-123';
console.log('login', (await api('/api/auth/login', { method: 'POST', body: { username: 'sysadmin', password: PW } })).status);
console.log('change', await api('/api/auth/change-password', { method: 'POST', body: { currentPassword: PW, newPassword: FINAL } }));
cookie = '';
console.log('relogin', (await api('/api/auth/login', { method: 'POST', body: { username: 'sysadmin', password: FINAL } })).status);
console.log('me', await api('/api/auth/me'));
console.log('records', await api('/api/records'));
