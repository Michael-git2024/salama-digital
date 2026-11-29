// Shared API client: every workspace request goes through here so errors surface as toasts
// and slow queries surface a loading state. Data always comes from the backend database.
(function () {
  const TOAST_HOST_ID = 'salama-toast-host';

  // Browsers request /favicon.ico by default; point them at the brand mark instead of a 404.
  if (!document.querySelector('link[rel="icon"]')) {
    const icon = document.createElement('link');
    icon.rel = 'icon';
    icon.type = 'image/svg+xml';
    icon.href = '/favicon.svg';
    document.head.appendChild(icon);
  }

  function toastHost() {
    let host = document.getElementById(TOAST_HOST_ID);
    if (!host) {
      host = document.createElement('div');
      host.id = TOAST_HOST_ID;
      host.className = 'fixed top-4 right-4 z-[100] flex flex-col gap-2 w-[min(92vw,380px)]';
      host.setAttribute('role', 'status');
      host.setAttribute('aria-live', 'polite');
      document.body.appendChild(host);
    }
    return host;
  }

  const ICONS = { success: 'check-circle-2', error: 'alert-circle', info: 'info', warning: 'alert-triangle' };
  const STYLES = {
    success: 'border-[#56B847]/50 bg-white text-[#0D2757]',
    error: 'border-red-300 bg-white text-[#0D2757]',
    info: 'border-[#0D2757]/30 bg-white text-[#0D2757]',
    warning: 'border-[#F27C22]/50 bg-white text-[#0D2757]',
  };
  const ICON_COLORS = { success: 'text-[#146C2E]', error: 'text-red-600', info: 'text-[#0D2757]', warning: 'text-[#F27C22]' };

  function toast(message, type = 'info', timeout = 5000) {
    const kind = STYLES[type] ? type : 'info';
    const el = document.createElement('div');
    el.className = `flex items-start gap-3 rounded-xl border ${STYLES[kind]} shadow-lg px-4 py-3 text-sm transition-all duration-200 translate-x-2 opacity-0`;
    el.innerHTML = `
      <i data-lucide="${ICONS[kind]}" class="w-4 h-4 mt-0.5 shrink-0 ${ICON_COLORS[kind]}"></i>
      <p class="flex-1 leading-snug font-medium">${String(message).replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]))}</p>
      <button class="p-0.5 rounded text-slate-400 hover:text-[#0D2757]" aria-label="Dismiss notification"><i data-lucide="x" class="w-3.5 h-3.5"></i></button>`;
    toastHost().appendChild(el);
    if (window.lucide) window.lucide.createIcons({ nodes: [el] });
    requestAnimationFrame(() => { el.classList.remove('translate-x-2', 'opacity-0'); });
    const remove = () => { el.classList.add('opacity-0', 'translate-x-2'); setTimeout(() => el.remove(), 200); };
    el.querySelector('button').addEventListener('click', remove);
    if (timeout) setTimeout(remove, timeout);
    return el;
  }

  /**
   * apiFetch — JSON request with global error handling.
   * Resolves with the parsed body, or rejects with an Error carrying `status` and `code`.
   * `options.fallback` customises the toast copy shown when the request fails.
   */
  async function apiFetch(path, options = {}) {
    const { method = 'GET', body, fallback, silent = false, ...rest } = options;
    // The session cookie is httpOnly, so it is invisible to document.cookie. Any non-auth call from a
    // long-lived workspace page carries it implicitly; auth calls are excluded so login failures never toast.
    let res;
    try {
      res = await fetch(path, {
        method,
        credentials: 'same-origin',
        headers: body === undefined ? { Accept: 'application/json' } : { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
        ...rest,
      });
    } catch {
      const err = new Error('Network request failed.');
      err.status = 0; err.code = 'network_error';
      if (!silent) toast(fallback || 'Error: Cannot reach the server. Check your connection and try again.', 'error');
      throw err;
    }

    let data = null;
    try { data = await res.json(); } catch { data = null; }

    if (!res.ok) {
      const message = data?.message || data?.error || `Request failed (${res.status}).`;
      const err = new Error(message);
      err.status = res.status; err.code = data?.error || 'request_failed'; err.body = data;
      // An expired session (a token was sent and rejected) is worth a toast; a visitor who simply is not
      // signed in yet gets the empty state, not an error.
      if (!silent) {
        if (res.status === 401) {
          if (!path.startsWith('/api/auth/') && !window.__salamaSessionToast) {
            window.__salamaSessionToast = true; // one toast per page, however many parallel fetches fail
            toast('Your session has expired. Please sign in again.', 'warning');
          }
        } else toast(fallback || `Error: ${message}`, 'error');
      }
      throw err;
    }
    return data;
  }

  // Helpers for consistent loading / empty states inside any container.
  function skeletonRows(cols = 5, rows = 6) {
    return Array.from({ length: rows }, () => `
      <tr class="animate-pulse">
        ${Array.from({ length: cols }, (_, i) => `<td class="px-5 py-4"><div class="h-3 rounded bg-slate-200 ${i === 0 ? 'w-24' : 'w-16'}"></div></td>`).join('')}
      </tr>`).join('');
  }
  function skeletonCards(count = 6) {
    return Array.from({ length: count }, () => `
      <div class="bg-white border border-slate-200 rounded-xl p-5 animate-pulse">
        <div class="h-4 w-24 bg-slate-200 rounded mb-3"></div>
        <div class="h-3 w-40 bg-slate-100 rounded mb-2"></div>
        <div class="h-3 w-32 bg-slate-100 rounded"></div>
        <div class="h-9 w-full bg-slate-100 rounded mt-5"></div>
      </div>`).join('');
  }
  function emptyState(container, { icon = 'inbox', title, message, action }) {
    container.innerHTML = `
      <div class="py-12 px-6 text-center">
        <div class="w-12 h-12 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <i data-lucide="${icon}" class="w-6 h-6"></i>
        </div>
        <h3 class="text-sm font-bold text-[#0D2757]">${title}</h3>
        <p class="mt-1 text-xs text-slate-500 max-w-md mx-auto">${message}</p>
        ${action ? `<a href="${action.href}" class="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F27C22] hover:bg-[#d96a16] text-white text-xs font-semibold transition-colors">${action.label}</a>` : ''}
      </div>`;
    if (window.lucide) window.lucide.createIcons({ nodes: [container] });
  }
  function setBusy(button, busy, busyLabel = 'Working…') {
    if (!button) return;
    if (busy) {
      button.dataset.label = button.innerHTML;
      button.disabled = true;
      button.innerHTML = `<span class="inline-flex items-center gap-2"><span class="w-3.5 h-3.5 rounded-full border-2 border-white/40 border-t-white animate-spin"></span>${busyLabel}</span>`;
    } else {
      button.disabled = false;
      if (button.dataset.label) button.innerHTML = button.dataset.label;
    }
  }
  function relativeTime(iso) {
    if (!iso) return '';
    const diff = Date.now() - new Date(iso).getTime();
    const mins = Math.round(diff / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs} hr ago`;
    const days = Math.round(hrs / 24);
    return days === 1 ? 'Yesterday' : `${days} days ago`;
  }

  window.SalamaAPI = { apiFetch, toast, skeletonRows, skeletonCards, emptyState, setBusy, relativeTime };
})();
