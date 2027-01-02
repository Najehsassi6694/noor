/* NOOR — construit www/data/adhkar.json (invocations du matin, du soir, après la prière, du sommeil, du Ramadan).
   Aucun texte arabe vocalisé n'est écrit ici : chaque invocation est découpée telle quelle dans le hadith
   (base publique fawazahmed0/hadith-api), entre deux repères sans voyelles. Les versets viennent de quran.json.
   node scripts/build-adhkar.mjs          construit le fichier
   node scripts/build-adhkar.mjs --check  compare le fichier livré aux sources, sans rien écrire */
import { readFileSync, writeFileSync } from "node:fs";
const OUT = new URL("../www/data/adhkar.json", import.meta.url);
const API = "https://cdn.jsdelivr.net/gh/fawazahmed0/hadith-api@1/";
/* file : numéro de fichier de la base ; n : numéro usuel cité dans l'application ; cats : listes ; c : nombre de fois
   x : texte pris dans un autre hadith que celui qui fixe le nombre de fois */
const ITEMS = [
  { id: "wake", cats: "m", b: "bukhari", file: 6324, n: 6324, from: "الحمد لله الذي احيانا", to: "النشور", c: 1 },
  { id: "quls", cats: "me", b: "tirmidhi", file: 3575, n: 3575, q: ["112:1-4", "113:1-5", "114:1-6"], c: 3, has: "والمعوذتين حين تمسي وتصبح ثلاث مرات" },
  { id: "sayyid", cats: "me", b: "bukhari", file: 6306, n: 6306, from: "اللهم انت ربي", to: "الذنوب الا انت", c: 1 },
  { id: "mulk", cats: "e", b: "muslim", file: 6909, n: 2723, from: "امسينا وامسي الملك", to: "وعذاب القبر", c: 1 },
  { id: "bika_m", cats: "m", b: "abudawud", file: 5068, n: 5068, from: "اللهم بك اصبحنا", to: "النشور", c: 1 },
  { id: "bika_e", cats: "e", b: "abudawud", file: 5068, n: 5068, from: "اللهم بك امسينا", to: "النشور", c: 1 },
  { id: "bismillah", cats: "me", b: "tirmidhi", file: 3388, n: 3388, from: "بسم الله الذي لا يضر", to: "السميع العليم", c: 3, has: "ثلاث مرات" },
  { id: "ghayb", cats: "mes", b: "tirmidhi", file: 3392, n: 3392, from: "اللهم عالم الغيب", to: "وشركه", c: 1 },
  { id: "afiya", cats: "me", b: "ibnmajah", file: 3871, n: 3871, from: "اللهم اني اسالك العفو", to: "من تحتي", c: 1 },
  { id: "kalimat", cats: "e", b: "muslim", file: 6880, n: 2709, from: "اعوذ بكلمات الله التامات", to: "من شر ما خلق", c: 1, has: "حين امسيت" },
  { id: "khalq", cats: "m", b: "muslim", file: 6913, n: 2726, from: "سبحان الله وبحمده عدد خلقه", to: "ومداد كلماته", c: 3, has: "ثلاث مرات" },
  { id: "subhan", cats: "me", b: "muslim", file: 6843, n: 2692, from: "سبحان الله وبحمده", to: "وبحمده", c: 100, has: "ماية مرة|مائة مرة" },
  { id: "tahlil", cats: "m", b: "bukhari", file: 3293, n: 3293, from: "لا اله الا الله وحده", to: "قدير", c: 100, has: "ماية مرة|مائة مرة" },
  { id: "istighfar", cats: "p", b: "muslim", file: 1334, n: 591, from: "استغفر الله", to: "الله", c: 3, has: "استغفر ثلاثا" },
  { id: "salam", cats: "p", b: "muslim", file: 1334, n: 591, from: "اللهم انت السلام", to: "والاكرام", c: 1 },
  { id: "mani", cats: "p", b: "bukhari", file: 844, n: 844, from: "لا اله الا الله وحده", to: "منك الجد", c: 1 },
  { id: "p33a", cats: "p", b: "muslim", file: 1352, n: 597, x: 843, from: "سبحان الله", to: "الله", c: 33, has: "سبح الله في دبر كل صلاة ثلاثا وثلاثين" },
  { id: "p33b", cats: "p", b: "muslim", file: 1352, n: 597, x: 843, from: "الحمد لله", to: "لله", c: 33, has: "وحمد الله ثلاثا وثلاثين" },
  { id: "p33c", cats: "p", b: "muslim", file: 1352, n: 597, x: 843, from: "الله اكبر", to: "اكبر", c: 33, has: "وكبر الله ثلاثا وثلاثين" },
  { id: "p100", cats: "p", b: "muslim", file: 1352, n: 597, from: "لا اله الا الله وحده", to: "قدير", c: 1 },
  { id: "ainni", cats: "p", b: "abudawud", file: 1522, n: 1522, from: "اللهم اعني", to: "عبادتك", c: 1 },
  { id: "pquls", cats: "p", b: "abudawud", file: 1523, n: 1523, q: ["112:1-4", "113:1-5", "114:1-6"], c: 1, has: "بالمعوذات دبر كل صلاة" },
  { id: "kursi", cats: "s", b: "bukhari", file: 5010, n: 5010, q: ["2:255-255"], c: 1, has: "اية الكرسي" },
  { id: "baqara", cats: "s", b: "bukhari", file: 5040, n: 5040, q: ["2:285-286"], c: 1, has: "اخر سورة البقرة" },
  { id: "squls", cats: "s", b: "bukhari", file: 5017, n: 5017, q: ["112:1-4", "113:1-5", "114:1-6"], c: 3, has: "يفعل ذلك ثلاث مرات" },
  { id: "s33a", cats: "s", b: "bukhari", file: 3113, n: 3113, x: 843, from: "سبحان الله", to: "الله", c: 33, has: "وسبحا ثلاثا وثلاثين" },
  { id: "s33b", cats: "s", b: "bukhari", file: 3113, n: 3113, x: 843, from: "الحمد لله", to: "لله", c: 33, has: "واحمدا ثلاثا وثلاثين" },
  { id: "s34", cats: "s", b: "bukhari", file: 3113, n: 3113, x: 843, from: "الله اكبر", to: "اكبر", c: 34, has: "فكبرا الله اربعا وثلاثين" },
  { id: "janbi", cats: "s", b: "bukhari", file: 6320, n: 6320, from: "باسمك رب وضعت", to: "الصالحين", c: 1 },
  { id: "bismika", cats: "s", b: "bukhari", file: 6324, n: 6324, from: "باسمك اللهم اموت", to: "واحيا", c: 1 },
  { id: "aslamtu", cats: "s", b: "bukhari", file: 6313, n: 6313, from: "اللهم اسلمت نفسي", to: "الذي ارسلت", c: 1 },
  { id: "iftar", cats: "r", b: "abudawud", file: 2357, n: 2357, from: "ذهب الظما", to: "ان شاء الله", c: 1 },
  { id: "qadr", cats: "r", b: "ibnmajah", file: 3850, n: 3850, from: "اللهم انك عفو", to: "فاعف عني", c: 1 },
];
const MARK = /[\u064B-\u065F\u0670\u0640\u200e\u200f]/;
/* forme sans voyelles, avec la position de chaque lettre dans le texte d'origine */
function plain(s) {
  let p = "", at = [];
  for (let i = 0; i < s.length; i++) {
    let c = s[i]; if (MARK.test(c)) continue;
    c = c.replace(/[أإآٱ]/, "ا").replace("ى", "ي"); if (!/[\u0621-\u064A]/.test(c)) c = " ";
    if (c === " " && p.endsWith(" ")) continue;
    p += c; at.push(i);
  }
  return { p, at };
}
const word = (p, q, from = 0) => { for (let i = p.indexOf(q, from); i >= 0; i = p.indexOf(q, i + 1)) if (p[i + q.length] === " " || i + q.length === p.length) return i; return -1 };
function cut(text, from, to) {
  const { p, at } = plain(text), a = p.indexOf(from); if (a < 0) throw new Error("début introuvable : " + from);
  const b = word(p, to, a + from.length - to.length < a ? a : from.endsWith(to) ? a + from.length - to.length : a); if (b < 0) throw new Error("fin introuvable : " + to);
  let end = at[b + to.length - 1] + 1; while (end < text.length && MARK.test(text[end])) end++;
  const out = text.slice(at[a], end).replace(/[\u200e\u200f]/g, "").replace(/\s+/g, " ").trim();
  if (/["{}.A-Za-z0-9]/.test(out)) throw new Error("découpe douteuse : " + out);
  return out;
}
const cache = {};
const get = (b, n) => cache[b + n] ??= fetch(`${API}editions/ara-${b}/${n}.json`).then(r => { if (!r.ok) throw new Error(`${b} ${n} : ${r.status}`); return r.json() }).then(j => j.hadiths[0]);
const out = await Promise.all(ITEMS.map(async i => {
  const h = await get(i.b, i.file);
  if (Math.floor(h.arabicnumber) !== i.n) throw new Error(`${i.id} : numéro ${h.arabicnumber} ≠ ${i.n}`);
  if (i.has && !i.has.split("|").some(x => plain(h.text).p.includes(x))) throw new Error(`${i.id} : « ${i.has} » absent`);
  const sahihayn = i.b === "bukhari" || i.b === "muslim";
  const g = sahihayn ? "s" : (x => /sahih/i.test(x) ? (/hasan/i.test(x) ? "hs" : "s") : /hasan/i.test(x) ? "h" : "?")(h.grades.find(x => /Albani/.test(x.name))?.grade || "");
  if (g === "?") throw new Error(`${i.id} : pas de degré accepté`);
  const r = { id: i.id, cats: i.cats, c: i.c, b: i.b, n: i.n, g };
  if (i.q) r.q = i.q; else r.ar = cut(i.x ? (await get("bukhari", i.x)).text : h.text, i.from, i.to);
  return r;
}));
const json = JSON.stringify({ source: "https://github.com/fawazahmed0/hadith-api", items: out }, null, 1) + "\n";
if (process.argv.includes("--check")) {
  const same = readFileSync(OUT, "utf8").replace(/\r/g, "") === json;
  console.log(same ? `✓ ${out.length} invocations identiques aux sources` : "✗ adhkar.json ne correspond pas aux sources"); process.exitCode = same ? 0 : 1;
} else { writeFileSync(OUT, json); for (const o of out) console.log(o.id.padEnd(10), o.b, o.n, o.g, "×" + o.c, o.ar || o.q.join(" ")) }
