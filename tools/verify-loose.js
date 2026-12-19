"use strict";
/* Приводит data/toc.json в порядок после первого (бракованного) прохода verify-loose:
   - у r6-r9 параграфов с ref «loose» заново выводит соответствие по зондам «метка § N + первые 2-4 слова»
     (без голых «§ N»-зондов — они давали ложные срабатывания на стр. содержания);
     если попадания нет — возвращает verify:"catalog" (без ref);
   - затем прогоняет тот же алгоритм по всем remaining catalog r6-r9 и при попадании ставит verify:"text";
   - с --write пишет toc.json (writeFileSync, 2 пробела). r10/r11 не трогает. */
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");
const toc = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "toc.json"), "utf8"));

const T = "C:/Users/lisso/AppData/Local/Temp";
const files = {
  r6: [T + "/history-ocr-txt/r6-1.txt", T + "/history-ocr-txt/r6-2.txt"],
  r7: [T + "/history-ocr-txt/r7-1.txt", T + "/history-ocr-txt/r7-2.txt"],
  r8: [T + "/history-ocr-txt/r8-1.txt", T + "/history-ocr-txt/r8-2.txt"],
  r9: [T + "/history-ocr-txt/r9-1.txt", T + "/history-ocr-txt/r9-2.txt"]
};

function norm(s) {
  return s.toLowerCase().replace(/ё/g, "е").replace(/[«»"',;:()\[\]…\u2013\u2014-]/g, " ").replace(/\s+/g, " ").trim();
}
function words(s, k) {
  return norm(s).split(" ").filter(Boolean).slice(0, k).join(" ");
}
function probes(p) {
  const out = new Set();
  const lr = String(p.label), ln = norm(lr);
  for (const lab of [lr, ln]) {
    for (let k = 4; k >= 2; k--) {
      const w = words(p.title, k);
      if (!w) continue;
      out.add("§ " + lab + " " + w);
      out.add("s " + lab + " " + w);
      out.add(lab + " " + w);
    }
  }
  return out;
}
function textOf(key) {
  let text = "";
  for (const f of files[key]) if (fs.existsSync(f)) text += "\n" + fs.readFileSync(f, "utf8").replace(/-\n/g, "");
  return text.replace(/\s+/g, " ").toLowerCase().replace(/ё/g, "е").replace(/[\u2013\u2014-]/g, " ");
}
const write = process.argv.includes("--write");

const counters = {};
for (const key of Object.keys(files)) {
  counters[key] = { total: 0, oldText: 0, verifiedNow: 0, revertedToCatalog: 0, stillCatalog: 0 };
  const txt = textOf(key);
  for (const p of toc[key] || []) {
    counters[key].total++;
    const wasText = p.verify === "text";
    const wasLoose = (p.ref || "").includes("loose");
    let hit = null;
    for (const c of probes(p)) if (txt.includes(c)) { hit = c; break; }
    if (hit && (p.verify !== "text" || wasLoose)) {
      p.verify = "text";
      p.ref = "§ " + p.label + ", " + (p.chapter || "").replace("ч.", "ч. ") + "(OCR: " + key + ", loose: «§ N»+" + hit.split(" ").slice(-2).join(" ") + ")";
      counters[key].verifiedNow++;
    } else if (wasLoose && !hit) {
      p.verify = "catalog";
      delete p.ref;
      counters[key].revertedToCatalog++;
    }
    if (p.verify !== "text") counters[key].stillCatalog++;
    if (wasText && p.verify === "text" && !wasLoose) counters[key].oldText++;
  }
}
for (const key of Object.keys(counters)) {
  const c = counters[key];
  console.log(key + ": всего=" + c.total + " старый text=" + c.oldText + " подтверждено сейчас=" + c.verifiedNow + " возвращено в catalog=" + c.revertedToCatalog + " осталось catalog=" + c.stillCatalog);
}
if (write) {
  fs.writeFileSync(path.join(ROOT, "data", "toc.json"), JSON.stringify(toc, null, 2), "utf8");
  console.log("toc.json обновлён (writeFileSync, 2 пробела)");
}
