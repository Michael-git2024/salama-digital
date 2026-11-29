import { openDb } from '../src/db/index.js';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

const config = loadConfig();
const db = openDb(config.dbPath);
const { authService } = createApp({ config, db });
const PW = 'Correct-Horse-9';
for (const [username, role] of [['sysadmin', 'system_administrator'], ['pi.demo', 'principal_investigator'], ['enum.demo', 'research_enumerator']]) {
  if (!db.prepare('SELECT id FROM users WHERE username = ?').get(username)) {
    await authService.createUser({ username, displayName: username, password: PW, role, mustChangePassword: false });
  }
}
await authService.createUser({ username: 'pending.demo', displayName: 'Pending Demo', password: PW, role: 'field_supervisor', pending: true, mustChangePassword: false }).catch(() => { });
console.log('users ready', db.prepare('SELECT username, role, account_status FROM users').all());
