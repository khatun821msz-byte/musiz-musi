/* Musiz Musi — metadata reader for MP3 (ID3v1/v2), FLAC, M4A/AAC (MP4), OGG/Opus, WAV */
const Tags = (() => {
  const GENRES = ['Blues','Classic Rock','Country','Dance','Disco','Funk','Grunge','Hip-Hop','Jazz','Metal','New Age','Oldies','Other','Pop','R&B','Rap','Reggae','Rock','Techno','Industrial','Alternative','Ska','Death Metal','Pranks','Soundtrack','Euro-Techno','Ambient','Trip-Hop','Vocal','Jazz+Funk','Fusion','Trance','Classical','Instrumental','Acid','House','Game','Sound Clip','Gospel','Noise','AlternRock','Bass','Soul','Punk','Space','Meditative','Instrumental Pop','Instrumental Rock','Ethnic','Gothic','Darkwave','Techno-Industrial','Electronic','Pop-Folk','Eurodance','Dream','Southern Rock','Comedy','Cult','Gangsta','Top 40','Christian Rap','Pop/Funk','Jungle','Native American','Cabaret','New Wave','Psychedelic','Rave','Showtunes','Trailer','Lo-Fi','Tribal','Acid Punk','Acid Jazz','Polka','Retro','Musical','Rock & Roll','Hard Rock'];

  const read = (file, start, end) => file.slice(start, end).arrayBuffer().then(b => new Uint8Array(b));
  const latin1 = (u8, s = 0, e = u8.length) => { let o = ''; for (let i = s; i < e; i++) o += String.fromCharCode(u8[i]); return o; };
  const utf8 = (u8) => new TextDecoder('utf-8').decode(u8);
  const be32 = (u, i) => ((u[i] << 24) >>> 0) + (u[i + 1] << 16) + (u[i + 2] << 8) + u[i + 3];
  const le32 = (u, i) => (u[i] | (u[i + 1] << 8) | (u[i + 2] << 16) | (u[i + 3] << 24)) >>> 0;
  const syncsafe = (u, i) => (u[i] << 21) | (u[i + 1] << 14) | (u[i + 2] << 7) | u[i + 3];
  const clean = s => (s || '').replace(/\u0000+$/g, '').replace(/\u0000/g, ' / ').trim();

  function decodeText(enc, u8) {
    try {
      if (enc === 0) return clean(latin1(u8));
      if (enc === 3) return clean(utf8(u8));
      if (enc === 1) {
        let le = true, s = 0;
        if (u8[0] === 0xFE && u8[1] === 0xFF) { le = false; s = 2; } else if (u8[0] === 0xFF && u8[1] === 0xFE) { s = 2; }
        return clean(new TextDecoder(le ? 'utf-16le' : 'utf-16be').decode(u8.subarray(s)));
      }
      if (enc === 2) return clean(new TextDecoder('utf-16be').decode(u8));
    } catch (e) { /* fall through */ }
    return clean(latin1(u8));
  }
  // find end of a null-terminated string for the given encoding; returns [end, next]
  function termEnd(u8, start, enc) {
    if (enc === 1 || enc === 2) {
      for (let i = start; i + 1 < u8.length; i += 2) if (u8[i] === 0 && u8[i + 1] === 0) return [i, i + 2];
      return [u8.length, u8.length];
    }
    for (let i = start; i < u8.length; i++) if (u8[i] === 0) return [i, i + 1];
    return [u8.length, u8.length];
  }
  function genreName(g) {
    if (!g) return '';
    const m = g.match(/^\(?(\d+)\)?$/);
    if (m) return GENRES[+m[1]] || g;
    return g.replace(/^\(\d+\)/, '').trim() || g;
  }
  function parseRG(v) { const m = String(v).match(/(-?[\d.]+)\s*dB/i); return m ? parseFloat(m[1]) : null; }

  /* ---------- ID3v2 ---------- */
  async function id3v2(file, out) {
    const h = await read(file, 0, 10);
    if (latin1(h, 0, 3) !== 'ID3') return 0;
    const ver = h[3], flags = h[5], size = syncsafe(h, 6);
    let u = await read(file, 10, 10 + size);
    if ((flags & 0x80) && ver < 4) { // unsynchronisation
      const t = []; for (let i = 0; i < u.length; i++) { t.push(u[i]); if (u[i] === 0xFF && u[i + 1] === 0x00) i++; }
      u = new Uint8Array(t);
    }
    let p = 0;
    if (flags & 0x40) p += ver === 4 ? syncsafe(u, 0) : be32(u, 0) + 4;
    const idLen = ver === 2 ? 3 : 4, hdrLen = ver === 2 ? 6 : 10;
    while (p + hdrLen < u.length) {
      const id = latin1(u, p, p + idLen);
      if (!/^[A-Z0-9]+$/.test(id)) break;
      let fs = ver === 2 ? (u[p + 3] << 16) | (u[p + 4] << 8) | u[p + 5] : ver === 4 ? syncsafe(u, p + 4) : be32(u, p + 4);
      const d = u.subarray(p + hdrLen, p + hdrLen + fs);
      p += hdrLen + fs;
      if (!fs || !d.length) continue;
      const enc = d[0];
      try {
        switch (id) {
          case 'TIT2': case 'TT2': out.title = decodeText(enc, d.subarray(1)); break;
          case 'TPE1': case 'TP1': out.artist = decodeText(enc, d.subarray(1)); break;
          case 'TPE2': case 'TP2': out.albumArtist = decodeText(enc, d.subarray(1)); break;
          case 'TALB': case 'TAL': out.album = decodeText(enc, d.subarray(1)); break;
          case 'TCON': case 'TCO': out.genre = genreName(decodeText(enc, d.subarray(1))); break;
          case 'TYER': case 'TYE': case 'TDRC': out.year = decodeText(enc, d.subarray(1)).slice(0, 4); break;
          case 'TRCK': case 'TRK': out.track = parseInt(decodeText(enc, d.subarray(1))) || 0; break;
          case 'USLT': case 'ULT': {
            const [, n] = termEnd(d, 4, enc);
            out.lyrics = decodeText(enc, d.subarray(n)); break;
          }
          case 'TXXX': case 'TXX': {
            const [e1, n] = termEnd(d, 1, enc);
            const key = decodeText(enc, d.subarray(1, e1)).toUpperCase();
            const val = decodeText(enc, d.subarray(n));
            if (key === 'REPLAYGAIN_TRACK_GAIN') out.replayGain = parseRG(val);
            break;
          }
          case 'APIC': case 'PIC': {
            if (out.artBlob) break;
            let q = 1, mime;
            if (id === 'PIC') { const f = latin1(d, 1, 4).toLowerCase(); mime = f === 'png' ? 'image/png' : 'image/jpeg'; q = 4; }
            else { const [e, n] = termEnd(d, 1, 0); mime = latin1(d, 1, e) || 'image/jpeg'; q = n; if (!mime.includes('/')) mime = 'image/' + mime.toLowerCase(); }
            q += 1; // picture type
            const [, n2] = termEnd(d, q, enc);
            out.artBlob = new Blob([d.slice(n2)], { type: mime });
            break;
          }
        }
      } catch (e) { /* skip bad frame */ }
    }
    return 10 + size;
  }

  async function id3v1(file, out) {
    if (file.size < 128) return;
    const u = await read(file, file.size - 128, file.size);
    if (latin1(u, 0, 3) !== 'TAG') return;
    const f = (s, e) => clean(latin1(u, s, e));
    out.title = out.title || f(3, 33);
    out.artist = out.artist || f(33, 63);
    out.album = out.album || f(63, 93);
    out.year = out.year || f(93, 97);
    if (!out.genre && u[127] < GENRES.length) out.genre = GENRES[u[127]];
  }

  /* ---------- Vorbis comments (FLAC / OGG) ---------- */
  function vorbisComments(u, p, out) {
    const vlen = le32(u, p); p += 4 + vlen;
    const n = le32(u, p); p += 4;
    for (let i = 0; i < n && p + 4 <= u.length; i++) {
      const len = le32(u, p); p += 4;
      if (p + len > u.length) break;
      const s = utf8(u.subarray(p, p + len)); p += len;
      const eq = s.indexOf('='); if (eq < 0) continue;
      const k = s.slice(0, eq).toUpperCase(), v = s.slice(eq + 1);
      if (k === 'TITLE') out.title = v;
      else if (k === 'ARTIST') out.artist = out.artist ? out.artist : v;
      else if (k === 'ALBUMARTIST') out.albumArtist = v;
      else if (k === 'ALBUM') out.album = v;
      else if (k === 'GENRE') out.genre = v;
      else if (k === 'DATE' || k === 'YEAR') out.year = v.slice(0, 4);
      else if (k === 'TRACKNUMBER') out.track = parseInt(v) || 0;
      else if (k === 'LYRICS' || k === 'UNSYNCEDLYRICS') out.lyrics = v;
      else if (k === 'REPLAYGAIN_TRACK_GAIN') out.replayGain = parseRG(v);
      else if (k === 'METADATA_BLOCK_PICTURE' && !out.artBlob) {
        try { const b = Uint8Array.from(atob(v), c => c.charCodeAt(0)); flacPicture(b, out); } catch (e) {}
      }
    }
  }
  function flacPicture(u, out) {
    let p = 4; const ml = be32(u, p); p += 4;
    const mime = latin1(u, p, p + ml); p += ml;
    const dl = be32(u, p); p += 4 + dl + 16;
    const len = be32(u, p); p += 4;
    out.artBlob = new Blob([u.slice(p, p + len)], { type: mime || 'image/jpeg' });
  }

  async function flac(file, out, offset) {
    let p = offset + 4, last = false;
    while (!last && p < file.size) {
      const h = await read(file, p, p + 4);
      last = !!(h[0] & 0x80); const type = h[0] & 0x7F; const len = (h[1] << 16) | (h[2] << 8) | h[3];
      p += 4;
      if (type === 0) {
        const u = await read(file, p, p + len);
        const sr = (u[10] << 12) | (u[11] << 4) | (u[12] >> 4);
        const total = (u[13] & 0x0F) * 2 ** 32 + be32(u, 14);
        if (sr) out.duration = total / sr;
      } else if (type === 4) vorbisComments(await read(file, p, p + len), 0, out);
      else if (type === 6 && !out.artBlob) flacPicture(await read(file, p, p + len), out);
      p += len;
    }
  }

  /* ---------- OGG / Opus ---------- */
  async function ogg(file, out) {
    const u = await read(file, 0, Math.min(file.size, 4 * 1024 * 1024));
    const packets = []; let cur = []; let p = 0;
    while (p + 27 < u.length && packets.length < 2) {
      if (latin1(u, p, p + 4) !== 'OggS') break;
      const nseg = u[p + 26]; const segs = u.subarray(p + 27, p + 27 + nseg);
      let q = p + 27 + nseg;
      for (const s of segs) {
        cur.push(u.subarray(q, q + s)); q += s;
        if (s < 255) { const len = cur.reduce((a, b) => a + b.length, 0); const pk = new Uint8Array(len); let o = 0; cur.forEach(c => { pk.set(c, o); o += c.length; }); packets.push(pk); cur = []; if (packets.length >= 2) break; }
      }
      p = q;
    }
    let rate = 48000, preskip = 0, opus = false;
    if (packets[0]) {
      if (latin1(packets[0], 0, 8) === 'OpusHead') { opus = true; preskip = packets[0][10] | (packets[0][11] << 8); }
      else if (latin1(packets[0], 1, 7) === 'vorbis') rate = le32(packets[0], 12);
    }
    if (packets[1]) {
      const pk = packets[1];
      if (latin1(pk, 0, 8) === 'OpusTags') vorbisComments(pk, 8, out);
      else if (latin1(pk, 1, 7) === 'vorbis') vorbisComments(pk, 7, out);
    }
    // duration from last page granule
    const tail = await read(file, Math.max(0, file.size - 65536), file.size);
    for (let i = tail.length - 27; i >= 0; i--) {
      if (tail[i] === 0x4F && latin1(tail, i, i + 4) === 'OggS') {
        const g = le32(tail, i + 6) + le32(tail, i + 10) * 2 ** 32;
        const d = (g - (opus ? preskip : 0)) / rate; if (d > 0) out.duration = d; break;
      }
    }
  }

  /* ---------- MP4 / M4A ---------- */
  async function mp4(file, out) {
    let p = 0, moov = null;
    while (p + 8 <= file.size) {
      const h = await read(file, p, p + 16);
      let size = be32(h, 0); const type = latin1(h, 4, 8);
      let hl = 8;
      if (size === 1) { size = be32(h, 8) * 2 ** 32 + be32(h, 12); hl = 16; }
      else if (size === 0) size = file.size - p;
      if (size < 8) break;
      if (type === 'moov') { moov = await read(file, p + hl, p + size); break; }
      p += size;
    }
    if (!moov) return;
    const walk = (u, s, e, cb) => { let i = s; while (i + 8 <= e) { const sz = be32(u, i); const t = latin1(u, i + 4, i + 8); if (sz < 8) break; cb(t, i + 8, Math.min(i + sz, e)); i += sz; } };
    const find = (u, s, e, path) => { let res = null; walk(u, s, e, (t, a, b) => { if (res) return; if (t === path[0]) res = path.length === 1 ? [a, b] : find(u, t === 'meta' ? a + 4 : a, b, path.slice(1)); }); return res; };
    const mvhd = find(moov, 0, moov.length, ['mvhd']);
    if (mvhd) {
      const v = moov[mvhd[0]];
      if (v === 0) { const ts = be32(moov, mvhd[0] + 12); const du = be32(moov, mvhd[0] + 16); if (ts) out.duration = du / ts; }
      else { const ts = be32(moov, mvhd[0] + 20); const du = be32(moov, mvhd[0] + 24) * 2 ** 32 + be32(moov, mvhd[0] + 28); if (ts) out.duration = du / ts; }
    }
    let ilst = find(moov, 0, moov.length, ['udta', 'meta', 'ilst']) || find(moov, 0, moov.length, ['meta', 'ilst']);
    if (!ilst) return;
    walk(moov, ilst[0], ilst[1], (t, a, b) => {
      let data = null, name = '';
      walk(moov, a, b, (t2, a2, b2) => {
        if (t2 === 'data') data = { cls: be32(moov, a2) & 0xFFFFFF, v: moov.subarray(a2 + 8, b2) };
        if (t2 === 'name') name = latin1(moov, a2 + 4, b2);
      });
      if (!data) return;
      const str = () => utf8(data.v);
      switch (t) {
        case '©nam': out.title = str(); break;
        case '©ART': out.artist = str(); break;
        case 'aART': out.albumArtist = str(); break;
        case '©alb': out.album = str(); break;
        case '©gen': out.genre = str(); break;
        case 'gnre': out.genre = GENRES[((data.v[0] << 8) | data.v[1]) - 1] || ''; break;
        case '©day': out.year = str().slice(0, 4); break;
        case 'trkn': out.track = (data.v[2] << 8) | data.v[3]; break;
        case '©lyr': out.lyrics = str(); break;
        case 'covr': if (!out.artBlob) out.artBlob = new Blob([data.v.slice()], { type: data.cls === 14 ? 'image/png' : 'image/jpeg' }); break;
        case '----': if (name.toUpperCase() === 'REPLAYGAIN_TRACK_GAIN') out.replayGain = parseRG(str()); break;
      }
    });
  }

  /* ---------- WAV ---------- */
  async function wav(file, out) {
    const u = await read(file, 0, Math.min(file.size, 1024 * 1024));
    let p = 12, byteRate = 0;
    while (p + 8 <= u.length) {
      const id = latin1(u, p, p + 4), len = le32(u, p + 4);
      if (id === 'fmt ') byteRate = le32(u, p + 16);
      if (id === 'data' && byteRate) out.duration = len / byteRate;
      if (id === 'LIST' && latin1(u, p + 8, p + 12) === 'INFO') {
        let q = p + 12;
        while (q + 8 <= p + 8 + len) {
          const k = latin1(u, q, q + 4), l = le32(u, q + 4); const v = clean(latin1(u, q + 8, q + 8 + l));
          if (k === 'INAM') out.title = v; if (k === 'IART') out.artist = v; if (k === 'IPRD') out.album = v; if (k === 'IGNR') out.genre = v; if (k === 'ICRD') out.year = v.slice(0, 4);
          q += 8 + l + (l & 1);
        }
      }
      if (id === 'data') break;
      p += 8 + len + (len & 1);
    }
  }

  function fromFileName(name, out) {
    const base = name.replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();
    const m = base.match(/^(?:\d{1,3}[\s.\-]+)?(.+?)\s+-\s+(.+)$/);
    if (!out.title) {
      if (m && !out.artist) { out.artist = m[1].trim(); out.title = m[2].trim(); }
      else out.title = base.replace(/^\d{1,3}[\s.\-]+/, '');
    }
  }

  async function parse(file) {
    const out = {};
    try {
      const head = await read(file, 0, 12);
      const magic = latin1(head, 0, 4);
      let off = 0;
      if (latin1(head, 0, 3) === 'ID3') off = await id3v2(file, out);
      const at = off ? await read(file, off, off + 12) : head;
      const m2 = latin1(at, 0, 4);
      if (m2 === 'fLaC') await flac(file, out, off);
      else if (magic === 'OggS') await ogg(file, out);
      else if (latin1(head, 4, 8) === 'ftyp') await mp4(file, out);
      else if (magic === 'RIFF' && latin1(head, 8, 12) === 'WAVE') await wav(file, out);
      if (!out.title || !out.artist) await id3v1(file, out);
    } catch (e) { console.warn('tag read failed', file.name, e); }
    for (const k of ['title', 'artist', 'album', 'albumArtist', 'genre', 'year', 'lyrics']) if (out[k]) out[k] = clean(out[k]);
    fromFileName(file.name, out);
    return out;
  }

  return { parse, GENRES };
})();
