"use strict";
/* Валидатор строк таблицы уроков.
   node tools/validate.js                 — всё: формат каждого файла + полнота по каждому оглавлению
   node tools/validate.js 5.p1 r10        — только указанные файлы (формат и допустимость параграфов)
   node tools/validate.js 5.sample        — образцовый файл из data/samples
   Файлы строк: data/rows/<ключ>[.часть].js, где ключ — поле data/toc.json (5 6 7 8 9 10 11 r6 r7 r8 r9 r10 r11). */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const TOC = require(path.join(ROOT, "data", "toc.json"));
const ROWS_DIR = path.join(ROOT, "data", "rows");
const SAMPLES_DIR = path.join(ROOT, "data", "samples");

const ANCHOR_TYPES = ["дата", "имя", "место", "цифра", "источник"];
const LIMITS = { hook: 150, conclusion: 170, anchor: 140, chain: 170, option: 130, explain: 420, trap: 260 };
const LATIN_CYRILLIC = /[А-Яа-яЁё][A-Za-z]|[A-Za-z][А-Яа-яЁё]/;

function sentences(s) {
  // концы предложений, не путая сокращения: «н. э.», «г.», «в.», инициалы «У.», «др.»
  const t = s.replace(/н\.\s*э\./g, "нэ").replace(/(^|\s)(г|в|вв|е|др|им)\.(?!\s*$)/g, "$1$2").replace(/\s[А-ЯЁ]\./g, " И").replace(/\.\.\.\s*$/, "…").replace(/…\s*$/, "…");
  return (t.match(/[.!?](?:\s|$)/g) || []).length;
}
const isStr = v => typeof v === "string";

function checkText(s, where, errs) {
  if (/\n/.test(s)) errs.push(where + ": перенос строки внутри строки");
  if (/[\\`]/.test(s)) errs.push(where + ": обратный слэш или backtick");
  if (/\*\*|^#{1,6}\s|^\s*[-*]\s|\|/.test(s)) errs.push(where + ": похоже на markdown или символ «|» в тексте");
  if (/\s{2,}/.test(s)) errs.push(where + ": двойной пробел");
  if (/[A-Za-z]{2,}_[A-Za-z]/.test(s)) errs.push(where + ": служебный идентификатор (snake_case)");
  if (LATIN_CYRILLIC.test(s)) errs.push(where + ": латинская буква приклеена к русской — проверьте слово");
  if (/<[a-z]/i.test(s)) errs.push(where + ": html-тег");
  if (/[\uFFFD\u25A1]/.test(s)) errs.push(where + ": символ замены/пустой квадратик");
  if (/\b(?:undefined|null|NaN)\b/.test(s)) errs.push(where + ": служебное слово undefined/null/NaN");
  if (/[А-Яа-яЁё]{40,}/.test(s)) errs.push(where + ": слово длиннее 40 букв — похоже на склейку");
  const dup = /^(.{12,}?)\1/.exec(s);
  if (dup) errs.push(where + ": строка начинается с повторяющегося фрагмента");
}

function checkRow(r, i, toc) {
  const errs = [], warns = [];
  const w = "rows[" + i + "] (§ " + ((r && r.para) || "?") + ")";
  if (!r || typeof r !== "object") { errs.push(w + ": не объект"); return { errs, warns }; }
  const item = toc.find(p => p.label === r.para);
  if (!item) errs.push(w + ": para «" + r.para + "» — такого параграфа нет в эталонном оглавлении");
  if (r.title && item && r.title !== item.title) errs.push(w + ": title не совпадает с эталоном (тему не переименовывать)");

  (function walk(node, where) {           // общие строковые проверки; якоря проверяются отдельно
    if (isStr(node)) { checkText(node, where, errs); return; }
    if (Array.isArray(node)) { node.forEach((v, k) => walk(v, where + "[" + k + "]")); return; }
    if (node && typeof node === "object") for (const k of Object.keys(node)) { if (k === "anchors") continue; walk(node[k], where + "." + k); }
  })(r, w);

  if (![1, 2, 3].includes(r.difficulty)) errs.push(w + ".difficulty — целое 1, 2 или 3");
  if (!Number.isInteger(r.minutes) || r.minutes < 3 || r.minutes > 12) errs.push(w + ".minutes — целое от 3 до 12");
  if (!isStr(r.hook) || r.hook.length < 25 || r.hook.length > LIMITS.hook || !/[?]\s*$/.test(r.hook)) errs.push(w + ".hook — вопрос 25–" + LIMITS.hook + " знаков, со знаком «?»");
  if (!isStr(r.conclusion) || r.conclusion.length < 40 || r.conclusion.length > LIMITS.conclusion || sentences(r.conclusion) !== 1 || !/[.]\s*$/.test(r.conclusion)) errs.push(w + ".conclusion — одно предложение 40–" + LIMITS.conclusion + " знаков, с точкой");

  if (!Array.isArray(r.anchors) || r.anchors.length !== 3) errs.push(w + ".anchors — ровно 3");
  else {
    const types = [];
    r.anchors.forEach((a, k) => {
      if (!isStr(a)) { errs.push(w + ".anchors[" + k + "] — строка"); return; }
      const m = /^(дата|имя|место|цифра|источник) \| (.+)$/.exec(a);
      if (!m) { errs.push(w + ".anchors[" + k + "] — формат «тип | текст», тип: " + ANCHOR_TYPES.join("/")); return; }
      types.push(m[1]);
      if (m[2].length < 5 || a.length > LIMITS.anchor) errs.push(w + ".anchors[" + k + "] — длина 5–" + LIMITS.anchor + " знаков");
      if (m[1] === "дата" && !/\d/.test(m[2])) errs.push(w + ".anchors[" + k + "] — у якоря «дата» должна быть цифра");
      checkText(m[2], w + ".anchors[" + k + "]", errs);
    });
    if (new Set(types).size !== types.length) errs.push(w + ".anchors — типы трёх якорей должны различаться (дата / имя / место / цифра / источник)");
  }

  if (!Array.isArray(r.chain) || r.chain.length !== 4) errs.push(w + ".chain — ровно 4 звена");
  else r.chain.forEach((c, k) => { if (!isStr(c) || c.length < 15 || c.length > LIMITS.chain) errs.push(w + ".chain[" + k + "] — 15–" + LIMITS.chain + " знаков"); });

  if (!r.trap || !isStr(r.trap.wrong) || !isStr(r.trap.right)) errs.push(w + ".trap — нужны wrong и right");
  else {
    if (r.trap.wrong.length < 10 || r.trap.wrong.length > LIMITS.trap) errs.push(w + ".trap.wrong — 10–" + LIMITS.trap + " знаков");
    if (r.trap.right.length < 10 || r.trap.right.length > LIMITS.trap) errs.push(w + ".trap.right — 10–" + LIMITS.trap + " знаков");
    if (r.trap.wrong.toLowerCase() === r.trap.right.toLowerCase()) errs.push(w + ".trap — wrong и right совпадают");
  }

  for (const f of ["terms", "dates", "persons"]) {
    if (!Array.isArray(r[f])) { errs.push(w + "." + f + " — массив"); continue; }
    if (!r[f].every(isStr) || r[f].some(s => !s.trim())) errs.push(w + "." + f + " — непустые строки");
    if (new Set(r[f]).size !== r[f].length) errs.push(w + "." + f + " — есть повторы");
    const min = f === "terms" ? 2 : 0, max = 8;
    if (r[f].length < min || r[f].length > max) errs.push(w + "." + f + " — от " + min + " до " + max + " элементов");
    if (f === "dates" && r[f].some(s => !/\d/.test(s))) errs.push(w + ".dates — в каждой дате должна быть цифра");
  }
  if (Array.isArray(r.dates) && Array.isArray(r.persons) && !r.dates.length && !r.persons.length) warns.push("§ " + r.para + " — пустые dates и persons: в теме действительно нет ни одной даты и личности?");

  if (!Array.isArray(r.questions) || r.questions.length !== 2) errs.push(w + ".questions — ровно 2 вопроса");
  else {
    const tags = r.questions.map(q => q && q.tag);
    if (tags.filter(t => t === "причинность").length !== 1 || tags.filter(t => t === "дата").length !== 1) errs.push(w + ".questions — один вопрос с tag «причинность», один с tag «дата»");
    r.questions.forEach((q, k) => {
      const wq = w + ".questions[" + k + "]";
      if (!q || typeof q !== "object") { errs.push(wq + " — объект"); return; }
      if (!isStr(q.q) || q.q.length < 15 || !/[?]\s*$/.test(q.q)) errs.push(wq + ".q — вопрос со знаком «?»");
      if (!Array.isArray(q.options) || q.options.length !== 4 || !q.options.every(o => isStr(o) && o.trim())) errs.push(wq + ".options — ровно 4 непустые строки");
      else {
        if (new Set(q.options.map(o => o.toLowerCase())).size !== 4) errs.push(wq + ".options — варианты должны различаться");
        if (q.options.some(o => o.length > LIMITS.option)) errs.push(wq + ".options — вариант длиннее " + LIMITS.option + " знаков");
        if (Number.isInteger(q.correct) && q.options.some((o, j) => j !== q.correct && o.toLowerCase() === String(q.options[q.correct]).toLowerCase())) errs.push(wq + ".options — верный ответ повторяется");
      }
      if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct > 3) errs.push(wq + ".correct — индекс 0–3");
      if (!isStr(q.explain) || q.explain.length < 25 || q.explain.length > LIMITS.explain) errs.push(wq + ".explain — 25–" + LIMITS.explain + " знаков");
    });
  }

  if (!["text", "toc"].includes(r.verify)) errs.push(w + ".verify — «text» (факты сверены с текстом параграфа) или «toc» (сверен только заголовок)");
  else if (r.verify === "text" && !isStr(r.ref)) errs.push(w + ": при verify «text» укажите ref — страницы текста параграфа");
  if (isStr(r.ref) && !/\d/.test(r.ref)) errs.push(w + ".ref — должны быть номера страниц");
  if (r.verify === "toc") warns.push("§ " + r.para);
  return { errs, warns };
}

function loadFile(file) {
  if (!fs.existsSync(file)) return { error: "файл не найден: " + file };
  let rows;
  try { rows = require(file); } catch (e) { return { error: "модуль не загружается: " + e.message }; }
  if (!Array.isArray(rows)) return { error: "модуль должен экспортировать массив" };
  return { rows };
}

function checkFile(name, full) {
  const sample = /\.sample$/.test(name);
  const base = name.split(".")[0];
  const toc = TOC[base];
  const file = sample ? path.join(SAMPLES_DIR, name + ".js") : path.join(ROWS_DIR, name + ".js");
  const errs = [], warns = [];
  if (!toc) return { base: null, errs: ["нет эталонного оглавления для «" + base + "» в data/toc.json"], warns: [], labels: [] };
  const loaded = loadFile(file);
  if (loaded.error) return { base, errs: [loaded.error], warns: [], labels: [] };
  const rows = loaded.rows;
  const labels = toc.map(p => p.label);
  const got = rows.map(r => (r && r.para) || "?");
  got.filter(l => !labels.includes(l)).forEach(l => errs.push("параграф «" + l + "» есть в файле, но отсутствует в эталонном оглавлении"));
  got.filter((l, i) => got.indexOf(l) !== i).forEach(l => errs.push("параграф «" + l + "» повторяется внутри файла"));
  const order = got.filter(l => labels.includes(l)).map(l => labels.indexOf(l));
  if (order.some((v, i) => i && v < order[i - 1])) errs.push("порядок строк внутри файла не совпадает с оглавлением");
  rows.forEach((r, i) => {
    const res = checkRow(r, i, toc);
    errs.push(...res.errs); warns.push(...res.warns);
  });
  return { base, errs, warns, labels: got.filter(l => labels.includes(l)), all: labels };
}

const args = process.argv.slice(2);
const full = !args.length || args.includes("--full");
let names = args.filter(a => a !== "--full");
if (!names.length && fs.existsSync(ROWS_DIR)) names = fs.readdirSync(ROWS_DIR).filter(f => f.endsWith(".js")).map(f => f.replace(/\.js$/, ""));

let failed = 0, totalRows = 0, tocOnly = 0;
const byBase = new Map();
for (const name of names) {
  const res = checkFile(name, full);
  totalRows += res.labels.length;
  if (res.base) { if (!byBase.has(res.base)) byBase.set(res.base, []); byBase.get(res.base).push(res); }
  if (res.errs.length === 1 && !res.all) { console.log("=== " + name + ": [ОШИБКА] " + res.errs[0]); failed++; continue; }
  console.log("=== " + name + " (" + res.labels.length + " строк) ===");
  if (!res.errs.length && !res.warns.length) console.log("OK — ошибок и замечаний нет");
  for (const e of res.errs.slice(0, 50)) console.log("  [ОШИБКА] " + e);
  if (res.errs.length > 50) console.log("  [ОШИБКА] … и ещё " + (res.errs.length - 50));
  failed += res.errs.length;
  if (res.warns.length) { tocOnly += res.warns.length; console.log("  [только заголовок, нужна сверка фактов] § " + res.warns.join(", § ")); }
}

if (full) for (const [base, list] of byBase) {
  if (list.some(r => r.errs.length)) continue;                       // полноту смотрим только для файлов без ошибок формата
  const want = list[0].all, have = [].concat(...list.map(r => r.labels));
  const missing = want.filter(l => !have.includes(l));
  const dups = have.filter((l, i) => have.indexOf(l) !== i);
  if (missing.length) { console.log("=== Полнота " + base + ": [ОШИБКА] нет строк для параграфов: " + missing.join(", ")); failed++; }
  if (dups.length) { console.log("=== Полнота " + base + ": [ОШИБКА] параграфы повторяются в разных файлах: " + dups.join(", ")); failed++; }
  if (!missing.length && !dups.length) console.log("=== Полнота " + base + ": все параграфы на месте (" + have.length + ")");
}

if (failed) { console.log("\nИтого ошибок: " + failed); process.exit(1); }
console.log("\nВалидация пройдена. Строк: " + totalRows + "; из них только с заголовком (нужна сверка): " + tocOnly);
