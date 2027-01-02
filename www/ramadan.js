/* NOOR — mode Ramadan : compte à rebours, heures de l'imsak et de l'iftar, suivi des jours jeûnés,
   jours à rattraper, rappels. Les dates suivent le calendrier de NOOR et le décalage choisi dans les réglages.
   Le jeûne commence à l'aube (Fajr) ; l'imsak n'est qu'une marge de prudence, réglable et annoncée comme telle. */
"use strict";
(() => {
const MIN = 6e4, DAY = 864e5;
const G = () => S.settings.ram || (S.settings.ram = {});
const day0 = (i = 0, d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + i);
const gap = (a, b) => Math.round((b - a) / DAY);
const imsakMin = () => S.settings.ram?.im ?? 10;
/* Ramadan en cours ou prochain : premier jour, durée (29 ou 30), année hégirienne */
let memo = {};
function month() {
  const k = today() + "|" + (S.settings.hijriAdj || 0); if (memo.k === k) return memo.v;
  const h = NoorDate.hijri(day0()); let start;
  if (h.m === 9) start = day0(1 - h.d); else start = window.Give.nextHijri(1, 9, 1)[0];
  if (!start) return null;
  let len = 29; if (NoorDate.hijri(day0(29, start)).m === 9) len = 30;
  return (memo = { k, v: { start, len, y: NoorDate.hijri(start).y, now: h.m === 9, d: h.m === 9 ? h.d : 0, left: gap(day0(), start) } }).v;
}
/* Jours : { "1448": { "3": "f" | "m" } } ; adj : jours à rattraper ajoutés ou retirés à la main */
const db = () => store.get("ramadan", { y: {}, adj: 0 });
const owed = r => Math.max(0, Object.values(r.y).reduce((n, y) => n + Object.values(y).filter(v => v === "m").length, 0) + (r.adj || 0));
const times = d => { const n = new Date(d); n.setHours(12, 0, 0, 0); const p = prayerTimes(n); return p && { imsak: new Date(p.fajr - imsakMin() * MIN), fajr: p.fajr, iftar: p.maghrib } };
/* Prochain moment : [clé, heure] */
function next() {
  const now = new Date(), a = times(now); if (!a) return null;
  if (now < a.imsak) return ["imsak", a.imsak]; if (now < a.fajr) return ["fajr", a.fajr]; if (now < a.iftar) return ["iftar", a.iftar];
  const m = month(); if (m.now && m.d === m.len) return null; // dernier soir : plus de jeûne demain
  return ["imsak", times(day0(1)).imsak];
}
const dur = ms => { const m = Math.max(0, Math.ceil(ms / MIN)); return m >= 60 ? t("home.hm", { h: num(Math.floor(m / 60)), m: num(pad2(m % 60)) }) : t("home.m", { m: num(m) }) };
const inTxt = n => t("ra.to_" + n[0], { t: dur(n[1] - new Date()) });
const before = m => m.left === 1 ? t("ra.tomorrow") : t("ra.in", { n: num(m.left) });

function topCard() {
  const m = month(); if (!m) return "";
  if (!m.now) return `<div class="card ra-top"><span class="eyebrow">${t("ra.title")} ${num(m.y)}</span><b class="gv-big">${before(m)}</b><p>${t("ra.start", { d: esc(NoorDate.gregText(m.start, { year: true })) })}</p><p class="small muted">${t("ra.moon")}</p></div>`;
  const n = next();
  return `<div class="card ra-top"><span class="eyebrow">${t("ra.day", { d: num(m.d), n: num(m.len) })}</span><b class="gv-big" id="raCount">${n ? inTxt(n) : t("ra.last")}</b><p class="small muted">${t("ra.moon")}</p></div>`;
}
function timesCard() {
  const m = month(), d = m?.now ? day0() : m?.start, x = d && times(d); if (!x) return "";
  const l = (k, v) => `<div class="gv-l"><span>${t(k)}</span><b>${v}</b></div>`;
  return `<div class="card"><b class="gv-t">${t(m.now ? "ra.times" : "ra.times1")}</b><p class="small muted">${esc(coords()[0])}</p>${imsakMin() ? l("ra.imsak", fmt(x.imsak)) : ""}${l("ra.fajr", fmt(x.fajr))}${l("ra.iftar", fmt(x.iftar))}
    <label class="field"><span>${t("ra.im_l")}</span><select id="raIm">${[0, 5, 10, 15].map(v => `<option value="${v}" ${v === imsakMin() ? "selected" : ""}>${v ? t("ra.im_o", { n: num(v) }) : t("ra.im_0")}</option>`).join("")}</select></label><p class="small muted gv-h">${t("ra.im_d")}</p>
    <div class="row-btns"><button class="pill" data-go="more" data-sub="prayer">${t("ra.city")}</button></div></div>`;
}
/* Grille : pendant le mois, puis tant que des jours y sont notés */
function gridYear() { const m = month(), r = db(); if (m?.now) return { y: m.y, len: m.len, max: m.d }; const ys = Object.keys(r.y).filter(y => Object.keys(r.y[y]).length).map(Number), y = Math.max(...ys); const n = r.n?.[y] || 30; return ys.length ? { y, len: n, max: n } : null }
function gridCard() {
  const g = gridYear(); if (!g) return `<div class="card"><b class="gv-t">${t("ra.track")}</b><p class="muted">${t("ra.track_soon")}</p></div>`;
  const r = db().y[g.y] || {}, f = Object.values(r).filter(v => v === "f").length;
  return `<div class="card"><b class="gv-t">${t("ra.track")} · ${num(g.y)}</b><p class="small muted">${t("ra.track_d")}</p><div class="ra-grid">${Array.from({ length: g.len }, (_, i) => { const d = i + 1, v = r[d] || ""; return `<button class="ra-d ${v}" data-d="${d}" ${d > g.max ? "disabled" : ""} aria-label="${esc(t("ra.d", { n: num(d) }) + " : " + t("ra.v_" + (v || "0")))}"><b>${num(d)}</b><span aria-hidden="true">${v === "f" ? "✓" : v === "m" ? "↺" : ""}</span></button>` }).join("")}</div><p class="small">${t("ra.sum", { n: num(f) })}</p></div>`;
}
function oweCard() {
  const n = owed(db());
  return `<div class="card"><b class="gv-t">${t("ra.owe")}</b><div class="gv-l"><span>${t("ra.owe_d")}</span><span class="gv-step"><button class="round" data-o="-1" aria-label="${esc(t("ra.owe_less"))}" ${n ? "" : "disabled"}>−</button><b aria-live="polite">${num(n)}</b><button class="round" data-o="1" aria-label="${esc(t("ra.owe_more"))}">+</button></span></div><p class="small muted">${t("ra.owe_h")}</p></div>`;
}
function remCard() {
  const g = G(), lead = g.sMin || 45;
  return `<div class="card"><b class="gv-t">${t("ra.rem")}</b>${Plugin("LocalNotifications") ? "" : `<p class="small muted">${t("ad.r_web")}</p>`}
    <div class="rem"><label class="tog"><input type="checkbox" id="raS" ${g.sOn ? "checked" : ""}> <span>${t("ra.rem_s")}</span></label><select id="raSm" aria-label="${esc(t("ra.rem_s"))}">${[30, 45, 60, 90].map(v => `<option value="${v}" ${v === lead ? "selected" : ""}>${t("ra.rem_b", { n: num(v) })}</option>`).join("")}</select></div>
    <label class="tog ra-t"><input type="checkbox" id="raF" ${g.iOn ? "checked" : ""}> <span>${t("ra.rem_i")}</span></label></div>`;
}
async function render() {
  try { await window.Adhkar.load() } catch { }
  $("#ramBody").innerHTML = topCard() + timesCard() + gridCard() + oweCard() + remCard()
    + `<div class="list-label">${t("ra.duas")}</div>` + window.Adhkar.html("iftar") + window.Adhkar.html("qadr")
    + `<div class="card"><b class="gv-t">${t("khatm.title")}</b><p>${t("ra.khatm")}</p><div class="row-btns"><button class="pill gold" id="raK">${t("ra.khatm_b")}</button><button class="pill" id="raZ">${t("gv.f_t")}</button></div></div>`
    + `<div class="list-label">${t("gv.s_verses")}</div>` + ["2:183", "2:184", "2:185"].map(k => miniVerse(...pr(k))).join("") + `<p class="small muted">${t("ra.note")}</p>`;
}
/* Carte de l'accueil : pendant le mois et les 45 jours qui précèdent */
function homeCard() {
  const el = $("#ramCard"); if (!el || !window.Give) return; const m = month(); el.hidden = !m || (!m.now && m.left > 45); if (el.hidden) return;
  const n = m.now && next(); $("#ramCardD").textContent = m.now ? `${t("ra.day", { d: num(m.d), n: num(m.len) })}${n ? " · " + inTxt(n) : ""}` : before(m);
  el.classList.toggle("due", m.now);
}
function tick() { homeCard(); const el = $("#raCount"); if (el && !$("#v-ramadan").hidden) { const n = next(); el.textContent = n ? inTxt(n) : t("ra.last") } }
/* Rappels du mois entier, calculés à l'avance (5 jours sur iOS, limité à 64 notifications) */
function notifs(ios) {
  const g = S.settings.ram || {}, m = (g.sOn || g.iOn) && month(), now = new Date(), list = []; if (!m) return list;
  for (let i = 0, n = 0; i < m.len && n < (ios ? 5 : 30); i++) {
    const d = day0(i, m.start), x = times(d); if (!x || x.iftar < now) continue; n++;
    const at = new Date(x.fajr - (g.sMin || 45) * MIN);
    if (g.sOn && at > now) list.push({ id: 900 + i, title: t("ra.p_s"), body: t("ra.p_s_d", { t: fmt(x.fajr) }), extra: { go: "ramadan" }, schedule: { at, allowWhileIdle: true } });
    if (g.iOn) list.push({ id: 930 + i, title: t("ra.p_i"), body: t("ra.p_i_d", { c: coords()[0] }), extra: { go: "ramadan", iftar: dkey(d) }, schedule: { at: x.iftar, allowWhileIdle: true } });
  }
  return list;
}
function init() {
  $("#ramCard").onclick = () => route("ramadan");
  const B = $("#ramBody");
  B.onclick = e => {
    const d = e.target.closest("[data-d]"), o = e.target.closest("[data-o]");
    if (d) { const g = gridYear(), r = db(), y = r.y[g.y] ||= {}, k = d.dataset.d, v = y[k]; (r.n ||= {})[g.y] = g.len; if (!v) y[k] = "f"; else if (v === "f") y[k] = "m"; else delete y[k]; if (owed(r) === 0 && r.adj < 0) r.adj = -(Object.values(r.y).flatMap(Object.values).filter(x => x === "m").length); store.set("ramadan", r); haptic(15); const p = scrollY; render().then(() => { scrollTo(0, p); $(`#ramBody [data-d="${k}"]`)?.focus({ preventScroll: true }) }) }
    else if (o) { const r = db(); r.adj = (r.adj || 0) + +o.dataset.o; store.set("ramadan", r); const p = scrollY; render().then(() => { scrollTo(0, p); ($(`#ramBody [data-o="${o.dataset.o}"]:not(:disabled)`) || $('#ramBody [data-o="1"]')).focus({ preventScroll: true }) }) }
    else if (e.target.closest("#raK")) { const m = month(); if (m?.now && !store.get("khatm", null)) window.Khatm.start(m.len - m.d + 1); route("khatm") }
    else if (e.target.closest("#raZ")) window.Give.open("f");
    else { const b = e.target.closest(".mini-verse"); if (b) openSurah(+b.dataset.s, +b.dataset.a) }
  };
  B.onchange = async e => {
    const g = G(), id = e.target.id; let ask = false;
    if (id === "raIm") g.im = +e.target.value; else if (id === "raSm") g.sMin = +e.target.value;
    else if (id === "raS") ask = g.sOn = e.target.checked; else if (id === "raF") ask = g.iOn = e.target.checked; else return;
    saveSettings(); if (id === "raIm") { const p = scrollY; await render(); scrollTo(0, p); homeCard() } await scheduleNotifs(ask);
  };
  homeCard(); setInterval(tick, 20000);
}
window.Ramadan = { init, show: render, notifs, homeCard, month, next, times, owed, refresh() { memo = {}; homeCard(); if (!$("#v-ramadan").hidden) render() } };
})();
