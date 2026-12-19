"use strict";
/* Патч data/rows/r11.js после автоприклеивания строки § 28:
   - minutes 930 -> 9; conclusion — одно короткое предложение без «гг.»;
   - любые склейки «кириллица+латиница» в строках строки § 28 (например «ХХI») -> латинское «XXI»;
   - файл перезаписывается целиком (module.exports = [...]) с 2 пробелами. */
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const file = path.join(ROOT, "data", "rows", "r11.js");
const rows = require(file);
const lat = /[А-Яа-яЁё][A-Za-z]|[A-Za-z][А-Яа-яЁё]/g;
let glues = 0;

function clean(v) {
  if (typeof v === "string") {
    let s = v.replace(/ХХI/g, "XXI").replace(/ХХI/g, "XXI");
    const m = s.match(lat);
    if (m) { console.log("GLUE in:", JSON.stringify(s.slice(0, 100))); glues += m.length; }
    return s;
  }
  if (Array.isArray(v)) return v.map(clean);
  if (v && typeof v === "object") { const o = {}; for (const k of Object.keys(v)) o[k] = clean(v[k]); return o; }
  return v;
}

rows[1].minutes = 9;
rows[1].conclusion = "В 11 классе истории России 45 часов из 68; заголовок параграфа 28 — внешняя политика Российской Федерации девяностых годов в рамке «Россия и мир».";
const fixed = rows.map(clean);

const out = '"use strict";\n/* Строки таблицы уроков: 11 класс, «История России. 1945 год — начало XXI века» (Мединский, Торкунов; базовый уровень; 2023).\n   Факты сверены по тексту параграфа: sources/cold-war-russia-text.md (с. 38–57). Проверка: node tools/validate.js r11 */\nmodule.exports = [\n' + fixed.map(r => JSON.stringify(r, null, 2)).join(',\n') + '\n];\n';
fs.writeFileSync(file, out, "utf8");
console.log("patched r11.js; minutes=" + fixed[1].minutes + " conclusion len=" + fixed[1].conclusion.length + " glues=" + glues);
