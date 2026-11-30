import { describe, it, expect } from 'vitest';
import { makeApp, loggedIn } from './helpers.js';
import { ROLES } from '../src/auth/roles.js';

describe('admin user management and route RBAC', () => {
  it('restricts registered user listing and role changes to system administrators', async () => {
    const ctx = makeApp();
    const { agent: admin } = await loggedIn(ctx, 'admin_rbac', ROLES.SYSTEM_ADMIN);
    const { agent: police } = await loggedIn(ctx, 'police_rbac', ROLES.POLICE_FOCAL);
    const { agent: enumerator } = await loggedIn(ctx, 'enum_rbac', ROLES.ENUMERATOR);
    await loggedIn(ctx, 'target_enum_rbac', ROLES.ENUMERATOR);
    const users = await admin.get('/api/admin/users');
    expect(users.status).toBe(200);
    expect(users.body).toEqual(expect.arrayContaining([expect.objectContaining({ email: 'police_rbac', role: ROLES.POLICE_FOCAL, status: 'approved' })]));
    for (const agent of [police, enumerator]) {
      expect((await agent.get('/api/admin/users')).status).toBe(403);
      expect((await agent.patch('/api/admin/users/' + users.body.find((u) => u.email === 'police_rbac').id + '/role').send({ role: ROLES.ENUMERATOR })).status).toBe(403);
    }
    const target = users.body.find((u) => u.email === 'target_enum_rbac');
    const changed = await admin.patch(`/api/admin/users/${target.id}/role`).send({ role: ROLES.FIELD_SUPERVISOR });
    expect(changed.status).toBe(200);
    expect(changed.body.role).toBe(ROLES.FIELD_SUPERVISOR);
  });

  it('prevents police from loading the research-records page', async () => {
    const ctx = makeApp();
    const { agent } = await loggedIn(ctx, 'police_page', ROLES.POLICE_FOCAL);
    expect((await agent.get('/app/records.html')).status).toBe(403);
  });
});
