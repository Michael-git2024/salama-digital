const BASE = 'http://localhost:3133';
export default async function run(page) {
  await page.goto(BASE + '/app/login.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Qa-Rotated-Pass-123');
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/\/app\/index\.html/, { timeout: 60000 });

  await page.waitForTimeout(3000);
  const api = await page.evaluate(async () => (await (await fetch('/api/auth/me', { credentials: 'same-origin' })).text()).slice(0, 300));
  const reqs = await page.evaluate(() => performance.getEntriesByType('resource').filter((r) => r.name.includes('/api/')).map((r) => r.name.replace(location.origin, '') + ' @' + Math.round(r.startTime)));
  const html = await page.evaluate(() => {
    const script = [...document.querySelectorAll('script')].map((s) => s.src.replace(location.origin, '') || '[inline ' + s.textContent.length + ']');
    return { script, hasSalamaReady: typeof window.salamaReady, hasShell: typeof window.initSalamaShell, user: window.SALAMA_USER };
  });
  return { api, reqs, html, readyState: await page.evaluate(() => document.readyState) };
}
