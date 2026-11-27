// Sin-Eater: the copy button, the live feed, and nothing else. No framework.
(() => {
  const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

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

  // The live feed: same markup as the server renders (web.ts home()). New rows glow once.
  const feed = document.getElementById('feed');
  if (!feed) return;
  const ICON = { eaten: 1, born: 1, sealed: 1, sent: 1, their_reply: 1, ran: 1, answered_them: 1, hijack_refused: 1, destroyed: 1, filed: 1, absolved: 1 };
  const key = f => `${f.sin}|${f.at}|${f.type}`;
  let seen = new Set();
  const row = (f, fresh) => `<li class="f f-${esc(f.type)}${fresh ? ' f-new' : ''}"><span class="ico"><svg class="i" aria-hidden="true"><use href="#i-${ICON[f.type] ? f.type : 'dot'}"/></svg></span><span>${f.sin ? `<a href="/s/${esc(f.sin)}">sin ${esc(f.sin)}</a> ` : ''}${esc(f.detail)}${f.practice ? ' <span class="tag">practice</span>' : ''}</span><time datetime="${esc(f.at)}">${esc(String(f.at).slice(11, 16))}</time></li>`;
  const refresh = async () => {
    if (document.hidden) return;
    try {
      const items = await (await fetch('/api/feed', { headers: { accept: 'application/json' } })).json();
      const first = seen.size === 0;
      const html = items.map(f => row(f, !first && !seen.has(key(f)))).join('');
      seen = new Set(items.map(key));
      if (first) return; // the server already rendered these
      feed.innerHTML = html || '<li class="f f-empty"><b>Nothing yet.</b>Forward one.</li>';
    } catch { /* the feed is a nicety; the page works without it */ }
  };
  refresh();
  setInterval(refresh, 8000);
})();
