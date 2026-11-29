import { Router } from 'express';
import { requirePermission } from '../middleware/auth.js';
import { extractAndValidateDeidentified } from '../lib/piiValidator.js';
import { HttpError } from '../lib/errors.js';

const text = (v) => typeof v === 'string' ? v.trim() : '';
const recordInput = (body) => ({
  studyId: text(body.study_id ?? body.studyId), county: text(body.county),
  siteType: text(body.site_type ?? body.siteType), ageBand: text(body.age_band ?? body.ageBand),
  sex: text(body.sex) || 'Female', category: text(body.category),
  referralStatus: text(body.referral_status ?? body.referralStatus) || 'Not Documented',
});
const validateRecord = (record) => {
  if (!record.studyId || !record.county || !record.siteType || !record.ageBand || !record.category)
    throw new HttpError(400, 'invalid_record', 'study_id, county, site_type, age_band and category are required.');
  if (!['Initiated', 'Completed', 'Not Completed', 'Not Documented'].includes(record.referralStatus))
    throw new HttpError(400, 'invalid_record', 'Invalid referral_status.');
  return record;
};

export function liveDataRoutes({ beyond, users, audit, db }) {
  const r = Router();
  const log = (req, action, id) => audit.log({ actorId: req.user.id, action, entityType: 'live_data', entityId: id ?? null, endpoint: req.originalUrl, ipAddress: req.ip });

  // ---- research records (paginated, searched, filtered by the DATABASE) ----
  r.get('/records', requirePermission('records:read', audit), (req, res) => {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
    const result = beyond.listResearchRecords({
      page, limit, search: text(req.query.search), county: text(req.query.county),
      siteType: text(req.query.site_type), category: text(req.query.category),
    });
    log(req, 'records.list'); res.json(result);
  });
  r.post('/records', requirePermission('records:manage', audit), (req, res, next) => {
    try {
      const record = validateRecord(recordInput(req.body || {}));
      const saved = beyond.insertResearchRecord(record);
      log(req, 'records.create', saved.id); res.status(201).json(saved);
    } catch (e) { next(e); }
  });
  r.post('/records/import', requirePermission('records:import', audit), (req, res, next) => {
    try {
      const rows = extractAndValidateDeidentified({ csv: req.body?.csv });
      const records = rows.map((row) => validateRecord(recordInput(row)));
      const saved = db.transaction(() => records.map((record) => beyond.insertResearchRecord(record)))();
      log(req, 'records.import', String(saved.length)); res.status(201).json({ count: saved.length });
    } catch (e) {
      if (e instanceof HttpError) return next(e);
      if (String(e?.message).includes('UNIQUE')) return next(new HttpError(409, 'duplicate_study_id', 'A record with that study_id already exists.'));
      next(e);
    }
  });
  r.patch('/records/:id', requirePermission('records:manage', audit), (req, res, next) => {
    try {
      const record = validateRecord(recordInput(req.body || {}));
      const saved = beyond.updateResearchRecord(req.params.id, record);
      if (!saved) throw new HttpError(404, 'not_found', 'Record not found.');
      log(req, 'records.update', saved.id); res.json(saved);
    } catch (e) { next(e); }
  });
  r.delete('/records/:id', requirePermission('records:delete', audit), (req, res, next) => {
    try {
      if (!beyond.deleteResearchRecord(req.params.id)) throw new HttpError(404, 'not_found', 'Record not found.');
      log(req, 'records.delete', req.params.id); res.json({ ok: true });
    } catch (e) { next(e); }
  });

  // ---- public aggregate counters (no record-level data, no identifiers) ----
  r.get('/public/stats', (_req, res) => {
    const summary = beyond.summary();
    const domains = db.prepare('SELECT COUNT(DISTINCT category) AS n FROM research_records').get().n;
    res.json({ total_records: summary.total_records, active_sites: summary.active_sites, domains });
  });

  // ---- dashboard metrics straight from the database ----
  r.get('/analytics/summary', requirePermission('analytics:summary:read', audit), (req, res) => {
    const summary = beyond.summary(); log(req, 'analytics.summary'); res.json(summary);
  });
  r.get('/portal-metrics/:mandate', requirePermission('analytics:summary:read', audit), (req, res, next) => {
    const data = beyond.portalMetrics(text(req.params.mandate));
    if (!data) return next(new HttpError(404, 'not_found', 'Unknown portal mandate.'));
    log(req, `portal.metrics.${data.mandate}`); res.json(data);
  });
  r.get('/system/overview', requirePermission('system:overview', audit), (req, res) => {
    const summary = beyond.summary();
    let dbStatus = 'ok'; try { db.prepare('SELECT 1').get(); } catch { dbStatus = 'unavailable'; }
    audit.log({ actorId: req.user.id, action: 'system.overview', entityType: 'live_data', endpoint: req.originalUrl, ipAddress: req.ip });
    res.json({ ...users.summary(), ...summary, health: { status: dbStatus, database: dbStatus, checked_at: new Date().toISOString() } });
  });

  // ---- service directory ----
  r.get('/services', requirePermission('services:read', audit), (req, res) => {
    const items = beyond.listServices({ county: text(req.query.county), type: text(req.query.type), search: text(req.query.search) });
    log(req, 'services.list'); res.json(items);
  });
  r.post('/services', requirePermission('services:manage', audit), (req, res, next) => {
    try {
      const b = req.body || {};
      if (!text(b.name) || !text(b.county) || !text(b.sub_county ?? b.subCounty) || !['Health', 'Police', 'NGO', 'Shelter'].includes(text(b.type)))
        throw new HttpError(400, 'invalid_payload', 'name, type, county and sub_county are required.');
      const service = beyond.insertService({
        name: text(b.name), type: text(b.type), county: text(b.county), subCounty: text(b.sub_county ?? b.subCounty),
        verified: b.verified !== false, open247: !!b.open_24_7, privateRoom: !!b.private_room,
      });
      log(req, 'services.create', service.id); res.status(201).json(service);
    } catch (e) { next(e); }
  });
  r.patch('/services/:id', requirePermission('services:manage', audit), (req, res, next) => {
    try {
      const b = req.body || {};
      const service = beyond.updateService(req.params.id, {
        name: text(b.name) || undefined, type: text(b.type) || undefined, county: text(b.county) || undefined,
        subCounty: text(b.sub_county ?? b.subCounty) || undefined, verified: b.verified,
        open247: b.open_24_7, privateRoom: b.private_room === 'Yes' ? true : b.private_room === 'No' ? false : b.private_room,
        operatingHoursVerified: b.operating_hours_verified === 'Yes' ? true : b.operating_hours_verified === 'No' ? false : b.operating_hours_verified,
        staffingAdequate: ['Yes', 'Partial', 'No'].includes(text(b.staffing_adequate)) ? text(b.staffing_adequate) : undefined,
      });
      if (!service) throw new HttpError(404, 'not_found', 'Service not found.');
      log(req, 'services.update', service.id); res.json(service);
    } catch (e) { next(e); }
  });
  r.delete('/services/:id', requirePermission('services:manage', audit), (req, res, next) => {
    try {
      if (!beyond.deleteService(req.params.id)) throw new HttpError(404, 'not_found', 'Service not found.');
      log(req, 'services.delete', req.params.id); res.json({ ok: true });
    } catch (e) { next(e); }
  });
  return r;
}
