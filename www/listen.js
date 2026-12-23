/* NOOR — écoute du Coran complet : sourates entières, plusieurs récitateurs et riwayat (mp3quran.net),
   commandes média du navigateur quand elles existent (pas de service de premier plan sur Android),
   téléchargement pour l'écoute sans connexion, répétition, aléatoire, vitesse et minuterie.
   Les fichiers audio sont des enregistrements authentiques : rien n'est généré ni modifié. */
"use strict";
(() => {
const CACHE = "noor-mp3-v1";
const pad3 = n => String(n).padStart(3, "0");
const fmt = x => { x = Math.max(0, Math.floor(x || 0)); const h = Math.floor(x / 3600), m = Math.floor(x / 60) % 60, s = x % 60; return num((h ? h + ":" + pad2(m) : m) + ":" + pad2(s)) };
const ICON = {
  play: '<path d="M7 5v14l12-7z"/>', pause: '<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>',
  star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  dl: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>', ok: '<path d="m5 12 5 5 9-10"/>',
};

let DATA = null, tab = "all", recQ = "", surQ = "";
const L = Object.assign({ rid: 0, mi: 0, s: 1, t: 0, repeat: "all", shuffle: false, speed: 1 }, store.get("mp3", {}));
let on = false, sleepUntil = 0, sleepEnd = false, blobUrl = null, seq = 0, lastPos = 0, hist = [];
const favs = () => store.get("mp3fav", []);
const dls = () => store.get("mp3dl", {});
const audio = new Audio(); audio.preload = "auto";

/* ---------- données ---------- */
async function load() {
  if (DATA) return DATA;
  DATA = await fetch("data/mp3.json", { cache: "no-cache" }).then(r => r.json());
  return DATA;
}
const recBy = id => DATA?.r.find(r => r[0] === id);
const rName = r => LANG === "ar" ? r[2] : r[1];
/* style de chaque enregistrement, tel que mp3quran le nomme : mr = ترتيل (murattal), mj = تجويد (mujawwad), ml = تعليم (muʿallim) */
const mStyle = m => /Mojawwad/i.test(m[1]) ? "mj" : /Mo'lim/i.test(m[1]) ? "ml" : /Murattal/i.test(m[1]) ? "mr" : /1387/.test(m[1]) ? "y67" : /Featured/i.test(m[1]) ? "ft" : "";
const mSplit = s => { const i = s.lastIndexOf(" - "); return i < 0 ? ["", s] : [s.slice(0, i), s.slice(i + 3)] };
const mRiwaya = m => { const r = mSplit(LANG === "ar" ? m[2] : m[1])[0].replace(/[\s-]+$/, ""); return LANG === "ar" ? r : r.replace(/^Rewayat\s+/i, "").replace(/A'n/g, "ʿan") };
const mStyleName = m => { const st = mStyle(m); return st ? t("ls.st_" + st) : mSplit(LANG === "ar" ? m[2] : m[1])[1] };
const mName = m => { const r = mRiwaya(m); return r ? mStyleName(m) + " · " + r : mStyleName(m) };
const STY_ORDER = ["mr", "mj", "ml", "y67", "ft", ""];
const hasMj = r => r[4].some(m => mStyle(m) === "mj");
const surahsOf = m => m[3] ? String(m[3]).split(",").map(Number).filter(n => n >= 1 && n <= 114) : Array.from({ length: 114 }, (_, i) => i + 1);
const urlOf = (m, s) => m[0] + pad3(s) + ".mp3";
const cur = () => { const r = recBy(L.rid); return r ? { r, m: r[4][L.mi] || r[4][0] } : null };
const save = () => store.set("mp3", { rid: L.rid, mi: L.mi, s: L.s, t: Math.floor(audio.currentTime || L.t || 0), repeat: L.repeat, shuffle: L.shuffle, speed: L.speed });

/* ---------- session média : notification, casque, Bluetooth (si le navigateur la gère) ---------- */
const MS = () => Plugin("MediaSession");
const webMS = () => "mediaSession" in navigator ? navigator.mediaSession : null;
async function msCall(fn) { try { await fn() } catch { } }
function mediaMeta() {
  const c = cur(); if (!c) return;
  const meta = { title: sName(L.s), artist: rName(c.r), album: "NOOR · " + mName(c.m) };
  const n = MS();
  if (n) msCall(() => n.setMetadata(meta));
  else if (webMS() && window.MediaMetadata) msCall(() => { webMS().metadata = new MediaMetadata({ ...meta, artwork: [{ src: "icon.svg", sizes: "512x512", type: "image/svg+xml" }] }) });
}
function mediaState() {
  const st = !on ? "none" : audio.paused ? "paused" : "playing", n = MS();
  if (n) msCall(() => n.setPlaybackState({ playbackState: st }));
  else if (webMS()) msCall(() => { webMS().playbackState = st });
}
function mediaPos() {
  if (!on || !isFinite(audio.duration) || !audio.duration) return;
  const p = { duration: audio.duration, position: Math.min(audio.currentTime, audio.duration), playbackRate: audio.playbackRate || 1 }, n = MS();
  if (n) msCall(() => n.setPositionState(p)); else if (webMS()?.setPositionState) msCall(() => webMS().setPositionState(p));
}
function mediaHandlers() {
  const H = {
    play: () => resume(), pause: () => audio.pause(), stop: () => close(),
    nexttrack: () => next(true), previoustrack: () => prev(),
    seekforward: () => skip(10), seekbackward: () => skip(-10),
    seekto: d => { if (d && d.seekTime != null) { audio.currentTime = d.seekTime; mediaPos() } },
  };
  const n = MS();
  for (const [a, f] of Object.entries(H)) {
    if (n) msCall(() => n.setActionHandler({ action: a }, f));
    else if (webMS()) msCall(() => webMS().setActionHandler(a, f));
  }
}

/* ---------- lecture ---------- */
async function srcFor(url) {
  if (dls()[url] && "caches" in window) {
    try { const r = await (await caches.open(CACHE)).match(url); if (r) { if (blobUrl) URL.revokeObjectURL(blobUrl); blobUrl = URL.createObjectURL(await r.blob()); return blobUrl } } catch { }
  }
  return url;
}
async function play(rid, mi, s, t0 = 0) {
  await load();
  const r = recBy(rid); if (!r) return;
  const m = r[4][mi] || r[4][0];
  if (!surahsOf(m).includes(s)) s = surahsOf(m)[0];
  if (window.Player?.on) window.Player.stop();
  if (on && (L.rid !== rid || L.s !== s)) hist.push(L.s);
  Object.assign(L, { rid, mi: r[4].indexOf(m), s, t: t0 });
  const my = ++seq, src = await srcFor(urlOf(m, s));
  if (my !== seq) return;
  on = true;
  audio.src = src; audio.playbackRate = L.speed;
  if (t0 > 0) audio.addEventListener("loadedmetadata", () => { try { audio.currentTime = t0 } catch { } }, { once: true });
  audio.play().catch(e => { if (e?.name !== "AbortError") toast(t("ls.err")); ui() });
  mediaMeta(); mediaHandlers(); save(); ui();
}
function resume() {
  if (!on) { const c = cur(); if (c) return play(L.rid, L.mi, L.s, L.t); return }
  audio.play().catch(() => toast(t("ls.err")));
}
const toggle = () => audio.paused ? resume() : audio.pause();
function skip(d) { if (isFinite(audio.duration)) { audio.currentTime = Math.max(0, Math.min(audio.duration - 0.5, audio.currentTime + d)); mediaPos() } }
function next(manual = false) {
  const c = cur(); if (!c) return;
  const list = surahsOf(c.m);
  if (!manual && L.repeat === "one") return play(L.rid, L.mi, L.s);
  let s;
  if (L.shuffle && list.length > 1) { do s = list[Math.floor(Math.random() * list.length)]; while (s === L.s) }
  else {
    const i = list.indexOf(L.s);
    if (i < list.length - 1) s = list[i + 1];
    else if (L.repeat === "all" || manual) s = list[0];
    else { audio.pause(); audio.currentTime = 0; L.t = 0; save(); ui(); return }
  }
  play(L.rid, L.mi, s);
}
function prev() {
  const c = cur(); if (!c) return;
  if (audio.currentTime > 4) { audio.currentTime = 0; return }
  const list = surahsOf(c.m);
  let s = L.shuffle && hist.length ? hist.pop() : list[(list.indexOf(L.s) - 1 + list.length) % list.length];
  play(L.rid, L.mi, s);
  if (L.shuffle) hist.pop();
}
function close() {
  save(); audio.pause(); on = false; sleepUntil = 0; sleepEnd = false;
  $("#lfull").hidden = true; ui(); mediaState();
}

/* ---------- minuterie, répétition, vitesse ---------- */
const SLEEPS = [0, 15, 30, 45, 60, -1];
function cycleSleep() {
  const curv = sleepEnd ? -1 : sleepUntil ? Math.round((sleepUntil - Date.now()) / 60000) : 0;
  const i = SLEEPS.findIndex(v => v === -1 ? curv === -1 : v >= curv && v !== 0 && curv !== 0);
  const nv = SLEEPS[((curv === 0 ? 0 : i < 0 ? 0 : i) + 1) % SLEEPS.length];
  sleepEnd = nv === -1; sleepUntil = nv > 0 ? Date.now() + nv * 60000 : 0;
  toast(nv === 0 ? t("ls.sleep_off") : nv === -1 ? t("ls.sleep_set_end") : t("ls.sleep_set", { n: num(nv) }));
  ui();
}
function cycleRepeat() { L.repeat = { all: "one", one: "off", off: "all" }[L.repeat] || "all"; toast(t("ls.repeat_" + L.repeat)); save(); ui() }
function toggleShuffle() { L.shuffle = !L.shuffle; hist = []; toast(t(L.shuffle ? "ls.shuffle_on" : "ls.shuffle_off")); save(); ui() }
function cycleSpeed() { const sp = [0.75, 1, 1.25, 1.5]; L.speed = sp[(sp.indexOf(L.speed) + 1) % sp.length] || 1; audio.playbackRate = L.speed; save(); ui(); mediaPos() }

/* ---------- téléchargements (Cache Storage, sans connexion) ---------- */
const busy = new Map();
async function download(url, label, onProg, signal) {
  if (!("caches" in window)) throw new Error("cache");
  const r = await fetch(url, { mode: "cors", signal }); if (!r.ok || !r.body) throw new Error("net");
  const total = +r.headers.get("content-length") || 0, rd = r.body.getReader(), parts = []; let got = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; onProg?.(total ? got / total : 0) }
  const blob = new Blob(parts, { type: "audio/mpeg" });
  await (await caches.open(CACHE)).put(url, new Response(blob, { headers: { "Content-Type": "audio/mpeg", "Content-Length": String(blob.size) } }));
  const d = dls(); d[url] = { rid: L.rid, size: blob.size, at: Date.now(), label }; store.set("mp3dl", d);
}
async function removeDl(url) {
  try { await (await caches.open(CACHE)).delete(url) } catch { }
  const d = dls(); delete d[url]; store.set("mp3dl", d);
}
/* supprimer d'un coup tous les téléchargements d'un enregistrement (deux appuis) */
async function removeAll(key, btn) {
  const [rid, mi] = key.split("|").map(Number), r = recBy(rid), m = r[4][mi];
  if (bulk.run && bulk.rid === rid && bulk.mi === mi) { toast(t("ls.all_other", { r: rName(r) })); return }
  if (!btn.dataset.armed) { btn.dataset.armed = 1; btn.textContent = t("ls.dl_ask_del"); setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = t("ls.del_all") } }, 3000); return }
  btn.disabled = true;
  const urls = surahsOf(m).map(s => urlOf(m, s)).filter(u => dls()[u]);
  try { const c = await caches.open(CACHE); await Promise.all(urls.map(u => c.delete(u))) } catch { }
  const d = dls(); urls.forEach(u => delete d[u]); store.set("mp3dl", d);
  toast(t("ls.dl_del")); renderList(); renderRec();
}
async function dlSurah(rid, mi, s, btn) {
  const r = recBy(rid), m = r[4][mi], url = urlOf(m, s);
  if (busy.has(url)) return;
  if (dls()[url]) {
    if (btn?.dataset.armed) { await removeDl(url); toast(t("ls.dl_del")); renderRec(); return }
    if (btn) { btn.dataset.armed = 1; toast(t("ls.dl_ask_del")); setTimeout(() => btn && delete btn.dataset.armed, 2500) }
    return;
  }
  toast(t("ls.dl_start", { s: sName(s) }));
  busy.set(url, 0);
  const paint = p => { const b = $(`[data-ldl="${s}"]`); if (b) b.style.setProperty("--p", p) ; if (b) b.classList.add("busy") };
  try { await download(url, `${r[1]} · ${s}`, p => { busy.set(url, p); paint(p) }); toast(t("ls.dl_done", { s: sName(s) })) }
  catch { toast(t("ls.dl_err")) }
  finally { busy.delete(url); renderRec() }
}

/* ---------- tout télécharger : les sourates manquantes, une par une, avec la même fonction que le bouton de chaque sourate ---------- */
const bulk = { run: false, rid: 0, mi: 0, s: 0, p: 0, ctl: null, ask: "", need: 0, n: 0 };
const viewKey = () => view.rid + "|" + view.mi;
const bulkHere = () => bulk.run && bulk.rid === view.rid && bulk.mi === view.mi;
const missing = m => { const d = dls(); return surahsOf(m).filter(s => !d[urlOf(m, s)]) };
const fmtSize = b => { const g = b >= 1e9, x = g ? (b / 1e9).toFixed(1) : String(Math.max(1, Math.round(b / 1e6))); return num(LANG === "fr" ? x.replace(".", ",") : x) + "\u00a0" + t(g ? "ls.gb" : "ls.mb") };
const wait = ms => new Promise(r => setTimeout(r, ms));
async function sizeOf(urls) { // taille totale annoncée par le serveur ; 0 si une seule manque
  let sum = 0, i = 0, ok = true;
  const work = async () => { while (ok && i < urls.length) { const u = urls[i++]; try { const n = +(await fetch(u, { method: "HEAD", mode: "cors" })).headers.get("content-length"); if (n) sum += n; else ok = false } catch { ok = false } } };
  await Promise.all(Array.from({ length: 8 }, work));
  return ok ? sum : 0;
}
async function bulkTap() {
  if (bulk.run) { if (bulkHere()) bulk.ctl.abort(); else toast(t("ls.all_other", { r: rName(recBy(bulk.rid)) })); return }
  const key = viewKey(), r = recBy(view.rid), m = r[4][view.mi] || r[4][0], todo = missing(m);
  if (!todo.length || bulk.ask === key + "?") return;
  if (bulk.ask !== key) { // premier appui : on annonce la taille avant de lancer quoi que ce soit
    bulk.ask = key + "?"; renderBulk();
    const need = await sizeOf(todo.map(s => urlOf(m, s)));
    if (bulk.ask !== key + "?") return;
    bulk.ask = viewKey() === key ? key : ""; bulk.need = need; renderBulk();
    return;
  }
  bulk.ask = "";
  try { const e = await navigator.storage.estimate(); if (bulk.need && e.quota && e.quota - e.usage < bulk.need) { toast(t("ls.all_space")); renderBulk(); return } } catch { }
  if (bulk.run) return;
  navigator.storage?.persist?.().catch(() => { });
  bulkRun(r, view.mi);
}
async function bulkRun(r, mi) {
  const m = r[4][mi], ctl = new AbortController();
  Object.assign(bulk, { run: true, rid: r[0], mi, s: 0, p: 0, ctl });
  Awake.hold = true; Awake.update();
  let failed = 0, end = "";
  for (const s of missing(m)) {
    if (ctl.signal.aborted) break;
    const url = urlOf(m, s);
    if (dls()[url] || busy.has(url)) continue; // déjà prise par son propre bouton
    bulk.s = s; bulk.p = 0; busy.set(url, 0); if (bulkHere()) renderRec();
    for (let tries = 1; ; tries++) {
      try {
        await download(url, `${r[1]} · ${s}`, p => { busy.set(url, p); bulk.p = p; if (bulkHere()) { const b = $(`[data-ldl="${s}"]`); if (b) b.style.setProperty("--p", p); renderBulk() } }, ctl.signal);
        break;
      } catch (e) {
        if (ctl.signal.aborted) break;
        if (e?.name === "QuotaExceededError") { end = "ls.all_space"; break }
        if (e?.message === "net") { failed++; break } // ce fichier est refusé par le serveur : on continue avec les autres
        if (tries === 3) { end = "ls.dl_err"; break }
        await wait(tries * 2000);
      }
    }
    busy.delete(url);
    if (bulkHere()) renderRec();
    if (end) break;
  }
  bulk.run = false; Awake.hold = false; Awake.update();
  toast(end ? t(end) : ctl.signal.aborted ? t("ls.all_stopped") : failed ? t("ls.all_failed", { n: num(failed) }) : t("ls.all_done"));
  renderRec(); if (tab === "dl") renderList();
}
function renderBulk() {
  const b = $("#lrDlAll"), r = recBy(view.rid); if (!b || !r) return;
  const m = r[4][view.mi] || r[4][0], list = surahsOf(m), miss = missing(m).length, done = list.length - miss, run = bulkHere(), key = viewKey();
  if (!run && bulk.ask && !bulk.ask.startsWith(key)) bulk.ask = "";
  const state = run ? "run" : !miss ? "done" : bulk.ask === key + "?" ? "size" : bulk.ask === key ? "ask" : "idle";
  b.dataset.state = state; b.disabled = state === "done" || state === "size";
  b.style.setProperty("--p", run ? (done + bulk.p) / list.length : 0);
  $("#lrDlIcon").innerHTML = state === "done" ? ICON.ok : run ? '<path d="M7 7h10v10H7z"/>' : ICON.dl;
  $("#lrDlText").textContent = run ? t("ls.all_stop") : state === "done" ? t("ls.all_have") : state === "size" ? t("ls.all_size") : state === "ask" ? (bulk.need ? t("ls.all_go", { x: fmtSize(bulk.need) }) : t("ls.all_go0")) : t("ls.all_btn");
  $("#lrDlNote").textContent = run ? `${num(done)}/${num(list.length)}${bulk.s ? " · " + sName(bulk.s) : ""} · ${t("ls.all_keep")}` : state === "ask" ? t("ls.all_ask") : done && miss ? t("ls.all_part", { a: num(done), n: num(list.length) }) : "";
  $("#lrDlNote").hidden = !$("#lrDlNote").textContent;
}

/* ---------- interface ---------- */
let view = { rid: 0, mi: 0 };
function recRow(r) {
  const fav = favs().includes(r[0]), n = r[4].length;
  const sts = [...new Set(r[4].map(mStyleName))];
  const sub = n > 1 ? t("ls.n_rec", { n: num(n) }) + " · " + sts.join(LANG === "ar" ? "، " : ", ") : mName(r[4][0]);
  const mi = tab === "mj" ? Math.max(0, r[4].findIndex(m => mStyle(m) === "mj")) : 0;
  return `<div class="lrow"><button class="lrec" data-rid="${r[0]}" data-rmi="${mi}"><span class="lav">${esc((LANG === "ar" ? r[2] : r[1]).trim().charAt(0))}</span><span class="sname"><b>${esc(rName(r))}${hasMj(r) ? `<span class="lbadge">${t("ls.st_mj")}</span>` : ""}</b><small>${esc(sub)}</small></span></button><button class="lstar${fav ? " on" : ""}" data-lfav="${r[0]}" aria-label="${t("ls.fav")}"><svg viewBox="0 0 24 24">${ICON.star}</svg></button></div>`;
}
function renderList() {
  const box = $("#lsList"); if (!box || !DATA) return;
  $("#lsSub").textContent = t("ls.sub", { n: num(DATA.r.length) });
  $$("#lsTabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.lt === tab));
  let h = "";
  const c = cur();
  if (c && tab === "all" && !recQ) h += `<button class="card lcont" data-lresume><span class="girih"></span><span class="eyebrow">${t("ls.continue")}</span><span class="cont-title">${esc(sName(L.s))}</span><span class="cont-sub">${esc(rName(c.r))}${L.t ? " · " + fmt(L.t) : ""}</span><span class="play-dot" aria-hidden="true"><svg viewBox="0 0 24 24">${ICON.play}</svg></span></button>`;
  if (tab === "all") {
    const q = norm(recQ), qa = normAr(recQ);
    const list = q ? DATA.r.filter(r => norm(r[1]).includes(q) || normAr(r[2]).includes(qa)) : DATA.r;
    if (!list.length) h += `<p class="muted pad-y">${t("ls.no_res")}</p>`;
    else if (q) h += list.map(recRow).join("");
    else {
      h += `<div class="list-label">${t("ls.featured")}</div>` + list.filter(r => r[3]).map(recRow).join("");
      h += `<div class="list-label">${t("ls.all")}</div>` + list.filter(r => !r[3]).sort((a, b) => rName(a).localeCompare(rName(b), LANG)).map(recRow).join("");
    }
  } else if (tab === "mj") {
    const list = DATA.r.filter(hasMj).sort((a, b) => rName(a).localeCompare(rName(b), LANG));
    h += `<p class="muted lnote">${t("ls.mj_note", { n: num(list.length) })}</p>` + list.map(recRow).join("");
  } else if (tab === "fav") {
    const list = favs().map(recBy).filter(Boolean);
    h += list.length ? list.map(recRow).join("") : `<p class="muted pad-y">${t("ls.no_fav")}</p>`;
  } else {
    const d = dls(), groups = []; let n = 0, sum = 0;
    for (const r of DATA.r) r[4].forEach((m, mi) => { const all = surahsOf(m), l = all.filter(s => d[urlOf(m, s)]); if (l.length) { const size = l.reduce((x, s) => x + (d[urlOf(m, s)].size || 0), 0); n += l.length; sum += size; groups.push([r, mi, l, size, all.length]) } });
    if (n) h += `<p class="muted lnote">${t("ls.space", { x: fmtSize(sum), n: num(n) })}</p>`;
    h += n ? groups.map(([r, mi, l, size, c]) => `<div class="lgrp"><button class="sname" data-rid="${r[0]}" data-rmi="${mi}"><b>${esc(rName(r))}</b><small>${esc(mName(r[4][mi]))} · ${t("ls.grp", { n: num(l.length), c: num(c), x: fmtSize(size) })}</small></button><button class="pill ldelall" data-ldelall="${r[0]}|${mi}">${t("ls.del_all")}</button></div>` + l.map(s => `<button class="sitem" data-lplay="${r[0]}|${mi}|${s}"><span class="snum"><i>${num(s)}</i></span><span class="sname"><b>${esc(sName(s))}</b><small>${esc(sMeaning(s))} · ${t("quran.n_verses", { n: num(Q.s[s - 1].c) })}</small></span><span class="sar">${esc(Q.s[s - 1].ar)}</span></button>`).join("")).join("") : `<p class="muted pad-y">${t("ls.no_dl")}</p>`;
  }
  h += `<p class="muted small pad-y">${t("ls.src")}</p>`;
  box.innerHTML = h;
}
function renderRec() {
  const r = recBy(view.rid); if (!r || $("#v-lrec").hidden) return;
  const m = r[4][view.mi] || r[4][0], list = surahsOf(m), d = dls();
  $("#lrTitle").textContent = rName(r);
  $("#lrSub").textContent = `${mName(m)} · ${t("ls.n_surahs", { n: num(list.length) })}`;
  $("#lrFav").classList.toggle("on", favs().includes(r[0]));
  $("#lrMoshaf").innerHTML = r[4].length > 1 ? r[4].map((x, i) => [x, i]).sort((a, b) => STY_ORDER.indexOf(mStyle(a[0])) - STY_ORDER.indexOf(mStyle(b[0])) || a[1] - b[1]).map(([x, i]) => `<button data-lmi="${i}" aria-selected="${i === view.mi}"><b>${esc(mStyleName(x))}</b>${mRiwaya(x) ? `<small>${esc(mRiwaya(x))}</small>` : ""}</button>`).join("") : "";
  $("#lrMoshaf").hidden = r[4].length < 2;
  const q = norm(surQ), qa = normAr(surQ);
  const shown = list.filter(s => !q || String(s) === surQ.trim() || norm(`${Q.s[s - 1].tr} ${Q.s[s - 1].fr} ${Q.s[s - 1].en}`).includes(q) || normAr(Q.s[s - 1].ar).includes(qa));
  const playing = on && L.rid === r[0] && L.mi === view.mi;
  renderBulk();
  $("#lrList").innerHTML = shown.map(s => {
    const url = urlOf(m, s), has = !!d[url], b = busy.has(url);
    return `<div class="lrow${playing && L.s === s ? " now" : ""}"><button class="sitem" data-lplay="${r[0]}|${view.mi}|${s}"><span class="snum"><i>${num(s)}</i></span><span class="sname"><b>${esc(LANG === "ar" ? Q.s[s - 1].ar : Q.s[s - 1].tr)}${has ? `<span class="done">${t("ls.downloaded")}</span>` : ""}</b><small>${esc(sMeaning(s))} · ${t("quran.n_verses", { n: num(Q.s[s - 1].c) })}</small></span><span class="sar">${esc(Q.s[s - 1].ar)}</span></button><button class="ldl${has ? " has" : ""}${b ? " busy" : ""}" data-ldl="${s}" style="--p:${busy.get(url) || 0}" aria-label="${t("ls.download")}"><svg viewBox="0 0 24 24">${has ? ICON.ok : ICON.dl}</svg></button></div>`;
  }).join("");
}
function ui() {
  const c = cur(), bar = $("#lbar");
  if (!bar) return;
  bar.hidden = !on || !c;
  const icon = audio.paused ? ICON.play : ICON.pause;
  if (c) {
    $("#lbTitle").textContent = sName(L.s); $("#lbSub").textContent = rName(c.r);
    $("#lfAr").textContent = Q.s[L.s - 1].ar; $("#lfName").textContent = LANG === "ar" ? sMeaning(L.s) : `${num(L.s)}. ${Q.s[L.s - 1].tr} · ${sMeaning(L.s)}`;
    $("#lfRec").textContent = rName(c.r); $("#lfMoshaf").textContent = mName(c.m);
  }
  $("#lbIcon").innerHTML = icon; $("#lfIcon").innerHTML = icon;
  $("#lfRepeat").dataset.mode = L.repeat; $("#lfRepeat").setAttribute("aria-label", t("ls.repeat_" + L.repeat));
  $("#lfShuffle").classList.toggle("on", L.shuffle);
  $("#lfSpeed").textContent = num(L.speed) + "×";
  $("#lfSleep").textContent = sleepEnd ? t("ls.sleep_end") : sleepUntil ? t("ls.min", { n: num(Math.max(1, Math.ceil((sleepUntil - Date.now()) / 60000))) }) : t("ls.sleep");
  $("#lfSleep").classList.toggle("on", !!(sleepEnd || sleepUntil));
  document.body.classList.toggle("lbar-on", !bar.hidden);
  progress(); mediaState(); renderRec();
}
function progress() {
  const d = audio.duration, p = audio.currentTime || 0, ok = isFinite(d) && d > 0;
  $("#lbProg").style.setProperty("--p", ok ? p / d : 0);
  const rng = $("#lfSeek"); if (!rng.dataset.drag) { rng.max = ok ? d : 1; rng.value = ok ? p : 0 }
  rng.style.setProperty("--p", ok ? (rng.dataset.drag ? rng.value : p) / d : 0);
  $("#lfCur").textContent = fmt(rng.dataset.drag ? +rng.value : p); $("#lfDur").textContent = ok ? fmt(d) : "--:--";
}

/* ---------- branchements ---------- */
function bind() {
  audio.addEventListener("ended", () => { if (sleepEnd) { sleepEnd = false; L.t = 0; close(); return } L.t = 0; next() });
  audio.addEventListener("play", () => ui()); audio.addEventListener("pause", () => { save(); ui() });
  audio.addEventListener("error", () => { if (on && audio.src) toast(t("ls.err")) });
  audio.addEventListener("loadedmetadata", () => { mediaPos(); progress() });
  audio.addEventListener("timeupdate", () => {
    progress();
    const now = Date.now();
    if (sleepUntil && now >= sleepUntil) { sleepUntil = 0; audio.pause(); ui() }
    if (now - lastPos > 5000) { lastPos = now; mediaPos(); L.t = audio.currentTime; save(); if (sleepUntil) ui() }
  });

  document.addEventListener("click", e => {
    const x = e.target.closest("[data-lt],[data-rid],[data-lfav],[data-lresume],[data-lplay],[data-lmi],[data-ldl],[data-ldelall]"); if (!x) return;
    if (x.dataset.ldelall) { removeAll(x.dataset.ldelall, x); return }
    if (x.dataset.lt) { tab = x.dataset.lt; renderList(); return }
    if (x.dataset.lfav) { const id = +x.dataset.lfav, f = favs(), i = f.indexOf(id); i < 0 ? f.push(id) : f.splice(i, 1); store.set("mp3fav", f); renderList(); renderRec(); return }
    if (x.dataset.rid) { openRec(+x.dataset.rid, +(x.dataset.rmi || 0)); return }
    if (x.hasAttribute("data-lresume")) { resume(); $("#lfull").hidden = false; return }
    if (x.dataset.lplay) { const [rid, mi, s] = x.dataset.lplay.split("|").map(Number); if (on && L.rid === rid && L.mi === mi && L.s === s) toggle(); else play(rid, mi, s); return }
    if (x.dataset.lmi) { view.mi = +x.dataset.lmi; renderRec(); return }
    if (x.dataset.ldl) { dlSurah(view.rid, view.mi, +x.dataset.ldl, x); return }
  });
  $("#lsSearch").addEventListener("input", e => { recQ = e.target.value.trim(); renderList() });
  $("#lrSearch").addEventListener("input", e => { surQ = e.target.value; renderRec() });
  $("#lrFav").onclick = () => { const f = favs(), i = f.indexOf(view.rid); i < 0 ? f.push(view.rid) : f.splice(i, 1); store.set("mp3fav", f); renderRec() };
  $("#lrDlAll").onclick = bulkTap;
  $("#lrPlayAll").onclick = () => { const r = recBy(view.rid); play(view.rid, view.mi, surahsOf(r[4][view.mi])[0]); $("#lfull").hidden = false };
  $("#lrShuffle").onclick = () => { L.shuffle = true; const r = recBy(view.rid), l = surahsOf(r[4][view.mi]); play(view.rid, view.mi, l[Math.floor(Math.random() * l.length)]); $("#lfull").hidden = false };
  $("#lbPlay").onclick = toggle; $("#lbNext").onclick = () => next(true); $("#lbClose").onclick = close;
  $("#lbInfo").onclick = () => { $("#lfull").hidden = false; ui() };
  $("#lfDown").onclick = () => $("#lfull").hidden = true;
  $("#lfPlay").onclick = toggle; $("#lfNext").onclick = () => next(true); $("#lfPrev").onclick = prev;
  $("#lfBack").onclick = () => skip(-10); $("#lfFwd").onclick = () => skip(10);
  $("#lfRepeat").onclick = cycleRepeat; $("#lfShuffle").onclick = toggleShuffle; $("#lfSpeed").onclick = cycleSpeed; $("#lfSleep").onclick = cycleSleep;
  $("#lfRecBtn").onclick = () => { $("#lfull").hidden = true; openRec(L.rid, L.mi) };
  const rng = $("#lfSeek");
  rng.addEventListener("input", () => { rng.dataset.drag = 1; progress() });
  rng.addEventListener("change", () => { audio.currentTime = +rng.value; delete rng.dataset.drag; mediaPos(); progress() });
  addEventListener("keydown", e => { if (e.key === "Escape" && !$("#lfull").hidden) $("#lfull").hidden = true });
  document.addEventListener("visibilitychange", () => { if (document.hidden) save(); else ui() });

  /* une seule source sonore à la fois : la récitation verset par verset met l'écoute complète en pause */
  const P = window.Player;
  if (P) { const st = P.start.bind(P); P.start = (...a) => { if (on) close(); return st(...a) } }
}
async function openRec(rid, mi = 0) { await load(); view = { rid, mi }; surQ = ""; $("#lrSearch").value = ""; route("lrec"); renderRec() }

window.Listen = {
  async init() { await load(); bind(); renderList(); ui(); const h = $("#lsHomeD"); if (h) h.textContent = t("ls.home_d", { n: num(DATA.r.length) }) },
  show() { renderList() },
  showRec() { renderRec() },
  refresh() { if (!DATA) return; renderList(); renderRec(); ui(); const h = $("#lsHomeD"); if (h) h.textContent = t("ls.home_d", { n: num(DATA.r.length) }) },
  play, toggle, close, get on() { return on }, get state() { return { ...L, on, paused: audio.paused } },
};
})();
