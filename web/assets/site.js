// Sin-Eater: the copy button, the live feed, and nothing else. No framework.
(() => {

  // Copy the address. The label swaps to "Copied" with a check; a polite live region says so.
  const status = Object.assign(document.createElement('span'), { className: 'sr-only' });
  status.setAttribute('role', 'status');
  document.body.append(status);
  document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    const label = b.querySelector('span') ?? b;
    b._label ??= label.textContent;
    try {
      await navigator.clipboard.writeText(b.dataset.copy);
      b.setAttribute('data-copied', '');
      label.textContent = 'Copied';
      status.textContent = `Copied ${b.dataset.copy}`;
      clearTimeout(b._t);
      b._t = setTimeout(() => { b.removeAttribute('data-copied'); label.textContent = b._label; }, 1600);
    } catch {
      const addr = document.getElementById('addr');
      if (addr) { const r = document.createRange(); r.selectNodeContents(addr); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
      status.textContent = 'Select the address and copy it.';
    }
  }));

  // A live ledger (/s/<id>?live=1, the watch page lands here): fetch the same page every 2.5 s and swap
  // the badges and the timeline in place, so the reader keeps their scroll; stop once the sin is done.
  const live = document.getElementById('live');
  if (live) {
    // New steps scroll into view like a film, unless the reader scrolled in the last few seconds.
    let touched = 0;
    for (const ev of ['wheel', 'touchmove', 'keydown']) addEventListener(ev, () => { touched = Date.now(); }, { passive: true });
    const count = () => document.querySelectorAll('.events > li:not(.day)').length;
    const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const tick = async () => {
      try {
        const doc = new DOMParser().parseFromString(await (await fetch(location.href, { headers: { accept: 'text/html' } })).text(), 'text/html');
        const before = count();
        for (const sel of ['.ledger-head .badges', '.ledger-grid']) {
          const now = document.querySelector(sel), next = doc.querySelector(sel);
          if (now && next && now.innerHTML !== next.innerHTML) now.innerHTML = next.innerHTML;
        }
        const rows = document.querySelectorAll('.events > li:not(.day)');
        if (rows.length > before) {
          for (const li of [...rows].slice(before)) li.classList.add('is-new');
          if (Date.now() - touched > 4000) rows[rows.length - 1].scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
        }
        if (!doc.getElementById('live')) { live.remove(); return; }
      } catch { /* try again on the next tick */ }
      setTimeout(tick, 2500);
    };
    setTimeout(tick, 2500);
  }

  // Right now: the server renders the rows (web.ts sinRows) and this swaps them in every 8 s.
  // A sin whose story moved on (new state or new step) glows once.
  const recent = document.getElementById('recent');
  if (!recent) return;
  const pulseText = document.getElementById('pulse-text');
  const keys = () => new Set([...recent.children].map(li => li.dataset.k).filter(Boolean));
  const refresh = async () => {
    if (document.hidden) return;
    try {
      const r = await (await fetch('/api/now', { headers: { accept: 'application/json' } })).json();
      const before = keys();
      recent.innerHTML = r.rows;
      for (const li of recent.children) if (li.dataset.k && !before.has(li.dataset.k)) li.classList.add('is-new');
      if (pulseText && pulseText.textContent !== r.pulse) pulseText.textContent = r.pulse;
      for (const [k, v] of Object.entries(r.stats ?? {})) document.querySelectorAll(`[data-stat="${k}"]`).forEach(el => { if (el.textContent !== String(v)) el.textContent = String(v); });
    } catch { /* the live part is a nicety; the page works without it */ }
  };
  setInterval(refresh, 8000);
})();
