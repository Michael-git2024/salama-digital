const BASE = 'http://localhost:3133';
export default async function run(page) {
  const log = [];
  const t0 = Date.now();
  const ts = () => Date.now() - t0;
  page.on('framenavigated', (f) => { if (f === page.mainFrame()) log.push(ts() + ' NAV ' + f.url().replace(BASE, '')); });
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') log.push(ts() + ' console ' + m.type() + ' ' + m.text().slice(0, 120)); });
  page.on('pageerror', (e) => log.push(ts() + ' PAGEERROR ' + e.message.slice(0, 160)));

  await page.goto(BASE + '/app/index.html', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(12000);
  log.push(ts() + ' END url=' + page.url().replace(BASE, '') + ' brand=' + (await page.evaluate(() => (typeof window.initSalamaShell))));
  return { log };
}
