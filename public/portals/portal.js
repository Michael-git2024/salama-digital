// Shared portal renderer: turns a small per-feature config into a full portal page.
(function () {
  const FEATURES = {
    overview: {
      title: 'Overview Dashboard', icon: 'layout-dashboard', href: '/app/index.html',
      tagline: 'Research at a glance',
      description: 'A single snapshot of the Beyond Reporting workspace: records, counties, domains and data-protection posture across Mombasa and Kilifi.',
      capabilities: ['Live platform snapshot', 'Record submission trends', 'Recent activity feed', 'Data-protection status'],
    },
    records: {
      title: 'Research Records', icon: 'database', href: '/app/records.html',
      tagline: 'De-identified, coded records',
      description: 'Search, filter and export coded research records across Mombasa and Kilifi study sites. No direct identifiers are ever stored.',
      capabilities: ['Search by Study ID', 'County / site / category filters', 'CSV export', 'Pagination'],
    },
    fieldwork: {
      title: 'Fieldwork Dashboard', icon: 'clipboard-check', href: '/app/fieldwork.html',
      tagline: 'Enumerator monitoring',
      description: 'Field Supervisor view of enumerator assignments, completion progress and quality flags across assigned sites.',
      capabilities: ['Site completion progress', 'Enumerator assignment table', 'Missing-item flags', 'Search & filter'],
    },
    abstraction: {
      title: 'Administrative Record Abstraction', icon: 'file-plus-2', href: '/app/abstraction.html',
      tagline: 'Structured extraction',
      description: 'Structured extraction of de-identified institutional register entries into the Beyond Reporting data dictionary.',
      capabilities: ['Source institution selection', 'Record period & county', 'Referral status capture', 'Recent abstraction log'],
    },
    directory: {
      title: 'Service & Referral Mapping', icon: 'map-pin', href: '/app/directory.html',
      tagline: 'Verified facilities',
      description: 'Verified SGBV response facilities and cross-institutional referral pathway metrics across Mombasa and Kilifi.',
      capabilities: ['Facility directory grid', 'Referral pathway analysis', 'Facility detail modal', 'Type & county filters'],
    },
    readiness: {
      title: 'Institutional Readiness', icon: 'shield-check', href: '/app/readiness.html',
      tagline: 'Structured readiness audit',
      description: 'Structured readiness checklist across partner Police Gender Desks, GBVRCs and Shelters.',
      capabilities: ['Per-institution checklist', 'Yes / Partial / No scoring', 'Audit status badges', 'County-level rollup'],
    },
    reports: {
      title: 'Evidence & Reports', icon: 'file-bar-chart', href: '/app/reports.html',
      tagline: 'Official deliverables',
      description: 'Official Beyond Reporting deliverables, county policy briefs and platform evaluations. Aggregated, non-identifying findings only.',
      capabilities: ['Report search', 'Scope & date metadata', 'PDF download', 'Aggregated findings only'],
    },
    users: {
      title: 'User Management', icon: 'users', href: '/app/users.html',
      tagline: 'Role-based access control',
      description: 'Role-based access control across the governance roles defined for Beyond Reporting. MFA enforced for privileged roles.',
      capabilities: ['User directory', 'Role editing', 'Status tracking', 'Provision / request access'],
    },
    police: {
      title: 'Police/DCI Portal', icon: 'shield', href: '/dashboard/police.html',
      tagline: 'Institutional partner workspace',
      description: 'De-identified operational metrics for the National Police Service / DCI Gender Desks — cases reported, P3 forms, referrals and pending investigations.',
      capabilities: ['Cases reported', 'P3 forms issued', 'Referrals to GBVRC / Health', 'Pending investigations', 'Offence category chart', 'Referral completion donut'],
    },
    court: {
      title: 'Court/ODPP Portal', icon: 'scale', href: '/dashboard/court.html',
      tagline: 'Institutional partner workspace',
      description: 'Aggregate case progression and prosecution metrics for ODPP & Judiciary — cases received, filed, convictions and backlog.',
      capabilities: ['Cases received', 'Cases filed', 'Convictions secured', 'Cases pending / adjourned', 'Progression funnel', 'Case outcomes pie', 'Backlog overview'],
    },
    about: {
      title: 'About Beyond Reporting', icon: 'info', href: '/app/about.html',
      tagline: 'Study & governance',
      description: 'An evidence-first research initiative examining SGBV service pathways, institutional readiness and survivor referral completion across Mombasa and Kilifi.',
      capabilities: ['Problem statement', 'Privacy-first mandate', 'Four priority SGBV domains', 'Study rationale'],
    },
    'request-access': {
      title: 'Request Access', icon: 'user-plus', href: '/app/request-access.html',
      tagline: 'Controlled research access',
      description: 'Controlled research access for vetted study personnel, county focal persons and partner analysts. Subject to Data Protection review.',
      capabilities: ['Institutional details', 'Role request', 'Study scope justification', 'Data Protection review'],
    },
  };

  window.renderPortal = function (id) {
    const f = FEATURES[id];
    const root = document.getElementById('portal-root');
    if (!f || !root) return;
    root.innerHTML = `
      <section class="rounded-2xl bg-gradient-to-br from-[#0D2757] via-[#133673] to-[#0a1d42] text-white p-6 sm:p-10 shadow-sm mb-6">
        <span class="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-widest text-[#56B847] mb-3">
          <i data-lucide="${f.icon}" class="w-4 h-4"></i>
          ${f.tagline}
        </span>
        <h1 class="text-2xl sm:text-4xl font-bold tracking-tight max-w-2xl">${f.title}</h1>
        <p class="mt-3 text-sm sm:text-base text-slate-200 max-w-3xl leading-relaxed">${f.description}</p>
        <div class="mt-6 flex flex-wrap gap-3">
          <a href="${f.href}" class="px-4 py-2.5 rounded-lg bg-[#F27C22] hover:bg-[#d96a16] text-white text-sm font-semibold inline-flex items-center gap-2 transition-all duration-200">
            <span>Open ${f.title}</span>
            <i data-lucide="arrow-right" class="w-4 h-4"></i>
          </a>
          <a href="/app/index.html" class="px-4 py-2.5 rounded-lg bg-white/10 border border-white/20 text-white hover:bg-white/20 text-sm font-semibold transition-all duration-200">
            Back to Overview
          </a>
        </div>
      </section>

      <section class="grid lg:grid-cols-3 gap-6">
        <div class="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <h2 class="text-base font-bold text-[#0D2757] mb-4 flex items-center gap-2">
            <i data-lucide="list-checks" class="w-5 h-5 text-[#F27C22]"></i>
            Key Capabilities
          </h2>
          <ul class="grid sm:grid-cols-2 gap-3">
            ${f.capabilities.map((c) => `
              <li class="flex items-center gap-2.5 p-3 rounded-lg bg-[#F8FAFC] border border-slate-200">
                <i data-lucide="check-circle-2" class="w-4 h-4 text-[#56B847] shrink-0"></i>
                <span class="text-sm font-medium text-[#0D2757]">${c}</span>
              </li>`).join('')}
          </ul>
        </div>
        <div class="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
          <h2 class="text-base font-bold text-[#0D2757] mb-3 flex items-center gap-2">
            <i data-lucide="shield-check" class="w-5 h-5 text-[#56B847]"></i>
            Governance
          </h2>
          <p class="text-sm text-slate-600 leading-relaxed">
            Access is role-based and audited. Institutional partners see only aggregate, de-identified metrics for their mandate.
          </p>
          <div class="mt-4 rounded-lg bg-[#0D2757]/5 border border-[#0D2757]/10 p-3 text-xs text-slate-600">
            <span class="font-semibold text-[#0D2757]">Privacy first.</span> No direct identifiers are stored in analytical views.
          </div>
        </div>
      </section>
    `;
    if (window.lucide) window.lucide.createIcons();
  };
})();
