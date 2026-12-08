// Captures des vrais écrans de NOOR (mode démo, rien n'est inventé) pour la pub.
const puppeteer = require("puppeteer-core");
const path = require("path"), fs = require("fs");
const CHROME = "C:/Program Files/Google/Chrome/Application/chrome.exe";
const BASE = "http://localhost:8091/index.html";
const LANG = process.env.LANG_UI || "en"; const OUT = path.join(__dirname, LANG === "en" ? "shots" : "shots-" + LANG); fs.mkdirSync(OUT, { recursive: true });
const wait = ms => new Promise(r => setTimeout(r, ms));

const SHOTS = [
  { id: "home", q: "theme=light", run: `scrollTo(0,0)` },
  { id: "reader", q: "theme=light&taj=1", run: `openSurah(36,0)`, after: `scrollTo(0,220)` },
  { id: "mushaf", q: "theme=light&taj=1", run: `Pages.open(440)`, ms: 3500 },
  { id: "recite", q: "theme=light", run: `Recite.open(1,5); setTimeout(()=>{const R=Recite._state;R.listening=false;R.said="اياك نعبد واياك نستغفر";Recite._judge(true)},300)` },
  { id: "tafsir", q: "theme=light", run: `Learn.openTafsir(1,1)`, ms: 6000 },
  { id: "hifz", q: "theme=light", run: `openSurah(112,0)`, after: `document.querySelector('#oHifz').click(); scrollTo(0,0)` },
  { id: "wbw", q: "theme=light", run: `S.settings.wbw=true; Extras.init(); openSurah(1,0)`, after: `scrollTo(0,250)`, click: "#reader [data-s='1'][data-a='2'] .ar .w:nth-child(3)" },
  { id: "names", q: "theme=light", run: `route('names')` },
  { id: "offline", q: "theme=light", run: `route('more'); setMoreTab('settings')`, after: `document.querySelector('#offlineBox').scrollIntoView({block:'start'}); scrollBy(0,-80)` },
  { id: "player", q: "theme=dark", run: `openSurah(94,0)`, after: `Player.start(94,5); setTimeout(()=>document.querySelector('[data-s="94"][data-a="5"]')?.scrollIntoView({block:'center'}),600)`, ms: 2500 },
  { id: "dark94",q: "theme=dark", run: `openSurah(94,0)`, after: `scrollTo(0,0)` },
];

(async () => {
  const b = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--hide-scrollbars", "--mute-audio", "--autoplay-policy=no-user-gesture-required"] });
  const only = process.argv[2];
  for (const s of SHOTS) {
    if (only && !only.split(",").includes(s.id)) continue;
    const p = await b.newPage();
    await p.setViewport({ width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    await p.goto(`${BASE}?demo=1&lang=${LANG}&${s.q}#home`, { waitUntil: "domcontentloaded", timeout: 60000 });
    await wait(4000);
    try { await p.evaluate(s.run) } catch (e) { console.log(s.id, "run", e.message) }
    await wait(s.ms || 2500);
    if (s.after) try { await p.evaluate(s.after) } catch (e) { console.log(s.id, "after", e.message) }
    if (s.click) { await wait(1500); try { await p.click(s.click); await wait(1500) } catch (e) { console.log(s.id, "click", e.message) } }
    await wait(800);
    await p.screenshot({ path: path.join(OUT, s.id + ".png") });
    console.log("ok", s.id); await p.close();
  }
  await b.close();
})();
