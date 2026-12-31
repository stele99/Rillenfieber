import { P2P } from './p2p.js';
import * as hub from './hub.js';
import * as sound from './sound.js';
const $ = s => document.querySelector(s), app = $('#app');
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const store = { get(k) { try { return JSON.parse(localStorage['rf_' + k] ?? 'null'); } catch { return null; } }, set(k, v) { try { v === null ? localStorage.removeItem('rf_' + k) : localStorage['rf_' + k] = JSON.stringify(v); } catch {} } };
let token = store.get('token'); if (!token) store.set('token', token = Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join(''));
const PC = ['#d63a22', '#0e6a62', '#f2b632', '#b52d80', '#2f56c6', '#3f8a33', '#7a4bc2', '#0f8597', '#a8561b', '#5b5560'];
const DEC = { 195: '#0e6a62', 196: '#d63a22', 197: '#f2b632', 198: '#b52d80', 199: '#2f56c6', 200: '#3f7f34', 201: '#7a4bc2', 202: '#0f7787' };
const decade = y => { const c = DEC[Math.floor(y / 10)] || '#5b5560'; return `--c:${c}${c === '#f2b632' ? ';--ct:#35123a' : ''}`; };

let st = null, busy = null, playing = false, blocked = null, shownTurn = null, joining = (new URLSearchParams(location.search).get('raum') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4), install = null, qr = ['', ''], pinger, lock, lastKey = '';
const myName = () => store.get('name') || '';

hub.configure({ resolve: sound.resolve, keep: s => store.set('room', { at: Date.now(), s }) });
const net = new P2P({
  opened() { busy = null; net.send({ t: 'hello', token, name: myName() || (net.local ? 'Gastgeber' : 'Gast') }); clearInterval(pinger); pinger = setInterval(() => net.send({ t: 'ping' }), 3000); wake(); },
  receive(raw) { let m; try { m = JSON.parse(raw); } catch { return; } got(m); },
  info: m => toast(m, 6000),
  failed(m) { reset(); toast(m, 7000); },
  lostLink() { busy = 'Verbindung verloren. Ich verbinde neu …'; draw(); },
  step(i, again) { busy = again && st ? 'Verbindung verloren. Ich verbinde neu …' : ['Verbinde …', 'Suche den Raum …', 'Raum gefunden …', 'Das Netz macht es schwer, ich versuche einen Umweg …'][i]; draw(); },
});
const send = m => net.send(m);
function reset() { clearInterval(pinger); sound.stop(); st = null; busy = null; playing = false; blocked = null; shownTurn = null; store.set('guest', null); history.replaceState(null, '', location.pathname); draw(); }
function got(m) {
  if (m.t === 'state') {
    const old = st; st = m; busy = null;
    if (!net.local) store.set('guest', { at: Date.now(), code: m.code });
    if (m.song?.url && plays() && m.phase === 'listen') sound.load(m.song.url);
    if (old && (old.song?.n !== m.song?.n || m.phase === 'end' || m.phase === 'lobby')) { sound.stop(); playing = false; blocked = null; }
    if (m.phase === 'end' && old?.phase !== 'end' && m.solo) { const p = m.players[0].points; m.record = p > (store.get('best') || 0); if (m.record) store.set('best', p); } else if (old?.record && m.phase === 'end') m.record = true;
    draw();
  } else if (m.t === 'play') play(m);
  else if (m.t === 'err') { net.close(); reset(); toast(m.m); }
}
async function play(m) {
  blocked = null; const r = await sound.play(m.url, m.s, on => { playing = on; draw(); });
  if (r === 'blocked') { blocked = m; draw(); } else if (r === 'broken') { if (st?.isHost) { toast('Diese Vorschau lädt nicht. Es kommt ein anderer Song.'); send({ t: 'broken', url: m.url }); } }
}
const plays = () => st.opts.audio === 'all' || st.isHost;
async function wake() { try { if (net.open && document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch {} }
document.addEventListener('visibilitychange', wake);
let tt; function toast(t, ms = 4000) { const e = $('#toast'); e.textContent = t; e.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('on'), ms); }

// ---------- Ansichten ----------
const seg = (key, opts, dis) => `<div class="seg" role="group">${opts.map(([v, t]) => `<button data-a="opt" data-k="${key}" data-v="${v}" aria-pressed="${st.opts[key] == v}" ${dis ? 'disabled' : ''}>${t}</button>`).join('')}</div>`;
const dot = p => `<span class="dot" style="--c:${PC[p.color]}"></span>`;
function vHome() {
  const saved = store.get('room'), alive = saved && saved.s.phase !== 'end' && Date.now() - saved.at < 6 * 36e5, guest = store.get('guest'), back = guest && Date.now() - guest.at < 6 * 36e5;
  const best = store.get('best');
  return `<section class="home" style="display:flex;flex-direction:column;flex:1"><div class="disc"></div>
  <header><h1>Rillen&shy;fieber</h1><p>Song hören. Jahr einordnen. Platten sammeln.</p></header>
  <label class="f" for="nm">Dein Name</label><input type="text" id="nm" maxlength="16" autocomplete="nickname" value="${esc(myName())}" placeholder="Zum Beispiel Alex">
  <div style="height:14px"></div>
  ${joining ? `<button class="btn" data-a="join">Raum ${joining} beitreten</button><button class="btn line" data-a="nojoin">Lieber selbst ein Spiel starten</button>` : `
  ${alive ? `<button class="btn dark" data-a="resume">Raum ${esc(saved.s.code)} fortsetzen</button>` : back ? `<button class="btn dark" data-a="rejoin" data-v="${esc(guest.code)}">Zurück in Raum ${esc(guest.code)}</button>` : ''}
  <button class="btn" data-a="create">Neues Spiel</button>
  <div class="row" style="margin-top:10px"><input type="text" class="code" id="cd" maxlength="4" placeholder="Code" aria-label="Raumcode" autocapitalize="characters" autocomplete="off"><button class="btn line" data-a="code">Beitreten</button></div>`}
  <button class="btn line" data-a="rules" style="margin-top:10px">Hilfe: So geht’s</button><footer><button class="link" data-a="probe">Ton testen</button>${install ? '<button class="link" data-a="install">Installieren</button>' : ''}${best ? `<span class="small" style="align-self:center">Solo-Rekord: ${best} Punkte</span>` : ''}</footer></section>`;
}
function vLobby() {
  const url = location.origin + location.pathname + '?raum=' + st.code, h = st.isHost, one = st.opts.mode === 'one';
  if (qr[0] !== url) { const q = qrcode(0, 'M'); q.addData(url); q.make(); qr = [url, q.createSvgTag({ cellSize: 4, margin: 1, scalable: true })]; }
  const n = st.players.length;
  return `<div class="top"><button class="link" data-a="leave">Verlassen</button><button class="link" data-a="rules">Hilfe</button></div>
  <label class="f">Wie spielt ihr?</label>${seg('mode', [['phones', 'Jeder am Handy'], ['one', 'Alle an einem Gerät']], !h)}
  ${one ? '<p class="small">Ein Tablet oder Handy für alle: Du tippst, die anderen sagen dir die Lücke und ihre Vetos an.</p>' : `<div class="room"><div class="qr">${qr[1]}</div><div><div class="big">${st.code}</div><p class="small">Mit dem Handy scannen oder den Code eingeben.</p><button class="link" data-a="share">Link teilen</button></div></div>`}
  <ul class="people">${st.players.map(p => `<li>${dot(p)}<span>${esc(p.name)}</span>${(p.mine || h) && n > 1 ? `<button class="x" data-a="drop" data-v="${p.id}" aria-label="${esc(p.name)} entfernen">×</button>` : ''}</li>`).join('')}</ul>
  ${n < 10 ? `<div class="row"><input type="text" id="add" maxlength="16" placeholder="Name" aria-label="Weitere Person an diesem Handy"><button class="btn line" data-a="add" style="flex:0 1 150px">Dazu</button></div><p class="small">${one ? 'Trag alle ein, die mitspielen. Leitest du nur, nimm deinen Namen mit × heraus.' : 'Hier trägst du Leute ein, die an deinem Handy mitspielen.'}</p>` : ''}
  <label class="f">Musik</label>${seg('cat', [['all', 'Gemischt'], ['int', 'Interna&shy;tional'], ['de', 'Deutsch']], !h)}
  <label class="f">Jahre</label>${seg('from', [[1950, 'Alle'], [1980, 'Ab 1980'], [2000, 'Ab 2000']], !h)}
  <label class="f">Punkteziel</label>${seg('goal', [[10, '10'], [15, '15'], [25, '25']], !h)}
  ${one ? '' : `<label class="f">Ton kommt aus</label>${seg('audio', [['host', 'Handy des Gastgebers'], ['all', 'allen Handys']], !h)}`}
  <p class="small">${st.songs} Songs in der Auswahl.${n === 1 ? ' Allein spielst du mit drei Leben, ohne Punkteziel.' : ''}</p>
  <div class="bar">${h ? `<button class="btn" data-a="start">${n === 1 ? 'Allein spielen' : `Mit ${n} Leuten starten`}</button>` : '<p style="margin:6px 0">Gleich geht’s los, der Gastgeber startet das Spiel.</p>'}</div>`;
}
const tri = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5v17L21 12z"/></svg>', armSvg = '<svg viewBox="0 0 10 64" preserveAspectRatio="none"><path d="M5 5v46" stroke="#f6d3da" stroke-width="2.6"/><circle cx="5" cy="5" r="5" fill="#f2b632"/><rect x="1.5" y="49" width="7" height="12" rx="1.5" fill="#f2b632"/></svg>';
function vGame() {
  const s = st, a = s.players.find(p => p.id === s.turn), mine = a.mine, local = s.players.filter(p => p.mine).length, so = s.song, o = s.phase === 'reveal', r = s.result, solo = s.solo, one = s.opts.mode === 'one' && !solo;
  if (mine && local > 1 && !one && s.phase === 'listen' && shownTurn !== so.n) return `<div class="center"><div class="disc" style="--label:${PC[a.color]}"></div><h2>${esc(a.name)} ist dran</h2><p>${a.points} Punkte. Gib das Handy weiter.</p><div style="height:14px"></div><button class="btn" data-a="mine">Los geht’s</button></div>`;
  const head = `<div class="top"><button class="link" data-a="leave">Verlassen</button><span class="small">${solo ? `Song ${s.round}, noch ${a.lives} ${a.lives === 1 ? 'Leben' : 'Leben'}` : `${one ? '' : `Raum ${s.code}, `}Runde ${s.round}, Ziel ${s.opts.goal}`}</span></div>
  <div class="score">${s.players.map(p => `<span class="pl ${p === a ? 'now' : ''} ${p.on ? '' : 'off'}">${dot(p)}${esc(p.name)} <b>${p.points}</b></span>`).join('')}</div>`;
  const canPlay = mine && s.phase === 'listen' && so.ready && so.url;
  let side;
  if (o) side = `<div><div class="yr">${so.year}</div><div class="say">${esc(so.title)}<br>${esc(so.artist)}</div></div>`;
  else if (!so.ready) side = '<div class="say">Die nächste Platte wird aufgelegt …</div>';
  else if (so.read) side = `<div class="say">${esc(so.title)}<br>${esc(so.artist)}<br><span style="font-weight:500;font-size:16px">Kein Ton verfügbar. Rate das Jahr für 1 Punkt.</span></div>`;
  else side = `<div class="needles">${hub.STAGES.map((g, i) => `<button class="needle ${s.stage === i + 1 ? 'used' : ''}" data-a="play" data-v="${i + 1}" ${canPlay && i <= s.stage ? '' : 'disabled'}>${g.s} s <small>${g.p} ${g.p === 1 ? 'Punkt' : 'Punkte'}</small></button>`).join('')}</div>`;
  const deck = `<div class="deck"><button class="plate" data-a="play" data-v="${Math.max(1, s.stage)}" ${canPlay ? '' : 'disabled'} aria-label="Song abspielen"><div class="disc ${playing ? 'spin' : ''}" style="--label:${PC[a.color]}"></div>${canPlay && !playing ? `<i>${tri}</i>` : ''}<span class="arm ${playing ? 'on' : ''}">${armSvg}</span></button>${side}</div>`;
  const c = a.crate, pickable = mine && s.phase === 'listen', slotText = i => c.length === 0 ? 'Hier' : i === 0 ? `vor ${c[0].year}` : i === c.length ? `nach ${c[i - 1].year}` : c[i - 1].year === c[i].year ? `auch ${c[i].year}` : `${c[i - 1].year} bis ${c[i].year}`;
  const slot = i => o ? (!r.ok && r.at === i ? `<li><div class="slot on bad">Tipp lag hier</div></li>` : '<li class="gap"></li>') : pickable ? `<li><button class="slot ${s.pick === i ? 'on' : ''}" data-a="pick" data-v="${i}" aria-pressed="${s.pick === i}">${slotText(i)}</button></li>` : s.pick === i ? `<li><div class="slot on">${slotText(i)}</div></li>` : '<li class="gap"></li>';
  let list = ''; c.forEach((x, i) => { list += slot(i) + `<li class="sleeve ${o && r.ok && r.at === i ? 'neu' : ''}" style="${decade(x.year)}"><div class="yr">${x.year}</div><span>${esc(x.title)}<small>${esc(x.artist)}</small></span></li>`; }); list += slot(c.length);
  // Aktionsleiste
  let bar = ''; const boss = s.isHost && !a.on;
  if (blocked && s.phase === 'listen') bar = '<button class="btn dark" data-a="unblock">Ton auf diesem Handy einschalten</button>';
  else if (s.phase === 'listen') bar = mine ? (s.pick === null ? `<p style="margin:6px 0">${!so.ready ? 'Einen Moment …' : s.stage || so.read ? 'Tippe auf die Lücke, in die der Song gehört.' : 'Leg die Platte auf: Tippe auf den Plattenspieler.'}</p>` : `<button class="btn" data-a="place" ${s.stage || so.read ? '' : 'disabled'}>${s.stage || so.read ? 'Hier einsortieren' : 'Erst anhören'}</button>`) : boss ? `<p>${esc(a.name)} ist nicht verbunden.</p><button class="btn" data-a="skip">Überspringen</button>` : `<p style="margin:6px 0">${esc(a.name)} ist dran. Schon eine Idee?</p>`;
  else if (s.phase === 'check' && one) {
    const can = s.players.filter(p => p !== a && p.vetos > 0);
    bar = `<p>Wer legt ein Veto ein?</p><div class="vetos">${can.map(p => `<button data-a="doubt" data-v="${p.id}" data-no="1" aria-pressed="${s.doubts.includes(p.id)}">${dot(p)}${esc(p.name)} <small>noch ${p.vetos}</small></button>`).join('')}</div><button class="btn" data-a="open">${s.doubts.length ? 'Auflösen' : 'Kein Veto, auflösen'}</button>`;
  } else if (s.phase === 'check') {
    const todo = s.players.filter(p => p.mine && !mine && p.vetos > 0 && !s.doubts.includes(p.id))[0];
    bar = todo ? `<p>${local > 1 ? esc(todo.name) + ': ' : ''}Stimmt die Stelle? Noch ${todo.vetos} ${todo.vetos === 1 ? 'Veto' : 'Vetos'}.</p><div class="row"><button class="btn dark" data-a="doubt" data-v="${todo.id}" data-no="1">Veto</button><button class="btn line" style="margin:0" data-a="doubt" data-v="${todo.id}">Passt</button></div>` : mine || boss ? `<p>Die anderen überlegen, ob sie zweifeln.</p><button class="btn" data-a="open">Jetzt auflösen</button>` : '<p style="margin:6px 0">Gleich wird aufgelöst.</p>';
  } else if (o) {
    const bye = r.caught.map(i => esc(s.players.find(p => p.id === i)?.name || '')).join(', ');
    bar = `<p>${r.ok ? `Richtig! ${r.pts} ${r.pts === 1 ? 'Punkt' : 'Punkte'} für ${esc(a.name)}.` : `Daneben. ${solo ? (a.lives ? `Noch ${a.lives} Leben.` : 'Das war das letzte Leben.') : 'Keine Punkte.'}`}${bye ? ` Gut gezweifelt, je 1 Punkt: ${bye}.` : ''}${r.bonus ? ' Dazu 1 Punkt für Titel und Interpret.' : ''}</p>` + (mine && !so.read && !r.bonus ? '<button class="btn line" data-a="bonus">Titel und Interpret gewusst: +1</button>' : '') + (mine || boss ? `<button class="btn" data-a="next">${solo && !a.lives ? 'Zum Ergebnis' : 'Nächste Platte'}</button>` : '');
  }
  const q = o && encodeURIComponent(so.artist + ' ' + so.title);
  const links = o ? `<div class="links" style="margin:-6px 0 14px"><a href="https://open.spotify.com/search/${q}" target="_blank" rel="noopener">In Spotify öffnen</a><a href="${esc(/^https:\/\/www\.deezer\.com\//.test(so.deezer || '') ? so.deezer : 'https://www.deezer.com/search/' + q)}" target="_blank" rel="noopener">In Deezer öffnen</a></div>` : '';
  return `${head}<div class="play"><div class="left">${one && s.phase === 'listen' ? `<h2>${esc(a.name)} ist dran</h2>` : ''}${deck}${links}</div><div><h2>${mine && local === 1 && !one ? 'Deine Kiste' : 'Kiste von ' + esc(a.name)}</h2><ul class="crate">${list}</ul></div></div><div class="bar">${bar}</div>`;
}
function vEnd() {
  const win = st.players.filter(p => st.winners.includes(p.id)), sorted = [...st.players].sort((a, b) => b.points - a.points);
  return `<div class="center" style="text-align:left"><div class="disc spin" style="--label:${PC[win[0].color]}"></div><h1 style="font-size:46px">${st.solo || st.players.length === 1 ? `${win[0].points} Punkte` : win.length > 1 ? 'Unent&shy;schieden!' : esc(win[0].name) + ' gewinnt!'}</h1>
  ${st.players.length === 1 ? `<p>${st.record ? 'Neuer Rekord!' : `Dein Rekord steht bei ${store.get('best') || 0}.`} ${win[0].crate.length} Platten in der Kiste.</p>` : `<ul class="people">${sorted.map(p => `<li>${dot(p)}<span>${esc(p.name)}</span><span class="pts">${p.points}</span></li>`).join('')}</ul>`}
  <div style="height:14px"></div>${st.isHost ? '<button class="btn" data-a="again">Noch eine Runde</button>' : '<p>Der Gastgeber kann eine neue Runde starten.</p>'}<button class="btn line" data-a="leave">Verlassen</button></div>`;
}
// Nicht neu zeichnen, solange ein Finger auf dem Schirm liegt, sonst ginge das Tippen verloren.
let down = false, due = false, html = '';
addEventListener('pointerdown', () => { down = true; }, true);
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => setTimeout(() => { down = false; if (due) draw(); }, 30), true);
function draw() {
  if (down) { due = true; return; } due = false;
  const f = document.activeElement?.id, keep = f && app.contains(document.activeElement) ? [f, document.activeElement.value, document.activeElement.selectionStart] : null, vals = [...app.querySelectorAll('input')].map(i => [i.id, i.value]), sc = $('.score')?.scrollLeft || 0;
  const key = busy ? 'busy' : !st ? 'home' : st.phase === 'lobby' || st.phase === 'end' ? st.phase : 'g' + st.song.n + shownTurn;
  const neu = busy ? `<div class="center"><div class="disc spin"></div><h2>Moment</h2><p>${esc(busy)}</p><button class="btn line" data-a="leave" style="margin-top:20px">Abbrechen</button></div>` : !st ? vHome() : st.phase === 'lobby' ? vLobby() : st.phase === 'end' ? vEnd() : vGame();
  if (neu === html) return; app.innerHTML = html = neu;
  if (key === lastKey) { for (const [i, v] of vals) { const e = i && document.getElementById(i); if (e) e.value = v; } if (keep) { const e = document.getElementById(keep[0]); if (e) { e.focus({ preventScroll: true }); try { e.setSelectionRange(keep[2], keep[2]); } catch {} } } if ($('.score')) $('.score').scrollLeft = sc; }
  else { scrollTo(0, 0); if (lastKey === 'home' && key === 'lobby') $('#toast').classList.remove('on'); }
  lastKey = key; app.classList.toggle('wide', key[0] === 'g');
}

// ---------- Eingaben ----------
const takeName = () => { const v = $('#nm')?.value.trim(); if (!v) { toast('Trag zuerst deinen Namen ein.'); $('#nm')?.focus(); return false; } store.set('name', v); return true; };
const goJoin = code => { if (!takeName()) return; joining = ''; busy = 'Verbinde …'; draw(); net.join(code); };
const act = {
  create() { if (takeName()) { st = null; net.host(); } },
  resume() { if (takeName()) { const r = store.get('room'); net.host(r.s); } },
  join() { goJoin(joining); }, rejoin(d) { goJoin(d.v); },
  code() { const c = $('#cd').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length !== 4) return toast('Der Raumcode hat vier Buchstaben.'); goJoin(c); },
  nojoin() { joining = ''; history.replaceState(null, '', location.pathname); draw(); },
  leave() { if (st && !['lobby', 'end'].includes(st.phase) && !leaveArmed) { leaveArmed = true; setTimeout(() => leaveArmed = false, 3500); return toast(st.isHost && st.players.some(p => !p.mine) ? 'Dann endet das Spiel für alle. Zum Verlassen noch einmal tippen.' : 'Zum Verlassen noch einmal tippen.', 3500); } leaveArmed = false; if (net.local) store.set('room', null); net.close(); if (st?.isHost) store.set('room', null); reset(); },
  rules() { $('#rules').showModal(); $('.helptext').scrollTop = 0; },
  async probe(d, b) { b.textContent = 'Teste …'; b.disabled = true; const r = await sound.probe(), hit = r.Deezer || r.Apple; const ok = Object.entries(r).map(([k, v]) => `${k}: ${v ? 'geht' : 'geht nicht'}`).join(', '); toast(hit ? ok + '. Du hörst jetzt kurz Musik.' : ok + '. Ohne Ton spielt ihr mit Titel und Interpret.', 7000); if (hit && !st) { const p = await sound.play(hit.url, 5); if (p === 'blocked') toast('Tippe noch einmal auf „Ton testen“.'); if (p === 'broken') toast('Die Vorschau wurde gefunden, lässt sich aber nicht abspielen.'); } if (b.isConnected) { html = ''; b.textContent = 'Ton testen'; b.disabled = false; } },
  async install() { const p = install; install = null; await p.prompt(); draw(); },
  async share() { const url = location.origin + location.pathname + '?raum=' + st.code; try { if (navigator.share) await navigator.share({ title: 'Rillenfieber', text: `Spiel mit! Raumcode ${st.code}`, url }); else { await navigator.clipboard.writeText(url); toast('Link kopiert.'); } } catch (e) { if (e.name !== 'AbortError') toast(url, 9000); } },
  add() { const e = $('#add'), v = e.value.trim(); if (!v) return toast('Trag einen Namen ein.'); e.value = ''; send({ t: 'add', name: v }); },
  drop(d) { send({ t: 'drop', id: +d.v }); },
  opt(d) { send({ t: 'opts', o: { [d.k]: isNaN(d.v) ? d.v : +d.v } }); },
  start() { send({ t: 'start' }); }, mine() { shownTurn = st.song.n; draw(); },
  play(d) { send({ t: 'play', stage: +d.v }); }, unblock() { const m = blocked; blocked = null; play(m); },
  pick(d) { send({ t: 'pick', slot: +d.v }); }, place() { send({ t: 'place' }); }, open() { send({ t: 'open' }); },
  doubt(d) { send({ t: 'doubt', id: +d.v, no: !!d.no }); }, bonus() { send({ t: 'bonus' }); }, next() { send({ t: 'next' }); }, skip() { send({ t: 'skip' }); }, again() { send({ t: 'again' }); },
};
let leaveArmed = false;
app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; sound.unlock(); act[b.dataset.a]?.(b.dataset, b); });
app.addEventListener('keydown', e => { if (e.key !== 'Enter') return; if (e.target.id === 'add') act.add(); if (e.target.id === 'cd') act.code(); if (e.target.id === 'nm') e.target.blur(); });
addEventListener('beforeinstallprompt', e => { e.preventDefault(); install = e; if (!st && !busy) draw(); });
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
draw();
