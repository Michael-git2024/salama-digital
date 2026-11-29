// Where does the password-change redirect actually land?
export default async function run(page) {
  const log = [];
  const t0 = Date.now();
  const ts = () => Date.now() - t0;
  page.on('response', (r) => { if (r.url().includes('/api/auth/') || r.request().isNavigationRequest()) log.push(ts() + ' ' + r.status() + ' ' + r.url().replace('http://localhost:3133', '')); });
  page.on('pageerror', (e) => log.push(ts() + ' pageerror ' + e.message.slice(0, 150)));

  await page.goto('http://localhost:3133/app/login.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Correct-Horse-9');
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/first-run/, { timeout: 45000 });
  await page.waitForSelector('#password-step:not(.hidden)');
  await page.fill('#current-password', 'Correct-Horse-9');
  await page.fill('#new-password', 'Qa-Rotated-Pass-123');
  log.push(ts() + ' CLICK SAVE');
  await page.click('#save-password');
  for (let i = 0; i < 10; i++) {
    await page.waitForTimeout(1500);
    log.push(ts() + ' url=' + page.url().replace('http://localhost:3133', '') + ' ready=' + JSON.stringify(await page.evaluate(() => document.readyState).catch(() => 'n/a')));
  }
  return { log };
}
