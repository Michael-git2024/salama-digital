// Seeds local workspace and institutional partner accounts + sample aggregate metrics for development.
import { loadConfig } from '../src/config.js';
import { openDb } from '../src/db/index.js';
import { createApp } from '../src/app.js';
import { ROLES } from '../src/auth/roles.js';

const config = loadConfig();
const db = openDb(config.dbPath);
const { authService, repos } = createApp({ config, db });

const accounts = [
  {
    username: 'digitalsalama9@gmail.com',
    displayName: 'Salama Research Focal',
    password: process.env.DEMO_ADMIN_PASSWORD || 'SalamaResearch#2025',
    role: ROLES.FOCAL_PERSON,
    mustChangePassword: false,
  },
  {
    username: 'police@salamadigital.org',
    displayName: 'Police / DCI Focal Person',
    password: process.env.DEMO_POLICE_PASSWORD || 'PoliceDci#2025',
    role: ROLES.POLICE_FOCAL,
    mustChangePassword: false,
  },
  {
    username: 'court@salamadigital.org',
    displayName: 'Court / ODPP Focal Person',
    password: process.env.DEMO_COURT_PASSWORD || 'CourtOdpp#2025',
    role: ROLES.COURT_FOCAL,
    mustChangePassword: false,
  },
];

for (const acc of accounts) {
  const existing = repos.users.findByUsername(acc.username);
  if (!existing) {
    await authService.createUser(acc);
    console.log(`Created account: ${acc.username} (${acc.role})`);
  } else {
    console.log(`Account exists: ${acc.username} (${existing.role})`);
  }
}

// Seed sample aggregate institutional metrics if empty
const policeCount = db.prepare('SELECT COUNT(*) AS c FROM police_abstractions').get().c;
if (policeCount === 0) {
  const actor = repos.users.findByUsername('digitalsalama9@gmail.com');
  const samples = [
    { codedRef: 'PGD-MSA-001', county: 'Mombasa', offenceCategory: 'IPV', p3Issued: 'Yes', referralInitiated: 'Yes', recordPeriod: '2025-Q1', createdBy: actor.id },
    { codedRef: 'PGD-MSA-002', county: 'Mombasa', offenceCategory: 'Sexual Violence', p3Issued: 'Yes', referralInitiated: 'Yes', recordPeriod: '2025-Q1', createdBy: actor.id },
    { codedRef: 'PGD-KLF-003', county: 'Kilifi', offenceCategory: 'TFGBV', p3Issued: 'No', referralInitiated: 'Yes', recordPeriod: '2025-Q1', createdBy: actor.id },
    { codedRef: 'PGD-KLF-004', county: 'Kilifi', offenceCategory: 'Child/Forced Marriage', p3Issued: 'No', referralInitiated: 'No', recordPeriod: '2025-Q1', createdBy: actor.id },
  ];
  for (const s of samples) repos.beyond.insertPoliceAbstraction(s);
  console.log(`Seeded ${samples.length} sample police abstraction records.`);
}

const odppCount = db.prepare('SELECT COUNT(*) AS c FROM odpp_court_abstractions').get().c;
if (odppCount === 0) {
  const actor = repos.users.findByUsername('digitalsalama9@gmail.com');
  const samples = [
    { codedRef: 'ODPP-MSA-001', county: 'Mombasa', offenceCategory: 'Sexual Violence', caseProgression: 'Concluded', trialOutcome: 'Convicted', recordPeriod: '2025-Q1', createdBy: actor.id },
    { codedRef: 'ODPP-MSA-002', county: 'Mombasa', offenceCategory: 'IPV', caseProgression: 'Filed', trialOutcome: 'Pending', recordPeriod: '2025-Q1', createdBy: actor.id },
    { codedRef: 'ODPP-KLF-003', county: 'Kilifi', offenceCategory: 'Sexual Violence', caseProgression: 'Pending', trialOutcome: 'Adjourned', recordPeriod: '2025-Q1', createdBy: actor.id },
    { codedRef: 'ODPP-KLF-004', county: 'Kilifi', offenceCategory: 'Child/Forced Marriage', caseProgression: 'Filed', trialOutcome: 'Pending', recordPeriod: '2025-Q1', createdBy: actor.id },
  ];
  for (const s of samples) repos.beyond.insertOdppAbstraction(s);
  console.log(`Seeded ${samples.length} sample ODPP/Court records.`);
}
