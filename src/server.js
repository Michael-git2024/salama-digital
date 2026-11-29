import { loadConfig } from './config.js';
import { openDb } from './db/index.js';
import { createApp } from './app.js';
import { bootstrapDatabase } from './db/seed.js';

const config = loadConfig();
const db = openDb(config.dbPath);
const { app, repos, authService } = createApp({ config, db });

try {
  await bootstrapDatabase({ authService, repos, db });
} catch (err) {
  console.error('[Seed Error] Database bootstrap warning:', err.message);
}

app.listen(config.port, () => console.log(`Salama Digital listening on :${config.port}`));

