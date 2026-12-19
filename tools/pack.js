"use strict";
/* Сборщик js/data-pack.js: инлайнит data/ (toc.json + rows/*.js + lessons/*.js) в один браузерный
   объект window.__H. Запускать после любого изменения в data/:   node tools/pack.js
   tools/ и sources/ в результат не попадают (пути к первоисточникам вычищаются), новых файлов в data/ нет.
   data/samples/*.js на сайт не отдаются: это эталоны формата для авторов (два дублируют строки,
   два описывают часы ФРП, а не содержание параграфа). */
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const read = f => JSON.parse(JSON.stringify(require(f)));   // копия, чтобы не менять кэш require

const toc = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "toc.json"), "utf8"));
for (const k in toc) for (const p of toc[k]) delete p.source;

const rows = {};
for (const f of fs.readdirSync(path.join(ROOT, "data", "rows")).filter(n => n.endsWith(".js")).sort()) {
  const arr = read(path.join(ROOT, "data", "rows", f));
  if (!Array.isArray(arr)) { console.error("data/rows/" + f + ": ожидается массив"); process.exit(1); }
  rows[f.replace(/\.js$/, "")] = arr;
}

const lessons = {};
for (const f of fs.readdirSync(path.join(ROOT, "data", "lessons")).filter(n => n.endsWith(".js")).sort()) {
  const m = read(path.join(ROOT, "data", "lessons", f));
  const L = m && m.lesson ? m.lesson : m;
  if (!L || !L.id || !L.bank) { console.error("data/lessons/" + f + ": не распознан урок"); process.exit(1); }
  lessons[L.id] = L;
}

/* строковые поля: убрать упоминания сборочных папок */
function clean(v) {
  if (typeof v === "string") return v.replace(/sources\/[\w./-]+/g, "текст учебника").replace(/tools\/[\w./-]+/g, "");
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === "object") { const o = {}; for (const k in v) o[k] = clean(v[k]); return o; }
  return v;
}

const data = clean({ toc, rows, lessons });
const out = "/* Служебный файл: снимок data/ на момент сборки (пересобирается отдельно). Контент — только данные из data/. */\n" +
  "window.__H = " + JSON.stringify(data) + ";\n";
fs.writeFileSync(path.join(ROOT, "js", "data-pack.js"), out, "utf8");
const paras = Object.keys(toc).reduce((n, k) => n + toc[k].length, 0);
console.log("js/data-pack.js: " + Math.round(out.length / 1024) + " КБ; книг " + Object.keys(toc).length +
  ", параграфов " + paras + ", строк " + Object.keys(rows).reduce((n, k) => n + rows[k].length, 0) +
  ", полных уроков " + Object.keys(lessons).length);
