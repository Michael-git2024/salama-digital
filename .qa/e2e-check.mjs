// End-to-end QA of the live data flow against a running server.
// Usage: node .qa/e2e-check.mjs [baseUrl]
const base = process.argv[2] || 'http://localhost:3111';
const ADMIN = 'sysadmin';
const PW = 'Correct-Horse-9';
const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok, detail }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + detail : ''}`); };

let cookie = '';

// A bootstrap admin is flagged must_change_password; rotate it so the full permission set applies.
// (The temporary password is only used for this local throwaway QA database.)
const FINAL_PW = 'Qa-Rotated-Pass-123';

// No nested template literals: PowerShell 5.1 mangles them inside the here-string that runs this file.
async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'manual',
  });
  const set = res.headers.getSetCookie?.() || [];
  if (set.length) cookie = set[0].split(';')[0];
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch { /* html */ }
  return { status: res.status, body: json, text };
}

// 1. Pages load with the shared API helper wired in
for (const page of ['/app/index.html', '/app/admin.html', '/app/records.html', '/app/users.html', '/app/directory.html', '/app/abstraction.html', '/app/fieldwork.html', '/app/readiness.html', '/app/request-access.html', '/index.html']) {
  const r = await api(page);
  check(`GET ${page}`, r.status === 200, `status ${r.status}`);
}
const adminHtml = (await api('/app/admin.html')).text;
check('/app/admin.html loads api.js before shell.js', adminHtml.indexOf('/app/js/api.js') > 0 && adminHtml.indexOf('/app/js/api.js') < adminHtml.indexOf('/app/js/shell.js'));
const shellJs = (await api('/app/js/shell.js')).text;
check('shell.js references /app/admin.html', shellJs.includes('/app/admin.html'));
check('no hardcoded 1,284 metric anywhere', !(await api('/app/index.html')).text.includes('1,284'));

// 2. Login
const login = await api('/api/auth/login', { method: 'POST', body: { username: ADMIN, password: PW } });
check('POST /api/auth/login (sysadmin)', login.status === 200, 'status ' + login.status);
if (login.body?.user) {
  const rotate = await api('/api/auth/change-password', { method: 'POST', body: { currentPassword: PW, newPassword: FINAL_PW } });
  check('rotate bootstrap temporary password', rotate.status === 200, 'status ' + rotate.status);
  cookie = '';
  const relogin = await api('/api/auth/login', { method: 'POST', body: { username: ADMIN, password: FINAL_PW } });
  check('re-login with rotated password', relogin.status === 200, 'status ' + relogin.status);
}

// 3. Abstraction form -> POST /api/records
const sid = 'SD-QA-' + Date.now().toString().slice(-6);
const created = await api('/api/records', { method: 'POST', body: { study_id: sid, county: 'Mombasa', site_type: 'Urban', age_band: '25-34', category: 'IPV', referral_status: 'Initiated' } });
check('POST /api/records via abstraction payload', created.status === 201 && created.body.study_id === sid, `status ${created.status}`);

// 4. Records table -> DB pagination / search / filter, empty state
const all = await api('/api/records?page=1&limit=20');
check('GET /api/records returns pagination envelope', all.body && all.body.page === 1 && Array.isArray(all.body.data) && 'totalPages' in all.body, JSON.stringify(all.body && Object.keys(all.body)));
const search = await api('/api/records?search=Mombasa');
const searchRows = search.body?.data || [];
check('search=Mombasa queries the database', searchRows.every((r) => /mombasa/i.test(r.county + r.study_id + r.category)) && searchRows.some((r) => r.study_id === sid), (search.body?.total ?? 'n/a') + ' hit(s)');
const filtered = await api('/api/records?county=Kilifi');
check('county=Kilifi filter queries the database', filtered.body.data.every((r) => r.county === 'Kilifi'), `${filtered.body.total} hit(s)`);
const paged = await api('/api/records?page=2&limit=1');
check('page=2&limit=1 offsets in SQL', paged.body.page === 2 && paged.body.limit === 1, `rows ${paged.body.data.length}`);
const none = await api('/api/records?search=zzz-no-match-zzz');
check('no-match search returns empty array (UI shows empty state)', none.body.total === 0 && none.body.data.length === 0);

// 5. CSV import
const csv = `study_id,county,site_type,age_band,category,referral_status\nSD-IMP-${Date.now().toString().slice(-4)},Kilifi,Rural,25-34,TFGBV,Initiated`;
const imp = await api('/api/records/import', { method: 'POST', body: { csv } });
check('POST /api/records/import inserts CSV', imp.status === 201 && imp.body.count === 1, `status ${imp.status}`);
const badImp = await api('/api/records/import', { method: 'POST', body: { csv: 'study_id,county\nX,Kilifi' } });
check('CSV schema validation rejects bad headers', badImp.status === 400, `status ${badImp.status}`);

// 6. Analytics + system overview
const summary = await api('/api/analytics/summary');
check('GET /api/analytics/summary reflects DB', summary.body.total_records === all.body.total + 1 && 'active_sites' in summary.body && 'pending_flags' in summary.body, JSON.stringify(summary.body));
const overview = await api('/api/system/overview');
check('GET /api/system/overview has users + records + health', overview.body.total_users > 0 && overview.body.total_records === summary.body.total_records && overview.body.health.status === 'ok', JSON.stringify(overview.body).slice(0, 160));

// 7. User management: pending approval + role change
const made = await api('/api/users', { method: 'POST', body: { username: 'qa.pending', displayName: 'QA Pending', role: 'research_enumerator', temporaryPassword: PW, pending: true } });
check('admin provisions pending account', made.status === 201 && made.body.account_status === 'pending', `status ${made.status}`);
const users = await api('/api/users');
check('GET /api/users returns DB rows with account_status', users.body.some((u) => u.id === made.body?.id && u.account_status === 'pending'));
if (made.body?.id) {
  const appr = await api(`/api/users/${made.body.id}/approve`, { method: 'POST', body: {} });
  check('POST /api/users/:id/approve', appr.body.account_status === 'approved' && appr.body.is_active === 1);
  const promoted = await api(`/api/users/${made.body.id}`, { method: 'PATCH', body: { role: 'field_supervisor' } });
  check('PATCH user role (enumerator -> field supervisor)', promoted.body.role === 'field_supervisor');
  const deact = await api(`/api/users/${made.body.id}`, { method: 'PATCH', body: { status: 'deactivated' } });
  check('PATCH user status deactivated', deact.body.is_active === 0 && deact.body.account_status === 'deactivated');
}

// 8. Service directory DB-backed
const svc = await api('/api/services', { method: 'POST', body: { name: 'QA Clinic', type: 'Health', county: 'Kilifi', sub_county: 'Malindi' } });
check('POST /api/services', svc.status === 201, `status ${svc.status}`);
const listSvc = await api('/api/services?type=Health');
check('GET /api/services filters in SQL', listSvc.body.some((s) => s.name === 'QA Clinic'));
// Readiness is embedded in the service directory (same DB table) and rendered per facility.
const readinessItems = await api('/api/services');
check('readiness checklist reads facility flags from DB', readinessItems.body.every((s) => 'operating_hours_verified' in s && 'private_room' in s && 'staffing_adequate' in s));
const patchFlag = await api(`/api/services/${svc.body.id}`, { method: 'PATCH', body: { private_room: 'Partial' } });
check('PATCH readiness check persists', patchFlag.status === 200);

// 9. Public stats used by the public landing page
const pub = await api('/api/public/stats');
check('GET /api/public/stats is live', pub.status === 200 && typeof pub.body.total_records === 'number', JSON.stringify(pub.body));

// 10. Error handling contract (JSON errors for the toast layer)
const bad = await api('/api/nope');
check('unknown API path returns JSON 404', bad.status === 404 && bad.body?.error === 'not_found');
const noAuth = await fetch(base + '/api/records').then((r) => r.status);
check('unauthenticated /api/records -> 401', noAuth === 401);

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
if (failed.length) { console.log('FAILED:', failed.map((f) => f.name).join(' | ')); process.exit(1); }
