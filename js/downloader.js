/* Musiz Musi — Downloader (links → offline songs/videos via the PC helper) + video playback */
const Downloader = (() => {
  const A = App, { $, esc, ic, toast } = A;
  const store = { get: k => { try { return localStorage.getItem('musiz-' + k) || ''; } catch (e) { return ''; } }, set: (k, v) => { try { v ? localStorage.setItem('musiz-' + k, v) : localStorage.removeItem('musiz-' + k); } catch (e) {} } };
  let base = null, pcName = '', pcState = 'unknown', mode = store.get('dlMode') || 'audio', filter = 'all';
  const active = new Map(); // id -> {id, url, mode, status, progress, title, error}

  const SITES = [
    { n: 'YouTube', u: 'https://m.youtube.com/', bg: '#ff0033', g: '<rect x="3" y="6" width="18" height="12" rx="4" fill="#fff"/><path d="M10.2 9.2v5.6l4.8-2.8z" fill="#ff0033"/>' },
    { n: 'Instagram', u: 'https://www.instagram.com/', bg: 'linear-gradient(45deg,#f9a825,#e91e63 55%,#7b1fa2)', g: '<rect x="4.5" y="4.5" width="15" height="15" rx="4.5" fill="none" stroke="#fff" stroke-width="2"/><circle cx="12" cy="12" r="3.6" fill="none" stroke="#fff" stroke-width="2"/><circle cx="16.6" cy="7.4" r="1.1" fill="#fff"/>' },
    { n: 'Facebook', u: 'https://m.facebook.com/watch/', bg: '#1877f2', g: '<path d="M13.4 20v-6.6h2.3l.4-2.7h-2.7V9c0-.8.3-1.3 1.4-1.3h1.4V5.3c-.3 0-1.1-.1-2-.1-2 0-3.4 1.2-3.4 3.5v2H8.5v2.7h2.3V20z" fill="#fff"/>' },
    { n: 'SoundCloud', u: 'https://m.soundcloud.com/', bg: '#ff5500', g: '<path d="M8 16V10M10 16V9M12 16V8.5M14 16c0-6 1-8 3.5-8A3.5 4 0 0 1 21 12a2.5 2.5 0 0 1-2.5 4zM6 16v-4.5M4 16v-3" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>' },
    { n: 'X', u: 'https://x.com/', bg: '#111', g: '<path d="M5 5l14 14M19 5 5 19" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>' },
    { n: 'JioSaavn', u: 'https://www.jiosaavn.com/', bg: '#2bc5b4', g: '<path d="M9 17.5a3 3 0 1 1 0-6V6l8-1.5v9.5a3 3 0 1 1-2-2.8V7.3L11 8v6.5A3 3 0 0 1 9 17.5z" fill="#fff"/>' },
    { n: 'Vimeo', u: 'https://vimeo.com/watch', bg: '#1ab7ea', g: '<path d="M4 9.2l.8 1c1.6-1.3 2-.4 2.5 1.6.9 3.3 1.6 6.2 3.4 6.2 1.6 0 4.9-3 7.3-8.7 1.2-2.9-.4-4.7-3.6-3.1.9-2.9 4.4-3 3.8 1.2" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/>' },
    { n: 'Google', u: 'https://www.google.com/', bg: '#fff', g: '<circle cx="10.5" cy="10.5" r="5.5" fill="none" stroke="#4285f4" stroke-width="2.4"/><path d="m15 15 4.5 4.5" stroke="#34a853" stroke-width="2.6" stroke-linecap="round"/>' },
  ];

  /* ---------- tiny SHA-256 (works where crypto.subtle is missing) ---------- */
  function sha256(str) {
    const K = [], H = []; let n = 2, c = 0;
    const isP = x => { for (let f = 2; f * f <= x; f++) if (x % f === 0) return false; return true; };
    const fr = x => (x - Math.floor(x)) * 4294967296 | 0;
    while (c < 64) { if (isP(n)) { if (c < 8) H[c] = fr(Math.pow(n, 1 / 2)); K[c++] = fr(Math.pow(n, 1 / 3)); } n++; }
    const bytes = [...new TextEncoder().encode(str)], l = bytes.length * 8;
    bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
    for (let i = 7; i >= 0; i--) bytes.push(i > 3 ? 0 : (l >>> (i * 8)) & 255);
    const r = (x, y) => (x >>> y) | (x << (32 - y));
    for (let o = 0; o < bytes.length; o += 64) {
      const w = []; for (let i = 0; i < 16; i++) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
      for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
      let [a, b, cc, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & cc) ^ (b & cc))) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = cc; cc = b; b = a; a = (t1 + t2) | 0;
      }
      [a, b, cc, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
    }
    return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
  }

  /* ---------- connecting to the PC helper ---------- */
  const code = () => store.get('dlCode');
  async function ping(url, ms = 5000) {
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), ms);
    try { const r = await fetch(url.replace(/\/$/, '') + '/ping', { headers: { 'X-Musiz-Code': code() }, signal: ctl.signal, cache: 'no-store' }); if (r.status === 401) return 'badcode'; if (!r.ok) return null; const j = await r.json(); return j.app === 'musiz-helper' ? j : null; }
    catch (e) { return null; } finally { clearTimeout(tm); }
  }
  async function connect(quiet) {
    if (!code()) { pcState = 'nocode'; paintPc(); return false; }
    pcState = 'checking'; paintPc();
    const cands = [];
    const manual = store.get('dlAddr'); if (manual) cands.push(manual);
    if (base && !cands.includes(base)) cands.push(base);
    try {
      const topic = 'musizmusi-' + sha256(code()).slice(0, 24);
      const r = await fetch(`https://ntfy.sh/${topic}/json?poll=1&since=24h`, { cache: 'no-store' });
      const lines = (await r.text()).trim().split('\n').filter(Boolean).map(l => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(m => m && m.event === 'message');
      const last = lines.pop();
      if (last) { const m = JSON.parse(last.message); [m.url, m.lan].forEach(u => { if (u && !cands.includes(u)) cands.push(u); }); }
    } catch (e) { /* offline or relay unreachable */ }
    for (const u of cands) {
      const j = await ping(u);
      if (j === 'badcode') { pcState = 'badcode'; paintPc(); return false; }
      if (j) { base = u.replace(/\/$/, ''); pcName = j.name || 'your PC'; pcState = 'ok'; paintPc(); return true; }
    }
    base = null; pcState = 'off'; paintPc();
    if (!quiet) toast('Could not reach your PC. Is “Start PC Downloader” running?', 4200);
    return false;
  }
  function connectSheet() {
    const sh = A.openSheet(`${A.sheetHead('Connect your PC')}
      <p class="muted" style="margin:0 0 12px;font-size:14px;line-height:1.5">On your PC, double-click <b>Start PC Downloader</b> in the Musiz Musi folder. It shows an 8-letter code. Type it here.</p>
      <div class="field"><input class="input" id="dlCodeIn" value="${esc(code())}" placeholder="e.g. AB23CD45" autocapitalize="characters" autocomplete="off" spellcheck="false" maxlength="12" style="font:700 22px ui-monospace,monospace;letter-spacing:.15em;text-align:center" autofocus></div>
      <details style="margin:6px 0 10px"><summary class="muted" style="font-size:13px">Advanced: PC address</summary><div class="field" style="margin-top:8px"><input class="input" id="dlAddrIn" value="${esc(store.get('dlAddr'))}" placeholder="Leave empty to find it automatically" autocomplete="off"></div></details>
      <div class="sheet-actions"><button class="btn ghost" data-act="close-sheet">Cancel</button><button class="btn primary" id="dlCodeOk">Connect</button></div>`);
    const ok = async () => {
      const c = $('#dlCodeIn', sh).value.toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (c.length !== 8) { toast('The code has 8 letters and numbers'); return; }
      store.set('dlCode', c); store.set('dlAddr', $('#dlAddrIn', sh).value.trim());
      A.closeSheet();
      if (await connect()) toast(`Connected to ${pcName}`);
      else if (pcState === 'badcode') toast('That code is not right. Check the code on your PC.', 4000);
    };
    $('#dlCodeOk', sh).onclick = ok; $('#dlCodeIn', sh).onkeydown = e => { if (e.key === 'Enter') ok(); };
  }
  function paintPc() {
    const el = $('#dlPc'); if (!el) return;
    const map = {
      ok: `<span class="dot ok"></span><span>PC downloader: <b>connected</b> (${esc(pcName)})</span><button class="btn sm ghost" data-dl="pc">Change</button>`,
      checking: `<span class="dot"></span><span>Looking for your PC…</span>`,
      off: `<span class="dot off"></span><span>PC downloader <b>not reachable</b>. Start it on your PC.</span><button class="btn sm ghost" data-dl="retry">Retry</button><button class="btn sm ghost" data-dl="pc">Code</button>`,
      badcode: `<span class="dot off"></span><span>The code doesn't match your PC.</span><button class="btn sm" data-dl="pc">Enter code</button>`,
      nocode: `<span class="dot off"></span><span>Connect your PC to download from YouTube, Instagram and other sites.</span><button class="btn sm" data-dl="pc">Connect PC</button>`,
      unknown: '',
    };
    el.innerHTML = map[pcState] || '';
  }

  /* ---------- downloading ---------- */
  const DIRECT = /\.(mp3|m4a|aac|wav|flac|ogg|opus|mp4|m4v|mov|webm)(\?|#|$)/i;
  function cleanUrl(s) { const m = String(s || '').match(/https?:\/\/[^\s"'<>]+/i); return m ? m[0].replace(/[),.]+$/, '') : ''; }
  async function start(raw, m = mode) {
    const url = cleanUrl(raw);
    if (!url) { toast('Paste a link first (it starts with https://)'); return; }
    if (!base) await connect(true);
    if (!base) {
      if (DIRECT.test(url)) return directDownload(url, m);
      connectSheet(); return;
    }
    try {
      const r = await fetch(base + '/jobs', { method: 'POST', headers: { 'X-Musiz-Code': code(), 'Content-Type': 'application/json' }, body: JSON.stringify({ url, mode: m }) });
      const j = await r.json(); if (!r.ok) throw new Error(j.error || 'PC refused the link');
      active.set(j.id, { ...j, phase: 'pc' }); paintJobs(); poll(j.id);
      const inp = $('#dlUrl'); if (inp) inp.value = '';
      toast(m === 'video' ? 'Downloading video…' : 'Downloading audio…', 1600);
    } catch (e) { toast('Download failed: ' + e.message, 4000); base = null; pcState = 'off'; paintPc(); }
  }
  async function poll(id) {
    const job = active.get(id); if (!job) return;
    try {
      const r = await fetch(`${base}/jobs/${id}`, { headers: { 'X-Musiz-Code': code() }, cache: 'no-store' });
      const j = await r.json(); Object.assign(job, j);
      if (j.status === 'done') { job.phase = 'phone'; job.progress = 0; paintJobs(); return fetchToPhone(job); }
      if (j.status === 'error') { job.phase = 'error'; paintJobs(); return; }
    } catch (e) { job.netErr = (job.netErr || 0) + 1; if (job.netErr > 20) { job.phase = 'error'; job.error = 'Lost connection to your PC'; paintJobs(); return; } }
    paintJobs(); setTimeout(() => poll(id), 1200);
  }
  async function readWithProgress(r, job) {
    const total = +r.headers.get('Content-Length') || job.size || 0;
    if (!r.body || !r.body.getReader) return r.blob();
    const rd = r.body.getReader(), parts = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (total) { job.progress = got / total; paintJobs(); } }
    return new Blob(parts, { type: r.headers.get('Content-Type') || '' });
  }
  async function fetchToPhone(job) {
    try {
      const r = await fetch(`${base}/jobs/${job.id}/file`, { headers: { 'X-Musiz-Code': code() } });
      if (!r.ok) throw new Error('PC could not send the file');
      const blob = await readWithProgress(r, job);
      let art = null;
      if (job.thumb) { try { const t = await fetch(`${base}/jobs/${job.id}/thumb`, { headers: { 'X-Musiz-Code': code() } }); if (t.ok) art = await cropArt(await t.blob(), job.mode === 'video'); } catch (e) {} }
      const file = new File([blob], job.file_name || ('download.' + (job.mode === 'video' ? 'mp4' : 'm4a')), { type: job.mime || blob.type, lastModified: Date.now() });
      await save(file, { id: job.id, title: job.title, artist: job.artist, duration: job.duration, art, mode: job.mode, url: job.url });
      job.phase = 'saved'; paintJobs();
      setTimeout(() => { active.delete(job.id); paintJobs(); }, 4000);
    } catch (e) { job.phase = 'error'; job.error = e.message; paintJobs(); }
  }
  async function directDownload(url, m) {
    const id = Math.random().toString(36).slice(2, 14), job = { id, url, mode: m, phase: 'phone', progress: 0, title: decodeURIComponent(url.split('/').pop().split(/[?#]/)[0]) };
    active.set(id, job); paintJobs();
    try {
      const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
      const blob = await readWithProgress(r, job);
      const isVid = /^video\//.test(blob.type) || /\.(mp4|m4v|mov|webm)(\?|#|$)/i.test(url);
      const file = new File([blob], job.title || 'download', { type: blob.type });
      await save(file, { id, title: job.title.replace(/\.[^.]+$/, ''), mode: m === 'video' && isVid ? 'video' : 'audio', url });
      job.phase = 'saved'; paintJobs(); setTimeout(() => { active.delete(id); paintJobs(); }, 4000);
    } catch (e) { job.phase = 'error'; job.error = 'This site does not allow direct downloads. Use the PC downloader.'; paintJobs(); }
  }
  async function cropArt(blob, wide) {
    try {
      const img = await createImageBitmap(blob);
      const W = wide ? 640 : 512, H = wide ? 360 : 512;
      const sc = Math.max(W / img.width, H / img.height), w = img.width * sc, h = img.height * sc;
      const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      cv.getContext('2d').drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
      return await new Promise(res => cv.toBlob(res, 'image/jpeg', 0.86));
    } catch (e) { return blob; }
  }
  async function save(file, meta) {
    const path = `Downloads/${meta.id}/${file.name}`;
    await A.importEntries([{ file, path, meta: { title: meta.title, artist: meta.artist, duration: (meta.duration || 0) * 1000 } }]);
    const s = [...A.S.songs.values()].find(x => x.path === path); if (!s) return null;
    if (meta.title) s.title = meta.title;
    if (meta.artist && (!s.artist || /^unknown/i.test(s.artist))) s.artist = meta.artist;
    if (!s.album) s.album = meta.mode === 'video' ? 'Downloaded videos' : 'Downloads';
    if (meta.art) { s.artBlob = meta.art; s.artType = meta.art.type; }
    s.dl = true; s.kind = meta.mode === 'video' ? 'video' : 'audio'; s.sourceUrl = meta.url || '';
    A.saveSong(s, 0); A.invalidate();
    let p = A.S.playlists.find(x => x.name === 'Downloads' && !x.smart);
    if (!p) p = await A.createPlaylist('Downloads', []);
    if (!p.ids.includes(s.id)) { p.ids.unshift(s.id); await A.savePlaylist(p); }
    toast(`Saved “${s.title}” for offline`, 2600);
    if (A.S.view.name === 'downloads') A.softRefresh();
    return s;
  }
  function paintJobs() {
    const el = $('#dlJobs'); if (!el) return;
    if (!active.size) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="panel dl-jobs">${[...active.values()].map(j => {
      const label = j.phase === 'error' ? `<span class="err">${esc(j.error || 'Failed')}</span>` : j.phase === 'saved' ? 'Saved for offline ✓' : j.phase === 'phone' ? `Saving to this phone… ${Math.round((j.progress || 0) * 100)}%` : j.status === 'processing' ? 'Preparing file on PC…' : j.status === 'queued' ? 'Starting…' : `Downloading on PC… ${Math.round((j.progress || 0) * 100)}%`;
      const pct = j.phase === 'saved' ? 100 : j.phase === 'phone' ? 50 + (j.progress || 0) * 50 : (j.progress || 0) * 50;
      return `<div class="dl-job"><span class="dl-kind">${ic(j.mode === 'video' ? 'play' : 'music')}</span><div class="dl-jt"><b>${esc(j.title || j.url)}</b><small>${label}</small><div class="dl-bar"><i style="width:${pct.toFixed(1)}%"></i></div></div>${j.phase === 'error' ? `<button class="ibtn" data-dl="dismiss" data-id="${j.id}" aria-label="Dismiss">${ic('close')}</button>` : ''}</div>`;
    }).join('')}</div>`;
  }

  /* ---------- opening sites ---------- */
  function openSite(u) {
    if (A.NATIVE && A.NATIVE.openBrowser) return A.NATIVE.openBrowser(u);
    if (A.IOS_APP) return window.webkit.messageHandlers.musiz.postMessage({ type: 'browse', url: u });
    window.open(u, '_blank', 'noopener');
  }
  const inApp = () => !!((A.NATIVE && A.NATIVE.openBrowser) || A.IOS_APP);

  /* ---------- view ---------- */
  function html() {
    const songs = [...A.S.songs.values()].filter(s => s.dl && (filter === 'all' || (filter === 'video' ? s.kind === 'video' : s.kind !== 'video'))).sort((a, b) => b.addedAt - a.addedAt);
    const howto = inApp()
      ? 'Tap a site, open a song or video, then tap <b>Download</b> at the top of the browser.'
      : 'Tap a site and open a song or video. Copy its link (<b>Share → Copy link</b>), come back here and tap <b>Paste</b>.';
    return `<div class="page-head"><h1>Downloader</h1></div>
      <div class="panel dl-box">
        <div class="dl-input"><input id="dlUrl" class="input" type="url" inputmode="url" placeholder="Paste a link (YouTube, Instagram…)" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="btn sm" data-dl="paste">${ic('copy')} Paste</button></div>
        <div class="dl-row"><div class="chips dl-mode"><button class="chip${mode === 'audio' ? ' on' : ''}" data-dl="mode" data-m="audio">${ic('music')} Audio</button><button class="chip${mode === 'video' ? ' on' : ''}" data-dl="mode" data-m="video">${ic('play')} Video</button></div><button class="btn primary" data-dl="go">${ic('download')} Download</button></div>
        <div class="dl-pc" id="dlPc"></div>
      </div>
      <div id="dlJobs"></div>
      <h2 class="sec-title">Open a site</h2>
      <div class="dl-sites">${SITES.map((s, i) => `<button class="dl-site" data-dl="site" data-i="${i}"><span class="dl-ico" style="background:${s.bg}"><svg viewBox="0 0 24 24">${s.g}</svg></span><small>${s.n}</small></button>`).join('')}</div>
      <p class="muted dl-howto">${howto}</p>
      <div class="dl-head"><h2 class="sec-title">Your downloads</h2><div class="chips">${['all', 'audio', 'video'].map(f => `<button class="chip${filter === f ? ' on' : ''}" data-dl="filter" data-f="${f}">${f === 'all' ? 'All' : f === 'audio' ? 'Audio' : 'Videos'}</button>`).join('')}</div></div>
      ${A.songList(songs.map(s => s.id), 'dl', { label: 'Downloads', empty: 'Nothing downloaded yet. Paste a link above to start.' })}
      <p class="muted dl-note">Only download things you have the right to keep, such as your own uploads or free and royalty-free content.</p>`;
  }
  function bind() {
    const v = $('#view');
    paintPc(); paintJobs();
    if (pcState === 'unknown' || pcState === 'off') connect(true); else paintPc();
    const pending = store.get('dlPending'); if (pending) { store.set('dlPending', ''); $('#dlUrl').value = pending; }
    v.onclick = async e => {
      const b = e.target.closest('[data-dl]'); if (!b) return;
      const k = b.dataset.dl;
      if (k === 'paste') {
        try { const t = await navigator.clipboard.readText(); const u = cleanUrl(t); if (u) { $('#dlUrl').value = u; toast('Link pasted', 1200); } else toast('No link in the clipboard'); }
        catch (err) { $('#dlUrl').focus(); toast('Long-press the box and tap Paste', 2600); }
      }
      if (k === 'mode') { mode = b.dataset.m; store.set('dlMode', mode); v.querySelectorAll('.dl-mode .chip').forEach(c => c.classList.toggle('on', c === b)); }
      if (k === 'go') start($('#dlUrl').value);
      if (k === 'site') openSite(SITES[+b.dataset.i].u);
      if (k === 'pc') connectSheet();
      if (k === 'retry') connect();
      if (k === 'filter') { filter = b.dataset.f; A.softRefresh(); }
      if (k === 'dismiss') { active.delete(b.dataset.id); paintJobs(); }
    };
    $('#dlUrl').onkeydown = e => { if (e.key === 'Enter') start(e.target.value); };
  }
  /** A link arrived from the in-app browser or Android "Share → Musiz Musi". */
  function receive(url, m) {
    const u = cleanUrl(url); if (!u) return;
    if (m === 'audio' || m === 'video') { mode = m; store.set('dlMode', m); }
    if (A.S.view.name !== 'downloads') { store.set('dlPending', m ? '' : u); A.go('downloads'); }
    else if (!m) $('#dlUrl').value = u;
    if (m) start(u, m); else toast('Link ready. Choose Audio or Video and tap Download.', 3000);
  }
  A.registerView('downloads', html, bind);
  return { open: () => A.go('downloads'), receive, connect, start };
})();

/* ---------- video playback: mini player box + Now Playing (sound keeps going on the lock screen) ---------- */
const VideoView = (() => {
  const A = App;
  const VID_EXT = /^(mp4|m4v|mov|webm|3gp|mkv)$/i;
  let v = null, curId = null, isVid = false;
  const np = () => document.getElementById('np');
  const candidate = s => !!s && (s.kind === 'video' || (s.kind !== 'audio' && (/^video\//.test(s.mime || '') || VID_EXT.test(s.ext || ''))));
  function el() {
    if (v) return v;
    v = document.createElement('video');
    v.id = 'npVideo'; v.muted = true; v.defaultMuted = true; v.playsInline = true; v.preload = 'auto';
    v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', ''); v.setAttribute('muted', ''); v.disablePictureInPicture = true;
    v.addEventListener('click', e => { if (v.closest('#np')) { e.stopPropagation(); np().classList.toggle('video-big'); } });
    v.addEventListener('error', () => { if (curId) show(false); });
    v.addEventListener('loadedmetadata', () => {
      const s = A.S.songs.get(curId); if (!s) return;
      const real = v.videoWidth > 0;
      if (s.kind !== (real ? 'video' : 'audio')) { s.kind = real ? 'video' : 'audio'; A.saveSong(s); }
      np().style.setProperty('--vr', real ? (v.videoWidth / v.videoHeight).toFixed(4) : '1');
      show(real); sync(true);
    });
    return v;
  }
  function show(on) {
    isVid = on;
    np().classList.toggle('is-video', on);
    document.getElementById('mini').classList.toggle('is-video', on);
    if (!on) np().classList.remove('video-big');
    place();
  }
  /** One video element: in the full player when it is open, otherwise in the small player bar. */
  function place() {
    if (!v || !curId) return;
    const target = !np().hidden ? document.getElementById('npArtWrap') : document.getElementById('miniOpen');
    if (v.parentNode !== target) { target.prepend(v); sync(true); }
  }
  async function onTrack() {
    const item = Engine.current(), s = item && A.S.songs.get(item.id);
    if (!candidate(s)) { if (v) { v.pause(); v.removeAttribute('src'); v.load(); v.remove(); } curId = null; show(false); return; }
    const x = el();
    // Treat it as video straight away: iPhone only loads a video's picture once it is told to play.
    if (curId !== s.id) { curId = s.id; show(true); place(); x.src = await A.getUrl(s.id); x.load(); sync(true); }
    else { show(true); sync(true); }
  }
  function sync(force) {
    if (!v || !curId || !isVid || document.hidden) return;
    const a = Engine.el(); if (!a) return;
    const rate = a.playbackRate || 1, drift = v.currentTime - a.currentTime;
    if (force || Math.abs(drift) > 0.9) { try { v.currentTime = a.currentTime; } catch (e) {} v.playbackRate = rate; }
    else if (Math.abs(drift) > 0.12) v.playbackRate = rate * (drift > 0 ? 0.94 : 1.06);
    else if (v.playbackRate !== rate) v.playbackRate = rate;
    if (Engine.st.playing && v.paused) v.play().catch(() => {});
    if (!Engine.st.playing && !v.paused) v.pause();
  }
  Engine.on('track', onTrack);
  Engine.on('state', () => sync(false));
  Engine.on('position', () => sync(false));
  new MutationObserver(place).observe(np(), { attributes: true, attributeFilter: ['hidden'] });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(() => sync(true), 150); else if (v) v.pause(); });
  setInterval(() => sync(false), 1000);
  return { onTrack, sync };
})();
