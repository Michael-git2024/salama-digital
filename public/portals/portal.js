// Shared portal renderer: loads the real feature page and runs its scripts,
// so each portal page contains the actual feature (not just a landing card).
(function () {
  const FEATURES = {
    overview: { href: '/app/index.html', title: 'Overview Dashboard' },
    records: { href: '/app/records.html', title: 'Research Records' },
    fieldwork: { href: '/app/fieldwork.html', title: 'Fieldwork Dashboard' },
    abstraction: { href: '/app/abstraction.html', title: 'Administrative Record Abstraction' },
    directory: { href: '/app/directory.html', title: 'Service & Referral Mapping' },
    readiness: { href: '/app/readiness.html', title: 'Institutional Readiness' },
    reports: { href: '/app/reports.html', title: 'Evidence & Reports' },
    users: { href: '/app/users.html', title: 'User Management' },
    police: { href: '/dashboard/police.html', title: 'Police/DCI Portal' },
    court: { href: '/dashboard/court.html', title: 'Court/ODPP Portal' },
    about: { href: '/app/about.html', title: 'About Beyond Reporting' },
    'request-access': { href: '/app/request-access.html', title: 'Request Access' },
  };

  window.renderPortal = async function (id) {
    const f = FEATURES[id];
    if (!f) return;
    const root = document.getElementById('portal-root');
    if (root) root.innerHTML = '<p class="text-sm text-slate-500 p-6">Loading portal…</p>';
    try {
      const html = await fetch(f.href, { credentials: 'same-origin' }).then((r) => r.text());
      const doc = new DOMParser().parseFromString(html, 'text/html');
      // Drop external script tags (already loaded by the portal page).
      doc.querySelectorAll('script[src]').forEach((s) => s.remove());
      // Replace the portal page body with the feature page body.
      document.body.innerHTML = doc.body.innerHTML;
      // Execute the feature page's inline scripts (they call initSalamaShell themselves).
      doc.querySelectorAll('script:not([src])').forEach((s) => {
        const script = document.createElement('script');
        script.textContent = s.textContent;
        document.body.appendChild(script);
      });
    } catch (e) {
      if (root) root.innerHTML = '<p class="text-sm text-red-600 p-6">Failed to load portal. Please try again.</p>';
    }
  };
})();
