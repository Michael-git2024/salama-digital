import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { openDb } from './db/index.js';
import { createApp } from './app.js';
import { bootstrapDatabase } from './db/seed.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.join(__dirname, '..');

const config = loadConfig();
const db = openDb(config.dbPath);
const { app, repos, authService } = createApp({ config, db });

// Disable Express caching across all routes
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  next();
});

// Force the root route to serve the exact file with the inline CSS
app.get('/', (req, res) => res.sendFile(path.join(rootDir, 'index.html')));

try {
  await bootstrapDatabase({ authService, repos, db });
} catch (err) {
  console.error('[Seed Error] Database bootstrap warning:', err.message);
}

app.listen(config.port, () => console.log(`Salama Digital listening on :${config.port}`));
