"use strict";
/* Сквозной тест сайта в реальном браузере (tools/e2e.js). Функция выполняется ВНУТРИ страницы через
   tab.playwright.evaluate и гоняет сайт как пользователь: переходы по хэшу, клики, ввод, таймер, журнал.
   Правильные ответы берёт из window.__H (данные сайта), а не из разметки. Возвращает массив {ok, name, info}.
   e2e() — полный прогон; e2e({ quick: true }) — без T1 (388 переходов), для быстрой проверки после правок.
   Запуск — из node_repl (см. отчёт): файл подгружается как модуль, его исходник передаётся в evaluate. */
module.exports = async function e2e(opts) {
  const FULL = !(opts && opts.quick);
  const NAV = !!(opts && opts.real);       // настоящие переходы по адресам (e2e-run.js в настоящем Chrome) вместо прямой подачи адреса роутеру
  const R = [];
  const ok = (name, cond, info) => R.push({ ok: !!cond, name, info: info == null ? "" : String(info).slice(0, 400) });
  const errs = [];
  const onErr = e => errs.push((e.message || (e.reason && e.reason.message) || String(e.reason || e)).slice(0, 200));
  window.addEventListener("error", onErr); window.addEventListener("unhandledrejection", onErr);
  /* уступить управление браузеру: тик без задержки — через MessageChannel (цепочки setTimeout во вкладке предпросмотра
     урезаются до раза в секунду, и тест на таймерах растягивается на 15 минут); настоящая задержка — только там, где
     важно реальное время: 700 мс до исчезновения неверного варианта и запас на переход по ссылке */
  const tick = ms => ms >= 100 ? new Promise(r => setTimeout(r, ms)) : new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });
  /* переход как у пользователя: меняем хэш и ждём сам hashchange (слушатель роутера сайта зарегистрирован раньше
     и уже отработал). Без ожидания события тест читает прежнюю страницу и ловит несуществующие «зависания». */
  /* Среда предпросмотра (не сайт: все API адреса в странице родные) изредка ведёт себя так: адрес не встаёт с первого
     раза либо встаёт, но событие перехода не приходит. Тест ждёт нужного адреса, повторяет присвоение и только потом
     судит сайт; такие случаи считает отдельно (env), чтобы не путать со сбоями сайта. */
  const env = { refused: [], late: [] };
  const until = async (hash, set) => { for (let i = 0; i < 20 && location.hash !== hash; i++) { set(); await tick(150); } return location.hash === hash; };
  const go = async hash => {
    if (location.hash === hash) { window.__A.app.route(); await tick(); return; }
    const fired = new Promise(r => window.addEventListener("hashchange", r, { once: true }));
    location.hash = hash;
    if (!await until(hash, () => { location.hash = hash; })) { env.refused.push(hash); throw new Error("среда предпросмотра не приняла адрес " + hash); }
    if (!await Promise.race([fired.then(() => true), tick(4000).then(() => false)])) {
      env.late.push(hash); window.__A.app.route(); await Promise.race([fired, tick(15000)]); await tick(); return;   // позднее событие перерисует ту же страницу
    }
    await tick();
  };
  const away = () => go("#/5");
  const A = () => document.getElementById("app");
  const q = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const text = el => ((el && el.textContent) || "").trim();
  const click = el => { if (!el) throw new Error("клик по отсутствующему элементу"); return el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })); };
  /* клик по настоящей ссылке на странице: ждём перехода, но не зависаем, если браузер его не сделал */
  const clickLink = async a => {
    const fired = new Promise(r => window.addEventListener("hashchange", r, { once: true }));
    click(a); await Promise.race([fired, tick(900)]); await tick();
  };
  const J = () => JSON.parse(localStorage.getItem("history-journal") || "[]");
  const P = () => JSON.parse(localStorage.getItem("history-progress") || "{}");
  const tabs = () => q("#tabs a.tab").map(text).join(",");
  const offTabs = () => q("#tabs .tab.off").map(text).join(",");
  const onTab = () => q("#tabs a.tab.on").map(text).join();
  const H = window.__H;
  const bankOf = lid => H.lessons[lid].bank;
  const qText = card => { const c = card.querySelector(".qq").cloneNode(true); c.querySelectorAll("b,.tag").forEach(x => x.remove()); return c.textContent.trim(); };
  const plain = btn => text(btn).replace(/^\d+\)\s*/, "");
  const answer = async (lid, plan) => {           // plan: "right" | "wrong" | (bankItem, card) => "right"/"wrong"
    for (const card of q("#testbox .card.q")) {
      const b = bankOf(lid).find(x => x.q === qText(card));
      if (!b) throw new Error("вопрос не найден в банке: " + qText(card).slice(0, 60));
      const want = typeof plan === "function" ? plan(b, card) : plan;
      if (b.kind === "choice") { const right = b.options[b.correct]; click(q("button.option", card).find(x => text(x) === (want === "right" ? right : b.options[(b.correct + 1) % b.options.length]))); }
      else if (b.kind === "match") q("select.msel", card).forEach((sel, li) => { const t = b.right[want === "right" ? b.pairs[li] : (b.pairs[li] + 1) % b.right.length]; sel.value = q("option", sel).find(o => text(o) === t).value; });
      else if (b.kind === "open") card.querySelector("input.open").value = want === "right" ? b.keys[0] : (want || "не знаю");
      else (want === "right" ? b.answer : b.answer.slice().reverse()).forEach(i => click(q("button.option", card).find(x => plain(x) === b.items[i])));
      await tick(4);
    }
    await tick(60);
    const fin = document.getElementById("finish"); if (fin && !fin.disabled) { click(fin); await tick(40); }
  };
  const score = () => text(document.querySelector("#testout .score"));
  const resetAll = () => { localStorage.removeItem("history-journal"); localStorage.removeItem("history-progress"); };
  resetAll();
  try {
    /* ---------- T0: старт без хэша, оглавление, фильтр «только с материалом» ---------- */
    const started = new Promise(r => window.addEventListener("hashchange", r, { once: true }));
    history.replaceState(null, "", location.pathname + location.search); window.__A.app.route();
    await Promise.race([started, tick(900)]); await tick();
    ok("T0. Старт без хэша (двойной клик по index.html): сам открывается на оглавлении 5 класса, без «Класс не найден»",
      location.hash === "#/5" && q("#app a.para").length === 63 && !/Класс не найден/.test(text(A())) && tabs() === "", location.hash + " · карточек " + q("#app a.para").length);
    const matCh = new Set(H.toc["5"].filter(p => p.chapter && window.__A.util.model("5", p.label).kind !== "none").map(p => String(p.chapter))).size;
    const btn0 = document.getElementById("only-material"), all0 = q("#app a.para").length, label0 = text(btn0);
    click(btn0); await tick(20);
    const shown = q("#app a.para");
    ok("T0b. Оглавление 5 класса: «Показать только параграфы с материалом» оставляет 5 карточек из 63 (3 полных урока + 2 строки), главы без материала скрыты",
      all0 === 63 && /только параграфы с материалом \(5\)/.test(label0) && shown.length === 5 && shown.every(a => /k-(full|row)/.test(a.className)) &&
      q("#app h2.chapter").length === matCh && document.getElementById("only-material").getAttribute("aria-pressed") === "true",
      label0 + " → показано " + shown.length + " · глав " + q("#app h2.chapter").length + " из " + matCh);
    click(document.getElementById("only-material")); await tick(20);
    ok("T0c. Кнопка возвращает все 63 параграфа", q("#app a.para").length === 63 && document.getElementById("only-material").getAttribute("aria-pressed") === "false");
    await go("#/7");
    ok("T0d. В 7 классе (22 заголовка, материала нет у 19) фильтр предлагает 3 урока-строки", q("#app a.para").length === 22 && /только параграфы с материалом \(3\)/.test(text(document.getElementById("only-material"))));

    /* ---------- T1: каждый параграф каждого класса открывается, и вид страницы соответствует данным ----------
       В настоящем браузере (e2e-run.js: opts.real) все 388 адресов открываются настоящими переходами — как ученик по ссылке.
       Во вкладке предпросмотра вместо этого адрес передаётся роутеру напрямую: после ~200 быстрых смен адреса
       предпросмотр перестаёт его принимать (среда, не сайт); путь «клик → hashchange → роутер» там проверяют T0, T2f, T5
       и остальные переходы ниже. */
    if (FULL) {
      let total = 0; const bad = [], ms = { router: 0 };
      const visit = hash => { const b = performance.now(); window.__A.app.route(hash); ms.router += performance.now() - b; };
      for (const key of Object.keys(H.toc)) {
        if (NAV) await go("#/" + key); else visit("#/" + key); await tick();
        const cards = q("#app a.para").length;
        if (cards !== H.toc[key].length) bad.push(key + ": карточек " + cards + " ≠ " + H.toc[key].length);
        for (const p of H.toc[key]) {
          total++; if (NAV) await go("#/" + key + "/" + encodeURIComponent(p.label)); else visit("#/" + key + "/" + encodeURIComponent(p.label)); await tick();
          const h1 = text(A().querySelector("h1")), t = text(A());
          const expect = "§ " + p.label + ".";
          if (!h1.startsWith(expect)) bad.push(key + "/" + p.label + " h1=" + h1.slice(0, 40));
          const hasL = Object.values(H.lessons).some(L => Number(L.class) === Number(key.replace(/^r/, "")) && String(L.para) === p.label && (L.track === "rossiya") === (key[0] === "r"));
          const hasR = (H.rows[key] || []).some(r => String(r.para) === p.label);
          if (hasL && !q("#lesson-body section.sec").length) bad.push(key + "/" + p.label + " нет секций урока");
          if (hasR && !hasL && !/Это урок-строка/.test(t)) bad.push(key + "/" + p.label + " нет пометки строки");
          if (!hasL && !hasR && !/Текста параграфа здесь пока нет/.test(t)) bad.push(key + "/" + p.label + " нет заглушки");
        }
      }
      ok("T1. Все параграфы всех 13 книг открываются, вид страницы соответствует данным", total === 388 && !bad.length,
        "открыто " + total + (bad.length ? "; проблемы: " + bad.slice(0, 6).join(" | ") : "") + (NAV ? " · настоящими переходами, как по ссылке" : " · через роутер: " + Math.round(ms.router) + " мс"));
    }

    /* ---------- T2: «06» и «6» — один параграф; текст параграфа виден ---------- */
    await go("#/5/06");
    const sec = q("#lesson-body section.sec");
    ok("T2. #/5/06 открывает § 6, текст параграфа выведен (9 секций, первый абзац на месте)",
      text(A().querySelector("h1")).startsWith("§ 6.") && sec.length === 9 && /В Северо-Восточной Африке/.test(text(A())), "секций " + sec.length);
    ok("T2b. Полный текст урока: хроникёр, крючок, 5 якорей, цепочка 4, 6 терминов, 3 даты, 2 бейджа",
      /писец фараона/.test(text(A().querySelector(".role"))) && !!A().querySelector(".hook .hook") && q(".card.anchors li").length === 5 && q("ol.chain li").length === 4 && q("#glossary dt").length === 6 && q(".card.dates li").length === 3 && q("#badges li").length === 2);
    ok("T2c. Карта и иллюстрация отмечены как стоп-секции, на них нет кнопки озвучки",
      q("#lesson-body .sec[data-stop]").length === 2 && q("#lesson-body .sec[data-stop] [data-speak-from]").length === 0 && q("#lesson-body [data-speak-from]").length === 7);
    ok("T2d. Вкладки под уроком: Урок, Разминка, Зачёт, Экзамен, Журнал — оформлены вкладками, активна «Урок»",
      tabs() === "Урок,Разминка,Зачёт,Экзамен,Журнал" && onTab() === "Урок" && document.getElementById("tabs").hidden === false, tabs() + " · активна: " + onTab());
    const opts = q("#lesson-body .sec.k-branch .choices button.opt");
    click(opts[1]); await tick(10);
    const verdict = text(A().querySelector(".sec.k-branch .verdict"));
    ok("T2e. Ролевая вставка: 3 решения, выбор показывает «что могло получиться» и «что было на самом деле»",
      opts.length === 3 && !A().querySelector(".sec.k-branch .verdict").hidden && /Что могло получиться/.test(verdict) && /Что было на самом деле/.test(verdict) && q("#lesson-body .sec.k-branch .choices button.opt").every((b, i) => i === 1 ? b.classList.contains("sel") : b.disabled));
    await clickLink(q("#tabs a.tab").find(a => text(a) === "Разминка"));
    ok("T2f. Вкладка «Разминка» — настоящая ссылка: открывает #/5/6/warmup, активной становится «Разминка»",
      location.hash === "#/5/6/warmup" && q("#testbox .card.q").length === 8 && onTab() === "Разминка", location.hash + " · активна: " + onTab());

    /* ---------- T3: урок-строка ---------- */
    await go("#/5/36");
    const ex = q(".express .q"), row36 = H.rows["5"].find(r => r.para === "36");
    click(q("button.option", ex[0]).find(x => text(x) === row36.questions[0].options[row36.questions[0].correct])); await tick(10);
    click(q("button.option", ex[1]).find(x => text(x) !== row36.questions[1].options[row36.questions[1].correct])); await tick(10);
    ok("T3. Урок-строка (§ 36): паспорт урока + экспресс-проверка с мгновенной проверкой",
      /Это урок-строка/.test(text(A())) && q(".card.anchors li").length === 3 && q("ol.chain li").length === 4 && !!A().querySelector(".card.trap") && !!A().querySelector(".card.concl") && ex.length === 2 &&
      /^Верно\./.test(text(ex[0].querySelector(".fb"))) && /^Неверно\./.test(text(ex[1].querySelector(".fb"))) && q("button.option.ok", ex[1]).length === 1 && q("button.option.err", ex[1]).length === 1);
    ok("T3b. У строки нет банка: вкладки тестов заменены честной пометкой, «Экзамена» нет", offTabs() === "Тесты недоступны" && tabs() === "Урок,Журнал", offTabs() + " | " + tabs());
    await go("#/5/36/test");
    ok("T3c. #/5/36/test — честный отказ, а не пустой тест", /Тесты недоступны/.test(text(A())) && !q("#testbox").length);

    /* ---------- T4: текста нет ---------- */
    await go("#/5/1");
    ok("T4. § 1 (только заголовок): честная заглушка, рядом — ссылка на параграф с материалом, вперёд § 2",
      /Текста параграфа здесь пока нет/.test(text(A())) && /Рядом есть материал/.test(text(A())) && q("ul.near a").some(a => a.getAttribute("href") === "#/5/6") &&
      q("nav.pager a").map(text).join(" | ") === "↑ Оглавление | § 2 →", q("nav.pager a").map(text).join(" | "));
    await go("#/5/2");
    ok("T4a. § 2 (тоже без текста): ссылки назад и вперёд на месте, ближайший материал — § 6",
      q("nav.pager a").length === 3 && q("ul.near a").map(text).join() === "§ 6 · Государство на берегах Нила (полный урок)", q("ul.near a").map(text).join());
    await go("#/5/1/test");
    ok("T4b. #/5/1/test — заглушка остаётся, тестов нет", /Текста параграфа здесь пока нет/.test(text(A())) && /Тестов нет/.test(text(A())));
    await go("#/xx"); const r404 = /Класс не найден/.test(text(A()));
    await go("#/5/999"); ok("T4c. Несуществующий класс и параграф — честные заглушки, без падения", r404 && /нет в оглавлении/.test(text(A())));

    /* ---------- T5: селектор класса ---------- */
    const sel = document.getElementById("cls"); sel.value = "r6"; sel.dispatchEvent(new Event("change", { bubbles: true }));
    await Promise.race([new Promise(r => window.addEventListener("hashchange", r, { once: true })), tick(900)]); await tick();
    const h = location.hash, n6 = q("#app a.para").length, selVal = sel.value;
    ok("T5. Селектор класса ведёт на нужную книгу (Россия, 6 класс: 32 параграфа), селектор показывает выбранный класс", h === "#/r6" && n6 === 32 && selVal === "r6", h + " · " + n6);
    await go("#/5/");
    ok("T5b. Адрес с лишним слэшем (#/5/) — это оглавление, а не «параграф без номера»", q("#app a.para").length === 63 && !/^§/.test(text(A().querySelector("h1"))));

    /* ---------- T6: разминка ---------- */
    await go("#/5/6/warmup");
    const w1 = q("#testbox .card.q").length;
    ok("T6. Разминка: 8 вопросов по 4 варианта, кнопка «Завершить»", w1 === 8 && q("#testbox .card.q .opts").every(o => q("button.option", o).length === 4) && !!document.getElementById("finish"));
    await answer("5v-06", "right");
    ok("T6b. Разминка без ошибок: 16 из 16, 100 %, «5», сама записалась в журнал", /16 из 16 · 100 % · оценка «5»/.test(score()) && J().length === 1 && J()[0].mode === "warmup" && J()[0].pct === 100, score() + " · записей " + J().length);
    await away(); await go("#/5/6/warmup");
    await answer("5v-06", (b, card) => q("#testbox .card.q").indexOf(card) < 3 ? "right" : "wrong"); await tick(900);
    const j2 = J();
    ok("T6c. Разминка с ошибками: неверный вариант краснеет и исчезает, верный подсвечивается; 6 из 16 → «2» + обязательный разбор; слабые темы и «повторить урок § 6» в журнале",
      /6 из 16 · 38 % · оценка «2»/.test(score()) && /Разбор ошибок обязателен/.test(text(A())) && q("#testout .review li").length === 5 &&
      q("#testbox .card.q.poor button.option.gone").length === 5 && q("#testbox .card.q.poor button.option.ok").length === 5 &&
      j2.length === 2 && j2[0].weak.length > 0 && /^повторить урок § 6/.test(j2[0].rec), score() + " · " + j2.map(e => e.pct).join("/") + " · weak=" + (j2[0].weak || []).join(","));
    ok("T6d. После двух разминок в журнале две записи", J().filter(e => e.mode === "warmup").length === 2);

    /* ---------- T7: зачёт ---------- */
    await away(); await go("#/5/6/zachot");
    const tleft = text(document.getElementById("test-meta"));
    const shape = { match: q("#testbox select.msel").length, open: q("#testbox input.open").length, order: q("#testbox .order").length, cards: q("#testbox .card.q").length };
    ok("T7. Зачёт: 5 соответствий (21 строка), 2 открытых, 1 хронология, таймер 15 минут", shape.cards === 8 && shape.match === 21 && shape.open === 2 && shape.order === 1 && /^Осталось времени: 1[45]:/.test(tleft), JSON.stringify(shape) + " · " + tleft);
    await answer("5v-06", "right");
    ok("T7b. Зачёт без ошибок: 8 из 8, 100 %, «5»", /8 из 8 · 100 % · оценка «5»/.test(score()), score());
    await away(); await go("#/5/6/zachot");
    await answer("5v-06", b => b.kind === "open" && b.keys[0] === "3000" ? "3" : "right");   // «3» вместо «3000» только в первом открытом
    const r3 = J().filter(e => e.mode === "zachot");
    ok("T7c. Открытый вопрос не принимает обрывок («3» вместо «3000»): 7 из 8; в журнале обе попытки зачёта, лучшая — 100 %",
      /7 из 8 · 88 % · оценка «5»/.test(score()) && r3.length === 2 && Math.max(...r3.map(e => e.pct)) === 100 && r3[0].pct === 88, score() + " · записей зачёта " + r3.length + " · " + r3.map(e => e.pct).join("/"));
    await away();
    const realSI = window.setInterval, realCI = window.clearInterval, ticks = [];
    window.setInterval = fn => { ticks.push(fn); return 777777; }; window.clearInterval = () => {};
    await go("#/5/6/zachot");
    for (let i = 0; i < 901; i++) ticks.forEach(f => f());
    await tick(20);
    ok("T7d. Таймер зачёта: через 15 минут работа проверяется сама, отметка «время вышло» в журнале",
      /Время вышло — работа проверена автоматически/.test(text(A())) && /оценка «2»/.test(score()) && J().some(e => e.mode === "zachot" && e.auto), score() + " · " + text(document.getElementById("test-meta")));

    /* ---------- T7e: ушёл с теста, не доделав ---------- */
    resetAll();
    const ticks2 = [];
    window.setInterval = fn => { ticks2.push(fn); return 777777; };
    await away(); await go("#/5/6/zachot");
    const timers1 = ticks2.length;
    await away();                                   // ушёл с недоделанного зачёта
    await go("#/5/6/exam");
    const timers2 = ticks2.length;
    await go("#/journal");                          // ушёл с недоделанного экзамена
    for (let i = 0; i < 2000; i++) ticks2.forEach(f => f());
    await tick(20);
    window.setInterval = realSI; window.clearInterval = realCI;
    ok("T7e. Ушёл с недоделанного зачёта или экзамена: таймер останавливается, в журнал ничего не падает, попытка экзамена не сгорает",
      timers1 === 1 && timers2 === 2 && J().length === 0 && !P().attempts, JSON.stringify({ timers1, timers2, j: J().length, progress: P() }));
    await go("#/5/6/exam");
    ok("T7f. После ухода экзамен снова доступен: попытки не потрачены", q("#testbox .card.q").length === 12, "карточек " + q("#testbox .card.q").length);

    /* ---------- T8: экзамен ---------- */
    resetAll();
    await away(); await go("#/5/6/exam");
    const kinds = q("#testbox .card.q").map(c => bankOf("5v-06").find(x => x.q === qText(c)).kind);
    ok("T8. Экзамен: 12 вопросов из перемешанного банка, кнопка «Завершить экзамен»", kinds.length === 12 && !!document.getElementById("finish") && /Завершить экзамен/.test(text(document.getElementById("finish"))), kinds.join(","));
    await answer("5v-06", "right");
    const e1 = J().filter(e => e.mode === "exam"), p1 = P();
    ok("T8b. Экзамен без ошибок: 12 из 12, «5», использована 1 попытка из 2", /12 из 12 · 100 % · оценка «5»/.test(score()) && /использовано: 1 из 2/.test(text(A())) && e1.length === 1 && p1.attempts["5v-06:exam"] === 1, score());
    click(document.getElementById("again")); await tick(30);
    await answer("5v-06", "wrong");
    const e2 = J().filter(e => e.mode === "exam");
    ok("T8c. Вторая попытка хуже (0 %) — в журнале остаётся лучшая (100 %), одна запись", /0 из 12 · 0 % · оценка «2»/.test(score()) && e2.length === 1 && e2[0].pct === 100 && /использовано: 2 из 2/.test(text(A())), score() + " · записей " + e2.length + " · " + e2[0].pct);
    await away(); await go("#/5/6/exam");
    ok("T8d. Третья попытка не даётся: «Обе попытки использованы», показан лучший результат", /Обе попытки использованы/.test(text(A())) && /100 %/.test(text(A())) && !q("#testbox").length);
    const rule = () => { const cor = P().correct["5v-06"] || []; return H.lessons["5v-06"].badges.map(b => (b.unlock.match(/[A-ZА-ЯЁ]{1,3}\d{1,2}/g) || []).every(id => cor.includes(id))); };
    await go("#/5/6");
    ok("T8e. Бейджи открываются ровно по правилу из данных (все названные вопросы отвечены верно), не «за участие»",
      q("#badges li.b-open").length === rule().filter(Boolean).length && q("#badges li").length === 2 && q("#badges li.b-open").length < 2, rule().join(","));
    await go("#/5/6/warmup"); await answer("5v-06", "right"); await away(); await go("#/5/6/zachot"); await answer("5v-06", "right");
    await go("#/5/6");
    ok("T8f. После разминки, зачёта и экзамена без ошибок открыт минимум один бейдж — ровно столько, сколько вопросов из условий встретилось",
      q("#badges li.b-open").length === rule().filter(Boolean).length && q("#badges li.b-open").length >= 1, "открыто " + q("#badges li.b-open").length + " из 2");
    await away(); await go("#/5/6/warmup");
    ok("T8g. Разминка и зачёт после двух экзаменов по-прежнему доступны — лимит есть только у экзамена", q("#testbox .card.q").length === 8);

    /* ---------- T9: 11 класс: в банке только экзамен ---------- */
    await go("#/11/1");
    ok("T9. Урок 11 кл. § 1: текст (13 секций), вкладки Разминка и Зачёт честно недоступны — в банке только экзамен",
      q("#lesson-body section.sec").length === 13 && offTabs() === "Разминка,Зачёт" && tabs() === "Урок,Экзамен,Журнал", offTabs() + " | " + tabs());
    await go("#/11/1/warmup");
    ok("T9b. #/11/1/warmup — честный отказ вместо пустой разминки", /нет вопросов для разминки/.test(text(A())) && !q("#testbox").length);
    await away(); await go("#/11/1/exam");
    const k11 = q("#testbox .card.q").map(c => bankOf("11v-01").find(x => x.q === qText(c)).kind);
    await answer("11v-01", "right");
    ok("T9c. Экзамен 11 кл.: 12 вопросов (выбор, соответствие, открытый, хронология), всё проверяется",
      k11.length === 12 && ["choice", "match", "open", "order"].every(k => k11.includes(k)) && /12 из 12 · 100 % · оценка «5»/.test(score()), k11.join(",") + " · " + score());
    await go("#/11/1");
    ok("T9d. Бейджи 11 класса: за экзамен без ошибок открыты оба бейджа-за-вопросы, бейдж за «Спор историков» ещё закрыт",
      q("#badges li").length === 3 && q("#badges li.b-open").length === 2 && q("#badges li.b-lock").map(text).join().includes("Объяснил тремя предложениями"), q("#badges li.b-open").map(text).join(" | "));

    /* ---------- T10: «Спор историков» ---------- */
    const sides = q(".widget.debate .choices button.opt");
    click(sides[0]); await tick(10);
    const counter = text(A().querySelector(".widget.debate .counter"));
    const ta = A().querySelector(".widget.debate textarea.ans");
    ta.value = "Да. Согласен."; click(q(".widget.debate button.btn").find(b => text(b) === "Готово")); await tick(10);
    const shortMsg = text(A().querySelector(".widget.debate .note"));
    ta.value = "Да, война была неизбежна. Две державы по-разному видели мир. Каждая стремилась сохранить своё влияние."; click(q(".widget.debate button.btn").find(b => text(b) === "Готово")); await tick(10);
    ok("T10. «Спор историков»: выбор стороны даёт контраргумент; бейдж открывается только за ответ в три предложения",
      sides.length === 2 && counter === H.lessons["11v-01"].debate.counterPro && /нужно три/.test(shortMsg) &&
      q("#badges li.b-open").map(text).join().includes("Объяснил тремя предложениями") && P().debate["11v-01"].done === true, shortMsg);
    await away(); await go("#/11/1");
    ok("T10b. Ответ спора и бейдж переживают уход и возврат (хранятся в этом браузере)", A().querySelector(".widget.debate textarea.ans").value === ta.value && q("#badges li.b-open").length === 3);

    /* ---------- T11: журнал ---------- */
    await go("#/journal");
    const je = q("li.j-entry"), first = je[0] ? text(je[0]) : "";
    const e6 = je.find(li => /Экзамен · § 6/.test(text(li)));
    ok("T11. Журнал: 4 записи (экзамен, разминка и зачёт § 6; экзамен § 1), сверху свежая; дата, тема, %, оценка, баллы, время, слабые темы, совет, ссылки",
      /Журнал ученика/.test(text(A().querySelector("h1"))) && je.length === J().length && je.length === 4 &&
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(first) && /Экзамен · § 1/.test(first) && /оценка «5»/.test(first) && /12 из 12/.test(first) && /Слабые темы: нет/.test(first) && /Совет: урок § 1/.test(first) &&
      q("a", je[0]).map(text).join(",") === "открыть урок,пройти ещё раз", first.slice(0, 160));
    const realConfirm = window.confirm; let asked = 0;
    window.confirm = () => { asked++; return true; };
    click(q("button", A()).find(b => /Сбросить все локальные результаты/.test(text(b)))); await tick(20);
    window.confirm = realConfirm;
    ok("T11c. «Сбросить все локальные результаты» спрашивает подтверждение и очищает журнал и прогресс",
      asked === 1 && /Журнал пуст/.test(text(A())) && !q("li.j-entry").length && localStorage.getItem("history-journal") === null && localStorage.getItem("history-progress") === null);
    await go("#/5/6/exam");
    ok("T11d. После сброса экзамен снова доступен — обе попытки возвращаются", q("#testbox .card.q").length === 12);
    await away();

    /* ---------- T12: кнопка «Слушать» (система озвучки подменена регистратором — звука нет) ---------- */
    const log = { spoken: [], canceled: 0, cur: 0, word: 0, auto: true };   // auto: регистратор сам «заканчивает» каждую фразу; при auto = false чтение идёт, пока не нажат «Стоп»
    const dS = Object.getOwnPropertyDescriptor(window, "speechSynthesis"), dU = Object.getOwnPropertyDescriptor(window, "SpeechSynthesisUtterance");
    const stub = {
      getVoices: () => [{ lang: "ru-RU", name: "Регистратор", localService: true }], onvoiceschanged: null, speaking: false,
      speak(u) { log.spoken.push({ text: u.text, rate: u.rate, lang: u.lang, voice: u.voice ? u.voice.name : "" }); if (u.onstart) u.onstart(); if (document.querySelector("#app .sent.cur")) log.cur++; if (u.onboundary) u.onboundary({ name: "word", charIndex: 0 }); if (document.querySelector("#app .w.on")) log.word++; if (u.onend && log.auto) u.onend(); },
      cancel() { log.canceled++; }
    };
    Object.defineProperty(window, "speechSynthesis", { configurable: true, writable: true, value: stub });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { configurable: true, writable: true, value: function (t) { this.text = t; } });
    try {
      await go("#/5/6");
      click(A().querySelector('[data-speak="start"]')); await tick(20);
      const s0 = log.spoken[0] || {}, texts = log.spoken.map(s => s.text).join(" ");
      ok("T12. «Слушать»: читает текст урока предложениями, русский голос, скорость урока 0,9×, подсветка предложения и слова",
        log.spoken.length > 3 && log.spoken.every(s => s.lang === "ru-RU" && s.rate === 0.9 && s.voice === "Регистратор") && /^Среди раскалённых пустынь/.test(String(s0.text)) && log.cur > 0 && log.word > 0 &&
        text(A().querySelector("[data-rate-out]")) === "0,9×",
        "фраз " + log.spoken.length + (s0 ? " · rate " + s0.rate : ""));
      ok("T12b. Озвучка остановилась перед картой: текст карты не прочитан, секция подсвечена, есть подсказка",
        !/Озвучка|Открой карту учебника|Накануне разлива/.test(texts) && q("#lesson-body .sec.halt").length === 1 && A().querySelector("#lesson-body .sec.halt").id === "sec-1" &&
        /Озвучка остановлена/.test(text(A().querySelector("[data-tts-note]"))) && A().querySelector('[data-speak="stop"]').disabled, text(A().querySelector("[data-tts-note]")));
      log.spoken.length = 0;
      const rate = A().querySelector("input[data-rate]"); rate.value = "1.5"; rate.dispatchEvent(new Event("input", { bubbles: true }));
      click(A().querySelector('[data-speak-from="2"]')); await tick(20);
      const t2 = log.spoken.map(s => s.text).join(" ");
      ok("T12c. «Слушать отсюда» после карты: читает следующий текст с новой скоростью 1,5× и останавливается перед иллюстрацией",
        /Накануне разлива/.test(t2) && !/Перед тобой рельеф|Озвучка/.test(t2) && log.spoken.every(s => s.rate === 1.5) && A().querySelector("#lesson-body .sec.halt").id === "sec-4", "фраз " + log.spoken.length);
      log.spoken.length = 0;
      click(A().querySelector('[data-speak-target="#glossary"]')); await tick(20);
      const t3 = log.spoken.map(s => s.text).join(" ");
      ok("T12d. Отдельная озвучка терминов: и слово, и определение", /каменистые преграды/.test(t3) && /пороги/.test(t3) && /дельта/.test(t3) && /фараон/.test(t3) && log.spoken.length >= 12, "фраз " + log.spoken.length);
      log.auto = false;
      const startB = A().querySelector('[data-speak="start"]'), stopB = A().querySelector('[data-speak="stop"]');
      click(startB); await tick();
      const speaking = { start: startB.disabled, stop: stopB.disabled, cur: !!A().querySelector(".sent.cur") };
      click(stopB); await tick();
      ok("T12e. Пока идёт чтение, активен «Стоп»; «Стоп» останавливает озвучку, снимает подсветку и возвращает «Слушать»",
        speaking.stop === false && speaking.start === true && speaking.cur && log.canceled >= 1 && !A().querySelector(".sent.cur,.w.on,.halt") && startB.disabled === false && stopB.disabled === true, JSON.stringify(speaking));
      log.auto = true;
      log.spoken.length = 0;
      await go("#/5/36");
      click(A().querySelector('[data-speak="start"]')); await tick(20);
      ok("T12f. В уроке-строке (карт нет) озвучка читает весь материал", log.spoken.length > 5 && /Спартанцы/.test(log.spoken.map(s => s.text).join(" ")), "фраз " + log.spoken.length);
      Object.defineProperty(window, "speechSynthesis", { configurable: true, writable: true, value: undefined });
      await go("#/5/6");
      click(A().querySelector('[data-speak="start"]')); await tick(20);
      ok("T12g. В браузере без синтеза речи: честная подсказка вместо молчаливой кнопки", /нет синтеза речи/.test(text(A().querySelector("[data-tts-note]"))), text(A().querySelector("[data-tts-note]")));
    } finally {
      if (dS) Object.defineProperty(window, "speechSynthesis", dS); else delete window.speechSynthesis;
      if (dU) Object.defineProperty(window, "SpeechSynthesisUtterance", dU); else delete window.SpeechSynthesisUtterance;
    }
    ok("T13. За весь прогон ни одной ошибки JavaScript", errs.length === 0,
      (errs.length ? errs.slice(0, 3).join(" | ") : "ошибок 0") + " · сбои среды предпросмотра, не сайта: адресов не принято " + env.refused.length + ", событий перехода запоздало " + env.late.length);
  } catch (e) {
    ok("АВАРИЯ прогона: " + (e && e.message), false, (e && e.stack || "").split("\n").slice(0, 3).join(" | "));
  }
  window.removeEventListener("error", onErr); window.removeEventListener("unhandledrejection", onErr);
  resetAll();
  location.hash = "#/5";
  return R;
};
