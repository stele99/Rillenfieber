// Ton: 30-Sekunden-Vorschau von Deezer, ersatzweise Apple. Beide per JSONP, weil die Seite keinen eigenen Server hat.
const norm = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ß/g, 'ss').replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const BAD = /karaoke|tribute|cover|originally|made famous|remix|instrumental|live|nightcore|sped up|slowed|lullaby/i;
let n = 0;
const jsonp = (url, ms = 6000) => new Promise((ok, no) => {
  const cb = 'rfcb' + (++n), s = document.createElement('script');
  const end = f => v => { clearTimeout(t); s.remove(); window[cb] = () => {}; f(v); };
  const t = setTimeout(end(no), ms); window[cb] = end(ok); s.onerror = end(no); s.src = url + '&callback=' + cb; document.head.append(s);
});
const wanted = (song, title, artist) => {
  const a = norm(artist), b = norm(song.artist), t = norm(title.replace(/ - .*/, '')), w = norm(song.title);
  return (a.includes(b) || b.includes(a) && a) && (t === w || t.startsWith(w + ' ') || w.startsWith(t + ' ') && t.length > 3) && !(BAD.test(title) && !BAD.test(song.title));
};
async function deezer(song) {
  const q = encodeURIComponent(`${song.artist} ${song.title.replace(/\(.*?\)/g, '')}`);
  const r = await jsonp(`https://api.deezer.com/search?q=${q}&limit=15&output=jsonp`);
  const x = (r.data || []).find(d => d.preview && wanted(song, d.title, d.artist?.name || ''));
  return x && { url: x.preview, deezer: 'https://www.deezer.com/track/' + Number(x.id), src: 'Deezer' };
}
async function apple(song) {
  const q = encodeURIComponent(`${song.artist} ${song.title.replace(/\(.*?\)/g, '')}`);
  const r = await jsonp(`https://itunes.apple.com/search?term=${q}&country=DE&media=music&entity=song&limit=15`);
  const x = (r.results || []).find(d => d.previewUrl && wanted(song, d.trackName || '', d.artistName || ''));
  return x && { url: x.previewUrl, src: 'Apple' };
}
export async function resolve(song) {
  if (navigator.onLine === false) return null;
  for (const f of [deezer, apple]) try { const r = await f(song); if (r && /^https?:/.test(r.url)) return r; } catch {}
  return null;
}
export async function probe() {
  const song = { title: '99 Luftballons', artist: 'Nena' }, out = {};
  await Promise.all([['Deezer', deezer], ['Apple', apple]].map(async ([k, f]) => { try { out[k] = await f(song) || null; } catch { out[k] = null; } }));
  return out;
}

const el = new Audio(); el.preload = 'auto'; el.playsInline = true;
let unlocked = false, stopAt = 0, timer, run = 0;
const silence = () => { const b = new Uint8Array(44 + 800), v = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => b[o + i] = c.charCodeAt(0)); w(0, 'RIFF'); v.setUint32(4, 836, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, 800, true); b.fill(128, 44); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); };
// Handys erlauben Ton erst nach einer Beruehrung: beim ersten Tippen kurz Stille abspielen.
export function unlock() { if (unlocked) return; unlocked = true; if (el.src) return; el.src = silence(); el.play().catch(() => { unlocked = false; }); }
export function load(url) { if (el.dataset.url !== url) { stop(); el.dataset.url = url; el.src = url; el.load(); } }
export function stop() { run++; clearInterval(timer); el.pause(); }
export async function play(url, seconds, on) {
  load(url); clearInterval(timer); const r = ++run;
  if ('mediaSession' in navigator) try { navigator.mediaSession.metadata = new MediaMetadata({ title: 'Welches Jahr?', artist: 'Rillenfieber' }); } catch {}
  el.volume = 1; try { el.currentTime = 0; } catch {}
  try { await el.play(); } catch (e) { if (r !== run) return 'ok'; return e.name === 'NotAllowedError' ? 'blocked' : e.name === 'AbortError' ? 'ok' : 'broken'; }
  if (r !== run) return 'ok'; on?.(true);
  timer = setInterval(() => {
    if (r !== run) return; const left = seconds - el.currentTime;
    if (left < .5) el.volume = Math.max(0, Math.min(1, left * 2)); // iPhone ignoriert die Lautstaerke, dort stoppt es einfach
    if (left <= 0 || el.ended) { stop(); on?.(false); }
  }, 60);
  return 'ok';
}
