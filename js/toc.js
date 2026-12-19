/* toc.js — оглавление класса: список параграфов из данных (13 книг). Рендерит только то, что есть в данных.
   У каждой карточки честный статус: «Полный урок» (есть текст), «Урок-строка» (есть паспорт урока),
   «Текста нет» (в данных только заголовок). Статус сверки показывается, не скрывается и не подделывается. */
window.__A = window.__A || {};
window.__A.toc = (function () {
  const U = window.__A.util;
  const VERIFY = {
    text: ["сверено с текстом", "ok"], "pdf-text": ["оглавление сверено", "ok"], pdf: ["оглавление сверено", "ok"],
    toc: ["сверен только заголовок", "warn"], guide: ["по методическому пособию", "warn"], catalog: ["проверить по программе школы", "warn"]
  };
  const STATUS = { full: ["Полный урок", "st-full"], row: ["Урок-строка", "st-row"], none: ["Текста нет", "st-none"] };
  const badge = v => { const b = VERIFY[v] || VERIFY.catalog; return '<span class="badge ' + b[1] + '">' + U.esc(b[0]) + "</span>"; };

  let only = false;   // «только параграфы с материалом»: состояние списка, живёт, пока открыта вкладка

  function card(key, m) {
    const st = STATUS[m.kind];
    const title = m.para && m.para.title ? m.para.title : (m.lesson ? m.lesson.title : "Параграф");
    const best = U.best(key, m.label);
    const a = document.createElement("a");
    a.className = "para k-" + m.kind;
    a.href = U.href(key, m.label);
    a.innerHTML = '<span class="pnum">§ ' + U.esc(m.label) + "</span>" +
      '<span class="pbody"><span class="ptitle">' + U.esc(title) + "</span>" +
      '<span class="pmeta"><span class="st ' + st[1] + '">' + st[0] + "</span> " + badge(m.para ? m.para.verify : "catalog") +
      (best == null ? "" : '<span class="best">лучший результат: ' + best + " %</span>") + "</span></span>";
    return a;
  }

  function render(key) {
    const app = document.getElementById("app");
    app.innerHTML = "";
    const list = U.toc(key), models = list.map(p => U.model(key, p.label));
    const count = k => models.filter(m => m.kind === k).length;
    app.appendChild(U.el("h1", "", U.esc(U.trackName(key)) + " · " + U.className(key) + " класс"));
    app.appendChild(U.el("p", "meta lead", list.length + " параграфов в оглавлении · с текстом урока: " + count("full") +
      " · урок-строка (без текста параграфа): " + count("row") + " · только заголовок: " + count("none")));
    app.appendChild(U.el("p", "note", "Нажми на параграф, чтобы открыть урок. Чего нет в данных — сайт не выдумывает: у таких параграфов откроется честная заглушка."));
    if (list.length && list[0].book) app.appendChild(U.el("p", "meta book", "Учебник: " + U.esc(list[0].book)));
    const withMat = models.length - count("none");
    if (withMat && withMat < models.length) {                    // в классе почти всё — только заголовки: их можно спрятать одной кнопкой
      const b = U.el("button", "mini", only ? "Показать все " + models.length + " параграфов" : "Показать только параграфы с материалом (" + withMat + ")");
      b.type = "button"; b.id = "only-material"; b.setAttribute("aria-pressed", only ? "true" : "false");
      b.onclick = () => { only = !only; render(key); const nb = document.getElementById("only-material"); if (nb) nb.focus(); };
      app.appendChild(b);
    }
    let chapter = null;
    models.forEach(m => {
      if (only && m.kind === "none") return;
      const ch = m.para ? String(m.para.chapter || "") : "";
      if (ch && ch !== chapter) { chapter = ch; app.appendChild(U.el("h2", "chapter", U.esc(ch))); }
      app.appendChild(card(key, m));
    });
    window.scrollTo(0, 0);
  }
  return { render };
})();
