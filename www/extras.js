/* NOOR — Mot à mot (toucher un mot pour voir son sens et l'entendre) et partage d'un verset en image.
   Le texte arabe vient toujours de quran.json vérifié ; seul le sens des mots vient de data/wbw.json. */
"use strict";
(() => {
/* ---------- Mot à mot ---------- */
let W = null, loading = null;
const load = () => W ? Promise.resolve(true) : (loading ||= fetch("data/wbw.json").then(r => r.json()).then(d => (W = d.w, true)).catch(() => (loading = null, false)));
const wordAudio = new Audio();
function gloss(s, a, i) {
  const g = W?.[s - 1]?.[a - 1]; if (!g) return null;
  let k = i; while (k > 0 && g[k] === 0) k--;          // un signe de pause appartient au mot précédent
  if (typeof g[k] !== "string") return null;
  let n = 0; for (let j = 0; j <= k; j++) if (typeof g[j] === "string") n++;
  return { k, text: g[k], n };
}
function pop(el, s, a, i) {
  const G = gloss(s, a, i); if (!G) return;
  const toks = Q.a[s - 1][a - 1].trim().split(/\s+/);
  let P = $("#wbwPop"); if (!P) { P = document.createElement("div"); P.id = "wbwPop"; P.className = "wbw-pop"; document.body.append(P) }
  P.innerHTML = `<span class="wp-ar" lang="ar">${esc(toks[G.k])}</span><b dir="ltr">${esc(G.text)}</b>${LANG !== "en" ? `<small>${t("wbw.en")}</small>` : ""}<button class="pill" data-wbw-say>🔊</button>`;
  P.hidden = false;
  P.querySelector("[data-wbw-say]").onclick = ev => { ev.stopPropagation(); wordAudio.src = `https://audio.qurancdn.com/wbw/${String(s).padStart(3, "0")}_${String(a).padStart(3, "0")}_${String(G.n).padStart(3, "0")}.mp3`; wordAudio.play().catch(() => toast(t("toast.audio"))) };
  const r = el.getBoundingClientRect(), pw = Math.min(280, innerWidth - 24);
  P.style.width = pw + "px";
  P.style.left = Math.max(12, Math.min(innerWidth - pw - 12, r.left + r.width / 2 - pw / 2)) + "px";
  const below = r.bottom + 8 + P.offsetHeight < innerHeight;
  P.style.top = (below ? r.bottom + 8 : r.top - 8 - P.offsetHeight) + "px";
  $$(".w.wsel").forEach(x => x.classList.remove("wsel")); el.classList.add("wsel");
}
function hide() { const P = $("#wbwPop"); if (P) P.hidden = true; $$(".w.wsel").forEach(x => x.classList.remove("wsel")) }
function initWbw() {
  const box = $("#oWbw"); if (!box) return;
  const apply = () => { $("#reader").classList.toggle("wbw", !!S.settings.wbw); if (S.settings.wbw) load() };
  box.checked = !!S.settings.wbw; apply();
  box.onchange = e => { S.settings.wbw = e.target.checked; saveSettings(); apply(); if (e.target.checked) toast(t("wbw.hint")) };
  // capture : passe avant le gestionnaire du lecteur (qui ouvre la fiche du verset)
  $("#reader").addEventListener("click", async e => {
    if (!S.settings.wbw || $("#reader").classList.contains("hifz")) return;
    const w = e.target.closest(".ar .w, .mushaf .w"); if (!w) return;
    const v = w.closest("[data-s]"); if (!v) return;
    e.stopPropagation();
    if (!(await load())) return toast(t("tafsir.offline"));
    pop(w, +v.dataset.s, +v.dataset.a, [...w.parentNode.querySelectorAll(":scope > .w")].indexOf(w));
  }, true);
  document.addEventListener("click", e => { if (!e.target.closest("#wbwPop, .w")) hide() });
  addEventListener("scroll", hide, { passive: true });
}

/* ---------- Partager un verset en image ---------- */
function wrap(ctx, text, maxW) {
  const words = text.split(/\s+/), lines = []; let line = "";
  for (const w of words) { const tst = line ? line + " " + w : w; if (ctx.measureText(tst).width > maxW && line) { lines.push(line); line = w } else line = tst }
  if (line) lines.push(line); return lines;
}
async function makeImage(s, a) {
  await document.fonts?.load("60px \"Amiri Quran\""); await document.fonts?.load("40px Manrope");
  const Wd = 1080, H = 1350, c = document.createElement("canvas"); c.width = Wd; c.height = H;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#0f2a22"); g.addColorStop(1, "#08160f"); x.fillStyle = g; x.fillRect(0, 0, Wd, H);
  x.strokeStyle = "rgba(212,175,106,.55)"; x.lineWidth = 3; x.strokeRect(48, 48, Wd - 96, H - 96);
  x.strokeStyle = "rgba(212,175,106,.25)"; x.lineWidth = 1.5; x.strokeRect(62, 62, Wd - 124, H - 124);
  x.textAlign = "center"; x.fillStyle = "#d4af6a"; x.font = "600 34px Manrope, sans-serif";
  x.fillText(`${sName(s)} · ${s}:${a}`, Wd / 2, 140);
  // texte arabe : on réduit la taille jusqu'à ce qu'il tienne
  const ar = Q.a[s - 1][a - 1], tr = trOf(s, a);
  x.direction = "rtl";
  let size = 84, lines;
  for (; size >= 30; size -= 4) { x.font = `${size}px "Amiri Quran", Amiri, serif`; lines = wrap(x, ar, Wd - 200); if (lines.length * size * 1.9 < (tr ? 640 : 900)) break }
  const arH = lines.length * size * 1.9;
  let ts = 36, tl = [];
  x.direction = "ltr";
  if (tr) for (; ts >= 20; ts -= 2) { x.font = `${ts}px Manrope, sans-serif`; tl = wrap(x, "« " + tr + " »", Wd - 220); if (tl.length * ts * 1.45 < H - 430 - arH) break }
  const trH = tl.length ? 40 + tl.length * ts * 1.45 : 0;
  // le bloc (arabe + traduction) est centré entre le titre et la signature
  let y = 190 + Math.max(0, (H - 420 - arH - trH) / 2) + size * 1.2;
  x.direction = "rtl"; x.font = `${size}px "Amiri Quran", Amiri, serif`; x.fillStyle = "#f4ecd8";
  for (const l of lines) { x.fillText(l, Wd / 2, y); y += size * 1.9 }
  if (tl.length) {
    y += 40 - size * 0.7; x.font = `${ts}px Manrope, sans-serif`; x.fillStyle = "rgba(244,236,216,.82)"; x.direction = LANG === "ar" ? "rtl" : "ltr";
    for (const l of tl) { x.fillText(l, Wd / 2, y); y += ts * 1.45 }
  }
  x.direction = "ltr";
  x.fillStyle = "#d4af6a"; x.font = "44px Amiri, serif"; x.fillText("نور", Wd / 2, H - 140);
  x.font = "600 26px Manrope, sans-serif"; x.fillStyle = "rgba(212,175,106,.8)"; x.fillText("N O O R", Wd / 2, H - 100);
  return c.toDataURL("image/png");
}
async function shareImage(s, a) {
  if (!okS(s)) return;
  toast(t("img.making"));
  const url = await makeImage(s, a), name = `NOOR-${s}-${a}.png`;
  const FS = Plugin("Filesystem"), SH = Plugin("Share");
  try {
    if (FS && SH) {
      const r = await FS.writeFile({ path: name, data: url.split(",")[1], directory: "CACHE" });
      await SH.share({ title: `${sName(s)} ${s}:${a}`, files: [r.uri] }); return;
    }
    const blob = await (await fetch(url)).blob(), file = new File([blob], name, { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return }
    const l = document.createElement("a"); l.href = url; l.download = name; l.click(); toast(t("img.saved"));
  } catch (e) { if (e?.name !== "AbortError") console.warn(e) }
}

window.Extras = { init() { initWbw() }, shareImage, makeImage, hide };
})();
