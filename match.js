// Reads YouTube links and titles to work out the surah and reciter.
(function (root) {
  const clean = s => String(s || '').toLowerCase().normalize('NFKD')
    .replace(/[\u064B-\u065F\u0670\u0300-\u036f\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/['’‘`ʿʾ]/g, '').replace(/[^a-z0-9\u0621-\u064a\u0660-\u0669]+/g, ' ')
    .replace(/[\u0660-\u0669]/g, d => d.charCodeAt(0) - 0x660).trim();

  function videoId(link) {
    const s = String(link || '').trim();
    if (/^[\w-]{11}$/.test(s)) return s;
    let u; try { u = new URL(/^https?:/i.test(s) ? s : 'https://' + s); } catch { return null; }
    const h = u.hostname.replace(/^(www|m|music)\./, '');
    let id = null;
    if (h === 'youtu.be') id = u.pathname.split('/')[1];
    else if (h === 'youtube.com' || h === 'youtube-nocookie.com')
      id = u.searchParams.get('v') || (u.pathname.match(/^\/(?:embed|live|shorts|v)\/([^/]+)/) || [])[1];
    return /^[\w-]{11}$/.test(id || '') ? id : null;
  }

  // Spellings differ a lot between channels, so names are reduced to a rough sound before comparing.
  const sound = w => w.replace(/^(al|ad|an|ar|as|ash|at|az|adh)(?=[a-z]{4})/, '').replace(/ee|iy|ey/g, 'i').replace(/oo|ou/g, 'u')
    .replace(/q/g, 'k').replace(/dh|th/g, 'd').replace(/z/g, 's').replace(/(.)\1+/g, '$1').replace(/(?!^)[aeiou]*h$/, 'a').replace(/y$/, 'i').replace(/e/g, 'a');
  function near(a, b) {
    if (a === b) return true;
    if (Math.min(a.length, b.length) < 5) return false;
    const d = [...Array(b.length + 1).keys()];
    for (let i = 1; i <= a.length; i++) { let p = d[0]; d[0] = i;
      for (let j = 1; j <= b.length; j++) { const c = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] !== b[j - 1])); p = c; } }
    return d[b.length] <= 1;
  }

  const SURAH_ALIAS = { 9: ['bara ah', 'tauba'], 17: ['bani israil', 'isra'], 20: ['ta ha'], 32: ['sajda'], 36: ['yaseen', 'yasin', 'ya seen', 'ya sin'], 38: ['saad'], 40: ['ghafir', 'mumin'], 41: ['ha mim sajdah'], 55: ['rehman', 'rahman'], 56: ['waqia', 'waqiah'], 62: ['jumma', 'jumah'], 67: ['mulk'], 76: ['insan', 'dahr'], 94: ['inshirah', 'sharh'], 99: ['zilzal', 'zalzala'], 111: ['lahab', 'masad'], 112: ['ikhlas'] };
  // These are also people's names or short words, so they only count straight after "Surah".
  const NEEDS_PREFIX = new Set([3, 10, 11, 12, 14, 19, 31, 38, 47, 50, 71, 105, 114]);
  const ARTICLE = /^(al|ad|an|ar|as|ash|at|az|adh) /;

  function findSurah(title, surahs) {
    const t = ' ' + clean(title) + ' ';
    if (/ayat ?(ul|al)? ?(kursi|qursi)|ايه الكرسي/.test(t)) return { surah: 2, from: 255, to: 255 };
    const PRE = /(?:^| )(?:surah?|surat|suratul?|sura|soorah?|soorat|سوره) (.*)$/;
    let tail = (t.match(PRE) || [])[1], best = null;
    const nospace = s => s.replace(/ /g, '');
    for (const s of surahs) {
      const base = clean(s.name.replace(/-/g, ' ')), names = [base, base.replace(ARTICLE, ''), ...(SURAH_ALIAS[s.n] || [])];
      const ar = clean(s.ar), arabic = [ar, ar.replace(/^ال/, '')];
      if (tail) {
        const words = tail.trim().split(' ').map(w => w);
        let k = words; if (/^(al|ad|an|ar|as|ash|at|az|adh|ul|ur|e)$/.test(k[0]) && k.length > 1) k = k.slice(1);
        for (const nm of names) {
          const c = nm.split(' ').length, target = sound(nospace(nm.replace(ARTICLE, '')));
          for (const [ws, len] of [[k, c], [words, c], [k, 1], [k, 2]]) {
            const got = sound(nospace(ws.slice(0, len).join(' ')));
            const score = got === target ? 100 + target.length : target.length > 5 && near(got, target) ? 60 + target.length : 0;
            if (score > (best?.score || 0)) best = { surah: s.n, score };
          }
        }
        for (const nm of arabic) if ((tail + ' ').startsWith(nm + ' ')) { const score = 120 + nm.length; if (score > (best?.score || 0)) best = { surah: s.n, score }; }
      }
      if (!NEEDS_PREFIX.has(s.n)) for (const nm of names) if (nm.length > 3 && t.includes(' ' + nm + ' ')) {
        const score = 30 + nm.length; if (score > (best?.score || 0)) best = { surah: s.n, score };
      }
    }
    if (!best) { const m = t.match(/ (?:surah?|sura|chapter) (?:no |number )?(\d{1,3}) /); if (m && +m[1] >= 1 && +m[1] <= 114) best = { surah: +m[1] }; }
    if (!best) return null;
    const out = { surah: best.surah, from: 1, to: surahs[best.surah - 1].count };
    const r = String(title).match(/(?:ayah?s?|ayaat|ayat|verses?|v)\.?\s*(\d{1,3})\s*(?:-|–|to|until)\s*(\d{1,3})/i) || String(title).match(/\b\d{1,3}\s*:\s*(\d{1,3})\s*[-–]\s*(\d{1,3})/);
    if (r && +r[1] >= 1 && +r[1] <= +r[2] && +r[2] <= out.to) { out.from = +r[1]; out.to = +r[2]; }
    return out;
  }

  const RECITER_ALIAS = {
    'hussein-al-azzam': ['حسين العزام', 'حسين عزام', 'hussein al azzam', 'hussain al azzam', 'hussein azzam', 'husain al azzam'],
    'mishari-rashid-al-afasy': ['alafasy', 'afasy', 'al afasi', 'العفاسي'], 'abdur-rahman-as-sudais': ['sudais', 'sudays', 'السديس'],
    'saud-al-shuraim': ['shuraim', 'shuraym', 'الشريم'], 'maher-al-muaqily': ['muaiqly', 'muaqly', 'muayqili', 'المعيقلي'],
    'abdul-basit-abdul-samad-murattal': ['abdul basit', 'abdulbasit', 'abdel basset', 'abdul baset', 'عبد الباسط', 'عبدالباسط'],
    'muhammad-siddiq-al-minshawi': ['minshawi', 'menshawi', 'المنشاوي'], 'mahmoud-al-husary-murattal': ['husary', 'hussary', 'الحصري'],
    'saad-al-ghamdi-quranicaudio': ['ghamdi', 'ghamidi', 'الغامدي'], 'yasser-ad-dussary': ['yasser al dosari', 'yasser dossary', 'yasser al dossari', 'yasir al dosari', 'ياسر الدوسري'],
    'islam-sobhi': ['islam sobhi', 'islam subhi', 'اسلام صبحي'], 'raad-al-kurdi': ['raad al kurdi', 'raad kurdi', 'raad mohammad al kurdi', 'رعد الكردي'],
    'bandar-baleela': ['baleela', 'balila', 'بليله'], 'nasser-al-qatami': ['qatami', 'القطامي'], 'idrees-abkr': ['idrees abkar', 'idris abkar', 'ادريس ابكر'],
    'abu-bakr-al-shatri': ['shatri', 'shatry', 'الشاطري'], 'hani-ar-rifai': ['hani ar rifai', 'hani rifai', 'هاني الرفاعي'], 'abdullah-al-juhani': ['juhani', 'juhany', 'الجهني'],
    'salah-al-budair': ['budair', 'البدير'], 'ali-jabir': ['ali jaber', 'ali jabir', 'علي جابر'], 'mohammed-ayyub': ['muhammad ayyub', 'mohammed ayoub', 'محمد ايوب'],
    'mohammed-al-lohaidan': ['muhammad al luhaidan', 'mohammed al luhaidan', 'محمد اللحيدان'], 'fares-abbad': ['fares abbad', 'faris abbad', 'فارس عباد'], 'abdullah-basfer': ['basfar', 'basfer', 'بصفر'],
    'khalid-al-jalil': ['khalid al jaleel', 'khaled al jalil', 'خالد الجليل'], 'mohammad-al-tablaway': ['tablawi', 'tablaway', 'الطبلاوي'], 'salah-bukhatir': ['bukhatir', 'بوخاطر'],
  };
  function findReciter(title, author, reciters) {
    const t = ' ' + clean(title + ' ' + (author || '')) + ' ';
    const ids = new Set(reciters.map(r => r.id)); let best = null;
    const put = (id, score) => { if (ids.has(id) && score > (best?.score || 0)) best = { id, score }; };
    for (const [id, names] of Object.entries(RECITER_ALIAS)) for (const n of names) if (t.includes(' ' + clean(n) + ' ')) put(id, 20 + n.length);
    if (best && /mujawwad|مجود/.test(t)) { if (/^abdul-basit/.test(best.id)) best.id = 'abdul-basit-abdul-samad-mujawwad'; if (/^mahmoud-al-husary/.test(best.id)) best.id = 'mahmoud-al-husary-mujawwad'; if (!ids.has(best.id)) best = null; }
    if (!best) {
      const words = t.trim().split(' ').map(sound);
      for (const r of reciters) { // the whole name has to be there: first names alone are far too common
        const parts = clean(r.name.replace(/\(.*/, '').replace(/-/g, ' ')).split(' ').filter(w => !/^(al|ad|an|ar|as|ash|at|az|bin|abu|ibn)$/.test(w)).map(sound);
        if (parts.length > 1 && parts.every(p => words.some(w => near(w, p)))) put(r.id, parts.join('').length);
      }
    }
    return best ? best.id : null;
  }

  root.Lib = { clean, videoId, findSurah, findReciter };
  if (typeof module !== 'undefined') module.exports = root.Lib;
})(typeof window === 'undefined' ? globalThis : window);
