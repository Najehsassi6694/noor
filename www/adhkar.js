/* NOOR — « Invocations » : matin, soir, après la prière, sommeil, avec compteurs et rappels.
   Les textes arabes viennent de data/adhkar.json (découpés dans les hadiths par scripts/build-adhkar.mjs),
   les versets de data/quran.json. Rien n'est écrit ici. */
"use strict";
(() => {
const TABS = ["m", "e", "p", "s"], REM = { m: [971, "07:00"], e: [972, "17:30"], s: [973, "22:00"] };
let data = null, tab = "";
const load = async () => data ||= (await fetch("data/adhkar.json").then(r => r.json())).items;
/* compteurs du jour : { day, c: { onglet: { id: n } } } ; remis à zéro chaque jour */
const state = () => { const s = store.get("adhkar", null); return s && s.day === today() ? s : { day: today(), c: {} } };
const count = (x, id) => state().c[x]?.[id] || 0;
// avant de dormir, les textes propres à ce moment passent en premier
const items = x => { const l = (data || []).filter(i => i.cats.includes(x)); return x === "s" ? [...l.filter(i => i.cats === "s"), ...l.filter(i => i.cats !== "s")] : l };
const doneIn = x => items(x).filter(i => count(x, i.id) >= i.c).length;
const byHour = (h = new Date().getHours()) => h >= 4 && h < 12 ? "m" : h >= 15 && h < 21 ? "e" : h >= 21 || h < 4 ? "s" : "p";
const src = i => `${t("ad.b_" + i.b)} ${num(i.n)} · ${t("ad.g_" + i.g)}`;

function quranHTML(q) {
  return q.map(r => {
    const [s, v] = r.split(":"), [a, b] = v.split("-").map(Number), n = +s;
    if (!okS(n)) return `<div class="blocked">${r} — ${t("quran.blocked_mini")}</div>`;
    const list = Array.from({ length: b - a + 1 }, (_, i) => a + i), tr = list.map(x => trOf(n, x)).filter(Boolean).join(" ");
    return `<div class="ad-s"><button class="eyebrow ad-ref" data-s="${n}" data-a="${a}"><span class="ref">${n}:${a === b ? a : a + "-" + b}</span> ${esc(sName(n))}</button>${a === 1 && okS(1) ? `<div class="ar ad-ar" lang="ar" dir="rtl">${arHTML(Q.a[0][0])}</div>` : ""}<div class="ar ad-ar" lang="ar" dir="rtl">${list.map(x => `${arHTML(Q.a[n - 1][x - 1])} <span class="end">﴿${arNum(x)}﴾</span>`).join(" ")}</div>${tr ? `<p class="tr" dir="auto">${esc(tr)}</p>` : ""}</div>`;
  }).join("");
}
const text = i => i.q ? quranHTML(i.q) : `<div class="ar ad-ar" lang="ar" dir="rtl">${esc(i.ar)}</div>${LANG === "ar" ? "" : `<p class="tr">${t("ad.t_" + (TR[i.id] || i.id))}</p>`}`;
const TR = { p33a: "sub", s33a: "sub", p33b: "ham", s33b: "ham", p33c: "akb", s34: "akb", p100: "tahlil" };
const NOTE = ["wake", "squls", "qadr", "iftar", "pquls", "baqara"];
function card(x, i) {
  const n = Math.min(count(x, i.id), i.c), ok = n >= i.c;
  return `<article class="card ad-card${ok ? " ok" : ""}" data-id="${i.id}">${NOTE.includes(i.id) ? `<p class="small muted ad-note">${t("ad.n_" + i.id)}</p>` : ""}${text(i)}
    <div class="ad-foot"><span class="src">${src(i)}</span><button class="ad-c" data-c="${i.id}" aria-label="${esc(t("ad.count"))}"><span>${ok ? "✓" : `${num(n)}<small>/${num(i.c)}</small>`}</span></button></div></article>`;
}
function head() {
  const all = items(tab).length, d = doneIn(tab);
  $("#adHead").innerHTML = `<div class="goal"><span class="goal-bar"><i style="width:${all ? d / all * 100 : 0}%"></i></span><b>${num(d)}/${num(all)}</b></div>${d === all ? `<p class="center ad-fin">${t("ad.done")}</p>` : ""}`;
}
function rem() {
  const a = S.settings.adh || {};
  return `<div class="card"><b class="gv-t">${t("ad.r_t")}</b>${Plugin("LocalNotifications") ? "" : `<p class="small muted">${t("ad.r_web")}</p>`}${["m", "e", "s"].map(k => `<div class="rem"><label class="tog"><input type="checkbox" data-ar="${k}" ${a[k] ? "checked" : ""}> <span>${t("ad.tab_" + k)}</span></label><input type="time" data-at="${k}" value="${a[k + "At"] || REM[k][1]}" aria-label="${esc(t("ad.tab_" + k))}"></div>`).join("")}</div>`;
}
async function render() {
  await load(); tab ||= byHour();
  $$("#adTabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.at === tab));
  $("#adBody").innerHTML = `<div id="adHead"></div>${items(tab).map(i => card(tab, i)).join("")}<button class="pill" id="adReset">${t("ad.reset")}</button>${rem()}<p class="small muted">${t("ad.note")}</p>`;
  head();
}
function tap(id) {
  const i = items(tab).find(x => x.id === id), s = state(), c = s.c[tab] ||= {}; if (!i || (c[id] || 0) >= i.c) return;
  c[id] = (c[id] || 0) + 1; store.set("adhkar", s);
  const ok = c[id] >= i.c; haptic(ok ? 300 : 15);
  const el = $(`#adBody [data-id="${id}"]`); el.classList.toggle("ok", ok);
  el.querySelector(".ad-c span").innerHTML = ok ? "✓" : `${num(c[id])}<small>/${num(i.c)}</small>`;
  if (ok) { head(); homeCard(); const nx = $$("#adBody .ad-card:not(.ok)")[0]; if (nx) nx.scrollIntoView({ block: "center", behavior: "smooth" }); else toast(t("ad.done")) }
}
function homeCard() {
  const el = $("#adhkarCard"); if (!el) return;
  const k = byHour(), all = items(k).length, d = all ? doneIn(k) : 0;
  $("#adhkarCardD").textContent = t("ad.tab_" + k) + (d ? ` · ${num(d)}/${num(all)}` : "") + (all && d === all ? " ✓" : "");
}
/* Rappels qui se répètent chaque jour ; lus par app.js (doNotifs) */
function notifs() {
  const a = S.settings.adh || {};
  return Object.keys(REM).filter(k => a[k]).map(k => { const [hour, minute] = (a[k + "At"] || REM[k][1]).split(":").map(Number); return { id: REM[k][0], title: t("ad.p_" + k), body: t("ad.p_d"), extra: { go: "adhkar", tab: k }, schedule: { on: { hour, minute, second: 0 }, allowWhileIdle: true } } });
}
async function init() {
  $("#adTabs").onclick = e => { const b = e.target.closest("[data-at]"); if (b) { tab = b.dataset.at; render(); scrollTo(0, 0) } };
  $("#adhkarCard").onclick = () => open(byHour());
  const B = $("#adBody");
  B.onclick = e => {
    const c = e.target.closest("[data-c]"); if (c) return tap(c.dataset.c);
    const r = e.target.closest(".ad-ref"); if (r) return openSurah(+r.dataset.s, +r.dataset.a);
    if (e.target.closest("#adReset")) { const s = state(); delete s.c[tab]; store.set("adhkar", s); render(); homeCard(); scrollTo(0, 0) }
  };
  B.onchange = async e => {
    const a = S.settings.adh ||= {}, k = e.target.dataset.ar, x = e.target.dataset.at; if (!k && !x) return;
    if (k) a[k] = e.target.checked; else a[x + "At"] = e.target.value ||= REM[x][1];
    saveSettings(); await scheduleNotifs(!!k && e.target.checked);
  };
  try { await load() } catch { }
  homeCard();
}
function open(x) { tab = TABS.includes(x) ? x : byHour(); route("adhkar") }
window.Adhkar = { init, show: render, open, notifs, homeCard, load, html: id => { const i = (data || []).find(x => x.id === id); return i ? `<article class="card ad-card"><p class="small muted ad-note">${t("ad.n_" + id)}</p>${text(i)}<div class="ad-foot"><span class="src">${src(i)}</span></div></article>` : "" }, refresh() { homeCard(); if (!$("#v-adhkar").hidden) render() } };
})();
