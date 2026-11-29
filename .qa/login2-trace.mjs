// Why does login land on /app/login.html instead of /app/index.html?
export default async function run(page) {
  const log = [];
  const t0 = Date.now();
  const ts = () => Date.now() - t0;
  page.on('request', (r) => { if (r.isNavigationRequest()) log.push(ts() + ' NAV-REQ ' + r.url().replace('http://localhost:3133', '')); });
  page.on('response', (r) => { if (r.isNavigationRequest?.() || r.request().isNavigationRequest()) log.push(ts() + ' NAV-RES ' + r.status() + ' ' + r.url().replace('http://localhost:3133', '')); });
  page.on('response', (r) => { if (r.url().includes('/api/auth/')) log.push(ts() + ' API ' + r.status() + ' ' + r.url().replace('http://localhost:3133', '')); });
  page.on('pageerror', (e) => log.push(ts() + ' pageerror ' + e.message.slice(0, 150)));

  await page.goto('http://localhost:3133/app/login.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Correct-Horse-9');
  page.on('dialog', (d) => { log.push(ts() + ' DIALOG ' + d.message()); d.dismiss(); });
  log.push(ts() + ' CLICK login');
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/first-run/, { timeout: 45000 });
  log.push(ts() + ' on first-run');
  await page.waitForSelector('#password-step:not(.hidden)');
  await page.fill('#current-password', 'Correct-Horse-9');
  await page.fill('#new-password', 'Qa-Rotated-Pass-123');
  await page.click('#save-password');
  await page.waitForURL((u) => u.pathname.endsWith('/login.html'), { timeout: 30000 });
  log.push(ts() + ' back on login: ' + page.url().replace('http://localhost:3133', ''));
  await page.waitForSelector('#email');
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Qa-Rotated-Pass-123');
  page.on('console', (m) => { if (m.type() === 'error') log.push(ts() + ' console ' + m.text().slice(0, 150)); });
  log.push(ts() + ' CLICK login 2');
  await page.click('#login-form button[type=submit]');
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(1500);
    log.push(ts() + ' url=' + page.url().replace('http://localhost:3133', '') + ' user=' + await page.evaluate(() => (window.SALAMA_USER ? window.SALAMA_USER.role : 'none')).catch(() => 'n/a'));
  }
  return { log };
}
