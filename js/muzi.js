/* Musiz Musi — Muzi: pick songs, set how many times each one plays, then move on */
const Muzi = (() => {
  const { S, $, $$, esc, ic, artHtml, toast, fmt, fmtLong, uid } = App;
  const el = $('#muzi');
  let draft = { key: uid(), id: null, name: '', items: [] };
  let isOpen = false, tab = 'pick', q = '', shown = 150;

  const save = () => DB.kvSet('muziDraft', draft);
  const defTimes = () => S.settings.muziDefault || 2;
  const live = () => Engine.st.muzi && Engine.st.muzi.key === draft.key;
  const liveMatches = () => live() && Engine.st.queue.length === draft.items.length && Engine.st.queue.every((x, i) => x.id === draft.items[i].id);

  async function init() { const d = await DB.kvGet('muziDraft'); if (d && d.items) draft = { key: d.key || uid(), ...d, items: d.items.filter(x => S.songs.has(x.id)) }; badge(); }
  function badge() { const b = $('#muziCount'); const n = draft.items.length; b.hidden = !n; b.textContent = n; }

  function add(ids) {
    ids = ids.filter(id => S.songs.has(id)); if (!ids.length) return;
    ids.forEach(id => draft.items.push({ id, times: defTimes() }));
    save(); badge(); if (isOpen) render();
    else toast(`Added ${ids.length} to Muzi · each plays ${defTimes()}× (tap Muzi to change)`, 2800);
  }

  function open(listId) {
    if (listId) { const m = S.muziLists.find(x => x.id === listId); if (m) { draft = { key: m.key || m.id, id: m.id, name: m.name, items: m.items.filter(x => S.songs.has(x.id)).map(x => ({ ...x })) }; save(); badge(); } }
    if (!isOpen) { isOpen = true; el.hidden = false; App.pushOverlay('muzi', () => { isOpen = false; el.hidden = true; }); }
    tab = draft.items.length ? 'list' : 'pick';
    render();
  }
  function close() { if (isOpen) App.popOverlay('muzi'); }

  function totals() { const plays = draft.items.reduce((a, x) => a + x.times, 0); const secs = draft.items.reduce((a, x) => a + (S.songs.get(x.id)?.duration || 0) * x.times, 0); return { plays, secs }; }

  function pickRows() {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
    let songs = App.visibleSongs();
    if (terms.length) songs = songs.filter(s => { const h = `${s.title} ${s.artist} ${s.album}`.toLowerCase(); return terms.every(t => h.includes(t)); });
    songs = App.sortIds(songs.map(s => s.id), 'title').map(id => S.songs.get(id));
    const counts = {}; draft.items.forEach(x => { counts[x.id] = (counts[x.id] || 0) + 1; });
    if (!songs.length) return `<p class="muzi-empty">${S.songs.size ? 'No songs match your search.' : 'Your library is empty. Add music first.'}</p>`;
    return songs.slice(0, shown).map(s => `<div class="row mrow${counts[s.id] ? ' added' : ''}" data-pick="${s.id}">${artHtml(s)}
      <div class="r-text"><div class="r-title">${esc(s.title)}</div><div class="r-sub">${esc(s.artist || 'Unknown artist')}${s.duration ? ' · ' + fmt(s.duration) : ''}</div></div>
      ${counts[s.id] ? `<span class="cnt">in list${counts[s.id] > 1 ? ' ×' + counts[s.id] : ''}</span>` : ''}
      <span class="add" aria-label="Add">${ic(counts[s.id] ? 'check' : 'plus')}</span></div>`).join('')
      + (songs.length > shown ? `<button class="btn ghost more-btn" data-m="more">Show more</button>` : '');
  }

  function listRows() {
    if (!draft.items.length) return `<div class="muzi-empty">${ic('muzi')}<p><b>Your Muzi list is empty</b></p><p>Pick songs, then set how many times each one should play.<br>Example: song 1 → 3×, song 2 → 2×, song 5 → 1×.<br>Muzi plays them in order and moves on by itself.</p></div>`;
    const lv = liveMatches();
    return draft.items.map((x, i) => {
      const s = S.songs.get(x.id); if (!s) return '';
      const now = lv && Engine.st.index === i;
      return `<div class="row muzi-item${now ? ' now playing' : ''}" data-mi="${i}">
        <span class="grip" data-mgrip>${ic('grip')}</span><span class="idx">${i + 1}</span>${artHtml(s)}
        <div class="r-text"><div class="r-title">${esc(s.title)}</div><div class="r-sub">${now ? `Now playing · play ${Engine.st.rep} of ${x.times}` : esc(s.artist || 'Unknown artist') + (s.duration ? ' · ' + fmt(s.duration) : '')}</div></div>
        <span class="times-pill" title="Times this song plays"><button data-mt="-1" aria-label="Play fewer times">${ic('minus')}</button><b>${x.times}×</b><button data-mt="1" aria-label="Play more times">${ic('plus')}</button></span>
        <button class="ibtn" data-mrm aria-label="Remove">${ic('close')}</button></div>`;
    }).join('');
  }

  function render() {
    const { plays, secs } = totals();
    el.dataset.tab = tab;
    el.innerHTML = `<div class="muzi-head">
        <button class="ibtn" data-m="close" aria-label="Close Muzi">${ic('down')}</button>
        <div class="mt"><h2>${ic('muzi')} Muzi${draft.name ? ` <span class="muted" style="font-size:15px;font-weight:600">· ${esc(draft.name)}</span>` : ''}</h2><p>Choose songs and how many times each plays, then it moves on to the next.</p></div>
        <button class="btn sm" data-m="lists">${ic('list')} Saved</button>
        <button class="btn sm" data-m="save">${ic('save')} Save</button>
        ${draft.items.length ? `<button class="ibtn" data-m="clear" aria-label="Clear list" title="New / clear list">${ic('trash')}</button>` : ''}
      </div>
      <div class="muzi-tabs"><button class="chip${tab === 'pick' ? ' on' : ''}" data-m="tab-pick">${ic('search')} Pick songs</button><button class="chip${tab === 'list' ? ' on' : ''}" data-m="tab-list">${ic('muzi')} Your Muzi (${draft.items.length})</button></div>
      <div class="muzi-body">
        <div class="muzi-col pick"><div class="col-head"><h3>Pick songs</h3>
          <span class="def-times">New songs play <span class="times-pill"><button data-m="def-" aria-label="Less">${ic('minus')}</button><b id="defT">${defTimes()}×</b><button data-m="def+" aria-label="More">${ic('plus')}</button></span></span>
          <label class="muzi-search">${ic('search')}<input id="muziQ" type="search" placeholder="Search your songs" value="${esc(q)}" autocomplete="off"></label></div>
          <div class="scroll" id="muziPick">${pickRows()}</div></div>
        <div class="muzi-col list"><div class="col-head"><h3>Your Muzi list</h3>${draft.items.length ? `<button class="btn sm ghost" data-m="all1">All 1×</button><button class="btn sm ghost" data-m="shuffle">${ic('shuffle')} Mix order</button>` : ''}</div>
          <div class="scroll" id="muziList">${listRows()}</div></div>
      </div>
      <div class="muzi-foot"><div class="sum"><b>${draft.items.length} song${draft.items.length === 1 ? '' : 's'} · ${plays} play${plays === 1 ? '' : 's'}</b>${secs ? 'About ' + fmtLong(secs) : ''}${live() ? ' · <span style="color:var(--accent)">playing now</span>' : ''}</div>
        <label class="def-times" title="Start again from the first song when the list ends"><label class="switch"><input type="checkbox" id="muziLoop"${draft.loop ? ' checked' : ''}><i></i></label> Loop list</label>
        <button class="btn primary" data-m="play"${draft.items.length ? '' : ' disabled'}>${ic('play')} Play Muzi</button></div>`;
    const qi = $('#muziQ', el);
    qi.oninput = () => { q = qi.value; shown = 150; $('#muziPick', el).innerHTML = pickRows(); };
    $('#muziLoop', el).onchange = e => { draft.loop = e.target.checked; save(); if (live()) Engine.setRepeat(draft.loop ? 'all' : 'off'); };
    badge();
  }
  function refreshList() { const sc = $('#muziList', el); if (!sc) return render(); const y = sc.scrollTop; render(); $('#muziList', el).scrollTop = y; }

  function pushLiveTimes() { if (liveMatches()) draft.items.forEach((x, i) => { if (Engine.st.queue[i].times !== x.times) Engine.setTimes(i, x.times); }); }

  el.addEventListener('click', async e => {
    const m = e.target.closest('[data-m]')?.dataset.m;
    if (m) {
      if (m === 'close') close();
      if (m === 'tab-pick' || m === 'tab-list') { tab = m.slice(4); el.dataset.tab = tab; $$('.muzi-tabs .chip', el).forEach(c => c.classList.toggle('on', c.dataset.m === m)); }
      if (m === 'def-' || m === 'def+') { S.settings.muziDefault = Math.max(1, Math.min(99, defTimes() + (m === 'def+' ? 1 : -1))); App.saveSettings(); $('#defT', el).textContent = defTimes() + '×'; }
      if (m === 'more') { shown += 150; $('#muziPick', el).innerHTML = pickRows(); }
      if (m === 'all1') { draft.items.forEach(x => x.times = 1); save(); pushLiveTimes(); refreshList(); }
      if (m === 'shuffle') { const a = draft.items; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } save(); refreshList(); }
      if (m === 'clear') { if (await App.confirm2('Start a new Muzi list?', 'The current list will be cleared. Saved lists are kept.', 'Clear')) { draft = { key: uid(), id: null, name: '', items: [] }; save(); tab = 'pick'; render(); } }
      if (m === 'save') saveList();
      if (m === 'lists') savedLists();
      if (m === 'play') play();
      return;
    }
    const pick = e.target.closest('[data-pick]');
    if (pick) {
      draft.items.push({ id: pick.dataset.pick, times: defTimes() }); save(); badge();
      const y = $('#muziPick', el).scrollTop; refreshList(); $('#muziPick', el).scrollTop = y;
      toast(`Added · plays ${defTimes()}×`, 1100); return;
    }
    const row = e.target.closest('[data-mi]'); if (!row) return;
    const i = +row.dataset.mi;
    const mt = e.target.closest('[data-mt]');
    if (mt) { const x = draft.items[i]; x.times = Math.max(1, Math.min(99, x.times + +mt.dataset.mt)); save(); pushLiveTimes(); row.querySelector('.times-pill b').textContent = x.times + '×'; updateFoot(); return; }
    if (e.target.closest('[data-mrm]')) { draft.items.splice(i, 1); save(); refreshList(); return; }
    const pill = e.target.closest('.times-pill b');
    if (pill) { const v = parseInt(await App.prompt2('Play this song how many times?', String(draft.items[i].times))); if (v > 0) { draft.items[i].times = Math.min(99, v); save(); pushLiveTimes(); refreshList(); } }
  });
  // tap the number to type a count
  el.addEventListener('dblclick', e => { const b = e.target.closest('.muzi-item .times-pill b'); if (b) b.click(); });
  function updateFoot() { const { plays, secs } = totals(); const sum = $('.muzi-foot .sum', el); if (sum) sum.innerHTML = `<b>${draft.items.length} song${draft.items.length === 1 ? '' : 's'} · ${plays} play${plays === 1 ? '' : 's'}</b>${secs ? 'About ' + fmtLong(secs) : ''}${live() ? ' · <span style="color:var(--accent)">playing now</span>' : ''}`; }

  App.makeSortable(el, '[data-mi]', '[data-mgrip]', (from, to) => { const [x] = draft.items.splice(from, 1); draft.items.splice(to, 0, x); save(); refreshList(); });

  function play() {
    if (!draft.items.length) return;
    App.S.from = 'Muzi';
    const shuffleWas = Engine.st.shuffle;
    if (shuffleWas) Engine.setShuffle(false);
    Engine.setRepeat(draft.loop ? 'all' : 'off');
    Engine.setQueue(draft.items.map(x => ({ id: x.id, times: x.times })), 0, { muzi: { key: draft.key, name: draft.name || 'Muzi list' }, keepOrder: true });
    toast(`Muzi started · ${totals().plays} plays`, 1800);
    close();
    setTimeout(() => document.getElementById('miniOpen').click(), 350);
  }

  async function saveList() {
    if (!draft.items.length) { toast('Add songs first'); return; }
    const name = await App.prompt2(draft.id ? 'Save Muzi list' : 'Name this Muzi list', draft.name || 'My Muzi ' + (S.muziLists.length + 1));
    if (!name) return;
    if (!draft.id || name !== draft.name && !S.muziLists.find(m => m.id === draft.id)) draft.id = uid();
    draft.name = name;
    const rec = { id: draft.id, key: draft.key, name, items: draft.items.map(x => ({ ...x })), loop: !!draft.loop, updatedAt: Date.now() };
    S.muziLists = [rec, ...S.muziLists.filter(m => m.id !== rec.id)];
    await DB.put('muzi', rec); save(); toast(`Saved “${name}”`); render();
    if (Engine.st.muzi && Engine.st.muzi.key === draft.key) Engine.st.muzi.name = name;
  }
  function savedLists() {
    if (!S.muziLists.length) { toast('No saved Muzi lists yet. Build a list and tap Save.'); return; }
    const sh = App.openSheet(`${App.sheetHead('Saved Muzi lists')}<div class="menu">${S.muziLists.map(m => `<button data-load="${m.id}"><span class="art sm" style="${App.phStyle(m.name)}">${ic('muzi')}</span><span style="flex:1;min-width:0"><b>${esc(m.name)}</b><br><small class="muted">${m.items.length} songs · ${m.items.reduce((a, x) => a + x.times, 0)} plays</small></span><span class="ibtn" data-del="${m.id}" aria-label="Delete">${ic('trash')}</span></button>`).join('')}</div>`);
    sh.onclick = async e => {
      const del = e.target.closest('[data-del]');
      if (del) { e.stopPropagation(); const m = S.muziLists.find(x => x.id === del.dataset.del); S.muziLists = S.muziLists.filter(x => x !== m); await DB.del('muzi', m.id); del.closest('button').remove(); toast('Deleted'); return; }
      const b = e.target.closest('[data-load]'); if (!b) return;
      const m = S.muziLists.find(x => x.id === b.dataset.load);
      draft = { key: m.key || m.id, id: m.id, name: m.name, loop: m.loop, items: m.items.filter(x => S.songs.has(x.id)).map(x => ({ ...x })) };
      save(); App.closeSheet(); tab = 'list'; setTimeout(render, 30);
    };
  }

  function syncLive() {
    if (!isOpen) return;
    const lv = liveMatches();
    $$('[data-mi]', el).forEach(r => {
      const i = +r.dataset.mi; const now = lv && Engine.st.index === i; r.classList.toggle('now', now); r.classList.toggle('playing', now);
      const sub = r.querySelector('.r-sub'); const s = S.songs.get(draft.items[i]?.id);
      if (sub && s) sub.textContent = now ? `Now playing · play ${Engine.st.rep} of ${draft.items[i].times}` : (s.artist || 'Unknown artist') + (s.duration ? ' · ' + fmt(s.duration) : '');
    });
  }

  return { init, add, open, close, syncLive, isOpen: () => isOpen };
})();
