/* Musiz Musi — tools: tag editor, rename, delete, trimmer, duplicates, smart playlists, import/export, backup */
const Tools = (() => {
  const { S, $, $$, esc, ic, fmt, toast, openSheet, closeSheet, sheetHead, confirm2, prompt2, artHtml } = App;

  function download(blob, name) {
    if (App.IOS_APP) { // native iPhone app: hand the file to iOS (Save to Files / share)
      const fr = new FileReader();
      fr.onload = () => window.webkit.messageHandlers.musiz.postMessage({ type: 'save', name: name.replace(/[\\/:*?"<>|]+/g, '_'), mime: blob.type || 'application/octet-stream', data: String(fr.result).split(',')[1] || '' });
      fr.readAsDataURL(blob); return;
    }
    if (App.NATIVE) {
      const fr = new FileReader();
      fr.onload = () => { const ok = App.NATIVE.saveFile(name.replace(/[\\/:*?"<>|]+/g, '_'), blob.type || 'application/octet-stream', String(fr.result).split(',')[1] || ''); toast(ok ? 'Saved to Downloads' : 'Could not save the file', 2600); };
      fr.readAsDataURL(blob); return;
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name.replace(/[\\/:*?"<>|]+/g, '_');
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  const songKey = s => `${s.fileName}|${s.size}`;
  const looseKey = s => `${(s.title || '').toLowerCase()}|${(s.artist || '').toLowerCase()}`;

  /* ---------- song details ---------- */
  function info(s) {
    const rows = [['Title', s.title], ['Artist', s.artist], ['Album', s.album], ['Album artist', s.albumArtist], ['Genre', s.genre], ['Year', s.year], ['Track', s.track || ''],
      ['Length', s.duration ? fmt(s.duration) : '—'], ['Format', (s.ext || '').toUpperCase()], ['Size', (s.size / 1048576).toFixed(2) + ' MB'], ['File', s.fileName], ['Location', s.path],
      ['Stored', s.src === 'native' ? 'On this phone' : s.src === 'handle' ? 'Linked folder (read from your device)' : 'Copied into the app (works offline)'], ['Added', new Date(s.addedAt).toLocaleString()],
      ['Plays', s.playCount || 0], ['Last played', s.lastPlayed ? new Date(s.lastPlayed).toLocaleString() : 'Never'], ['ReplayGain', s.replayGain != null ? s.replayGain + ' dB' : '—'], ['Lyrics', s.lyrics ? (s.lyricsSource || 'embedded') : 'none']];
    openSheet(`${sheetHead('Song details')}<div class="menu-song">${artHtml(s, 'sm')}<div><b>${esc(s.title)}</b><span class="muted">${esc(s.artist || '')}</span></div></div>
      <table style="width:100%;border-collapse:collapse;font-size:14px">${rows.filter(r => r[1] !== '' && r[1] != null).map(([k, v]) => `<tr><td class="muted" style="padding:5px 10px 5px 0;vertical-align:top;white-space:nowrap">${k}</td><td style="padding:5px 0;word-break:break-word">${esc(v)}</td></tr>`).join('')}</table>`);
  }

  /* ---------- tag editor ---------- */
  function tagEditor(s) {
    let art = s.artBlob || null, artChanged = false;
    const isMp3 = (s.ext || '').toLowerCase() === 'mp3';
    const f = (k, l, type = 'text') => `<div class="field"><label for="te-${k}">${l}</label><input class="input" id="te-${k}" type="${type}" value="${esc(s[k] || '')}"></div>`;
    const sh = openSheet(`${sheetHead('Edit info & artwork')}
      <div style="display:flex;gap:14px;align-items:center;margin-bottom:14px"><span id="teArt">${artHtml(s, 'sm').replace('art sm', 'art sm" style="width:96px;height:96px')}</span>
        <div class="btn-row"><button class="btn sm" id="teArtPick">${ic('upload')} Change artwork</button><button class="btn sm ghost" id="teArtRm">Remove</button></div></div>
      ${f('title', 'Title')}${f('artist', 'Artist')}
      <div class="two">${f('album', 'Album')}${f('albumArtist', 'Album artist')}</div>
      <div class="two">${f('genre', 'Genre')}<div class="two">${f('year', 'Year')}${f('track', 'Track', 'number')}</div></div>
      ${isMp3 ? `<div class="set" style="padding:6px 0;border:0"><div class="st"><b>Also save into the MP3 file</b><small>${s.src === 'handle' ? 'Writes the tags into the original file (asks for permission)' : 'Downloads a tagged copy of the file'}</small></div><label class="switch"><input type="checkbox" id="teWrite"><i></i></label></div>` : ''}
      <div class="sheet-actions"><button class="btn ghost" data-act="close-sheet">Cancel</button><button class="btn primary" id="teSave">Save</button></div>`);
    const showArt = () => { $('#teArt', sh).innerHTML = art ? `<span class="art sm" style="width:96px;height:96px"><img src="${URL.createObjectURL(art)}" alt=""></span>` : `<span class="art sm" style="width:96px;height:96px;${App.phStyle(s.album || s.title)}"><span class="ph">♪</span></span>`; };
    $('#teArtPick', sh).onclick = () => App.pickImage(b => { art = b; artChanged = true; showArt(); });
    $('#teArtRm', sh).onclick = () => { art = null; artChanged = true; showArt(); };
    $('#teSave', sh).onclick = async () => {
      for (const k of ['title', 'artist', 'album', 'albumArtist', 'genre', 'year']) s[k] = $('#te-' + k, sh).value.trim();
      s.track = parseInt($('#te-track', sh).value) || 0;
      if (!s.title) s.title = s.fileName;
      if (artChanged) { s.artBlob = art; s.artType = art?.type; App.dropArt(s.id); }
      App.saveSong(s, 0); App.invalidate();
      if ($('#teWrite', sh)?.checked) await writeFileTags(s);
      closeSheet(); App.softRefresh(); App.updateTrackUI(); Engine.refreshSession(); toast('Song info saved');
    };
  }
  async function writeFileTags(s) {
    try {
      const file = await App.getFile(s); if (!file) throw new Error('file not available');
      const blob = await ID3Write.retag(file, s);
      if (s.src === 'handle' && s.handle.createWritable) {
        if (await s.handle.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('permission denied');
        const w = await s.handle.createWritable(); await w.write(blob); await w.close();
        s.size = blob.size; App.saveSong(s, 0); App.urlCache.delete(s.id);
        toast('Tags written into the file');
      } else {
        if (s.src === 'blob') { await DB.put('blobs', { id: s.id, blob: new File([blob], s.fileName, { type: 'audio/mpeg' }) }); s.size = blob.size; App.saveSong(s, 0); }
        download(blob, s.fileName); toast('Tagged copy downloaded');
      }
    } catch (e) { toast('Could not write tags: ' + e.message, 3500); }
  }

  /* ---------- rename ---------- */
  async function rename(s) {
    const base = s.fileName.replace(/\.[^.]+$/, ''), ext = s.fileName.slice(base.length);
    const v = await prompt2('Rename file', base); if (!v || v === base) return;
    const name = v.replace(/[\\/:*?"<>|]+/g, '_') + ext;
    if (s.src === 'handle' && typeof s.handle.move === 'function') {
      try { if (await s.handle.requestPermission({ mode: 'readwrite' }) === 'granted') { await s.handle.move(name); } else throw new Error('permission denied'); }
      catch (e) { toast('Renamed in Musiz Musi only (the browser could not rename the file on disk)', 3800); }
    }
    s.fileName = name; s.path = s.path.includes('/') ? s.path.slice(0, s.path.lastIndexOf('/') + 1) + name : name;
    App.saveSong(s, 0); App.softRefresh(); toast('Renamed');
  }

  /* ---------- delete ---------- */
  async function removeFromLibrary(ids) {
    const set = new Set(ids);
    for (const id of ids) { S.songs.delete(id); App.dropArt(id); await DB.del('songs', id); await DB.del('blobs', id); }
    for (const p of S.playlists) { if (p.smart) continue; const n = p.ids.length; p.ids = p.ids.filter(id => !set.has(id)); if (p.ids.length !== n) await App.savePlaylist(p); }
    const st = Engine.st, cur = Engine.current();
    if (cur && set.has(cur.id)) { Engine.pause(); }
    st.queue = st.queue.filter((q, i) => !set.has(q.id) || i === st.index);
    S.history = S.history.filter(h => !set.has(h.id));
    App.invalidate();
  }
  function deleteSongs(ids) {
    if (!ids.length) return;
    const songs = ids.map(id => S.songs.get(id)).filter(Boolean);
    const linked = songs.filter(s => s.src === 'handle');
    const sh = openSheet(`${sheetHead(`Delete ${songs.length} song${songs.length === 1 ? '' : 's'}?`)}
      <p class="muted">${songs.slice(0, 4).map(s => esc(s.title)).join(', ')}${songs.length > 4 ? ` and ${songs.length - 4} more` : ''}</p>
      <div class="menu"><button data-d="lib">${ic('minus')} Remove from Musiz Musi <small class="muted">(files on your device stay)</small></button>
      ${linked.length ? `<button data-d="disk" class="danger">${ic('trash')} Delete ${linked.length} file${linked.length === 1 ? '' : 's'} from device permanently</button>` : ''}</div>`);
    sh.onclick = async e => {
      const d = e.target.closest('[data-d]')?.dataset.d; if (!d) return;
      if (d === 'disk') {
        if (!await confirm2('Delete files permanently?', `${linked.length} audio file${linked.length === 1 ? '' : 's'} will be deleted from your device. This cannot be undone.`, 'Delete files', true)) return;
        let ok = 0;
        for (const s of linked) {
          try {
            const dir = S.dirs.find(x => x.id === s.dirId); if (!dir) continue;
            if (await dir.handle.requestPermission({ mode: 'readwrite' }) !== 'granted') break;
            const parts = s.path.split('/').slice(1); let h = dir.handle;
            for (const p of parts.slice(0, -1)) h = await h.getDirectoryHandle(p);
            await h.removeEntry(parts[parts.length - 1]); ok++;
          } catch (err) { console.warn(err); }
        }
        await removeFromLibrary(ids); toast(`Deleted ${ok} file${ok === 1 ? '' : 's'} from device`);
      } else { closeSheet(); await removeFromLibrary(ids); toast(`Removed ${ids.length} from library`); }
      S.sel = null; if (!$('#sheetWrap').hidden) closeSheet(); App.softRefresh(); App.updateTrackUI();
    };
  }

  /* ---------- trimmer ---------- */
  async function trimmer(s) {
    const sh = openSheet(`${sheetHead('Trim audio')}<p class="muted" id="trMsg">Loading the audio…</p>`, { wide: true, onClose: () => stop() });
    let ctx, buf, src = null;
    const stop = () => { try { src?.stop(); } catch (e) {} src = null; };
    try {
      const file = await App.getFile(s); if (!file) throw new Error('file not available');
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      buf = await ctx.decodeAudioData(await file.arrayBuffer());
    } catch (e) { $('#trMsg', sh).textContent = 'This file could not be decoded for trimming (' + e.message + ').'; return; }
    const D = buf.duration;
    sh.innerHTML = `${sheetHead('Trim: ' + s.title)}
      <canvas class="wave" id="trWave"></canvas>
      <div class="two" style="margin-top:12px"><div class="field"><span>Start · <b id="trS">0:00.0</b></span><input type="range" id="trStart" min="0" max="${D}" step="0.05" value="0"></div>
      <div class="field"><span>End · <b id="trE">${fmt(D)}</b></span><input type="range" id="trEnd" min="0" max="${D}" step="0.05" value="${D}"></div></div>
      <div class="btn-row" style="align-items:center"><label class="def-times"><label class="switch"><input type="checkbox" id="trFi"><i></i></label> Fade in</label>
      <label class="def-times"><label class="switch"><input type="checkbox" id="trFo"><i></i></label> Fade out</label><span style="flex:1"></span><b id="trLen"></b></div>
      <div class="sheet-actions"><button class="btn" id="trPlay">${ic('play')} Preview</button><button class="btn" id="trAdd">${ic('plus')} Save to library</button><button class="btn primary" id="trDl">${ic('download')} Download WAV</button></div>`;
    const cv = $('#trWave', sh), g = cv.getContext('2d');
    const peaks = (() => { const W = 600, d = buf.getChannelData(0), step = Math.floor(d.length / W), p = []; for (let i = 0; i < W; i++) { let m = 0; for (let j = 0; j < step; j += 8) m = Math.max(m, Math.abs(d[i * step + j] || 0)); p.push(m); } return p; })();
    const st = $('#trStart', sh), en = $('#trEnd', sh);
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
    function draw() {
      const w = cv.width = cv.clientWidth * 2, h = cv.height = 240; g.clearRect(0, 0, w, h);
      const a = st.value / D * w, b = en.value / D * w;
      peaks.forEach((p, i) => { const x = i / peaks.length * w; g.fillStyle = x >= a && x <= b ? accent : 'rgba(150,140,170,.35)'; const ph = Math.max(2, p * h * 0.9); g.fillRect(x, (h - ph) / 2, Math.max(1, w / peaks.length - 1), ph); });
      const f1 = v => `${Math.floor(v / 60)}:${(v % 60).toFixed(1).padStart(4, '0')}`;
      $('#trS', sh).textContent = f1(+st.value); $('#trE', sh).textContent = f1(+en.value); $('#trLen', sh).textContent = 'Length ' + f1(Math.max(0, en.value - st.value));
    }
    st.oninput = () => { if (+st.value > +en.value - 0.5) st.value = Math.max(0, en.value - 0.5); draw(); };
    en.oninput = () => { if (+en.value < +st.value + 0.5) en.value = Math.min(D, +st.value + 0.5); draw(); };
    [st, en].forEach(App.setRange); draw();
    function cut() {
      const sr = buf.sampleRate, a = Math.floor(st.value * sr), b = Math.floor(en.value * sr), n = b - a;
      const out = new AudioBuffer({ length: n, numberOfChannels: buf.numberOfChannels, sampleRate: sr });
      const fi = $('#trFi', sh).checked ? Math.min(n / 2, sr * 2) : 0, fo = $('#trFo', sh).checked ? Math.min(n / 2, sr * 3) : 0;
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const src = buf.getChannelData(c).subarray(a, b), dst = out.getChannelData(c); dst.set(src);
        for (let i = 0; i < fi; i++) dst[i] *= i / fi;
        for (let i = 0; i < fo; i++) dst[n - 1 - i] *= i / fo;
      }
      return out;
    }
    $('#trPlay', sh).onclick = () => {
      if (src) { stop(); $('#trPlay', sh).innerHTML = ic('play') + ' Preview'; return; }
      Engine.pause(); src = ctx.createBufferSource(); src.buffer = cut(); src.connect(ctx.destination); src.start();
      src.onended = () => { src = null; const b = $('#trPlay', sh); if (b) b.innerHTML = ic('play') + ' Preview'; };
      $('#trPlay', sh).innerHTML = ic('pause') + ' Stop';
    };
    const base = s.fileName.replace(/\.[^.]+$/, '') + ' (trimmed)';
    $('#trDl', sh).onclick = () => { download(wav(cut()), base + '.wav'); toast('Trimmed file downloaded'); };
    $('#trAdd', sh).onclick = async () => {
      const f = new File([wav(cut())], base + '.wav', { type: 'audio/wav' });
      closeSheet(); await App.importEntries([{ file: f, path: (s.folder && s.folder !== '/' ? s.folder + '/' : '') + f.name }]);
      const added = [...S.songs.values()].find(x => x.fileName === f.name && x.size === f.size);
      if (added) { Object.assign(added, { title: s.title + ' (trimmed)', artist: s.artist, album: s.album, genre: s.genre, year: s.year, artBlob: s.artBlob, artType: s.artType }); App.saveSong(added, 0); App.softRefresh(); }
    };
  }
  function wav(b) {
    const ch = b.numberOfChannels, sr = b.sampleRate, n = b.length, bytes = n * ch * 2;
    const ab = new ArrayBuffer(44 + bytes), v = new DataView(ab);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + bytes, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, bytes, true);
    const data = [...Array(ch)].map((_, c) => b.getChannelData(c)); let o = 44;
    for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { const x = Math.max(-1, Math.min(1, data[c][i])); v.setInt16(o, x < 0 ? x * 0x8000 : x * 0x7FFF, true); o += 2; }
    return new Blob([ab], { type: 'audio/wav' });
  }

  /* ---------- duplicates ---------- */
  function duplicatesView() {
    const norm = x => (x || '').toLowerCase().replace(/\((official|lyric|lyrics|audio|video|hd|hq|remaster(ed)?)[^)]*\)|\[[^\]]*\]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    const groups = new Map();
    for (const s of App.visibleSongs()) {
      const k = norm(s.title) + '|' + norm(App.splitArtists(s.artist)[0]);
      if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s);
    }
    const dups = [...groups.values()].map(g => g.filter(s => !g[0].duration || !s.duration || Math.abs(s.duration - g[0].duration) < 4)).filter(g => g.length > 1);
    let out = `<div class="page-head">${'<button class="ibtn" data-act="back" aria-label="Back">' + ic('back') + '</button>'}<h1>Duplicate finder</h1></div>`;
    if (!dups.length) return out + `<div class="empty"><div class="big-ic">${ic('check')}</div><h2>No duplicates found</h2><p>Every song in your library looks unique.</p></div>`;
    out += `<p class="muted">${dups.length} song${dups.length === 1 ? '' : 's'} found more than once (same title, artist and length). Keep one copy of each and remove the rest from the library.</p>
      <div class="btn-row" style="margin-bottom:16px"><button class="btn primary" id="dupAll">Keep the best copy of each (${dups.reduce((a, g) => a + g.length - 1, 0)} to remove)</button></div>`;
    dups.forEach((g, i) => {
      g.sort((a, b) => (b.size || 0) - (a.size || 0));
      out += `<div class="dup-group panel"><h4>${esc(g[0].title)} · ${esc(g[0].artist || 'Unknown')}</h4>` + g.map((s, k) => `<div class="row" data-id="${s.id}">${artHtml(s)}<div class="r-text"><div class="r-title">${esc(s.fileName)}</div><div class="r-sub">${esc(s.path)} · ${(s.size / 1048576).toFixed(1)} MB · ${(s.ext || '').toUpperCase()}${k === 0 ? ' · <b style="color:var(--accent)">largest</b>' : ''}</div></div><button class="btn sm danger" data-dup-rm="${s.id}">Remove</button></div>`).join('') + `</div>`;
    });
    setTimeout(() => {
      const v = $('#view');
      v.querySelectorAll('[data-dup-rm]').forEach(b => b.onclick = async () => { await removeFromLibrary([b.dataset.dupRm]); App.softRefresh(); toast('Removed from library'); });
      const all = $('#dupAll'); if (all) all.onclick = async () => { const ids = dups.flatMap(g => g.slice(1).map(s => s.id)); if (await confirm2('Remove duplicates?', `${ids.length} extra copies will be removed from the library. Files on your device stay.`, 'Remove', true)) { await removeFromLibrary(ids); App.softRefresh(); toast(`Removed ${ids.length} duplicates`); } };
    });
    return out;
  }

  /* ---------- smart playlist builder ---------- */
  const FIELDS = [['genre', 'Genre', 'text'], ['artist', 'Artist', 'text'], ['album', 'Album', 'text'], ['title', 'Title', 'text'], ['folder', 'Folder', 'text'], ['year', 'Year', 'year'],
    ['plays', 'Play count', 'num'], ['duration', 'Length (minutes)', 'num'], ['added', 'Added in the last … days', 'days'], ['notPlayed', 'Not played for … days', 'days'], ['fav', 'Is a favourite', 'bool']];
  const OPS = { text: [['contains', 'contains'], ['is', 'is'], ['not', 'does not contain']], year: [['>=', 'from'], ['<=', 'up to'], ['=', 'is']], num: [['>=', 'at least'], ['<=', 'at most']], days: [], bool: [] };
  function smartBuilder(p) {
    let rules = p ? p.smart.rules.map(r => ({ ...r })) : [{ field: 'genre', op: 'contains', value: '' }];
    const sh = openSheet(`${sheetHead(p ? 'Edit smart playlist' : 'New smart playlist')}
      <div class="field"><label>Name</label><input class="input" id="spName" value="${esc(p?.name || '')}" placeholder="e.g. Chill 2020s"></div>
      <div class="field"><span>Songs that match all of these rules</span><div id="spRules"></div><button class="btn sm ghost" id="spAdd" style="align-self:flex-start">${ic('plus')} Add rule</button></div>
      <div class="two"><div class="field"><label>Sort by</label><select class="input" id="spSort">${[['title', 'Name'], ['artist', 'Artist'], ['added', 'Recently added'], ['plays', 'Most played'], ['duration', 'Length']].map(([k, l]) => `<option value="${k}"${p?.smart.sort === k ? ' selected' : ''}>${l}</option>`).join('')}</select></div>
      <div class="field"><label>Limit (0 = no limit)</label><input class="input" type="number" min="0" id="spLimit" value="${p?.smart.limit || 0}"></div></div>
      <p class="muted" id="spCount"></p>
      <div class="sheet-actions"><button class="btn ghost" data-act="close-sheet">Cancel</button><button class="btn primary" id="spSave">Save</button></div>`);
    const draw = () => {
      $('#spRules', sh).innerHTML = rules.map((r, i) => { const f = FIELDS.find(x => x[0] === r.field); const ops = OPS[f[2]];
        return `<div style="display:flex;gap:6px;margin-bottom:6px;flex-wrap:wrap" data-r="${i}"><select class="input" data-k="field" style="flex:1 1 140px">${FIELDS.map(([k, l]) => `<option value="${k}"${k === r.field ? ' selected' : ''}>${l}</option>`).join('')}</select>
        ${ops.length ? `<select class="input" data-k="op" style="flex:0 1 130px">${ops.map(([k, l]) => `<option value="${k}"${k === r.op ? ' selected' : ''}>${l}</option>`).join('')}</select>` : ''}
        ${f[2] !== 'bool' ? `<input class="input" data-k="value" value="${esc(r.value)}" style="flex:1 1 100px" ${f[2] === 'text' ? '' : 'type="number"'}>` : ''}
        <button class="ibtn" data-rm aria-label="Remove rule">${ic('close')}</button></div>`; }).join('');
      count();
    };
    const count = () => { const tmp = { smart: { rules, sort: 'title', limit: +$('#spLimit', sh).value || 0 }, ids: [] }; $('#spCount', sh).textContent = `${App.plIds(tmp).length} songs match right now`; };
    sh.addEventListener('input', e => { const row = e.target.closest('[data-r]'); if (!row) { count(); return; } const r = rules[+row.dataset.r]; r[e.target.dataset.k] = e.target.value; if (e.target.dataset.k === 'field') { const t = FIELDS.find(x => x[0] === r.field)[2]; r.op = OPS[t][0]?.[0] || ''; r.value = t === 'days' ? '30' : ''; draw(); } else count(); });
    sh.addEventListener('change', e => { if (e.target.dataset.k === 'field') return; count(); });
    sh.addEventListener('click', e => { const rm = e.target.closest('[data-rm]'); if (rm) { rules.splice(+rm.closest('[data-r]').dataset.r, 1); draw(); } });
    $('#spAdd', sh).onclick = () => { rules.push({ field: 'artist', op: 'contains', value: '' }); draw(); };
    $('#spSave', sh).onclick = async () => {
      const name = $('#spName', sh).value.trim() || 'Smart playlist';
      const smart = { rules: rules.filter(r => r.field === 'fav' || String(r.value).trim()), sort: $('#spSort', sh).value, limit: +$('#spLimit', sh).value || 0 };
      if (p) { p.name = name; p.smart = smart; await App.savePlaylist(p); closeSheet(); App.softRefresh(); }
      else { const np = await App.createPlaylist(name, [], smart); closeSheet(); setTimeout(() => App.go('playlist', np.id), 40); }
    };
    draw();
  }

  /* ---------- playlists import / export ---------- */
  const songRef = s => ({ fileName: s.fileName, size: s.size, title: s.title, artist: s.artist, album: s.album, duration: Math.round(s.duration || 0), path: s.path });
  function exportPlaylists(list) {
    const data = { type: 'musiz-playlists', version: 1, exported: new Date().toISOString(), playlists: list.map(p => ({ name: p.name, smart: p.smart || null, songs: p.smart ? [] : App.plIds(p).map(id => songRef(S.songs.get(id))) })) };
    download(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), list.length === 1 ? list[0].name + '.json' : 'musiz-playlists.json');
  }
  function exportM3U(p) {
    const lines = ['#EXTM3U', `#PLAYLIST:${p.name}`];
    App.plIds(p).forEach(id => { const s = S.songs.get(id); lines.push(`#EXTINF:${Math.round(s.duration || -1)},${s.artist ? s.artist + ' - ' : ''}${s.title}`, s.path); });
    download(new Blob([lines.join('\r\n')], { type: 'audio/x-mpegurl' }), p.name + '.m3u');
  }
  function matcher() {
    const byKey = new Map(), byName = new Map(), byLoose = new Map();
    for (const s of S.songs.values()) { byKey.set(songKey(s), s.id); byName.set(s.fileName.toLowerCase(), s.id); byLoose.set(looseKey(s), s.id); }
    return r => byKey.get(`${r.fileName}|${r.size}`) || (r.fileName && byName.get(r.fileName.toLowerCase())) || byLoose.get(looseKey(r)) || null;
  }
  let fileMode = null;
  const pickJson = mode => { fileMode = mode; const i = $('#jsonInput'); i.value = ''; i.click(); };
  $('#jsonInput').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return; const text = await f.text();
    try { if (fileMode === 'restore') await restore(JSON.parse(text)); else await importPlaylists(f.name, text); }
    catch (err) { toast('Could not read that file: ' + err.message, 3500); }
  });
  async function importPlaylists(name, text) {
    const find = matcher(); let made = 0, missing = 0;
    if (/\.m3u8?$/i.test(name) || text.trim().startsWith('#EXTM3U')) {
      const ids = []; let info = null; let plName = name.replace(/\.m3u8?$/i, '');
      for (const line of text.split(/\r?\n/)) {
        const l = line.trim(); if (!l) continue;
        if (l.startsWith('#PLAYLIST:')) { plName = l.slice(10).trim(); continue; }
        if (l.startsWith('#EXTINF:')) { const m = l.match(/^#EXTINF:[^,]*,(.*)$/); const t = m ? m[1] : ''; const [a, ...rest] = t.split(' - '); info = rest.length ? { artist: a, title: rest.join(' - ') } : { title: t, artist: '' }; continue; }
        if (l.startsWith('#')) continue;
        const fileName = l.split(/[\\/]/).pop();
        const id = find({ fileName, ...(info || {}) }); if (id) ids.push(id); else missing++; info = null;
      }
      await App.createPlaylist(plName, ids); made = 1;
    } else {
      const data = JSON.parse(text);
      for (const p of data.playlists || []) {
        const ids = (p.songs || []).map(find).filter(x => { if (!x) missing++; return x; });
        await App.createPlaylist(p.name, ids, p.smart || null); made++;
      }
    }
    toast(`Imported ${made} playlist${made === 1 ? '' : 's'}` + (missing ? ` · ${missing} songs not in your library` : ''), 3500);
    App.softRefresh();
  }

  /* ---------- backup / restore ---------- */
  async function blobToData(b) { return b ? await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); }) : null; }
  async function backup() {
    const ref = id => { const s = S.songs.get(id); return s ? songRef(s) : null; };
    const data = {
      type: 'musiz-backup', version: 1, exported: new Date().toISOString(), settings: S.settings,
      playlists: await Promise.all(S.playlists.map(async p => ({ name: p.name, smart: p.smart || null, cover: await blobToData(p.cover), songs: p.smart ? [] : p.ids.map(ref).filter(Boolean) }))),
      muzi: S.muziLists.map(m => ({ name: m.name, loop: !!m.loop, items: m.items.map(x => ({ ...ref(x.id), times: x.times })).filter(x => x.fileName) })),
      songs: [...S.songs.values()].filter(s => s.fav || s.playCount || s.lyrics || s.edited).map(s => ({ ...songRef(s), fav: !!s.fav, favAt: s.favAt, playCount: s.playCount || 0, lastPlayed: s.lastPlayed || 0, lyrics: s.lyrics || '', lyricsSource: s.lyricsSource || '' })),
      history: S.history.slice(-1000).map(h => ({ ...ref(h.id), t: h.t })).filter(h => h.fileName),
    };
    download(new Blob([JSON.stringify(data)], { type: 'application/json' }), `musiz-musi-backup-${new Date().toISOString().slice(0, 10)}.json`);
    toast('Backup downloaded');
  }
  async function restore(data) {
    if (data.type !== 'musiz-backup') { if (data.type === 'musiz-playlists') return importPlaylists('x.json', JSON.stringify(data)); throw new Error('not a Musiz Musi backup'); }
    if (!await confirm2('Restore backup?', `From ${new Date(data.exported).toLocaleString()}: settings, ${data.playlists.length} playlists, ${data.muzi.length} Muzi lists and song stats will be merged into this library.`, 'Restore')) return;
    const find = matcher(); let matched = 0;
    S.settings = { ...S.settings, ...data.settings, fx: { ...S.settings.fx, ...(data.settings.fx || {}) } }; await App.saveSettings();
    for (const r of data.songs) { const id = find(r); if (!id) continue; const s = S.songs.get(id); matched++; s.fav = s.fav || r.fav; s.favAt = r.favAt; s.playCount = Math.max(s.playCount || 0, r.playCount); s.lastPlayed = Math.max(s.lastPlayed || 0, r.lastPlayed); if (r.lyrics && !s.lyrics) { s.lyrics = r.lyrics; s.lyricsSource = r.lyricsSource; } App.saveSong(s, 0); }
    for (const p of data.playlists) {
      const np = await App.createPlaylist(p.name, p.songs.map(find).filter(Boolean), p.smart);
      if (p.cover) { np.cover = await (await fetch(p.cover)).blob(); await App.savePlaylist(np); }
    }
    for (const m of data.muzi) {
      const items = m.items.map(x => ({ id: find(x), times: x.times })).filter(x => x.id);
      const rec = { id: App.uid(), key: App.uid(), name: m.name, loop: m.loop, items, updatedAt: Date.now() }; S.muziLists.push(rec); await DB.put('muzi', rec);
    }
    const hist = data.history.map(h => ({ id: find(h), t: h.t })).filter(h => h.id);
    S.history = [...hist, ...S.history].sort((a, b) => a.t - b.t); await DB.kvSet('history', S.history.slice(-1000));
    toast(`Backup restored · ${matched} songs matched`, 3500);
    setTimeout(() => location.reload(), 1200);
  }

  return {
    info, tagEditor, rename, deleteSongs, removeFromLibrary, trimmer, duplicatesView, smartBuilder,
    exportPlaylists, exportM3U, importPick: () => pickJson('import'), restorePick: () => pickJson('restore'), backup, download,
  };
})();

App.boot().catch(e => { console.error(e); App.toast('Startup error: ' + e.message, 6000); });
