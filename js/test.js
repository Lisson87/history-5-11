/* test.js — три уровня тестов + журнал ученика.
   Вопросы, варианты и эталоны — ТОЛЬКО банк урока из data/lessons. Открытый вопрос без ключей не задаётся.
   Разминка: 8 вопросов, 4 варианта, мгновенная проверка (неверный исчезает, верный подсвечивается), 2 балла.
   Зачёт: 5 соответствий + 2 открытых (по ключам, с синонимами) + 1 хронология; таймер 15 минут; каждая попытка — запись в журнале.
   Экзамен: 12 вопросов из перемешанного банка, таймер, 2 попытки, в журнал идёт только лучшая.
   Шкала: 85–100 % → «5», 70–84 % → «4», 50–69 % → «3», ниже → «2» и обязательный разбор ошибок.
   Журнал — localStorage «history-journal»; попытки и верные ответы (для бейджей) — «history-progress». */
window.__A = window.__A || {};
window.__A.test = (function () {
  const U = window.__A.util;
  const NAME = { warmup: "Разминка", zachot: "Зачёт", exam: "Экзамен" };
  const LIMIT = { zachot: 15 * 60, exam: 30 * 60 };
  const HOW = {
    warmup: "Восемь вопросов, по 2 балла. Ответ проверяется сразу: неверный вариант исчезает, верный подсвечивается.",
    zachot: "Пять заданий на соответствие, два открытых вопроса и одна хронологическая последовательность. На всё 15 минут, по таймеру работа проверяется сама.",
    exam: "Двенадцать вопросов из перемешанного банка. Таймер 30 минут. Две попытки — в журнал идёт лучшая."
  };
  let S = null;
  const app = () => document.getElementById("app");
  const bank = (L, use) => (L && Array.isArray(L.bank) ? L.bank : []).filter(b => (b.use || []).includes(use));
  const hasKeys = b => b.kind !== "open" || !!(b.keys && b.keys.length);
  const mmss = t => Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0");
  const hours = s => s < 60 ? s + " с" : Math.round(s / 60) + " мин";

  /* какие уровни доступны уроку — определяется только содержимым банка */
  function avail(L) {
    const z = bank(L, "zachot");
    return {
      warmup: bank(L, "warmup").filter(b => b.kind === "choice" && b.options && b.options.length > 1).length,
      zachot: z.filter(b => b.kind === "match").length >= 5 && z.filter(b => b.kind === "open" && hasKeys(b)).length >= 2 && z.filter(b => b.kind === "order").length >= 1,
      exam: bank(L, "exam").filter(hasKeys).length
    };
  }
  const attemptsOf = (pr, lid, mode) => ((pr.attempts || {})[lid + ":" + mode]) || 0;
  const openBadges = (L, pr) => (L.badges || []).filter(b => U.isBadgeOpen(b, pr, L.id)).map(b => b.name);

  /* ---------- открытый ответ: ключи-синонимы из данных; число должно совпасть целиком ---------- */
  const STOP = new Set(["это", "был", "была", "были", "год", "году", "года", "гг", "век", "века", "вв", "лет", "при", "под", "над", "для", "отв", "ответ"]);
  const norm = s => String(s == null ? "" : s).toLowerCase().replace(/ё/g, "е").replace(/(\d)[\s.](?=\d{3}\b)/g, "$1").replace(/[^\p{L}\p{N}]+/gu, " ").replace(/\s+/g, " ").trim();
  const words = s => norm(s).split(" ").filter(w => w && (/\d/.test(w) || w.length >= 3) && !STOP.has(w));
  const nums = s => norm(s).match(/\d+/g) || [];
  function acceptOpen(ans, keys) {
    if (!keys || !keys.length) return false;
    const A = words(ans), an = nums(ans);
    if (!A.length) return false;
    return keys.some(k => {
      const K = words(k), kn = nums(k);
      if (!K.length) return false;
      if (kn.length) return kn.every(n => an.includes(n));
      return K.every(w => A.includes(w)) || (A.length >= 2 && A.every(w => K.includes(w)));
    });
  }

  /* ---------- карточки заданий; каждая сама умеет себя проверять ---------- */
  const head = (n, b) => '<p class="qq"><b>' + n + ".</b> " + U.esc(b.q) + (b.tag ? ' <span class="tag">' + U.esc(b.tag) + "</span>" : "") + "</p>";
  function task(s, el, b, check) { s.tasks.push({ n: s.tasks.length + 1, id: b.id, tag: b.tag || "", q: b.q, explain: b.explain || "", el, check }); }
  function choice(s, b, instant) {
    const el = U.el("div", "card q"), opts = U.el("div", "opts"), fb = U.el("p", "fb");
    el.innerHTML = head(s.tasks.length + 1, b); fb.hidden = true;
    const right = b.options[b.correct];
    let picked = null;
    U.shuffle(b.options).forEach(t => {
      const btn = U.el("button", "option", U.esc(t)); btn.type = "button"; btn.dataset.ok = t === right ? "1" : "0";
      btn.onclick = () => {
        if (instant) {
          if (picked || s.done) return;
          picked = btn;
          opts.querySelectorAll("button").forEach(x => { x.disabled = true; if (x.dataset.ok === "1") x.classList.add("ok"); });
          if (btn.dataset.ok !== "1") { btn.classList.add("err"); setTimeout(() => btn.classList.add("gone"), 700); }
          fb.textContent = (btn.dataset.ok === "1" ? "Верно. " : "Неверно. ") + (b.explain || "");
          fb.hidden = false;
          if (s.tasks.filter(x => x.answered).length === s.tasks.length) finish(false);
        } else { opts.querySelectorAll("button").forEach(x => x.classList.remove("sel")); btn.classList.add("sel"); }
      };
      opts.appendChild(btn);
    });
    el.appendChild(opts); el.appendChild(fb);
    const check = () => {
      const btn = instant ? picked : el.querySelector(".option.sel"), ok = !!btn && btn.dataset.ok === "1";
      return { ok, given: btn ? btn.textContent : "нет ответа", right };
    };
    const t = { n: s.tasks.length + 1, id: b.id, tag: b.tag || "", q: b.q, explain: b.explain || "", el, check, get answered() { return !!picked; } };
    s.tasks.push(t);
    return el;
  }
  function match(s, b) {
    const el = U.el("div", "card q");
    el.innerHTML = head(s.tasks.length + 1, b);
    b.left.forEach((l, li) => {
      const row = U.el("div", "mrow"), sel = U.el("select", "msel");
      const shown = U.shuffle(b.right.map((text, i) => ({ text, i })));
      sel.innerHTML = '<option value="">— выбери —</option>' + shown.map((o, k) => '<option value="' + k + '">' + U.esc(o.text) + "</option>").join("");
      sel.dataset.ok = shown.findIndex(o => o.i === b.pairs[li]);
      row.innerHTML = '<span class="ml">' + U.esc(l) + "</span>"; row.appendChild(sel); el.appendChild(row);
    });
    const check = () => {
      const sels = Array.from(el.querySelectorAll("select"));
      const good = sels.filter(x => x.value !== "" && Number(x.value) === Number(x.dataset.ok)).length;
      return { ok: sels.length > 0 && good === sels.length, given: "верных пар: " + good + " из " + sels.length, right: b.left.map((l, li) => l + " — " + b.right[b.pairs[li]]).join("; ") };
    };
    task(s, el, b, check);
    return el;
  }
  function openCard(s, b) {
    const el = U.el("div", "card q");
    el.innerHTML = head(s.tasks.length + 1, b);
    const inp = U.el("input", "open"); inp.type = "text"; inp.autocomplete = "off"; inp.placeholder = "Краткий ответ"; el.appendChild(inp);
    task(s, el, b, () => ({ ok: acceptOpen(inp.value, b.keys), given: inp.value.trim() || "нет ответа", right: b.keys[0] }));   // в разборе показываем первый образец; синонимы нужны только для проверки
    return el;
  }
  function order(s, b) {
    const el = U.el("div", "card q"), opts = U.el("div", "opts order");
    el.innerHTML = head(s.tasks.length + 1, b) + '<p class="note">Нажимай по порядку — от раннего к позднему. Повторный нажим снимает выбор.</p>';
    const shown = U.shuffle(b.items.map((text, i) => ({ text, i }))), seq = [];
    shown.forEach((o, k) => {
      const btn = U.el("button", "option", U.esc(o.text)); btn.type = "button";
      btn.insertBefore(U.el("span", "rnk", ""), btn.firstChild);
      btn.onclick = () => {
        const at = seq.indexOf(k);
        if (at >= 0) seq.splice(at, 1); else seq.push(k);
        Array.from(opts.children).forEach((x, i) => { const r = seq.indexOf(i); x.classList.toggle("sel", r >= 0); x.querySelector(".rnk").textContent = r >= 0 ? r + 1 + ") " : ""; });
      };
      opts.appendChild(btn);
    });
    el.appendChild(opts);
    const check = () => ({ ok: seq.length === b.answer.length && seq.every((k, pos) => shown[k].i === b.answer[pos]), given: seq.map(k => shown[k].text).join(" → ") || "нет ответа", right: b.answer.map(i => b.items[i]).join(" → ") });
    task(s, el, b, check);
    return el;
  }
  const cardFor = (s, b) => b.kind === "choice" ? choice(s, b, false) : b.kind === "match" ? match(s, b) : b.kind === "open" ? openCard(s, b) : order(s, b);

  /* ---------- запуск уровня ---------- */
  function open(m, mode) {
    if (!NAME[mode]) mode = "warmup";
    const L = m.lesson, av = avail(L), pr = U.progress();
    if (!L) return message(m, mode, "Тесты недоступны: в данных нет банка вопросов для этого параграфа." + (m.kind === "row" ? " В самом уроке есть экспресс-проверка на два вопроса." : ""));
    if (mode === "warmup" && !av.warmup) return message(m, mode, "В банке урока нет вопросов для разминки.");
    if (mode === "zachot" && !av.zachot) return message(m, mode, "В банке урока нет полного набора для зачёта: нужны 5 соответствий, 2 открытых вопроса и 1 задание на хронологию.");
    if (mode === "exam" && av.exam < 12) return message(m, mode, "Экзамен недоступен: в банке урока меньше 12 вопросов уровня «Экзамен».");
    if (mode === "exam" && attemptsOf(pr, L.id, "exam") >= 2) return locked(m);
    const s = { mode, m, lid: L.id, key: m.key, label: m.label, title: (m.para && m.para.title) || L.title || "", tasks: [], start: Date.now(), left: LIMIT[mode] || 0, timer: null, done: false };
    if (mode === "warmup") s.items = U.shuffle(bank(L, "warmup").filter(b => b.kind === "choice" && b.options && b.options.length > 1)).slice(0, 8);
    if (mode === "zachot") { const z = bank(L, "zachot"); s.match = U.shuffle(z.filter(b => b.kind === "match")).slice(0, 5); s.open = U.shuffle(z.filter(b => b.kind === "open" && hasKeys(b))).slice(0, 2); s.order = U.shuffle(z.filter(b => b.kind === "order")).slice(0, 1); }
    if (mode === "exam") s.items = U.shuffle(bank(L, "exam").filter(hasKeys)).slice(0, 12);
    S = s;
    draw();
  }
  function draw() {
    const s = S, A = app();
    A.innerHTML = "";
    A.appendChild(U.el("h1", "", U.esc(NAME[s.mode]) + " · § " + U.esc(s.label) + (s.title ? ". " + U.esc(s.title) : "")));
    const meta = U.el("p", "meta"); meta.id = "test-meta"; A.appendChild(meta);
    A.appendChild(U.el("p", "note", HOW[s.mode] + " Вопросы и правильные ответы взяты только из банка урока."));
    const box = U.el("div"); box.id = "testbox";
    if (s.mode === "warmup") s.items.forEach(b => box.appendChild(choice(s, b, true)));
    else if (s.mode === "zachot") { s.match.forEach(b => box.appendChild(match(s, b))); s.open.forEach(b => box.appendChild(openCard(s, b))); s.order.forEach(b => box.appendChild(order(s, b))); }
    else s.items.forEach(b => box.appendChild(cardFor(s, b)));
    A.appendChild(box);
    const bar = U.el("div", "card testbar"); bar.id = "testbar";
    bar.innerHTML = '<button type="button" class="btn" id="finish">' + (s.mode === "exam" ? "Завершить экзамен" : s.mode === "warmup" ? "Завершить" : "Проверить") + "</button> " +
      '<button type="button" class="btn ghost" id="restart">Заново</button> <a class="ghost2" href="' + U.href(s.key, s.label) + '">к уроку</a>';
    A.appendChild(bar);
    A.appendChild(U.el("div", "", "")).id = "testout";
    const fin = document.getElementById("finish"); if (fin) fin.onclick = () => finish(false);
    document.getElementById("restart").onclick = () => open(s.m, s.mode);
    if (s.left) { s.timer = setInterval(tick, 1000); tick(); }
    window.scrollTo(0, 0);
  }
  function tick() {
    const s = S; if (!s) return;
    s.left--;
    const el = document.getElementById("test-meta"); if (el) el.textContent = "Осталось времени: " + mmss(Math.max(0, s.left));
    if (s.left <= 0) finish(true);
  }

  /* ---------- проверка, разбор ошибок, журнал ---------- */
  function finish(auto) {
    const s = S; if (!s || s.done) return;
    s.done = true; clearInterval(s.timer);
    const res = s.tasks.map(t => t.check()), okN = res.filter(r => r.ok).length, n = s.tasks.length;
    const pts = s.mode === "warmup" ? okN * 2 : okN, max = s.mode === "warmup" ? n * 2 : n;
    const pcts = n ? Math.round(pts / max * 100) : 0, g = U.grade(pcts), secs = Math.max(1, Math.round((Date.now() - s.start) / 1000));
    const wrongTags = [...new Set(s.tasks.filter((t, i) => !res[i].ok).map(t => t.tag).filter(Boolean))];
    const L = s.m.lesson, prBefore = U.progress(), hadBefore = openBadges(L || {}, prBefore);
    const entry = {
      date: U.now(), mode: s.mode, key: s.key, para: s.label, tema: NAME[s.mode] + " · § " + s.label + (s.title ? " · " + s.title : ""),
      points: pts, max, pct: pcts, grade: g, seconds: secs, minutes: Math.round(secs / 6) / 10, weak: pcts < 70 ? wrongTags : [],
      rec: pcts < 70 ? "повторить урок § " + s.label + (wrongTags.length ? " — слабые темы: " + wrongTags.join(", ") : "") : "урок § " + s.label + " усвоен, повторять не нужно",
      auto: !!auto
    };
    const j = U.journal();
    if (s.mode === "exam" && L) {                                  // экзамен: в журнале одна запись — лучшая из двух попыток
      const i = j.findIndex(e => e.key === entry.key && String(e.para) === String(entry.para) && e.mode === entry.mode);
      if (i < 0) j.unshift(entry); else if (entry.pct > j[i].pct) j.splice(i, 1, entry);
    } else j.unshift(entry);                                       // разминка и зачёт: каждая попытка — отдельная запись
    U.store.set(U.JOURNAL, j);
    if (L) {
      const pr = prBefore, ids = new Set((pr.correct || {})[L.id] || []);
      s.tasks.forEach((t, i) => { if (res[i].ok && t.id) ids.add(t.id); });
      pr.correct = pr.correct || {}; pr.correct[L.id] = [...ids];
      if (s.mode === "exam") { pr.attempts = pr.attempts || {}; pr.attempts[L.id + ":exam"] = attemptsOf(pr, L.id, "exam") + 1; }
      U.saveProgress(pr);
      entry.fresh = openBadges(L, pr).filter(x => !hadBefore.includes(x));
    }
    s.tasks.forEach((t, i) => {
      t.el.classList.add(res[i].ok ? "good" : "poor");
      const f = t.el.querySelector(".fb");
      if (f) { f.hidden = false; f.textContent = (res[i].ok ? "Верно. " : "Неверно. Правильный ответ: " + res[i].right + ". ") + t.explain; }
      t.el.querySelectorAll("button,select,input").forEach(x => { x.disabled = true; });
    });
    const best = U.best(s.key, s.label, s.mode), used = L ? attemptsOf(U.progress(), L.id, "exam") : 0;
    const out = document.getElementById("testout");
    out.innerHTML = '<section class="card result g-' + g + '"><p class="k">Результат</p><p class="score">' + pts + " из " + max + " · " + pcts + " % · оценка «" + g + "»</p>" +
      (auto ? '<p class="warn">Время вышло — работа проверена автоматически.</p>' : "") +
      (s.mode === "exam" && L ? "<p class=\"note\">В журнал идёт лучшая попытка: " + best + " %.</p>" : "") +
      (s.mode === "exam" ? '<p class="note">Попыток экзамена использовано: ' + used + " из 2." + (used >= 2 ? " Новые попытки не даются." : "") + "</p>" : "") +
      (entry.fresh && entry.fresh.length ? '<p class="ok">Получен бейдж: ' + U.esc(entry.fresh.join(", ")) + "</p>" : "") + "</section>";
    const wrong = s.tasks.filter((t, i) => !res[i].ok);
    const review = U.el("section", "card review" + (wrong.length ? " wrong" : ""));   // красная рамка — только когда есть что разбирать
    review.innerHTML = '<p class="k">' + (g === "2" ? "Разбор ошибок обязателен" : "Разбор ошибок") + "</p>" +
      (wrong.length ? "<ol>" + wrong.map(t => "<li><b>" + U.esc(t.q) + "</b> " + (t.tag ? '<span class="tag">' + U.esc(t.tag) + "</span>" : "") + "<br>Твой ответ: " + U.esc(res[s.tasks.indexOf(t)].given) +
        "<br>Правильный ответ: " + U.esc(res[s.tasks.indexOf(t)].right) + (t.explain ? "<br>" + U.esc(t.explain) : "") + "</li>").join("") + "</ol>" : "<p>Ошибок нет.</p>") +
      (g === "2" ? '<p class="warn">Оценка «2»: разбери ошибки, повтори урок и пройди тест ещё раз.</p>' : "");
    out.appendChild(review);
    const nav = U.el("nav", "pager");
    const again = s.mode !== "exam" || used < 2;
    nav.innerHTML = (again ? '<button type="button" class="btn" id="again">' + (s.mode === "exam" ? "Вторая попытка" : "Пройти ещё раз") + "</button> " : "") +
      '<a class="btn ghost" href="' + U.href(s.key, s.label) + '">Повторить урок</a> <a class="ghost2" href="#/journal">В журнал</a>';
    out.appendChild(nav);
    const ag = document.getElementById("again"); if (ag) ag.onclick = () => open(s.m, s.mode);
    const bar = document.getElementById("testbar"); if (bar) bar.hidden = true;
    review.scrollIntoView({ block: "start" });
  }

  function message(m, mode, text) {
    const A = app(); A.innerHTML = "";
    A.appendChild(U.el("h1", "", U.esc(NAME[mode]) + " · § " + U.esc(m.label)));
    A.appendChild(U.el("section", "card empty", "<p>" + U.esc(text) + "</p>"));
    A.appendChild(U.el("nav", "pager", '<a class="btn ghost" href="' + U.href(m.key, m.label) + '">к уроку</a> <a class="ghost2" href="#/journal">в журнал</a>'));
  }
  function locked(m) {
    const best = U.best(m.key, m.label, "exam");
    message(m, "exam", "Обе попытки использованы. " + (best == null ? "Сохранённой оценки нет: запись журнала была удалена." : "Лучший результат: " + best + " % · оценка «" + U.grade(best) + "».") +
      " Новые попытки не даются: в журнал идёт только лучшая из двух.");
  }

  /* ---------- журнал ---------- */
  function renderJournal() {
    const A = app(), j = U.journal();
    A.innerHTML = "";
    A.appendChild(U.el("h1", "", "Журнал ученика"));
    A.appendChild(U.el("p", "note", "Записи появляются сами после каждого теста и хранятся только в этом браузере. Слабые темы — верные ответы меньше 70 %, по ним журнал сам советует, какой урок повторить."));
    if (!j.length) A.appendChild(U.el("section", "card empty", "<p>Журнал пуст: пройди разминку, зачёт или экзамен — запись появится сама.</p>"));
    else {
      const avg = Math.round(j.reduce((a, e) => a + e.pct, 0) / j.length), weakN = j.filter(e => (e.weak || []).length).length;
      A.appendChild(U.el("section", "card", "<p>Записей: <b>" + j.length + "</b> · средний результат: <b>" + avg + " %</b> · со слабыми темами: <b>" + weakN + "</b></p>"));
      const ul = U.el("ul", "journal");
      j.forEach(e => {
        const li = document.createElement("li"); li.className = "j-entry g-" + U.esc(e.grade || "");
        const known = e.key && e.para != null, lesson = known ? U.href(e.key, e.para) : "#";
        const lid = known && U.lesson(e.key, e.para) ? U.lesson(e.key, e.para).id : "";
        const can = known && (e.mode !== "exam" || attemptsOf(U.progress(), lid, "exam") < 2);
        li.innerHTML = "<b>" + U.esc(e.date) + "</b> · " + U.esc(e.tema) + " · <b>" + Number(e.pct) + " %</b>" + (e.grade ? " · оценка «" + U.esc(e.grade) + "»" : "") +
          (e.points != null ? " · " + e.points + " из " + e.max : "") + (e.seconds ? " · " + hours(e.seconds) : "") + (e.auto ? " · время вышло" : "") + "<br>" +
          "Слабые темы: " + (e.weak && e.weak.length ? U.esc(e.weak.join(", ")) : "нет") + "<br><span class=\"rec\">" + (e.rec ? "Совет: " + U.esc(e.rec) : "") + "</span>" +
          (known ? " · <a href=\"" + lesson + "\">открыть урок</a>" + (can ? " · <a href=\"" + lesson + "/" + U.esc(e.mode) + "\">пройти ещё раз</a>" : "") : "");
        ul.appendChild(li);
      });
      A.appendChild(ul);
      const clr = U.el("button", "btn ghost", "Сбросить все локальные результаты"); clr.type = "button";
      clr.onclick = () => {
        if (!confirm("Удалить в этом браузере журнал, попытки экзаменов и бейджи? Отменить будет нельзя.")) return;
        try { localStorage.removeItem(U.JOURNAL); localStorage.removeItem(U.PROGRESS); } catch (e) { /* хранилище недоступно — стирать нечего */ }
        renderJournal();
      };
      A.appendChild(clr);
    }
    const back = U.el("nav", "pager", '<a class="btn ghost" href="#/' + (U.__lastKey || "5") + '">← к оглавлению</a>');
    A.appendChild(back);
    window.scrollTo(0, 0);
  }

  /* ушли с недоделанного теста (сменился маршрут): таймер останавливается, попытка не сохраняется и не сгорает */
  function leave() { if (S && S.timer) clearInterval(S.timer); S = null; }
  return { open, avail, renderJournal, leave };
})();
