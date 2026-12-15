/* Musiz Musi — app core: library, views, player UI */
const App = (() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const enc = encodeURIComponent, dec = decodeURIComponent;
  const fmt = s => { if (!isFinite(s) || s < 0) return '0:00'; s = Math.floor(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = String(s % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  const fmtLong = s => { s = Math.round(s || 0); const h = Math.floor(s / 3600), m = Math.round(s % 3600 / 60); return h ? `${h} hr ${m} min` : `${m} min`; };
  const hue = str => { let h = 0; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) % 360; return h; };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const ic = (n, cls = '') => `<svg class="${cls}"><use href="#i-${n}"/></svg>`;
  const DAY = 86400000;
  const NATIVE = window.MusizAndroid || null; // present inside the Android app
  const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const IOS_APP = !!(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.musiz);
  class RemoteFile { // lazy file backed by HTTP range requests (Android media server)
    constructor(url, size, name, type, lastModified) { Object.assign(this, { url, size, name, type, lastModified }); }
    slice(a = 0, b = this.size) {
      a = Math.max(0, a); b = Math.min(this.size, b); const url = this.url;
      return { arrayBuffer: async () => { if (b <= a) return new ArrayBuffer(0); const r = await fetch(url, { headers: { Range: `bytes=${a}-${b - 1}` } }); const buf = await r.arrayBuffer(); return r.status === 206 ? buf : buf.slice(a, b); } };
    }
  }
  const AUDIO_EXT = /\.(mp3|wav|flac|aac|m4a|mp4|m4v|mov|ogg|oga|opus|wma|webm|weba|aiff?|alac|amr|3gp)$/i;

  /* ---------- i18n ---------- */
  const I18N = {
    en: { home: 'Home', songs: 'Songs', playlists: 'Playlists', equalizer: 'Equalizer', settings: 'Settings' },
    hi: {
      home: 'होम', songs: 'गाने', playlists: 'प्लेलिस्ट', equalizer: 'इक्वलाइज़र', settings: 'सेटिंग्स',
      'Recently played': 'हाल में सुने', 'Recently added': 'हाल में जोड़े', 'Most played': 'सबसे ज़्यादा सुने', Favourites: 'पसंदीदा',
      'Continue listening': 'सुनना जारी रखें', 'Made for you': 'आपके लिए', Albums: 'एल्बम', Artists: 'कलाकार', Genres: 'शैलियाँ', Folders: 'फ़ोल्डर',
      Songs: 'गाने', 'Add music': 'संगीत जोड़ें', 'Good morning': 'सुप्रभात', 'Good afternoon': 'नमस्ते', 'Good evening': 'शुभ संध्या', 'Shuffle all': 'सब शफ़ल',
      History: 'इतिहास', 'See all': 'सब देखें', Play: 'चलाएँ', Shuffle: 'शफ़ल', 'My playlists': 'मेरी प्लेलिस्ट', 'Smart playlists': 'स्मार्ट प्लेलिस्ट',
      'New playlist': 'नई प्लेलिस्ट', Settings: 'सेटिंग्स', Equalizer: 'इक्वलाइज़र', 'Audio effects': 'ऑडियो इफ़ेक्ट्स', Playlists: 'प्लेलिस्ट',
    },
  };
  const t = k => (I18N[S.settings.lang] || {})[k] || k;

  /* ---------- state ---------- */
  const DEFAULTS = {
    theme: 'dark', accent: '#a855f7', accent2: '#ec4899', layout: 'cover', lang: 'en', sampleRate: 0,
    notifications: true, animations: true, autoScan: true, startup: 'home', shake: false, autoLyrics: true, viz: 'bars',
    exclude: ['WhatsApp', 'Recordings', 'Call recordings', 'Voice Recorder', 'Notifications', 'Ringtones'],
    eqPreset: 'Flat', customPresets: {}, volume: 0.9, songSort: 'title', songDir: 1, muziDefault: 2, speed: 1, keepPitch: true,
    fx: { eqOn: true, eq: new Array(10).fill(0), preamp: 0, bass: 0, width: 1, reverb: 0, loudness: 0, balance: 0, smart: false, replayGain: true, crossfade: 0, fade: true },
  };
  const S = {
    songs: new Map(), playlists: [], muziLists: [], dirs: [], history: [], settings: structuredClone(DEFAULTS),
    view: { name: 'home', arg: null }, stack: [], lists: {}, listShown: {}, ctxLabels: {}, sel: null, from: 'Library',
    idx: null, mixes: null, query: '',
  };

  /* ---------- helpers: art ---------- */
  const artCache = new Map();
  function artUrl(s) {
    if (!s || !s.artBlob) return null;
    let u = artCache.get(s.id);
    if (!u) { u = URL.createObjectURL(s.artBlob); artCache.set(s.id, u); }
    return u;
  }
  function dropArt(id) { const u = artCache.get(id); if (u) { URL.revokeObjectURL(u); artCache.delete(id); } }
  function phStyle(seed) { const h = hue(seed); return `background:linear-gradient(135deg,hsl(${h} 65% 52%),hsl(${(h + 50) % 360} 70% 32%))`; }
  function artHtml(s, cls = 'sm', seed) {
    const u = s && (s.artBlob ? artUrl(s) : s.coverUrl);
    if (u) return `<span class="art ${cls}"><img src="${u}" alt="" loading="lazy" decoding="async"></span>`;
    const label = seed || (s && (s.album || s.title)) || '♪';
    return `<span class="art ${cls}" style="${phStyle(label)}"><span class="ph">${esc((label.trim()[0] || '♪').toUpperCase())}</span></span>`;
  }
  const collArt = (ids, cls, seed) => { const s = ids.map(id => S.songs.get(id)).find(x => x && x.artBlob); return artHtml(s || null, cls, seed); };

  /* ---------- toast / sheet ---------- */
  let toastT;
  function toast(msg, ms = 2400) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastT); if (ms) toastT = setTimeout(() => el.classList.remove('show'), ms); }
  const hideToast = () => $('#toast').classList.remove('show');

  /* overlays use browser history so the phone back button closes them */
  const overlays = [];
  function pushOverlay(name, close) { overlays.push({ name, close }); history.pushState({ o: name }, ''); }
  function popOverlay(name) { const top = overlays[overlays.length - 1]; if (top && top.name === name) history.back(); }
  window.addEventListener('popstate', () => {
    const top = overlays.pop();
    if (top) { top.close(); return; }
    if (S.stack.length) { const v = S.stack.pop(); S.view = v; render(); }
  });

  let sheetOnClose = null;
  function openSheet(html, { wide = false, onClose = null } = {}) {
    const wrap = $('#sheetWrap'), sh = $('#sheet');
    const already = !wrap.hidden;
    sh.className = 'sheet' + (wide ? ' wide' : '');
    sh.innerHTML = html; wrap.hidden = false; sheetOnClose = onClose;
    if (!already) pushOverlay('sheet', () => { wrap.hidden = true; $('#sheet').innerHTML = ''; if (sheetOnClose) { const f = sheetOnClose; sheetOnClose = null; f(); } });
    const f = sh.querySelector('[autofocus]'); if (f) setTimeout(() => f.focus(), 50);
    return sh;
  }
  const closeSheet = () => { if (!$('#sheetWrap').hidden) popOverlay('sheet'); };
  $('#sheetWrap').addEventListener('click', e => { if (e.target.id === 'sheetWrap') closeSheet(); });
  const sheetHead = title => `<div class="sheet-head"><h3>${esc(title)}</h3><button class="ibtn" data-act="close-sheet" aria-label="Close">${ic('close')}</button></div>`;
  function prompt2(title, value = '', placeholder = '') {
    return new Promise(res => {
      let done = false;
      const sh = openSheet(`${sheetHead(title)}<div class="field"><input class="input" id="p2" value="${esc(value)}" placeholder="${esc(placeholder)}" autofocus></div>
        <div class="sheet-actions"><button class="btn ghost" data-act="close-sheet">Cancel</button><button class="btn primary" id="p2ok">Save</button></div>`, { onClose: () => { if (!done) res(null); } });
      const ok = () => { done = true; const v = $('#p2', sh).value.trim(); closeSheet(); res(v || null); };
      $('#p2ok', sh).onclick = ok; $('#p2', sh).onkeydown = e => { if (e.key === 'Enter') ok(); };
    });
  }
  function confirm2(title, msg, okLabel = 'OK', danger = false) {
    return new Promise(res => {
      let done = false;
      const sh = openSheet(`${sheetHead(title)}<p class="muted">${msg}</p><div class="sheet-actions"><button class="btn ghost" data-act="close-sheet">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" id="c2ok">${esc(okLabel)}</button></div>`, { onClose: () => { if (!done) res(false); } });
      $('#c2ok', sh).onclick = () => { done = true; closeSheet(); res(true); };
    });
  }

  /* ---------- persistence ---------- */
  const saveSettings = () => DB.kvSet('settings', S.settings);
  const saveTimers = new Map();
  function saveSong(s, delay = 400) {
    clearTimeout(saveTimers.get(s.id));
    saveTimers.set(s.id, setTimeout(() => { saveTimers.delete(s.id); DB.put('songs', s); }, delay));
  }
  const savePlaylist = p => { p.updatedAt = Date.now(); return DB.put('playlists', p); };
  let histT; const saveHistory = () => { clearTimeout(histT); histT = setTimeout(() => DB.kvSet('history', S.history.slice(-1000)), 800); };
  function savePlayer() {
    const st = Engine.st, el = Engine.el();
    DB.kvSet('player', { queue: st.queue, index: st.index, rep: st.rep, pos: el.currentTime || 0, shuffle: st.shuffle, repeat: st.repeat, muzi: st.muzi, from: S.from });
  }
  setInterval(() => { if (Engine.st.playing) savePlayer(); }, 5000);
  window.addEventListener('pagehide', savePlayer);
  document.addEventListener('visibilitychange', () => { if (document.hidden) savePlayer(); });

  /* ---------- theme ---------- */
  function applyTheme() {
    const st = S.settings, root = document.documentElement;
    root.dataset.theme = st.theme;
    root.style.setProperty('--accent', st.accent); root.style.setProperty('--accent-2', st.accent2);
    root.classList.toggle('no-anim', !st.animations);
    root.lang = st.lang === 'hi' ? 'hi' : 'en';
    const tc = st.theme === 'light' ? '#f6f4fb' : st.theme === 'amoled' ? '#000000' : '#0d0b14';
    $('meta[name="theme-color"]').content = tc;
    $$('[data-t]').forEach(el => { el.textContent = t(el.dataset.t); });
    const np = $('#np'); np.classList.remove('layout-cover', 'layout-vinyl', 'layout-minimal'); np.classList.add('layout-' + st.layout);
  }

  /* ---------- library indexes ---------- */
  const splitArtists = a => (a || 'Unknown artist').split(/\s*(?:,|;|\/|&| feat\.? | ft\.? | featuring )\s*/i).map(x => x.trim()).filter(Boolean);
  function isExcluded(path) { const p = (path || '').toLowerCase(); return S.settings.exclude.some(x => x && p.includes(x.toLowerCase())); }
  function visibleSongs() { return [...S.songs.values()].filter(s => !isExcluded(s.path)); }
  function index() {
    if (S.idx) return S.idx;
    const albums = new Map(), artists = new Map(), genres = new Map(), folders = new Map();
    const add = (m, k, id) => { if (!m.has(k)) m.set(k, []); m.get(k).push(id); };
    for (const s of visibleSongs()) {
      add(albums, s.album || 'Unknown album', s.id);
      splitArtists(s.artist).forEach(a => add(artists, a, s.id));
      add(genres, s.genre || 'Unknown genre', s.id);
      add(folders, s.folder || '/', s.id);
    }
    for (const [, ids] of albums) ids.sort((a, b) => (S.songs.get(a).track || 0) - (S.songs.get(b).track || 0) || cmpTitle(a, b));
    S.idx = { albums, artists, genres, folders };
    return S.idx;
  }
  const invalidate = () => { S.idx = null; S.mixes = null; };
  const cmpTitle = (a, b) => (S.songs.get(a).title || '').localeCompare(S.songs.get(b).title || '', undefined, { sensitivity: 'base' });
  const totalDur = ids => ids.reduce((a, id) => a + (S.songs.get(id)?.duration || 0), 0);

  function sortIds(ids, key, dir = 1) {
    const g = id => S.songs.get(id);
    const by = {
      title: (a, b) => cmpTitle(a, b),
      artist: (a, b) => (g(a).artist || '').localeCompare(g(b).artist || '') || cmpTitle(a, b),
      album: (a, b) => (g(a).album || '').localeCompare(g(b).album || '') || (g(a).track || 0) - (g(b).track || 0),
      added: (a, b) => g(b).addedAt - g(a).addedAt,
      duration: (a, b) => (g(a).duration || 0) - (g(b).duration || 0),
      plays: (a, b) => (g(b).playCount || 0) - (g(a).playCount || 0),
      file: (a, b) => (g(a).fileName || '').localeCompare(g(b).fileName || ''),
    }[key] || ((a, b) => cmpTitle(a, b));
    const r = ids.slice().sort(by); return dir < 0 ? r.reverse() : r;
  }

  /* ---------- smart collections ---------- */
  function recentPlayedIds(limit = 50) {
    const seen = new Set(), out = [];
    for (let i = S.history.length - 1; i >= 0 && out.length < limit; i--) { const id = S.history[i].id; if (!seen.has(id) && S.songs.has(id)) { seen.add(id); out.push(id); } }
    return out;
  }
  const SMART = {
    fav: { name: 'Favourites', icon: 'heart-fill', ids: () => visibleSongs().filter(s => s.fav).sort((a, b) => (b.favAt || 0) - (a.favAt || 0)).map(s => s.id) },
    recent: { name: 'Recently played', icon: 'clock', ids: () => recentPlayedIds(100) },
    most: { name: 'Most played', icon: 'sparkle', ids: () => visibleSongs().filter(s => s.playCount > 0).sort((a, b) => b.playCount - a.playCount).slice(0, 100).map(s => s.id) },
    added: { name: 'Recently added', icon: 'download', ids: () => visibleSongs().sort((a, b) => b.addedAt - a.addedAt).slice(0, 100).map(s => s.id) },
    never: { name: 'Never played', icon: 'music', ids: () => visibleSongs().filter(s => !s.playCount).map(s => s.id) },
    history: { name: 'History', icon: 'clock', ids: () => S.history.slice().reverse().map(h => h.id).filter(id => S.songs.has(id)).slice(0, 500), allowDup: true },
  };
  function ruleMatch(s, r) {
    const v = r.value, n = parseFloat(v);
    switch (r.field) {
      case 'genre': case 'artist': case 'album': case 'title': case 'folder': {
        const x = ((r.field === 'folder' ? s.folder : s[r.field]) || '').toLowerCase();
        return r.op === 'is' ? x === String(v).toLowerCase() : r.op === 'not' ? !x.includes(String(v).toLowerCase()) : x.includes(String(v).toLowerCase());
      }
      case 'year': { const y = parseInt(s.year) || 0; return r.op === '>=' ? y >= n : r.op === '<=' ? y <= n : y === n; }
      case 'plays': return r.op === '<=' ? (s.playCount || 0) <= n : (s.playCount || 0) >= n;
      case 'added': return Date.now() - s.addedAt <= n * DAY;
      case 'notPlayed': return !s.lastPlayed || Date.now() - s.lastPlayed >= n * DAY;
      case 'duration': { const d = (s.duration || 0) / 60; return r.op === '<=' ? d <= n : d >= n; }
      case 'fav': return !!s.fav;
    }
    return true;
  }
  function plIds(p) {
    if (!p.smart) return p.ids.filter(id => S.songs.has(id));
    let list = visibleSongs().filter(s => p.smart.rules.every(r => ruleMatch(s, r))).map(s => s.id);
    list = sortIds(list, p.smart.sort || 'title');
    return p.smart.limit ? list.slice(0, p.smart.limit) : list;
  }
  function mixes() {
    if (S.mixes) return S.mixes;
    const all = visibleSongs(); const out = [];
    const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    if (all.length >= 4) {
      const weighted = shuffle(all).sort((a, b) => ((b.fav ? 5 : 0) + Math.min(b.playCount || 0, 10) + Math.random() * 6) - ((a.fav ? 5 : 0) + Math.min(a.playCount || 0, 10) + Math.random() * 6));
      out.push({ key: 'daily', name: 'Daily Mix', desc: 'Your favourites with a few surprises', ids: weighted.slice(0, 40).map(s => s.id) });
    }
    const gcount = {}; all.forEach(s => { if (s.genre) gcount[s.genre] = (gcount[s.genre] || 0) + 1 + (s.playCount || 0); });
    Object.entries(gcount).sort((a, b) => b[1] - a[1]).slice(0, 2).forEach(([g]) => {
      const ids = shuffle(all.filter(s => s.genre === g)).map(s => s.id); if (ids.length >= 3) out.push({ key: 'g:' + g, name: g + ' Mix', desc: 'Your ' + g + ' collection', ids });
    });
    const forgot = all.filter(s => s.playCount > 1 && s.lastPlayed && Date.now() - s.lastPlayed > 21 * DAY);
    if (forgot.length >= 3) out.push({ key: 'forgot', name: 'Forgotten Gems', desc: 'Played before, not lately', ids: shuffle(forgot).map(s => s.id) });
    const quick = all.filter(s => s.duration && s.duration < 210);
    if (quick.length >= 5) out.push({ key: 'quick', name: 'Quick Hits', desc: 'Under 3½ minutes', ids: shuffle(quick).slice(0, 50).map(s => s.id) });
    const fresh = all.filter(s => Date.now() - s.addedAt < 14 * DAY);
    if (fresh.length >= 3 && fresh.length < all.length) out.push({ key: 'fresh', name: 'Fresh Adds', desc: 'Added in the last two weeks', ids: shuffle(fresh).map(s => s.id) });
    const never = all.filter(s => !s.playCount);
    if (never.length >= 5) out.push({ key: 'discover', name: 'Discover Your Library', desc: 'Songs you have never played', ids: shuffle(never).slice(0, 50).map(s => s.id) });
    S.mixes = out; return out;
  }

  /* ---------- import / scanning ---------- */
  let importing = false;
  const keyOf = (path, size) => (path || '') + '|' + size;
  async function importEntries(entries) {
    if (importing) { toast('Already importing, please wait'); return; }
    importing = true;
    const keys = new Set([...S.songs.values()].map(s => keyOf(s.path, s.size)));
    const todo = entries.filter(e => AUDIO_EXT.test(e.file?.name || e.name || '') && !isExcluded(e.path) && !keys.has(keyOf(e.path, e.file?.size ?? e.size)));
    const skipped = entries.length - todo.length;
    let added = 0, batch = [];
    try {
      for (let i = 0; i < todo.length; i++) {
        const e = todo[i];
        const file = e.file || (await e.handle.getFile());
        if (e.nativeId && e.meta && e.meta.title && /^\d+$/.test(file.name)) file.name = e.meta.title;
        if (i % 3 === 0) toast(`Scanning music… ${i + 1} / ${todo.length}`, 0);
        const tags = await Tags.parse(file);
        const id = uid();
        const path = e.path || file.name;
        const s = {
          id, title: tags.title || file.name, artist: tags.artist || '', album: tags.album || '', albumArtist: tags.albumArtist || '',
          genre: tags.genre || '', year: tags.year || '', track: tags.track || 0, duration: tags.duration || 0,
          lyrics: tags.lyrics || '', replayGain: tags.replayGain ?? null, artBlob: tags.artBlob || null, artType: tags.artBlob?.type,
          fileName: file.name, path, folder: path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '/', size: file.size, mime: file.type,
          ext: (file.name.match(/\.([^.]+)$/) || [, ''])[1].toLowerCase(), lastModified: file.lastModified,
          addedAt: e.addedAt || Date.now() + i, playCount: 0, lastPlayed: 0, fav: false, src: e.nativeId ? 'native' : e.handle ? 'handle' : 'blob', dirId: e.dirId || null, handle: e.handle || null, nativeId: e.nativeId || null,
        };
        if (e.meta) { if (!tags.title && e.meta.title) s.title = e.meta.title; if (!s.artist && e.meta.artist && e.meta.artist !== '<unknown>') s.artist = e.meta.artist; if (!s.album && e.meta.album) s.album = e.meta.album; if (!s.duration && e.meta.duration) s.duration = e.meta.duration / 1000; }
        if (!e.handle && !e.nativeId) await DB.put('blobs', { id, blob: file });
        S.songs.set(id, s); batch.push(s); added++;
        if (batch.length >= 25) { await DB.putMany('songs', batch); batch = []; }
      }
      if (batch.length) await DB.putMany('songs', batch);
    } catch (err) { console.error(err); toast('Import stopped: ' + err.message, 4000); }
    importing = false; invalidate();
    toast(added ? `Added ${added} song${added === 1 ? '' : 's'}` + (skipped ? ` (${skipped} skipped)` : '') : skipped ? 'Nothing new to add' : 'No audio files found', 3200);
    render();
    probeDurations();
    if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
    return added;
  }

  async function walkDir(dir, prefix, out, dirId) {
    for await (const [name, h] of dir.entries()) {
      const p = prefix ? prefix + '/' + name : name;
      if (h.kind === 'directory') { if (!isExcluded(p) && !name.startsWith('.')) await walkDir(h, p, out, dirId); }
      else if (AUDIO_EXT.test(name)) out.push({ handle: h, path: p, name, dirId });
    }
    return out;
  }
  let nativeScanning = false;
  async function nativeScan(interactive) {
    if (!NATIVE || nativeScanning) return;
    if (!NATIVE.hasAudioPermission()) { if (interactive) { pendingScan = true; NATIVE.requestAudioPermission(); } return; }
    nativeScanning = true;
    try {
      if (interactive) toast('Scanning your phone for music…', 0);
      const list = JSON.parse(NATIVE.scan());
      const byNative = new Map([...S.songs.values()].filter(s => s.src === 'native').map(s => [String(s.nativeId), s]));
      const seen = new Set(list.map(m => String(m.id)));
      const gone = [...byNative.values()].filter(s => !seen.has(String(s.nativeId)));
      for (const s of gone) { S.songs.delete(s.id); await DB.del('songs', s.id); }
      const fresh = list.filter(m => !byNative.has(String(m.id)));
      const entries = fresh.map(m => ({ nativeId: m.id, path: m.path, size: m.size, addedAt: m.added * 1000, meta: m,
        file: new RemoteFile('/media/' + m.id, m.size, m.name, m.mime || '', m.modified * 1000) }));
      if (entries.length) await importEntries(entries);
      else { invalidate(); render(); if (interactive) toast(gone.length ? `Removed ${gone.length} missing songs` : `Library is up to date · ${list.length} songs on this phone`, 2600); }
    } catch (e) { toast('Scan failed: ' + e.message, 3500); }
    nativeScanning = false;
  }
  let pendingScan = false;
  window.MusizNative = {
    link(url, mode) { if (typeof Downloader !== 'undefined') Downloader.receive(url, mode); },
    action(a, arg) {
      if (a === 'play') Engine.play(); else if (a === 'pause') Engine.pause(); else if (a === 'toggle') Engine.toggle();
      else if (a === 'next') Engine.next(); else if (a === 'prev') Engine.prev(); else if (a === 'seek') Engine.seek(arg / 1000);
      else if (a === 'stop') Engine.pause();
    },
    permission(ok) { if (ok && pendingScan) { pendingScan = false; nativeScan(true); } else if (!ok) toast('Music permission is needed to find songs on your phone', 3500); },
    back() { if (overlays.length || S.stack.length) { history.back(); return true; } if (S.view.name !== 'home') { go('home'); return true; } return false; },
  };
  let lastArtKey = null, lastArtData = '';
  async function pushSession() {
    if (!NATIVE || !S.settings.notifications) return;
    const item = Engine.current(); const s = item && S.songs.get(item.id); if (!s) return;
    if (lastArtKey !== s.id) {
      lastArtKey = s.id; lastArtData = '';
      const u = artUrl(s);
      if (u) { try { const bmp = await createImageBitmap(s.artBlob); const c = document.createElement('canvas'); c.width = c.height = 320; c.getContext('2d').drawImage(bmp, 0, 0, 320, 320); lastArtData = c.toDataURL('image/jpeg', 0.85); } catch (e) {} }
    }
    const el = Engine.el();
    const times = item.times || 1;
    try { NATIVE.updateSession(JSON.stringify({ id: s.id, title: s.title, artist: s.artist || 'Unknown artist', album: s.album || '', sub: times > 1 ? `Muzi · play ${Engine.st.rep} of ${times}` : (s.album || ''), playing: Engine.st.playing, pos: Math.round((el.currentTime || 0) * 1000), dur: Math.round((isFinite(el.duration) ? el.duration : s.duration || 0) * 1000), speed: Engine.st.speed, art: lastArtData, artKey: s.id })); } catch (e) {}
  }
  async function addFolder() {
    if (NATIVE) return nativeScan(true);
    if (IOS) { $('#fileInput').value = ''; $('#fileInput').click(); return; }
    if (window.showDirectoryPicker) {
      try {
        const dir = await window.showDirectoryPicker({ id: 'musiz-music', mode: 'read' });
        let rec = null;
        for (const d of S.dirs) { try { if (await d.handle.isSameEntry(dir)) rec = d; } catch (e) {} }
        if (!rec) { rec = { id: uid(), name: dir.name, handle: dir, addedAt: Date.now() }; S.dirs.push(rec); await DB.put('dirs', rec); }
        toast('Reading folder…', 0);
        const entries = await walkDir(dir, dir.name, [], rec.id);
        for (const e of entries) e.size = (await e.handle.getFile()).size;
        await importEntries(entries);
      } catch (e) { if (e.name !== 'AbortError') toast('Could not open folder: ' + e.message, 3500); }
    } else $('#folderInput').click();
  }
  async function rescan(interactive) {
    if (NATIVE) return nativeScan(interactive);
    if (!S.dirs.length) { if (interactive) toast('No linked folders. Use "Add folder" first.'); return; }
    let added = 0, removed = 0;
    for (const d of S.dirs) {
      let perm = await d.handle.queryPermission?.({ mode: 'read' });
      if (perm !== 'granted' && interactive) perm = await d.handle.requestPermission({ mode: 'read' }).catch(() => 'denied');
      if (perm !== 'granted') continue;
      const entries = await walkDir(d.handle, d.handle.name, [], d.id);
      const seen = new Set(entries.map(e => e.path));
      const gone = [...S.songs.values()].filter(s => s.dirId === d.id && !seen.has(s.path));
      for (const s of gone) { S.songs.delete(s.id); await DB.del('songs', s.id); removed++; }
      const have = new Set([...S.songs.values()].map(s => s.path));
      const fresh = entries.filter(e => !have.has(e.path));
      for (const e of fresh) e.size = (await e.handle.getFile()).size;
      if (fresh.length) added += (await importEntries(fresh)) || 0;
    }
    invalidate();
    if (interactive || added || removed) toast(`Library updated: ${added} new, ${removed} removed`);
    render();
  }

  let probing = false;
  async function probeDurations() {
    if (probing) return; probing = true;
    const need = [...S.songs.values()].filter(s => !s.duration && !s.noDuration);
    const one = async s => {
      const url = await getUrl(s.id, true); if (!url) return;
      await new Promise(res => {
        const a = new Audio(); a.preload = 'metadata';
        const done = () => { clearTimeout(tm); a.removeAttribute('src'); a.load(); res(); };
        const tm = setTimeout(done, 9000);
        a.onloadedmetadata = () => { if (isFinite(a.duration)) { s.duration = a.duration; saveSong(s, 2000); } else s.noDuration = true; done(); };
        a.onerror = () => { s.noDuration = true; done(); };
        a.src = url;
      });
      if (!urlCache.has(s.id) && url.startsWith('blob:')) URL.revokeObjectURL(url);
    };
    const pool = need.slice();
    await Promise.all([0, 1, 2].map(async () => { while (pool.length) await one(pool.shift()); }));
    probing = false;
    if (need.length) { invalidate(); if (['songs', 'home'].includes(S.view.name)) softRefresh(); }
  }

  /* file URL for playback */
  const urlCache = new Map();
  async function getFile(s) {
    if (s.src === 'blob') { const r = await DB.get('blobs', s.id); return r?.blob || null; }
    if (s.src === 'native') { try { const r = await fetch('/media/' + s.nativeId); if (!r.ok) return null; return new File([await r.blob()], s.fileName, { type: s.mime || 'audio/mpeg' }); } catch (e) { return null; } }
    if (s.handle) {
      const dir = S.dirs.find(d => d.id === s.dirId);
      if (dir) {
        let p = await dir.handle.queryPermission({ mode: 'read' });
        if (p !== 'granted') p = await dir.handle.requestPermission({ mode: 'read' }).catch(() => 'denied');
        if (p !== 'granted') return null;
      }
      try { return await s.handle.getFile(); } catch (e) { return null; }
    }
    return null;
  }
  async function getUrl(id, temp) {
    if (urlCache.has(id)) return urlCache.get(id);
    const s = S.songs.get(id); if (!s) return null;
    if (s.src === 'native') return '/media/' + s.nativeId;
    const f = await getFile(s); if (!f) return null;
    const u = URL.createObjectURL(f);
    if (temp) return u;
    urlCache.set(id, u);
    if (urlCache.size > 6) { const [k, v] = urlCache.entries().next().value; const st = Engine.st; const keep = new Set([st.queue[st.index]?.id, st.queue[st.index + 1]?.id]); if (!keep.has(k)) { if (v.startsWith('blob:')) URL.revokeObjectURL(v); urlCache.delete(k); } }
    return u;
  }

  /* ---------- views ---------- */
  function go(name, arg = null, push = true) {
    if (push && (S.view.name !== name || S.view.arg !== arg)) {
      const top = ['home', 'songs', 'playlists', 'eq', 'settings'].includes(name);
      if (top) S.stack = []; else { S.stack.push(S.view); history.pushState({ v: name }, ''); }
    }
    S.view = { name, arg }; S.sel = null;
    render(); $('#view').scrollTop = 0;
  }
  function back() { if (S.stack.length) history.back(); else go('home'); }
  function softRefresh() { const y = $('#view').scrollTop; render(); $('#view').scrollTop = y; }

  function render() {
    S.lists = {}; S.listShown = {};
    if (S.view.name === 'downloads' && !NATIVE && !IOS_APP) S.view = { name: 'home', arg: null };
    const v = S.view; const fn = VIEWS[v.name] || VIEWS.home;
    $('#view').innerHTML = `<div class="wrap">${fn(v.arg)}</div>`;
    const tab = { home: 'home', songs: 'songs', album: 'songs', artist: 'songs', folder: 'songs', genre: 'songs', playlists: 'playlists', playlist: 'playlists', smart: 'playlists', mix: 'home', eq: 'eq', settings: 'settings', duplicates: 'settings' }[v.name];
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.go === tab));
    renderSelbar(); markPlaying();
    $('#view').onclick = null;
    if (BINDS[v.name]) BINDS[v.name](v.arg);
    if (v.name === 'eq') bindEq();
    if (v.name === 'settings') bindSettings();
  }

  const backBtn = () => `<button class="ibtn" data-act="back" aria-label="Back">${ic('back')}</button>`;
  const PAGE = 200;
  function songList(ids, ctx, opts = {}) {
    S.lists[ctx] = ids; S.ctxLabels[ctx] = opts.label || S.ctxLabels[ctx] || 'Library';
    if (!ids.length) return `<p class="muted" style="padding:20px 8px">${opts.empty || 'No songs here yet.'}</p>`;
    const n = Math.min(ids.length, PAGE); S.listShown[ctx] = n;
    return `<div class="songs" data-list="${ctx}">${rowsHtml(ids, ctx, 0, n, opts)}</div>${ids.length > n ? `<button class="btn ghost more-btn" data-act="more-rows" data-ctx="${ctx}">Show ${ids.length - n} more</button>` : ''}`;
  }
  const listOpts = {};
  function rowsHtml(ids, ctx, from, to, opts = {}) {
    listOpts[ctx] = opts;
    let h = '';
    for (let i = from; i < to; i++) {
      const s = S.songs.get(ids[i]); if (!s) continue;
      const sub = [s.artist || 'Unknown artist', opts.noAlbum ? '' : s.album].filter(Boolean).join(' · ');
      const sel = S.sel && S.sel.has(s.id);
      h += `<div class="row${sel ? ' sel' : ''}" data-ctx="${ctx}" data-i="${i}" data-id="${s.id}">
        ${S.sel ? `<span class="check">${ic('check')}</span>` : ''}
        ${opts.grip ? `<span class="grip" data-grip>${ic('grip')}</span>` : ''}
        ${opts.numbered ? `<span class="idx">${opts.trackNo && s.track ? s.track : i + 1}</span>` : ''}
        ${opts.noArt ? '' : artHtml(s)}
        <div class="r-text"><div class="r-title">${esc(s.title)}</div><div class="r-sub">${s.kind === 'video' ? '<span class="vtag">VIDEO</span>' : ''}${esc(sub)}</div></div>
        <span class="r-dur">${s.duration ? fmt(s.duration) : ''}</span>
        <button class="ibtn${s.fav ? ' fav' : ''}" data-act="fav" data-id="${s.id}" aria-label="Favourite">${ic(s.fav ? 'heart-fill' : 'heart')}</button>
        <button class="ibtn" data-act="menu" data-id="${s.id}" data-ctx="${ctx}" data-i="${i}" aria-label="More">${ic('more')}</button>
      </div>`;
    }
    return h;
  }
  function markPlaying() {
    const cur = Engine.current();
    $$('.row.playing').forEach(r => { r.classList.remove('playing'); r.querySelector('.eq-bars')?.remove(); });
    if (!cur) return;
    $$(`.row[data-id="${cur.id}"]`).forEach(r => {
      r.classList.add('playing'); r.classList.toggle('paused', !Engine.st.playing);
      const t = r.querySelector('.r-title'); if (t && !t.querySelector('.eq-bars')) t.insertAdjacentHTML('afterbegin', '<span class="eq-bars"><i></i><i></i><i></i></span>');
    });
  }

  const emptyLibrary = () => `<div class="empty"><div class="big-ic">${ic('music')}</div><h2>Your music lives here</h2>
    <p>Add a folder or pick audio files from this device. MP3, FLAC, WAV, M4A/AAC, OGG and Opus are supported.<br>Everything stays on your device: no internet needed.</p>
    <div class="btn-row"><button class="btn primary" data-act="add-folder">${ic(IOS ? 'plus' : 'folder')} ${NATIVE ? 'Scan phone for music' : IOS ? 'Add songs from Files' : 'Add folder'}</button>${IOS ? '' : `<button class="btn" data-act="add-files">${ic('plus')} Add files</button>`}</div>
    ${IOS ? '<p style="margin-top:18px;font-size:13px">Tip: in the Files picker tap <b>Select</b>, then select a whole folder of songs at once. Songs are copied into the app so they play offline.</p>' : NATIVE ? '' : '<p style="margin-top:18px;font-size:13px">You can also drag and drop music onto this window.</p>'}</div>`;

  function cardsRail(items) { return `<div class="rail">${items.join('')}</div>`; }
  const songCard = (s, ctx, i) => `<button class="card" data-act="play-ctx" data-ctx="${ctx}" data-i="${i}">${artHtml(s, 'md')}<b>${esc(s.title)}</b><small>${esc(s.artist || 'Unknown artist')}</small></button>`;
  const collCard = (open, ids, title, sub, round) => `<button class="card${round ? ' round' : ''}" data-open="${open}">${collArt(ids, 'md', title)}<b>${esc(title)}</b><small>${esc(sub)}</small></button>`;
  function section(title, body, more) { return `<section class="section"><div class="section-head"><h2>${esc(t(title))}</h2>${more ? `<button data-open="${more}">${t('See all')}</button>` : ''}</div>${body}</section>`; }

  const BINDS = {};
  function registerView(name, html, bind) { VIEWS[name] = html; if (bind) BINDS[name] = bind; }
  const VIEWS = {
    home() {
      const all = visibleSongs();
      const h = new Date().getHours();
      const greet = t(h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');
      if (!all.length) return `<div class="hello">${greet}</div>${emptyLibrary()}`;
      let out = `<div class="hello">${greet}</div><p class="muted" style="margin:0 0 16px">${all.length} songs · ${fmtLong(totalDur(all.map(s => s.id)))} of music</p>`;
      const q = [
        ['smart:fav', 'heart-fill', t('Favourites'), '#ec4899'], ['smart:recent', 'clock', t('Recently played'), '#8b5cf6'],
        ['smart:most', 'sparkle', t('Most played'), '#f59e0b'], ['act:shuffle-all', 'shuffle', t('Shuffle all'), '#10b981'],
        ['act:open-muzi', 'muzi', 'Muzi', '#a855f7'], ['smart:history', 'clock', t('History'), '#0ea5e9'],
      ];
      out += `<div class="quick">${q.map(([k, i, l, c]) => `<button class="qtile" ${k.startsWith('act:') ? `data-act="${k.slice(4)}"` : `data-open="${k}"`}><span class="qi" style="background:${c}">${ic(i)}</span><span>${esc(l)}</span></button>`).join('')}</div>`;
      // continue listening
      const cur = Engine.current(); const cs = cur && S.songs.get(cur.id);
      if (cs) {
        const pos = Engine.el().currentTime || Engine.st.resumeAt || 0;
        const pct = cs.duration ? Math.min(100, pos / cs.duration * 100) : 0;
        out += `<div class="continue">${artHtml(cs, 'sm')}<div class="ct"><small>${t('Continue listening')}${Engine.st.muzi ? ' · Muzi' : ''}</small><b>${esc(cs.title)}</b><span class="muted">${esc(cs.artist || '')}</span><div class="bar"><i style="width:${pct}%"></i></div></div>
          <button class="ibtn play" data-act="toggle" aria-label="Play">${ic(Engine.st.playing ? 'pause' : 'play')}</button></div>`;
      }
      const rp = recentPlayedIds(16);
      if (rp.length) { S.lists.hrp = rp; S.ctxLabels.hrp = 'Recently played'; out += section('Recently played', cardsRail(rp.map((id, i) => songCard(S.songs.get(id), 'hrp', i))), 'smart:recent'); }
      const mx = mixes();
      if (mx.length) out += section('Made for you', cardsRail(mx.map(m => `<button class="card" data-open="mix:${enc(m.key)}"><span class="art md" style="${phStyle(m.name)}"><span class="ph" style="font-size:20px;padding:12px;text-align:center;line-height:1.15">${esc(m.name)}</span></span><b>${esc(m.name)}</b><small>${esc(m.desc)}</small></button>`)));
      const ra = SMART.added.ids().slice(0, 16); S.lists.hra = ra; S.ctxLabels.hra = 'Recently added';
      out += section('Recently added', cardsRail(ra.map((id, i) => songCard(S.songs.get(id), 'hra', i))), 'smart:added');
      const mp = SMART.most.ids().slice(0, 16);
      if (mp.length) { S.lists.hmp = mp; S.ctxLabels.hmp = 'Most played'; out += section('Most played', cardsRail(mp.map((id, i) => songCard(S.songs.get(id), 'hmp', i))), 'smart:most'); }
      const fv = SMART.fav.ids().slice(0, 16);
      if (fv.length) { S.lists.hfv = fv; S.ctxLabels.hfv = 'Favourites'; out += section('Favourites', cardsRail(fv.map((id, i) => songCard(S.songs.get(id), 'hfv', i))), 'smart:fav'); }
      const { albums, artists, genres } = index();
      const al = [...albums].filter(([k]) => k !== 'Unknown album').sort((a, b) => b[1].length - a[1].length).slice(0, 16);
      if (al.length) out += section('Albums', cardsRail(al.map(([k, ids]) => collCard('album:' + enc(k), ids, k, S.songs.get(ids[0]).artist || `${ids.length} songs`))), 'tab:albums');
      const ar = [...artists].filter(([k]) => k !== 'Unknown artist').sort((a, b) => b[1].length - a[1].length).slice(0, 16);
      if (ar.length) out += section('Artists', cardsRail(ar.map(([k, ids]) => collCard('artist:' + enc(k), ids, k, `${ids.length} songs`, true))), 'tab:artists');
      const gn = [...genres].filter(([k]) => k !== 'Unknown genre').sort((a, b) => b[1].length - a[1].length);
      if (gn.length) out += section('Genres', `<div class="chips" style="flex-wrap:wrap">${gn.map(([k, ids]) => `<button class="chip" data-open="genre:${enc(k)}">${ic('tag')}${esc(k)} <span class="muted">${ids.length}</span></button>`).join('')}</div>`);
      return out;
    },

    songs(sub) {
      sub = sub || S.songsTab || 'songs'; S.songsTab = sub;
      const all = visibleSongs();
      const tabs = [['songs', 'Songs'], ['albums', 'Albums'], ['artists', 'Artists'], ['folders', 'Folders'], ['genres', 'Genres']];
      let out = `<div class="page-head"><h1>${t('Songs') === 'Songs' ? 'Library' : t('Songs')}</h1>
        ${IOS ? `<button class="btn sm" data-act="add-files">${ic('plus')} Add songs</button>` : `<button class="btn sm" data-act="add-folder">${ic(NATIVE ? 'refresh' : 'folder')} ${NATIVE ? 'Scan phone' : 'Add folder'}</button><button class="btn sm ghost" data-act="add-files">${ic('plus')} Files</button>`}</div>
        <div class="subtabs">${tabs.map(([k, l]) => `<button class="chip${k === sub ? ' on' : ''}" data-act="songs-tab" data-tab="${k}">${esc(t(l))}</button>`).join('')}</div>`;
      if (!all.length) return out + emptyLibrary();
      const { albums, artists, genres, folders } = index();
      if (sub === 'songs') {
        const ids = sortIds(all.map(s => s.id), S.settings.songSort, S.settings.songDir);
        const sorts = [['title', 'Name'], ['artist', 'Artist'], ['album', 'Album'], ['added', 'Date added'], ['duration', 'Duration'], ['plays', 'Most played'], ['file', 'File name']];
        out += `<div class="toolbar"><button class="btn sm primary" data-act="play-ctx" data-ctx="lib" data-i="0">${ic('play')} ${t('Play')}</button>
          <button class="btn sm" data-act="shuffle-ctx" data-ctx="lib">${ic('shuffle')} ${t('Shuffle')}</button><span class="grow"></span>
          <select class="sel" data-act="sort" aria-label="Sort by">${sorts.map(([k, l]) => `<option value="${k}"${k === S.settings.songSort ? ' selected' : ''}>${l}</option>`).join('')}</select>
          <button class="ibtn" data-act="sort-dir" aria-label="Reverse order" title="Reverse order">${ic('sort')}</button>
          <button class="ibtn" data-act="select-mode" aria-label="Select songs" title="Select">${ic('select')}</button></div>
          <p class="muted" style="margin:0 8px 8px;font-size:13px">${ids.length} songs · ${fmtLong(totalDur(ids))}</p>`;
        out += songList(ids, 'lib', { label: 'All songs' });
      } else if (sub === 'albums') {
        const list = [...albums].sort((a, b) => a[0].localeCompare(b[0]));
        out += `<div class="grid">${list.map(([k, ids]) => collCard('album:' + enc(k), ids, k, (S.songs.get(ids[0]).albumArtist || S.songs.get(ids[0]).artist || '') + ` · ${ids.length}`)).join('')}</div>`;
      } else if (sub === 'artists') {
        const list = [...artists].sort((a, b) => a[0].localeCompare(b[0]));
        out += `<div class="grid">${list.map(([k, ids]) => collCard('artist:' + enc(k), ids, k, `${ids.length} song${ids.length === 1 ? '' : 's'}`, true)).join('')}</div>`;
      } else if (sub === 'genres') {
        const list = [...genres].sort((a, b) => b[1].length - a[1].length);
        out += `<div class="grid">${list.map(([k, ids]) => `<button class="card" data-open="genre:${enc(k)}"><span class="art md" style="${phStyle(k)}"><span class="ph" style="font-size:22px">${esc(k)}</span></span><b>${esc(k)}</b><small>${ids.length} songs</small></button>`).join('')}</div>`;
      } else if (sub === 'folders') {
        const list = [...folders].sort((a, b) => a[0].localeCompare(b[0]));
        out += `<div class="toolbar"><span class="grow muted" style="font-size:13px">${S.dirs.length ? `${S.dirs.length} linked folder${S.dirs.length === 1 ? '' : 's'}` : 'Folders come from the files you added'}</span>
          ${S.dirs.length ? `<button class="btn sm" data-act="rescan">${ic('refresh')} Rescan</button>` : ''}</div>`;
        out += list.map(([k, ids]) => `<button class="lcard" data-open="folder:${enc(k)}"><span class="art sm" style="${phStyle(k)}">${ic('folder')}</span><span class="lt"><b>${esc(k.split('/').pop() || k)}</b><small>${esc(k)} · ${ids.length} songs</small></span>${ic('chev')}</button>`).join('');
      }
      return out;
    },

    album(name) { name = dec(name); const ids = index().albums.get(name) || []; const s = S.songs.get(ids[0]); return detail('Album', name, ids, 'album:' + name, s ? [s.albumArtist || s.artist, s.year].filter(Boolean).join(' · ') : '', { numbered: true, trackNo: true, noAlbum: true, noArt: false }); },
    artist(name) {
      name = dec(name); const ids = sortIds(index().artists.get(name) || [], 'album');
      const albums = [...new Set(ids.map(id => S.songs.get(id).album).filter(Boolean))];
      let extra = albums.length > 1 ? section('Albums', cardsRail(albums.map(a => collCard('album:' + enc(a), index().albums.get(a) || [], a, '')))) : '';
      return detail('Artist', name, ids, 'artist:' + name, `${albums.length} album${albums.length === 1 ? '' : 's'}`, { round: true }, extra);
    },
    genre(name) { name = dec(name); return detail('Genre', name, sortIds(index().genres.get(name) || [], 'artist'), 'genre:' + name, ''); },
    folder(name) { name = dec(name); return detail('Folder', name.split('/').pop() || name, sortIds(index().folders.get(name) || [], 'file'), 'folder:' + name, name); },
    mix(key) { key = dec(key); const m = mixes().find(x => x.key === key); if (!m) return '<p class="muted">Mix not found.</p>'; return detail('Mix', m.name, m.ids, 'mix:' + key, m.desc); },
    smart(key) { const sm = SMART[key]; if (!sm) return ''; return detail('Playlist', t(sm.name), sm.ids(), 'smart:' + key, key === 'history' ? 'Everything you played, newest first' : 'Updates automatically', { icon: sm.icon }); },
    playlist(id) {
      const p = S.playlists.find(x => x.id === id); if (!p) return '<p class="muted">Playlist not found.</p>';
      const ids = plIds(p);
      return detail(p.smart ? 'Smart playlist' : 'Playlist', p.name, ids, 'pl:' + id, p.smart ? 'Updates automatically from its rules' : '', { grip: !p.smart, pl: p });
    },

    playlists() {
      let out = `<div class="page-head"><h1>${t('Playlists')}</h1><button class="btn sm primary" data-act="new-pl">${ic('plus')} ${t('New playlist')}</button>
        <button class="btn sm" data-act="new-smart">${ic('sparkle')} Smart</button><button class="btn sm ghost" data-act="import-pl">${ic('upload')} Import</button></div>`;
      out += section('Smart playlists', `<div class="grid">${Object.entries(SMART).map(([k, sm]) => { const ids = sm.ids(); return `<button class="card" data-open="smart:${k}"><span class="art md" style="${phStyle(sm.name)}"><span class="ph">${ic(sm.icon)}</span></span><b>${esc(t(sm.name))}</b><small>${ids.length} songs</small></button>`; }).join('')}</div>`);
      const mine = S.playlists.slice().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
      out += section('My playlists', mine.length ? `<div class="grid">${mine.map(p => { const ids = plIds(p); return `<button class="card" data-open="playlist:${p.id}">${p.cover ? `<span class="art md"><img src="${plCover(p)}" alt=""></span>` : collArt(ids, 'md', p.name)}<b>${esc(p.name)}</b><small>${p.smart ? 'Smart · ' : ''}${ids.length} songs</small></button>`; }).join('')}</div>` : `<p class="muted">No playlists yet. Create one, or select songs in the library and add them.</p>`);
      if (S.muziLists.length) out += section('Saved Muzi lists', S.muziLists.map(m => `<button class="lcard" data-act="open-muzi-list" data-id="${m.id}"><span class="art sm" style="${phStyle(m.name)}">${ic('muzi')}</span><span class="lt"><b>${esc(m.name)}</b><small>${m.items.length} songs · ${m.items.reduce((a, x) => a + x.times, 0)} plays</small></span>${ic('chev')}</button>`).join(''));
      if (S.playlists.length) out += `<div class="btn-row" style="margin-top:20px"><button class="btn sm ghost" data-act="export-all-pl">${ic('download')} Export all playlists</button></div>`;
      return out;
    },

    search(q) {
      q = (q || '').trim().toLowerCase();
      if (!q) return `<p class="muted">Type to search.</p>`;
      const terms = q.split(/\s+/);
      const hit = s => { const hay = `${s.title} ${s.artist} ${s.album} ${s.genre} ${s.fileName}`.toLowerCase(); return terms.every(x => hay.includes(x)); };
      const songs = visibleSongs().filter(hit);
      songs.sort((a, b) => (b.title.toLowerCase().startsWith(q) ? 1 : 0) - (a.title.toLowerCase().startsWith(q) ? 1 : 0) || (b.playCount || 0) - (a.playCount || 0));
      const { albums, artists } = index();
      const al = [...albums].filter(([k]) => k.toLowerCase().includes(q)).slice(0, 12);
      const ar = [...artists].filter(([k]) => k.toLowerCase().includes(q)).slice(0, 12);
      const pls = S.playlists.filter(p => p.name.toLowerCase().includes(q));
      let out = `<div class="page-head"><h1>Results for “${esc(q)}”</h1></div>`;
      if (!songs.length && !al.length && !ar.length && !pls.length) return out + `<p class="muted">Nothing found.</p>`;
      if (ar.length) out += section('Artists', cardsRail(ar.map(([k, ids]) => collCard('artist:' + enc(k), ids, k, `${ids.length} songs`, true))));
      if (al.length) out += section('Albums', cardsRail(al.map(([k, ids]) => collCard('album:' + enc(k), ids, k, S.songs.get(ids[0]).artist || ''))));
      if (pls.length) out += section('Playlists', pls.map(p => `<button class="lcard" data-open="playlist:${p.id}">${collArt(plIds(p), 'sm', p.name)}<span class="lt"><b>${esc(p.name)}</b><small>${plIds(p).length} songs</small></span></button>`).join(''));
      if (songs.length) out += section('Songs', songList(songs.map(s => s.id), 'search', { label: 'Search' }));
      return out;
    },

    eq() { return EqView.html(); },
    settings() { return SettingsView.html(); },
    duplicates() { return Tools.duplicatesView(); },
  };

  function plCover(p) { if (!p.cover) return null; if (!p._cu) p._cu = URL.createObjectURL(p.cover); return p._cu; }

  function detail(kind, title, ids, ctx, sub, opts = {}, extra = '') {
    const p = opts.pl;
    const art = p && p.cover ? `<span class="art"><img src="${plCover(p)}" alt=""></span>` : opts.icon ? `<span class="art" style="${phStyle(title)}"><span class="ph">${ic(opts.icon)}</span></span>` : collArt(ids, opts.round ? 'round-art' : '', title);
    S.ctxLabels[ctx] = `${kind} · ${title}`;
    return `<div class="page-head" style="margin-bottom:6px">${backBtn()}</div>
      <div class="hero">${art}<div class="ht"><div class="kind">${esc(kind)}</div><h1>${esc(title)}</h1>
      <div class="muted">${[sub, `${ids.length} song${ids.length === 1 ? '' : 's'}`, fmtLong(totalDur(ids))].filter(Boolean).map(esc).join(' · ')}</div>
      <div class="btn-row">
        <button class="btn primary" data-act="play-ctx" data-ctx="${esc(ctx)}" data-i="0"${ids.length ? '' : ' disabled'}>${ic('play')} ${t('Play')}</button>
        <button class="btn" data-act="shuffle-ctx" data-ctx="${esc(ctx)}">${ic('shuffle')} ${t('Shuffle')}</button>
        <button class="btn" data-act="ctx-to-muzi" data-ctx="${esc(ctx)}" title="Send these songs to Muzi">${ic('muzi')} Muzi</button>
        ${p ? `<button class="ibtn" data-act="pl-menu" data-id="${p.id}" aria-label="Playlist options">${ic('more')}</button>` : ''}
        ${ctx === 'smart:history' && ids.length ? `<button class="btn ghost" data-act="clear-history">Clear</button>` : ''}
      </div></div></div>${extra}
      ${ids.length && !opts.grip ? `<div class="toolbar"><span class="grow"></span><button class="ibtn" data-act="select-mode" aria-label="Select songs">${ic('select')}</button></div>` : ''}
      ${songList(ids, ctx, { ...opts, label: `${kind} · ${title}`, empty: p ? 'This playlist is empty. Add songs from the library with the ⋮ menu or by selecting several.' : undefined })}`;
  }

  /* ---------- selection ---------- */
  function renderSelbar() {
    const bar = $('#selbar');
    if (!S.sel) { bar.hidden = true; return; }
    bar.hidden = false;
    bar.innerHTML = `<b>${S.sel.size} selected</b>
      <button class="btn sm" data-act="sel-play">${ic('play')} Play</button>
      <button class="btn sm" data-act="sel-queue">${ic('queue')} Queue</button>
      <button class="btn sm" data-act="sel-pl">${ic('plus')} Playlist</button>
      <button class="btn sm" data-act="sel-muzi">${ic('muzi')} Muzi</button>
      <button class="btn sm" data-act="sel-fav">${ic('heart')} Like</button>
      <button class="btn sm" data-act="sel-all">All</button>
      <button class="btn sm danger" data-act="sel-del">${ic('trash')}</button>
      <button class="ibtn" data-act="sel-done" aria-label="Done">${ic('close')}</button>`;
  }
  function selIds() { const order = Object.values(S.lists).flat(); const seen = new Set(); return order.filter(id => S.sel.has(id) && !seen.has(id) && seen.add(id)); }
  function toggleSel(row) { const id = row.dataset.id; if (S.sel.has(id)) S.sel.delete(id); else S.sel.add(id); row.classList.toggle('sel', S.sel.has(id)); renderSelbar(); }
  function enterSelect(firstId) { S.sel = new Set(firstId ? [firstId] : []); softRefresh(); }

  /* ---------- playing ---------- */
  function playCtx(ctx, i = 0, shuffle = false) {
    const ids = S.lists[ctx] || ctxIds(ctx); if (!ids || !ids.length) return;
    S.from = S.ctxLabels[ctx] || 'Library';
    if (shuffle) { Engine.setShuffle(true); i = Math.floor(Math.random() * ids.length); }
    Engine.setQueue(ids, i);
  }
  function ctxIds(ctx) {
    const [k, ...r] = ctx.split(':'); const a = r.join(':');
    if (k === 'smart') return SMART[a]?.ids();
    if (k === 'pl') { const p = S.playlists.find(x => x.id === a); return p ? plIds(p) : []; }
    if (k === 'album') return index().albums.get(a); if (k === 'artist') return index().artists.get(a);
    if (k === 'genre') return index().genres.get(a); if (k === 'folder') return index().folders.get(a);
    if (k === 'mix') return mixes().find(m => m.key === a)?.ids;
    if (k === 'lib') return sortIds(visibleSongs().map(s => s.id), S.settings.songSort, S.settings.songDir);
    return null;
  }
  function toggleFav(id) {
    const s = S.songs.get(id); if (!s) return;
    s.fav = !s.fav; s.favAt = Date.now(); saveSong(s);
    $$(`[data-act="fav"][data-id="${id}"]`).forEach(b => { b.classList.toggle('fav', s.fav); b.innerHTML = ic(s.fav ? 'heart-fill' : 'heart'); });
    if (Engine.current()?.id === id) updateFavBtns();
    toast(s.fav ? 'Added to Favourites' : 'Removed from Favourites', 1400);
  }

  /* ---------- playlists ---------- */
  async function addToPlaylistSheet(ids) {
    if (!ids.length) return;
    const mine = S.playlists.filter(p => !p.smart);
    const sh = openSheet(`${sheetHead(`Add ${ids.length} song${ids.length === 1 ? '' : 's'} to…`)}<div class="menu">
      <button data-act="pl-new-add">${ic('plus')} New playlist</button>
      ${mine.map(p => `<button data-pl="${p.id}">${collArt(plIds(p), 'sm', p.name)}<span><b>${esc(p.name)}</b><br><small class="muted">${p.ids.length} songs</small></span></button>`).join('')}</div>`);
    sh.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.act === 'pl-new-add') { const name = await prompt2('New playlist', '', 'Playlist name'); if (name) { const p = await createPlaylist(name, ids); toast(`Created “${p.name}”`); } return; }
      if (b.dataset.pl) { const p = S.playlists.find(x => x.id === b.dataset.pl); const add = ids.filter(id => !p.ids.includes(id)); p.ids.push(...add); await savePlaylist(p); closeSheet(); toast(`Added ${add.length} to “${p.name}”` + (add.length < ids.length ? ' (duplicates skipped)' : '')); if (S.view.name === 'playlist') softRefresh(); }
    };
  }
  async function createPlaylist(name, ids = [], smart = null) {
    const p = { id: uid(), name, ids: ids.slice(), cover: null, smart, createdAt: Date.now(), updatedAt: Date.now() };
    S.playlists.push(p); await savePlaylist(p); if (S.view.name === 'playlists') softRefresh(); return p;
  }
  function playlistMenu(p) {
    const sh = openSheet(`${sheetHead(p.name)}<div class="menu">
      <button data-a="rename">${ic('edit')} Rename</button>
      ${p.smart ? `<button data-a="rules">${ic('sparkle')} Edit rules</button>` : `<button data-a="cover">${ic('upload')} Set cover image</button>${p.cover ? `<button data-a="uncover">${ic('close')} Remove cover</button>` : ''}`}
      <button data-a="m3u">${ic('download')} Export as M3U</button>
      <button data-a="json">${ic('download')} Export as JSON</button>
      <button data-a="del" class="danger">${ic('trash')} Delete playlist</button></div>`);
    sh.onclick = async e => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      if (a === 'rename') { const n = await prompt2('Rename playlist', p.name); if (n) { p.name = n; await savePlaylist(p); softRefresh(); } }
      if (a === 'rules') { closeSheet(); setTimeout(() => Tools.smartBuilder(p), 50); }
      if (a === 'cover') { closeSheet(); pickImage(async blob => { p.cover = blob; p._cu = null; await savePlaylist(p); softRefresh(); }); }
      if (a === 'uncover') { p.cover = null; p._cu = null; await savePlaylist(p); closeSheet(); softRefresh(); }
      if (a === 'm3u') { closeSheet(); Tools.exportM3U(p); }
      if (a === 'json') { closeSheet(); Tools.exportPlaylists([p]); }
      if (a === 'del') { if (await confirm2('Delete playlist?', `“${esc(p.name)}” will be deleted. Songs stay in your library.`, 'Delete', true)) { S.playlists = S.playlists.filter(x => x !== p); await DB.del('playlists', p.id); back(); } }
    };
  }
  let imgCb = null;
  function pickImage(cb) { imgCb = cb; $('#imgInput').value = ''; $('#imgInput').click(); }
  $('#imgInput').addEventListener('change', async e => { const f = e.target.files[0]; if (f && imgCb) { imgCb(await shrinkImage(f, 800)); imgCb = null; } });
  async function shrinkImage(file, max) {
    try {
      const bmp = await createImageBitmap(file); const sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
      return await new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
    } catch (e) { return file; }
  }

  /* ---------- song menu ---------- */
  function songMenu(id, ctx, i) {
    const s = S.songs.get(id); if (!s) return;
    const isPl = ctx && ctx.startsWith('pl:') && !S.playlists.find(p => p.id === ctx.slice(3))?.smart;
    const sh = openSheet(`<div class="menu-song">${artHtml(s, 'sm')}<div style="min-width:0"><b>${esc(s.title)}</b><span class="muted">${esc([s.artist, s.album].filter(Boolean).join(' · '))}</span></div></div>
      <div class="menu">
        <button data-a="next">${ic('next')} Play next</button>
        <button data-a="queue">${ic('queue')} Add to queue</button>
        <button data-a="muzi">${ic('muzi')} Add to Muzi</button>
        <button data-a="pl">${ic('plus')} Add to playlist</button>
        ${isPl ? `<button data-a="unpl">${ic('minus')} Remove from this playlist</button>` : ''}
        ${s.album ? `<button data-a="album">${ic('disc')} Go to album</button>` : ''}
        ${s.artist ? `<button data-a="artist">${ic('user')} Go to artist</button>` : ''}
        <button data-a="tags">${ic('edit')} Edit info & artwork</button>
        <button data-a="rename">${ic('tag')} Rename file</button>
        <button data-a="trim">${ic('scissors')} Trim audio</button>
        <button data-a="share">${ic('share')} Share</button>
        <button data-a="info">${ic('music')} Song details</button>
        <button data-a="del" class="danger">${ic('trash')} Delete</button>
      </div>`);
    sh.onclick = async e => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      if (a === 'next') { Engine.playNext([id]); closeSheet(); toast('Plays next'); }
      if (a === 'queue') { Engine.addToQueue([id]); closeSheet(); toast('Added to queue'); }
      if (a === 'muzi') { closeSheet(); Muzi.add([id]); }
      if (a === 'pl') addToPlaylistSheet([id]);
      if (a === 'unpl') { const p = S.playlists.find(x => x.id === ctx.slice(3)); p.ids.splice(+i, 1); await savePlaylist(p); closeSheet(); softRefresh(); }
      if (a === 'album') { closeSheet(); setTimeout(() => go('album', enc(s.album)), 30); }
      if (a === 'artist') { closeSheet(); setTimeout(() => go('artist', enc(splitArtists(s.artist)[0])), 30); }
      if (a === 'tags') Tools.tagEditor(s);
      if (a === 'rename') Tools.rename(s);
      if (a === 'trim') Tools.trimmer(s);
      if (a === 'share') { closeSheet(); shareSong(s); }
      if (a === 'info') Tools.info(s);
      if (a === 'del') Tools.deleteSongs([id]);
    };
  }
  async function shareSong(s) {
    const text = `🎵 ${s.title}${s.artist ? ' by ' + s.artist : ''}`;
    if (NATIVE) { if (s.src === 'native') NATIVE.shareMedia(String(s.nativeId), text); else NATIVE.share(text); return; }
    try {
      const f = await getFile(s);
      if (f && navigator.canShare && navigator.canShare({ files: [new File([f], s.fileName, { type: f.type || 'audio/mpeg' })] })) {
        await navigator.share({ title: s.title, text, files: [new File([f], s.fileName, { type: f.type || 'audio/mpeg' })] }); return;
      }
      if (navigator.share) { await navigator.share({ title: s.title, text }); return; }
    } catch (e) { if (e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(text); toast('Song name copied to clipboard'); } catch (e) { toast(text); }
  }

  /* ---------- player UI ---------- */
  let npOpen = false, seeking = false;
  function openNP() { if (npOpen || !Engine.current()) return; npOpen = true; $('#np').hidden = false; pushOverlay('np', () => { npOpen = false; $('#np').hidden = true; }); updateTrackUI(); Lyrics.refresh(); }
  function setPlayIcons() {
    const p = Engine.st.playing;
    ['#miniPlay', '#npPlay'].forEach(sel => { const b = $(sel); b.innerHTML = ic(p ? 'pause' : 'play'); b.setAttribute('aria-label', p ? 'Pause' : 'Play'); });
    $('#np').classList.toggle('playing', p);
    $$('.continue .ibtn.play').forEach(b => b.innerHTML = ic(p ? 'pause' : 'play'));
    $$('.row.playing').forEach(r => r.classList.toggle('paused', !p));
    $('#muziBtn').classList.toggle('live', !!Engine.st.muzi && p);
    Car.update();
  }
  function updateFavBtns() {
    const s = Engine.current() && S.songs.get(Engine.current().id);
    ['#miniFav', '#npFav'].forEach(sel => { const b = $(sel); b.classList.toggle('fav', !!s?.fav); b.innerHTML = ic(s?.fav ? 'heart-fill' : 'heart'); });
  }
  let lastArtId = null;
  function updateTrackUI() {
    const item = Engine.current(); const s = item && S.songs.get(item.id);
    $('#mini').hidden = !s;
    if (!s) return;
    $('#miniTitle').textContent = s.title; $('#miniSub').textContent = s.artist || 'Unknown artist';
    $('#miniArt').outerHTML = artHtml(s, 'sm').replace('<span class="art sm"', '<span class="art sm" id="miniArt"');
    $('#npTitle').textContent = s.title; $('#npArtist').textContent = s.artist || 'Unknown artist'; $('#npAlbum').textContent = [s.album, s.year].filter(Boolean).join(' · ');
    $('#npFrom').textContent = Engine.st.muzi ? 'Muzi · ' + (Engine.st.muzi.name || 'Your list') : S.from;
    if (lastArtId !== s.id) {
      lastArtId = s.id;
      $('#npArt').outerHTML = artHtml(s, 'xl').replace('<span class="art xl"', '<span class="art xl" id="npArt"');
      const u = artUrl(s);
      $('#npBg').style.backgroundImage = u ? `url("${u}")` : 'none';
      if (u) dominant(u).then(c => { if (c) $('#np').style.setProperty('--np-c', c); });
      else { const h = hue(s.album || s.title); $('#np').style.setProperty('--np-c', `hsl(${h} 70% 50%)`); $('#npBg').style.background = `linear-gradient(135deg,hsl(${h} 65% 45%),hsl(${(h + 50) % 360} 70% 25%))`; }
      if (u) $('#npBg').style.background = '';
      if (u) $('#npBg').style.backgroundImage = `url("${u}")`;
      $('#npBg').style.backgroundSize = 'cover';
      document.title = `${s.title} · Musiz Musi`;
    }
    // Muzi indicator
    const times = item.times || 1, rep = Engine.st.rep;
    const showMuzi = times > 1 || Engine.st.muzi;
    $('#miniMuzi').hidden = !showMuzi; $('#npMuzi').hidden = !showMuzi;
    if (showMuzi) {
      $('#miniMuzi').textContent = `${rep}/${times}`;
      const pos = Engine.st.index + 1, total = Engine.st.queue.length;
      $('#npMuzi').innerHTML = `${ic('muzi')}<span>${Engine.st.muzi ? `Muzi · song ${pos} of ${total} · ` : ''}play ${rep} of ${times}</span><span class="dots">${Array.from({ length: Math.min(times, 12) }, (_, k) => `<i class="${k + 1 < rep ? 'done' : k + 1 === rep ? 'now' : ''}"></i>`).join('')}</span>`;
    }
    updateFavBtns(); setPlayIcons(); markPlaying(); Queue.renderIfOpen(); Muzi.syncLive(); Car.update();
    $('#btnShuffle').classList.toggle('on', Engine.st.shuffle);
    const r = Engine.st.repeat; const rb = $('#btnRepeat'); rb.classList.toggle('on', r !== 'off'); rb.innerHTML = ic(r === 'one' ? 'repeat1' : 'repeat');
    rb.setAttribute('aria-label', r === 'off' ? 'Repeat off' : r === 'all' ? 'Repeat all' : 'Repeat one');
  }
  function dominant(url) {
    return new Promise(res => {
      const img = new Image(); img.onload = () => {
        try {
          const c = document.createElement('canvas'); c.width = c.height = 24; const g = c.getContext('2d'); g.drawImage(img, 0, 0, 24, 24);
          const d = g.getImageData(0, 0, 24, 24).data; let r = 0, gg = 0, b = 0, n = 0;
          for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); const w = (mx - mn) / 255 + 0.08; r += d[i] * w; gg += d[i + 1] * w; b += d[i + 2] * w; n += w; }
          res(`rgb(${Math.round(r / n)},${Math.round(gg / n)},${Math.round(b / n)})`);
        } catch (e) { res(null); }
      }; img.onerror = () => res(null); img.src = url;
    });
  }

  /* progress loop */
  let countTok = null;
  let lastUi = 0;
  function loop(now) {
    requestAnimationFrame(loop);
    const vidOn = $('#np').classList.contains('is-video');
    if (npOpen && !vidOn && S.settings.viz !== 'off' && Engine.st.playing) Viz.draw(); else if (npOpen && !vidOn) Viz.idle();
    if (now - lastUi < (seeking ? 16 : 200)) return; // progress bar and times: 5 updates a second is plenty
    lastUi = now || 0;
    const el = Engine.el(), cur = Engine.current();
    if (cur) {
      const d = el.duration, ct = el.currentTime;
      const pct = isFinite(d) && d ? ct / d : 0;
      $('#miniBar').style.width = (pct * 100) + '%';
      if (npOpen && !seeking) { const sk = $('#seek'); sk.value = Math.round(pct * 1000); sk.style.setProperty('--p', pct * 100 + '%'); $('#tCur').textContent = fmt(ct); $('#tDur').textContent = fmt(d); }
      // play counting: a play counts after 30 s (or half the song)
      const tok = cur.id + '#' + Engine.st.index + '#' + Engine.st.rep;
      if (!countTok || countTok.key !== tok) countTok = { key: tok, done: false, id: cur.id };
      if (!countTok.done && Engine.st.playing && isFinite(d) && ct >= Math.min(30, d * 0.5)) {
        countTok.done = true; const s = S.songs.get(cur.id);
        if (s) { s.playCount = (s.playCount || 0) + 1; s.lastPlayed = Date.now(); saveSong(s, 1500); S.history.push({ id: s.id, t: Date.now() }); saveHistory(); }
      }
      if (npOpen) Lyrics.tick(ct);
      Car.tick(pct);
    }
  }

  /* sleep timer */
  let sleepIv = null;
  function sleepSheet() {
    const sl = Engine.st.sleep;
    const active = sl.until || sl.endOfTrack;
    const sh = openSheet(`${sheetHead('Sleep timer')}<p class="muted" style="margin-top:-6px">Music fades out gently and stops.</p>
      <div class="opt-grid">${[5, 10, 15, 20, 30, 45, 60, 90, 120].map(m => `<button class="chip" data-m="${m}">${m < 60 ? m + ' min' : m / 60 + ' hr'}</button>`).join('')}
      <button class="chip" data-m="eot">End of song</button></div>
      <div class="field" style="margin-top:14px"><span>Custom (minutes)</span><div style="display:flex;gap:8px"><input class="input" id="slCustom" type="number" min="1" max="600" placeholder="e.g. 25"><button class="btn" id="slSet">Set</button></div></div>
      ${active ? `<div class="sheet-actions"><button class="btn danger" data-m="off">Turn off timer</button></div>` : ''}`);
    const set = m => {
      if (m === 'off') { Engine.setSleep(0); toast('Sleep timer off'); }
      else if (m === 'eot') { Engine.setSleep(0, true); toast('Stops after this song'); }
      else { Engine.setSleep(+m); toast(`Music stops in ${m} min`); }
      closeSheet(); sleepLabel();
    };
    sh.onclick = e => { const b = e.target.closest('[data-m]'); if (b) set(b.dataset.m); };
    $('#slSet', sh).onclick = () => { const v = parseInt($('#slCustom', sh).value); if (v > 0) set(v); };
  }
  function sleepLabel() {
    clearInterval(sleepIv);
    const upd = () => {
      const sl = Engine.st.sleep; const lab = $('#sleepLabel'); const tb = $('#tSleep');
      if (sl.until) { const s = Math.max(0, (sl.until - Date.now()) / 1000); lab.textContent = fmt(s); tb.classList.add('on'); }
      else if (sl.endOfTrack) { lab.textContent = 'End'; tb.classList.add('on'); }
      else { lab.textContent = 'Sleep'; tb.classList.remove('on'); clearInterval(sleepIv); }
    };
    upd(); sleepIv = setInterval(upd, 1000);
  }
  function speedSheet() {
    const cur = Engine.st.speed;
    const sh = openSheet(`${sheetHead('Playback speed')}<div style="text-align:center;font-size:34px;font-weight:800;margin:4px 0 6px" id="spv">${cur.toFixed(2).replace(/\.?0+$/, '')}x</div>
      <input type="range" id="spr" min="0.5" max="3" step="0.05" value="${cur}">
      <div class="opt-grid" style="margin-top:12px">${[0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3].map(v => `<button class="chip${v === cur ? ' on' : ''}" data-v="${v}">${v}x</button>`).join('')}</div>
      <div class="set" style="padding:14px 0 0;border:0"><div class="st"><b>Keep pitch</b><small>Voices don't sound chipmunk-like at higher speeds</small></div><label class="switch"><input type="checkbox" id="spp"${Engine.st.keepPitch ? ' checked' : ''}><i></i></label></div>`);
    const apply = v => { v = Math.round(v * 100) / 100; Engine.setSpeed(v); S.settings.speed = v; saveSettings(); $('#spv', sh).textContent = v + 'x'; $('#spr', sh).value = v; setRange($('#spr', sh)); $$('[data-v]', sh).forEach(b => b.classList.toggle('on', +b.dataset.v === v)); $('#speedLabel').textContent = v + 'x'; $('#tSpeed').classList.toggle('on', v !== 1); };
    const r = $('#spr', sh); setRange(r); r.oninput = () => apply(+r.value);
    sh.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b) apply(+b.dataset.v); });
    $('#spp', sh).onchange = e => { Engine.setKeepPitch(e.target.checked); S.settings.keepPitch = e.target.checked; saveSettings(); };
  }
  function setRange(r) { const min = +r.min || 0, max = +r.max || 100; r.style.setProperty('--p', ((r.value - min) / (max - min) * 100) + '%'); }
  document.addEventListener('input', e => { if (e.target.type === 'range') setRange(e.target); });

  function npMore() {
    const item = Engine.current(); const s = item && S.songs.get(item.id); if (!s) return;
    const sh = openSheet(`${sheetHead('More options')}<div class="menu">
      <button data-a="car">${ic('car')} Car mode</button>
      <button data-a="viz">${ic('wave')} Visualizer: <b>${S.settings.viz}</b></button>
      <button data-a="layout">${ic('disc')} Player layout: <b>${S.settings.layout}</b></button>
      <button data-a="muzi">${ic('muzi')} Add to Muzi</button>
      <button data-a="times">${ic('repeat1')} Repeat this song… (set count)</button>
      ${s.album ? `<button data-a="album">${ic('disc')} Go to album</button>` : ''}
      ${s.artist ? `<button data-a="artist">${ic('user')} Go to artist</button>` : ''}
      <button data-a="tags">${ic('edit')} Edit info & artwork</button>
      <button data-a="eq">${ic('eq')} Equalizer</button>
      <button data-a="info">${ic('music')} Song details</button></div>`);
    sh.onclick = async e => {
      const a = e.target.closest('button')?.dataset.a; if (!a) return;
      if (a === 'car') { closeSheet(); setTimeout(() => Car.open(), 60); }
      if (a === 'viz') { const m = ['bars', 'wave', 'glow', 'off']; S.settings.viz = m[(m.indexOf(S.settings.viz) + 1) % m.length]; saveSettings(); e.target.closest('button').querySelector('b').textContent = S.settings.viz; }
      if (a === 'layout') { const m = ['cover', 'vinyl', 'minimal']; S.settings.layout = m[(m.indexOf(S.settings.layout) + 1) % m.length]; saveSettings(); applyTheme(); e.target.closest('button').querySelector('b').textContent = S.settings.layout; }
      if (a === 'muzi') { closeSheet(); Muzi.add([s.id]); }
      if (a === 'times') { const v = await prompt2('How many times should this song play?', String(item.times || 1)); const n = parseInt(v); if (n > 0) { Engine.setTimes(Engine.st.index, n); toast(`This song will play ${n}×`); } }
      if (a === 'album') { closeSheet(); popOverlay('np'); setTimeout(() => go('album', enc(s.album)), 80); }
      if (a === 'artist') { closeSheet(); popOverlay('np'); setTimeout(() => go('artist', enc(splitArtists(s.artist)[0])), 80); }
      if (a === 'tags') Tools.tagEditor(s);
      if (a === 'eq') { closeSheet(); popOverlay('np'); setTimeout(() => go('eq'), 80); }
      if (a === 'info') Tools.info(s);
    };
  }

  /* ---------- visualizer ---------- */
  const Viz = (() => {
    const cv = $('#viz'); const g = cv.getContext('2d'); let data = null, wave = null, smooth = null;
    function size() { const r = cv.getBoundingClientRect(); const dpr = Math.min(2, devicePixelRatio || 1); const w = Math.round(r.width * dpr), h = Math.round(r.height * dpr); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } return [w, h, dpr]; }
    function idle() { if (cv._idle) return; g.clearRect(0, 0, cv.width, cv.height); cv._idle = true; }
    function draw() {
      const an = Engine.analyser(); if (!an) return idle();
      cv._idle = false;
      const [w, h, dpr] = size(); g.clearRect(0, 0, w, h);
      if (!data || data.length !== an.frequencyBinCount) { data = new Uint8Array(an.frequencyBinCount); wave = new Uint8Array(an.fftSize); smooth = new Float32Array(96); }
      const cx = w / 2, cy = h / 2, half = (w / 1.28) / 2; const round = S.settings.layout === 'vinyl';
      const col = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(); const col2 = getComputedStyle(document.documentElement).getPropertyValue('--accent-2').trim();
      if (S.settings.viz === 'bars') {
        an.getByteFrequencyData(data);
        const N = 96; const grad = g.createLinearGradient(0, 0, w, h); grad.addColorStop(0, col); grad.addColorStop(1, col2);
        g.strokeStyle = grad; g.lineCap = 'round'; g.lineWidth = Math.max(2, w / 190);
        for (let i = 0; i < N; i++) {
          const m = Math.min(i, N - i) / (N / 2); const k = Math.floor(Math.pow(m, 1.6) * data.length * 0.7); const v = data[k] / 255;
          smooth[i] = smooth[i] * 0.6 + v * 0.4;
          const a = (i / N) * Math.PI * 2 - Math.PI / 2; const cos = Math.cos(a), sin = Math.sin(a);
          const r0 = round ? half + 4 * dpr : half / Math.max(Math.abs(cos), Math.abs(sin)) + 4 * dpr;
          const len = 3 * dpr + smooth[i] * (w * 0.1);
          g.globalAlpha = 0.45 + smooth[i] * 0.55;
          g.beginPath(); g.moveTo(cx + cos * r0, cy + sin * r0); g.lineTo(cx + cos * (r0 + len), cy + sin * (r0 + len)); g.stroke();
        }
        g.globalAlpha = 1;
      } else if (S.settings.viz === 'wave') {
        an.getByteTimeDomainData(wave);
        g.lineWidth = 2.5 * dpr; g.strokeStyle = col2; g.shadowColor = col; g.shadowBlur = 14 * dpr;
        g.beginPath(); const N = 180;
        for (let i = 0; i <= N; i++) {
          const v = (wave[Math.floor(i / N * (wave.length - 1))] - 128) / 128; const a = (i / N) * Math.PI * 2 - Math.PI / 2;
          const cos = Math.cos(a), sin = Math.sin(a); const r0 = (round ? half : half / Math.max(Math.abs(cos), Math.abs(sin))) + 10 * dpr + v * w * 0.06;
          const x = cx + cos * r0, y = cy + sin * r0; i ? g.lineTo(x, y) : g.moveTo(x, y);
        }
        g.closePath(); g.stroke(); g.shadowBlur = 0;
      } else if (S.settings.viz === 'glow') {
        an.getByteFrequencyData(data); let bass = 0; for (let i = 0; i < 12; i++) bass += data[i]; bass /= 12 * 255;
        const r = half * (1.02 + bass * 0.3);
        const gr = g.createRadialGradient(cx, cy, half * 0.6, cx, cy, r * 1.25); gr.addColorStop(0, col2); gr.addColorStop(1, 'transparent');
        g.globalAlpha = 0.25 + bass * 0.6; g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, r * 1.25, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      }
    }
    return { draw, idle };
  })();

  /* ---------- lyrics ---------- */
  const Lyrics = (() => {
    let open = false, lines = null, cur = -1, forId = null; const tried = new Set();
    const el = () => $('#lyrics');
    function parse(text) {
      if (!text) return null;
      const out = []; let synced = false;
      for (const raw of text.split(/\r?\n/)) {
        const tags = [...raw.matchAll(/\[(\d{1,2}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g)];
        const txt = raw.replace(/\[[^\]]*\]/g, '').trim();
        if (tags.length) { synced = true; tags.forEach(m => out.push({ t: +m[1] * 60 + parseFloat(m[2].replace(':', '.')), text: txt || '♪' })); }
        else if (!/^\[[a-z]+:/i.test(raw)) out.push({ t: null, text: raw.trim() });
      }
      if (synced) return { synced: true, lines: out.filter(l => l.t !== null).sort((a, b) => a.t - b.t) };
      return { synced: false, lines: out };
    }
    async function fetchOnline(s, manual) {
      if (!navigator.onLine) { if (manual) toast('You are offline'); return false; }
      const q = new URLSearchParams({ track_name: s.title, artist_name: s.artist || '' });
      if (s.album) q.set('album_name', s.album); if (s.duration) q.set('duration', Math.round(s.duration));
      try {
        let r = await fetch('https://lrclib.net/api/get?' + q); let j = r.ok ? await r.json() : null;
        if (!j || (!j.syncedLyrics && !j.plainLyrics)) {
          const q2 = new URLSearchParams({ track_name: s.title }); if (s.artist) q2.set('artist_name', s.artist);
          r = await fetch('https://lrclib.net/api/search?' + q2); const arr = r.ok ? await r.json() : [];
          j = arr.find(x => x.syncedLyrics) || arr.find(x => x.plainLyrics) || null;
        }
        const text = j && (j.syncedLyrics || j.plainLyrics);
        if (text) { s.lyrics = text; s.lyricsSource = 'lrclib.net'; saveSong(s); return true; }
        if (manual) toast('No lyrics found online for this song');
      } catch (e) { if (manual) toast('Could not reach the lyrics service'); }
      return false;
    }
    async function refresh() {
      const item = Engine.current(); const s = item && S.songs.get(item.id);
      $('#tLyrics').classList.toggle('on', open);
      if (!open || !s) return;
      if (forId !== s.id) { forId = s.id; cur = -1; }
      if (!s.lyrics && S.settings.autoLyrics && !tried.has(s.id)) {
        tried.add(s.id); el().innerHTML = `<p class="ly-empty">Looking for lyrics…</p>`;
        await fetchOnline(s, false); if (Engine.current()?.id !== s.id) return;
      }
      const p = parse(s.lyrics); lines = p && p.synced ? p.lines : null;
      const tools = `<div class="ly-tools"><button class="btn sm" data-act="ly-edit">${ic('edit')} Edit</button><button class="btn sm" data-act="ly-fetch">${ic('search')} Find online</button></div>`;
      if (!p || !p.lines.some(l => l.text)) { el().className = 'lyrics'; el().innerHTML = tools + `<p class="ly-empty">No lyrics for this song yet.<br>Tap “Find online” or add them yourself. Synced <kbd>[mm:ss]</kbd> LRC lyrics work too.</p>`; return; }
      el().className = 'lyrics' + (p.synced ? '' : ' plain');
      el().innerHTML = tools + p.lines.map((l, i) => `<p data-i="${i}"${l.t !== null ? ` data-t="${l.t}"` : ''}>${esc(l.text) || '&nbsp;'}</p>`).join('') + (s.lyricsSource ? `<p class="ly-empty" style="font-size:12px">Lyrics from ${esc(s.lyricsSource)}</p>` : '');
      cur = -1;
    }
    function tick(t) {
      if (!open || !lines) return;
      let i = -1; for (let k = 0; k < lines.length; k++) { if (lines[k].t <= t + 0.25) i = k; else break; }
      if (i === cur) return; cur = i;
      const ps = $$('#lyrics p[data-t]'); ps.forEach((p, k) => p.classList.toggle('on', k === i));
      if (ps[i]) { const box = el(); box.scrollTo({ top: ps[i].offsetTop - box.clientHeight * 0.4, behavior: 'smooth' }); }
    }
    function toggle(force) { open = force ?? !open; el().hidden = !open; $('#npArtWrap').style.visibility = open ? 'hidden' : ''; if (open) { Queue.close(); refresh(); } else $('#tLyrics').classList.remove('on'); }
    function edit() {
      const s = S.songs.get(Engine.current()?.id); if (!s) return;
      const sh = openSheet(`${sheetHead('Edit lyrics')}<p class="muted" style="margin-top:-6px;font-size:13px">Plain text, or LRC with timestamps like <kbd>[01:23.45] line</kbd> for karaoke-style sync.</p>
        <textarea class="input" id="lyT" style="min-height:300px">${esc(s.lyrics || '')}</textarea>
        <div class="sheet-actions"><button class="btn ghost" id="lyStamp" title="Insert the current playback time at the cursor">${ic('clock')} Insert time</button><button class="btn ghost" data-act="close-sheet">Cancel</button><button class="btn primary" id="lyOk">Save</button></div>`, { wide: true });
      $('#lyStamp', sh).onclick = () => { const ta = $('#lyT', sh); const t = Engine.el().currentTime; const st = `[${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(2).padStart(5, '0')}]`; const p = ta.selectionStart; const ls = ta.value.lastIndexOf('\n', p - 1) + 1; ta.value = ta.value.slice(0, ls) + st + ta.value.slice(ls); const nl = ta.value.indexOf('\n', ls + st.length); ta.focus(); ta.selectionStart = ta.selectionEnd = nl < 0 ? ta.value.length : nl + 1; };
      $('#lyOk', sh).onclick = () => { s.lyrics = $('#lyT', sh).value.trim(); s.lyricsSource = s.lyrics ? 'you' : ''; saveSong(s); closeSheet(); refresh(); };
    }
    el().addEventListener('click', e => { const p = e.target.closest('p[data-t]'); if (p) Engine.seek(+p.dataset.t); });
    return { refresh, tick, toggle, edit, fetchOnline: async () => { const s = S.songs.get(Engine.current()?.id); if (s && await fetchOnline(s, true)) refresh(); }, isOpen: () => open };
  })();

  /* ---------- queue panel ---------- */
  const Queue = (() => {
    let open = false;
    const el = () => $('#queuePanel');
    function render() {
      const st = Engine.st;
      const items = st.queue.map((q, i) => {
        const s = S.songs.get(q.id); if (!s) return '';
        return `<div class="row${i === st.index ? ' playing' : ''}" data-qi="${i}">
          <span class="grip" data-qgrip>${ic('grip')}</span>${artHtml(s)}
          <div class="r-text"><div class="r-title">${esc(s.title)}</div><div class="r-sub">${esc(s.artist || '')}${i === st.index && (q.times || 1) > 1 ? ` · play ${st.rep}/${q.times}` : ''}</div></div>
          <span class="times-pill" title="How many times this song plays"><button data-qt="-1" aria-label="Fewer">${ic('minus')}</button><b>${q.times || 1}×</b><button data-qt="1" aria-label="More">${ic('plus')}</button></span>
          ${i !== st.index ? `<button class="ibtn" data-qrm aria-label="Remove">${ic('close')}</button>` : '<span style="width:34px"></span>'}</div>`;
      }).join('');
      el().innerHTML = `<h3><span>Up next · ${st.queue.length} songs</span><button class="btn sm ghost" data-act="queue-save">${ic('save')} Save as playlist</button></h3>${items}`;
      const cur = el().querySelector('.row.playing'); if (cur) cur.scrollIntoView({ block: 'center' });
    }
    function toggle(force) { open = force ?? !open; el().hidden = !open; $('#tQueue').classList.toggle('on', open); $('#npArtWrap').style.visibility = open ? 'hidden' : ''; if (open) { Lyrics.toggle(false); $('#npArtWrap').style.visibility = 'hidden'; render(); } }
    el().addEventListener('click', e => {
      const row = e.target.closest('[data-qi]'); if (!row) return; const i = +row.dataset.qi;
      const qt = e.target.closest('[data-qt]'); if (qt) { Engine.setTimes(i, (Engine.st.queue[i].times || 1) + +qt.dataset.qt); render(); return; }
      if (e.target.closest('[data-qrm]')) { Engine.removeAt(i); return; }
      if (e.target.closest('[data-qgrip]')) return;
      Engine.jump(i);
    });
    makeSortable(el(), '[data-qi]', '[data-qgrip]', (from, to) => Engine.moveItem(from, to));
    return { toggle, close: () => { if (open) toggle(false); }, renderIfOpen: () => { if (open) render(); } };
  })();

  /* ---------- drag-sort helper (mouse + touch) ---------- */
  function makeSortable(container, rowSel, gripSel, onMove) {
    let drag = null;
    container.addEventListener('pointerdown', e => {
      const grip = e.target.closest(gripSel); if (!grip) return;
      const row = grip.closest(rowSel); if (!row) return;
      e.preventDefault(); grip.setPointerCapture(e.pointerId);
      const rows = [...container.querySelectorAll(rowSel)];
      drag = { row, grip, from: rows.indexOf(row), y0: e.clientY }; row.classList.add('dragging');
    });
    container.addEventListener('pointermove', e => {
      if (!drag) return;
      const rows = [...container.querySelectorAll(rowSel)];
      const over = rows.find(r => r !== drag.row && e.clientY > r.getBoundingClientRect().top && e.clientY < r.getBoundingClientRect().bottom);
      if (over) { const r = over.getBoundingClientRect(); if (e.clientY < r.top + r.height / 2) over.before(drag.row); else over.after(drag.row); }
      const box = container.getBoundingClientRect(); const sc = container.scrollHeight > container.clientHeight ? container : $('#view');
      if (e.clientY < box.top + 40) sc.scrollTop -= 10; else if (e.clientY > Math.min(innerHeight, box.bottom) - 40) sc.scrollTop += 10;
    });
    const end = () => { if (!drag) return; const rows = [...container.querySelectorAll(rowSel)]; const to = rows.indexOf(drag.row); drag.row.classList.remove('dragging'); const f = drag.from; drag = null; if (to !== f && to >= 0) onMove(f, to); };
    container.addEventListener('pointerup', end); container.addEventListener('pointercancel', end);
  }

  /* ---------- car mode ---------- */
  const Car = (() => {
    let open = false; const el = $('#car');
    function render() {
      const item = Engine.current(); const s = item && S.songs.get(item.id);
      el.innerHTML = `<div class="car-top"><span>${ic('car')} Car mode</span><button data-act="car-close">Exit</button></div>
        <div class="car-mid">${s ? artHtml(s, '') : ''}<div class="ct"><h2>${esc(s?.title || 'Nothing playing')}</h2><p>${esc(s?.artist || '')}</p>
        ${item && (item.times || 1) > 1 ? `<p style="color:var(--accent);font-weight:700">Muzi · play ${Engine.st.rep} of ${item.times}</p>` : ''}</div></div>
        <div class="car-bar"><i id="carBar"></i></div>
        <div class="car-ctl"><button data-act="prev" aria-label="Previous">${ic('prev')}</button><button class="cplay" data-act="toggle" aria-label="Play or pause">${ic(Engine.st.playing ? 'pause' : 'play')}</button><button data-act="next" aria-label="Next">${ic('next')}</button></div>`;
    }
    return {
      open() { open = true; el.hidden = false; render(); pushOverlay('car', () => { open = false; el.hidden = true; }); try { navigator.wakeLock?.request('screen').then(l => (Car.lock = l)).catch(() => {}); } catch (e) {} },
      close() { popOverlay('car'); try { Car.lock?.release(); } catch (e) {} },
      update() { if (open) render(); },
      tick(p) { if (open) { const b = $('#carBar'); if (b) b.style.width = p * 100 + '%'; } },
    };
  })();

  /* ---------- EQ view ---------- */
  const PRESETS = {
    Flat: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 'Bass Boost': [7, 6, 5, 3, 1, 0, 0, 0, 0, 0], Classical: [4, 3, 2, 1, -1, -1, 0, 2, 3, 4],
    Dance: [6, 5, 2, 0, 0, -2, -3, -2, 3, 4], Electronic: [5, 4, 1, 0, -2, 2, 1, 1, 4, 5], 'Hip-Hop': [6, 5, 1, 3, -1, -1, 1, -1, 2, 3],
    Jazz: [4, 3, 1, 2, -2, -2, 0, 1, 3, 4], Pop: [-1, -1, 0, 2, 4, 4, 2, 0, -1, -2], Rock: [5, 4, 3, 1, -1, -1, 1, 3, 4, 5],
    Vocal: [-2, -3, -3, 1, 4, 4, 3, 1, 0, -2], 'Treble Boost': [0, 0, 0, 0, 0, 1, 3, 5, 6, 7], Acoustic: [4, 4, 3, 1, 2, 1, 3, 3, 3, 2],
  };
  const EqView = {
    html() {
      const fx = S.settings.fx, presets = { ...PRESETS, ...S.settings.customPresets };
      const lbl = f => f >= 1000 ? f / 1000 + 'k' : f;
      const knob = (k, name, desc, min, max, step, val, show) => `<div class="knob"><div class="kh">${name}<span id="kv-${k}">${show(val)}</span></div><input type="range" data-fx="${k}" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="${name}"><small>${desc}</small></div>`;
      const sw = (k, name, desc) => `<div class="set" style="padding:10px 0;border-top:1px solid var(--line)"><div class="st"><b>${name}</b><small>${desc}</small></div><label class="switch"><input type="checkbox" data-fxb="${k}"${fx[k] ? ' checked' : ''}><i></i></label></div>`;
      const iosNote = IOS ? `<div class="panel" style="border-color:color-mix(in srgb,var(--accent) 45%,transparent)"><h3>iPhone sound effects<span class="sp"></span><label class="switch"><input type="checkbox" id="iosFx"${S.settings.iosEffects ? ' checked' : ''}><i></i></label></h3><p class="muted" style="margin:0;font-size:13.5px">${S.settings.iosEffects ? 'On: equalizer, effects, crossfade and visualizer work, but iPhone pauses music when the screen locks or you leave the app.' : 'Off: music keeps playing when the iPhone is locked. Turn on to use the equalizer, effects, crossfade and visualizer (iPhone then pauses music when the screen locks).'}</p></div>` : '';
      return `<div class="page-head"><h1>${t('Equalizer')}</h1></div>${iosNote}
        <div class="panel"><h3>10-band equalizer<span class="sp"></span><label class="switch" title="Equalizer on/off"><input type="checkbox" id="eqOn"${fx.eqOn ? ' checked' : ''}><i></i></label></h3>
        <div class="chips" style="margin-bottom:14px">${Object.keys(presets).map(k => `<button class="chip${S.settings.eqPreset === k ? ' on' : ''}" data-preset="${esc(k)}">${esc(k)}</button>`).join('')}<button class="chip" data-act="save-preset">${ic('save')} Save custom</button></div>
        <div class="eq-wrap${fx.eqOn ? '' : ' off'}" id="eqWrap">${Engine.EQ_FREQS.map((f, i) => `<div class="eq-band"><span class="val" id="eqv${i}">${fx.eq[i] > 0 ? '+' : ''}${fx.eq[i]}</span><div class="vslider"><input type="range" min="-12" max="12" step="0.5" value="${fx.eq[i]}" data-band="${i}" aria-label="${lbl(f)} Hz"></div><span class="lbl">${lbl(f)}</span></div>`).join('')}</div>
        <div class="knob" style="margin-top:14px"><div class="kh">Preamp<span id="kv-preamp">${fx.preamp} dB</span></div><input type="range" data-fx="preamp" min="-12" max="6" step="0.5" value="${fx.preamp}"></div></div>
        <div class="panel"><h3>${t('Audio effects')}</h3><div class="knobs">
          ${knob('bass', 'Bass booster', 'Extra low-end punch', 0, 15, 0.5, fx.bass, v => `+${v} dB`)}
          ${knob('width', 'Virtualizer', 'Wider stereo sound (100% = normal)', 0, 2, 0.05, fx.width, v => Math.round(v * 100) + '%')}
          ${knob('reverb', 'Reverb', 'Room / hall ambience', 0, 1, 0.01, fx.reverb, v => Math.round(v * 100) + '%')}
          ${knob('loudness', 'Loudness enhancer', 'Louder without clipping', 0, 1, 0.01, fx.loudness, v => Math.round(v * 100) + '%')}
          ${knob('balance', 'Balance', 'Left / right', -1, 1, 0.05, fx.balance, v => v == 0 ? 'Centre' : (v < 0 ? 'L ' : 'R ') + Math.round(Math.abs(v) * 100) + '%')}
          ${knob('crossfade', 'Crossfade', 'Blend the end of one song into the next', 0, 12, 1, fx.crossfade, v => v ? v + ' s' : 'Off (gapless)')}
        </div>
        <div style="margin-top:10px">${sw('smart', 'Smart volume', 'Evens out loud and quiet songs automatically')}${sw('replayGain', 'ReplayGain', 'Use volume info stored in the file, if present')}${sw('fade', 'Fade in / fade out', 'Soft start and stop on play and pause')}</div>
        <div class="btn-row" style="margin-top:12px"><button class="btn sm ghost" data-act="fx-reset">Reset all effects</button></div></div>`;
    },
  };
  function bindEq() {
    const v = $('#view'); const fx = S.settings.fx;
    const iosFx = $('#iosFx', v); if (iosFx) iosFx.onchange = () => { S.settings.iosEffects = iosFx.checked; saveSettings().then(() => { toast('Restarting player…', 1200); setTimeout(() => location.reload(), 900); }); };
    $$('input[type=range]', v).forEach(setRange);
    const commit = () => { Engine.setFx(fx); saveSettings(); };
    $('#eqOn', v).onchange = e => { fx.eqOn = e.target.checked; $('#eqWrap').classList.toggle('off', !fx.eqOn); commit(); };
    $$('[data-band]', v).forEach(r => r.oninput = () => { const i = +r.dataset.band; fx.eq[i] = +r.value; $('#eqv' + i).textContent = (fx.eq[i] > 0 ? '+' : '') + fx.eq[i]; S.settings.eqPreset = 'Custom'; $$('[data-preset]').forEach(c => c.classList.remove('on')); commit(); });
    const shows = { preamp: x => x + ' dB', bass: x => `+${x} dB`, width: x => Math.round(x * 100) + '%', reverb: x => Math.round(x * 100) + '%', loudness: x => Math.round(x * 100) + '%', balance: x => x == 0 ? 'Centre' : (x < 0 ? 'L ' : 'R ') + Math.round(Math.abs(x) * 100) + '%', crossfade: x => x ? x + ' s' : 'Off (gapless)' };
    $$('[data-fx]', v).forEach(r => r.oninput = () => { const k = r.dataset.fx; fx[k] = +r.value; $('#kv-' + k).textContent = shows[k](fx[k]); commit(); });
    $$('[data-fxb]', v).forEach(c => c.onchange = () => { fx[c.dataset.fxb] = c.checked; commit(); });
  }

  /* ---------- settings view ---------- */
  const ACCENTS = [['Purple', '#a855f7', '#ec4899'], ['Ocean', '#3b82f6', '#06b6d4'], ['Mint', '#10b981', '#84cc16'], ['Sunset', '#f97316', '#ef4444'], ['Gold', '#eab308', '#f97316'], ['Rose', '#f43f5e', '#d946ef'], ['Indigo', '#6366f1', '#8b5cf6'], ['Teal', '#14b8a6', '#3b82f6']];
  const SettingsView = {
    html() {
      const st = S.settings;
      const sel = (k, opts) => `<select class="sel" data-set="${k}">${opts.map(([v, l]) => `<option value="${v}"${String(st[k]) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
      const sw = (k, on) => `<label class="switch"><input type="checkbox" data-setb="${k}"${on ? ' checked' : ''}><i></i></label>`;
      const row = (title, desc, ctl) => `<div class="set"><div class="st"><b>${title}</b>${desc ? `<small>${desc}</small>` : ''}</div>${ctl}</div>`;
      const songsN = S.songs.size;
      return `<div class="page-head"><h1>${t('Settings')}</h1></div>
      <div class="set-group"><h3>Appearance</h3>
        ${row('Theme', '', sel('theme', [['dark', 'Dark'], ['light', 'Light'], ['amoled', 'AMOLED black']]))}
        ${row('Accent colour', '', `<div class="swatches">${ACCENTS.map(([n, a, b]) => `<button class="swatch${st.accent === a ? ' on' : ''}" title="${n}" data-accent="${a}|${b}" style="background:linear-gradient(135deg,${a},${b})"></button>`).join('')}<input type="color" id="accentPick" value="${st.accent}" title="Custom colour" style="width:30px;height:30px;border:0;background:none;padding:0"></div>`)}
        ${row('Player layout', 'Look of the Now Playing screen', sel('layout', [['cover', 'Album cover'], ['vinyl', 'Spinning vinyl'], ['minimal', 'Minimal']]))}
        ${row('Visualizer', 'Animated sound around the artwork', sel('viz', [['bars', 'Bars'], ['wave', 'Wave'], ['glow', 'Glow'], ['off', 'Off']]))}
        ${row('Animations', '', sw('animations', st.animations))}
        ${row('Language', '', sel('lang', [['en', 'English'], ['hi', 'हिंदी (Hindi)']]))}
        ${row('Startup screen', '', sel('startup', [['home', 'Home'], ['songs', 'Songs'], ['recent', 'Recently played'], ['player', 'Now Playing']]))}
      </div>
      <div class="set-group"><h3>Playback</h3>
        ${row('Equalizer', 'Turn the equalizer on or off', sw('eqOn', st.fx.eqOn))}
        ${row('Lock-screen controls', 'Show song and controls on the lock screen / notification and use headphone buttons', sw('notifications', st.notifications))}
        ${row('Audio quality', 'Output sample rate (applies after reload)', sel('sampleRate', [[0, 'Auto (device)'], [44100, '44.1 kHz'], [48000, '48 kHz'], [96000, '96 kHz']]))}
        ${row('Shake to change song', 'Shake your phone to skip to the next song', sw('shake', st.shake))}
        ${row('Auto-fetch lyrics', 'Look up lyrics on lrclib.net when a song has none (sends the song title and artist)', sw('autoLyrics', st.autoLyrics))}
        ${row('Default Muzi repeat count', 'How many times a song plays when you add it to Muzi', `<input class="input" type="number" min="1" max="99" data-setn="muziDefault" value="${st.muziDefault}" style="width:80px">`)}
      </div>
      <div class="set-group"><h3>Library</h3>
        ${NATIVE ? row(`${songsN} songs in library`, 'Musiz Musi finds the music stored on this phone', `<div class="btn-row"><button class="btn sm" data-act="add-folder">${ic('refresh')} Scan phone</button><button class="btn sm ghost" data-act="add-files">Files</button></div>`) : ''}
        ${NATIVE ? '' : row(`${songsN} songs in library`, S.dirs.length ? `Linked folders: ${S.dirs.map(d => esc(d.name)).join(', ')}` : 'Add a folder to keep it in sync, or add files', `<div class="btn-row"><button class="btn sm" data-act="add-folder">${ic('folder')} Add folder</button><button class="btn sm ghost" data-act="add-files">Files</button></div>`)}
        ${row(NATIVE ? 'Scan phone on startup' : 'Scan folders on startup', 'Find new or removed songs in linked folders automatically', sw('autoScan', st.autoScan))}
        ${S.dirs.length ? row('Rescan now', 'Manual library scan', `<button class="btn sm" data-act="rescan">${ic('refresh')} Rescan</button>`) : ''}
        ${S.dirs.length ? row('Linked folders', '', `<div class="btn-row">${S.dirs.map(d => `<button class="chip" data-act="unlink-dir" data-id="${d.id}" title="Unlink">${esc(d.name)} ${ic('close')}</button>`).join('')}</div>`) : ''}
        <div class="set"><div class="st"><b>Excluded folders</b><small>Songs whose folder path contains these words are hidden and not imported (WhatsApp audio, recordings…)</small>
          <div class="tagline">${st.exclude.map((x, i) => `<button class="chip" data-act="rm-exclude" data-i="${i}">${esc(x)} ${ic('close')}</button>`).join('')}<button class="chip" data-act="add-exclude">${ic('plus')} Add</button></div></div></div>
        ${row('Duplicate finder', 'Find the same song added more than once', `<button class="btn sm" data-act="open-dups">${ic('copy')} Find</button>`)}
        ${row('Storage', '<span id="storageInfo">Checking…</span>', '')}
      </div>
      <div class="set-group"><h3>Backup</h3>
        ${row('Export backup', 'Playlists, Muzi lists, favourites, play counts, lyrics and settings', `<button class="btn sm" data-act="backup">${ic('download')} Export</button>`)}
        ${row('Restore backup', 'Merge a backup file into this library', `<button class="btn sm" data-act="restore">${ic('upload')} Restore</button>`)}
        ${row('Reset app', 'Removes all songs, playlists and settings from Musiz Musi (your original files are not touched)', `<button class="btn sm danger" data-act="reset-all">Reset</button>`)}
      </div>
      <p class="muted" style="text-align:center;font-size:12.5px">Musiz Musi · offline music player · <kbd>Space</kbd> play/pause · <kbd>←</kbd><kbd>→</kbd> seek · <kbd>N</kbd>/<kbd>P</kbd> next/previous · <kbd>M</kbd> Muzi</p>${NATIVE || IOS_APP ? '' : '<p style="text-align:center;margin:6px 0 18px"><button class="credit-link" data-act="open-credits">Credit</button></p>'}`;
    },
  };
  function bindSettings() {
    const v = $('#view'), st = S.settings;
    $$('[data-set]', v).forEach(s => s.onchange = () => {
      const k = s.dataset.set; st[k] = k === 'sampleRate' ? +s.value : s.value; saveSettings();
      if (k === 'sampleRate') { try { localStorage.setItem('musiz-sr', String(st.sampleRate)); } catch (e) {} toast('Reload the app to apply'); }
      applyTheme(); if (k === 'lang') render();
    });
    $$('[data-setb]', v).forEach(c => c.onchange = () => {
      const k = c.dataset.setb;
      if (k === 'eqOn') { st.fx.eqOn = c.checked; Engine.setFx(st.fx); }
      else st[k] = c.checked;
      saveSettings(); applyTheme();
      if (k === 'notifications') { Engine.setSessionEnabled(c.checked); if (NATIVE && !c.checked) NATIVE.stopSession(); else pushSession(); }
      if (k === 'shake') Shake.set(c.checked);
    });
    $$('[data-setn]', v).forEach(i => i.onchange = () => { st[i.dataset.setn] = Math.max(1, Math.min(99, parseInt(i.value) || 1)); saveSettings(); });
    $$('[data-accent]', v).forEach(b => b.onclick = () => { const [a, c] = b.dataset.accent.split('|'); st.accent = a; st.accent2 = c; saveSettings(); applyTheme(); $$('.swatch').forEach(x => x.classList.toggle('on', x === b)); });
    $('#accentPick', v).oninput = e => { st.accent = e.target.value; st.accent2 = shiftHue(e.target.value, 40); saveSettings(); applyTheme(); };
    if (navigator.storage?.estimate) navigator.storage.estimate().then(e => { const el = $('#storageInfo'); if (el) el.textContent = `Using ${(e.usage / 1048576).toFixed(0)} MB of ${(e.quota / 1073741824).toFixed(1)} GB available to the app`; });
  }
  function shiftHue(hex, d) {
    const n = parseInt(hex.slice(1), 16); let r = (n >> 16) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); let h = 0, s = 0; const l = (mx + mn) / 2;
    if (mx !== mn) { const dd = mx - mn; s = l > 0.5 ? dd / (2 - mx - mn) : dd / (mx + mn); h = mx === r ? (g - b) / dd + (g < b ? 6 : 0) : mx === g ? (b - r) / dd + 2 : (r - g) / dd + 4; h *= 60; }
    return `hsl(${(h + d) % 360} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;
  }

  /* ---------- shake ---------- */
  const Shake = (() => {
    let on = false, last = 0;
    const h = e => { const a = e.accelerationIncludingGravity || e.acceleration; if (!a) return; const m = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + (a.z || 0) ** 2); if (m > 26 && Date.now() - last > 1500) { last = Date.now(); Engine.next(); toast('Shake: next song', 1200); } };
    return {
      async set(v) {
        if (v && typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) { try { if (await DeviceMotionEvent.requestPermission() !== 'granted') v = false; } catch (e) { v = false; } }
        if (v && !on) addEventListener('devicemotion', h); if (!v && on) removeEventListener('devicemotion', h); on = v;
        if (v && !('ondevicemotion' in window)) toast('This device has no motion sensor');
      },
    };
  })();

  /* ---------- global events ---------- */
  document.addEventListener('click', async e => {
    const go2 = e.target.closest('[data-go]');
    if (go2) { if (go2.closest('#np')) return; $('#search').value = ''; go(go2.dataset.go); return; }
    const open = e.target.closest('[data-open]');
    if (open) {
      const [k, ...r] = open.dataset.open.split(':'); const a = r.join(':');
      if (k === 'tab') { S.songsTab = a; go('songs', a); return; }
      go({ album: 'album', artist: 'artist', genre: 'genre', folder: 'folder', smart: 'smart', playlist: 'playlist', mix: 'mix' }[k], a); return;
    }
    const act = e.target.closest('[data-act]');
    const row = e.target.closest('.row[data-ctx]');
    if (row && (!act || act === row)) { if (S.sel) toggleSel(row); else { playCtx(row.dataset.ctx, +row.dataset.i); } return; }
    if (!act) return;
    const a = act.dataset.act, d = act.dataset;
    switch (a) {
      case 'close-sheet': closeSheet(); break;
      case 'back': back(); break;
      case 'toggle': Engine.toggle(); break;
      case 'next': Engine.next(); break;
      case 'prev': Engine.prev(); break;
      case 'rew': Engine.skip(-10); break;
      case 'fwd': Engine.skip(10); break;
      case 'shuffle': Engine.setShuffle(!Engine.st.shuffle); toast(Engine.st.shuffle ? 'Shuffle on' : 'Shuffle off', 1200); savePlayer(); break;
      case 'repeat': { const m = { off: 'all', all: 'one', one: 'off' }[Engine.st.repeat]; Engine.setRepeat(m); toast({ off: 'Repeat off', all: 'Repeat all', one: 'Repeat one' }[m], 1200); savePlayer(); break; }
      case 'close-np': popOverlay('np'); break;
      case 'np-more': npMore(); break;
      case 'fav': toggleFav(d.id); break;
      case 'fav-current': { const c = Engine.current(); if (c) toggleFav(c.id); break; }
      case 'menu': songMenu(d.id, d.ctx, d.i); break;
      case 'play-ctx': playCtx(d.ctx, +d.i || 0); break;
      case 'shuffle-ctx': playCtx(d.ctx, 0, true); break;
      case 'shuffle-all': { const ids = visibleSongs().map(s => s.id); if (ids.length) { S.lists.all = ids; S.ctxLabels.all = 'All songs'; playCtx('all', 0, true); } break; }
      case 'ctx-to-muzi': { const ids = S.lists[d.ctx] || ctxIds(d.ctx) || []; Muzi.add(ids); break; }
      case 'songs-tab': go('songs', d.tab, false); break;
      case 'more-rows': { const ctx = d.ctx, ids = S.lists[ctx], n = S.listShown[ctx], m = Math.min(ids.length, n + PAGE); $(`[data-list="${ctx}"]`).insertAdjacentHTML('beforeend', rowsHtml(ids, ctx, n, m, listOpts[ctx])); S.listShown[ctx] = m; if (m >= ids.length) act.remove(); else act.textContent = `Show ${ids.length - m} more`; markPlaying(); break; }
      case 'sort-dir': S.settings.songDir *= -1; saveSettings(); softRefresh(); break;
      case 'select-mode': if (S.sel) { S.sel = null; softRefresh(); } else enterSelect(); break;
      case 'sel-done': S.sel = null; softRefresh(); break;
      case 'sel-all': { const ids = Object.values(S.lists).flat(); ids.forEach(id => S.sel.add(id)); softRefresh(); break; }
      case 'sel-play': { const ids = selIds(); if (ids.length) { S.from = 'Selection'; Engine.setQueue(ids, 0); } break; }
      case 'sel-queue': { const ids = selIds(); Engine.addToQueue(ids); toast(`Added ${ids.length} to queue`); break; }
      case 'sel-pl': addToPlaylistSheet(selIds()); break;
      case 'sel-muzi': Muzi.add(selIds()); break;
      case 'sel-fav': { const ids = selIds(); ids.forEach(id => { const s = S.songs.get(id); s.fav = true; s.favAt = Date.now(); saveSong(s); }); toast(`Liked ${ids.length} songs`); S.sel = null; softRefresh(); break; }
      case 'sel-del': Tools.deleteSongs(selIds()); break;
      case 'add-folder': addFolder(); break;
      case 'add-files': $('#fileInput').value = ''; $('#fileInput').click(); break;
      case 'rescan': rescan(true); break;
      case 'unlink-dir': { const dd = S.dirs.find(x => x.id === d.id); if (dd && await confirm2('Unlink folder?', `Songs from “${esc(dd.name)}” will be removed from the library. Files on your device are not deleted.`, 'Unlink', true)) { const ids = [...S.songs.values()].filter(s => s.dirId === dd.id).map(s => s.id); await Tools.removeFromLibrary(ids); S.dirs = S.dirs.filter(x => x !== dd); await DB.del('dirs', dd.id); render(); } break; }
      case 'add-exclude': { const w = await prompt2('Exclude folders containing…', '', 'e.g. WhatsApp'); if (w) { S.settings.exclude.push(w); saveSettings(); invalidate(); render(); } break; }
      case 'rm-exclude': S.settings.exclude.splice(+d.i, 1); saveSettings(); invalidate(); render(); break;
      case 'open-dups': go('duplicates'); break;
      case 'open-credits': if (typeof Credits !== 'undefined') Credits.open(); break;
      case 'backup': Tools.backup(); break;
      case 'restore': Tools.restorePick(); break;
      case 'reset-all': if (await confirm2('Reset Musiz Musi?', 'All songs, playlists, Muzi lists and settings will be removed from the app. Your original music files stay on your device.', 'Reset everything', true)) { Engine.pause(); for (const s of ['songs', 'blobs', 'playlists', 'muzi', 'kv', 'dirs']) await DB.clear(s); location.reload(); } break;
      case 'new-pl': { const n = await prompt2('New playlist', '', 'Playlist name'); if (n) { const p = await createPlaylist(n); go('playlist', p.id); } break; }
      case 'new-smart': Tools.smartBuilder(null); break;
      case 'import-pl': Tools.importPick(); break;
      case 'export-all-pl': Tools.exportPlaylists(S.playlists); break;
      case 'pl-menu': playlistMenu(S.playlists.find(p => p.id === d.id)); break;
      case 'clear-history': if (await confirm2('Clear history?', 'Your listening history will be cleared. Play counts are kept.', 'Clear', true)) { S.history = []; saveHistory(); render(); } break;
      case 'open-muzi': Muzi.open(); break;
      case 'open-muzi-list': Muzi.open(d.id); break;
      case 'lyrics': Lyrics.toggle(); break;
      case 'ly-edit': Lyrics.edit(); break;
      case 'ly-fetch': Lyrics.fetchOnline(); break;
      case 'queue': Queue.toggle(); break;
      case 'queue-save': { const n = await prompt2('Save queue as playlist', 'Queue ' + new Date().toLocaleDateString()); if (n) { await createPlaylist(n, Engine.st.queue.map(q => q.id)); toast('Saved'); } break; }
      case 'speed': speedSheet(); break;
      case 'sleep': sleepSheet(); break;
      case 'add-current-pl': { const c = Engine.current(); if (c) addToPlaylistSheet([c.id]); break; }
      case 'share': { const c = Engine.current(); if (c) shareSong(S.songs.get(c.id)); break; }
      case 'car-close': Car.close(); break;
      case 'save-preset': { const n = await prompt2('Name this preset', 'My sound'); if (n) { S.settings.customPresets[n] = S.settings.fx.eq.slice(); S.settings.eqPreset = n; saveSettings(); softRefresh(); } break; }
      case 'fx-reset': Object.assign(S.settings.fx, structuredClone(DEFAULTS.fx)); S.settings.eqPreset = 'Flat'; Engine.setFx(S.settings.fx); saveSettings(); softRefresh(); break;
    }
  });
  document.addEventListener('click', e => {
    const p = e.target.closest('[data-preset]'); if (!p) return;
    const k = p.dataset.preset; const vals = PRESETS[k] || S.settings.customPresets[k]; if (!vals) return;
    S.settings.fx.eq = vals.slice(); S.settings.eqPreset = k; Engine.setFx(S.settings.fx); saveSettings(); softRefresh();
  });
  document.addEventListener('change', e => { if (e.target.dataset.act === 'sort') { S.settings.songSort = e.target.value; saveSettings(); softRefresh(); } });

  // long-press a row to start selecting
  let lp = null;
  document.addEventListener('pointerdown', e => {
    const row = e.target.closest('#view .row[data-ctx]'); if (!row || e.target.closest('button,[data-grip]') || S.sel) return;
    lp = setTimeout(() => { lp = 'fired'; navigator.vibrate?.(20); enterSelect(row.dataset.id); }, 550);
  });
  ['pointerup', 'pointercancel', 'pointermove'].forEach(ev => document.addEventListener(ev, e => { if (lp && lp !== 'fired' && (ev !== 'pointermove' || Math.abs(e.movementY) > 4)) { clearTimeout(lp); lp = null; } }));
  document.addEventListener('click', e => { if (lp === 'fired') { lp = null; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  document.addEventListener('contextmenu', e => { const row = e.target.closest('#view .row[data-ctx]'); if (row) { e.preventDefault(); songMenu(row.dataset.id, row.dataset.ctx, row.dataset.i); } });

  $('#miniOpen').onclick = openNP;
  $('#muziBtn').onclick = () => Muzi.open();
  // Downloader only in the Android and iPhone apps, not in the Safari / website version
  if (NATIVE || IOS_APP) $('#dlBtn').onclick = () => go('downloads'); else $('#dlBtn').remove();
  const seekEl = $('#seek');
  seekEl.addEventListener('input', () => { seeking = true; const d = Engine.el().duration; $('#tCur').textContent = fmt(seekEl.value / 1000 * d); });
  seekEl.addEventListener('change', () => { const d = Engine.el().duration; if (isFinite(d)) Engine.seek(seekEl.value / 1000 * d); seeking = false; });
  $('#vol').addEventListener('input', e => { const v = e.target.value / 100; Engine.setVolume(v); S.settings.volume = v; saveSettings(); });

  let sT;
  $('#search').addEventListener('input', e => {
    clearTimeout(sT); const q = e.target.value;
    sT = setTimeout(() => { if (q.trim()) { if (S.view.name !== 'search') { S.stack.push(S.view); history.pushState({ v: 'search' }, ''); } S.view = { name: 'search', arg: q }; render(); } else if (S.view.name === 'search') back(); }, 160);
  });

  $('#fileInput').addEventListener('change', e => { const fs = [...e.target.files]; importEntries(fs.map(f => ({ file: f, path: f.name }))); });
  $('#folderInput').addEventListener('change', e => { const fs = [...e.target.files]; importEntries(fs.map(f => ({ file: f, path: f.webkitRelativePath || f.name }))); });

  // drag and drop
  let dragN = 0;
  addEventListener('dragenter', e => { if (e.dataTransfer?.types?.includes('Files')) { dragN++; $('#drop').hidden = false; } });
  addEventListener('dragleave', () => { if (--dragN <= 0) { dragN = 0; $('#drop').hidden = true; } });
  addEventListener('dragover', e => e.preventDefault());
  addEventListener('drop', async e => {
    e.preventDefault(); dragN = 0; $('#drop').hidden = true;
    const items = [...(e.dataTransfer.items || [])].map(i => i.webkitGetAsEntry?.()).filter(Boolean);
    const out = [];
    const walk = async (entry, prefix) => {
      if (entry.isFile) { const f = await new Promise((r, j) => entry.file(r, j)); out.push({ file: f, path: prefix ? prefix + '/' + f.name : f.name }); }
      else if (entry.isDirectory) { const rd = entry.createReader(); let batch; do { batch = await new Promise((r, j) => rd.readEntries(r, j)); for (const x of batch) await walk(x, prefix ? prefix + '/' + entry.name : entry.name); } while (batch.length); }
    };
    if (items.length) { for (const it of items) await walk(it, ''); } else out.push(...[...e.dataTransfer.files].map(f => ({ file: f, path: f.name })));
    importEntries(out);
  });

  // keyboard
  addEventListener('keydown', e => {
    if (e.target.closest('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) { if (e.key === 'Escape') e.target.blur(); return; }
    if (e.key === ' ') { e.preventDefault(); Engine.toggle(); }
    else if (e.key === 'ArrowRight') Engine.skip(5); else if (e.key === 'ArrowLeft') Engine.skip(-5);
    else if (e.key === 'n' || e.key === 'N') Engine.next(); else if (e.key === 'p' || e.key === 'P') Engine.prev();
    else if (e.key === 'm' || e.key === 'M') Muzi.open(); else if (e.key === 'f' || e.key === 'F') { const c = Engine.current(); if (c) toggleFav(c.id); }
    else if (e.key === 'Escape') { if (overlays.length) history.back(); }
    else if (e.key === '/') { e.preventDefault(); $('#search').focus(); }
  });

  /* ---------- engine events ---------- */
  Engine.on('track', () => { updateTrackUI(); if (Lyrics.isOpen()) Lyrics.refresh(); savePlayer(); pushSession(); });
  ['state', 'position', 'meta', 'repeat'].forEach(ev => Engine.on(ev, () => pushSession()));
  Engine.on('state', () => { setPlayIcons(); $('#btnShuffle').classList.toggle('on', Engine.st.shuffle); const r = Engine.st.repeat; $('#btnRepeat').classList.toggle('on', r !== 'off'); $('#btnRepeat').innerHTML = ic(r === 'one' ? 'repeat1' : 'repeat'); });
  Engine.on('queue', () => { Queue.renderIfOpen(); Muzi.syncLive(); });
  Engine.on('repeat', ({ rep, times }) => { if (times > 1) toast(`Repeat ${rep} of ${times}`, 1300); });
  Engine.on('error', ({ msg }) => toast(msg, 3500));
  Engine.on('sleep', () => { toast('Sleep timer: goodnight 🌙', 3000); sleepLabel(); });
  Engine.on('sleepset', sleepLabel);
  Engine.on('meta', ({ id, duration }) => { const s = S.songs.get(id); if (s && isFinite(duration) && Math.abs((s.duration || 0) - duration) > 1) { s.duration = duration; saveSong(s); } });
  Engine.on('ended', () => { toast(Engine.st.muzi ? 'Muzi finished ✨' : 'End of queue', 2500); if (Engine.st.muzi) { Engine.st.muzi = null; updateTrackUI(); setPlayIcons(); } });

  /* ---------- boot ---------- */
  async function boot() {
    const saved = await DB.kvGet('settings');
    if (saved) { S.settings = { ...structuredClone(DEFAULTS), ...saved, fx: { ...structuredClone(DEFAULTS.fx), ...(saved.fx || {}) } }; }
    applyTheme();
    const [songs, pls, muzi, dirs, hist] = await Promise.all([DB.all('songs'), DB.all('playlists'), DB.all('muzi'), DB.all('dirs'), DB.kvGet('history')]);
    songs.forEach(s => S.songs.set(s.id, s)); S.playlists = pls; S.muziLists = muzi.sort((a, b) => b.updatedAt - a.updatedAt); S.dirs = dirs; S.history = hist || [];
    Engine.init({ getUrl, getSong: id => S.songs.get(id), getArtUrl: artUrl });
    if (IOS && !S.settings.iosEffects) Engine.setDirect(true);
    if (IOS) document.documentElement.classList.add('ios');
    Engine.setFx(S.settings.fx); Engine.setVolume(S.settings.volume); Engine.setSpeed(S.settings.speed || 1); Engine.setKeepPitch(S.settings.keepPitch !== false);
    Engine.setSessionEnabled(S.settings.notifications);
    $('#vol').value = Math.round(S.settings.volume * 100); setRange($('#vol'));
    $('#speedLabel').textContent = (S.settings.speed || 1) + 'x'; $('#tSpeed').classList.toggle('on', (S.settings.speed || 1) !== 1);
    const pl = await DB.kvGet('player');
    if (pl && pl.queue?.length) {
      const q = pl.queue.filter(x => S.songs.has(x.id));
      if (q.length) {
        Engine.st.shuffle = !!pl.shuffle; Engine.st.repeat = pl.repeat || 'off'; Engine.st.muzi = pl.muzi || null; S.from = pl.from || 'Library';
        const idx = Math.max(0, Math.min(q.length - 1, q.findIndex(x => x.id === pl.queue[pl.index]?.id)));
        Engine.restore(q, idx, pl.rep, pl.pos);
      }
    }
    await Muzi.init();
    if (S.settings.shake) Shake.set(true);
    const sv = S.settings.startup;
    if (sv === 'songs') go('songs', null, false); else if (sv === 'recent') go('smart', 'recent', false); else go('home', null, false);
    if (sv === 'player' && Engine.current()) openNP();
    updateTrackUI(); sleepLabel();
    requestAnimationFrame(loop);
    if (S.settings.autoScan && S.dirs.length && !NATIVE) rescan(false).catch(() => {});
    if (NATIVE) { document.documentElement.classList.add('android'); if (S.settings.autoScan || !S.songs.size) nativeScan(!S.songs.size); }
    probeDurations();
    if (!NATIVE && 'serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  }

  return {
    S, $, $$, esc, enc, fmt, fmtLong, ic, uid, artHtml, artUrl, dropArt, phStyle, toast, hideToast, pushOverlay, popOverlay, openSheet, closeSheet, sheetHead, prompt2, confirm2,
    saveSong, savePlaylist, saveSettings, invalidate, render, softRefresh, go, back, visibleSongs, sortIds, createPlaylist, plIds, getFile, getUrl,
    NATIVE, IOS, IOS_APP, songList, registerView, pickImage, shrinkImage, makeSortable, updateTrackUI, importEntries, totalDur, setRange, splitArtists, keyOf, urlCache, Car, PRESETS, boot,
  };
})();
