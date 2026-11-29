// Second browser pass: an Institutional Focal Person uses the CSV import path end-to-end.
export default async function run(page, ui) {
  const out = {};
  const base = 'http://localhost:3130';
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('#salama-toast-host p')].map((p) => p.textContent));

  // Request access as a focal person through the public form.
  await page.goto(base + '/app/request-access.html');
  await page.fill('#fullName', 'Focal Person QA');
  await page.fill('#instEmail', 'focal.qa@institution.go.ke');
  await page.selectOption('#org', { index: 1 });
  await page.selectOption('#role', { label: 'Institutional Focal Person' });
  await page.fill('#password', 'Focal-Qa-Pass-123');
  await page.fill('#justification', 'Kilifi North referral mapping');
  await page.click('#request-submit');
  await page.waitForSelector('#request-success:not(.hidden)', { timeout: 15000 });
  out.requestSuccess = (await page.innerText('#request-success')).replace(/\s+/g, ' ').slice(0, 120);

  // Approve it as the admin.
  await page.goto(base + '/app/login.html');
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Qa-Rotated-Pass-123');
  await Promise.all([page.waitForURL(/\/app\//), page.click('#login-form button[type=submit]')]);
  await page.goto(base + '/app/admin.html');
  await page.waitForSelector('#pending-list [data-approve]', { timeout: 15000 });
  out.pendingNames = (await page.innerText('#pending-list')).replace(/\s+/g, ' ').slice(0, 200);
  await page.click('#pending-list [data-approve]');
  await page.waitForTimeout(1200);
  await page.evaluate(async () => {
    const users = await (await fetch('/api/users')).json();
    const focal = users.find((u) => u.username === 'focal.qa@institution.go.ke');
    await fetch('/api/users/' + focal.id + '/approve', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
  });
  await page.evaluate(async () => { await fetch('/api/auth/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); });

  // Sign in as the focal person and import a CSV.
  await page.goto(base + '/app/login.html');
  await page.fill('#email', 'focal.qa@institution.go.ke');
  await page.fill('#password', 'Focal-Qa-Pass-123');
  await Promise.all([page.waitForURL(/first-run/), page.click('#login-form button[type=submit]')]);
  await page.waitForSelector('#password-step:not(.hidden)');
  await page.fill('#current-password', 'Focal-Qa-Pass-123');
  await page.fill('#new-password', 'Focal-Qa-Pass-456');
  await page.click('#save-password');
  await page.waitForURL(/login\.html/, { timeout: 15000 });
  await page.fill('#email', 'focal.qa@institution.go.ke');
  await page.fill('#password', 'Focal-Qa-Pass-456');
  await Promise.all([page.waitForURL(/\/app\//), page.click('#login-form button[type=submit]')]);
  await page.waitForTimeout(800);
  out.focalRole = await page.evaluate(() => window.SALAMA_USER?.role);
  out.focalSeesAdmin = await page.evaluate(() => !!document.querySelector('a[href="/app/admin.html"]'));

  await page.goto(base + '/app/records.html');
  await page.waitForSelector('#records-tbody tr', { timeout: 15000 });
  const before = await page.innerText('#records-count');
  await page.click('#import-btn');
  await page.fill('#import-csv', 'study_id,county,site_type,age_band,category,referral_status\nSD-FOCAL-' + Date.now().toString().slice(-4) + ',Kilifi,Urban/Informal,35-44,Child/Forced Marriage,Not Documented');
  await page.click('#import-submit');
  await page.waitForTimeout(1600);
  out.importToast = await toasts();
  out.countBefore = before;
  out.countAfter = await page.innerText('#records-count');
  out.topRow = await page.evaluate(() => document.querySelector('#records-tbody tr')?.innerText.replace(/\s+/g, ' '));

  await page.goto(base + '/app/directory.html');
  await page.waitForSelector('#dir-grid > div', { timeout: 15000 });
  out.dirCards = await page.evaluate(() => document.querySelectorAll('#dir-grid > div').length);

  await page.goto(base + '/app/readiness.html');
  await page.waitForSelector('#readiness-list section', { timeout: 15000 });
  out.readinessSections = await page.evaluate(() => document.querySelectorAll('#readiness-list section').length);
  return out;
}











