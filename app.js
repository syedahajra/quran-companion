// Qur'an listening companion. Paste a link: it reads the title, finds that surah and reciter in open
// recitation libraries, and plays each ayah followed by its narrated translation. Works with the screen off.
{
const $ = id => document.getElementById(id), { surahs, reciters, known } = window.QURAN, A = $('a');
const VOICE = { en: 'https://everyayah.com/data/English/Sahih_Intnl_Ibrahim_Walk_192kbps/', ur: 'https://everyayah.com/data/translations/urdu_shamshad_ali_khan_46kbps/' };
const pad = n => String(n).padStart(3, '0'), KEY = 'quran-companion-2', STORE = 'quran-audio';
let D = { list: [], group: 1, lang: 'en' }; try { D = { ...D, ...JSON.parse(localStorage.getItem(KEY)) }; } catch {}
// Each special recitation gets a card once, so one you remove stays removed.
D.added = D.added || (D.list.length ? [14] : []);
for (const [n, r] of [[14, 'hussein-al-azzam'], [19, 'hussein-al-azzam'], [23, 'yasser-ad-dussary']]) {
  if (D.added.includes(n)) continue;
  D.added.push(n); if (!D.list.some(x => x.surah === n && x.reciter === r)) D.list.push({ surah: n, reciter: r, pos: 0, fav: false });
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch {} };
const surah = n => surahs[n - 1], reciter = id => reciters.find(r => r.id === id), has = (r, n) => !r.surahs || r.surahs.includes(n);

/* ---------- Finding the recitation ---------- */
let lookup = 0;
async function openLink(raw) {
  const id = Lib.videoId(raw), my = ++lookup; $('pick').hidden = true;
  if (!id) return say('That does not look like a YouTube video link.');
  unlock();
  if (known[id]) return start(known[id]);
  say('Finding this recitation…');
  let title = '', author = '';
  try { const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent('https://www.youtube.com/watch?v=' + id)); if (r.ok) ({ title, author_name: author } = await r.json()); } catch {}
  if (my !== lookup) return;
  if (!title) { say('I could not read that video. Choose the surah and reciter here instead.'); return pick(); }
  const f = Lib.findSurah(title, surahs), r = Lib.findReciter(title, author, reciters);
  if (f && r && has(reciter(r), f.surah)) return start({ surah: f.surah, reciter: r, from: f.from > 1 ? f.from : undefined });
  say(!f ? 'I could not tell which surah this is. Please choose it.' : r ? `I do not have Surah ${surah(f.surah).name} by ${reciter(r).name} yet. You can listen to another reciter.` : `I do not have this reciter yet. You can listen to Surah ${surah(f.surah).name} by someone else.`);
  pick(f && f.surah);
}
const say = m => { $('msg').textContent = m; };
function pick(n) {
  $('pick').hidden = false; $('p-surah').innerHTML = surahs.map(s => `<option value="${s.n}">${s.n}. ${s.name}</option>`).join(''); $('p-surah').value = n || 1; pickReciters();
}
function pickReciters() { const n = +$('p-surah').value, was = $('p-reciter').value || 'mishari-rashid-al-afasy'; $('p-reciter').innerHTML = reciters.filter(r => has(r, n)).map(r => `<option value="${r.id}">${r.name}</option>`).join(''); $('p-reciter').value = was; if (!$('p-reciter').value) $('p-reciter').selectedIndex = 0; }
$('p-surah').onchange = pickReciters;
$('p-go').onclick = () => { unlock(); start({ surah: +$('p-surah').value, reciter: $('p-reciter').value }); };
$('browse').onclick = () => { say(''); $('pick').hidden ? pick() : $('pick').hidden = true; };
$('open').onsubmit = e => { e.preventDefault(); openLink($('link').value); };
$('link').onpaste = () => setTimeout(() => { if (Lib.videoId($('link').value)) openLink($('link').value); });

/* ---------- Loading ---------- */
let S = null, P = [], T = {}, M = null, wake = [], ctl = null, loadErr = '';
const cached = async u => { try { return await (await caches.open(STORE)).match(u); } catch {} };
const store = async (u, blob) => { try { await (await caches.open(STORE)).put(u, new Response(blob, { headers: { 'content-type': 'audio/mpeg' } })); return true; } catch { return false; } };
async function start(want) {
  let s = D.list.find(x => x.surah === want.surah && x.reciter === want.reciter);
  if (!s) s = { surah: want.surah, reciter: want.reciter, pos: 0, fav: false };
  D.list = [s, ...D.list.filter(x => x !== s)]; save();
  halt(); S = s; P = []; T = {}; loadErr = ''; ctl?.abort(); ctl = new AbortController(); const mine = ctl;
  $('home').hidden = true; $('listen').hidden = false; $('t-surah').textContent = 'Surah ' + surah(s.surah).name; $('t-reciter').textContent = reciter(s.reciter).name;
  $('fav').setAttribute('aria-pressed', s.fav); $('ar').textContent = $('en').textContent = $('ur').textContent = ''; $('keep').textContent = ''; tabs(); where('Loading…'); icon(true);
  try {
    const get = async u => { const r = await fetch(u, { signal: mine.signal }); if (!r.ok) throw Error(); return r.json(); };
    const r = await get(`data/reciters/${s.reciter}.json`), f = r.files && r.files[s.surah];
    if (f) { P = f.parts; s.url = f.url; } else { P = r.starts[s.surah].map((ms, i) => [s.surah, i + 1, i ? ms / 1000 : 0]); s.url = r.base + (r.pad ? pad(s.surah) : s.surah) + '.mp3'; }
    for (const n of new Set(P.map(p => p[0]))) T[n] = await get(`data/text/${n}.json`);
    if (mine !== ctl) return;
    if (want.from) s.pos = Math.max(0, P.findIndex(p => p[1] === want.from));
    M = new Mp3(); load(M, s.url, mine); keepLabel(); play(s.pos < P.length ? s.pos : 0);
  } catch { if (mine === ctl) fail('This did not load. Check your connection and press play to try again.'); }
}
async function load(m, url, c) {
  try {
    const old = await cached(url), r = old || await fetch(url, { signal: c.signal }); if (!r.ok) throw Error();
    const rd = r.body.getReader();
    for (;;) { const { done, value } = await rd.read(); if (done) break; m.push(value); wake.splice(0).forEach(f => f()); }
    m.finish(); if (!m.at.length) throw Error();
  } catch { if (c === ctl) loadErr = 'The recitation stopped loading. Check your connection and press play to try again.'; }
  wake.splice(0).forEach(f => f());
}
async function reach(m, sec) { while (!m.done && m.time < sec + 0.2) { if (loadErr) throw Error(loadErr); await new Promise(f => wake.push(f)); if (m !== M) throw Error('moved on'); } }

/* ---------- Playing: one clip after another ---------- */
// Q is what is playing: {i, j} are the first and last ayah of the group, step is 0 for the recitation, then 1, 2… for each translation.
let run = 0, Q = null, on = false, shown = -1, ready = new Map();
const group = i => { // groups never run across the end of a surah
  const n = P[i][0]; let first = i; while (first && P[first - 1][0] === n) first--;
  const a = first + Math.floor((i - first) / D.group) * D.group; let b = a; while (b + 1 < P.length && b + 1 < a + D.group && P[b + 1][0] === n) b++; return [a, b]; };
const stepAfter = q => q.step <= q.j - q.i ? { ...q, step: q.step + 1 } : q.j + 1 < P.length ? { i: q.j + 1, j: group(q.j + 1)[1], step: 0 } : null;
const name = q => q.step ? `${D.lang}:${P[q.i + q.step - 1][0]}:${P[q.i + q.step - 1][1]}` : `r:${q.i}:${q.j}`;
function clip(q) {
  const k = name(q); if (ready.has(k)) return ready.get(k);
  const m = M, job = (async () => {
    if (!q.step) { const from = P[q.i][2], to = P[q.j + 1] ? P[q.j + 1][2] : Infinity; await reach(m, to); return URL.createObjectURL(m.clip(from, to)); }
    const p = P[q.i + q.step - 1], u = VOICE[D.lang] + pad(p[0]) + pad(p[1]) + '.mp3', r = await cached(u) || await fetch(u); if (!r.ok) throw Error('voice'); return URL.createObjectURL(await r.blob());
  })();
  ready.set(k, job); job.catch(() => ready.delete(k));
  while (ready.size > 12) { const [o, v] = ready.entries().next().value; ready.delete(o); v.then(u => { if (A.src !== u) URL.revokeObjectURL(u); }, () => {}); }
  return job;
}
function ahead(q) { let n = q; for (let k = 0; k < 3 && (n = stepAfter(n)); k++) clip(n).catch(() => {}); }
function play(i) { const g = group(i); go({ i, j: g[1], step: 0 }); }
async function go(q, retry) {
  const my = ++run; Q = q; on = true; icon(); if (!q.step) { S.pos = q.i; save(); }
  show(q.step ? q.i + q.step - 1 : q.i, q.step);
  let u; const slow = setTimeout(() => my === run && where('Loading…'), 500);
  try { u = await clip(q); } catch (e) {
    clearTimeout(slow); if (my !== run) return;
    if (q.step) { if (!retry) return go(q, true); const n = stepAfter(q); return n ? go(n) : end(); }
    return fail(loadErr || 'This did not load. Press play to try again.');
  }
  clearTimeout(slow); if (my !== run) return; where();
  A.src = u; ahead(q); if (!on) return;
  try { await A.play(); } catch (e) { if (my === run && e.name === 'NotAllowedError') { on = false; icon(); where('Press play to begin.'); } }
}
A.onended = () => { if (!Q || A.src === silent) return; const n = stepAfter(Q); n ? go(n) : end(); };
// Long ayahs scroll by themselves, so there is nothing to do but listen.
function follow() {
  if (!Q || !(A.duration > 0)) return; const v = $('verse'), max = v.scrollHeight - v.clientHeight; if (max < 8) return;
  const t = $(D.lang), ar = Math.min(max, Math.max(0, $('ar').offsetTop + $('ar').offsetHeight - v.clientHeight * 0.85)), top = Math.min(max, Math.max(0, t.offsetTop - v.clientHeight * 0.3)), f = Math.min(1, A.currentTime / A.duration);
  v.scrollTo({ top: Q.step ? top + (max - top) * f : Q.i === Q.j ? ar * f : 0, behavior: 'smooth' });
}
A.ontimeupdate = () => { follow(); if (Q && !Q.step && Q.j > Q.i) { const t = P[Q.i][2] + A.currentTime; let k = Q.i; while (k < Q.j && P[k + 1][2] <= t) k++; if (k !== shown) show(k, 0); } };
A.onpause = () => { if (on && !A.ended && A.src !== silent && Q && !A.seeking && A.readyState > 1) { on = false; icon(); } };
A.onplaying = () => { if (Q && A.src !== silent) { on = true; icon(); } };
function halt() { run++; on = false; Q = null; A.pause(); ready.forEach(v => v.then(u => URL.revokeObjectURL(u), () => {})); ready.clear(); wake.splice(0).forEach(f => f()); }
function end() { run++; on = false; Q = null; S.pos = 0; save(); icon(); where('End of the recitation'); }
function fail(m) { run++; on = false; Q = null; icon(); where(m); }
function toggle() {
  unlock();
  if (on) { on = false; A.pause(); return icon(); }
  if (Q && A.src && A.src !== silent && !A.error) { on = true; icon(); return A.play().catch(() => {}); }
  if (!P.length || loadErr || !M) return start({ surah: S.surah, reciter: S.reciter });
  play(S.pos || 0);
}
const skip = d => { if (!P.length) return; unlock(); const i = Math.max(0, shown), g = group(i); if (d > 0) return g[1] + 1 < P.length ? play(g[1] + 1) : end(); play(Q && !Q.step && A.currentTime < 3 && g[0] ? group(g[0] - 1)[0] : g[0]); };
$('play').onclick = toggle; $('next').onclick = () => skip(1); $('prev').onclick = () => skip(-1);
document.onkeydown = e => { if ($('listen').hidden || e.target.closest('button,input,select')) return; if (e.key === ' ') { e.preventDefault(); toggle(); } if (e.key === 'ArrowRight') skip(1); if (e.key === 'ArrowLeft') skip(-1); };
// Phones only allow sound that began with a tap, so the player is started once, silently, by the tap.
let silent = null;
function unlock() {
  if (silent) return; const b = new Uint8Array(844).fill(128, 44), d = new DataView(b.buffer), w = (o, s) => [...s].forEach((c, i) => b[o + i] = c.charCodeAt(0));
  w(0, 'RIFF'); d.setUint32(4, 836, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 8000, true); d.setUint16(32, 1, true); d.setUint16(34, 8, true); w(36, 'data'); d.setUint32(40, 800, true);
  silent = URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); A.src = silent; A.play().catch(() => {});
}

/* ---------- Showing ---------- */
function show(k, tr) {
  const [n, a] = P[k], v = T[n][a - 1], len = v[0].length, new_ = k !== shown; shown = k;
  $('verse').classList.toggle('tr', !!tr); $('ar').textContent = v[0]; $('en').textContent = v[1]; $('ur').textContent = v[2]; $('en').hidden = D.lang !== 'en'; $('ur').hidden = D.lang !== 'ur';
  const s = $('verse').style; s.setProperty('--ar', len > 420 ? '23px' : len > 240 ? '27px' : len > 110 ? '29px' : len > 60 ? '34px' : 'clamp(36px,9.5vw,52px)'); s.setProperty('--en', len > 240 ? '18px' : '21px');
  if (new_) $('verse').scrollTop = 0; where();
  $('t-surah').textContent = 'Surah ' + surah(n).name; sky(P.length > 1 ? k / (P.length - 1) : 0.5);
  if ('mediaSession' in navigator) { navigator.mediaSession.metadata = new MediaMetadata({ title: `${surah(n).name}, ayah ${a}`, artist: reciter(S.reciter).name, artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }] }); }
}
const where = m => { $('where').textContent = m || (shown >= 0 && P[shown] ? `Ayah ${P[shown][1]} of ${surah(P[shown][0]).count}` : ''); };
function icon() { $('play').setAttribute('aria-label', on ? 'Pause' : 'Play'); $('play').querySelector('path').setAttribute('d', on ? 'M7 5h3v14H7zM14 5h3v14h-3z' : 'M8 4.5v15l12-7.5z'); if ('mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused'; }
function sky(p) { // the sun crosses the sky as the surah goes on
  $('sun').style.left = 14 + 72 * p + '%'; $('sun').style.top = 21 - 9 * Math.sin(Math.PI * p) + '%';
  const s = document.querySelectorAll('#sky i'); s[0].style.opacity = 1; s[1].style.opacity = p > 0.22 ? 1 : 0; s[2].style.opacity = p > 0.74 ? 1 : 0;
}
if ('mediaSession' in navigator) for (const [k, f] of [['play', () => on || toggle()], ['pause', () => on && toggle()], ['nexttrack', () => skip(1)], ['previoustrack', () => skip(-1)]]) try { navigator.mediaSession.setActionHandler(k, f); } catch {}
function tabs() { for (const [id, v] of [['mode', String(D.group)], ['lang', D.lang]]) for (const b of $(id).children) { b.setAttribute('aria-pressed', b.dataset.v === v); } }
$('mode').onclick = e => { const v = e.target.dataset.v; if (!v) return; D.group = +v; save(); tabs(); if (Q) { if (!Q.step) { const from = shown, was = on; Q.j < group(from)[1] || Q.j > group(from)[1] ? was ? play(Q.i) : (halt(), S.pos = from) : 0; } else ahead(Q); } };
$('lang').onclick = e => { const v = e.target.dataset.v; if (!v || v === D.lang) return; D.lang = v; save(); tabs(); keepLabel(); if (shown >= 0) { const q = Q, was = on; show(shown, q && q.step); if (q && q.step) { if (was) go(q); else { halt(); S.pos = q.i; } } else if (q) ahead(q); } };
$('fav').onclick = () => { S.fav = !S.fav; save(); $('fav').setAttribute('aria-pressed', S.fav); };

/* ---------- Keeping a recitation on the device ---------- */
let keeping = false;
const voices = () => P.map(p => VOICE[D.lang] + pad(p[0]) + pad(p[1]) + '.mp3');
function keepLabel() { if (!('caches' in window)) return; const l = S.kept || []; $('keep').textContent = l.includes(D.lang) ? 'Saved on this device' : 'Save for offline'; $('keep').disabled = l.includes(D.lang); }
$('keep').onclick = async () => {
  if (keeping) return; keeping = true; const s = S, m = M, lang = D.lang, u = voices(); let n = 0;
  try {
    $('keep').textContent = 'Saving…'; navigator.storage?.persist?.().catch(() => {});
    await reach(m, Infinity); if (loadErr || !await store(s.url, new Blob([m.buf.subarray(0, m.len)]))) throw Error();
    const next = async () => { while (u.length) { const x = u.shift(); if (!await cached(x)) { const r = await fetch(x); if (!r.ok || !await store(x, await r.blob())) throw Error(); } if (S === s) $('keep').textContent = `Saving ${Math.round(++n / P.length * 100)}%`; } };
    await Promise.all([next(), next(), next(), next()]); s.kept = [...new Set([...(s.kept || []), lang])]; save(); if (S === s) keepLabel();
  } catch { if (S === s) $('keep').textContent = 'Saving stopped. Tap to try again'; }
  keeping = false;
};

/* ---------- Home ---------- */
function home() {
  halt(); ctl?.abort(); M = null; shown = -1; $('listen').hidden = true; $('home').hidden = false; $('link').value = ''; $('pick').hidden = true; say(''); sky(0);
  $('saved').replaceChildren(...[...D.list].sort((a, b) => b.fav - a.fav).map(s => {
    const li = document.createElement('li'), b = document.createElement('button'), x = document.createElement('button'), t = (k, v) => { const e = document.createElement(k); e.textContent = v; return e; };
    b.className = 'open'; b.append(t('b', surah(s.surah).name), t('span', reciter(s.reciter).name + (s.kept ? ', offline' : '')), t('em', surah(s.surah).ar)); b.onclick = () => { unlock(); start(s); };
    x.className = 'x'; x.setAttribute('aria-label', 'Remove ' + surah(s.surah).name); x.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7L7 17"/></svg>'; x.onclick = () => { D.list = D.list.filter(y => y !== s); save(); if (s.kept && s.url) caches.open(STORE).then(c => c.delete(s.url)); home(); };
    li.append(b, x); return li;
  }));
}
$('back').onclick = home;
D.list = D.list.filter(s => surah(s.surah) && reciter(s.reciter)); home();
if ('serviceWorker' in navigator && isSecureContext) navigator.serviceWorker.register('sw.js').catch(() => {});
}
