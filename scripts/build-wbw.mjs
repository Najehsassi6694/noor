// Construit www/data/wbw.json : le sens (anglais) de chaque mot du Coran, d'après Quran.com.
// Seul le SENS est repris : le texte arabe affiché reste celui de quran.json (vérifié).
// Chaque mot est aligné sur nos jetons en comparant ses lettres ; un verset qui ne s'aligne pas arrête le script.
// Format : w[s-1][a-1] = tableau de la longueur de nos jetons ; une chaîne = sens du mot qui commence ici, 0 = suite du mot précédent.
// Usage : node scripts/build-wbw.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/(\w:)/, "$1");
const CACHE = join(ROOT, "build", "wbw-cache"); mkdirSync(CACHE, { recursive: true });
const Q = JSON.parse(readFileSync(join(ROOT, "www/data/quran.json"), "utf8"));
const isWordToken = t => /[ء-يٱ-ۓۥۦ]/.test(t);
const strip = x => x.replace(/[^ء-يٱ]/g, "");

async function get(url) {
  for (let tries = 0; ; tries++) {
    const r = await fetch(url).catch(() => null);
    if (r?.ok) return r.json();
    if (tries >= 8) throw new Error(url + " " + r?.status);
    await new Promise(res => setTimeout(res, 2000 * (tries + 1)));
  }
}
async function chapter(n) {
  const f = join(CACHE, `${n}.json`);
  if (existsSync(f)) return JSON.parse(readFileSync(f, "utf8"));
  const out = [];
  for (let page = 1; ; page++) {
    const j = await get(`https://api.quran.com/api/v4/verses/by_chapter/${n}?words=true&word_fields=text_uthmani&language=en&per_page=50&page=${page}`);
    await new Promise(res => setTimeout(res, 300));
    out.push(...j.verses.map(v => ({ a: v.verse_number, w: v.words.filter(w => w.char_type_name === "word").map(w => [w.text_uthmani, w.translation?.text || ""]) })));
    if (!j.pagination?.next_page) break;
  }
  writeFileSync(f, JSON.stringify(out)); return out;
}

const W = []; let bad = 0, words = 0;
for (let s = 1; s <= 114; s++) {
  const vs = await chapter(s);
  if (vs.length !== Q.s[s - 1].c) throw new Error(`sourate ${s}: ${vs.length} versets`);
  W.push(vs.map(v => {
    const ours = Q.a[s - 1][v.a - 1].trim().split(/\s+/), g = ours.map(() => 0);
    let i = 0, ok = true;
    for (const [txt, tr] of v.w) {
      while (i < ours.length && !isWordToken(ours[i])) i++;
      const start = i; let acc = ours[i++] || "";
      while (i < ours.length && strip(acc) !== strip(txt) && strip(txt).startsWith(strip(acc + ours[i]))) acc += ours[i++];
      if (strip(acc) !== strip(txt)) { ok = false; break }
      g[start] = tr;
    }
    if (ok) { words += v.w.length; return g }
    // orthographe légèrement différente (ex. ٱفْتَرَىٰهُ / افْتَرَاهُ) : si le nombre de mots est identique, on aligne par position
    const pos = ours.map((t, k) => isWordToken(t) ? k : -1).filter(k => k >= 0);
    if (pos.length !== v.w.length) { bad++; console.warn(`\nécart ${s}:${v.a}`); return ours.map(() => 0) }
    const g2 = ours.map(() => 0); pos.forEach((k, j) => g2[k] = v.w[j][1]);
    words += v.w.length; console.log(`\n${s}:${v.a} aligné par position`);
    return g2;
  }));
  process.stdout.write(`\r${s}/114`);
}
if (bad) { console.error(`\n${bad} versets ne s'alignent pas : arrêt`); process.exit(1) }
writeFileSync(join(ROOT, "www/data/wbw.json"), JSON.stringify({ source: "Sens mot à mot (anglais) : Quran.com. Le texte arabe affiché est celui du Mushaf vérifié.", w: W }));
console.log(`\nOK : ${words} mots alignés.`);
