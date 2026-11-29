const BASE = 'http://localhost:3133';
const j = async (p, body) => {
  const r = await fetch(BASE + p, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
  return r.status + ' ' + (await r.text()).slice(0, 120);
};
console.log('wrong pw:', await j('/api/auth/login', { username: 'sysadmin', password: 'wrong-password-12' }));
console.log('right pw:', await j('/api/auth/login', { username: 'sysadmin', password: 'Correct-Horse-9' }));
console.log('right pw again:', await j('/api/auth/login', { username: 'sysadmin', password: 'Correct-Horse-9' }));
