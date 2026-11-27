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
