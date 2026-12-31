// Spielleitung. Laeuft im Browser des Gastgebers, alle anderen Handys schicken nur ihre Zuege.
import { SONGS } from './songs.js';
export const STAGES = [{ s: 5, p: 3 }, { s: 15, p: 2 }, { s: 30, p: 1 }];
const ONLY = 'Hier wird an einem Gerät gespielt. Die Spielleitung tippt für alle.';
const MAXP = 10, COLORS = 10;
const clients = new Set(); let code = 'AAAA', find = async () => null, keep = () => {}, S = null, job = 0;
const text = (v, d) => String(v ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16) || d;
const fresh = () => ({ code, phase: 'lobby', players: [], nextId: 1, host: null, opts: { goal: 15, cat: 'all', from: 1950, audio: 'host', mode: 'phones' }, seen: [], deck: [], turn: null, song: null, stage: 0, pick: null, result: null, round: 1, winners: [] });

export const configure = o => { if (o.resolve) find = o.resolve; if (o.keep) keep = o.keep; if (o.code) { code = o.code; S = o.saved || fresh(); S.code = code; } };
export const run = () => { const g = ++job; if (S.phase === 'listen' && !S.song.ready) prepare(S.song.key); return () => { if (g === job) job++; }; };
export const closeAll = () => { clients.clear(); S = null; job++; };
export const renameRoom = c => { code = c; if (S) { S.code = c; sync(); } };
export function connect(out) {
  const c = { out, token: null }; clients.add(c);
  return {
    receive(raw) { let m; try { m = JSON.parse(raw); } catch { return; } if (S && m && typeof m === 'object' && clients.has(c)) handle(c, m); },
    close() { clients.delete(c); if (S) { if (S.phase === 'lobby') S.players = S.players.filter(p => p.token !== c.token || online(p.token)); else settle(); sync(); } },
  };
}
const online = t => [...clients].some(c => c.token === t);
const byId = id => S.players.find(p => p.id === id);
const active = () => byId(S.turn);
const send = (c, m) => { try { c.out(JSON.stringify(m)); } catch {} };
const pool = () => SONGS.filter(s => (S.opts.cat === 'all' || s.cat === S.opts.cat) && s.year >= S.opts.from);
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };

function view(c) {
  const o = S.song, open = o && (S.phase === 'reveal' || o.read && S.phase !== 'lobby');
  return { t: 'state', code: S.code, phase: S.phase, opts: S.opts, songs: pool().length, isHost: c.token === S.host, turn: S.turn, stage: S.stage, pick: S.pick, round: S.round, winners: S.winners, result: S.phase === 'reveal' ? S.result : null, doubts: S.phase === 'check' ? Object.keys(S.doubts || {}).map(Number) : [], solo: solo(),
    players: S.players.map(p => ({ id: p.id, name: p.name, color: p.color, points: p.points, crate: p.crate, vetos: p.vetos, lives: p.lives, on: online(p.token), mine: p.token === c.token })),
    song: o && { n: o.n, ready: !!o.ready, read: !!o.read, url: S.phase === 'end' ? null : o.url || null, src: o.src, ...(open ? { title: o.title, artist: o.artist } : {}), ...(S.phase === 'reveal' ? { year: o.year, deezer: o.deezer } : {}) } };
}
function sync() { if (!S) return; for (const c of clients) if (c.token) send(c, view(c)); keep(S); }
const solo = () => S.phase !== 'lobby' && S.players.length === 1;
const addPlayer = (token, name) => { if (S.players.length >= MAXP) return null; const used = S.players.map(p => p.color); let color = 0; while (used.includes(color) && color < COLORS - 1) color++; const p = { id: S.nextId++, token, name, color, points: 0, crate: [], vetos: 3, lives: 3 }; S.players.push(p); return p; };

const draw = () => { if (!S.deck.length) { const all = pool().map(s => s.key), used = new Set(S.players.flatMap(p => p.crate.map(s => s.artist + '|' + s.title))); const rest = all.filter(k => !used.has(k) && k !== S.song?.key); if (!rest.length) return null; const neu = rest.filter(k => !S.seen.includes(k)); if (!neu.length) S.seen = []; S.deck = shuffle(neu.length ? neu : rest); } const k = S.deck.pop(); S.seen.push(k); return SONGS.find(s => s.key === k); };
const bare = s => ({ title: s.title, artist: s.artist, year: s.year });
function start() {
  S.deck = []; S.song = null; S.round = 1; S.winners = []; S.phase = 'listen';
  for (const p of S.players) Object.assign(p, { points: 0, vetos: 3, lives: 3, crate: [] });
  for (const p of S.players) p.crate = [bare(draw())];
  S.turn = S.players[0].id; newSong();
}
function newSong() { const s = draw(); if (!s) return finish(); Object.assign(S, { phase: 'listen', stage: 0, pick: null, result: null, doubts: {}, song: { ...s, n: (S.song?.n || 0) + 1 } }); prepare(s.key); }
async function prepare(key, tries = 0) {
  const g = job; sync(); let r = null; try { r = await find(SONGS.find(s => s.key === key)); } catch {}
  if (g !== job || !S || S.song?.key !== key || S.phase !== 'listen') return;
  if (r) Object.assign(S.song, r, { ready: true });
  else if (tries < 2 && navigator.onLine !== false) { const s = draw(); if (s) { S.song = { ...s, n: S.song.n }; return prepare(s.key, tries + 1); } Object.assign(S.song, { ready: true, read: true }); }
  else Object.assign(S.song, { ready: true, read: true }); // kein Ton zu bekommen: Titel zeigen, Jahr raten
  sync();
}
const fits = (crate, slot, y) => (slot === 0 || crate[slot - 1].year <= y) && (slot === crate.length || crate[slot].year >= y);
const one = () => S.opts.mode === 'one'; // ein Geraet fuer alle, die Spielleitung tippt
const judges = () => { const a = active(); if (one()) return S.players.filter(p => p !== a && p.vetos > 0); return S.players.filter(p => p.token !== a.token && online(p.token) && (p.vetos > 0 || p.id in S.doubts)); };
function settle() { if (S.phase === 'check' && (one() ? !judges().length : judges().every(p => p.id in S.doubts))) reveal(); }
function reveal() {
  const p = active(), ok = fits(p.crate, S.pick, S.song.year), pts = !ok ? 0 : S.song.read ? 1 : STAGES[Math.max(0, S.stage - 1)].p, caught = [];
  if (ok) { p.points += pts; p.crate.splice(S.pick, 0, bare(S.song)); } else if (solo()) p.lives--;
  for (const [id, no] of Object.entries(S.doubts)) { const q = byId(+id); if (!no || !q) continue; if (ok) q.vetos--; else { q.points++; caught.push(q.id); } }
  S.result = { ok, pts, caught, bonus: false, at: S.pick }; S.phase = 'reveal';
}
function finish() { const top = Math.max(...S.players.map(p => p.points)); S.winners = S.players.filter(p => p.points === top).map(p => p.id); S.phase = 'end'; sync(); }
function next() {
  if (solo()) { if (S.players[0].lives <= 0) return finish(); S.round++; return newSong(); }
  const i = S.players.findIndex(p => p.id === S.turn), after = S.players.slice(i + 1).find(p => online(p.token));
  if (!after) { if (S.players.some(p => p.points >= S.opts.goal)) return finish(); S.round++; }
  S.turn = (after || S.players.find(p => online(p.token)) || S.players[0]).id; newSong();
}

function handle(c, m) {
  if (m.t === 'ping') return send(c, { t: 'pong' });
  if (m.t === 'hello') {
    c.token = String(m.token || '').slice(0, 40); if (!c.token) return; S.host ||= c.token;
    if (one() && c.token !== S.host) { c.token = null; return send(c, { t: 'err', m: ONLY }); }
    if (!S.players.some(p => p.token === c.token)) { if (S.phase !== 'lobby' && S.players.length < MAXP && S.phase !== 'end') { const p = addPlayer(c.token, text(m.name, 'Gast')), s = draw(); if (s) p.crate = [bare(s)]; } else if (!addPlayer(c.token, text(m.name, 'Gast'))) return send(c, { t: 'err', m: 'Der Raum ist voll.' }); }
    return sync();
  }
  if (!c.token) return;
  const boss = c.token === S.host, a = active(), mine = a?.token === c.token, may = mine || boss && a && !online(a.token);
  switch (m.t) {
    case 'add': if (S.phase === 'lobby') addPlayer(c.token, text(m.name, 'Gast ' + (S.players.length + 1))); break;
    case 'name': { const p = byId(m.id); if (p?.token === c.token) p.name = text(m.name, p.name); break; }
    case 'drop': { const p = byId(m.id); if (p && S.phase === 'lobby' && (p.token === c.token || boss) && S.players.length > 1) S.players = S.players.filter(q => q !== p); break; }
    case 'opts': if (boss && S.phase === 'lobby') { const o = m.o || {}; if ([10, 15, 25].includes(o.goal)) S.opts.goal = o.goal; if (['all', 'int', 'de'].includes(o.cat)) S.opts.cat = o.cat; if ([1950, 1980, 2000].includes(o.from)) S.opts.from = o.from; if (['host', 'all'].includes(o.audio)) S.opts.audio = o.audio;
      if (o.mode === 'phones') S.opts.mode = 'phones';
      if (o.mode === 'one' && !one()) { S.opts.mode = 'one'; for (const p of S.players) p.token = S.host; for (const x of clients) if (x.token && x.token !== S.host) { x.token = null; send(x, { t: 'err', m: ONLY }); } } } break;
    case 'start': if (boss && S.phase === 'lobby') start(); break;
    case 'play': if (mine && S.phase === 'listen' && S.song.url) { const st = m.stage | 0; if (st < 1 || st > 3 || st > S.stage + 1) return; S.stage = Math.max(S.stage, st); sync(); for (const x of clients) if (x.token && (S.opts.audio === 'all' || x.token === S.host)) send(x, { t: 'play', url: S.song.url, s: STAGES[st - 1].s }); return; } break;
    case 'broken': if (boss && S.phase === 'listen' && S.song.url === m.url) { const s = draw(); if (s) { S.stage = 0; S.pick = null; S.song = { ...s, n: S.song.n }; return prepare(s.key, 1); } } break;
    case 'pick': if (mine && S.phase === 'listen' && Number.isInteger(m.slot) && m.slot >= 0 && m.slot <= a.crate.length) S.pick = m.slot; break;
    case 'place': if (mine && S.phase === 'listen' && S.pick !== null && S.song.ready && (S.stage || S.song.read)) { S.phase = 'check'; S.doubts = {}; settle(); } break;
    case 'doubt': { const p = byId(m.id); if (one()) { if (S.phase === 'check' && boss && judges().includes(p)) { if (S.doubts[p.id]) delete S.doubts[p.id]; else S.doubts[p.id] = true; } break; } if (S.phase === 'check' && p?.token === c.token && judges().includes(p) && !(p.id in S.doubts)) { S.doubts[p.id] = !!m.no; settle(); } break; }
    case 'open': if (may && S.phase === 'check') reveal(); break;
    case 'bonus': if (mine && S.phase === 'reveal' && !S.song.read && !S.result.bonus) { S.result.bonus = true; a.points++; } break;
    case 'next': if (may && S.phase === 'reveal') return next(); break;
    case 'skip': if (boss && a && !online(a.token) && S.phase === 'listen') return next(); break;
    case 'again': if (boss && S.phase === 'end') { S.phase = 'lobby'; S.turn = null; S.song = null; S.players = S.players.filter(p => online(p.token)); } break;
    default: return;
  }
  sync();
}
