export default async function run(page) {
  const bad = [];
  page.on('response', (r) => { if (r.status() >= 400) bad.push(r.status() + ' ' + r.url()); });
  await page.goto('http://localhost:3133/app/login.html');
  await page.waitForTimeout(4000);
  await page.goto('http://localhost:3133/app/first-run.html');
  await page.waitForTimeout(4000);
  return { bad };
}
