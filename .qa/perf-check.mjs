// Does the page paint quickly with or without the Tailwind runtime?
export default async function run(page) {
  const base = 'http://localhost:3130';
  const times = {};
  for (const path of ['/app/login.html', '/app/records.html', '/app/index.html']) {
    const t = Date.now();
    await page.goto(base + path, { waitUntil: 'domcontentloaded' });
    times[path + ' DOMContentLoaded'] = Date.now() - t;
    const t2 = Date.now();
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    times[path + ' first frames'] = Date.now() - t2;
  }
  // Now with the runtime blocked.
  await page.route('**/vendor/tailwind.js', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: '' }));
  for (const path of ['/app/login.html', '/app/records.html']) {
    const t = Date.now();
    await page.goto(base + path, { waitUntil: 'domcontentloaded' });
    times[path + ' (no tailwind) DOMContentLoaded'] = Date.now() - t;
  }
  const css = await page.evaluate(() => fetch('/vendor/tailwind.js').then((r) => r.text()).then((x) => x.length));
  return { times, tailwindRuntimeBytes: css };
}
