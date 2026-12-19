"use strict";
/* Печатает предложения из текста учебника, содержащие любые из регулярных выражений.
   node tools/grep.js <файл из facts.js: v5|r6|r10|…> "выражение1|выражение2" [макс. предложений] [мин. совпадений] */
const { FILES } = require("./texts");
const fs = require("fs");
const key = process.argv[2], re = new RegExp(process.argv[3], "i"), max = Number(process.argv[4] || 24), min = Number(process.argv[5] || 1);
let text = "";
for (const f of FILES[key] || []) if (fs.existsSync(f)) text += "\n" + fs.readFileSync(f, "utf8").replace(/-\n/g, "");
text = text.replace(/=== PAGE (p-\d+) ===/g, "¶$1").replace(/\s+/g, " ");
const sents = text.split(/(?<=[.!?»)])\s+(?=[А-ЯЁ«A-Z])/);
const out = [];
for (const s of sents) {
  const words = s.split(/[^\p{L}\p{N}]+/).filter(Boolean);
  const page = (s.match(/¶p-(\d+)/) || [])[1];
  const hits = (s.match(new RegExp(re.source, "gi")) || []).length;
  if (hits >= min) out.push((page ? "[pdf " + page + "] " : "") + s.slice(0, 330));
  if (out.length >= max) break;
}
process.stdout.write(out.join("\n") + "\n");
