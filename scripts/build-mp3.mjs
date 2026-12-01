// Construit www/data/mp3.json : la liste des récitateurs (sourates complètes) depuis l'API publique de mp3quran.net.
// Usage : node scripts/build-mp3.mjs
// Format : { r: [[id, nomEN, nomAR, vedette(0/1), [[serveur, rewayaEN, rewayaAR, sourates|0], ...]], ...] }
import { writeFileSync } from "node:fs";

const get = l => fetch(`https://www.mp3quran.net/api/v3/reciters?language=${l}`).then(r => { if (!r.ok) throw new Error(r.status); return r.json() });
const [en, ar] = await Promise.all([get("eng"), get("ar")]);
const arById = new Map(ar.reciters.map(r => [r.id, r]));

// Récitateurs mis en avant en haut de la liste (correspondance sur le nom anglais de l'API)
const FEATURED = [/alafas/i, /sudais|sudaes/i, /shuraim/i, /^abdulbasit/i, /minshawi/i, /hussary/i, /ghamdi/i, /maher al meaqli/i, /ajmy|ajamy/i, /yasser al-dosari/i, /qatami/i, /shatri/i, /hani arrifai/i, /ali alhuthaifi/i, /mohammed ayyub/i, /mohammed jibreel/i, /islam sobhi/i, /luhaidan/i, /bandar balilah/i, /raad al kurdi/i, /fares abbad/i, /abdulmohsen al-qasim/i, /salah albudair/i, /mahmoud ali  albanna/i];

const out = [];
for (const r of en.reciters) {
  const a = arById.get(r.id);
  const ms = r.moshaf.filter(m => m.surah_total > 0 && /^https:\/\//.test(m.server)).map(m => {
    const am = a?.moshaf.find(x => x.id === m.id);
    const list = m.surah_total === 114 ? 0 : m.surah_list;
    return [m.server, m.name.trim(), (am?.name || m.name).trim(), list];
  });
  if (!ms.length) continue;
  // d'abord Hafs ʿan ʿĀṣim complet (murattal), puis les enregistrements les plus complets
  const rank = m => (/hafs/i.test(m[1]) ? 0 : 2) + (/murattal/i.test(m[1]) ? 0 : 1) + (m[3] ? 4 : 0);
  ms.sort((x, y) => rank(x) - rank(y));
  const fi = FEATURED.findIndex(re => re.test(r.name));
  out.push([r.id, r.name.trim().replace(/\s+/g, " "), (a?.name || r.name).trim(), fi < 0 ? 0 : fi + 1, ms]);
}
out.sort((x, y) => (x[3] || 999) - (y[3] || 999) || x[1].localeCompare(y[1]));
writeFileSync(new URL("../www/data/mp3.json", import.meta.url), JSON.stringify({ src: "mp3quran.net", r: out }));
console.log(`${out.length} récitateurs, ${out.reduce((n, r) => n + r[4].length, 0)} enregistrements, ${out.filter(r => r[3]).length} en vedette`);
console.log(out.filter(r => r[3]).map(r => r[1]).join(" | "));
