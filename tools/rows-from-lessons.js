"use strict";
/* Строит data/rows/*.js из готовых уроков data/lessons/*.js (поля урока уже сверены с текстами).
   Запуск: node tools/rows-from-lessons.js */
const fs = require("fs");
const path = require("path");
const ROOT = path.join(__dirname, "..");

// какие уроки в какой файл строк и как объединять
const PLAN = [
  { lessons: ["5v-06.js", "5v-15.js", "5v-30.js"], out: "5.js", head: "5 класс (Вигасин и др.«История Древнего мира», 2023)" },
  { lessons: ["11v-01.js"], out: "11-extra.js", head: "дубль строки § 1 из полного урока (не входит в сборку, см. 11.js)" }
];

function header(head, src) {
  return `"use strict";
/* Строки таблицы уроков: ${head}.
   ${src}
   Проверка: node tools/validate.js <имя файла без .js> */
`;
}

for (const p of PLAN) {
  const rows = p.lessons.map(f => {
    const L = require(path.join(ROOT, "data", "lessons", f));
    const l = L.lesson || L;
    const q = l.bank
      .filter(b => b.use ? b.use.includes("exam") : b.profile === "exam" || b.kind === "choice")
      .filter(b => (b.tags || []).some(t => t === "причинность" || t === "дата"))
      .slice(0, 2)
      .map(b => ({
        tag: (b.tags || []).includes("причинность") ? "причинность" : "дата",
        q: b.q, options: b.options, correct: b.correct, explain: b.explain
      }));
    return {
      para: String(l.para), difficulty: l.difficulty, minutes: l.minutes,
      hook: l.hook,
      anchors: l.anchors.map(a => `${a.type} | ${a.text}`),
      chain: l.chain.map(c => c.text),
      trap: { wrong: l.trap.wrong, right: l.trap.right },
      conclusion: l.conclusion,
      terms: l.terms, dates: l.dates, persons: l.persons,
      questions: q,
      verify: "text", ref: "см. полный урок data/lessons/" + f
    };
  });
  const body = header(p.head, "Факты сверены по текстам учебников (tools/facts.js, tools/tok.js)") +
    "module.exports = " + JSON.stringify(rows, null, 2).replace(/"(para|tag|q|options|correct|explain|wrong|right|type|text|difficulty|minutes|hook|anchors|chain|trap|conclusion|terms|dates|persons|questions|verify|ref)":/g, "$1:") + ";\n";
  fs.writeFileSync(path.join(ROOT, "data", "rows", p.out), body, "utf8");
  console.log(p.out + ": " + rows.length + " строк; вопросы: " + rows.map(r => r.questions.length).join("/"));
}
