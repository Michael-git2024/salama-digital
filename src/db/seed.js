import { ROLES } from '../auth/roles.js';

export const SEED_USERS = [
  {
    username: 'digitalsalama9@gmail.com',
    displayName: 'Salama Research Administrator',
    password: process.env.DEMO_ADMIN_PASSWORD || 'SalamaResearch#2025',
    role: ROLES.SYSTEM_ADMIN,
    mustChangePassword: false,
    accountStatus: 'approved',
  },
  {
    username: 'admin@salamadigital.org',
    displayName: 'System Administrator',
    password: process.env.SYSTEM_ADMIN_PASSWORD || 'SalamaAdmin#2025',
    role: ROLES.SYSTEM_ADMIN,
    mustChangePassword: false,
    accountStatus: 'approved',
  },
  {
    username: 'police@salamadigital.org',
    displayName: 'Police / DCI Focal Person',
    password: process.env.DEMO_POLICE_PASSWORD || 'PoliceDci#2025',
    role: ROLES.POLICE_FOCAL,
    mustChangePassword: false,
    accountStatus: 'approved',
  },
  {
    username: 'court@salamadigital.org',
    displayName: 'Court / ODPP Focal Person',
    password: process.env.DEMO_COURT_PASSWORD || 'CourtOdpp#2025',
    role: ROLES.COURT_FOCAL,
    mustChangePassword: false,
    accountStatus: 'approved',
  },
  {
    username: 'health@salamadigital.org',
    displayName: 'Ministry of Health / GBVRC Focal Person',
    password: process.env.DEMO_HEALTH_PASSWORD || 'HealthGbvrc#2025',
    role: ROLES.FOCAL_PERSON,
    mustChangePassword: false,
    accountStatus: 'approved',
  },
  {
    username: 'ngo@salamadigital.org',
    displayName: 'Partner NGO / Shelter Focal Person',
    password: process.env.DEMO_NGO_PASSWORD || 'NgoShelter#2025',
    role: ROLES.FOCAL_PERSON,
    mustChangePassword: false,
    accountStatus: 'approved',
  },
  {
    username: 'county@salamadigital.org',
    displayName: 'County Government Focal Person',
    password: process.env.DEMO_COUNTY_PASSWORD || 'CountyGov#2025',
    role: ROLES.FOCAL_PERSON,
    mustChangePassword: false,
    accountStatus: 'approved',
  },
  {
    username: 'academic@salamadigital.org',
    displayName: 'Academic / Research Partner',
    password: process.env.DEMO_ACADEMIC_PASSWORD || 'Academic#2025',
    role: ROLES.FOCAL_PERSON,
    mustChangePassword: false,
    accountStatus: 'approved',
  },
  {
    username: 'pi@salamadigital.org',
    displayName: 'Principal Investigator',
    password: process.env.DEMO_PI_PASSWORD || 'PrincipalInv#2025',
    role: ROLES.PI,
    mustChangePassword: false,
    accountStatus: 'approved',
  },
  {
    username: 'supervisor@salamadigital.org',
    displayName: 'Field Supervisor',
    password: process.env.DEMO_SUPERVISOR_PASSWORD || 'Supervisor#2025',
    role: ROLES.FIELD_SUPERVISOR,
    mustChangePassword: false,
    accountStatus: 'approved',
  },
  {
    username: 'enumerator@salamadigital.org',
    displayName: 'Research Enumerator',
    password: process.env.DEMO_ENUMERATOR_PASSWORD || 'Enumerator#2025',
    role: ROLES.ENUMERATOR,
    mustChangePassword: false,
    accountStatus: 'approved',
  },
  {
    username: 'analyst@salamadigital.org',
    displayName: 'Data Manager / Analyst',
    password: process.env.DEMO_ANALYST_PASSWORD || 'DataAnalyst#2025',
    role: ROLES.DATA_MANAGER,
    mustChangePassword: false,
    accountStatus: 'approved',
  },
];

export async function bootstrapDatabase({ authService, repos, db }) {
  for (const acc of SEED_USERS) {
    const existing = repos.users.findByUsername(acc.username);
    if (!existing) {
      await authService.createUser({
        username: acc.username,
        displayName: acc.displayName,
        password: acc.password,
        role: acc.role,
        mustChangePassword: acc.mustChangePassword,
        pending: false,
      });
      console.log(`[Seed] Created account: ${acc.username} (${acc.role})`);
    } else if (acc.username === 'digitalsalama9@gmail.com' && existing.role !== ROLES.SYSTEM_ADMIN) {
      // Ensure digitalsalama9 has system_administrator role
      repos.users.setRole(existing.id, ROLES.SYSTEM_ADMIN);
      repos.users.setStatus(existing.id, 'approved');
      console.log(`[Seed] Promoted ${acc.username} to ${ROLES.SYSTEM_ADMIN}`);
    }
  }

  // Seed sample police records if empty
  const policeCount = db.prepare('SELECT COUNT(*) AS c FROM police_abstractions').get().c;
  if (policeCount === 0) {
    const actor = repos.users.findByUsername('digitalsalama9@gmail.com') || repos.users.findByUsername('admin@salamadigital.org');
    const actorId = actor ? actor.id : 'system-seed';
    const samples = [
      { codedRef: 'PGD-KLF-001', county: 'Kilifi', offenceCategory: 'IPV', p3Issued: 'Yes', referralInitiated: 'Yes', recordPeriod: '2025-Q1', createdBy: actorId },
      { codedRef: 'PGD-KLF-002', county: 'Kilifi', offenceCategory: 'Sexual Violence', p3Issued: 'Yes', referralInitiated: 'Yes', recordPeriod: '2025-Q1', createdBy: actorId },
      { codedRef: 'PGD-KLF-003', county: 'Kilifi', offenceCategory: 'TFGBV', p3Issued: 'No', referralInitiated: 'Yes', recordPeriod: '2025-Q1', createdBy: actorId },
      { codedRef: 'PGD-KLF-004', county: 'Kilifi', offenceCategory: 'Child/Forced Marriage', p3Issued: 'No', referralInitiated: 'No', recordPeriod: '2025-Q1', createdBy: actorId },
    ];
    for (const s of samples) repos.beyond.insertPoliceAbstraction(s);
    console.log(`[Seed] Seeded ${samples.length} sample police abstraction records.`);
  }

  // Seed sample ODPP court records if empty
  const odppCount = db.prepare('SELECT COUNT(*) AS c FROM odpp_court_abstractions').get().c;
  if (odppCount === 0) {
    const actor = repos.users.findByUsername('digitalsalama9@gmail.com') || repos.users.findByUsername('admin@salamadigital.org');
    const actorId = actor ? actor.id : 'system-seed';
    const samples = [
      { codedRef: 'ODPP-KLF-001', county: 'Kilifi', offenceCategory: 'Sexual Violence', caseProgression: 'Concluded', trialOutcome: 'Convicted', recordPeriod: '2025-Q1', createdBy: actorId },
      { codedRef: 'ODPP-KLF-002', county: 'Kilifi', offenceCategory: 'IPV', caseProgression: 'Filed', trialOutcome: 'Pending', recordPeriod: '2025-Q1', createdBy: actorId },
      { codedRef: 'ODPP-KLF-003', county: 'Kilifi', offenceCategory: 'Sexual Violence', caseProgression: 'Pending', trialOutcome: 'Adjourned', recordPeriod: '2025-Q1', createdBy: actorId },
      { codedRef: 'ODPP-KLF-004', county: 'Kilifi', offenceCategory: 'Child/Forced Marriage', caseProgression: 'Filed', trialOutcome: 'Pending', recordPeriod: '2025-Q1', createdBy: actorId },
    ];
    for (const s of samples) repos.beyond.insertOdppAbstraction(s);
    console.log(`[Seed] Seeded ${samples.length} sample ODPP/Court records.`);
  }
}
