/* NOOR — dates grégorienne et hégirienne.
   Les noms des mois viennent de tables écrites ici (et non du moteur Intl du téléphone, qui varie d'un appareil à l'autre).
   Intl ne sert qu'à obtenir les NOMBRES (jour, mois, année) du calendrier Umm al-Qura ; s'il n'est pas disponible,
   on utilise le calendrier hégirien arithmétique (tabulaire). Un réglage permet de décaler de ±2 jours
   pour suivre l'observation locale du croissant. */
"use strict";
(() => {
const HIJRI = {
  ar: ["محرم", "صفر", "ربيع الأول", "ربيع الآخر", "جمادى الأولى", "جمادى الآخرة", "رجب", "شعبان", "رمضان", "شوال", "ذو القعدة", "ذو الحجة"],
  fr: ["Mouharram", "Safar", "Rabi' al-awwal", "Rabi' ath-thani", "Joumada al-oula", "Joumada ath-thania", "Rajab", "Cha'bane", "Ramadan", "Chawwal", "Dhou al-qi'da", "Dhou al-hijja"],
  en: ["Muharram", "Safar", "Rabi' al-Awwal", "Rabi' al-Thani", "Jumada al-Ula", "Jumada al-Akhirah", "Rajab", "Sha'ban", "Ramadan", "Shawwal", "Dhu al-Qa'dah", "Dhu al-Hijjah"],
};
const HIJRI_ERA = { ar: "هـ", fr: "H", en: "AH" };
/* Mois grégoriens en arabe : trois usages réels selon les pays */
const GREG_AR = {
  std: ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
  maghreb: ["جانفي", "فيفري", "مارس", "أفريل", "ماي", "جوان", "جويلية", "أوت", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"],
  levant: ["كانون الثاني", "شباط", "آذار", "نيسان", "أيار", "حزيران", "تموز", "آب", "أيلول", "تشرين الأول", "تشرين الثاني", "كانون الأول"],
};
const DAYS_AR = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

/* Calendrier hégirien tabulaire (cycle de 30 ans) — repli si Intl ne connaît pas Umm al-Qura */
function tabular(d) {
  const jd = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) + 2440588; // jour julien à midi
  const l0 = jd - 1948440 + 10632, n = Math.floor((l0 - 1) / 10631), l1 = l0 - 10631 * n + 354;
  const j = Math.floor((10985 - l1) / 5316) * Math.floor(50 * l1 / 17719) + Math.floor(l1 / 5670) * Math.floor(43 * l1 / 15238);
  const l2 = l1 - Math.floor((30 - j) / 15) * Math.floor(17719 * j / 50) - Math.floor(j / 16) * Math.floor(15238 * j / 43) + 29;
  const m = Math.floor(24 * l2 / 709), day = l2 - Math.floor(709 * m / 24), y = 30 * n + j - 30;
  return { d: day, m, y };
}
let fmtH;
function intlHijri(d) {
  if (fmtH === undefined) {
    fmtH = null;
    for (const cal of ["islamic-umalqura", "islamic-civil", "islamic"]) {
      try {
        const f = new Intl.DateTimeFormat("en-u-ca-" + cal + "-nu-latn", { day: "numeric", month: "numeric", year: "numeric", timeZone: "UTC" });
        if (f.resolvedOptions().calendar === cal) { fmtH = f; break }
      } catch { }
    }
  }
  if (!fmtH) return null;
  const p = {}; for (const x of fmtH.formatToParts(new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), 12)))) p[x.type] = +x.value || p[x.type];
  return p.day && p.month && p.year && p.month <= 12 ? { d: p.day, m: p.month, y: p.year } : null;
}
/* Date hégirienne de d, avec le décalage choisi dans les réglages */
function hijri(d = new Date()) {
  const adj = Math.max(-2, Math.min(2, +(S.settings.hijriAdj || 0)));
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate() + adj);
  return intlHijri(x) || tabular(x);
}
function hijriText(d) {
  const h = hijri(d), L = LANG in HIJRI ? LANG : "en";
  return `${num(h.d)} ${HIJRI[L][h.m - 1]} ${num(h.y)} ${HIJRI_ERA[L]}`;
}
/* Date grégorienne. opts.weekday : "long" | "short" | false ; opts.short : mois abrégé (hors arabe) */
function gregText(d, opts = {}) {
  const wd = opts.weekday === undefined ? "long" : opts.weekday;
  if (LANG === "ar") {
    const m = (GREG_AR[S.settings.arMonths] || GREG_AR.std)[d.getMonth()];
    return (wd ? DAYS_AR[d.getDay()] + "، " : "") + `${num(d.getDate())} ${m}` + (opts.year ? ` ${num(d.getFullYear())}` : "");
  }
  const o = { day: "numeric", month: opts.short ? "short" : "long" }; if (wd) o.weekday = wd; if (opts.year) o.year = "numeric";
  return d.toLocaleDateString(LANG === "en" ? "en-GB" : "fr-FR", o);
}
window.NoorDate = { hijri, hijriText, gregText, HIJRI, GREG_AR };
})();
