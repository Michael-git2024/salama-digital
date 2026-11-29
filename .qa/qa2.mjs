export default async function run(page, ui) {
  const out = {};
  page.on('dialog', (d) => { out.dialog = d.message(); d.accept(); });
  const base = 'http://localhost:3111';
  await page.goto(base + '/app/login.html');
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Correct-Horse-9');
  await Promise.all([page.waitForURL(/\/app\//), page.click('#login-form button[type=submit]')]);
  await page.waitForTimeout(1200);

  // 1. Abstraction form -> POST /api/records
  await page.goto(base + '/app/abstraction.html');
  await page.waitForSelector('#abs-study-id');
  const sid = 'SD-QA-' + Date.now().toString().slice(-6);
  await page.fill('#abs-study-id', sid);
  await page.selectOption('#abs-county', 'Mombasa');
  await page.click('#abs-submit');
  await page.waitForTimeout(1500);
  out.afterSubmitToast = await page.evaluate(() => [...document.querySelectorAll('#salama-toast-host p')].map((p) => p.textContent));

  // 2. Records table search hits DB
  await page.goto(base + '/app/records.html');
  await page.waitForSelector('#records-tbody tr');
  await page.fill('#search-id', 'Mombasa');
  await page.waitForTimeout(1200);
  out.searchCount = await page.evaluate(() => document.getElementById('records-count').textContent);
  out.searchRows = await page.evaluate(() => [...document.querySelectorAll('#records-tbody tr')].map((tr) => tr.innerText.replace(/\s+/g, ' ')));
  await page.fill('#search-id', 'zzz-no-match-zzz');
  await page.waitForTimeout(1200);
  out.emptyBody = await page.evaluate(() => document.getElementById('records-empty').innerText.replace(/\s+/g, ' ').slice(0, 200));

  // 3. CSV import
  await page.fill('#search-id', '');
  await page.waitForTimeout(800);
  await page.click('#import-btn');
  await page.fill('#import-csv', `study_id,county,site_type,age_band,category,referral_status\nSD-IMP-${Date.now().toString().slice(-4)},Kilifi,Rural,25-34,TFGBV,Initiated`);
  await page.click('#import-submit');
  await page.waitForTimeout(1500);
  out.importToast = await page.evaluate(() => [...document.querySelectorAll('#salama-toast-host p')].map((p) => p.textContent));

  // 4. User approve + role change through UI
  await page.goto(base + '/app/users.html');
  await page.waitForSelector('#users-tbody tr');
  const approveVisible = await page.locator('[data-approve]').count();
  out.pendingButtons = approveVisible;
  if (approveVisible) { await page.click('[data-approve]'); await page.waitForTimeout(1200); }
  out.usersAfter = await page.evaluate(() => [...document.querySelectorAll('#users-tbody tr')].map((tr) => tr.innerText.replace(/\s+/g, ' ')));
  out.usersToasts = await page.evaluate(() => [...document.querySelectorAll('#salama-toast-host p')].map((p) => p.textContent));

  // 5. Admin page over view
  await page.goto(base + '/app/admin.html');
  await page.waitForSelector('#admin-metrics > div');
  out.admin = await page.evaluate(() => document.getElementById('admin-metrics').innerText.replace(/\s+/g, ' '));

  // 6. Public page stats
  await page.goto(base + '/');
  await page.waitForTimeout(1200);
  out.publicStats = await page.evaluate(() => [...document.querySelectorAll('[data-metric]')].map((el) => el.textContent));
  return out;
}
