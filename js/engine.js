/* Musiz Musi — playback engine
   Queue items are { id, times } — "times" is how many times the song plays before moving on.
   Normal playback uses times = 1; the Muzi feature sets custom counts. */
const Engine = (() => {
  const EQ_FREQS = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];
  const listeners = {};
  const on = (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); };
  const emit = (ev, data) => (listeners[ev] || []).forEach(fn => { try { fn(data); } catch (e) { console.error(e); } });

  let hooks = { getUrl: null, getSong: null, getArtUrl: null };
  let ctx = null, nodes = {}, decks = [], active = 0;
  const st = {
    queue: [], original: null, index: -1, rep: 1,
    shuffle: false, repeat: 'off', // off | all | one
    muzi: null,                   // { name } when a Muzi list is playing
    playing: false, speed: 1, keepPitch: true, volume: 0.9,
    fx: {
      eqOn: true, eq: new Array(10).fill(0), preamp: 0, bass: 0, width: 1, reverb: 0,
      loudness: 0, balance: 0, smart: false, replayGain: true, crossfade: 0, fade: true,
    },
    sleep: { until: 0, endOfTrack: false },
  };
  let xfading = false, preloadedFor = null, lastPos = 0;
  let want = false, loading = false, stuckTicks = 0; // want = the user expects music to be playing

  /* ---------- decks ---------- */
  function makeDeck() {
    const el = new Audio();
    el.preload = 'auto';
    el.crossOrigin = 'anonymous';
    const d = { el, url: null, songId: null, src: null, rg: null, fade: null };
    el.addEventListener('ended', () => { if (decks[active] === d && !xfading) advance(true); });
    el.addEventListener('error', () => {
      if (decks[active] !== d || !d.songId) return;
      emit('error', { id: d.songId, msg: 'This file can’t be played in this browser (format not supported or file missing).' });
      setTimeout(() => { if (decks[active] === d && el.error) advance(true, true); }, 1200);
    });
    el.addEventListener('play', () => { if (decks[active] === d) { st.playing = true; emit('state'); updateSessionState(); } });
    el.addEventListener('pause', () => { if (decks[active] === d && !xfading) { st.playing = false; emit('state'); updateSessionState(); } });
    el.addEventListener('loadedmetadata', () => { if (decks[active] === d) emit('meta', { id: d.songId, duration: el.duration }); });
    return d;
  }
  decks = [makeDeck(), makeDeck()];

  let direct = false; // iPhone: play straight from the audio element so music keeps going when the phone locks
  function ensureCtx() {
    if (direct && !ctx) return;
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const sr = parseInt(localStorage.getItem('musiz-sr') || '0') || undefined;
    try { ctx = new AC(sr ? { latencyHint: 'playback', sampleRate: sr } : { latencyHint: 'playback' }); }
    catch (e) { ctx = new AC(); }
    const n = nodes;
    n.bus = ctx.createGain();
    n.pre = ctx.createGain();
    n.eq = EQ_FREQS.map((f, i) => {
      const b = ctx.createBiquadFilter();
      b.type = i === 0 ? 'lowshelf' : i === EQ_FREQS.length - 1 ? 'highshelf' : 'peaking';
      b.frequency.value = f; b.Q.value = 1.1; return b;
    });
    n.bass = ctx.createBiquadFilter(); n.bass.type = 'lowshelf'; n.bass.frequency.value = 90;
    // stereo widener ("virtualizer"): L' = L(1+w)/2 + R(1-w)/2
    n.split = ctx.createChannelSplitter(2); n.merge = ctx.createChannelMerger(2);
    n.ll = ctx.createGain(); n.lr = ctx.createGain(); n.rl = ctx.createGain(); n.rr = ctx.createGain();
    n.wIn = ctx.createGain(); n.wIn.channelCountMode = 'explicit'; n.wIn.channelCount = 2;
    n.pan = ctx.createStereoPanner();
    n.dry = ctx.createGain(); n.wet = ctx.createGain(); n.conv = ctx.createConvolver(); n.conv.buffer = impulse(2.6, 2.2);
    n.mix = ctx.createGain();
    n.comp = ctx.createDynamicsCompressor(); n.makeup = ctx.createGain();
    n.loud = ctx.createGain();
    n.limit = ctx.createDynamicsCompressor();
    n.limit.threshold.value = -1.5; n.limit.knee.value = 0; n.limit.ratio.value = 20; n.limit.attack.value = 0.002; n.limit.release.value = 0.12;
    n.master = ctx.createGain();
    n.analyser = ctx.createAnalyser(); n.analyser.fftSize = 2048; n.analyser.smoothingTimeConstant = 0.78;

    let chain = n.bus; chain.connect(n.pre); chain = n.pre;
    n.eq.forEach(b => { chain.connect(b); chain = b; });
    chain.connect(n.bass); n.bass.connect(n.wIn); n.wIn.connect(n.split);
    n.split.connect(n.ll, 0); n.split.connect(n.lr, 1); n.split.connect(n.rl, 0); n.split.connect(n.rr, 1);
    n.ll.connect(n.merge, 0, 0); n.lr.connect(n.merge, 0, 0); n.rl.connect(n.merge, 0, 1); n.rr.connect(n.merge, 0, 1);
    n.merge.connect(n.pan);
    n.pan.connect(n.dry); n.pan.connect(n.conv); n.conv.connect(n.wet);
    n.dry.connect(n.mix); n.wet.connect(n.mix);
    n.mix.connect(n.comp); n.comp.connect(n.makeup); n.makeup.connect(n.loud); n.loud.connect(n.limit);
    n.limit.connect(n.master); n.master.connect(n.analyser); n.analyser.connect(ctx.destination);

    decks.forEach(d => {
      d.el.volume = 1;
      d.src = ctx.createMediaElementSource(d.el);
      d.rg = ctx.createGain(); d.fade = ctx.createGain();
      d.src.connect(d.rg); d.rg.connect(d.fade); d.fade.connect(n.bus);
      d.fade.gain.value = d === decks[active] ? 1 : 0;
    });
    applyFx();
  }

  function impulse(sec, decay) {
    const len = Math.floor(ctx.sampleRate * sec), buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay); }
    return buf;
  }
  const dB = v => Math.pow(10, v / 20);
  const ramp = (param, v, t = 0.06) => { if (!ctx) return; const now = ctx.currentTime; param.cancelScheduledValues(now); param.setValueAtTime(param.value, now); param.linearRampToValueAtTime(v, now + t); };

  function applyFx() {
    if (!ctx) return;
    const f = st.fx, n = nodes;
    ramp(n.pre.gain, dB(f.eqOn ? f.preamp : 0));
    n.eq.forEach((b, i) => ramp(b.gain, f.eqOn ? f.eq[i] : 0));
    ramp(n.bass.gain, f.bass);
    const w = f.width; ramp(n.ll.gain, (1 + w) / 2); ramp(n.rr.gain, (1 + w) / 2); ramp(n.lr.gain, (1 - w) / 2); ramp(n.rl.gain, (1 - w) / 2);
    ramp(n.pan.pan, f.balance);
    ramp(n.wet.gain, f.reverb * 0.55); ramp(n.dry.gain, 1 - f.reverb * 0.25);
    if (f.smart) { n.comp.threshold.value = -28; n.comp.knee.value = 18; n.comp.ratio.value = 4; n.comp.attack.value = 0.01; n.comp.release.value = 0.35; ramp(n.makeup.gain, dB(7)); }
    else { n.comp.threshold.value = 0; n.comp.knee.value = 0; n.comp.ratio.value = 1; ramp(n.makeup.gain, 1); }
    ramp(n.loud.gain, dB(f.loudness * 9));
    ramp(n.master.gain, st.volume * st.volume);
    decks.forEach(d => applyRG(d));
  }
  function applyRG(d) {
    if (!ctx || !d.rg) return;
    const s = d.songId && hooks.getSong(d.songId);
    const g = st.fx.replayGain && s && typeof s.replayGain === 'number' ? Math.min(dB(s.replayGain), 2) : 1;
    ramp(d.rg.gain, g);
  }

  /* ---------- loading ---------- */
  async function loadDeck(d, id) {
    if (d.songId === id && d.el.src) return true;
    const url = await hooks.getUrl(id);
    if (!url) { emit('error', { id, msg: 'File not available. Re-add the folder or grant access again.' }); return false; }
    d.songId = id; d.url = url; d.el.src = url;
    d.el.playbackRate = st.speed; d.el.defaultPlaybackRate = st.speed; d.el.preservesPitch = st.keepPitch;
    applyRG(d);
    return true;
  }
  const cur = () => st.queue[st.index];
  const curDeck = () => decks[active];

  async function startIndex(i, { rep = 1, at = 0, autoplay = true } = {}) {
    if (i < 0 || i >= st.queue.length) return;
    ensureCtx();
    const old = curDeck();
    const item = st.queue[i];
    const sameSong = old.songId === item.id && old.el.src;
    let d = old;
    if (!sameSong) {
      // use the other deck (it may already hold the preloaded track)
      const other = decks[1 - active];
      d = other;
      old.el.pause();
      if (ctx) ramp(old.fade.gain, 0, 0.02);
      active = 1 - active;
    }
    st.index = i; st.rep = rep; xfading = false; preloadedFor = null;
    loading = true;
    const ok = await loadDeck(d, item.id);
    loading = false;
    if (!ok) { emit('track', cur()); return; }
    try { if (at) d.el.currentTime = at; else if (sameSong) d.el.currentTime = 0; } catch (e) {}
    if (ctx) ramp(d.fade.gain, 1, 0.02);
    emit('track', cur()); updateSession();
    if (autoplay) { await playEl(d, st.fx.fade && !sameSong ? 0.35 : 0); checkStarted(d); }
    else { st.playing = false; emit('state'); }
  }

  async function playEl(d, fadeIn) {
    ensureCtx();
    if (ctx && fadeIn) { d.fade.gain.cancelScheduledValues(ctx.currentTime); d.fade.gain.setValueAtTime(0.0001, ctx.currentTime); }
    want = true;
    try { await d.el.play(); } catch (e) { if (e.name !== 'AbortError') emit('error', { id: d.songId, msg: 'Playback blocked: tap play again.' }); return; }
    if (ctx) ramp(d.fade.gain, 1, fadeIn || 0.02);
  }
  /* Older iPhones sometimes ignore a restart from 0 after a song ends. If nothing is moving a moment later, reload and play again. */
  function checkStarted(d) {
    const id = d.songId, t0 = Date.now();
    setTimeout(async () => {
      if (!want || curDeck() !== d || d.songId !== id || xfading) return;
      if (!d.el.paused && d.el.currentTime > 0.05) return;
      const u = d.el.src; if (!u) return;
      try { d.el.src = u; d.el.load(); d.el.currentTime = 0; await d.el.play(); } catch (e) {}
    }, 1300);
  }

  /* next item for auto-advance (end of song) or user skip */
  function nextPos(auto) {
    const item = cur(); if (!item) return null;
    if (auto && st.repeat === 'one') return { i: st.index, rep: st.rep };
    if (auto && st.rep < (item.times || 1)) return { i: st.index, rep: st.rep + 1 };
    if (st.index + 1 < st.queue.length) return { i: st.index + 1, rep: 1 };
    if (st.repeat === 'all' || !auto) return st.queue.length ? { i: 0, rep: 1 } : null;
    return null;
  }

  async function advance(auto, skipErr) {
    stuckTicks = 0;
    if (st.sleep.endOfTrack && auto) { st.sleep.endOfTrack = false; emit('sleep'); stopForSleep(); return; }
    const n = nextPos(auto);
    if (!n) { want = false; st.playing = false; emit('state'); emit('ended'); return; }
    if (n.i === st.index && auto && !skipErr) {
      const d = curDeck(); st.rep = n.rep; try { d.el.currentTime = 0; } catch (e) {} emit('repeat', { rep: st.rep, times: cur().times || 1 });
      emit('track', cur()); updateSession(); await playEl(d, 0); checkStarted(d); return;
    }
    await startIndex(n.i, { rep: n.rep });
  }

  /* crossfade + preload, checked 4x a second */
  setInterval(() => {
    const d = curDeck(), el = d.el;
    if (!el.src || !isFinite(el.duration)) return;
    // Watchdog: some iPhones never send 'ended' (or stop just short of the end). Move on ourselves.
    if (want && !xfading && !loading && el.duration > 0 && (el.ended || el.paused) && el.duration - el.currentTime < 0.75) {
      if (++stuckTicks >= 5) { stuckTicks = 0; advance(true); return; }
    } else stuckTicks = 0;
    const remain = (el.duration - el.currentTime) / (el.playbackRate || 1);
    if (st.playing && Math.abs(el.currentTime - lastPos) > 0.9) { lastPos = el.currentTime; emit('position', el.currentTime); }
    if (st.sleep.until && Date.now() >= st.sleep.until) { st.sleep.until = 0; emit('sleep'); stopForSleep(); return; }
    if (!st.playing || xfading) return;
    const n = nextPos(true);
    if (!n || n.i === st.index) return;
    const nextId = st.queue[n.i].id;
    if (remain < 20 && preloadedFor !== nextId) { preloadedFor = nextId; loadDeck(decks[1 - active], nextId).then(() => { try { decks[1 - active].el.currentTime = 0; } catch (e) {} }); }
    const xf = st.fx.crossfade;
    if (xf > 0 && ctx && remain <= xf && remain > 0.3 && el.duration > xf * 2.5) crossfadeTo(n, Math.min(xf, remain));
  }, 250);

  async function crossfadeTo(n, secs) {
    xfading = true;
    const old = curDeck(), nd = decks[1 - active];
    const ok = await loadDeck(nd, st.queue[n.i].id);
    if (!ok) { xfading = false; return; }
    nd.el.currentTime = 0;
    nd.fade.gain.cancelScheduledValues(ctx.currentTime); nd.fade.gain.setValueAtTime(0.0001, ctx.currentTime);
    try { await nd.el.play(); } catch (e) { xfading = false; return; }
    ramp(nd.fade.gain, 1, secs); ramp(old.fade.gain, 0.0001, secs);
    active = 1 - active; st.index = n.i; st.rep = n.rep;
    emit('track', cur()); updateSession();
    setTimeout(() => { old.el.pause(); xfading = false; st.playing = !curDeck().el.paused; emit('state'); }, secs * 1000 + 80);
  }

  function stopForSleep() {
    want = false;
    const d = curDeck();
    if (!ctx) { d.el.pause(); return; }
    ramp(nodes.master.gain, 0.0001, 6);
    setTimeout(() => { d.el.pause(); ramp(nodes.master.gain, st.volume * st.volume, 0.1); }, 6100);
  }

  /* ---------- public controls ---------- */
  async function play() {
    const d = curDeck();
    if (!cur()) { if (st.queue.length) return startIndex(0); return; }
    if (!d.el.src) { const at = st.resumeAt || 0; st.resumeAt = 0; return startIndex(st.index, { rep: st.rep, at }); }
    await playEl(d, st.fx.fade ? 0.3 : 0);
  }
  function pause() {
    want = false;
    const d = curDeck();
    if (ctx && st.fx.fade && !d.el.paused) { ramp(d.fade.gain, 0.0001, 0.25); setTimeout(() => d.el.pause(), 260); st.playing = false; emit('state'); }
    else d.el.pause();
  }
  const toggle = () => (curDeck().el.paused ? play() : pause());
  function next() { const n = nextPos(false); if (n) startIndex(n.i, { rep: 1, autoplay: true }); }
  function prev() {
    const d = curDeck();
    if (d.el.currentTime > 3 || st.index <= 0) { d.el.currentTime = 0; return; }
    startIndex(st.index - 1, { rep: 1 });
  }
  function seek(t) { const el = curDeck().el; if (isFinite(el.duration)) el.currentTime = Math.max(0, Math.min(el.duration - 0.05, t)); emit('position', el.currentTime); }
  const skip = s => seek(curDeck().el.currentTime + s);

  function setQueue(items, index = 0, opts = {}) {
    st.queue = items.map(x => typeof x === 'string' ? { id: x, times: 1 } : { id: x.id, times: Math.max(1, x.times || 1) });
    st.original = null; st.muzi = opts.muzi || null;
    if (st.shuffle && !opts.keepOrder) { shuffleRest(index); index = 0; }
    emit('queue');
    return startIndex(index, { rep: 1, at: opts.at || 0, autoplay: opts.autoplay !== false });
  }
  function shuffleRest(fromIndex) {
    st.original = st.queue.slice();
    const first = st.queue[fromIndex];
    const rest = st.queue.filter((_, i) => i !== fromIndex);
    for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; }
    st.queue = first ? [first, ...rest] : rest;
  }
  function setShuffle(on) {
    if (on === st.shuffle) return;
    st.shuffle = on;
    const item = cur();
    if (on && st.queue.length) { shuffleRest(st.index); st.index = 0; }
    else if (!on && st.original) { st.queue = st.original; st.original = null; st.index = Math.max(0, st.queue.indexOf(item)); }
    emit('queue'); emit('state');
  }
  function setRepeat(m) { st.repeat = m; emit('state'); }
  function setSpeed(v) { st.speed = v; decks.forEach(d => { d.el.playbackRate = v; d.el.defaultPlaybackRate = v; }); emit('state'); updateSessionState(); }
  function setKeepPitch(v) { st.keepPitch = v; decks.forEach(d => { d.el.preservesPitch = v; }); }
  function setVolume(v) { st.volume = v; if (ctx) ramp(nodes.master.gain, v * v); else decks.forEach(d => d.el.volume = v); emit('volume'); }
  function setFx(patch) { Object.assign(st.fx, patch); applyFx(); }
  function setSleep(min, endOfTrack) { st.sleep.until = min ? Date.now() + min * 60000 : 0; st.sleep.endOfTrack = !!endOfTrack; emit('sleepset'); }

  /* queue editing */
  function playNext(ids) { const items = ids.map(id => ({ id, times: 1 })); if (!st.queue.length) return setQueue(items); st.queue.splice(st.index + 1, 0, ...items); emit('queue'); }
  function addToQueue(ids) { const items = ids.map(id => ({ id, times: 1 })); if (!st.queue.length) return setQueue(items); st.queue.push(...items); emit('queue'); }
  function removeAt(i) { if (i === st.index) return; st.queue.splice(i, 1); if (i < st.index) st.index--; emit('queue'); }
  function moveItem(from, to) {
    if (to < 0 || to >= st.queue.length) return;
    const [x] = st.queue.splice(from, 1); st.queue.splice(to, 0, x);
    if (st.index === from) st.index = to; else if (from < st.index && to >= st.index) st.index--; else if (from > st.index && to <= st.index) st.index++;
    emit('queue');
  }
  function setTimes(i, t) { if (st.queue[i]) { st.queue[i].times = Math.max(1, Math.min(99, t)); if (i === st.index && st.rep > st.queue[i].times) st.rep = st.queue[i].times; emit('queue'); emit('track', cur()); } }
  function jump(i) { startIndex(i, { rep: 1 }); }

  /* ---------- media session (lock screen / headphone buttons) ---------- */
  let sessionOn = true;
  function updateSession() {
    if (!('mediaSession' in navigator) || !sessionOn) return;
    const s = cur() && hooks.getSong(cur().id); if (!s) return;
    const art = hooks.getArtUrl(s);
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: s.title, artist: s.artist || 'Unknown artist', album: s.album || '', artwork: art ? [{ src: art, sizes: '512x512', type: s.artType || 'image/jpeg' }] : [{ src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' }] });
    } catch (e) {}
  }
  function updateSessionState() {
    if (!('mediaSession' in navigator) || !sessionOn) return;
    navigator.mediaSession.playbackState = st.playing ? 'playing' : 'paused';
    const el = curDeck().el;
    try { if (isFinite(el.duration)) navigator.mediaSession.setPositionState({ duration: el.duration, playbackRate: el.playbackRate, position: Math.min(el.currentTime, el.duration) }); } catch (e) {}
  }
  if ('mediaSession' in navigator) {
    const h = (a, fn) => { try { navigator.mediaSession.setActionHandler(a, fn); } catch (e) {} };
    h('play', play); h('pause', pause); h('previoustrack', prev); h('nexttrack', next);
    h('seekbackward', e => skip(-(e.seekOffset || 10))); h('seekforward', e => skip(e.seekOffset || 10));
    h('seekto', e => seek(e.seekTime)); h('stop', pause);
  }
  function setSessionEnabled(v) { sessionOn = v; if (!v && 'mediaSession' in navigator) navigator.mediaSession.metadata = null; else updateSession(); }

  return {
    EQ_FREQS, on, st, init: h => { hooks = h; }, setDirect: v => { direct = v; }, isDirect: () => direct && !ctx,
    play, pause, toggle, next, prev, seek, skip, setQueue, setShuffle, setRepeat, setSpeed, setKeepPitch, setVolume,
    setFx, setSleep, playNext, addToQueue, removeAt, moveItem, setTimes, jump, setSessionEnabled,
    current: cur, el: () => curDeck().el, analyser: () => (ctx ? nodes.analyser : null), ensureCtx,
    refreshSession: updateSession, restore(items, index, rep, at) {
      st.queue = items; st.index = index; st.rep = rep || 1; st.resumeAt = at || 0; emit('queue'); emit('track', cur());
    },
  };
})();
