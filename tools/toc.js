"use strict";
/* Собирает эталонные оглавления (только ПОДТВЕРЖДЁННЫЕ по PDF) из sources/*.md в data/toc.json.
   Запуск: node tools/toc.js  (из папки history-app) */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const read = f => fs.readFileSync(path.join(ROOT, "sources", f), "utf8");

// Разбивает markdown-таблицу на строки-ячейки
function rows(md) {
  return md.split(/\r?\n/)
    .filter(l => /^\|/.test(l) && !/^\|\s*-+/.test(l))
    .map(l => l.replace(/^\|/, "").replace(/\|\s*$/, "").split("|").map(c => c.trim()));
}
const clean = s => s.replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const num = s => /^(\d+)(?:—(\d+))?$/.exec(s);

function parse3(md, grade, track, book, source, verify) {
  // формат: | § | Название | С. |  (+ строки глав)
  let chapter = "";
  const out = [];
  for (const r of rows(md)) {
    if (r.length < 3) continue;
    const c1 = clean(r[0]), c2 = clean(r[1]);
    const m = num(c1);
    if (/^Глава(\s|$)/.test(c1)) { chapter = c2; continue; }
    if (!m) continue;
    out.push({ n: Number(m[1]), label: c1, title: c2, chapter, track, book, source, verify });
  }
  return out;
}

function parseGuide(md) {
  // формат пособия 9 класса: | § | Тема урока | Содержание |
  let chapter = "";
  const out = [];
  for (const r of rows(md)) {
    if (r.length < 3) continue;
    const c1 = clean(r[0]), c2 = clean(r[1]);
    if (/^Тема(\s|$)/.test(c1)) { chapter = c1; continue; }
    if (!/^(Предисловие,\s*)?\d/.test(c1)) continue;
    const m = /^(?:Предисловие,\s*)?(\d+)/.exec(c1);
    out.push({ n: Number(m[1]), label: c1, title: c2, chapter,
      track: "vseobshchaya",
      book: "История. Всеобщая история. История Нового времени, XIX — начало XX века. 9 класс (Юдовская А. Я., Баранов П. А., Ванюшкина Л. М. и др.)",
      source: "https://bistraya15.gosuslugi.ru/netcat_files/115/3217/Istoriya._Vseobschaya_istoriya._Istoriya_Novogo_vremeni._XIX_nachalo_XX_veka._9_klass.pdf",
      verify: "guide" });
  }
  return out;
}

function section(md, startRe, endRe) {
  const lines = md.split(/\r?\n/);
  const i = lines.findIndex(l => startRe.test(l));
  if (i < 0) return "";
  let j = lines.findIndex((l, k) => k > i && endRe.test(l));
  if (j < 0) j = lines.length;
  return lines.slice(i, j).join("\n");
}

const vs = read("vseobshchaya-toc.md");
const SRC5 = "https://shkolauchebnyj-r64.gosweb.gosuslugi.ru/netcat_files/30/69/istoriya_5.pdf";
const SRC6 = "https://czentrobrazovaniyamagas-r26.gosweb.gosuslugi.ru/netcat_files/186/3245/istorija_vseobsch_ist_uchebnik_6_kl_agibalova_compressed.pdf";
const SRC7 = "https://bistraya15.gosuslugi.ru/netcat_files/115/3215/Istoriya._Vseobschaya_istoriya._Istoriya_Novogo_vremeni._Konets_XV_XVII_veka._7_klass.pdf";
const SRC8 = "https://bistraya15.gosuslugi.ru/netcat_files/115/3216/Istoriya._Vseobschaya_istoriya._Istoriya_Novogo_vremeni._XVIII_vek._8_klass.pdf";
const SRC10 = "https://bistraya15.gosuslugi.ru/netcat_files/115/3218/Istoriya._Vseobschaya_istoriya._1914_1945_gody._10_klass._Bazovyy_uroven_.pdf";
const SRC11 = "https://sh10-snezhnoe-r897.gosweb.gosuslugi.ru/netcat_files/122/4171/Istoriya._Vseobschaya_istoriya._11_klass._Uchebnik_Medinskiy_V.R.pdf";
const SRCR10 = "https://bistraya15.gosuslugi.ru/netcat_files/115/3218/Istoriya_Rossii_10_klass.pdf";

const toc = {
  5: parse3(section(vs, /^## 5 класс/, /^## 6 класс/), 5, "vseobshchaya",
    "Всеобщая история. История Древнего мира. 5 класс (Вигасин А. А., Годер Г. И., Свенцицкая И. С.; под ред. А. А. Искендерова; 14-е изд., перераб.; 2023)", SRC5, "pdf"),
  6: parse3(section(vs, /^## 6 класс/, /^## 7 класс/), 6, "vseobshchaya",
    "Всеобщая история. История Средних веков. 6 класс (Агибалова Е. В., Донской Г. М.; под ред. А. А. Сванидзе; 13-е изд., перераб.; 2023)", SRC6, "pdf"),
  7: parse3(section(vs, /^## 7 класс/, /^## 8 класс/), 7, "vseobshchaya",
    "Всеобщая история. История Нового времени. Конец XV — XVII вв. 7 класс (Юдовская А. Я., Баранов П. А., Ванюшкина Л. М.; под ред. А. А. Искендерова; 5-е изд., перераб.; 2023)", SRC7, "pdf"),
  8: parse3(section(vs, /^## 8 класс/, /^## 9 класс/), 8, "vseobshchaya",
    "Всеобщая история. История Нового времени. XVIII век. 8 класс (Юдовская А. Я., Баранов П. А., Ванюшкина Л. М. и др.)", SRC8, "pdf"),
  9: parseGuide(section(vs, /^## 9 класс/, /^## 10 класс/)),
  10: parse3(section(vs, /^## 10 класс/, /^## 11 класс/), 10, "vseobshchaya",
    "История. Всеобщая история. 1914—1945 годы. 10 класс. Базовый уровень (Мединский В. Р., Чубарьян А. О.; 2023)", SRC10, "pdf-text"),
  11: parse3(section(vs, /^## 11 класс/, /^## 11 класс\. *$/), 11, "vseobshchaya",
    "История. Всеобщая история. 1945 год — начало XXI века. 11 класс. Базовый уровень (Мединский В. Р., Чубарьян А. О.; 2023)", SRC11, "pdf-text"),
  r10: parse3(section(read("rossiya-toc-pdf.md"), /^## 10 класс/, /^## 6, 7, 8/), 10, "rossiya",
    "История. История России. 1914—1945 годы. 10 класс. Базовый уровень (Мединский В. Р., Торкунов А. В.; 2023)", SRCR10, "pdf-text")
};
// 11 класс — секция до конца файла
if (!toc[11].length) {
  toc[11] = parse3(vs.slice(vs.search(/^## 11 класс/m)), 11, "vseobshchaya",
    "История. Всеобщая история. 1945 год — начало XXI века. 11 класс. Базовый уровень (Мединский В. Р., Чубарьян А. О.; 2023)", SRC11, "pdf-text");
}

fs.mkdirSync(path.join(ROOT, "data"), { recursive: true });
fs.writeFileSync(path.join(ROOT, "data", "toc.json"), JSON.stringify(toc, null, 2), "utf8");
for (const k of Object.keys(toc)) {
  const list = toc[k];
  console.log(k + ": " + list.length + " параграфов; первая: " + (list[0] ? list[0].label + " " + list[0].title : "—") + "; последняя: " + (list.length ? list[list.length - 1].label + " " + list[list.length - 1].title : "—"));
}
