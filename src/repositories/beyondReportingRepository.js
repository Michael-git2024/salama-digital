// All SQL for the "Beyond Reporting" tables (migration 002). Swap for Postgres later
// by re-implementing against pg with the same method signatures.
// Rows are de-identified abstractions only; any direct identifier is rejected upstream
// by lib/piiValidator.js before it ever reaches this code.
import { randomUUID } from 'node:crypto';

const now = () => new Date().toISOString();

const RETENTION_TIERS = ['active', 'flagged_for_deletion', 'anonymized'];

// camelCase input -> snake_case DB columns
const cols = (fields) => Object.fromEntries(Object.entries(fields).map(([k, v]) => [k.replace(/[A-Z]/g, (c) => '_' + c.toLowerCase()), v]));

function insertAbstraction(db, table, fields) {
  const f = cols(fields);
  const id = randomUUID();
  const t = now();
  const keys = Object.keys(f);
  db.prepare(`INSERT INTO ${table} (id, ${keys.join(', ')}, created_at) VALUES (${keys.map(() => '?').join(', ')}, ?, ?)`)
    .run(id, ...keys.map((k) => f[k]), t);
  return { id, ...f, created_at: t };
}

export function createBeyondReportingRepository(db) {

  return {
    // ---- ingestion (police / odpp+courts / health) ----
    insertPoliceAbstraction(fields) { return insertAbstraction(db, 'police_abstractions', fields); },
    insertOdppAbstraction(fields) { return insertAbstraction(db, 'odpp_court_abstractions', fields); },
    insertHealthAbstraction(fields) { return insertAbstraction(db, 'health_gbvrc_abstractions', fields); },
    listPoliceAbstractions: () => db.prepare('SELECT * FROM police_abstractions ORDER BY created_at').all(),
    listOdppAbstractions: () => db.prepare('SELECT * FROM odpp_court_abstractions ORDER BY created_at').all(),
    listHealthAbstractions: () => db.prepare('SELECT * FROM health_gbvrc_abstractions ORDER BY created_at').all(),

    // ---- linkage (PI-authorized only) ----
    createLinkageAuthorization({ issuedBy, purpose, expiresAt }) {
      const token = randomUUID();
      db.prepare('INSERT INTO linkage_authorizations (token, issued_by, purpose, expires_at, created_at) VALUES (?,?,?,?,?)')
        .run(token, issuedBy, purpose, expiresAt, now());
      return { token, issuedBy, purpose, expiresAt };
    },
    activeLinkageToken(token) {
      const t = db.prepare('SELECT * FROM linkage_authorizations WHERE token = ?').get(token);
      return t && !t.revoked_at && new Date(t.expires_at) > new Date() ? t : null;
    },
    createRecordLink({ sourceInstitution, sourceRecordId, targetInstitution, targetRecordId, authorizationToken, linkedBy }) {
      if (!this.activeLinkageToken(authorizationToken)) throw new Error('no_active_authorization');
      const id = randomUUID();
      db.prepare(`INSERT INTO record_links (id, source_institution, source_record_id, target_institution, target_record_id, authorization_token, linked_by, created_at)
                  VALUES (?,?,?,?,?,?,?,?)`)
        .run(id, sourceInstitution, sourceRecordId, targetInstitution, targetRecordId, authorizationToken, linkedBy, now());
      return { id, sourceInstitution, targetInstitution };
    },
    listRecordLinks: () => db.prepare('SELECT * FROM record_links ORDER BY created_at').all(),

    // ---- service directory & readiness ----
    insertService(s) {
      const id = randomUUID();
      db.prepare(`INSERT INTO services (id, name, type, county, sub_county, verified, open_24_7, private_room, operating_hours_verified, staffing_adequate, last_audited_at)
                  VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .run(id, s.name, s.type, s.county, s.subCounty, s.verified === undefined ? 1 : s.verified ? 1 : 0,
          s.open247 ? 1 : 0, s.privateRoom ? 1 : 0, s.operatingHoursVerified === undefined ? 1 : s.operatingHoursVerified ? 1 : 0,
          s.staffingAdequate ?? 'Yes', now());
      return this.getService(id);
    },
    getService: (id) => db.prepare('SELECT * FROM services WHERE id = ?').get(id),
    listServices: (filters = {}) => {
      const clauses = [], values = [];
      if (filters.county) { clauses.push('county = ?'); values.push(filters.county); }
      if (filters.type) { clauses.push('type = ?'); values.push(filters.type); }
      if (filters.search) { clauses.push('(name LIKE ? OR sub_county LIKE ?)'); values.push(`%${filters.search}%`, `%${filters.search}%`); }
      return db.prepare(`SELECT * FROM services ${clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''} ORDER BY county, name`).all(...values);
    },
    updateService(id, s) {
      const current = this.getService(id);
      if (!current) return null;
      db.prepare(`UPDATE services SET name = ?, type = ?, county = ?, sub_county = ?, verified = ?, open_24_7 = ?, private_room = ?, operating_hours_verified = ?, staffing_adequate = ?, last_audited_at = ? WHERE id = ?`)
        .run(s.name ?? current.name, s.type ?? current.type, s.county ?? current.county, s.subCounty ?? current.sub_county,
          s.verified === undefined ? current.verified : (s.verified ? 1 : 0), s.open247 === undefined ? current.open_24_7 : (s.open247 ? 1 : 0),
          s.privateRoom === undefined ? current.private_room : (s.privateRoom ? 1 : 0), s.operatingHoursVerified === undefined ? current.operating_hours_verified : (s.operatingHoursVerified ? 1 : 0),
          s.staffingAdequate ?? current.staffing_adequate, now(), id);
      return this.getService(id);
    },
    deleteService(id) { return db.prepare('DELETE FROM services WHERE id = ?').run(id).changes > 0; },
    summary() {
      return {
        total_records: db.prepare('SELECT COUNT(*) AS n FROM research_records').get().n,
        active_sites: db.prepare("SELECT COUNT(DISTINCT county || ':' || site_type) AS n FROM research_records").get().n,
        pending_flags: db.prepare(`SELECT COUNT(*) AS n FROM research_records WHERE retention_status = 'flagged_for_deletion'`).get().n,
      };
    },
    listResearchRecords({ page = 1, limit = 20, search = '', county = '', siteType = '', category = '' } = {}) {
      const clauses = [], values = [];
      if (search) { clauses.push('(study_id LIKE ? OR county LIKE ? OR category LIKE ?)'); values.push(`%${search}%`, `%${search}%`, `%${search}%`); }
      if (county) { clauses.push('county = ?'); values.push(county); }
      if (siteType) { clauses.push('site_type = ?'); values.push(siteType); }
      if (category) { clauses.push('category = ?'); values.push(category); }
      const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
      const total = db.prepare(`SELECT COUNT(*) AS n FROM research_records ${where}`).get(...values).n;
      const data = db.prepare(`SELECT id, study_id, county, site_type, age_band, category, referral_status, created_at FROM research_records ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
        .all(...values, limit, (page - 1) * limit);
      return { data, page, limit, total, totalPages: Math.ceil(total / limit) };
    },
    getResearchRecord: (id) => db.prepare('SELECT * FROM research_records WHERE id = ?').get(id),
    updateResearchRecord(id, r) {
      const current = this.getResearchRecord(id);
      if (!current) return null;
      db.prepare(`UPDATE research_records SET study_id = ?, county = ?, site_type = ?, age_band = ?, category = ?, referral_status = ? WHERE id = ?`)
        .run(r.studyId ?? current.study_id, r.county ?? current.county, r.siteType ?? current.site_type, r.ageBand ?? current.age_band,
          r.category ?? current.category, r.referralStatus ?? current.referral_status, id);
      return this.getResearchRecord(id);
    },
    deleteResearchRecord(id) { return db.prepare('DELETE FROM research_records WHERE id = ?').run(id).changes > 0; },

    // ---- referrals (status preserves 'Not Completed' vs 'Not Documented') ----
    insertReferral(r) {
      const id = randomUUID();
      const t = now();
      db.prepare(`INSERT INTO referrals (id, coded_record_id, from_service_id, to_service_id, county, category, status, status_notes, created_by, created_at, updated_at)
                  VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
        .run(id, r.codedRecordId, r.fromServiceId ?? null, r.toServiceId, r.county, r.category, r.status ?? 'Initiated', r.statusNotes ?? null, r.createdBy, t, t);
      return this.getReferral(id);
    },
    getReferral: (id) => db.prepare('SELECT * FROM referrals WHERE id = ?').get(id),
    updateReferralStatus(id, status, statusNotes) {
      const allowed = ['Initiated', 'Completed', 'Not Completed', 'Not Documented'];
      if (!allowed.includes(status)) throw new Error('invalid_referral_status');
      db.prepare('UPDATE referrals SET status = ?, status_notes = ?, updated_at = ? WHERE id = ?')
        .run(status, statusNotes ?? null, now(), id);
      return this.getReferral(id);
    },
    listReferrals: () => db.prepare('SELECT * FROM referrals ORDER BY created_at').all(),

    // ---- aggregate analytics with small-cell suppression (min cell = 5) ----
    aggregate({ groupBy = 'county', category = null }) {
      const col = ['county', 'site_type', 'age_band', 'sex'].includes(groupBy) ? groupBy : 'county';
      const rows = category
        ? db.prepare(`SELECT ${col} AS bucket, COUNT(*) AS n FROM research_records WHERE category = ? GROUP BY ${col}`).all(category)
        : db.prepare(`SELECT ${col} AS bucket, COUNT(*) AS n FROM research_records GROUP BY ${col}`).all();
      // small-cell suppression: hide any group with fewer than 5 individuals
      return rows.map((r) => ({ bucket: r.bucket, count: r.n >= 5 ? r.n : null, suppressed: r.n < 5 }));
    },
    insertResearchRecord(r) {
      const id = randomUUID();
      db.prepare(`INSERT INTO research_records (id, study_id, county, site_type, age_band, sex, category, referral_status, created_at)
                  VALUES (?,?,?,?,?,?,?,?,?)`)
        .run(id, r.studyId, r.county, r.siteType, r.ageBand, r.sex ?? 'Female', r.category, r.referralStatus, now());
      return this.getResearchRecord(id);
    },

    // ---- retention lifecycle ----
    setRetentionStatus(table, id, status) {
      if (!RETENTION_TIERS.includes(status)) throw new Error('invalid_retention_status');
      const info = db.prepare(`UPDATE ${table} SET retention_status = ? WHERE id = ?`).run(status, id);
      if (info.changes === 0) throw new Error('not_found');
      return true;
    },

    // ---- institutional portal live metrics (all computed from DB; zeros/empty on empty DB) ----
    portalMetrics(mandate) {
      const groupCount = (sql, ...params) => db.prepare(sql).all(...params);
      if (mandate === 'health') {
        const totals = db.prepare(`SELECT COALESCE(SUM(attendance_count), 0) AS attended,
          COALESCE(SUM(CASE WHEN clinical_referral = 'Yes' THEN attendance_count ELSE 0 END), 0) AS clinical_referrals,
          COALESCE(SUM(CASE WHEN LOWER(service_utilization) LIKE '%counsel%' THEN attendance_count ELSE 0 END), 0) AS counselling
          FROM health_gbvrc_abstractions`).get();
        const referralsOut = db.prepare('SELECT COUNT(*) AS n FROM referrals').get().n;
        const byCategory = groupCount('SELECT category AS label, COALESCE(SUM(attendance_count), 0) AS count FROM health_gbvrc_abstractions GROUP BY category ORDER BY count DESC');
        const breakdown = groupCount('SELECT service_utilization AS label, COALESCE(SUM(attendance_count), 0) AS count FROM health_gbvrc_abstractions GROUP BY service_utilization ORDER BY count DESC');
        const recent = groupCount('SELECT SUBSTR(id, 1, 8) AS coded_ref, county, service_utilization, clinical_referral, created_at FROM health_gbvrc_abstractions ORDER BY created_at DESC LIMIT 10');
        return {
          mandate: 'health',
          metrics: { clientsAttended: totals.attended, clinicalReferrals: totals.clinical_referrals, counsellingSessions: totals.counselling, referralsOut },
          byCategory, breakdown, recent,
        };
      }
      if (mandate === 'county') {
        const verifiedServices = db.prepare('SELECT COUNT(*) AS n FROM services WHERE verified = 1').get().n;
        const hoursVerified = db.prepare('SELECT COUNT(*) AS n FROM services WHERE operating_hours_verified = 1').get().n;
        const totalFacilities = db.prepare('SELECT COUNT(*) AS n FROM services').get().n;
        const multiAgencyCases = db.prepare('SELECT COUNT(*) AS n FROM referrals').get().n;
        const byCounty = groupCount('SELECT county AS label, COUNT(*) AS count FROM research_records GROUP BY county ORDER BY count DESC');
        const referralStatuses = groupCount('SELECT status AS label, COUNT(*) AS count FROM referrals GROUP BY status ORDER BY count DESC');
        const recent = groupCount(`SELECT r.coded_record_id, r.county, r.category, r.status, r.created_at, COALESCE(s.name, 'Unassigned') AS lead_agency
          FROM referrals r LEFT JOIN services s ON s.id = r.to_service_id ORDER BY r.created_at DESC LIMIT 10`);
        return {
          mandate: 'county',
          metrics: { verifiedServices, hoursVerified, totalFacilities, multiAgencyCases },
          byCounty, referralStatuses, recent,
        };
      }
      if (mandate === 'ngo') {
        const totalIntakes = db.prepare('SELECT COUNT(*) AS n FROM referrals').get().n;
        const activeCases = db.prepare("SELECT COUNT(*) AS n FROM referrals WHERE status = 'Initiated'").get().n;
        const completedCases = db.prepare("SELECT COUNT(*) AS n FROM referrals WHERE status = 'Completed'").get().n;
        const shelters = db.prepare("SELECT COUNT(*) AS n FROM services WHERE type IN ('NGO', 'Shelter')").get().n;
        const byStatus = groupCount('SELECT status AS label, COUNT(*) AS count FROM referrals GROUP BY status ORDER BY count DESC');
        const byCounty = groupCount('SELECT county AS label, COUNT(*) AS count FROM referrals GROUP BY county ORDER BY count DESC');
        const recent = groupCount(`SELECT r.coded_record_id, r.county, r.category, r.status, r.created_at, COALESCE(s.type, 'NGO') AS entry_type
          FROM referrals r LEFT JOIN services s ON s.id = r.from_service_id ORDER BY r.created_at DESC LIMIT 10`);
        return {
          mandate: 'ngo',
          metrics: { totalIntakes, activeCases, completedCases, shelters },
          byStatus, byCounty, recent,
        };
      }
      if (mandate === 'academic') {
        const s = this.summary();
        const linkedRecords = db.prepare('SELECT COUNT(*) AS n FROM record_links').get().n;
        const totalFacilities = db.prepare('SELECT COUNT(*) AS n FROM services').get().n;
        const byCategory = groupCount('SELECT category AS label, COUNT(*) AS n FROM research_records GROUP BY category ORDER BY n DESC')
          .map((r) => ({ label: r.label, count: r.n >= 5 ? r.n : null, rawCount: r.n, suppressed: r.n < 5 }));
        const byCounty = groupCount('SELECT county AS label, COUNT(*) AS n FROM research_records GROUP BY county ORDER BY n DESC')
          .map((r) => ({ label: r.label, count: r.n >= 5 ? r.n : null, suppressed: r.n < 5 }));
        const outputs = groupCount('SELECT county, site_type, category, COUNT(*) AS n FROM research_records GROUP BY county, site_type, category ORDER BY n DESC LIMIT 12')
          .map((r) => ({ county: r.county, site_type: r.site_type, category: r.category, count: r.n >= 5 ? r.n : null, suppressed: r.n < 5 }));
        return {
          mandate: 'academic',
          metrics: { totalRecords: s.total_records, activeSites: s.active_sites, linkedRecords, totalFacilities },
          byCategory, byCounty, outputs,
        };
      }
      return null;
    },
  };
}
