export default async function run(page) {
  const log = [];
  page.on('console', (m) => log.push('console:' + m.type() + ':' + m.text().slice(0, 120)));
  page.on('pageerror', (e) => log.push('pageerror:' + e.message.slice(0, 160)));
  page.on('requestfailed', (r) => log.push('failed:' + r.url()));
  page.on('response', (r) => { if (r.status() >= 400) log.push('http' + r.status() + ':' + r.url()); });

  const base = 'http://localhost:3129';
  await page.goto(base + '/app/login.html');
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Correct-Horse-9');
  const t = Date.now();
  await page.click('#login-form button[type=submit]');
  await page.waitForTimeout(6000);
  return { url: page.url(), elapsed: Date.now() - t, log };
}
