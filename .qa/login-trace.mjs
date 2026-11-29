export default async function run(page) {
  const log = [];
  page.on('response', (r) => { if (r.url().includes('/api/auth/')) log.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace('http://localhost:3133', '') + ' cookies=' + (r.request().headers()['cookie'] || 'none')); });
  page.on('console', (m) => { if (m.type() === 'error') log.push('console: ' + m.text().slice(0, 160)); });
  page.on('pageerror', (e) => log.push('pageerror: ' + e.message.slice(0, 160)));
  await page.goto('http://localhost:3133/app/login.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Qa-Rotated-Pass-123');
  await page.click('#login-form button[type=submit]');
  await page.waitForTimeout(15000);
  return { url: page.url(), log };
}
