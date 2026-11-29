export default async function run(page) {
  const out = {};
  await page.goto('http://localhost:3133/app/login.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
  out.initialBodyChars = (await page.evaluate(() => document.body.innerText)).length;

  const t0 = Date.now();
  await page.evaluate(() => { const b = document.createElement('button'); b.id = 'probe'; b.textContent = 'probe'; b.className = 'bg-[#0D2757] p-4'; document.body.appendChild(b); });
  out.addClassMs = Date.now() - t0;

  // Variant 1: lock the Tailwind CDN lookup so the runtime never initialises.
  await page.route('**/vendor/tailwind.js', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.tailwind = { config: {} };' }));
  const t1 = Date.now();
  await page.goto('http://localhost:3133/app/index.html', { waitUntil: 'domcontentloaded', timeout: 60000 });
  out.noTailwindDomMs = Date.now() - t1;
  out.noTailwindText = (await page.evaluate(() => document.body.innerText)).slice(0, 100);
  return out;
}
