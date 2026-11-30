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

const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const pub = join(rootDir, 'public');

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

  // Disable caching across all routes
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    next();
  });

  // Force root route to serve exact index.html with inline CSS
  app.get(['/', '/index.html'], (_req, res) => res.sendFile(join(rootDir, 'index.html')));

  // Internal surface is never indexed. CDN origins are explicitly allowlisted above.
  app.use(['/api', '/app'], (_req, res, next) => {
    res.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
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

  const SUBCOUNTY_COORDS = {
    'kilifi north': { lat: -3.6305, lng: 39.8499 }, 'kilifi south': { lat: -3.8500, lng: 39.7800 },
    'malindi': { lat: -3.2175, lng: 40.1191 }, 'magarini': { lat: -3.0000, lng: 40.1000 },
    'ganze': { lat: -3.7000, lng: 39.5500 }, 'kaloleni': { lat: -3.8000, lng: 39.6000 },
    'rabai': { lat: -3.9300, lng: 39.5700 }, 'kauma': { lat: -3.6000, lng: 39.7500 },
    'chonyi': { lat: -3.7800, lng: 39.7300 }, 'mombasa': { lat: -4.0435, lng: 39.6682 },
    'mvita': { lat: -4.0550, lng: 39.6630 }, 'nyali': { lat: -4.0250, lng: 39.7000 },
    'kisauni': { lat: -3.9800, lng: 39.7100 }, 'changamwe': { lat: -4.0200, lng: 39.6200 },
    'likoni': { lat: -4.0850, lng: 39.6550 }, 'jomvu': { lat: -4.0050, lng: 39.6000 },
  };
  app.get('/api/map/services', (req, res) => {
    const list = beyond.listServices();
    if (list.length > 0) {
      return res.json(list.map((s, idx) => {
        const base = SUBCOUNTY_COORDS[(s.sub_county || '').toLowerCase().trim()] || SUBCOUNTY_COORDS[(s.county || '').toLowerCase().trim()] || { lat: -3.6305, lng: 39.8499 };
        const offsetLat = ((idx % 5) - 2) * 0.005;
        const offsetLng = (((idx + 2) % 5) - 2) * 0.005;
        return {
          id: s.id, name: s.name, type: s.type, county: s.county, sub_county: s.sub_county,
          verified: s.verified === 1 || s.verified === true, open_24_7: s.open_24_7 === 1 || s.open_24_7 === true,
          private_room: s.private_room === 1 || s.private_room === true,
          operating_hours_verified: s.operating_hours_verified === 1 || s.operating_hours_verified === true,
          lat: Number((base.lat + offsetLat).toFixed(4)), lng: Number((base.lng + offsetLng).toFixed(4)),
        };
      }));
    }
    res.json([
      { id: 'srv-1', name: 'Kilifi County Referral Hospital GBVRC', type: 'Health', county: 'Kilifi', sub_county: 'Kilifi North', verified: true, open_24_7: true, private_room: true, operating_hours_verified: true, lat: -3.6305, lng: 39.8499 },
      { id: 'srv-2', name: 'Malindi Sub-County Hospital GBV Centre', type: 'Health', county: 'Kilifi', sub_county: 'Malindi', verified: true, open_24_7: true, private_room: true, operating_hours_verified: true, lat: -3.2175, lng: 40.1191 },
      { id: 'srv-3', name: 'Kilifi Police Station Gender Desk', type: 'Police', county: 'Kilifi', sub_county: 'Kilifi North', verified: true, open_24_7: true, private_room: true, operating_hours_verified: true, lat: -3.6280, lng: 39.8520 },
      { id: 'srv-4', name: 'Malindi Police Station Gender Desk & DCI', type: 'Police', county: 'Kilifi', sub_county: 'Malindi', verified: true, open_24_7: true, private_room: false, operating_hours_verified: true, lat: -3.2150, lng: 40.1160 },
      { id: 'srv-5', name: 'Mariakani Sub-County Hospital GBVRC', type: 'Health', county: 'Kilifi', sub_county: 'Kaloleni', verified: true, open_24_7: true, private_room: true, operating_hours_verified: true, lat: -3.8650, lng: 39.4750 },
      { id: 'srv-6', name: 'Coast Coastline Women Crisis Center', type: 'Shelter', county: 'Kilifi', sub_county: 'Kilifi South', verified: true, open_24_7: true, private_room: true, operating_hours_verified: true, lat: -3.8500, lng: 39.7800 },
      { id: 'srv-7', name: 'Coast Education & Legal Aid Hub', type: 'NGO', county: 'Kilifi', sub_county: 'Ganze', verified: true, open_24_7: false, private_room: true, operating_hours_verified: true, lat: -3.7000, lng: 39.5500 },
      { id: 'srv-8', name: 'Coast General Teaching & Referral Hospital GBVRC', type: 'Health', county: 'Mombasa', sub_county: 'Mvita', verified: true, open_24_7: true, private_room: true, operating_hours_verified: true, lat: -4.0435, lng: 39.6682 },
      { id: 'srv-9', name: 'Central Police Station Mombasa Gender Desk', type: 'Police', county: 'Mombasa', sub_county: 'Mvita', verified: true, open_24_7: true, private_room: true, operating_hours_verified: true, lat: -4.0500, lng: 39.6710 },
      { id: 'srv-10', name: 'Tewana Safe Shelter', type: 'Shelter', county: 'Mombasa', sub_county: 'Nyali', verified: true, open_24_7: true, private_room: true, operating_hours_verified: true, lat: -4.0250, lng: 39.7000 },
    ]);
  });
  app.get('/api/analytics/police', authorize(['super_admin', 'police']), (_req, res) => {
    const rows = beyond.listPoliceAbstractions();
    res.json({
      metrics: {
        casesReported: rows.length,
        p3FormsIssued: rows.filter((r) => r.p3_issued === 'Yes').length,
        referralsToHealth: rows.filter((r) => r.referral_initiated === 'Yes').length,
        pendingInvestigations: rows.filter((r) => r.p3_issued !== 'Yes').length,
      },
      records: rows,
    });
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
    '/app/map.html': ['system_administrator', 'principal_investigator', 'data_manager_analyst', 'institutional_focal_person', 'public_visitor'],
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
    if (['/directory.html', '/map.html', '/about.html'].includes(req.path) && !req.user) return next();
    if (!req.user) return res.redirect('/app/login.html?next=' + encodeURIComponent(req.path));
    if (req.user.mustChangePassword || req.user.mfaEnrollmentRequired) return res.redirect('/app/first-run.html');
    const roles = PAGE_ROLES['/app' + req.path];
    if (!roles || !roles.includes(req.user.role)) return res.status(403).send('Access denied. Insufficient permissions.');
    next();
  });
  app.get('/records.html', attachUser(authService), (req, res, next) => {
    if (!req.user) return res.redirect('/app/login.html?next=/records.html');
    const allowed = ['system_administrator', 'principal_investigator', 'field_supervisor', 'research_enumerator', 'data_manager_analyst'];
    if (!allowed.includes(req.user.role)) return res.status(403).send('Access denied. Insufficient permissions.');
    next();
  });
  app.get('/admin.html', attachUser(authService), (req, res, next) => {
    if (!req.user) return res.redirect('/app/login.html?next=/admin.html');
    if (req.user.role !== 'system_administrator') return res.status(403).send('Access denied. Insufficient permissions.');
    next();
  });
  app.get('/police.html', (_req, res) => res.redirect('/dashboard/police.html'));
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

  app.use(express.static(pub, { index: false })); // static assets under public/ without overriding root /
  app.use('/dashboard', express.static(join(rootDir, 'dashboard'), { index: false, extensions: ['html'] }));
  app.use('/dashboard', express.static(join(pub, 'dashboards'), { index: false, extensions: ['html'] })); // /dashboard/* static pages

  app.use((err, _req, res, _next) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.code, message: err.message });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'bad_json' });
    console.error('Unhandled error:', err.name, err.message); // name only - never log request content
    res.status(500).json({ error: 'server_error' });
  });

  return { app, repos: { users, sessions, audit, datasets, beyond }, authService };
}
