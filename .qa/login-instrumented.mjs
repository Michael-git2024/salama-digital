// Log every document request/response around the login POST.
export default async function run(page) {
  const log = [];
  const t0 = Date.now();
  const ts = () => Date.now() - t0;
  page.on('request', (r) => { if (r.isNavigationRequest()) log.push(ts() + ' REQ nav ' + r.url().replace('http://localhost:3133', '')); });
  page.on('response', (r) => { if (r.request().isNavigationRequest()) log.push(ts() + ' RES nav ' + r.status() + ' ' + r.url().replace('http://localhost:3133', '')); });
  page.on('response', (r) => { if (r.url().includes('/api/auth/')) log.push(ts() + ' API ' + r.status() + ' ' + r.url().replace('http://localhost:3133', '')); });
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) log.push(ts() + ' NAVIGATED ' + f.url().replace('http://localhost:3133', '')); });
  page.on('pageerror', (e) => log.push(ts() + ' pageerror ' + e.message.slice(0, 120)));

  await page.goto('http://localhost:3133/app/login.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Qa-Rotated-Pass-123');
  log.push(ts() + ' CLICK');
  await page.click('#login-form button[type=submit]');
  await page.waitForTimeout(20000);
  const cookie = await page.evaluate(() => fetch('/api/auth/me', { credentials: 'same-origin' }).then((r) => r.status));
  return { finalUrl: page.url(), meAfter: cookie, log };
}
