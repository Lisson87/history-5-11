/* tts.js — кнопка «Слушать»: системный голос браузера (Web Speech API), без сервера и ключей.
   Скорость 0,5×–2×, подсветка читаемого предложения и слова (слово — если браузер присылает границы).
   Читает текст урока по предложениям и обязательно останавливается перед картой, схемой и источником
   (секции с data-stop): их разбирают с текстом и изображением — озвучка их не подменяет.
   Этап 2 (внешний TTS, голос по эпохе, интонация, MP3-экспорт) здесь НЕ делается. */
window.__A = window.__A || {};
window.__A.tts = (function () {
  const synth = () => window.speechSynthesis || null;
  let gen = 0, rate = 1, voice = null, last = null;   // gen — номер запуска: события прежних запусков игнорируются
  const sections = scope => Array.from((scope.querySelector(".secs") || { children: [] }).children).filter(x => x.tagName === "SECTION");

  function pickVoice() {
    const s = synth(); if (!s) return null;
    const ru = s.getVoices().filter(v => /^ru/i.test(v.lang));
    voice = ru.find(v => v.localService) || ru[0] || null;
    return voice;
  }
  if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = pickVoice;

  /* аббревиатуры и инициалы («г.», «н. э.», «тыс.») — не конец предложения */
  function sentences(text) {
    const t = text.replace(/\s[а-яё]{1,3}\./g, m => m.slice(0, -1) + "\u0001");
    const parts = (t.match(/[^.!?]+[.!?]+[»"')]*\s*|[^.!?]+$/g) || []).map(x => x.replace(/\u0001/g, "."));
    const out = [];
    parts.forEach(x => { const n = x.trim().split(/\s+/).length; if (out.length && n < 3) out[out.length - 1] += x; else out.push(x); });
    return out.filter(x => x.trim());
  }
  function wrap(p) {
    if (p.dataset.wrapped) return;
    const text = p.textContent; p.textContent = "";
    sentences(text).forEach(st => {
      const sp = document.createElement("span"); sp.className = "sent"; let pos = 0;
      sp._map = [];
      st.split(/(\s+)/).forEach(tok => {
        if (!tok) return;
        if (/^\s+$/.test(tok)) { sp.appendChild(document.createTextNode(tok)); pos += tok.length; return; }
        const w = document.createElement("span"); w.className = "w"; w.textContent = tok; pos += tok.length; sp._map.push([pos, w]); sp.appendChild(w);
      });
      p.appendChild(sp);
    });
    p.dataset.wrapped = "1";
  }
  function wordAt(sp, charIndex) {
    let best = null;
    sp._map.forEach(([end, w]) => { if (end > charIndex && !best) best = w; });
    sp.querySelectorAll(".w.on").forEach(x => x.classList.remove("on"));
    if (best) best.classList.add("on");
  }
  function clearMarks() { document.querySelectorAll("#app .cur, #app .on, #app .halt").forEach(x => x.classList.remove("cur", "on", "halt")); }
  function ui(on) {
    document.querySelectorAll('[data-speak="start"]').forEach(b => { b.disabled = on; });
    document.querySelectorAll('[data-speak="stop"]').forEach(b => { b.disabled = !on; });
  }
  function note(text) { const n = document.querySelector("#app [data-tts-note]"); if (n) n.textContent = text; }

  /* что читать: от секции startIdx до первой карты/схемы/источника (halt), либо всё содержимое контейнера */
  function collect(scope, startIdx) {
    const list = [], secs = sections(scope);
    if (startIdx == null || !secs.length) return { list: Array.from(scope.querySelectorAll("[data-read]")), halt: null };
    if (startIdx === 0) list.push(...Array.from(scope.querySelectorAll("[data-read]")).filter(el => !secs[0].parentElement.contains(el)));
    let halt = null;
    for (let j = startIdx; j < secs.length; j++) { if (secs[j].dataset.stop) { halt = secs[j]; break; } list.push(...secs[j].querySelectorAll("[data-read]")); }
    return { list, halt };
  }
  function start(scope, startIdx, fromSent) {
    stop();
    const s = synth(), got = collect(scope, startIdx);
    const input = scope.querySelector("input[data-rate]");
    if (input) rate = parseFloat(input.value) || 1;
    if (!s || !window.SpeechSynthesisUtterance) return note("В этом браузере нет синтеза речи — прочитай текст глазами.");
    if (!got.list.length) return note("Здесь читать нечего: карта и схема — их разбирают с текстом и изображением.");
    const v = pickVoice(), my = ++gen;
    let chunks = [];
    got.list.forEach(el => { wrap(el); chunks.push(...el.querySelectorAll(".sent")); });
    if (fromSent) { const k = chunks.indexOf(fromSent); if (k > 0) chunks = chunks.slice(k); }
    last = { scope, startIdx, chunks, said: 0 };
    ui(true);
    note(v ? "Голос: " + v.name : "Голос браузера по умолчанию");
    chunks.forEach((sp, i) => {
      const u = new SpeechSynthesisUtterance(sp.textContent);
      u.lang = "ru-RU"; u.rate = rate; if (v) u.voice = v;
      u.onstart = () => { if (my !== gen) return; last && (last.said = i + 1); clearMarks(); sp.classList.add("cur"); sp.scrollIntoView({ block: "nearest" }); };
      u.onboundary = e => { if (my === gen && (!e.name || e.name === "word")) wordAt(sp, e.charIndex); };
      const fin = () => { if (my === gen) done(got.halt); };
      u.onend = i === chunks.length - 1 ? fin : null;
      u.onerror = fin;
      s.speak(u);
    });
  }
  function done(halt) {
    if (!last) return;
    gen++; last = null; ui(false); clearMarks();
    if (halt) {
      halt.classList.add("halt");
      halt.scrollIntoView({ block: "start" });
      note("Озвучка остановлена: карту, схему или источник разбирают с текстом и изображением. Продолжить — кнопка ▶ на следующем тексте.");
    } else note("Чтение закончено.");
  }
  function stop() {
    gen++; last = null; ui(false); clearMarks(); note("");
    const s = synth(); if (s) s.cancel();
  }

  /* одна точка входа: «Слушать», «слушать отсюда», «слушать термины», «Стоп», ползунок скорости */
  document.addEventListener("click", ev => {
    const b = ev.target instanceof Element ? ev.target.closest("[data-speak],[data-speak-from],[data-speak-target]") : null;
    if (!b || b.disabled) return;
    if (b.dataset.speak === "stop") return stop();
    if (b.dataset.speakTarget) { const t = document.querySelector(b.dataset.speakTarget); if (t) start(t, null); return; }
    if (b.dataset.speakFrom != null) return start(b.closest("#read-root") || document.getElementById("app"), Number(b.dataset.speakFrom));
    if (b.dataset.speak === "start") return start(b.closest("#read-root") || document.getElementById("app"), 0);
  });
  document.addEventListener("input", ev => {
    if (!ev.target.matches("input[data-rate]")) return;
    const out = ev.target.parentElement.querySelector("[data-rate-out]");
    if (out) out.textContent = ev.target.value.replace(".", ",") + "×";
    const cur = document.querySelector("#app .sent.cur");
    if (last) { if (cur) start(last.scope, last.startIdx, cur); else rate = parseFloat(ev.target.value) || 1; }
  });
  return { start, stop };
})();
