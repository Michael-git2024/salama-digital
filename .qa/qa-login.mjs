// Steps 0–2: guard, first-run password change, second login, admin controls. Prints a JSON report.
const BASE = 'http://localhost:3133';
export default async function run(page) {
  const out = {};
  const log = [];
  const t0 = Date.now();
  const ts = () => Date.now() - t0;

  await page.goto(BASE + '/app/records.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForURL((u) => u.pathname.endsWith('/login.html'), { timeout: 30000 });
  out.guardedRedirect = page.url().replace(BASE, '');
  log.push(ts() + ' guarded redirect ok');

  await page.waitForSelector('#email');
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Correct-Horse-9');
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/first-run/, { timeout: 45000 });
  await page.waitForSelector('#password-step:not(.hidden)', { timeout: 20000 });
  out.firstRunShown = true;
  log.push(ts() + ' first-run shown');

  await page.fill('#current-password', 'Correct-Horse-9');
  await page.fill('#new-password', 'Qa-Rotated-Pass-123');
  await page.click('#save-password');
  await page.waitForURL((u) => u.pathname.endsWith('/login.html'), { timeout: 30000 });
  log.push(ts() + ' back on login');

  await page.waitForSelector('#email');
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Qa-Rotated-Pass-123');
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/\/app\/index\.html/, { timeout: 60000 });
  log.push(ts() + ' landed on index');
  await page.waitForFunction(() => window.SALAMA_USER && window.SALAMA_USER.role, null, { timeout: 30000 });
  out.signedInAs = await page.evaluate(() => window.SALAMA_USER.displayName + ' / ' + window.SALAMA_USER.role);
  await page.waitForSelector('#metrics-grid[aria-busy="false"]', { timeout: 20000 });
  out.overviewEmptyState = (await page.innerText('#metrics-grid')).replace(/\s+/g, ' ');
  out.chartEmpty = (await page.innerText('#chart-body')).replace(/\s+/g, ' ').slice(0, 100);
  out.snapshotStatus = await page.innerText('#snapshot-status');

  await page.goto(BASE + '/app/records.html', { waitUntil: 'domcontentloaded' });
  await page.waitForSelector('#records-empty:not(.hidden)', { timeout: 30000 });
  out.emptyState = (await page.innerText('#records-empty')).replace(/\s+/g, ' ').slice(0, 200);
  out.adminNavVisible = await page.evaluate(() => !!document.querySelector('a[href="/app/admin.html"]'));
  out.newRecordLinkVisible = await page.evaluate(() => !document.getElementById('new-record-link').classList.contains('hidden'));
  out.importBtnVisible = await page.evaluate(() => !document.getElementById('import-btn').classList.contains('hidden'));
  return { out, log };
}
