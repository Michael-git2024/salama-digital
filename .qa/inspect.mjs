import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db/index.js';
import { createApp } from '../src/app.js';
import { can } from '../src/auth/roles.js';

const cfg = loadConfig();
const db = openDb(cfg.dbPath);
const ctx = createApp({ config: cfg, db });
console.log('users:', db.prepare('SELECT username, role, is_active, account_status, must_change_password, failed_logins, locked_until FROM users').all());
try {
  const r = await ctx.authService.login({ username: 'sysadmin', password: 'Correct-Horse-9' });
  const me = ctx.authService.authenticate(r.token);
  console.log('principal:', { role: me.role, must: me.mustChangePassword, mfaReq: me.mfaEnrollmentRequired, manage: can(me.role, 'records:manage') });
} catch (e) {
  console.log('login error:', e.status, e.code, e.message);
}
