"use strict";
/* Валидатор полных уроков: node tools/validate-lessons.js [id ...]   (без аргументов — все файлы в data/lessons) */
const fs = require("fs");
const path = require("path");
const { sentences, wordCount, checkText, checkCyrillicLatin, walk } = require("./lib");

const ROOT = path.join(__dirname, "..");
const DIR = path.join(ROOT, "data", "lessons");
const TOC = require(path.join(ROOT, "data", "toc.json"));
const ANCHOR_TYPES = ["дата", "имя", "место", "цифра", "источник"];
const TAGS = ["дата", "термин", "личность", "карта", "источник", "причинность"];
const USE = ["warmup", "zachot", "exam"];
const isStr = v => typeof v === "string";
const isPerm = (a, n) => Array.isArray(a) && a.length === n && a.slice().sort().join() === Array.from({ length: n }, (_, i) => i).join();

function validateLesson(L, name) {
  const errs = [], warns = [], info = {};
  if (!L || typeof L !== "object") return { errs: ["не объект"], warns, info };
  const w = name;
  const need = (cond, msg) => { if (!cond) errs.push(w + ": " + msg); };

  // — текстовые поля (id-подобные поля пропускаем) —
  walk(L, w, (s, where) => { checkText(s, where, errs); checkCyrillicLatin(s, where, errs); }, ["id", "use", "kind", "tag", "type", "preset", "track", "para", "class", "difficulty", "minutes", "pages", "internal", "fop", "fipi", "ref", "correct", "pairs", "answer", "n", "ms", "stopAt", "shortClips", "unlock", "stopAudio"]);

  for (const f of ["id", "title", "chapter", "book", "pages", "hook", "conclusion"]) need(isStr(L[f]) && L[f].trim(), "." + f + " — непустая строка");
  need([5, 6, 7, 8, 9, 10, 11].includes(L.class), ".class — 5…11");
  need(["vseobshchaya", "rossiya"].includes(L.track), ".track — vseobshchaya или rossiya");
  need(isStr(L.para), ".para — строка");
  const tocKey = L.track === "rossiya" ? "r" + L.class : String(L.class);
  const item = (TOC[tocKey] || []).find(p => p.label === L.para);
  if (!item) errs.push(w + ": para «" + L.para + "» не найден в эталонном оглавлении «" + tocKey + "» (data/toc.json)");
  else if (item.title !== L.title) errs.push(w + ": title «" + L.title + "» не совпадает с эталоном «" + item.title + "»");
  need([1, 2, 3].includes(L.difficulty), ".difficulty — 1, 2 или 3");
  need(Number.isInteger(L.minutes) && L.minutes >= 3 && L.minutes <= 12, ".minutes — целое 3–12");
  for (const f of ["internal", "fop", "fipi"]) need(L.fges && isStr(L.fges[f]) && L.fges[f].trim(), ".fges." + f + " — непустая строка");

  // — крючок, якоря, цепочка —
  need(isStr(L.hook) && /[?]\s*$/.test(L.hook), ".hook — со знаком «?»");
  if (isStr(L.hook) && L.hook.length > 320) errs.push(w + ".hook длиннее 320 знаков");
  need(Array.isArray(L.anchors) && L.anchors.length >= 3 && L.anchors.length <= 5, ".anchors — от 3 до 5");
  if (Array.isArray(L.anchors)) {
    const types = L.anchors.map(a => a && a.type);
    L.anchors.forEach((a, k) => { if (!a || !ANCHOR_TYPES.includes(a.type) || !isStr(a.text) || a.text.length < 5) errs.push(w + ".anchors[" + k + "] — {type: " + ANCHOR_TYPES.join("/") + ", text}"); });
    need(new Set(types).size === types.length, ".anchors — типы не повторяются");
    if (types.includes("дата") && !L.anchors.some(a => a.type === "дата" && /\d/.test(a.text))) errs.push(w + ".anchors — у якоря «дата» нет цифры");
  }
  need(Array.isArray(L.chain) && L.chain.length === 4, ".chain — ровно 4 звена");
  if (Array.isArray(L.chain)) L.chain.forEach((c, k) => need(c && isStr(c.text) && c.text.length >= 15, ".chain[" + k + "].text — от 15 знаков"));

  // — теория —
  need(Array.isArray(L.sections) && L.sections.length >= 5, ".sections — минимум 5 блоков");
  let words = 0;
  if (Array.isArray(L.sections)) {
    const ids = new Set();
    L.sections.forEach((s, k) => {
      const ws = w + ".sections[" + k + "]";
      if (!s || !isStr(s.id) || !s.id || !isStr(s.heading) || !Array.isArray(s.paragraphs) || !s.paragraphs.length) { errs.push(ws + " — нужны id, heading, paragraphs[]"); return; }
      if (ids.has(s.id)) errs.push(ws + ": повторяющийся id " + s.id); ids.add(s.id);
      s.paragraphs.forEach(p => { if (isStr(p)) words += wordCount(p); });
    });
    const kinds = L.sections.filter(s => s && s.kind).map(s => s.kind);
    for (const kind of ["trap", "conclusion", "branch"]) need(kinds.includes(kind), ".sections — нет блока kind «" + kind + "»");
    need(kinds.includes("map") || kinds.includes("illustration"), ".sections — нужен блок map или illustration (место остановки озвучки)");
    const conc = L.sections.find(s => s && s.kind === "conclusion");
    if (conc && isStr(L.conclusion)) need(conc.paragraphs.some(p => p === L.conclusion), ".conclusion должен дословно совпадать с абзацем блока kind «conclusion»");
    L.sections.forEach((s, k) => {
      if (s && s.stopAudio && !["map", "illustration", "source"].includes(s.kind)) errs.push(w + ".sections[" + k + "]: stopAudio допустим только у блоков map/illustration/source");
      if (s && ["map", "illustration", "source"].includes(s.kind) && !s.stopAudio) errs.push(w + ".sections[" + k + "]: у блока " + s.kind + " должен быть stopAudio: true");
    });
    info.stopIds = L.sections.filter(s => s && s.stopAudio).map(s => s.id);
  }
  if (isStr(L.hook)) words += wordCount(L.hook);
  info.words = words;
  if (words > 1200) errs.push(w + ": теория длиннее 1200 слов (" + words + ")");
  if (words < 250) errs.push(w + ": теория короче 250 слов (" + words + ") — урок слишком тонкий");
  need(isStr(L.conclusion) && sentences(L.conclusion) === 1 && /[.]\s*$/.test(L.conclusion) && L.conclusion.length <= 220, ".conclusion — одно предложение с точкой, до 220 знаков");

  // — озвучка —
  const V = L.voice || {};
  need(isStr(V.preset) && V.preset, ".voice.preset — пресет голоса");
  need(typeof V.defaultRate === "number" && V.defaultRate >= 0.5 && V.defaultRate <= 2, ".voice.defaultRate — 0.5…2");
  need(Array.isArray(V.stopAt) && V.stopAt.length >= 1, ".voice.stopAt — минимум одно место принудительного возврата к тексту");
  if (Array.isArray(V.stopAt) && Array.isArray(L.sections)) V.stopAt.forEach(id => need(info.stopIds && info.stopIds.includes(id), ".voice.stopAt: блок «" + id + "» не существует или без stopAudio"));
  need(Array.isArray(V.shortClips) && V.shortClips.length >= 1, ".voice.shortClips — короткие клипы (terms / trap / conclusion)");

  // — хроникёр, развилка, ловушка, спор —
  need(L.role && isStr(L.role.name) && isStr(L.role.epoch) && isStr(L.role.task) && L.role.task.length >= 20, ".role — {name, epoch, task}");
  need(L.branch && isStr(L.branch.role) && isStr(L.branch.situation) && Array.isArray(L.branch.options) && L.branch.options.length === 3, ".branch — role, situation и ровно 3 варианта");
  if (L.branch && Array.isArray(L.branch.options)) L.branch.options.forEach((o, k) => need(o && isStr(o.choice) && isStr(o.outcome) && isStr(o.really) && o.outcome.length >= 20 && o.really.length >= 20, ".branch.options[" + k + "] — {choice, outcome, really}"));
  need(L.trap && isStr(L.trap.wrong) && isStr(L.trap.right) && L.trap.wrong.length >= 10 && L.trap.right.length >= 10, ".trap — {wrong, right}");
  if (L.debate !== null) need(L.debate && isStr(L.debate.question) && isStr(L.debate.pro) && isStr(L.debate.contra) && isStr(L.debate.counterPro) && isStr(L.debate.counterContra), ".debate — null или {question, pro, contra, counterPro, counterContra}");

  // — словари —
  const MONTH = /(январ|феврал|март|апрел|май|июн|июл|август|сентябр|октябр|ноябр|декабр)/i;
  need(Array.isArray(L.dates) && L.dates.every(d => isStr(d) && (/\d/.test(d) || MONTH.test(d))), ".dates — массив дат");
  need(Array.isArray(L.terms) && L.terms.length >= 2 && L.terms.length <= 10 && L.terms.every(t => t && isStr(t.term) && isStr(t.def) && t.def.length >= 8), ".terms — 2–10 пар {term, def}");
  need(Array.isArray(L.persons) && L.persons.every(isStr) && L.persons.length <= 12, ".persons — массив строк (до 12)");
  need(L.dates.length >= 1 || L.persons.length >= 1, ".dates и .persons не могут быть пустыми одновременно");
  if (!L.dates.length) warns.push("в параграфе нет дат: dates пуст — хронологический вопрос строится по последовательности событий");

  // — банк —
  need(Array.isArray(L.bank), ".bank — массив");
  const byUse = { warmup: [], zachot: [], exam: [] }, tags = new Set(), ids = new Set(), seenQ = new Set();
  if (Array.isArray(L.bank)) L.bank.forEach((q, k) => {
    const wq = w + ".bank[" + k + "]" + (q && q.id ? " (" + q.id + ")" : "");
    if (!q || typeof q !== "object") { errs.push(wq + " — не объект"); return; }
    if (!isStr(q.id) || ids.has(q.id)) errs.push(wq + ": id пуст или повторяется"); ids.add(q.id);
    if (!["choice", "match", "open", "order"].includes(q.kind)) errs.push(wq + ".kind — choice/match/open/order");
    if (!Array.isArray(q.use) || !q.use.length || !q.use.every(u => USE.includes(u))) errs.push(wq + ".use — массив из warmup/zachot/exam");
    else q.use.forEach(u => byUse[u].push(q));
    if (!TAGS.includes(q.tag)) errs.push(wq + ".tag — один из: " + TAGS.join(", ")); else tags.add(q.tag);
    if (!isStr(q.q) || q.q.length < 12) errs.push(wq + ".q — короткий");
    if (seenQ.has(q.q)) errs.push(wq + ": вопрос дословно повторяет другой"); seenQ.add(q.q);
    if (q.kind === "choice") {
      if (!Array.isArray(q.options) || q.options.length !== 4 || !q.options.every(o => isStr(o) && o.trim())) errs.push(wq + ".options — ровно 4 строки");
      else if (new Set(q.options.map(o => o.toLowerCase())).size !== 4) errs.push(wq + ".options — варианты должны различаться");
      if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct > 3) errs.push(wq + ".correct — 0…3");
      if (!isStr(q.explain) || q.explain.length < 10) errs.push(wq + ".explain — нужен разбор");
    }
    if (q.kind === "match") {
      const n = Array.isArray(q.left) ? q.left.length : 0;
      if (n < 3 || n > 6 || !Array.isArray(q.right) || q.right.length !== n) errs.push(wq + " — left и right одинаковой длины 3–6");
      if (!isPerm(q.pairs, n)) errs.push(wq + ".pairs — перестановка 0…" + (n - 1) + " (для каждого элемента left — индекс пары в right)");
    }
    if (q.kind === "open") { if (!Array.isArray(q.keys) || !q.keys.length || !q.keys.every(x => isStr(x) && x.trim())) errs.push(wq + ".keys — эталонные ответы (синонимы)"); }
    if (q.kind === "order") {
      const n = Array.isArray(q.items) ? q.items.length : 0;
      if (n < 3 || n > 6) errs.push(wq + ".items — 3–6 событий");
      if (!isPerm(q.answer, n)) errs.push(wq + ".answer — перестановка индексов (правильный порядок)");
    }
  });
  info.bank = { total: Array.isArray(L.bank) ? L.bank.length : 0, warmup: byUse.warmup.length, zachot: byUse.zachot.length, exam: byUse.exam.length, tags: [...tags] };
  const examOnly = L.testsProfile === "exam12";
  if (Array.isArray(L.bank) && !errs.some(e => /\.bank\[/.test(e))) {
    if (examOnly) {
      need(L.bank.length === 12, ".bank — ровно 12 вопросов (профиль exam12)");
      need(byUse.exam.length === 12, ".bank — все 12 вопросов должны иметь use «exam»");
    } else {
      need(byUse.warmup.filter(q => q.kind === "choice").length === 8, "Разминка: нужно ровно 8 вопросов choice с use «warmup» (сейчас " + byUse.warmup.length + ")");
      need(byUse.zachot.filter(q => q.kind === "match").length === 5, "Зачёт: нужно ровно 5 match с use «zachot»");
      need(byUse.zachot.filter(q => q.kind === "open").length === 2, "Зачёт: нужно ровно 2 open с use «zachot»");
      need(byUse.zachot.filter(q => q.kind === "order").length === 1, "Зачёт: нужен ровно 1 order с use «zachot»");
      need(byUse.exam.length >= 12, "Экзамен: минимум 12 вопросов с use «exam» (сейчас " + byUse.exam.length + ")");
    }
    need(byUse.exam.some(q => q.tag === "причинность"), "Экзамен: нет вопроса с тегом «причинность»");
    need(byUse.exam.some(q => q.tag === "дата"), "Экзамен: нет вопроса с тегом «дата» (хронология)");
    const bare = isStr(L.conclusion) ? L.conclusion.replace(/[.]\s*$/, "") : "\u0000";
    need(Array.isArray(L.bank) && L.bank.some(q => isStr(q.q) && q.q.includes(bare)), "Вывод должен дословно звучать в одном из вопросов банка");
    for (const t of TAGS) if (!tags.has(t) && !(Array.isArray(L.tagsNotApplicable) && L.tagsNotApplicable.includes(t))) warns.push("в банке нет вопросов с тегом «" + t + "» (если тег неприменим к параграфу — укажите tagsNotApplicable)");
  }
  return { errs, warns, info };
}

const args = process.argv.slice(2);
const files = args.length ? args.map(a => a.replace(/\.js$/, "") + ".js") : (fs.existsSync(DIR) ? fs.readdirSync(DIR).filter(f => f.endsWith(".js")) : []);
let failed = 0;
for (const f of files) {
  const name = f.replace(/\.js$/, "");
  console.log("=== " + name + " ===");
  let L;
  try { L = require(path.join(DIR, f)); } catch (e) { console.log("  [ОШИБКА] не загружается: " + e.message); failed++; continue; }
  const { errs, warns, info } = validateLesson(L, name);
  const b = info.bank || {};
  console.log("  слов в теории: " + (info.words || "?") + "; банк: " + b.total + " (разминка " + b.warmup + ", зачёт " + b.zachot + ", экзамен " + b.exam + "); теги: " + (b.tags || []).join(", "));
  for (const x of warns) console.log("  [замечание] " + x);
  for (const e of errs.slice(0, 40)) console.log("  [ОШИБКА] " + e);
  if (errs.length > 40) console.log("  [ОШИБКА] … и ещё " + (errs.length - 40));
  if (!errs.length && !warns.length) console.log("  OK — ошибок и замечаний нет");
  failed += errs.length;
}
if (failed) { console.log("\nИтого ошибок: " + failed); process.exit(1); }
console.log("\nВалидация уроков пройдена.");
