"use strict";
/* Сверка оглавлений «Истории России» с текстами учебников: помечает в data/toc.json
   verify:"text" + ref для параграфов, чей заголовок реально найден в OCR/PDF-тексте.
   node tools/verify-toc-ru.js [--write] */
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const toc = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "toc.json"), "utf8"));

const T = "C:/Users/lisso/AppData/Local/Temp";
const files = {
  r6: [T + "/history-ocr-txt/r6-1.txt", T + "/history-ocr-txt/r6-2.txt"],
  r7: [T + "/history-ocr-txt/r7-1.txt", T + "/history-ocr-txt/r7-2.txt"],
  r8: [T + "/history-ocr-txt/r8-1.txt", T + "/history-ocr-txt/r8-2.txt"],
  r9: [T + "/history-ocr-txt/r9-1.txt", T + "/history-ocr-txt/r9-2.txt"],
  r10: [T + "/history-pdf-txt/rossiya-10/full.txt"],
  r11: [path.join(ROOT, "sources", "cold-war-russia-text.md")]
};

function norm(s) {
  return s.toLowerCase().replace(/ё/g, "е").replace(/[«»"',;:()\[\]…\u2013\u2014-]/g, " ").replace(/\s+/g, " ").trim();
}

const write = process.argv.includes("--write");
let upgraded = 0, checked = 0, missing = 0;
for (const key of Object.keys(files)) {
  if (!toc[key]) continue;
  let text = "";
  for (const f of files[key]) if (fs.existsSync(f)) text += "\n" + fs.readFileSync(f, "utf8").replace(/-\n/g, "");
  const txt = text.replace(/\s+/g, " ").toLowerCase().replace(/ё/g, "е");
  for (const p of toc[key]) {
    const probe = norm(p.title).slice(0, 48);
    if (!probe) { missing++; continue; }
    checked++;
    if (txt.includes(probe)) {
      if (p.verify !== "text") { p.verify = "text"; p.ref = "§ " + p.label + ", " + (p.chapter || "").replace("ч.", "ч. ") + "(OCR: " + key + ")"; upgraded++; }
    }
  }
}
console.log("проверено: " + checked + ", переведено в verify:text: " + upgraded + ", без текста: " + (checked - upgraded) + " (в т.ч. пустые: " + missing + ")");
if (write) {
  fs.writeFileSync(path.join(ROOT, "data", "toc.json"), JSON.stringify(toc, null, 2), "utf8");
  console.log("toc.json обновлён");
} else {
  console.log("без --write: только отчёт");
}
