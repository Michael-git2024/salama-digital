const Database = require('better-sqlite3');
const db = new Database('data/salama.db');

console.log('Tables:');
const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").all();
console.log(tables.map(r => r.name).join(', '));

try {
  const c = db.prepare('SELECT COUNT(*) AS n FROM research_records').get();
  console.log('research_records count:', c.n);
} catch (e) {
  console.log('research_records table does NOT exist:', e.message);
}

try {
  const u = db.prepare('SELECT COUNT(*) AS n FROM users').get();
  console.log('users count:', u.n);
} catch (e) {
  console.log('users error:', e.message);
}

try {
  const col = db.prepare("PRAGMA table_info(users)").all().map(c => c.name).join(', ');
  console.log('users columns:', col);
} catch (e) {}

try {
  const col2 = db.prepare("PRAGMA table_info(research_records)").all().map(c => c.name).join(', ');
  console.log('research_records columns:', col2);
} catch (e) {}

db.close();
