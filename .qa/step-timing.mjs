export default async function run(page) {
  const base = 'http://localhost:3133';
  const times = {};
  let t = Date.now();
  await page.goto(base + '/app/login.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(8000);
  times.loginReady = Date.now() - t;

  t = Date.now();
  await page.fill('#email', 'sysadmin');
  await page.fill('#password', 'Correct-Horse-9');
  times.fill = Date.now() - t;

  t = Date.now();
  await page.click('#login-form button[type=submit]');
  times.click = Date.now() - t;

  t = Date.now();
  await page.waitForURL(/first-run/, { timeout: 60000 });
  times.navToFirstRun = Date.now() - t;

  t = Date.now();
  await page.waitForSelector('#password-step:not(.hidden)', { timeout: 60000 });
  times.passwordStep = Date.now() - t;

  t = Date.now();
  await page.fill('#current-password', 'Correct-Horse-9');
  await page.fill('#new-password', 'Qa-Rotated-Pass-123');
  await page.click('#save-password');
  await page.waitForURL(/login\.html/, { timeout: 60000 });
  times.changePasswordRoundTrip = Date.now() - t;

  t = Date.now();
  await page.goto(base + '/app/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(6000);
  times.indexReady = Date.now() - t;
  return { times, url: page.url() };
}
