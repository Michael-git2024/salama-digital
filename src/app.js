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
import { attachUser, blockInstitutionalPartners } from './middleware/auth.js';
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
