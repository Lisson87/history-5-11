"use strict";
/* node tools/tok.js <ключ> "токен1|токен2|…" — есть ли токены в тексте учебника (OK + хвост контекста / MISS) */
const { FILES } = require("./texts");
const fs = require("fs");
const key = process.argv[2], tokens = process.argv[3].split("|");
let text = "";
for (const f of FILES[key] || []) if (fs.existsSync(f)) text += "\n" + fs.readFileSync(f, "utf8").replace(/-\n/g, "");
text = text.replace(/\s+/g, " ");
const out = [];
for (const t of tokens) {
  const i = text.toLowerCase().indexOf(t.toLowerCase());
  out.push(i < 0 ? "MISS " + t : "ok   " + t + " »" + text.slice(i + t.length, i + t.length + 44));
}
process.stdout.write("[" + key + "]\n" + out.join("\n") + "\n");
