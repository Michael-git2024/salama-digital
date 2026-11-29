// Drives the real UI against the live server (see .qa/e2e-check.mjs for the API contract).
const BASE = 'http://localhost:3133';

export default async function run(page) {
  const out = {};
  const toasts = () => page.evaluate(() => [...document.querySelectorAll('#salama-toast-host p')].map((p) => p.textContent));
  // The Tailwind browser runtime compiles utilities after DOMContentLoaded. Wait for the shell to actually render
  // instead of guessing at fixed delays.
  const settle = async (url, selector) => {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    if (selector) await page.waitForSelector(selector, { timeout: 45000, state: 'visible' });
    await page.waitForTimeout(400);
  };

  // 0. Signed out: a protected page must bounce to sign-in, never render a half-built workspace.
  await page.goto(BASE + '/app/records.html', { waitUntil: 'domcontentloaded' });
  await page.waitForURL((u) => u.pathname.endsWith('/login.html'), { timeout: 30000 });
  out.guardedRedirect = page.url().replace(BASE, '');

  // 1. Sign in as the bootstrap admin. First run forces a password change, which must work in the UI.
  await page.waitForSelector('#email');
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Correct-Horse-9');
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/first-run/, { timeout: 45000 });
  await page.waitForSelector('#password-step:not(.hidden)', { timeout: 20000 });
  out.firstRunShown = true;
  await page.fill('#current-password', 'Correct-Horse-9');
  await page.fill('#new-password', 'Qa-Rotated-Pass-123');
  await page.click('#save-password');
  // Match the pathname exactly: the pre-existing /app/login.html?next=… URL also matches /login\.html/.
  await page.waitForURL((u) => u.pathname.endsWith('/login.html'), { timeout: 30000 });
  await page.waitForSelector('#email');
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Qa-Rotated-Pass-123');
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/\/app\/index\.html/, { timeout: 60000 });
  await page.waitForFunction(() => window.SALAMA_USER && window.SALAMA_USER.role, null, { timeout: 30000 });
  out.signedInAs = await page.evaluate(() => window.SALAMA_USER.displayName + ' / ' + window.SALAMA_USER.role);
  await page.waitForSelector('#metrics-grid[aria-busy="false"]', { timeout: 20000 });
  out.overviewEmptyState = (await page.innerText('#metrics-grid')).replace(/\s+/g, ' ');
  out.chartEmpty = (await page.innerText('#chart-body')).replace(/\s+/g, ' ').slice(0, 90);

  // 2. Empty state on a fresh database + role-gated controls for admins.
  await settle(BASE + '/app/records.html');
  await page.waitForSelector('#records-empty:not(.hidden)', { timeout: 20000 });
  out.emptyState = (await page.innerText('#records-empty')).replace(/\s+/g, ' ').slice(0, 200);
  out.adminNavVisible = await page.evaluate(() => !!document.querySelector('a[href="/app/admin.html"]'));
  out.newRecordLinkVisibleWhenAdmin = await page.evaluate(() => !document.getElementById('new-record-link').classList.contains('hidden'));
  out.importBtnVisibleWhenAdmin = await page.evaluate(() => !document.getElementById('import-btn').classList.contains('hidden'));

  // 3. Abstraction form -> POST /api/records -> the live recent list refreshes
  await settle(BASE + '/app/abstraction.html');
  await page.waitForSelector('#abs-study-id');
  const sid = 'SD-QA-' + Date.now().toString().slice(-6);
  await page.fill('#abs-study-id', sid);
  await page.selectOption('#abs-county', 'Mombasa');
  await page.click('#abs-submit');
  await page.waitForFunction((s) => document.getElementById('abs-log').innerText.includes(s), sid, { timeout: 20000 });
  out.afterSubmitToast = await toasts();

  // 4. Records table: search hits the DB; a no-match search yields the empty state.
  await settle(BASE + '/app/records.html');
  await page.waitForSelector('#records-tbody tr', { timeout: 20000 });
  await page.fill('#search-id', 'Mombasa');
  await page.waitForFunction(() => !document.getElementById('records-count').textContent.includes('Loading'), null, { timeout: 20000 });
  await page.waitForTimeout(800);
  out.searchCount = await page.innerText('#records-count');
  out.searchRows = await page.evaluate(() => [...document.querySelectorAll('#records-tbody tr')].map((tr) => tr.innerText.replace(/\s+/g, ' ')));
  await page.fill('#search-id', 'zzz-no-match-zzz');
  await page.waitForSelector('#records-empty:not(.hidden)', { timeout: 20000 });
  out.emptyBody = (await page.innerText('#records-empty')).replace(/\s+/g, ' ').slice(0, 200);

  // 5. CSV import through the UI
  await page.fill('#search-id', '');
  await page.waitForSelector('#records-tbody tr', { timeout: 20000 });
  await page.click('#import-btn');
  await page.fill('#import-csv', 'study_id,county,site_type,age_band,category,referral_status\nSD-IMP-' + Date.now().toString().slice(-4) + ',Kilifi,Rural,25-34,TFGBV,Initiated');
  await page.click('#import-submit');
  await page.waitForFunction(() => document.getElementById('import-panel').classList.contains('hidden'), null, { timeout: 20000 });
  out.importToast = await toasts();
  out.afterImportCount = await page.innerText('#records-count');

  // 6. Overview metrics + chart from the database
  await settle(BASE + '/app/index.html');
  await page.waitForSelector('#metrics-grid[aria-busy="false"]', { timeout: 20000 });
  await page.waitForSelector('#chart-body .space-y-4', { timeout: 20000 });
  out.overviewMetrics = await page.evaluate(() => document.getElementById('metrics-grid').innerText.replace(/\s+/g, ' '));
  out.snapshotStatus = await page.innerText('#snapshot-status');

  // 7. Admin dashboard + approval through the UI
  await page.evaluate(async () => {
    await fetch('/api/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'qa.pending.ui', displayName: 'QA Pending UI', role: 'research_enumerator', temporaryPassword: 'Pending-Pass-123', pending: true }) });
  });
  await settle(BASE + '/app/admin.html');
  await page.waitForSelector('[data-approve]', { timeout: 20000 });
  out.adminMetrics = await page.evaluate(() => document.getElementById('admin-metrics').innerText.replace(/\s+/g, ' '));
  out.healthRows = await page.evaluate(() => [...document.querySelectorAll('#health-list li')].map((li) => li.innerText.replace(/\s+/g, ' ')));
  await page.click('[data-approve]');
  await page.waitForFunction(() => !document.querySelector('[data-approve]'), null, { timeout: 20000 });
  out.adminToasts = await toasts();

  // 8. User management: promote enumerator -> field supervisor, then deactivate.
  await settle(BASE + '/app/users.html');
  await page.waitForSelector('#users-tbody tr', { timeout: 20000 });
  await page.locator('#users-tbody tr', { hasText: 'qa.pending.ui' }).locator('[data-role]').click();
  await page.selectOption('#role-select', 'field_supervisor');
  await page.click('#save-role');
  await page.waitForFunction(() => {
    const tr = [...document.querySelectorAll('#users-tbody tr')].find((r) => r.innerText.includes('qa.pending.ui'));
    return tr && tr.innerText.includes('Field Supervisor');
  }, null, { timeout: 20000 });
  out.promotedRow = await page.evaluate(() => [...document.querySelectorAll('#users-tbody tr')].find((tr) => tr.innerText.includes('qa.pending.ui')).innerText.replace(/\s+/g, ' '));
  await page.locator('#users-tbody tr', { hasText: 'qa.pending.ui' }).locator('[data-deactivate]').click();
  await page.waitForFunction(() => {
    const tr = [...document.querySelectorAll('#users-tbody tr')].find((r) => r.innerText.includes('qa.pending.ui'));
    return tr && tr.innerText.includes('Deactivated');
  }, null, { timeout: 20000 });
  out.deactivatedRow = await page.evaluate(() => [...document.querySelectorAll('#users-tbody tr')].find((tr) => tr.innerText.includes('qa.pending.ui')).innerText.replace(/\s+/g, ' '));

  // 9. Service directory: empty state, then create a facility
  await settle(BASE + '/app/directory.html');
  await page.waitForSelector('#dir-empty:not(.hidden), #dir-grid .bg-white', { timeout: 20000 });
  out.directoryEmpty = await page.evaluate(() => !document.getElementById('dir-empty').classList.contains('hidden'));
  await page.click('#add-facility-btn');
  await page.fill('#f-name', 'QA Health Centre');
  await page.fill('#f-sub', 'Malindi');
  await page.click('#facility-form button[type=submit]');
  await page.waitForSelector('#dir-grid .bg-white', { timeout: 20000 });
  out.directoryCards = await page.evaluate(() => document.querySelectorAll('#dir-grid > div').length);

  // 10. Public landing counters (anonymous)
  await settle(BASE + '/');
  await page.waitForFunction(() => [...document.querySelectorAll('[data-metric]')].every((el) => el.textContent !== '—'), null, { timeout: 20000 });
  out.publicStats = await page.evaluate(() => [...document.querySelectorAll('[data-metric]')].map((el) => el.textContent));

  // 11. Global error handling: a failing API call shows a toast and an honest empty state.
  await settle(BASE + '/app/records.html');
  await page.waitForSelector('#records-tbody tr', { timeout: 20000 });
  await page.route('**/api/records?*', (route) => route.abort());
  await page.fill('#search-id', 'Kilifi');
  await page.waitForFunction(() => [...document.querySelectorAll('#salama-toast-host p')].some((p) => p.textContent.includes('Failed to load records')), null, { timeout: 20000 });
  out.errorToast = await toasts();
  out.errorEmptyState = (await page.innerText('#records-empty')).replace(/\s+/g, ' ').slice(0, 140);
  return out;
}
