/* Musiz Musi — write ID3v2.3 tags into an MP3 */
const ID3Write = (() => {
  const u16 = s => { const b = new Uint8Array(2 + s.length * 2); b[0] = 0xFF; b[1] = 0xFE; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); b[2 + i * 2] = c & 255; b[3 + i * 2] = c >> 8; } return b; };
  const latin = s => Uint8Array.from(s, c => c.charCodeAt(0) & 255);
  const cat = parts => { const n = parts.reduce((a, p) => a + p.length, 0); const o = new Uint8Array(n); let k = 0; parts.forEach(p => { o.set(p, k); k += p.length; }); return o; };
  function frame(id, body) {
    const h = new Uint8Array(10); h.set(latin(id), 0);
    const n = body.length; h[4] = n >>> 24; h[5] = n >>> 16 & 255; h[6] = n >>> 8 & 255; h[7] = n & 255;
    return cat([h, body]);
  }
  const text = (id, v) => frame(id, cat([new Uint8Array([1]), u16(String(v))]));

  async function build(t) {
    const fr = [];
    if (t.title) fr.push(text('TIT2', t.title));
    if (t.artist) fr.push(text('TPE1', t.artist));
    if (t.albumArtist) fr.push(text('TPE2', t.albumArtist));
    if (t.album) fr.push(text('TALB', t.album));
    if (t.genre) fr.push(text('TCON', t.genre));
    if (t.year) fr.push(text('TYER', t.year));
    if (t.track) fr.push(text('TRCK', t.track));
    if (t.lyrics) fr.push(frame('USLT', cat([new Uint8Array([1]), latin('eng'), u16(''), new Uint8Array([0, 0]), u16(t.lyrics)])));
    if (t.artBlob) {
      const img = new Uint8Array(await t.artBlob.arrayBuffer());
      fr.push(frame('APIC', cat([new Uint8Array([0]), latin(t.artBlob.type || 'image/jpeg'), new Uint8Array([0, 3, 0]), img])));
    }
    const body = cat([...fr, new Uint8Array(1024)]); // padding
    const n = body.length; const h = new Uint8Array(10);
    h.set(latin('ID3'), 0); h[3] = 3; h[4] = 0; h[5] = 0;
    h[6] = n >>> 21 & 127; h[7] = n >>> 14 & 127; h[8] = n >>> 7 & 127; h[9] = n & 127;
    return cat([h, body]);
  }
  async function audioStart(file) {
    const h = new Uint8Array(await file.slice(0, 10).arrayBuffer());
    if (h[0] === 0x49 && h[1] === 0x44 && h[2] === 0x33) {
      const size = (h[6] << 21) | (h[7] << 14) | (h[8] << 7) | h[9];
      return 10 + size + (h[5] & 0x10 ? 10 : 0);
    }
    return 0;
  }
  async function retag(file, tags) {
    const tag = await build(tags);
    const off = await audioStart(file);
    let end = file.size;
    const tail = new Uint8Array(await file.slice(Math.max(0, file.size - 128)).arrayBuffer());
    if (tail[0] === 0x54 && tail[1] === 0x41 && tail[2] === 0x47) end -= 128; // drop old ID3v1
    return new Blob([tag, file.slice(off, end)], { type: 'audio/mpeg' });
  }
  return { retag };
})();
