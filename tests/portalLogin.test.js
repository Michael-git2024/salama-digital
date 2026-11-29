import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { makeApp, loggedIn } from './helpers.js';
import { ROLES } from '../src/auth/roles.js';

const portals = ['police', 'court', 'health', 'county', 'ngo', 'academic'];
const features = ['overview', 'records', 'fieldwork', 'abstraction', 'directory', 'readiness', 'reports', 'users'];

describe('portal sign-in pages', () => {
  it('serves a shared credential form at every dedicated portal login URL', async () => {
    const { app } = makeApp();
    for (const portal of [...portals, ...features]) {
      const res = await request(app).get(`/portals/${portal}/login`);
      expect(res.status).toBe(200);
      expect(res.text).toContain('id="login-form"');
      expect(res.headers['cache-control']).toContain('no-store');
      expect(res.headers['x-robots-tag']).toContain('noindex');
    }
    expect((await request(app).get('/portals/unknown/login')).status).toBe(404);
  });

  it('requires sign-in on all institutional dashboard aliases', async () => {
    const { app } = makeApp();
    for (const portal of portals) {
      for (const prefix of ['dashboard', 'dashboards']) {
        for (const suffix of ['', '.html']) {
          const res = await request(app).get(`/${prefix}/${portal}${suffix}`);
          expect(res.status).toBe(302);
          expect(res.headers.location).toBe(`/portals/${portal}/login`);
        }
      }
    }
  });

  it('requires sign-in for feature portal entry points but keeps public pages available', async () => {
    const { app } = makeApp();
    for (const portal of [...features, 'police', 'court']) {
      const res = await request(app).get(`/portals/${portal}.html`);
      expect(res.headers.location).toBe(`/portals/${portal}/login`);
    }
    for (const path of ['/', '/portals/about.html', '/portals/request-access.html', '/app/login.html']) {
      expect((await request(app).get(path)).status).toBe(200);
    }
  });

  it('allows signed-in users to load dashboards and extensionless partner home URLs', async () => {
    const ctx = makeApp();
    const { agent } = await loggedIn(ctx, 'portal-admin', ROLES.SYSTEM_ADMIN);
    for (const portal of portals) {
      expect((await agent.get(`/dashboard/${portal}.html`)).status).toBe(200);
      expect((await agent.get(`/dashboard/${portal}`)).status).toBe(200);
    }
  });

  it('sends accounts owing password setup to first-run instead of the dashboard', async () => {
    const ctx = makeApp();
    const { agent } = await loggedIn(ctx, 'portal-setup', ROLES.FOCAL_PERSON, { mustChangePassword: true });
    const res = await agent.get('/dashboard/health.html');
    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/app/first-run.html');
  });
});
