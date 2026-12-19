/* lesson.js — страница параграфа. Три честных вида страницы:
     full — полный урок из data/lessons: хроникёр, крючок, текст по секциям (карта/иллюстрация/источник
            с остановкой озвучки), ролевая вставка, спор историков, якоря, цепочка, термины, бейджи;
     row  — урок-строка из data/rows: паспорт урока (крючок, якоря, цепочка, ловушка, вывод) + экспресс-проверка;
     none — текста нет: в данных только заголовок оглавления.
   Чего в данных нет — не показывается и не сочиняется. */
window.__A = window.__A || {};
window.__A.lesson = (function () {
  const U = window.__A.util;
  const app = () => document.getElementById("app");
  const tabsEl = () => document.getElementById("tabs");
  const VISUAL = { map: "карта", illustration: "иллюстрация", source: "источник" };
  const MODE_IDS = ["test"].concat(U.MODES);
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const read = el => { el.dataset.read = "1"; return el; };
  const link = (href, text) => { const a = U.el("a", "", U.esc(text)); a.href = href; return a; };
  const anchorParts = a => { if (typeof a === "string") { const i = a.indexOf("|"); return i < 0 ? ["", a] : [a.slice(0, i).trim(), a.slice(i + 1).trim()]; } return [a.type || "", a.text || ""]; };

  function render(key, label, sub) {
    const m = U.model(key, label), A = app();
    A.innerHTML = "";
    if (m.kind === "none") {
      renderEmpty(m); setTabs(m, sub);
      if (sub) A.appendChild(U.el("section", "card notice", '<p class="warn">Тестов нет: для этого параграфа в данных нет ни текста, ни банка вопросов.</p>'));
      return window.scrollTo(0, 0);
    }
    A.appendChild(head(m));
    if (m.kind === "full") renderFull(m); else renderRow(m);
    A.appendChild(pager(m));
    setTabs(m, sub);
    if (sub && MODE_IDS.includes(sub)) window.__A.test.open(m, sub === "test" ? "warmup" : sub);
    window.scrollTo(0, 0);
  }

  /* ---------- шапка: тема, класс, трудность, время, учебник, код раздела, статус сверки ---------- */
  function head(m) {
    const t = m.para || {}, L = m.lesson, r = m.row;
    const diff = (L && L.difficulty) || (r && r.difficulty) || "";
    const min = (L && L.minutes) || (r && r.minutes) || "";
    const box = U.el("header", "lhead");
    box.innerHTML = "<h1>§ " + U.esc(m.label) + ". " + U.esc(t.title || (L && L.title) || "") + "</h1>" +
      '<p class="meta">' + U.esc(U.trackName(m.key)) + " · " + U.className(m.key) + " класс" + (t.chapter ? " · " + U.esc(t.chapter) : "") + "</p>" +
      '<p class="meta">' + (diff ? "Трудность " + U.esc(diff) + " из 3" : "") + (min ? (diff ? " · " : "") + "чтение ~" + U.esc(min) + " мин" : "") +
      (L && L.pages ? (diff || min ? " · " : "") + "учебник, " + U.esc(L.pages) : "") + "</p>";
    const f = (L && L.fges) || {};
    const det = U.el("details", "src");
    det.innerHTML = "<summary>Учебник, код раздела и статус сверки</summary>" +
      "<p>Учебник: " + U.esc(t.book || (L && L.book) || "нет в данных") + "</p>" +
      (r && r.ref ? "<p>Где сверяли факты: " + U.esc(r.ref) + "</p>" : "") +
      (t.ref ? "<p>" + U.esc(t.ref) + "</p>" : "") +
      (f.internal ? "<p>Код раздела: " + U.esc(f.internal) + "</p>" : "") +
      (f.fop ? "<p>Раздел программы: " + U.esc(f.fop) + "</p>" : "") +
      (f.fipi ? "<p>Кодификатор ФИПИ: " + U.esc(f.fipi) + "</p>" : "");
    box.appendChild(det);
    return box;
  }

  /* ---------- кнопка «Слушать»: только на текстовых карточках; на карте/схеме/источнике её нет ---------- */
  function ttsBar(voice) {
    let r = Number(voice && voice.defaultRate); if (!(r >= 0.5 && r <= 2)) r = 1;
    const bar = U.el("div", "ttsbar");
    bar.innerHTML = '<button type="button" class="btn" data-speak="start">Слушать</button>' +
      '<button type="button" class="btn ghost" data-speak="stop" disabled>Стоп</button>' +
      '<label class="rate">Скорость <input type="range" min="0.5" max="2" step="0.05" value="' + r + '" data-rate> <span data-rate-out>' + String(r).replace(".", ",") + '×</span></label>' +
      '<span class="note" data-tts-note></span>';
    return bar;
  }
  const readP = text => read(U.el("p", "tp", U.esc(text)));

  /* ---------- полный урок ---------- */
  function renderFull(m) {
    const L = m.lesson, A = app();
    if (L.role) A.appendChild(U.el("section", "card role", '<p class="k">Твой проводник</p><p><b>' + U.esc(L.role.name) + "</b> · " + U.esc(L.role.epoch) + "</p>" + readP(L.role.task).outerHTML));
    const root = U.el("div"); root.id = "read-root";
    if (L.hook) root.appendChild(U.el("section", "card hook", '<p class="k">Вопрос урока</p>' + read(U.el("p", "hook", U.esc(L.hook))).outerHTML));
    root.appendChild(ttsBar(L.voice));
    const body = U.el("div", "secs"); body.id = "lesson-body";
    (L.sections || []).forEach((s, i) => body.appendChild(section(s, i, m)));
    root.appendChild(body);
    A.appendChild(root);

    const list = (cls, title, inner) => { const c = U.el("section", "card " + cls); c.innerHTML = '<p class="k">' + U.esc(title) + "</p>" + inner; A.appendChild(c); return c; };
    if ((L.anchors || []).length) list("anchors", "Факты-якоря", '<ul class="anchors">' + L.anchors.map(a => { const [t, x] = anchorParts(a); return "<li>" + (t ? '<span class="tag">' + U.esc(t) + "</span> " : "") + read(U.el("span", "", U.esc(x))).outerHTML + "</li>"; }).join("") + "</ul>");
    if ((L.chain || []).length) list("chain", "Причинно-следственная цепочка", '<ol class="chain">' + L.chain.map(c => "<li>" + read(U.el("span", "", U.esc(typeof c === "string" ? c : c.text))).outerHTML + "</li>").join("") + "</ol>");
    if ((L.terms || []).length) {
      const c = list("gloss", "Термины", '<dl class="gloss">' + L.terms.map(t => typeof t === "string" ? "<dt>" + read(U.el("span", "", U.esc(t))).outerHTML + "</dt>" :
        "<dt>" + read(U.el("span", "", U.esc(t.term))).outerHTML + "</dt><dd>" + read(U.el("span", "", U.esc(t.def || ""))).outerHTML + "</dd>").join("") + "</dl>");
      c.id = "glossary";
      c.insertBefore(U.el("button", "mini", "▶ слушать термины"), c.firstChild).dataset.speakTarget = "#glossary";
    }
    if ((L.dates || []).length) list("dates", "Даты", "<ul>" + L.dates.map(d => "<li>" + U.esc(d) + "</li>").join("") + "</ul>");
    if ((L.persons || []).length) list("persons", "Личности", "<p>" + U.esc(L.persons.join(", ")) + "</p>");
    const b = badgesCard(m); if (b) A.appendChild(b);
  }

  function section(s, i, m) {
    const L = m.lesson, kind = s.kind || "text", visual = !!VISUAL[kind];
    const sec = U.el("section", "sec k-" + kind);
    sec.id = "sec-" + i; sec.dataset.idx = i;
    if (visual) sec.dataset.stop = "1";
    const h = U.el("h2", "", (visual ? '<span class="st st-visual">' + VISUAL[kind] + "</span> " : "") + U.esc(s.heading || ""));
    if (!visual) { const b = U.el("button", "mini", "▶ слушать отсюда"); b.type = "button"; b.dataset.speakFrom = i; h.appendChild(b); }
    sec.appendChild(h);
    (s.paragraphs || []).forEach(t => sec.appendChild(readP(t)));
    if (s.ref) sec.appendChild(U.el("p", "ref", U.esc(s.ref)));
    if (kind === "branch" && L.branch && L.branch.options) sec.appendChild(branchWidget(L.branch));
    if (kind === "debate" && L.debate) sec.appendChild(debateWidget(m));
    return sec;
  }

  /* ролевая вставка: три решения — у каждого «что могло получиться» и «что было на самом деле» */
  function branchWidget(B) {
    const w = U.el("div", "widget"), box = U.el("div", "choices"), out = U.el("div", "verdict");
    w.appendChild(U.el("p", "k", "Выбери решение:"));
    out.hidden = true;
    B.options.forEach(o => {
      const b = U.el("button", "opt", U.esc(o.choice)); b.type = "button";
      b.onclick = () => {
        box.querySelectorAll("button").forEach(x => { x.disabled = true; x.classList.remove("sel"); });
        b.classList.add("sel");
        out.innerHTML = '<p><span class="tag">Что могло получиться</span> ' + U.esc(o.outcome) + "</p>" +
          '<p><span class="tag ok">Что было на самом деле</span> ' + U.esc(o.really) + "</p>";
        out.hidden = false;
      };
      box.appendChild(b);
    });
    w.appendChild(box); w.appendChild(out);
    return w;
  }

  /* «Спор историков»: выбор стороны → контраргумент → свой ответ (хранится только в этом браузере) */
  function debateWidget(m) {
    const L = m.lesson, D = L.debate;
    const sideName = t => { const x = String(t || "").match(/выбрал\w* «([^»]+)»/i); return x ? cap(x[1]) : ""; };
    const saved = (U.progress().debate || {})[L.id] || {};
    const w = U.el("div", "widget debate");
    w.innerHTML = '<p class="q">' + U.esc(D.question) + "</p>" +
      '<div class="sides"><p class="side"><span class="tag">Доводы «за»</span> ' + U.esc(D.pro) + "</p>" +
      '<p class="side"><span class="tag">Доводы «против»</span> ' + U.esc(D.contra) + "</p></div>" +
      '<p class="k">Выбери сторону — и разбери контраргумент:</p>';
    const box = U.el("div", "choices"), out = U.el("div", "verdict"), ta = U.el("textarea", "ans"), done = U.el("button", "btn", "Готово"), msg = U.el("p", "note", "");
    out.hidden = true; ta.rows = 4; ta.value = saved.answer || ""; done.type = "button";
    out.innerHTML = '<p><span class="tag warn">Контраргумент</span> <span class="counter"></span></p>';
    const pick = (side, btn) => {
      box.querySelectorAll("button").forEach(x => x.classList.remove("sel")); btn.classList.add("sel");
      w.dataset.side = side;
      out.querySelector(".counter").textContent = side === "pro" ? D.counterPro : D.counterContra;
      out.hidden = false;
    };
    [["pro", sideName(D.counterPro) || "Согласен"], ["contra", sideName(D.counterContra) || "Не согласен"]].forEach(([side, name]) => {
      const b = U.el("button", "opt", U.esc(name)); b.type = "button"; b.dataset.side = side;
      b.onclick = () => pick(side, b); box.appendChild(b);
    });
    if (saved.side) pick(saved.side, box.querySelector('[data-side="' + saved.side + '"]') || box.firstChild);
    const label = U.el("label", "answer", "Твой ответ (три предложения): "); label.appendChild(ta);
    out.appendChild(label); out.appendChild(done); out.appendChild(msg);
    done.onclick = () => {
      const n = ta.value.split(/[.!?]+/).filter(x => x.trim().length > 1).length;
      if (!w.dataset.side) { msg.textContent = "Сначала выбери сторону."; return; }
      if (n < 3) { msg.textContent = "Ответ пока из " + n + " предл. — нужно три."; return; }
      const pr = U.progress(); pr.debate = pr.debate || {};
      pr.debate[L.id] = { side: w.dataset.side, answer: ta.value, done: true };
      U.saveProgress(pr);
      msg.textContent = "Ответ сохранён в этом браузере.";
      const old = document.getElementById("badges"), nb = badgesCard(m);
      if (old && nb) old.replaceWith(nb);
    };
    w.appendChild(box); w.appendChild(out);
    return w;
  }

  function badgesCard(m) {
    const L = m.lesson; if (!L.badges || !L.badges.length) return null;
    const pr = U.progress();
    const li = L.badges.map(b => {
      const open = U.isBadgeOpen(b, pr, L.id);
      return '<li class="' + (open ? "b-open" : "b-lock") + '"><span class="bmark">' + (open ? "✔ получен" : "закрыт") + "</span> <b>" + U.esc(b.name) + "</b><br>" +
        '<span class="note">Как получить: ' + U.esc(b.unlock) + "</span></li>";
    });
    const c = U.el("section", "card badges"); c.id = "badges";
    c.innerHTML = '<p class="k">Бейджи урока</p><p class="note">Выдаются только за верные ответы.</p><ul class="badges">' + li.join("") + "</ul>";
    return c;
  }

  /* ---------- урок-строка (текста параграфа нет) ---------- */
  function renderRow(m) {
    const r = m.row, A = app();
    const st = r.verify === "text" ? '<span class="badge ok">факты сверены с текстом параграфа</span>' : '<span class="badge warn">сверен только заголовок — проверить по программе школы</span>';
    A.appendChild(U.el("section", "card notice", "<p><b>Это урок-строка.</b> Полного текста параграфа в данных пока нет: здесь собран паспорт урока — крючок, факты-якоря, причинная цепочка, ловушка и вывод. " + st + (r.ref ? ' <span class="note">(' + U.esc(r.ref) + ")</span>" : "") + "</p>" +
      (r.check ? '<p class="warn">' + U.esc(r.check) + "</p>" : "")));
    const root = U.el("div"); root.id = "read-root";
    const card = (cls, title, inner) => { const c = U.el("section", "card " + cls); c.innerHTML = '<p class="k">' + U.esc(title) + "</p>" + inner; root.appendChild(c); return c; };
    card("hook", "Крючок-вопрос", read(U.el("p", "hook", U.esc(r.hook))).outerHTML);
    root.appendChild(ttsBar(null));
    if ((r.anchors || []).length) card("anchors", "Три факта-якоря", '<ul class="anchors">' + r.anchors.map(a => { const [t, x] = anchorParts(a); return "<li>" + (t ? '<span class="tag">' + U.esc(t) + "</span> " : "") + read(U.el("span", "", U.esc(x))).outerHTML + "</li>"; }).join("") + "</ul>");
    if ((r.chain || []).length) card("chain", "Причинно-следственная цепочка", '<ol class="chain">' + r.chain.map(c => "<li>" + read(U.el("span", "", U.esc(c))).outerHTML + "</li>").join("") + "</ol>");
    if (r.trap && r.trap.wrong) card("trap", "Ловушка", '<p class="wrong">✗ ' + read(U.el("span", "", U.esc(r.trap.wrong))).outerHTML + '</p><p class="right">✓ ' + read(U.el("span", "", U.esc(r.trap.right))).outerHTML + "</p>");
    if (r.conclusion) card("concl", "Вывод одной фразой", read(U.el("p", "", U.esc(r.conclusion))).outerHTML);
    A.appendChild(root);
    if ((r.terms || []).length) { const c = U.el("section", "card gloss"); c.id = "glossary"; c.innerHTML = '<p class="k">Термины</p><p>' + U.esc(r.terms.join(", ")) + "</p>"; A.appendChild(c); }
    if ((r.dates || []).length) A.appendChild(U.el("section", "card dates", '<p class="k">Даты</p><ul>' + r.dates.map(d => "<li>" + U.esc(d) + "</li>").join("") + "</ul>"));
    if ((r.persons || []).length) A.appendChild(U.el("section", "card persons", '<p class="k">Личности</p><p>' + U.esc(r.persons.join(", ")) + "</p>"));
    const ex = express(r); if (ex) A.appendChild(ex);
  }

  /* экспресс-проверка: два вопроса из паспорта урока, мгновенная проверка (банка вопросов у строки нет) */
  function express(r) {
    const qs = (r.questions || []).filter(q => q && q.options && q.options.length > 1);
    if (!qs.length) return null;
    const c = U.el("section", "card express");
    c.innerHTML = '<p class="k">Экспресс-проверка</p><p class="note">Два вопроса уровня «Экзамен» из паспорта урока — с мгновенной проверкой. Банка вопросов у этого параграфа нет, поэтому разминка, зачёт и экзамен недоступны.</p>';
    qs.forEach((q, i) => {
      const box = U.el("div", "q");
      box.innerHTML = '<p class="qq"><b>' + (i + 1) + ".</b> " + U.esc(q.q) + ' <span class="tag">' + U.esc(q.tag || "") + "</span></p>";
      const opts = U.el("div", "opts"), fb = U.el("p", "fb"); fb.hidden = true;
      const right = q.options[q.correct];
      U.shuffle(q.options.map((t, j) => ({ t, ok: j === q.correct }))).forEach(o => {
        const b = U.el("button", "option", U.esc(o.t)); b.type = "button";
        b.onclick = () => {
          if (box.dataset.done) return;
          box.dataset.done = "1";
          opts.querySelectorAll("button").forEach(x => { x.disabled = true; if (x.textContent === right) x.classList.add("ok"); });
          if (!o.ok) b.classList.add("err");
          fb.textContent = (o.ok ? "Верно. " : "Неверно. ") + (q.explain || "");
          fb.hidden = false;
        };
        opts.appendChild(b);
      });
      box.appendChild(opts); box.appendChild(fb); c.appendChild(box);
    });
    return c;
  }

  /* ---------- текста нет ---------- */
  function renderEmpty(m) {
    const t = m.para, A = app();
    const c = U.el("section", "card empty");
    c.innerHTML = "<h1>§ " + U.esc(m.label) + ". " + U.esc(t ? t.title : "Параграф") + "</h1>" +
      "<p><b>Текста параграфа здесь пока нет.</b> В данных сайта для этого параграфа есть только заголовок из оглавления учебника" +
      (t && t.chapter ? " (глава «" + U.esc(t.chapter) + "»)" : "") + ". Содержание ещё не добавлено, а сайт не выдумывает текст.</p>" +
      '<p class="meta">' + (t ? "Учебник: " + U.esc(t.book || "нет в данных") : "Параграфа с таким номером нет в оглавлении.") + "</p>";
    const near = nearest(m);
    if (near.length) {
      c.appendChild(U.el("p", "k", "Рядом есть материал:"));
      const ul = U.el("ul", "near");
      near.forEach(x => ul.appendChild(link(U.href(m.key, x.label), "§ " + x.label + " · " + x.title + " (" + (x.kind === "full" ? "полный урок" : "урок-строка") + ")")));
      c.appendChild(ul);
    }
    A.appendChild(c);
    A.appendChild(pager(m));
  }
  function nearest(m) {
    const list = U.toc(m.key), i = list.findIndex(x => String(x.label) === m.label), out = [];
    for (let j = i - 1; j >= 0; j--) { const k = U.model(m.key, list[j].label).kind; if (k !== "none") { out.push({ label: list[j].label, title: list[j].title, kind: k }); break; } }
    for (let j = i + 1; j < list.length; j++) { const k = U.model(m.key, list[j].label).kind; if (k !== "none") { out.push({ label: list[j].label, title: list[j].title, kind: k }); break; } }
    return out;
  }

  function pager(m) {
    const list = U.toc(m.key), i = list.findIndex(x => String(x.label) === m.label), nav = U.el("nav", "pager");
    nav.appendChild(link(U.href(m.key), "↑ Оглавление"));
    if (i > 0) nav.appendChild(link(U.href(m.key, list[i - 1].label), "← § " + list[i - 1].label));
    if (i >= 0 && i < list.length - 1) nav.appendChild(link(U.href(m.key, list[i + 1].label), "§ " + list[i + 1].label + " →"));
    return nav;
  }

  /* ---------- вкладки: показываются только те уровни, для которых в банке урока есть вопросы ---------- */
  function setTabs(m, sub) {
    const T = tabsEl(); T.hidden = false; T.innerHTML = "";
    const add = (href, text, on) => { const a = link(href, text); a.classList.add("tab"); if (on) a.classList.add("on"); T.appendChild(a); };
    const off = (text, why) => { const s = U.el("span", "tab off", U.esc(text)); s.title = why; T.appendChild(s); };
    add(U.href(m.key, m.label), "Урок", !sub);
    if (m.kind === "full") {
      const av = window.__A.test.avail(m.lesson);
      const tab = (mode, text, ok, why) => ok ? add(U.href(m.key, m.label, mode), text, sub === mode) : off(text, why);
      tab("warmup", "Разминка", av.warmup > 0, "В банке урока нет вопросов для разминки");
      tab("zachot", "Зачёт", av.zachot, "Для зачёта нужны 5 соответствий, 2 открытых вопроса и 1 хронология — в банке урока их нет");
      tab("exam", "Экзамен", av.exam >= 12, "В банке урока меньше 12 вопросов уровня «Экзамен»");
    } else off("Тесты недоступны", "У этого параграфа нет банка вопросов — экспресс-проверка находится в самом уроке");
    add("#/journal", "Журнал", false);
  }

  return { render };
})();
