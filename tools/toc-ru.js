"use strict";
/* Добавляет в data/toc.json оглавления «Истории России» 6–11 классов из sources/rossiya-toc.md
   (записано агентом по каталогу издательства и сканам 2023 г.). Запуск: node tools/toc-ru.js */
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const file = path.join(ROOT, "data", "toc.json");
const toc = JSON.parse(fs.readFileSync(file, "utf8"));
const lines = fs.readFileSync(path.join(ROOT, "sources", "rossiya-toc.md"), "utf8").split(/\r?\n/);

const BOOKS = {
  6: "История России. 6 класс (в 2 ч.; Арсентьев Н. М., Данилов А. А., Торкунов А. В. и др.; 3-е изд., перераб.; 2023)",
  7: "История России. 7 класс (в 2 ч.; 3-е изд., перераб.; 2023)",
  8: "История России. 8 класс (в 2 ч.; 3-е изд., перераб.; 2023)",
  9: "История России. 9 класс (в 2 ч.; 3-е изд., перераб.; 2023)",
  10: "История России. 1914—1945 годы. 10 класс. Базовый уровень (Мединский В. Р., Торкунов А. В.; 2023)",
  11: "История России. 1945 год — начало XXI века. 11 класс. Базовый уровень (Мединский В. Р., Торкунов А. В.; 2023)"
};

let grade = null, part = "";
const byGrade = {};
for (const l of lines) {
  if (/^## Шапка/.test(l)) { part = ""; continue; }
  const g = l.match(/^#\s*(\d{1,2})\s*КЛАСС/i);
  if (g) { grade = Number(g[1]); part = ""; continue; }
  if (/^# /.test(l) && !g) grade = null;
  if (grade === 10) continue;   // 10 класс остаётся в версии, сверенной по текстовому слою PDF (tools/toc.js)
  if (/^##+ Оглавление/.test(l)) { part = /Часть 2/.test(l) ? "ч. 2" : "ч. 1"; continue; }
  const m = l.match(/§\s*(\d{1,2}(?:\s*[—–-]\s*\d{1,2})?)\s*\.?\s*(.*)$/);
  if (!m || grade === null || /^\s*(\d+|1[–-]17)\s*\|/.test(l)) continue;
  let title = m[2].replace(/\*\*/g, "").split("|")[0].replace(/\s*[—–]\s*\d+\s*$/, "").trim();
  if (!title || /^(в ч\.|; часть)/.test(title)) continue;
  const label = m[1].replace(/\s*[—–-]\s*/, "—");
  (byGrade[grade] = byGrade[grade] || []).push({ n: Number(label.split("—")[0]), label, title, chapter: part, track: "rossiya", book: BOOKS[grade], source: "sources/rossiya-toc.md (каталог издательства + скан 2023 г.)", verify: "catalog" });
}
for (const g of Object.keys(byGrade)) {
  const key = "r" + g;
  const list = byGrade[g];
  const labels = list.map(p => p.label), uniq = [...new Set(labels)];
  if (uniq.length !== labels.length) console.log("ВНИМАНИЕ " + key + ": повторы параграфов " + labels.filter((x, i) => labels.indexOf(x) !== i).join(","));
  toc[key] = list.filter((p, i) => labels.indexOf(p.label) === i);
  console.log(key + ": " + toc[key].length + " параграфов; первый: " + toc[key][0].label + " " + toc[key][0].title + "; последний: " + toc[key][toc[key].length - 1].label + " " + toc[key][toc[key].length - 1].title);
}
fs.writeFileSync(file, JSON.stringify(toc, null, 2), "utf8");
console.log("Ключи: " + Object.keys(toc).join(", "));
