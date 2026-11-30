import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { makeApp, loggedIn, addUser, PW } from './helpers.js';
import { ROLES } from '../src/auth/roles.js';

const record = { study_id: 'SD-KLF-900', county: 'Kilifi', site_type: 'Urban', age_band: '18-24', category: 'IPV', referral_status: 'Completed' };

describe('live data API', () => {
  it('starts empty: summary, records and services return zero/empty for a fresh database', async () => {
    const ctx = makeApp();
    const { agent } = await loggedIn(ctx, 'pi_live', ROLES.PI);
    expect((await agent.get('/api/analytics/summary')).body).toEqual({ total_records: 0, active_sites: 0, pending_flags: 0 });
    const page = (await agent.get('/api/records?page=1&limit=20')).body;
    expect(page.data).toEqual([]); expect(page.total).toBe(0);
    expect((await agent.get('/api/services')).body).toEqual([]);
  });

  it('creates records via POST and serves paginated, searched, filtered results', async () => {
    const ctx = makeApp();
    const { agent } = await loggedIn(ctx, 'pi_recs', ROLES.PI);
    expect((await agent.post('/api/records').send(record)).status).toBe(201);
    await agent.post('/api/records').send({ ...record, study_id: 'SD-MSA-001', county: 'Mombasa', category: 'TFGBV' });
    await agent.post('/api/records').send({ ...record, study_id: 'SD-KLF-901', site_type: 'Rural' });

    const page = (await agent.get('/api/records?page=1&limit=2')).body;
    expect(page.total).toBe(3); expect(page.totalPages).toBe(2); expect(page.data).toHaveLength(2);
    expect((await agent.get('/api/records?search=Mombasa')).body.data.map((r) => r.study_id)).toEqual(['SD-MSA-001']);
    expect((await agent.get('/api/records?county=Kilifi')).body.total).toBe(2);
    expect((await agent.get('/api/records?site_type=Rural')).body.total).toBe(1);
    expect((await agent.get('/api/analytics/summary')).body).toMatchObject({ total_records: 3, active_sites: 3 });

    const id = (await agent.get('/api/records?search=SD-KLF-900')).body.data[0].id;
    const updated = await agent.patch(`/api/records/${id}`).send({ ...record, category: 'Sexual Violence' });
    expect(updated.status).toBe(200);
    expect(updated.body.category).toBe('Sexual Violence');
    expect((await agent.delete(`/api/records/${id}`).send({})).status).toBe(403); // only System Admin may delete
    expect((await agent.get('/api/records')).body.total).toBe(3);
    const { agent: admin } = await loggedIn(ctx, 'sys_del', ROLES.SYSTEM_ADMIN);
    expect((await admin.delete(`/api/records/${id}`).send({})).status).toBe(200);
    expect((await agent.get('/api/records')).body.total).toBe(2);
  });

  it('rejects malformed records and requires authentication', async () => {
    const ctx = makeApp();
    expect((await request(ctx.app).get('/api/records')).status).toBe(401);
    const { agent } = await loggedIn(ctx, 'pi_bad', ROLES.PI);
    expect((await agent.post('/api/records').send({ county: 'Kilifi' })).status).toBe(400);
    expect((await agent.post('/api/records').send({ ...record, referral_status: 'Nope' })).status).toBe(400);
  });

  it('institutional focal persons can read records and bulk-import, but cannot hand-create or edit', async () => {
    const ctx = makeApp();
    const { agent } = await loggedIn(ctx, 'focal_imp', ROLES.FOCAL_PERSON);
    expect((await agent.get('/api/records')).status).toBe(200);
    const csv = 'study_id,county,site_type,age_band,category,referral_status\nF-1,Kilifi,Urban,25-34,IPV,Completed';
    expect((await agent.post('/api/records/import').send({ csv })).status).toBe(201);
    expect((await agent.post('/api/records').send(record)).status).toBe(403);
    const row = (await agent.get('/api/records')).body.data[0];
    expect((await agent.patch(`/api/records/${row.id}`).send(record)).status).toBe(403);
    const { agent: enumAgent } = await loggedIn(ctx, 'enum_imp', ROLES.ENUMERATOR);
    expect((await enumAgent.post('/api/records/import').send({ csv })).status).toBe(403);
    expect((await enumAgent.get('/api/records')).status).toBe(200);
    const { agent: policeAgent } = await loggedIn(ctx, 'police_records', ROLES.POLICE_FOCAL);
    expect((await policeAgent.get('/api/records')).status).toBe(403);
    expect((await policeAgent.post('/api/records').send(record)).status).toBe(403);
  });

  it('imports CSV on the backend and validates schema', async () => {
    const ctx = makeApp();
    const { agent } = await loggedIn(ctx, 'pi_csv', ROLES.PI);
    const csv = 'study_id,county,site_type,age_band,category,referral_status\nSD-1,Kilifi,Urban,25-34,IPV,Completed\nSD-2,Kilifi,Rural,15-17,TFGBV,Initiated';
    const res = await agent.post('/api/records/import').send({ csv });
    expect(res.status).toBe(201); expect(res.body.count).toBe(2);
    expect((await agent.get('/api/records')).body.total).toBe(2);
    expect((await agent.post('/api/records/import').send({ csv: 'study_id,county\nX,Kilifi' })).status).toBe(400);
  });

  it('system administrator gets full CRUD plus a true system overview', async () => {
    const ctx = makeApp();
    await addUser(ctx, 'enum9', ROLES.ENUMERATOR);
    const { agent: admin } = await loggedIn(ctx, 'sysadmin', ROLES.SYSTEM_ADMIN);
    expect((await admin.post('/api/records').send(record)).status).toBe(201);
    const overview = (await admin.get('/api/system/overview')).body;
    expect(overview).toMatchObject({ total_users: 2, active_users: 2, pending_users: 0, total_records: 1, active_sites: 1, pending_flags: 0 });
    expect(overview.health.status).toBe('ok');
    expect((await admin.put('/api/records/x').send(record)).status).toBe(404);
    expect((await admin.post('/api/services').send({ name: 'Clinic', type: 'Health', county: 'Kilifi', sub_county: 'Malindi' })).status).toBe(201);
  });

  it('admin user management: approve pending, promote roles, deactivate', async () => {
    const ctx = makeApp();
    const { agent: admin } = await loggedIn(ctx, 'sysadmin2', ROLES.SYSTEM_ADMIN);
    const created = await admin.post('/api/users').send({ username: 'pending.enum', displayName: 'Pending Enum', role: ROLES.ENUMERATOR, temporaryPassword: PW, pending: true });
    expect(created.status).toBe(201); expect(created.body.account_status).toBe('pending');
    const id = created.body.id;
    const login = await request(ctx.app).post('/api/auth/login').send({ username: 'pending.enum', password: PW });
    const pendingCookie = login.headers['set-cookie'];
    if (pendingCookie) expect((await request(ctx.app).get('/api/records').set('Cookie', pendingCookie)).status).toBe(403);

    const approved = (await admin.post(`/api/users/${id}/approve`).send({})).body;
    expect(approved).toMatchObject({ account_status: 'approved', is_active: 1 });
    expect((await admin.patch(`/api/users/${id}`).send({ role: ROLES.FIELD_SUPERVISOR })).body.role).toBe(ROLES.FIELD_SUPERVISOR);
    expect((await admin.patch(`/api/users/${id}`).send({ status: 'deactivated' })).body.is_active).toBe(0);
    expect((await admin.patch(`/api/users/${id}`).send({ role: 'root' })).status).toBe(400);
    const list = (await admin.get('/api/users')).body;
    expect(list.find((u) => u.id === id)).toMatchObject({ role: ROLES.FIELD_SUPERVISOR, is_active: 0 });
  });

  it('non-admin roles cannot manage users or the system overview', async () => {
    const ctx = makeApp();
    const { agent } = await loggedIn(ctx, 'pi_nm', ROLES.PI);
    expect((await agent.get('/api/users')).status).toBe(403);
    expect((await agent.get('/api/system/overview')).status).toBe(403);
    expect((await agent.patch('/api/users/x').send({ role: ROLES.PI })).status).toBe(403);
  });

  it('public access requests create pending accounts only', async () => {
    const res = await request(makeApp().app).post('/api/request-access')
      .send({ fullName: 'New Person', email: 'new.person@example.org', role: ROLES.ENUMERATOR, password: PW });
    expect(res.status).toBe(201);
    expect((await request(makeApp().app).post('/api/request-access').send({ email: 'x@example.org', role: 'system_administrator', password: PW })).status).toBe(400);
  });

  it('services endpoint filters and supports admin CRUD', async () => {
    const ctx = makeApp();
    const { agent: focal } = await loggedIn(ctx, 'focal_svc', ROLES.FOCAL_PERSON);
    await focal.post('/api/services').send({ name: 'Kilifi North RH', type: 'Health', county: 'Kilifi', sub_county: 'Kilifi North' });
    expect((await focal.post('/api/services').send({ name: 'X', type: 'NGO', county: 'Kilifi', sub_county: 'Ganze' })).status).toBe(201);
    const { agent: enumAgent } = await loggedIn(ctx, 'enum_svc', ROLES.ENUMERATOR);
    expect((await enumAgent.post('/api/services').send({ name: 'Y', type: 'NGO', county: 'Kilifi', sub_county: 'Ganze' })).status).toBe(403);
    expect((await enumAgent.get('/api/services')).body).toHaveLength(2);
    expect((await enumAgent.get('/api/services?search=North')).body).toHaveLength(1);
    expect((await enumAgent.get('/api/services?type=Police')).body).toHaveLength(0);
  });

  it('portal-metrics returns zeros/empty on empty DB and live DB counts when populated', async () => {
    const ctx = makeApp();
    expect((await request(ctx.app).get('/api/portal-metrics/health')).status).toBe(401);
    const { agent: admin } = await loggedIn(ctx, 'sys_portal', ROLES.SYSTEM_ADMIN);

    const emptyHealth = await admin.get('/api/portal-metrics/health');
    expect(emptyHealth.status).toBe(200);
    expect(emptyHealth.body.metrics).toEqual({ clientsAttended: 0, clinicalReferrals: 0, counsellingSessions: 0, referralsOut: 0 });
    expect(emptyHealth.body.recent).toEqual([]);

    expect((await admin.get('/api/portal-metrics/unknown')).status).toBe(404);

    await admin.post('/api/records').send(record);
    await admin.post('/api/services').send({ name: 'Safe Haven', type: 'Shelter', county: 'Kilifi', sub_county: 'Malindi' });

    const academic = await admin.get('/api/portal-metrics/academic');
    expect(academic.status).toBe(200);
    expect(academic.body.metrics).toMatchObject({ totalRecords: 1, activeSites: 1, totalFacilities: 1 });
    expect(academic.body.outputs[0].suppressed).toBe(true);
    expect(academic.body.outputs[0].count).toBeNull();

    const ngo = await admin.get('/api/portal-metrics/ngo');
    expect(ngo.status).toBe(200);
    expect(ngo.body.metrics.shelters).toBe(1);
  });
});
