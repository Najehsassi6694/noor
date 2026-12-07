/* NOOR — Mushaf par pages (604 pages × 15 lignes, mise en page de Médine).
   data/pages.json ne contient que des POSITIONS (page, ligne, plages de mots) ; le texte vient de quran.json vérifié.
   On tourne les pages en glissant horizontalement, comme dans un Mushaf imprimé : la page suivante est à gauche,
   on la fait venir en glissant vers la droite. Le défilement vertical reste au navigateur (touch-action: pan-y). */
"use strict";
(() => {
let P = null, VM = null, cur = 1, dwellT = null;
async function load() {
  if (P) return true;
  try { const d = await fetch("data/pages.json").then(r => r.json()); P = d.pages; VM = new Map(d.verses.map(v => [v[0] + ":" + v[1], v])) } catch { return false }
  return true;
}
const pageOf = (s, a) => VM?.get(s + ":" + a)?.[2] || 1;
const words = (s, a) => Q.a[s - 1][a - 1].trim().split(/\s+/);
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

function lineHTML(segs) {
  return segs.map(([s, a, f, t]) => {
    const w = words(s, a), end = t === w.length - 1;
    let inner;
    if (S.settings.taj && TJ) { // tajweed : on reprend le rendu coloré du verset et on garde les mots de la plage
      const tmp = document.createElement("div"); tmp.innerHTML = wordsHTML(s, a, true);
      inner = [...tmp.querySelectorAll(".w")].slice(f, t + 1).map(x => x.outerHTML).join(" ");
    } else inner = w.slice(f, t + 1).map(x => isAllah(x) ? `<span class="allah">${esc(x)}</span>` : esc(x)).join(" ");
    return `<span class="pk" data-k="${s}:${a}"><span class="pkw">${inner}</span>${end ? `<span class="end">﴿${arNum(a)}﴾</span>` : ""}</span>`;
  }).join(" ");
}
/* HTML des 15 lignes d'une page n */
function pageHTML(n) {
  const p = P[n - 1];
  const special = {}; // lignes d'en-tête : avant le premier verset d'une sourate qui commence sur la page
  for (const s of p.starts) {
    const L = +Object.entries(p.lines).find(([, segs]) => segs.some(x => x[0] === s && x[1] === 1 && x[2] === 0))?.[0];
    if (!L) continue;
    if (s === 1 || s === 9) special[L - 1] = { type: "head", s };
    else { special[L - 1] = { type: "basm" }; special[L - 2] = { type: "head", s } }
  }
  let h = "";
  for (let l = 1; l <= 15; l++) {
    if (p.lines[l]) {
      const segs = p.lines[l], blocked = segs.some(([s]) => !okS(s));
      h += blocked ? `<div class="pline blocked-line">—</div>` : `<div class="pline${n <= 2 ? " center" : ""}">${lineHTML(segs)}</div>`;
    } else if (special[l]?.type === "head") h += `<div class="pline phead"><span lang="ar">سُورَةُ ${esc(Q.s[special[l].s - 1].ar)}</span></div>`;
    else if (special[l]?.type === "basm") h += `<div class="pline pbasm">${arHTML(Q.a[0][0])}</div>`;
    else if (n > 2) h += `<div class="pline empty"></div>`;
  }
  return h;
}
const surahOn = n => (Object.values(P[n - 1].lines)[0]?.[0] || [1])[0];

function render() {
  const p = P[cur - 1], box = $("#mpage");
  box.innerHTML = pageHTML(cur);
  box.classList.toggle("first", cur <= 2);
  $("#pgTop").textContent = `${t("quran.juz", { n: num(p.juz) })} · ${t("page.hizb", { n: num(p.hizb) })}`;
  $("#pgSurah").textContent = sName(surahOn(cur));
  $("#pgNum").textContent = arNum(cur);
  $("#pgInput").value = cur;
  $("#pgTitle").textContent = t("page.page", { n: num(cur) });
  fit(box); document.fonts?.ready.then(() => fit(box)); setTimeout(() => fit(box), 300);
  store.set("page", cur); store.set("lastView", "page");
  { const [s0, a0] = Object.values(p.lines)[0]?.[0] || [1, 1]; if (okS(s0)) { S.last = { s: s0, a: a0 }; store.set("last", S.last) } }
  Player.highlight();
  // une page restée 10 s à l'écran compte comme lue
  clearTimeout(dwellT);
  dwellT = setTimeout(() => { if (!$("#v-page").hidden) for (const segs of Object.values(p.lines)) for (const [s, a, f, t2] of segs) if (t2 === words(s, a).length - 1) markRead(s, a) }, 10000);
}
/* Chaque ligne doit tenir sur la largeur de la page : on réduit la police si besoin */
function fit(root = $("#mpage")) {
  // si une ligne déborde, on réduit sa police dans la proportion du débordement (deux passes pour affiner)
  root.querySelectorAll(".pline").forEach(l => {
    l.style.fontSize = "";
    for (let pass = 0; pass < 2; pass++) {
      const have = l.clientWidth, need = l.scrollWidth;
      if (need <= have + 1) break;
      const cur = parseFloat(getComputedStyle(l).fontSize);
      l.style.fontSize = (cur * have / need * 0.985).toFixed(2) + "px";
    }
  });
}
function go(n) {
  n = Math.min(604, Math.max(1, n));
  const changed = n !== cur; cur = n; render();
  if (changed) { $("#v-page").scrollTo?.(0, 0); scrollTo(0, 0) }
}

/* ===== Tourner les pages ===== */
const frame = () => $("#pgFrame"), stage = () => $("#pgStage");
let ghost = null, ghostN = 0, anim = false;
// sens : +1 = page suivante (posée à gauche), -1 = page précédente (posée à droite)
function makeGhost(dir) {
  const n = cur + dir;
  if (n < 1 || n > 604) return null;
  if (ghost && ghostN === n) return ghost;
  ghost?.remove();
  const g = document.createElement("div");
  g.className = "mframe pg-ghost"; g.setAttribute("aria-hidden", "true");
  g.innerHTML = `<div class="pg-head"><span>${esc(sName(surahOn(n)))}</span></div><div class="mpage${n <= 2 ? " first" : ""}" lang="ar" dir="rtl">${pageHTML(n)}</div><div class="pg-foot">${arNum(n)}</div>`;
  stage().appendChild(g); fit(g.querySelector(".mpage"));
  ghost = g; ghostN = n; return g;
}
function dropGhost() { ghost?.remove(); ghost = null; ghostN = 0 }
function place(dx, dir, ms = 0) {
  const W = stage().clientWidth + 16, ease = ms ? `transform ${ms}ms cubic-bezier(.22,.8,.25,1)` : "none";
  frame().style.transition = ease; frame().style.transform = dx ? `translate3d(${dx}px,0,0)` : "";
  if (ghost) { ghost.style.transition = ease; ghost.style.transform = `translate3d(${dx - dir * W}px,0,0)` }
}
/* Anime le passage à la page voisine (dir = ±1) puis l'affiche pour de bon */
function turn(dir, from = 0) {
  if (anim) return;
  const n = cur + dir;
  if (n < 1 || n > 604) { place(0, dir, 220); return }
  if (reduced()) { place(0, dir); dropGhost(); go(n); return }
  makeGhost(dir); anim = true;
  const W = stage().clientWidth + 16;
  if (!from) place(0, dir); // départ immobile (boutons, clavier)
  requestAnimationFrame(() => {
    place(dir * W, dir, Math.max(160, 300 * (1 - Math.abs(from) / W)));
    setTimeout(() => { place(0, dir); dropGhost(); go(n); anim = false }, Math.max(160, 300 * (1 - Math.abs(from) / W)) + 20);
  });
}
function initSwipe() {
  const st = stage();
  let x0 = 0, y0 = 0, dx = 0, mode = null, id = null, moved = false, trail = [];
  st.addEventListener("pointerdown", e => {
    if (anim || (e.pointerType === "mouse" && e.button !== 0)) return;
    id = e.pointerId; x0 = e.clientX; y0 = e.clientY; dx = 0; mode = null; moved = false; trail = [[e.timeStamp, e.clientX]];
  });
  st.addEventListener("pointermove", e => {
    if (e.pointerId !== id || anim) return;
    const mx = e.clientX - x0, my = e.clientY - y0;
    if (!mode) {
      if (Math.abs(mx) < 10 && Math.abs(my) < 10) return;
      mode = Math.abs(mx) > Math.abs(my) * 1.3 ? "h" : "v"; // on décide une fois : horizontal (page) ou vertical (défilement)
      if (mode === "h") { try { st.setPointerCapture(id) } catch { } st.classList.add("dragging") }
    }
    if (mode !== "h") return;
    moved = true;
    const dir = mx > 0 ? 1 : -1, n = cur + dir;
    dx = n < 1 || n > 604 ? mx * .25 : mx; // résistance à la première et à la dernière page
    if (n >= 1 && n <= 604) makeGhost(dir); else dropGhost();
    trail.push([e.timeStamp, e.clientX]); while (trail.length > 2 && e.timeStamp - trail[0][0] > 120) trail.shift();
    place(dx, dir);
  });
  const end = e => {
    if (e.pointerId !== id) return; id = null;
    st.classList.remove("dragging");
    if (mode !== "h") return;
    const W = st.clientWidth, dir = dx > 0 ? 1 : -1;
    // vitesse moyenne sur les ~120 dernières ms (jamais sur un seul intervalle, trop bruité)
    const [ta, xa] = trail[0], [tb, xb] = trail[trail.length - 1], vx = (xb - xa) / Math.max(40, tb - ta);
    if ((Math.abs(dx) > W * .22 || (Math.abs(vx) > .45 && Math.sign(vx) === dir && Math.abs(dx) > 30)) && cur + dir >= 1 && cur + dir <= 604) turn(dir, dx);
    else { place(0, dir, 220); setTimeout(() => { if (!anim) dropGhost() }, 240) }
    mode = null;
  };
  st.addEventListener("pointerup", end); st.addEventListener("pointercancel", end);
  // après un glissement, le relâchement ne doit pas ouvrir la feuille d'un verset
  st.addEventListener("click", e => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false } }, true);
  // pavé tactile : défilement horizontal à deux doigts
  let acc = 0, lock = 0;
  st.addEventListener("wheel", e => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (e.timeStamp < lock) return;
    acc += e.deltaX;
    if (Math.abs(acc) > 70) { turn(acc < 0 ? 1 : -1); acc = 0; lock = e.timeStamp + 600 }
  }, { passive: false });
}

let busy = false;
async function open(n) {
  if (busy) return; busy = true;
  try {
    if ($("#v-page").hidden) route("page");
    if (!(await load())) { $("#mpage").innerHTML = `<div class="blocked">${t("tafsir.offline")}</div>`; return }
    cur = 0; go(n || store.get("page", 1));
    if (!store.get("pgHint", 0)) { store.set("pgHint", 1); toast(t("page.swipe")) }
  } finally { busy = false }
}
function init() {
  $("#pgPrev").onclick = () => turn(-1); $("#pgNext").onclick = () => turn(1);
  $("#pgInput").onchange = e => go(+e.target.value || 1);
  $("#mpage").onclick = e => { const k = e.target.closest(".pk"); if (k) { const [s, a] = pr(k.dataset.k); openSheet(s, a) } };
  initSwipe();
  addEventListener("resize", () => { if (!$("#v-page").hidden) { dropGhost(); fit() } });
  addEventListener("keydown", e => {
    if ($("#v-page").hidden || e.target.closest?.("input,select,textarea")) return;
    if (e.key === "ArrowLeft") turn(1); if (e.key === "ArrowRight") turn(-1);
  });
}
window.Pages = { init, open, pageOf: (s, a) => VM ? pageOf(s, a) : null, load, refresh() { if (P && !$("#v-page").hidden) { dropGhost(); render() } } };
})();
