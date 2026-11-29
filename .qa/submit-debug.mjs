export default async function run(page) {
  const log = [];
  page.on('response', (r) => { if (r.url().includes('/api/')) log.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace('http://localhost:3132', '')); });
  page.on('pageerror', (e) => log.push('pageerror ' + e.message.slice(0, 200)));
  page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('401')) log.push('console ' + m.text().slice(0, 200)); });
  await page.goto('http://localhost:3132/app/login.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(6000);
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Correct-Horse-9');
  await page.click('#login-form button[type=submit]');
  await page.waitForTimeout(12000);
  const state = await page.evaluate(() => ({
    url: location.href,
    error: document.getElementById('login-error')?.textContent || null,
    disabled: document.querySelector('#login-form button[type=submit]')?.disabled,
  }));
  return { state, log };
}
