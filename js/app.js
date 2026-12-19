/* app.js — утилиты, доступ к данным, локальное хранилище, хэш-роутер. Одна страница, только статика (file://).
   Данные — window.__H из js/data-pack.js (снимок data/). Ничего не сочиняет: чего в данных нет — того нет на сайте.
   Маршруты:  #/5            список параграфов класса (ключи: 5 6 7 8 9 10 11 r6 r7 r8 r9 r10 r11)
              #/5/6          урок параграфа (полный урок, урок-строка или честное «текста нет»)
              #/5/6/test     тесты параграфа (также warmup / zachot / exam)
              #/journal      журнал ученика */
window.__A = window.__A || {};
(function () {
  const U = {};
  const H = () => window.__H || { toc: {}, rows: {}, lessons: {} };
  const sameNum = (a, b) => /^\d+$/.test(a) && /^\d+$/.test(b) && Number(a) === Number(b);   // «06» = «6»

  U.KEYS = ["5", "6", "7", "8", "9", "10", "11", "r6", "r7", "r8", "r9", "r10", "r11"];
  U.MODES = ["warmup", "zachot", "exam"];
  U.esc = s => String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  U.el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  U.grade = p => p >= 85 ? "5" : p >= 70 ? "4" : p >= 50 ? "3" : "2";
  U.now = () => { const d = new Date(), z = n => String(n).padStart(2, "0"); return d.getFullYear() + "-" + z(d.getMonth() + 1) + "-" + z(d.getDate()) + " " + z(d.getHours()) + ":" + z(d.getMinutes()); };
  U.trackName = key => (key[0] === "r" ? "История России" : "Всеобщая история");
  U.className = key => key.replace(/^r/, "");
  U.toc = key => ((H().toc || {})[key]) || [];
  U.findPara = (key, label) => { const s = String(label); return U.toc(key).find(p => String(p.label) === s) || U.toc(key).find(p => sameNum(p.label, s)) || null; };
  U.row = (key, label) => { const s = String(label), rows = (H().rows || {})[key] || []; return rows.find(r => String(r.para) === s) || rows.find(r => sameNum(r.para, s)) || null; };
  U.lesson = (key, label) => {
    const s = String(label), cls = Number(U.className(key)), russia = key[0] === "r";
    for (const id in (H().lessons || {})) {
      const L = H().lessons[id];
      if (Number(L.class) !== cls || (L.track === "rossiya") !== russia) continue;
      if (String(L.para) === s || sameNum(L.para, s)) return L;
    }
    return null;
  };
  /* что есть по параграфу: full — урок с текстом, row — только паспорт урока, none — только заголовок */
  U.model = (key, label) => {
    const para = U.findPara(key, label), lab = para ? String(para.label) : String(label);
    const row = U.row(key, lab), lesson = U.lesson(key, lab);
    return { key, label: lab, para, row, lesson, kind: lesson ? "full" : row ? "row" : "none" };
  };
  U.href = (key, label, sub) => "#/" + key + "/" + encodeURIComponent(label) + (sub ? "/" + sub : "");
  U.shuffle = a => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };

  /* локальное хранилище: журнал и прогресс живут только в этом браузере */
  U.JOURNAL = "history-journal";
  U.PROGRESS = "history-progress";
  U.store = {
    get(k, fb) { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? fb : v; } catch (e) { return fb; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  };
  U.journal = () => { const j = U.store.get(U.JOURNAL, []); return Array.isArray(j) ? j : []; };
  U.best = (key, label, mode) => {
    const j = U.journal().filter(e => e.key === key && String(e.para) === String(label) && (!mode || e.mode === mode));
    return j.length ? Math.max(...j.map(e => e.pct)) : null;
  };
  U.progress = () => U.store.get(U.PROGRESS, {});
  U.saveProgress = p => U.store.set(U.PROGRESS, p);
  /* бейдж: все номера вопросов из условия («M4 и E1 верно») отвечены верно; условие про «Спор историков» — ответ дан */
  U.badgeIds = unlock => (String(unlock).match(/\b[A-ZА-ЯЁ]{1,3}\d{1,2}\b/g) || []);
  U.isBadgeOpen = (b, pr, lid) => {
    const ids = U.badgeIds(b.unlock);
    if (ids.length) return ids.every(id => ((pr.correct || {})[lid] || []).includes(id));
    return /спор/i.test(b.unlock) ? !!(((pr.debate || {})[lid]) || {}).done : false;
  };

  const app = () => document.getElementById("app");
  const tabs = () => document.getElementById("tabs");

  function parse(hash) {
    const h = String(hash == null ? location.hash : hash).replace(/^#\/?/, "");
    return h.split("/").map(x => { try { return decodeURIComponent(x); } catch (e) { return x; } });
  }
  function render404(key) {
    tabs().hidden = true;
    app().innerHTML = "";
    app().appendChild(U.el("div", "card empty", "<h1>Класс не найден</h1><p class=\"note\">Ключа «" + U.esc(key) + "» нет в данных оглавления. Есть: " +
      U.KEYS.map(k => "<a href=\"#/" + k + "\">" + U.esc(k[0] === "r" ? U.className(k) + " кл. (Россия)" : U.className(k) + " кл.") + "</a>").join(", ") + ".</p>"));
  }
  function route(hash) {            // браузер передаёт сюда событие hashchange — тогда адрес берётся из строки; тест может назвать адрес сам
    const parts = parse(typeof hash === "string" ? hash : null);
    if (!window.__H || !window.__H.toc) {
      app().innerHTML = "<div class=\"card empty\"><h1>Данные не загрузились</h1><p class=\"note\">Рядом с index.html должен лежать файл js/data-pack.js.</p></div>";
      return;
    }
    if (!parts[0]) { location.replace("#/5"); return; }         // открыт без хэша (двойной клик по index.html) — старт с 5 класса
    if (window.__A.tts) window.__A.tts.stop();
    if (window.__A.test) window.__A.test.leave();                // ушли с недоделанного теста: таймер не должен дописать результат задним числом
    const sel = document.getElementById("cls"), navToc = document.getElementById("nav-toc");
    if (parts[0] === "journal") {
      tabs().hidden = true; tabs().innerHTML = ""; sel.value = U.__lastKey || "5"; navToc.href = "#/" + (U.__lastKey || "5");
      return window.__A.test.renderJournal();
    }
    const key = parts[0];
    if (!U.KEYS.includes(key) || !H().toc[key]) return render404(key);
    U.__lastKey = key; sel.value = key; navToc.href = "#/" + key;
    if (parts.length === 1 || !parts[1]) { tabs().hidden = true; tabs().innerHTML = ""; return window.__A.toc.render(key); }
    return window.__A.lesson.render(key, parts[1], parts[2]);
  }

  document.getElementById("cls").onchange = ev => { location.hash = "#/" + ev.target.value; };
  window.addEventListener("hashchange", route);
  document.addEventListener("DOMContentLoaded", route);

  window.__A.util = U;
  window.__A.app = { route };
})();
