// Scapegoat: smooth scroll, the copy button, the ritual's stage, the loops, the dock, the live farm and the live ledger.
// No framework. Everything here is an enhancement: every page reads and works without it.
(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ready = () => document.body.classList.add('is-ready');
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(ready));
  setTimeout(ready, 1400); // never hold the first screen hostage to a font

  // Smooth scroll where Lenis is loaded (the home page), never under reduced motion.
  let lenis = null;
  if (window.Lenis && !reduce) {
    lenis = new window.Lenis({ lerp: 0.11, smoothWheel: true });
    const raf = t => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
  }
  document.querySelectorAll('a[href^="#"], a[href^="/#"]').forEach(a => a.addEventListener('click', e => {
    if (location.pathname !== '/' && a.getAttribute('href').startsWith('/#')) return;
    const id = a.getAttribute('href').replace(/^\//, '');
    const el = id.length > 1 ? document.querySelector(id) : null;
    if (!el) return;
    e.preventDefault();
    if (lenis) lenis.scrollTo(el, { duration: 1.5 }); else el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
    history.replaceState(null, '', id);
  }));

  // Copy the address. The goat takes a few bites out of it, then it's back, copied.
  const status = Object.assign(document.createElement('span'), { className: 'sr-only' });
  status.setAttribute('role', 'status');
  document.body.append(status);
  document.querySelectorAll('[data-copy]').forEach(b => b.addEventListener('click', async () => {
    const label = b.querySelector('.addr-btn > span') || b.querySelector('span:last-child') || b;
    const text = b.querySelector('.addr-text');
    b._label ??= label.textContent;
    try {
      await navigator.clipboard.writeText(b.dataset.copy);
      b.setAttribute('data-copied', '');
      label.textContent = 'Copied';
      status.textContent = `Copied ${b.dataset.copy}`;
      if (text && !reduce) {
        text.classList.add('chomp');
        let bite = 0;
        const chew = () => {
          bite = Math.min(100, bite + 19 + Math.random() * 9);
          text.style.setProperty('--bite', `${bite}%`);
          if (bite < 100) setTimeout(chew, 70);
          else setTimeout(() => { text.style.setProperty('--bite', '0%'); text.classList.remove('chomp'); }, 240);
        };
        chew();
      }
      clearTimeout(b._t);
      b._t = setTimeout(() => { b.removeAttribute('data-copied'); label.textContent = b._label; }, 1900);
    } catch {
      const target = text || document.getElementById('addr');
      if (target) { const r = document.createRange(); r.selectNodeContents(target); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); }
      status.textContent = 'Select the address and copy it.';
    }
  }));

  // The ledger's raw values: one toggle for the whole page (it survives the live swaps below).
  const syncRaw = () => document.querySelectorAll('[data-raw]').forEach(b => { const on = document.body.classList.contains('raw-on'); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? 'Hide raw values' : 'Show raw values'; });
  document.addEventListener('click', e => { if (!e.target.closest || !e.target.closest('[data-raw]')) return; document.body.classList.toggle('raw-on'); syncRaw(); });

  // The film: a full-screen player (the hero's card and the phone link open it).
  const filmbox = document.querySelector('[data-filmbox]');
  if (filmbox && filmbox.showModal) {
    const fv = filmbox.querySelector('video');
    document.querySelectorAll('[data-film]').forEach(b => b.addEventListener('click', () => { filmbox.showModal(); fv.play().catch(() => {}); }));
    filmbox.querySelector('[data-filmclose]').addEventListener('click', () => filmbox.close());
    filmbox.addEventListener('click', e => { if (e.target === filmbox) filmbox.close(); });
    filmbox.addEventListener('close', () => fv.pause());
  }

  // Reveal on scroll.
  const rio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); rio.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
  document.querySelectorAll('[data-reveal]').forEach(el => rio.observe(el));

  // The phone: a 390-wide screen scaled into its frame, whatever size the frame is.
  const fitPhone = p => {
    const w = p.offsetWidth;
    if (!w) return;
    const pad = Math.round(w * 0.034), s = (w - 2 * pad) / 390;
    p.style.setProperty('--pad', `${pad}px`);
    p.style.setProperty('--s', s.toFixed(4));
    p.style.height = `${Math.round(2 * pad + 844 * s)}px`;
  };
  const pro = 'ResizeObserver' in window ? new ResizeObserver(es => es.forEach(e => fitPhone(e.target))) : null;
  document.querySelectorAll('.phone').forEach(p => { fitPhone(p); pro?.observe(p); });

  // A phone's screen is the real email, kept once in the page (<script type="text/plain" id="scr-…">) and
  // poured into the phone's frame only when that phone is about to be seen.
  const fill = f => { if (!f || f.srcdoc) return; const src = document.getElementById(`scr-${f.dataset.screen}`); if (src) f.srcdoc = src.textContent; };
  const fio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { fill(e.target); fio.unobserve(e.target); } }), { rootMargin: '600px 0px' });
  document.querySelectorAll('iframe[data-screen]').forEach(f => { if (!f.closest('.pslot')) fio.observe(f); });

  // Loops: silent, started in view and paused out of it; never under reduced motion or Save-Data.
  const motionOk = !reduce && !(navigator.connection && navigator.connection.saveData);
  // WebM where the browser plays it well; Safari gets the H.264 MP4, which it always plays
  const safari = /^((?!chrome|android|crios|fxios|edg).)*safari/i.test(navigator.userAgent);
  const webm = !safari && document.createElement('video').canPlayType('video/webm; codecs="vp9"') !== '';
  const tall = matchMedia('(max-width: 760px)');
  const start = v => {
    if (!motionOk) return;
    if (!v.src) {
      v.src = `/assets/media/${(tall.matches && v.dataset.tall) || v.dataset.loop}.${webm ? 'webm' : 'mp4'}`;
      v.addEventListener('playing', () => v.classList.add('is-playing'), { once: true });
      v.addEventListener('error', () => { if (v.src.endsWith('.webm')) { v.src = v.src.replace(/\.webm$/, '.mp4'); v.play().catch(() => {}); } });
    }
    v.play().catch(() => {});
  };
  const stop = v => { if (v.src) v.pause(); };
  // the page paints first: loops start once it has loaded (and a beat later), not during the first paint
  const loaded = new Promise(r => (document.readyState === 'complete' ? setTimeout(r, 700) : addEventListener('load', () => setTimeout(r, 700), { once: true })));
  const lio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) loaded.then(() => start(e.target)); else stop(e.target); }), { rootMargin: '150px 0px' });
  document.querySelectorAll('video[data-loop]').forEach(v => { if (!v.closest('.frame')) lio.observe(v); });


  // The hero: the goat stands in front of the headline. A small WebGL shader keys the studio's cobalt out of the
  // hero's own frames (the video while it plays, else the still) and draws only the goat, over the type, in sync.
  const keyCv = document.querySelector('[data-key]');
  if (keyCv && document.documentElement.classList.contains('gl') && matchMedia('(min-width: 761px)').matches) {
    const gl = keyCv.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    const heroImg = document.querySelector('.hero-media img'), heroVid = document.querySelector('.hero-media video');
    if (gl && heroImg) {
      const sh = (type, src) => { const x = gl.createShader(type); gl.shaderSource(x, src); gl.compileShader(x); return x; };
      const prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, 'attribute vec2 p;varying vec2 uv;void main(){uv=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}'));
      gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, 'precision mediump float;varying vec2 uv;uniform sampler2D t;uniform vec2 k;uniform vec2 th;void main(){vec4 c=texture2D(t,uv);float y=dot(c.rgb,vec3(.2126,.7152,.0722));vec2 cc=vec2((c.b-y)*.5389,(c.r-y)*.635);float a=smoothstep(th.x,th.y,distance(cc,k));gl_FragColor=vec4(c.rgb*a,a);}'));
      gl.linkProgram(prog);
      if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        gl.useProgram(prog);
        gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
        const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
        // the key colour is the studio's cobalt, #2838D2, in chroma terms (Rec. 709)
        const kr = 40 / 255, kg = 56 / 255, kb = 210 / 255, ky = .2126 * kr + .7152 * kg + .0722 * kb;
        gl.uniform2f(gl.getUniformLocation(prog, 'k'), (kb - ky) * .5389, (kr - ky) * .635);
        gl.uniform2f(gl.getUniformLocation(prog, 'th'), .075, .16);
        let heroSeen = true;
        const draw = () => {
          const v = heroVid && heroVid.classList.contains('is-playing') && heroVid.readyState >= 2 ? heroVid : null;
          const s = v || (heroImg.complete && heroImg.naturalWidth ? heroImg : null);
          if (!s || !heroSeen) return;
          const dpr = Math.min(window.devicePixelRatio || 1, 2), W = Math.round(keyCv.clientWidth * dpr), H = Math.round(keyCv.clientHeight * dpr);
          if (!W || !H) return;
          if (keyCv.width !== W || keyCv.height !== H) { keyCv.width = W; keyCv.height = H; }
          const iw = v ? v.videoWidth : s.naturalWidth, ih = v ? v.videoHeight : s.naturalHeight;
          // the photograph's own fit: cover at 84% 100%, or contain at 100% 100% on ultrawide windows (site.css)
          const wide = W / H > 17 / 9;
          const sc = wide ? Math.min(W / iw, H / ih) : Math.max(W / iw, H / ih), dw = iw * sc, dh = ih * sc;
          const x = (W - dw) * (wide ? 1 : .84), y = H - dh;
          gl.viewport(Math.round(x), Math.round(H - y - dh), Math.round(dw), Math.round(dh));
          gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, s);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
          keyCv.classList.add('on');
        };
        const onFrame = () => { draw(); if (heroVid && heroVid.requestVideoFrameCallback) heroVid.requestVideoFrameCallback(onFrame); };
        if (heroImg.complete) draw(); else heroImg.addEventListener('load', draw, { once: true });
        if (heroVid) heroVid.addEventListener('playing', () => {
          if (heroVid.requestVideoFrameCallback) heroVid.requestVideoFrameCallback(onFrame);
          else { const raf = () => { if (!heroVid.paused) { draw(); requestAnimationFrame(raf); } }; requestAnimationFrame(raf); }
        });
        new IntersectionObserver(([e]) => { heroSeen = e.isIntersecting; if (heroSeen) draw(); }).observe(keyCv);
        addEventListener('resize', () => draw(), { passive: true });
      }
    }
  }

  // The ritual: whichever step crosses the middle of the screen sets the stage (photo, loop, phone).
  const steps = [...document.querySelectorAll('.step')];
  if (steps.length) {
    const frames = [...document.querySelectorAll('[data-frame]')], slots = [...document.querySelectorAll('[data-pslot]')];
    const stage = document.querySelector('.stage'), bar = document.querySelector('.stage-progress');
    let cur = -1, stageIn = false;
    const playFrames = () => frames.forEach((f, k) => { const v = f.querySelector('video[data-loop]'); if (v) (stageIn && k === cur ? start : stop)(v); });
    const set = i => {
      if (i === cur || i < 0) return;
      cur = i;
      steps.forEach((s, k) => s.classList.toggle('on', k === i));
      frames.forEach((f, k) => f.classList.toggle('on', k === i));
      slots.forEach((f, k) => f.classList.toggle('on', k === i));
      bar?.style.setProperty('--p', String((i + 1) / steps.length));
      if (stageIn) [i, i + 1].forEach(k => fill(slots[k]?.querySelector('iframe')));
      playFrames();
    };
    const sio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) set(steps.indexOf(e.target)); }), { rootMargin: '-48% 0px -48% 0px' });
    steps.forEach(s => sio.observe(s));
    if (stage) new IntersectionObserver(([e]) => {
      stageIn = e.isIntersecting && getComputedStyle(stage).display !== 'none';
      if (stageIn) [cur, cur + 1].forEach(k => fill(slots[k]?.querySelector('iframe')));
      playFrames();
    }, { rootMargin: '400px 0px' }).observe(stage);
    set(0);
  }

  // The dock: the address, one tap away once the hero's own pill has scrolled off (and not over the footer).
  const dock = document.querySelector('[data-dock]'), heroAddr = document.getElementById('addr-hero'), foot = document.querySelector('.foot');
  if (dock && heroAddr) {
    dock.hidden = false;
    let heroIn = true, footIn = false;
    const formsIn = new Set();
    const upd = () => dock.classList.toggle('show', !heroIn && !footIn && !formsIn.size);
    // out of the way of the forms it would cover (the trick letter, the practice form)
    const fio2 = new IntersectionObserver(es => { es.forEach(e => e.isIntersecting ? formsIn.add(e.target) : formsIn.delete(e.target)); upd(); });
    document.querySelectorAll('.letter, .practice' + (matchMedia('(max-width: 760px)').matches ? ', .sins' : '')).forEach(f => fio2.observe(f));
    new IntersectionObserver(([e]) => { heroIn = e.isIntersecting || e.boundingClientRect.top > 0; upd(); }).observe(heroAddr);
    if (foot) new IntersectionObserver(([e]) => { footIn = e.isIntersecting; upd(); }).observe(foot);
  }

  // The farm's numbers count up once, when the sentence comes into view.
  const sentence = document.querySelector('.farm-sentence');
  if (sentence && !reduce) {
    const nums = [...sentence.querySelectorAll('[data-stat]')];
    const cio = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return;
      cio.disconnect();
      nums.forEach(n => {
        const to = Number(n.textContent) || 0;
        if (to < 2) return;
        const t0 = performance.now();
        const tick = t => { const k = Math.min(1, (t - t0) / 1500); n.textContent = String(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) requestAnimationFrame(tick); };
        n.textContent = '0';
        requestAnimationFrame(tick);
      });
    }, { threshold: 0.5 });
    cio.observe(sentence);
  }

  // A live ledger (/s/<id>?live=1, the watch page lands here): fetch the same page every 2.5 s and swap
  // the badges and the timeline in place, so the reader keeps their scroll; stop once the sin is done.
  const live = document.getElementById('live');
  if (live) {
    let touched = 0;
    for (const ev of ['wheel', 'touchmove', 'keydown']) addEventListener(ev, () => { touched = Date.now(); }, { passive: true });
    const count = () => document.querySelectorAll('.events > li:not(.day)').length;
    const tick = async () => {
      try {
        // Only a ledger that says the goat is done stops this. A proxy's 503 or any page that isn't the ledger is
        // tried again: live on 2026-11-30 one 503 stopped a watch page for good, and with nothing polling, the
        // farm's computer went to sleep mid-arc.
        const res = await fetch(location.href, { headers: { accept: 'text/html' } });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const doc = new DOMParser().parseFromString(await res.text(), 'text/html');
        if (!doc.querySelector('.ledger-grid')) throw new Error('not the ledger');
        const before = count();
        for (const sel of ['.ledger-head .badges', '.ledger-head .where', '.ledger-grid']) {
          const now = document.querySelector(sel), next = doc.querySelector(sel);
          if (now && next && now.innerHTML !== next.innerHTML) now.innerHTML = next.innerHTML;
        }
        syncRaw();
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

  // The farm, right now: the server renders the rows (web.ts sinRows) and this swaps them in every 8 s.
  // A goat whose story moved on (new state or new step) glows once.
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
      for (const [k, v] of Object.entries(r.stats ?? {})) {
        document.querySelectorAll(`[data-stat="${k}"]`).forEach(el => { if (el.textContent !== String(v)) el.textContent = String(v); });
        document.querySelectorAll(`[data-plural="${k}"]`).forEach(el => { el.textContent = Number(v) === 1 ? el.dataset.one : el.dataset.many; });
      }
    } catch { /* the live part is a nicety; the page works without it */ }
  };
  setInterval(refresh, 8000);
})();
