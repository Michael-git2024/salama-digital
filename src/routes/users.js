import { Router } from 'express';
import { requirePermission } from '../middleware/auth.js';
import { ACCOUNT_ROLES, HOME_FOR_ROLE } from '../auth/roles.js';
import { HttpError } from '../lib/errors.js';

const SAFE_FIELDS = ['id', 'username', 'display_name', 'role', 'is_active', 'account_status', 'mfa_enabled', 'created_at', 'deactivated_at'];
const shape = (u) => u && Object.fromEntries(SAFE_FIELDS.map((k) => [k, u[k]]));
const load = (users, id) => users.list().find((u) => u.id === id) || users.findById(id);
const REQUESTABLE_ROLES = [
  'principal_investigator', 'field_supervisor', 'research_enumerator',
  'data_manager_analyst', 'institutional_focal_person',
];

// Public request-access endpoint: creates a PENDING account that a System Administrator must approve.
export function accessRequestRoutes({ authService }) {
  const r = Router();
  const submit = async (req, res, next) => {
    try {
      const b = req.body || {};
      const username = String(b.username || b.email || '').trim().toLowerCase();
      const displayName = String(b.displayName || b.fullName || '').trim();
      if (!REQUESTABLE_ROLES.includes(b.role)) throw new HttpError(400, 'invalid_role', 'Select a requestable role.');
      const u = await authService.createUser({ username, displayName, role: b.role, password: b.temporaryPassword || b.password, pending: true, mustChangePassword: true });
      res.status(201).json({ ok: true, id: u.id, status: 'pending' });
    } catch (e) { next(e); }
  };
  r.post('/request-access', submit);
  r.post('/users/request', submit);
  return r;
}

export function userRoutes({ authService, users, audit }) {
  const r = Router();
  r.use(requirePermission('users:manage', audit));
  r.get('/', (_req, res) => res.json(users.list().map(shape)));
  r.get('/summary', (_req, res) => res.json(users.summary()));
  r.get('/roles', (_req, res) => res.json(ACCOUNT_ROLES.map((role) => ({ role, home: HOME_FOR_ROLE[role] || '/app/index.html' }))));
  r.post('/', async (req, res, next) => {
    try {
      const b = req.body || {};
      const u = await authService.createUser({ username: b.username, displayName: b.displayName, role: b.role, password: b.temporaryPassword, actorId: req.user.id, pending: !!b.pending });
      res.status(201).json(shape(u));
    } catch (e) { next(e); }
  });
  r.patch('/:id', (req, res, next) => {
    try {
      const b = req.body || {};
      if (b.role !== undefined) authService.changeRole(req.user.id, req.params.id, b.role);
      if (b.status !== undefined) authService.setStatus(req.user.id, req.params.id, b.status);
      else if (b.isActive !== undefined) authService.setActive(req.user.id, req.params.id, !!b.isActive);
      res.json(shape(load(users, req.params.id)));
    } catch (e) { next(e); }
  });
  r.post('/:id/approve', (req, res, next) => {
    try { authService.setStatus(req.user.id, req.params.id, 'approved'); res.json(shape(load(users, req.params.id))); }
    catch (e) { next(e); }
  });
  r.post('/:id/deactivate', (req, res, next) => { try { authService.setActive(req.user.id, req.params.id, false); res.json({ ok: true }); } catch (e) { next(e); } });
  r.post('/:id/reactivate', (req, res, next) => { try { authService.setActive(req.user.id, req.params.id, true); res.json({ ok: true }); } catch (e) { next(e); } });
  return r;
}
