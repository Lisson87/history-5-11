"use strict";
/* Общие проверки текста для валидаторов контента */
const LATIN_CYRILLIC = /[А-Яа-яЁё][A-Za-z]|[A-Za-z][А-Яа-яЁё]/;

function sentences(s) {
  // концы предложений, не путая сокращения: «н. э.», «г.», «в.», инициалы «У.», «др.»
  const t = s.replace(/н\.\s*э\./g, "нэ").replace(/(^|\s)(г|в|вв|е|др|им)\./g, "$1$2").replace(/\s[А-ЯЁ]\./g, " И").replace(/\.\.\.\s*$/, "…").replace(/…\s*$/, "…");
  return (t.match(/[.!?](?:\s|$)/g) || []).length;
}

function wordCount(s) { return s.replace(/<[^>]*>/g, " ").split(/\s+/).filter(Boolean).length; }

function checkText(s, where, errs) {
  if (/\n/.test(s)) errs.push(where + ": перенос строки внутри строки");
  if (/[\\`]/.test(s)) errs.push(where + ": обратный слэш или backtick");
  if (/\*\*|^#{1,6}\s|^\s*[-*]\s|\|/.test(s)) errs.push(where + ": похоже на markdown или символ «|» в тексте");
  if (/\s{2,}/.test(s)) errs.push(where + ": двойной пробел");
  if (/[A-Za-z]{2,}_[A-Za-z]/.test(s)) errs.push(where + ": служебный идентификатор (snake_case)");
  if (/<[a-z]/i.test(s)) errs.push(where + ": html-тег");
  if (/[\uFFFD\u25A1]/.test(s)) errs.push(where + ": символ замены/пустой квадратик");
  if (/[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF\u0400-\u04FF]/.test(s) && /[\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uAC00-\uD7AF]/.test(s)) errs.push(where + ": иероглифы (китайский/японский/корейский) — проверьте слово");
  if (/\b(?:undefined|null|NaN)\b/.test(s)) errs.push(where + ": служебное слово undefined/null/NaN");
  if (/[А-Яа-яЁё]{40,}/.test(s)) errs.push(where + ": слово длиннее 40 букв — похоже на склейку");
  const dup = /^(.{12,}?)\1/.exec(s);
  if (dup) errs.push(where + ": строка начинается с повторяющегося фрагмента");
}

// латиница, приклеенная к кириллице, с исключением римских цифр и месяцев (задается списком)
function checkCyrillicLatin(s, where, errs, allow) {
  const t = s.replace(allow || /$^/g, " ");
  if (LATIN_CYRILLIC.test(t)) errs.push(where + ": латинская буква приклеена к русской — проверьте слово");
}

function walk(node, where, fn, skip) {
  if (typeof node === "string") { fn(node, where); return; }
  if (Array.isArray(node)) { node.forEach((v, k) => walk(v, where + "[" + k + "]", fn, skip)); return; }
  if (node && typeof node === "object") for (const k of Object.keys(node)) { if (skip && skip.includes(k)) continue; walk(node[k], where + "." + k, fn, skip); }
}

module.exports = { sentences, wordCount, checkText, checkCyrillicLatin, walk };
