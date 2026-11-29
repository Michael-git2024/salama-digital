// Single place for all configuration and secrets.
import 'dotenv/config';

const list = (v, d) => (v === undefined ? d : String(v).split(',').map((s) => s.trim()).filter(Boolean));
const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export function loadConfig(overrides = {}) {
  const env = process.env;
  const isTest = env.NODE_ENV === 'test';
  const cfg = {
    env: env.NODE_ENV || 'development',
    port: num(env.PORT, 3000),
    dbPath: env.DB_PATH || './data/salama.db',
    jwtSecret: env.JWT_SECRET || 'salama-digital-default-fallback-jwt-secret-minimum-32-chars-long',
    mfaEncKey: env.MFA_ENC_KEY || '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef',
    sessionIdleMinutes: num(env.SESSION_IDLE_MINUTES, 30),
    sessionMaxHours: num(env.SESSION_MAX_HOURS, 8),
    maxFailedLogins: num(env.MAX_FAILED_LOGINS, 5),
    lockoutMinutes: num(env.LOCKOUT_MINUTES, 15),
    // Defaults are applied only when the variable is truly unset. An explicitly empty value means
    // "no roles require MFA" (e.g. a private deployment fronted by an institutional IdP).
    mfaRequiredRoles: 'MFA_REQUIRED_ROLES' in env
      ? list(env.MFA_REQUIRED_ROLES, [])
      : ['system_administrator', 'principal_investigator', 'data_manager_analyst'],
    cookieSecure: env.COOKIE_SECURE ? env.COOKIE_SECURE === 'true' : env.NODE_ENV === 'production',
    ...overrides,
  };
  if (!cfg.jwtSecret || cfg.jwtSecret.length < 32) throw new Error('JWT_SECRET missing or shorter than 32 chars (see .env.example)');
  if (!/^[0-9a-f]{64}$/i.test(cfg.mfaEncKey)) throw new Error('MFA_ENC_KEY must be 64 hex chars (see .env.example)');
  return cfg;
}
