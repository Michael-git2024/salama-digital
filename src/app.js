import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createUserRepository } from './repositories/userRepository.js';
import { createSessionRepository } from './repositories/sessionRepository.js';
import { createAuditRepository } from './repositories/auditRepository.js';
import { createDatasetRepository } from './repositories/datasetRepository.js';
import { createBeyondReportingRepository } from './repositories/beyondReportingRepository.js';
import { createAuthService } from './services/authService.js';
import { attachUser, blockInstitutionalPartners, authorize } from './middleware/auth.js';
import { authRoutes } from './routes/auth.js';
import { accessRequestRoutes, userRoutes } from './routes/users.js';
import { researchRoutes } from './routes/research.js';
import { liveDataRoutes } from './routes/liveData.js';
import { beyondReportingRoutes } from './routes/beyondReporting.js';
import { institutionalMetricsRoutes } from './routes/institutionalMetrics.js';
import { HttpError } from './lib/errors.js';

const pub = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

export function createApp({ config, db }) {
  const users = createUserRepository(db);
  const sessions = createSessionRepository(db);
  const audit = createAuditRepository(db);
  const datasets = createDatasetRepository(db);
  const beyond = createBeyondReportingRepository(db);
  const authService = createAuthService({ config, users, sessions, audit });

  const app = express();
  app.disable('x-powered-by');
  app.use(helmet({ contentSecurityPolicy: { directives: {
    defaultSrc: ["'self'"],
    scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'", 'blob:', 'https://cdn.tailwindcss.com', 'https://unpkg.com'],
    workerSrc: ["'self'", 'blob:'],
    styleSrc: ["'self'", "'unsafe-inline'", 'blob:', 'https://unpkg.com', 'https://fonts.googleapis.com'],
    fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
    imgSrc: ["'self'", 'data:', 'https://*.tile.openstreetmap.org', 'https://unpkg.com'],
    connectSrc: ["'self'", 'https://cdn.tailwindcss.com', 'https://unpkg.com'],
    frameAncestors: ["'none'"],
    formAction: ["'self'"],
  } } }));
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());

  // Internal surface is never indexed or cached. CDN origins are explicitly allowlisted above.
  app.use(['/api', '/app'], (_req, res, next) => {
    res.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
    res.set('Cache-Control', 'no-store');
    next();
  });
  app.get('/robots.txt', (_req, res) => res.type('text/plain').send('User-agent: *\nDisallow: /app\nDisallow: /api\n'));
  // Liveness/readiness probe for hosting platforms (Render/Render health checks, uptime monitors).
  // Reports process + DB status only; carries no data and requires no auth.
  app.get('/healthz', (_req, res) => {
    let dbStatus = 'ok';
    try { db.prepare('SELECT 1 AS x').get(); } catch { dbStatus = 'unavailable'; }
    res.status(dbStatus === 'ok' ? 200 : 503).json({ status: dbStatus === 'ok' ? 'ok' : 'degraded', db: dbStatus, ts: new Date().toISOString() });
  });

  // Serve assets before API routes using an absolute path (independent of Render's working directory).
  // Keep HTML below the portal guards so static serving cannot bypass sign-in.
  app.use('/css', express.static(join(pub, 'css')));
  app.use('/images', express.static(join(pub, 'images')));
  app.use('/js', express.static(join(pub, 'js')));
  app.use('/vendor', express.static(join(pub, 'vendor')));

  // CSRF defence in depth: SameSite=Strict cookie + JSON-only state-changing requests.
  app.use('/api', (req, _res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && !req.is('application/json')) return next(new HttpError(415, 'json_required', 'JSON body required.'));
    next();
  });

  app.use('/api', attachUser(authService));
  app.use('/api', blockInstitutionalPartners(audit));
  app.use('/api/auth', authRoutes({ config, authService }));
  // Public visitors may read the service directory only.
  app.use('/api/services', (req, _res, next) => req.user?.role === 'public_visitor' && req.method !== 'GET'
    ? next(new HttpError(403, 'forbidden', 'Access denied. Insufficient permissions.')) : next());
  // Legacy user management endpoints remain available under /api/users; the dedicated admin API shares the same role guard.
  app.use('/api/admin', authorize(['system_administrator']));
  app.get('/api/admin/users', (_req, res) => res.json(users.list().map((u) => ({
    id: u.id, name: u.display_name, email: u.username, role: u.role, status: u.account_status,
  }))));
  app.patch('/api/admin/users/:id/role', (req, res, next) => {
    try {
      const updated = authService.changeRole(req.user.id, req.params.id, req.body?.role);
      res.json({ id: updated.id, name: updated.display_name, email: updated.username, role: updated.role, status: updated.account_status });
    } catch (err) { next(err); }
  });
  app.use('/api', accessRequestRoutes({ authService }));
  app.use('/api/users', userRoutes({ authService, users, audit }));
  app.use('/api', liveDataRoutes({ beyond, users, audit, db }));
  app.use('/api', researchRoutes({ datasets, audit }));
  app.use('/api', beyondReportingRoutes({ beyond, audit }));
  app.use('/api', institutionalMetricsRoutes({ beyond, audit }));
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'not_found', 'Not found.')));

  const portalTargets = {
    police: '/dashboard/police.html', court: '/dashboard/court.html',
    health: '/dashboard/health.html', county: '/dashboard/county.html',
    ngo: '/dashboard/ngo.html', academic: '/dashboard/academic.html',
    overview: '/app/index.html', records: '/app/records.html',
    fieldwork: '/app/fieldwork.html', abstraction: '/app/abstraction.html',
    directory: '/app/directory.html', readiness: '/app/readiness.html',
    reports: '/app/reports.html', users: '/app/users.html',
  };
  app.use(['/dashboard', '/dashboards', '/portals'], (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    res.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
    next();
  });
  const PAGE_ROLES = {
    '/app/admin.html': ['system_administrator'], '/app/users.html': ['system_administrator'], '/app/admin-users.html': ['system_administrator'],
    '/app/directory.html': ['system_administrator', 'principal_investigator', 'data_manager_analyst', 'institutional_focal_person', 'public_visitor'],
    '/app/about.html': ['system_administrator', 'principal_investigator', 'field_supervisor', 'research_enumerator', 'data_manager_analyst', 'institutional_focal_person', 'police_dci_focal_person', 'court_odpp_focal_person', 'public_visitor'],
    '/app/records.html': ['system_administrator', 'principal_investigator', 'field_supervisor', 'research_enumerator', 'data_manager_analyst'],
    '/app/abstraction.html': ['system_administrator', 'principal_investigator', 'field_supervisor', 'research_enumerator', 'data_manager_analyst'],
    '/app/fieldwork.html': ['system_administrator', 'principal_investigator', 'field_supervisor', 'research_enumerator', 'data_manager_analyst'],
    '/app/readiness.html': ['system_administrator', 'principal_investigator', 'data_manager_analyst', 'institutional_focal_person'],
    '/app/reports.html': ['system_administrator', 'principal_investigator', 'data_manager_analyst', 'institutional_focal_person', 'police_dci_focal_person', 'court_odpp_focal_person'],
    '/app/index.html': ['system_administrator', 'principal_investigator', 'field_supervisor', 'research_enumerator', 'data_manager_analyst'],
  };
  app.use('/app', attachUser(authService), (req, res, next) => {
    if (['/login.html', '/first-run.html', '/request-access.html'].includes(req.path)) return next();
    if (['/directory.html', '/about.html'].includes(req.path) && !req.user) return next();
    if (!req.user) return res.redirect('/app/login.html?next=' + encodeURIComponent(req.path));
    if (req.user.mustChangePassword || req.user.mfaEnrollmentRequired) return res.redirect('/app/first-run.html');
    const roles = PAGE_ROLES['/app' + req.path];
    if (!roles || !roles.includes(req.user.role)) return res.status(403).send('Access denied. Insufficient permissions.');
    next();
  });
  app.use('/about.html', (_req, res, next) => next());
  // Each portal has a dedicated sign-in URL, backed by the same secure login form.
  app.get('/portals/:portal/login', (req, res, next) => {
    if (!Object.hasOwn(portalTargets, req.params.portal)) return next();
    res.sendFile(join(pub, 'app', 'login.html'));
  });
  app.get(/^\/(?:dashboard|dashboards|portals)\/([a-z-]+)(?:\.html)?\/?$/, attachUser(authService), (req, res, next) => {
    const portal = req.params[0];
    if (!Object.hasOwn(portalTargets, portal)) return next();
    if (!req.user) return res.redirect('/portals/' + portal + '/login');
    if (req.user.mustChangePassword || req.user.mfaEnrollmentRequired) return res.redirect('/app/first-run.html');
    next();
  });

  app.use(express.static(pub)); // public site at /, secure workspace shell at /app/ (data only via the API)
  app.use('/dashboard', express.static(join(pub, 'dashboards'), { index: false, extensions: ['html'] })); // /dashboard/* static pages

  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, message: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json' });
    console.error('Unhandled error:', err.name, err.message); // name only - never log request content
    res.status(500).json({ error: 'server_error' });
  });

  return { app, repos: { users, sessions, audit, datasets, beyond }, authService };
}
