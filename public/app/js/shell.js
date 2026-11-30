// Shared workspace shell: renders sidebar, mobile drawer, top navbar, and footer disclaimer.
(function () {
  const NAV_ITEMS = [
    { id: 'overview', label: 'Overview Dashboard', href: '/app/index.html', icon: 'layout-dashboard' },
    { id: 'admin', label: 'System Administration', href: '/app/admin.html', icon: 'shield-check' },
    { id: 'dashboard-police', label: 'Police/DCI Dashboard', href: '/dashboard/police.html', icon: 'shield' },
    { id: 'referral-logs', label: 'Referral Logs', href: '/dashboard/police.html#referral-rows', icon: 'git-branch' },
    { id: 'dashboard-court', label: 'Court/ODPP Dashboard', href: '/dashboard/court.html', icon: 'scale' },
    { id: 'records', label: 'Research Records', href: '/app/records.html', icon: 'database' },
    { id: 'fieldwork', label: 'Fieldwork Dashboard', href: '/app/fieldwork.html', icon: 'clipboard-check' },
    { id: 'abstraction', label: 'Admin Abstraction', href: '/app/abstraction.html', icon: 'file-plus-2' },
    { id: 'directory', label: 'Service & Referral Map', href: '/app/directory.html', icon: 'map-pin' },
    { id: 'readiness', label: 'Institutional Readiness', href: '/app/readiness.html', icon: 'shield-check' },
    { id: 'reports', label: 'Evidence & Reports', href: '/app/reports.html', icon: 'file-bar-chart' },
    { id: 'users', label: 'User Management', href: '/app/admin-users.html', icon: 'users' },
  ];

  const ROLE_NAV = {
    super_admin: ['overview', 'records', 'abstraction', 'directory', 'readiness', 'reports', 'users', 'admin', 'fieldwork'],
    system_administrator: ['overview', 'records', 'abstraction', 'directory', 'readiness', 'reports', 'users', 'admin', 'fieldwork'],
    police: ['dashboard-police', 'referral-logs', 'reports'],
    police_dci_focal_person: ['dashboard-police', 'referral-logs', 'reports'],
    court: ['dashboard-court', 'reports'],
    court_odpp_focal_person: ['dashboard-court', 'reports'],
    enumerator: ['records', 'fieldwork'],
    research_enumerator: ['records', 'fieldwork'],
    field_supervisor: ['records', 'fieldwork'],
    principal_investigator: ['overview', 'records', 'abstraction', 'directory', 'readiness', 'reports', 'fieldwork'],
    data_manager_analyst: ['overview', 'records', 'abstraction', 'directory', 'readiness', 'reports', 'fieldwork'],
    institutional_focal_person: ['overview', 'directory', 'readiness', 'reports'],
    public_visitor: [],
    public: [],
  };
  function visibleNavItems(role) {
    const allowed = ROLE_NAV[role] || [];
    return NAV_ITEMS.filter((item) => allowed.includes(item.id));
  }

  // The session cookie is httpOnly (invisible to document.cookie) and right after login.html sets it a
  // /me call can still 401, so retry briefly before concluding the visitor is public.
  async function resolveSession(timeoutMs) {
    const start = Date.now();
    for (;;) {
      try {
        const me = await fetch('/api/auth/me', { credentials: 'same-origin' });
        if (me.ok) return await me.json();
        if (me.status !== 401) return null;
      } catch { return null; }
      if (Date.now() - start >= timeoutMs) return null;
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  const ROLE_LABELS = {
    system_administrator: 'System Administrator', principal_investigator: 'Principal Investigator',
    field_supervisor: 'Field Supervisor', research_enumerator: 'Research Enumerator',
    data_manager_analyst: 'Data Manager / Analyst', institutional_focal_person: 'Institutional Focal Person',
    police_dci_focal_person: 'Police / DCI Focal Person', court_odpp_focal_person: 'Court / ODPP Focal Person',
    public_visitor: 'Public Visitor',
  };
  window.SALAMA_ROLE_LABELS = ROLE_LABELS;

  const SECONDARY_ITEMS = [
    { id: 'directory-public', label: 'Service Directory', href: '/app/directory.html', icon: 'map-pin' },
    { id: 'about', label: 'About Beyond Reporting', href: '/app/about.html', icon: 'info' },
  ];

  const PORTAL_ITEMS = [
    { id: 'dashboard-police', label: 'Police / DCI Portal', href: '/dashboard/police.html', icon: 'shield' },
    { id: 'dashboard-court', label: 'Court / ODPP Portal', href: '/dashboard/court.html', icon: 'scale' },
    { id: 'dashboard-health', label: 'Health / GBVRC Portal', href: '/dashboard/health.html', icon: 'heart-pulse' },
    { id: 'dashboard-county', label: 'County Government Portal', href: '/dashboard/county.html', icon: 'landmark' },
    { id: 'dashboard-ngo', label: 'NGO / Shelter Portal', href: '/dashboard/ngo.html', icon: 'home' },
    { id: 'dashboard-academic', label: 'Academic / Research Portal', href: '/dashboard/academic.html', icon: 'graduation-cap' },
  ];

  function buildNavLinks(activeId, items, role) {
    const isPublic = role === 'public_visitor' || role === 'public';
    const linkHtml = (item) => {
      const isActive = item.id === activeId;
      const cls = isActive
        ? 'bg-[#0D2757] text-white font-semibold border-l-4 border-l-[#F27C22] pl-3'
        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white border-l-4 border-l-transparent pl-3';
      return `<a href="${item.href}" class="flex items-center gap-3 pr-3.5 py-2.5 rounded-r text-[13px] transition-all duration-150 ${cls}">
        <i data-lucide="${item.icon}" class="w-4 h-4 shrink-0${isActive ? ' text-[#F27C22]' : ''}"></i>
        <span>${item.label}</span>
      </a>`;
    };

    const publicItems = isPublic ? SECONDARY_ITEMS : [];
    return `
      <div class="space-y-0.5">
        ${items.length ? '<p class="px-3.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">NAVIGATION</p>' : ''}
        ${items.map(linkHtml).join('')}
      </div>
      ${publicItems.length ? `<div class="mt-4 pt-3 border-t border-white/10 space-y-0.5"><p class="px-3.5 pb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">PUBLIC</p>${publicItems.map(linkHtml).join('')}</div>` : ''}
    `;
  }

  // Resolved once per page and shared by the shell and every page script, so role-gated UI
  // does not depend on which finishes first.
  let userPromise = null;
  window.salamaReady = function () {
    userPromise ??= resolveSession(2000).catch(() => null);
    return userPromise.then((me) => { window.SALAMA_USER = me; return me; });
  };

  // Pages that require a signed-in session (everything under /app except sign-in/first-run) must not
  // render an anonymous shell full of failing requests.
  const PUBLIC_PAGES = ['/app/login.html', '/app/first-run.html', '/app/request-access.html', '/app/about.html', '/app/directory.html'];
  function isProtectedPage() {
    return location.pathname.startsWith('/app/') && !PUBLIC_PAGES.includes(location.pathname);
  }
  const LOGIN_REDIRECT_KEY = 'salama.loginRedirect';
  window.salamaRequireAuth = function () {
    if (!isProtectedPage()) return Promise.resolve(null);
    // A guard-driven redirect must not loop: only bounce once per session.
    const alreadyRedirected = sessionStorage.getItem(LOGIN_REDIRECT_KEY) === '1';
    return window.salamaReady().then((me) => {
      if (!me && !alreadyRedirected) {
        sessionStorage.setItem(LOGIN_REDIRECT_KEY, '1');
        document.documentElement.style.visibility = 'hidden';
        location.replace('/app/login.html?next=' + encodeURIComponent(location.pathname));
        return null;
      }
      if (me) sessionStorage.removeItem(LOGIN_REDIRECT_KEY);
      return me;
    });
  };

  window.initSalamaShell = function ({ activeId, breadcrumb, pageTitle, role: requestedRole }) {
    const appShell = document.getElementById('salama-shell');
    if (!appShell) return window.salamaRequireAuth();
    // Never leave an empty shell: if auth cannot be resolved, render the recovery view instead.
    return window.salamaRequireAuth().then((me) => renderShell({ appShell, activeId, breadcrumb, pageTitle, role: requestedRole || me?.role || 'public_visitor', me }))
      .catch((err) => {
        console.error('shell render failed:', err);
        appShell.innerHTML = '<div class="max-w-xl mx-auto mt-10 bg-white border border-slate-200 rounded-xl p-6 text-center"><h1 class="text-base font-bold text-[#0D2757]">Something went wrong loading this page</h1><p class="mt-1 text-sm text-slate-500">Reload the page. If it persists, sign in again.</p><a class="mt-4 inline-flex px-4 py-2 rounded-lg bg-[#F27C22] text-white text-sm font-semibold" href="/app/login.html">Go to sign in</a></div>';
      });
  };

  async function renderShell({ appShell, activeId, breadcrumb, pageTitle, role: explicitRole, me }) {
    const role = explicitRole || me?.role || 'public_visitor';
    if (!me && isProtectedPage()) {
      // Either the guard is mid-redirect (page is hidden) or auth genuinely failed: never leave an empty shell.
      document.documentElement.style.visibility = '';
      appShell.innerHTML = `<main class="flex-1 p-4 sm:p-8 max-w-3xl w-full mx-auto">
        <div class="bg-white border border-[#F27C22]/40 rounded-xl p-6 text-center">
          <i data-lucide="lock" class="w-6 h-6 text-[#F27C22] mx-auto mb-2"></i>
          <h1 class="text-base font-bold text-[#0D2757]">Sign in to continue</h1>
          <p class="mt-1 text-sm text-slate-500">Your workspace session is not active. Sign in to view live data.</p>
          <a href="/app/login.html" class="mt-4 inline-flex px-4 py-2 rounded-lg bg-[#F27C22] text-white text-sm font-semibold">Go to sign in</a>
        </div>
      </main>`;
      if (window.lucide) window.lucide.createIcons();
      return;
    }
    // Accounts awaiting MFA enrolment / a password change get an inline banner (they can still read, but no API write is allowed).
    const setupBanner = me && (me.mfaEnrollmentRequired || me.mustChangePassword)
      ? `<div class="mb-5 rounded-xl border border-[#F27C22]/50 bg-[#F27C22]/10 px-4 py-3 text-sm text-[#0D2757] flex items-start gap-2.5">
           <i data-lucide="shield-alert" class="w-4 h-4 mt-0.5 text-[#F27C22] shrink-0"></i>
           <span class="flex-1">Your account setup is incomplete (${me.mustChangePassword ? 'password change' : 'MFA enrolment'} required). Read-only until you finish it.</span>
           <a href="/app/first-run.html" class="font-semibold underline shrink-0">Complete setup</a>
         </div>`
      : '';
    const items = visibleNavItems(role);
    const initials = me?.displayName
      ? me.displayName.replace(/[^\p{L}\s]/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('')
      : '?';

    const mainContent = appShell.innerHTML;

    appShell.className = 'min-h-screen flex bg-[#F8FAFC] text-[#0D2757] font-sans';
    appShell.innerHTML = `
      <!-- Desktop Sidebar -->
      <aside class="hidden md:flex md:flex-col w-[272px] bg-[#0D2757] text-white shrink-0 border-r border-[#0a1e45]">
        <div class="px-5 py-5 border-b border-white/10 flex items-center gap-3">
          <div style="width:40px;height:40px;border-radius:10px;background:white;padding:2px;overflow:hidden;flex-shrink:0;">
            <img src="/images/salama-logo.jpg" alt="Salama Digital" style="width:100%;height:100%;object-fit:contain;" />
          </div>
          <div>
            <div class="text-[14px] font-bold tracking-wider text-white uppercase leading-tight">SALAMA DIGITAL</div>
            <div class="text-[10px] font-semibold text-slate-400">Mombasa &amp; Kilifi Study</div>
          </div>
        </div>

        <nav class="flex-1 px-2 py-5 overflow-y-auto" aria-label="Workspace navigation">
          ${buildNavLinks(activeId, items, role)}
        </nav>

        <div class="p-4 space-y-3.5 border-t border-white/10">
          <div class="rounded-md bg-white/[0.05] border border-white/10 p-3">
            <div class="flex items-center gap-1.5 text-[11px] font-bold text-[#56B847] uppercase tracking-wider">
              <i data-lucide="lock" class="w-3 h-3"></i>
              <span>Access Control</span>
            </div>
            <p class="mt-1 text-[11px] leading-relaxed text-slate-400">
              Restricted Access: Role-based permissions enforced. All activities logged.
            </p>
          </div>
          <div class="flex items-center gap-3 px-1">
            <div class="w-9 h-9 rounded-md bg-[#F27C22] text-white font-bold text-xs flex items-center justify-center shrink-0 shadow-sm">
              ${initials}
            </div>
            <div class="min-w-0">
              <div class="text-[13px] font-semibold text-white truncate">${me?.displayName || me?.username || 'Not signed in'}</div>
              <div class="text-[11px] text-slate-400 truncate">${me ? (ROLE_LABELS[me.role] || me.role) : 'Public visitor'}</div>
            </div>
          </div>
        </div>
      </aside>

      <!-- Mobile Drawer Backdrop -->
      <div id="mobile-backdrop" class="fixed inset-0 bg-slate-900/60 z-40 hidden md:hidden backdrop-blur-sm"></div>

      <!-- Mobile Sidebar Drawer -->
      <aside id="mobile-drawer" class="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-[#0D2757] text-white z-50 transform -translate-x-full transition-transform duration-200 md:hidden flex flex-col shadow-2xl">
        <div class="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div class="flex items-center gap-3">
            <div style="width:36px;height:36px;border-radius:8px;background:white;padding:2px;overflow:hidden;flex-shrink:0;">
              <img src="/images/salama-logo.jpg" alt="Salama Digital" style="width:100%;height:100%;object-fit:contain;" />
            </div>
            <div>
              <div class="text-sm font-extrabold tracking-wider text-white uppercase leading-tight">SALAMA DIGITAL</div>
              <div class="text-[10px] tracking-wide text-slate-400">Mombasa &amp; Kilifi Study</div>
            </div>
          </div>
          <button id="close-mobile-menu" class="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer" aria-label="Close menu">
            <i data-lucide="x" class="w-5 h-5"></i>
          </button>
        </div>
        <nav class="flex-1 px-2 py-4 overflow-y-auto">
          ${buildNavLinks(activeId, items, role)}
        </nav>
      </aside>

      <!-- Main Column -->
      <div class="flex-1 flex flex-col min-w-0 w-full overflow-x-hidden">
        <!-- Top Navbar -->
        <header class="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80 px-4 md:px-8 h-14 flex items-center justify-between gap-3">
          <div class="flex items-center gap-2.5 min-w-0">
            <button id="open-mobile-menu" class="md:hidden p-2 -ml-1 rounded-lg border border-slate-200 text-[#0D2757] hover:bg-slate-50 cursor-pointer" aria-label="Open menu">
              <i data-lucide="menu" class="w-5 h-5"></i>
            </button>
            <div class="flex items-center gap-2 text-sm truncate">
              <span class="text-slate-400 hidden sm:inline">Mombasa &amp; Kilifi SGBV Study</span>
              <span class="text-slate-300 hidden sm:inline">/</span>
              <span class="font-semibold text-[#0D2757] truncate">${breadcrumb || pageTitle}</span>
            </div>
          </div>

          <div class="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div class="hidden lg:flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#0D2757]/5 border border-[#0D2757]/10 text-xs font-medium text-[#0D2757]">
              <span class="w-2 h-2 rounded-full bg-[#56B847] animate-pulse"></span>
              <span>Research workspace</span>
            </div>
            ${me ? `<button id="sign-out-btn" class="px-3 py-1.5 rounded-lg bg-[#0D2757] text-white text-xs font-semibold hover:bg-[#163a7a] transition-colors shadow-sm cursor-pointer whitespace-nowrap">Sign out</button>`
              : `<a href="/app/login.html" class="px-3 py-1.5 rounded-lg bg-[#0D2757] text-white text-xs font-semibold hover:bg-[#163a7a] transition-colors shadow-sm whitespace-nowrap">Sign in</a>`}
          </div>
        </header>

        <!-- Page Content -->
        <main class="flex-1 p-4 md:p-8 max-w-7xl w-full mx-auto">
          ${setupBanner}
          ${mainContent}
        </main>

        <!-- Disclaimer Footer -->
        <footer class="bg-white border-t border-slate-200/80 px-4 sm:px-8 py-3.5 mt-auto">
          <div class="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-[11px] text-slate-500">
            <p class="flex items-center gap-2">
              <i data-lucide="info" class="w-3.5 h-3.5 text-slate-400 shrink-0"></i>
              <span>Salama Digital is a secure research workspace. It is not a public case-reporting portal or clinical record system.</span>
            </p>
            <span class="text-slate-400 shrink-0">&copy; 2025 Beyond Reporting &bull; Kilifi</span>
          </div>
        </footer>
      </div>
    `;

    // Mobile drawer handlers
    const drawer = document.getElementById('mobile-drawer');
    const backdrop = document.getElementById('mobile-backdrop');
    const openBtn = document.getElementById('open-mobile-menu');
    const closeBtn = document.getElementById('close-mobile-menu');

    function toggleDrawer(open) {
      if (!drawer || !backdrop) return;
      drawer.classList.toggle('-translate-x-full', !open);
      backdrop.classList.toggle('hidden', !open);
    }

    openBtn?.addEventListener('click', () => toggleDrawer(true));
    closeBtn?.addEventListener('click', () => toggleDrawer(false));
    backdrop?.addEventListener('click', () => toggleDrawer(false));

    document.getElementById('sign-out-btn')?.addEventListener('click', async () => {
      try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' }); } catch { /* ignore */ }
      window.location.href = '/app/login.html';
    });

    if (window.lucide) {
      window.lucide.createIcons();
    }
  }
})();
