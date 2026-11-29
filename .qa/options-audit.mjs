// Is the custom Allowed-Origin header on same-origin POSTs causing an OPTIONS preflight that fails?
const BASE = 'http://localhost:3133';
export default async function run(page) {
  const log = [];
  page.on('request', (r) => { if (r.url().includes('/api/') && !r.url().includes('/api/records?')) log.push('REQ ' + r.method() + ' ' + r.url().replace(BASE, '')); });
  page.on('response', (r) => { if (r.url().includes('/api/') && !r.url().includes('/api/records?')) log.push('RES ' + r.status() + ' ' + r.request().method() + ' ' + r.url().replace(BASE, '') + ' cors=' + (r.headers()['access-control-allow-origin'] || '-')); });
  page.on('requestfailed', (r) => log.push('FAILED ' + r.method() + ' ' + r.url().replace(BASE, '') + ' ' + r.failure()?.errorText));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('401')) log.push('console ' + m.text().slice(0, 200)); });

  await page.goto(BASE + '/app/login.html');
  await page.waitForTimeout(3000);
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Qa-Rotated-Pass-123');
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/\/app\/index\.html/, { timeout: 60000 });
  await page.waitForTimeout(4000);
  log.push('--- abstraction submit ---');
  await page.goto(BASE + '/app/abstraction.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#abs-study-id', { timeout: 30000 });
  await page.fill('#abs-study-id', 'SD-OPT-' + Date.now().toString().slice(-5));
  await page.click('#abs-submit');
  await page.waitForTimeout(6000);
  log.push('--- admin approve ---');
  await page.goto(BASE + '/app/users.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(5000);
  log.push('users rows: ' + await page.evaluate(() => document.querySelectorAll('#users-tbody tr').length));
  return { log };
}
