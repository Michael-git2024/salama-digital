// Focused: login form submit → where do we end up?
const BASE = 'http://localhost:3133';
export default async function run(page) {
  const log = [];
  const t0 = Date.now();
  const ts = () => Date.now() - t0;
  page.on('request', (r) => { if (r.isNavigationRequest()) log.push(ts() + ' NAV-REQ ' + r.url().replace(BASE, '')); });
  page.on('response', (r) => { if (r.request().isNavigationRequest()) log.push(ts() + ' NAV-RES ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  page.on('response', (r) => { if (r.url().includes('/api/auth/')) log.push(ts() + ' API ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  page.on('pageerror', (e) => log.push(ts() + ' pageerror ' + e.message.slice(0, 160)));

  for (const [email, pw] of [['sysadmin', 'Correct-Horse-9'], ['sysadmin', 'Qa-Rotated-Pass-123']]) {
    await page.goto(BASE + '/app/login.html', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);
    // Still signed in from the previous iteration: sign out so /me is not re-routed to first-run.
    await page.evaluate(() => fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' }));
    await page.fill('#email', email);
    await page.fill('#password', pw);
    log.push(ts() + ' CLICK as ' + email + '/' + pw);
    await page.click('#login-form button[type=submit]');
    await page.waitForTimeout(12000);
    log.push(ts() + ' url=' + page.url().replace(BASE, '') + ' err=' + await page.evaluate(() => document.getElementById('login-error')?.textContent || ''));
  }
  return { log };
}
