import { loadConfig } from './src/config.js';
const c = loadConfig();
console.log(JSON.stringify({ mfaRequiredRoles: c.mfaRequiredRoles, jwt: c.jwtSecret.length, enc: c.mfaEncKey }));
