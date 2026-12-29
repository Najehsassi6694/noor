/* NOOR — « Donner » : calcul de la zakat, zakat al-fitr, sadaqa et leurs rappels.
   NOOR ne reçoit et ne transmet aucun argent. Les montants restent sur l'appareil (clé « zakat », absente du code de sauvegarde).
   Là où les avis des savants diffèrent, la page le dit et laisse choisir. */
"use strict";
(() => {
const NISAB = { gold: 85, silver: 595 }, RATE = 0.025, SA = [2.2, 3.25];
const FIELDS = ["pg", "ps", "cash", "gold", "silver", "trade", "owed", "debt"];
/* Associations contrôlées une à une sur des sources officielles (preuves et refus : docs/associations.md).
   À revérifier au moins une fois par an ; changer alors gv.as_date. « tabs » : où l'association est proposée. */
const ORGS = [
  { k: "o1", tabs: "zs", url: { fr: "https://zakat.unhcr.org/fr/", en: "https://zakat.unhcr.org/mena/en/", ar: "https://zakat.unhcr.org/mena/" }, proof: "https://zakat.unhcr.org/fr/fatwa/" },
  { k: "o2", tabs: "zfs", url: "https://www.sosve.tn/faire-le-zakaat/", proof: "https://www.sosve.tn/rapports-des-commissaires-aux-comptes/" },
  { k: "o3", tabs: "zfs", url: "https://sif.org/zakat-al-maal", sUrl: "https://sif.org/", proof: "https://www.ccomptes.fr/sites/default/files/2026-07/20260703-Association-Secours-Islamique-France.pdf" },
];
const HELP = [
  { k: "h_tn", tel: "1868", url: "https://www.social.gov.tn/fr/contactez-nous" },
  { k: "h_fr", tel: "115", url: "https://soliguide.fr/fr" },
  { k: "h_un", url: { fr: "https://help.unhcr.org/fr/", en: "https://help.unhcr.org/", ar: "https://help.unhcr.org/ar/" } },
  { k: "h_o" },
];
let tab = "z", from = "z";
const Z = () => store.get("zakat", {});
const G = () => S.settings.give || (S.settings.give = {});
const nf = (n, d = 2) => new Intl.NumberFormat(LANG === "ar" ? "ar-u-nu-arab" : LANG === "en" ? "en-GB" : "fr-FR", { maximumFractionDigits: d }).format(n);

/* Lit un montant tapé à la main : « 1 250,50 », « 1,250.50 », « ١٢٥٠٫٥ ». Renvoie un nombre ≥ 0.
   Le champ est réécrit en clair quand on le quitte : la personne voit comment il a été compris. */
function parse(v) {
  let s = String(v).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d)).replace(/٬/g, "").replace(/٫/g, ".").replace(/[^\d.,]/g, "");
  const c = s.split(",").length - 1, p = s.split(".").length - 1;
  if (c && p) { const dec = s.lastIndexOf(",") > s.lastIndexOf(".") ? "," : "."; s = s.split(dec === "," ? "." : ",").join("").replace(dec, ".") }
  else if (c > 1 || p > 1 || (LANG === "en" && c === 1 && /^\d{1,3},\d{3}$/.test(s))) s = s.replace(/[.,]/g, "");
  else s = s.replace(",", ".");
  const n = parseFloat(s); return isFinite(n) ? n : 0;
}
/* Calcul seul, sans affichage */
function calc(z) {
  const v = k => +z[k] || 0, b = z.basis === "silver" ? "silver" : "gold";
  if (!(b === "gold" ? v("pg") : v("ps"))) return { need: "price" };
  if (v("gold") && !v("pg")) return { need: "g" };
  if (v("silver") && !v("ps")) return { need: "s" };
  const total = Math.max(0, v("cash") + v("gold") * v("pg") + v("silver") * v("ps") + v("trade") + v("owed") - v("debt"));
  const nisab = NISAB[b] * (b === "gold" ? v("pg") : v("ps"));
  return { total, nisab, due: total + 1e-9 >= nisab ? Math.ceil(total * RATE * 100 - 1e-6) / 100 : 0 };
}

/* ---- Dates hégiriennes ---- */
const day0 = (i = 0) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + i) };
let memo = { k: "", v: null };
/* Prochains jours (aujourd'hui compris) qui tombent le d du mois m. Le 30 devient le 29 si le mois n'a que 29 jours. */
function nextHijri(d, m, n = 3) {
  const k = [d, m, n, dkey(new Date()), S.settings.hijriAdj].join(); memo.v ||= {}; if (memo.v[k]) return memo.v[k];
  const out = [];
  for (let i = 0; i < 1150 && out.length < n; i++) {
    const h = NoorDate.hijri(day0(i));
    if (h.m === m && (h.d === d || (d === 30 && h.d === 29 && NoorDate.hijri(day0(i + 1)).d === 1))) out.push(day0(i));
  }
  return memo.v[k] = out;
}
const at = (d, h, off = 0) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + off, h);
const zDate = () => { const g = G(); if (!g.zd) { const h = NoorDate.hijri(new Date()); g.zd = h.d; g.zm = h.m } return [g.zd, g.zm] };

/* ---- Rappels : lus par app.js (doNotifs). Aucun montant n'apparaît dans une notification. ---- */
function notifs() {
  const g = S.settings.give || {}, now = new Date(), list = [];
  const add = (from, evs) => evs.filter(e => e.at > now).sort((a, b) => a.at - b.at).slice(0, 4).forEach((e, i) => list.push({ id: from + i, title: t(e.t), body: t(e.d), extra: { go: "give", tab: e.tab }, schedule: { at: e.at, allowWhileIdle: true } }));
  if (g.zOn && g.zd) add(981, nextHijri(g.zd, g.zm).flatMap(d => [{ at: at(d, 10, -7), t: "gv.n_z7_t", d: "gv.n_z_d", tab: "z" }, { at: at(d, 10), t: "gv.n_z_t", d: "gv.n_z_d", tab: "z" }]));
  if (g.fOn) add(985, [...nextHijri(25, 9).map(d => ({ at: at(d, 11), t: "gv.n_f1_t", d: "gv.n_f_d", tab: "f" })), ...nextHijri(29, 9).map(d => ({ at: at(d, 11), t: "gv.n_f2_t", d: "gv.n_f_d", tab: "f" }))]);
  if (g.sFreq) {
    const [hour, minute] = (g.sAt || "11:00").split(":").map(Number), on = { hour, minute, second: 0 };
    if (g.sFreq === "w") on.weekday = 6; else if (g.sFreq === "m") on.day = 1;
    list.push({ id: 990, title: t("gv.n_s_t"), body: t("gv.n_s_d"), extra: { go: "give", tab: "s" }, schedule: { on, allowWhileIdle: true } });
  }
  return list;
}
/* Ce qui est à rappeler aujourd'hui, pour la carte de l'accueil : [texte, onglet] */
function dueNow() {
  const g = S.settings.give || {}, d = new Date();
  if (g.zOn && g.zd) { const n = Math.round((nextHijri(g.zd, g.zm)[0] - day0()) / 864e5); if (n <= 7) return [n ? t("gv.h_z", { n: num(n) }) : t("gv.h_z0"), "z"] }
  if (g.fOn) { const h = NoorDate.hijri(d); if (h.m === 9 && h.d >= 25) return [t("gv.n_f1_t"), "f"] }
  if (g.sFreq === "d" || (g.sFreq === "w" && d.getDay() === 5) || (g.sFreq === "m" && d.getDate() === 1)) return [t("gv.n_s_t"), "s"];
  return null;
}
function homeCard() { const el = $("#giveCard"); if (!el) return; const d = dueNow(); $("#giveCardD").textContent = d ? d[0] : t("gv.card"); el.classList.toggle("due", !!d) }

/* ---- Affichage ---- */
const inp = (k, z, hint) => `<label class="field"><span>${t("gv." + k)}</span><input data-zf="${k}" inputmode="decimal" autocomplete="off" value="${z[k] ? esc(nf(z[k], 3)) : ""}" placeholder="${num(0)}"></label>${hint ? `<p class="small muted gv-h">${t(hint)}</p>` : ""}`;
const verses = l => l.map(k => miniVerse(...pr(k))).join("");
const check = () => `<div class="card"><b class="gv-t">${t("gv.check")}</b><ul class="gv-ul">${[1, 2, 3, 4].map(i => `<li>${t("gv.c" + i)}</li>`).join("")}</ul></div>`;
const byLang = u => typeof u === "string" ? u : u[LANG] || u.en;
const ext = (u, l, c = "") => `<a class="pill${c}" href="${u}" target="_blank" rel="noopener noreferrer">${l}</a>`;
const orgs = x => `<div class="card"><b class="gv-t">${t("gv.as_t")}</b><p class="small muted">${t("gv.as_d", { d: t("gv.as_date") })}</p>${ORGS.filter(o => o.tabs.includes(x)).map(o => {
  const u = x !== "z" && o.sUrl || byLang(o.url);
  return `<div class="gv-org"><span class="eyebrow">${t("gv." + o.k)}</span><b>${t("gv." + o.k + "_n")}</b><p>${t("gv." + o.k + "_d")}</p><div class="row-btns">${ext(u, t("gv.as_go"), " gold")}${ext(o.proof, t("gv." + o.k + "_p"))}</div></div>`;
}).join("")}<p class="small muted">${t("gv.as_no")}</p></div>`;
const helpBtn = () => `<button class="pill gv-help" data-ghelp>${t("gv.h_btn")}</button>`;
const helpTab = () => `<div class="card"><b class="gv-t">${t("gv.h_t")}</b><p>${t("gv.h_d")}</p><p><b>${t("gv.h_w")}</b></p></div>
    ${HELP.map(h => `<div class="card"><b class="gv-t">${t("gv." + h.k)}</b><p>${t("gv." + h.k + "_d")}</p>${h.url ? `<div class="row-btns">${h.tel ? `<a class="pill gold" href="tel:${h.tel}">${t("gv." + h.k + "_c")}</a>` : ""}${ext(byLang(h.url), t("gv." + h.k + "_w"))}</div>` : ""}</div>`).join("")}
    <button class="pill" data-gback>${t("gv.h_back")}</button>`;
const note = () => `<p class="small muted">${t("gv.note")}</p>`;
const line = (k, v) => `<div class="gv-l"><span>${t(k)}</span><b>${v}</b></div>`;
function result() {
  const r = calc(Z()), el = $("#gvRes"); if (!el) return;
  el.innerHTML = r.need ? `<p class="muted center">${t(r.need === "price" ? "gv.need_price" : "gv.need_" + r.need)}</p>`
    : `<span class="eyebrow">${t(r.due ? "gv.due" : "gv.none")}</span>${r.due ? `<b class="gv-big">${nf(r.due)}</b>` : `<p>${t("gv.none_d")}</p>`}${line("gv.total", nf(r.total))}${line("gv.nisab", nf(r.nisab))}${r.due ? `<p class="small muted">${t("gv.hawl")}</p>` : ""}`;
}
function zakatTab() {
  const z = Z(), b = z.basis === "silver" ? "silver" : "gold";
  return `<div class="card"><b class="gv-t">${t("gv.z_t")}</b><p>${t("gv.z_d")}</p><p class="small muted">🔒 ${t("gv.private")}</p>
    <div class="field"><span>${t("gv.basis")}</span><div class="seg small">${["gold", "silver"].map(x => `<button data-zb="${x}" aria-selected="${x === b}">${t("gv.b_" + x)}</button>`).join("")}</div></div><p class="small muted gv-h">${t("gv.basis_d")}</p>
    ${inp("pg", z)}${inp("ps", z, "gv.price_d")}${inp("cash", z)}${inp("gold", z, "gv.gold_d")}${inp("silver", z)}${inp("trade", z)}${inp("owed", z)}${inp("debt", z)}</div>
    <div class="card gv-res" id="gvRes" aria-live="polite"></div>
    <div class="row-btns"><button class="pill gold" data-gremind>${t("gv.remind")}</button><button class="pill" data-gclear>${t("gv.clear")}</button></div>
    <div class="list-label">${t("gv.who")}</div>${verses(["9:60"])}${orgs("z")}${check()}${note()}`;
}
function fitrOut() {
  const z = Z(), n = z.n || 1;
  $("#gvN").textContent = num(n); $("#gvKg").textContent = t("gv.f_kg", { a: nf(n * SA[0]), b: nf(n * SA[1]) });
  $("#gvFT").innerHTML = z.amt ? line("gv.f_tot", nf(n * z.amt)) : "";
}
const fitrTab = () => `<div class="card"><b class="gv-t">${t("gv.f_t")}</b><p>${t("gv.f_d")}</p>
    <div class="gv-l"><span>${t("gv.f_n")}</span><span class="gv-step"><button class="round" data-gn="-1" aria-label="${t("gv.f_less")}">−</button><b id="gvN" aria-live="polite"></b><button class="round" data-gn="1" aria-label="${t("gv.f_more")}">+</button></span></div>
    <div class="gv-l"><span>${t("gv.f_food")}</span><b id="gvKg"></b></div><p class="small muted">${t("gv.f_food_d")}</p>
    <label class="field"><span>${t("gv.f_amt")}</span><input data-zf="amt" inputmode="decimal" autocomplete="off" value="${Z().amt ? esc(nf(Z().amt, 3)) : ""}" placeholder="${num(0)}"></label>
    <div id="gvFT" aria-live="polite"></div><p class="small muted">${t("gv.f_cash")}</p></div>${orgs("f")}${check()}${note()}`;
const sadaqaTab = () => `<div class="card"><b class="gv-t">${t("gv.s_t")}</b><p>${t("gv.s_d")}</p></div>
    <div class="card"><b class="gv-t">${t("gv.s_ways")}</b><ul class="gv-ul">${[1, 2, 3, 4, 5].map(i => `<li>${t("gv.w" + i)}</li>`).join("")}</ul></div>${orgs("s")}${check()}
    <div class="list-label">${t("gv.s_verses")}</div>${verses(["2:261", "2:271", "2:274", "2:215"])}`;
function remTab() {
  const g = G(), [zd, zm] = zDate(), L = LANG in NoorDate.HIJRI ? LANG : "en", nx = nextHijri(zd, zm)[0];
  const opt = (v, l, s) => `<option value="${v}" ${s ? "selected" : ""}>${l}</option>`;
  return `<div class="card"><b class="gv-t">${t("gv.r_t")}</b>${Plugin("LocalNotifications") ? "" : `<p class="small muted">${t("gv.r_web")}</p>`}
    <label class="tog gv-r"><input type="checkbox" id="gvZ" ${g.zOn ? "checked" : ""}> <span>${t("gv.r_z")}</span></label>
    <p class="small muted">${t("gv.r_z_d")}</p>
    <div class="gv-date"><label class="field"><span>${t("gv.r_day")}</span><select id="gvZd">${Array.from({ length: 30 }, (_, i) => opt(i + 1, num(i + 1), i + 1 === zd)).join("")}</select></label><label class="field"><span>${t("gv.r_month")}</span><select id="gvZm">${NoorDate.HIJRI[L].map((m, i) => opt(i + 1, m, i + 1 === zm)).join("")}</select></label><button class="pill" id="gvToday">${t("gv.r_today")}</button></div>
    ${nx ? `<p class="small">${t("gv.r_next", { d: esc(NoorDate.gregText(nx, { year: true })) })}</p>` : ""}
    <label class="tog gv-r"><input type="checkbox" id="gvF" ${g.fOn ? "checked" : ""}> <span>${t("gv.r_f")}</span></label>
    <div class="gv-date gv-r"><label class="field"><span>${t("gv.r_s")}</span><select id="gvS">${[["", "off"], ["d", "dly"], ["w", "wk"], ["m", "mo"]].map(([v, l]) => opt(v, t("gv.r_" + l), (g.sFreq || "") === v)).join("")}</select></label><label class="field"><span>${t("gv.r_at")}</span><input type="time" id="gvSat" value="${g.sAt || "11:00"}"></label></div></div>`;
}
function render() {
  $$("#gvTabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.gt === tab));
  $("#giveBody").innerHTML = ("zfs".includes(tab) ? helpBtn() : "") + { z: zakatTab, f: fitrTab, s: sadaqaTab, r: remTab, h: helpTab }[tab]();
  if (tab === "z") result(); if (tab === "f") fitrOut();
}
function setTab(x) { tab = "zfsrh".includes(x) ? x : "z"; render(); scrollTo(0, 0) }
const put = (k, v) => { const z = Z(); if (v) z[k] = v; else delete z[k]; store.set("zakat", z) };
async function saveRem(ask) { saveSettings(); render(); homeCard(); await scheduleNotifs(ask) }
function init() {
  $("#gvTabs").onclick = e => { const b = e.target.closest("[data-gt]"); if (b) setTab(b.dataset.gt) };
  $("#giveCard")?.addEventListener("click", () => { const d = dueNow(); tab = d ? d[1] : "z"; route("give") });
  const B = $("#giveBody");
  B.oninput = e => { const k = e.target.dataset?.zf; if (!k) return; put(k, parse(e.target.value)); k === "amt" ? fitrOut() : result() };
  B.addEventListener("focusout", e => { const k = e.target.dataset?.zf; if (k) { const v = Z()[k]; e.target.value = v ? nf(v, 3) : "" } });
  B.onclick = e => {
    const c = s => e.target.closest(s); let b;
    if (b = c("[data-zb]")) { put("basis", b.dataset.zb); $$("#giveBody [data-zb]").forEach(x => x.setAttribute("aria-selected", x === b)); result() }
    else if (b = c("[data-gn]")) { put("n", Math.max(1, Math.min(99, (Z().n || 1) + +b.dataset.gn))); fitrOut() }
    else if (c("[data-gclear]")) { const z = Z(); FIELDS.forEach(k => delete z[k]); store.set("zakat", z); render(); toast(t("gv.cleared")) }
    else if (c("[data-gremind]")) setTab("r");
    else if (c("[data-ghelp]")) { from = tab; setTab("h") }
    else if (c("[data-gback]")) setTab(from);
    else if (c("#gvToday")) { const h = NoorDate.hijri(new Date()); Object.assign(G(), { zd: h.d, zm: h.m }); saveRem(false) }
    else if (b = c(".mini-verse")) openSurah(+b.dataset.s, +b.dataset.a);
  };
  B.onchange = e => {
    const g = G(), id = e.target.id, v = e.target.value; zDate();
    if (id === "gvZ") g.zOn = e.target.checked; else if (id === "gvF") g.fOn = e.target.checked;
    else if (id === "gvZd") g.zd = +v; else if (id === "gvZm") g.zm = +v; else if (id === "gvS") g.sFreq = v; else if (id === "gvSat") g.sAt = v || "11:00"; else return;
    saveRem((id === "gvZ" || id === "gvF") ? e.target.checked : id === "gvS" && !!v);
  };
  homeCard(); scheduleNotifs();
}
window.Give = { init, notifs, calc, parse, nextHijri, dueNow, homeCard, show: render, open(x) { tab = "zfsr".includes(x) ? x : "z"; route("give") }, refresh() { homeCard(); if (!$("#v-give").hidden) render() } };
})();
