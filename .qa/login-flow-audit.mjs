import { writeFileSync } from 'node:fs';
const BASE = 'http://localhost:3133';
export default async function run(page) {
  const log = [];
  let cookie = '';
  page.on('request', (r) => { if (r.url().includes('/api/auth')) log.push('REQ ' + r.method() + ' ' + r.url().replace(BASE, '') + ' cookie=' + (r.headers()['cookie'] || 'none')); });
  page.on('response', (r) => { if (r.url().includes('/api/auth')) log.push('RES ' + r.status() + ' ' + r.url().replace(BASE, '') + ' set-cookie=' + (r.headers()['set-cookie'] || 'none').slice(0, 40)); });
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) log.push('NAV ' + f.url().replace(BASE, '')); });
  page.on('requestfailed', (r) => log.push('FAILED ' + r.url().replace(BASE, '') + ' ' + r.failure()?.errorText));
  page.on('pageerror', (e) => log.push('PAGEERROR ' + e.message.slice(0, 200)));

  await page.goto(BASE + '/app/login.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4000);
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Correct-Horse-9');
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/first-run/, { timeout: 45000 });
  await page.waitForSelector('#password-step:not(.hidden)');
  await page.fill('#current-password', 'Correct-Horse-9');
  await page.fill('#new-password', 'Qa-Rotated-Pass-123');
  await page.click('#save-password');
  await page.waitForURL((u) => u.pathname.endsWith('/login.html'), { timeout: 30000 });
  await page.waitForSelector('#email');
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Qa-Rotated-Pass-123');
  await page.click('#login-form button[type=submit]');
  await page.waitForTimeout(25000);
  const state = await page.evaluate(() => ({ url: location.href, user: window.SALAMA_USER || null, err: document.getElementById('login-error')?.textContent || null }));
  writeFileSync('.qa/login-log.txt', log.join('\n') + '\nSTATE ' + JSON.stringify(state));
  return { lines: log.length, state };
}
