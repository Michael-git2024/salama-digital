export default async function run(page) {
  const timings = {};
  for (const path of ['/vendor/tailwind.js', '/vendor/lucide.js', '/app/login.html', '/app/js/shell.js', '/app/js/api.js']) {
    const t = Date.now();
    const r = await page.goto('http://localhost:3133' + path, { waitUntil: 'commit' });
    timings[path] = { commit: Date.now() - t, status: r.status() };
  }
  return timings;
}
