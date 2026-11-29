const BASE = 'http://localhost:3133';
export default async function run(page) {
  await page.goto(BASE + '/app/login.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Qa-Rotated-Pass-123');
  await page.click('#login-form button[type=submit]');
  await page.waitForURL(/\/app\/index\.html/, { timeout: 60000 });

  const samples = [];
  for (let i = 0; i < 8; i++) {
    samples.push(await page.evaluate(() => ({ t: Math.round(performance.now()), ready: document.readyState, shells: document.querySelectorAll('#salama-shell').length, user: window.SALAMA_USER ? window.SALAMA_USER.role : 'none', firstChild: document.getElementById('salama-shell')?.firstElementChild?.tagName || null })));
    await page.waitForTimeout(1500);
  }
  return samples;
}
