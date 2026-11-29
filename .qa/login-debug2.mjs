export default async function run(page) {
  const log = [];
  page.on('console', (m) => log.push(m.type() + ': ' + m.text().slice(0, 200)));
  page.on('pageerror', (e) => log.push('pageerror: ' + e.message.slice(0, 200)));
  page.on('response', (r) => { if (r.status() >= 400) log.push('http' + r.status() + ' ' + r.url()); });
  const base = 'http://localhost:3131';
  await page.goto(base + '/app/login.html');
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Correct-Horse-9');
  await page.click('#login-form button[type=submit]');
  await page.waitForTimeout(8000);
  const state = await page.evaluate(() => ({
    url: location.href,
    cookie: document.cookie,
    error: document.getElementById('login-error')?.textContent,
    btnDisabled: document.querySelector('#login-form button[type=submit]')?.disabled,
  }));
  const me = await page.evaluate(async () => { const r = await fetch('/api/auth/me'); return r.status + ' ' + (await r.text()).slice(0, 200); });
  return { state, me, log };
}
