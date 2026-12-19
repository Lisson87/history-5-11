"use strict";
/* Собирает ROADMAP.md: таблица класс / урок / тема / крючок / якоря / ловушка / вывод / 2 вопроса.
   Источники: data/rows/*.js + data/samples/*.js + полные уроки data/lessons/*.js (конвертация как в rows-from-lessons).
   Запуск: node tools/build.js */
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");

const TRACKS = [
  { key: "5",  cls: "5",  line: "Всеобщая история. Древний мир — Вигасин, Годер, Свенцицкая (2023)" },
  { key: "6",  cls: "6",  line: "Всеобщая история. Средние века — Агибалова, Донской (2023)" },
  { key: "r6", cls: "6",  line: "История России. 6 класс, в 2 ч. — Арсентьев, Данилов, Торкунов (2023)" },
  { key: "7",  cls: "7",  line: "Всеобщая история. История Нового времени — Юдовская, Ванюшкина (2023)" },
  { key: "r7", cls: "7",  line: "История России. 7 класс, в 2 ч. — Арсентьев, Данилов, Торкунов (2023)" },
  { key: "8",  cls: "8",  line: "Всеобщая история. История Нового времени, XVIII в. — Юдовская и др. (2023)" },
  { key: "r8", cls: "8",  line: "История России. 8 класс, в 2 ч. — Арсентьев, Данилов, Торкунов (2023)" },
  { key: "9",  cls: "9",  line: "Всеобщая история. Новое время, XIX — начало XX в. — Юдовская и др. (2023)" },
  { key: "r9", cls: "9",  line: "История России. 9 класс, в 2 ч. — Арсентьев, Данилов, Торкунов (2023)" },
  { key: "10", cls: "10", line: "Всеобщая история. 1914—1945 годы — Сердюцкая, Строганова и др. (2023)" },
  { key: "r10", cls: "10", line: "История России. 1914—1945 годы. Базовый уровень — Мединский, Торкунов (2023)" },
  { key: "11", cls: "11", line: "Всеобщая история. 1945 год — начало XXI века — Мединский, Чубарьян и др. (2023)" },
  { key: "r11", cls: "11", line: "История России. 1945 год — начало XXI века. Базовый уровень — Мединский, Торкунов (2023)" }
];

const esc = s => String(s).replace(/\|/g, "\\|").replace(/\s+/g, " ").trim();
const toc = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "toc.json"), "utf8"));

// строки из полных уроков 5 класса: если у трека нет своего файла — конвертируем урок в строку (первые 3 якоря)
function lessonRow(file) {
  const L = require(path.join(ROOT, "data", "lessons", file));
  const l = L.lesson || L;
  return {
    para: String(l.para), title: l.title, difficulty: l.difficulty,
    hook: l.hook.length <= 150 ? l.hook : l.hook.slice(0, 147).replace(/\s\S*$/, "") + "…?",
    anchors: l.anchors.slice(0, 3).map(a => a.type + " | " + a.text),
    chain: l.chain.map(c => c.text), trap: l.trap, conclusion: l.conclusion,
    questions: (l.bank || []).filter(b => (b.use || []).includes("exam") && (b.tag === "причинность" || b.tag === "дата")).slice(0, 2)
      .map(b => ({ tag: b.tag, q: b.q, options: b.options, correct: b.correct, explain: b.explain })),
    lesson: "data/lessons/" + file
  };
}

const out = [];
out.push("# Дорожная карта уроков по истории, 5–11 классы\n");
out.push("Каждая строка — проект урока: крючок-вопрос, 3 факта-якоря, причинно-следственная цепочка, ловушка (типичная ошибка ВПР/ЕГЭ), вывод и 2 вопроса уровня «Экзамена» (причинность и хронология/дата).");
out.push("Факты сверены с текстами учебников (инструменты tools/tok.js, tools/facts.js по распознанным текстам). Помечено «проверить по программе школы» там, где текст параграфа недоступен.\n");
out.push("Полные уроки (теория, ролевые вставки, банк вопросов) есть для: 5 кл. § 6, 15, 30 и 11 кл. § 1.\n");

let total = 0;
for (const t of TRACKS) {
  const rowsFile = path.join(ROOT, "data", "rows", t.key + ".js");
  let rows = [];
  if (t.key === "5") {
    const r = require(rowsFile);
    rows = r.concat([lessonRow("5v-06.js"), lessonRow("5v-15.js"), lessonRow("5v-30.js")]);
    const seen = new Set();
    rows = rows.filter(x => { const k = x.para; if (seen.has(k)) return false; seen.add(k); return true; });
  } else {
    rows = require(rowsFile);
  }
  total += rows.length;
  out.push("\n## " + t.cls + " класс — " + t.line + "\n");
  out.push("| Урок | Тема | Крючок-вопрос | 3 факта-якоря | Ловушка (типичная ошибка) | Вывод | Вопросы «Экзамена» |");
  out.push("|---|---|---|---|---|---|---|");
  for (const r of rows) {
    const title = r.title || (toc[t.key] && (toc[t.key].find(p => p.label === r.para || p.n === Number(r.para)) || {}).title) || "";
    const flag = r.check ? " ⚠ «" + r.check.replace(/"/g, "«") + "»" : "";
    const q = (r.questions || []).map(x => "**" + x.tag + "**: " + x.q).join("<br>· ");
    out.push("| §" + esc(r.para) + " | " + esc(title) + " | " + esc(r.hook) +
      " | " + r.anchors.map(a => esc(a)).join("<br>") +
      " | ✗ " + esc(r.trap.wrong) + "<br>✓ " + esc(r.trap.right) +
      " | " + esc(r.conclusion) +
      " | " + (q || "—") + (r.lesson ? "<br>📚 " + r.lesson : "") + flag + " |");
  }
}
out.push("\n---\nИтого: " + total + " проект(ов) уроков в дорожной карте.");
fs.writeFileSync(path.join(ROOT, "ROADMAP.md"), out.join("\n") + "\n", "utf8");
console.log("ROADMAP.md: " + total + " строк по " + TRACKS.length + " трекам");
