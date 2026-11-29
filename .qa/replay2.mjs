// Start at a neutral page, then navigate to /app/index.html exactly as the login redirect does.
const BASE = 'http://localhost:3133';
export default async function run(page) {
  const log = [];
  await page.goto(BASE + '/app/login.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Qa-Rotated-Pass-123');
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/\/app\/index\.html/, { timeout: 60000 });
  log.push('landed: ' + page.url());

  await page.goto(BASE + '/app/records.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(6000);
  log.push('records: ' + page.url() + ' shellChildren=' + await page.evaluate(() => document.getElementById('salama-shell')?.children.length));

  await page.goto(BASE + '/app/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(6000);
  log.push('index: ' + page.url() + ' shellChildren=' + await page.evaluate(() => document.getElementById('salama-shell')?.children.length));

  await page.evaluate(() => { location.href = '/app/index.html'; });
  await page.waitForTimeout(8000);
  log.push('index again via location: ' + page.url() + ' shellChildren=' + await page.evaluate(() => document.getElementById('salama-shell')?.children.length));
  return { log };
}
