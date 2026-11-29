export default async function run(page) {
  const bad = [];
  page.on('response', (r) => { if (r.status() === 404) bad.push(r.url()); });
  for (const p of ['/app/login.html', '/app/first-run.html', '/app/index.html', '/app/records.html', '/app/admin.html', '/app/request-access.html', '/']) {
    await page.goto('http://localhost:3133' + p, { waitUntil: 'load' });
    await page.waitForTimeout(2500);
  }
  return { notFound: [...new Set(bad)] };
}
