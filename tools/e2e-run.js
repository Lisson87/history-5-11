"use strict";
/* e2e-run.js — запускает сквозной тест tools/e2e.js в настоящем Chrome без окна, открыв сайт с диска (file://) —
   так его открывают двойным кликом по index.html. Без зависимостей: Chrome и встроенные в Node fetch и WebSocket.
     node tools/e2e-run.js                    полный прогон: 388 адресов настоящими переходами + все сценарии
     node tools/e2e-run.js --quick            без перебора адресов — быстрая проверка после правок
     node tools/e2e-run.js --shots=папка      после теста снять ключевые экраны (PNG) в папку
     node tools/e2e-run.js --chrome="путь"    если Chrome лежит не в стандартном месте
   На сайт ничего не пишет: tools/ на сайт не попадает. Временный профиль Chrome создаётся в %TEMP% и удаляется.
   Chrome душит машинную серию same-document переходов (предохранитель от зацикленной навигации: после ~200 быстрых
   смен адреса подряд перестаёт принимать новые до перезагрузки страницы). Тест гоняет адреса именно машиной, поэтому
   для теста предохранитель отключается штатным выключателем --disable-pushstate-throttle. Человеческому темпу он
   не мешает — см. отчёт о проверке. */
const { spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("node:url");

const CHROME = [
  process.env.PROGRAMFILES && path.join(process.env.PROGRAMFILES, "Google", "Chrome", "Application", "chrome.exe"),
  process.env["PROGRAMFILES(X86)"] && path.join(process.env["PROGRAMFILES(X86)"], "Google", "Chrome", "Application", "chrome.exe"),
  process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA, "Google", "Chrome", "Application", "chrome.exe"),
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].filter(Boolean);
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* Выполняется ВНУТРИ страницы: проходит один уровень теста, отвечая по банку урока (то же правило, что в e2e.js). */
function pagePass(spec) {
  const H = window.__H;
  const q = (s, r) => Array.from((r || document).querySelectorAll(s));
  const text = el => ((el && el.textContent) || "").trim();
  const plain = btn => text(btn).replace(/^\d+\)\s*/, "");
  const tick = ms => new Promise(r => setTimeout(r, ms || 5));
  return (async () => {
    const target = "#/" + spec.key + "/" + spec.para + "/" + spec.mode;
    if (location.hash === target) { const again = document.getElementById("again"); if (again) again.click(); else window.__A.app.route(); }
    else { const fired = new Promise(r => window.addEventListener("hashchange", r, { once: true })); location.hash = target; await fired; }
    await tick(20);
    for (const card of q("#testbox .card.q")) {
      const c = card.querySelector(".qq").cloneNode(true); c.querySelectorAll("b,.tag").forEach(x => x.remove());
      const b = H.lessons[spec.lid].bank.find(x => x.q === c.textContent.trim());
      const want = spec.plan === "wrong" ? "wrong" : (spec.wrongOpen && b.kind === "open" && b.keys[0] === "3000") ? "3" : "right";
      if (b.kind === "choice") { const right = b.options[b.correct]; q("button.option", card).find(x => text(x) === (want === "right" ? right : b.options[(b.correct + 1) % b.options.length])).click(); }
      else if (b.kind === "match") q("select.msel", card).forEach((sel, li) => { const t = b.right[want === "right" ? b.pairs[li] : (b.pairs[li] + 1) % b.right.length]; sel.value = q("option", sel).find(o => text(o) === t).value; });
      else if (b.kind === "open") card.querySelector("input.open").value = want === "right" ? b.keys[0] : "3";
      else (want === "right" ? b.answer : b.answer.slice().reverse()).forEach(i => q("button.option", card).find(x => plain(x) === b.items[i]).click());
      await tick();
    }
    await tick(40);
    const fin = document.getElementById("finish"); if (fin && !fin.disabled) fin.click();
    await tick(80);
    return text(document.querySelector("#testout .score")) || "нет результата";
  })();
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (name, fb) => { const a = args.find(x => x.startsWith("--" + name + "=")); return a ? a.slice(name.length + 3) : fb; };
  const quick = args.includes("--quick");
  const shots = opt("shots", "");
  const chrome = opt("chrome", "") || CHROME.find(p => fs.existsSync(p));
  if (!chrome) throw new Error("Chrome не найден: укажи --chrome=\"путь к chrome.exe\"");
  const port = 9400 + Math.floor(Math.random() * 400);
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "history-app-e2e-"));
  const url = pathToFileURL(path.resolve(__dirname, "..", "index.html")).href;
  const proc = spawn(chrome, ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    "--disable-pushstate-throttle", "--remote-debugging-port=" + port, "--user-data-dir=" + profile, "about:blank"], { stdio: "ignore" });
  let ws = null, failed = 1;
  try {
    let target = null;
    for (let i = 0; i < 120 && !target; i++) {
      await sleep(150);
      try { const list = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json(); target = list.find(t => t.type === "page"); } catch (e) { /* Chrome ещё поднимается */ }
    }
    if (!target) throw new Error("Chrome не открыл отладочный порт " + port);
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); });
    let seq = 0; const pending = new Map();
    ws.addEventListener("message", ev => {
      const m = JSON.parse(ev.data), p = pending.get(m.id);
      if (!p) return; pending.delete(m.id);
      if (m.error) p.rej(new Error(m.error.message)); else p.res(m.result);
    });
    const send = (method, params, timeout) => new Promise((res, rej) => {
      const id = ++seq, t = timeout ? setTimeout(() => { pending.delete(id); rej(new Error(method + ": нет ответа за " + timeout + " мс")); }, timeout) : null;
      pending.set(id, { res: v => { clearTimeout(t); res(v); }, rej: e => { clearTimeout(t); rej(e); } });
      ws.send(JSON.stringify({ id, method, params: params || {} }));
    });
    const evaluate = async (expression, timeout) => {
      const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true }, timeout || 15000);
      if (r.exceptionDetails) throw new Error("ошибка в странице: " + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text));
      return r.result.value;
    };
    const viewport = (width, height, mobile) => send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: !!mobile });
    await send("Page.enable");
    await viewport(1100, 900);
    await send("Page.navigate", { url: url + "#/5" });
    let ready = false;
    for (let i = 0; i < 100 && !ready; i++) { ready = await evaluate("!!(window.__A && window.__A.test && window.__A.test.leave && document.querySelector('#app a.para'))"); if (!ready) await sleep(100); }
    if (!ready) throw new Error("сайт не открылся с диска: " + url);

    /* --- сквозной тест --- */
    const R = await evaluate("(" + require("./e2e.js").toString() + ")(" + JSON.stringify({ quick, real: true }) + ")", 240000);
    const bad = R.filter(x => !x.ok);
    R.forEach(x => console.log((x.ok ? "PASS  " : "FAIL  ") + x.name + (x.info ? "  —  " + x.info : "")));
    console.log("\nИТОГО (" + (quick ? "быстрый прогон" : "полный прогон") + ", Chrome, file://): PASS " + (R.length - bad.length) + " / FAIL " + bad.length);
    failed = bad.length ? 1 : 0;

    /* --- ключевые экраны --- */
    if (shots) {
      const dir = path.resolve(shots); fs.mkdirSync(dir, { recursive: true });
      const goHash = hash => evaluate("(async () => { if (location.hash !== " + JSON.stringify(hash) + ") { const f = new Promise(r => window.addEventListener('hashchange', r, { once: true })); location.hash = " + JSON.stringify(hash) + "; await f; } return location.hash; })()");
      const click = sel => evaluate("(() => { const e = document.querySelector(" + JSON.stringify(sel) + "); if (e) e.click(); return !!e; })()");
      const save = async file => { const s = await send("Page.captureScreenshot", { format: "png" }, 15000); fs.writeFileSync(path.join(dir, file), Buffer.from(s.data, "base64")); console.log("экран: " + file); };
      /* верх страницы: весь документ, если он короче limit, иначе первые limit пикселей */
      const shot = async (file, mobile, limit) => {
        const width = mobile ? 390 : 1100;
        await viewport(width, 900, mobile);
        await evaluate("window.scrollTo(0, 0)"); await sleep(120);
        const m = await send("Page.getLayoutMetrics", null, 10000), full = Math.ceil((m.cssContentSize || m.contentSize).height);
        await viewport(width, Math.max(400, Math.min(limit || 2400, full)), mobile);
        await sleep(220); await save(file);
      };
      /* экран 900 пикселей с блоком sel наверху */
      const shotAt = async (file, sel, mobile) => {
        await viewport(mobile ? 390 : 1100, 900, mobile);
        await evaluate("(() => { const e = document.querySelector(" + JSON.stringify(sel) + "); if (e) window.scrollTo(0, Math.max(0, e.getBoundingClientRect().top + window.scrollY - 12)); })()");
        await sleep(260); await save(file);
      };
      const pass = spec => evaluate("(" + pagePass.toString() + ")(" + JSON.stringify(spec) + ")", 30000);
      const P = { key: "5", para: "6", lid: "5v-06" };
      await goHash("#/5"); await shot("01-toc-5.png", false, 2600);
      await click("#only-material"); await shot("02-toc-5-only-material.png", false, 1400); await click("#only-material");
      await goHash("#/5/6"); await shot("03-lesson-top.png", false, 2300);
      await shotAt("04-lesson-map.png", "#lesson-body .sec[data-stop]");
      await shotAt("05-lesson-branch.png", ".sec.k-branch");
      await shotAt("06-lesson-blocks.png", ".card.anchors");
      await goHash("#/5/36"); await shot("07-row.png", false, 2400);
      await shotAt("08-row-express.png", ".card.express");
      await goHash("#/5/1"); await shot("09-no-text.png", false, 1000);
      await goHash("#/5/6/zachot"); await shot("10-zachot.png", false, 2400);
      await goHash("#/5/6/warmup");
      await click("#testbox .card.q button.option"); await sleep(900); await shot("11-warmup-first-answer.png", false, 1300);
      await pass(Object.assign({ mode: "warmup" }, P)); await shotAt("12-warmup-result.png", "#testout");
      await pass(Object.assign({ mode: "zachot", wrongOpen: true }, P)); await shotAt("13-zachot-result.png", "#testout");
      await pass(Object.assign({ mode: "exam" }, P)); await shotAt("14-exam-result.png", "#testout");
      await pass(Object.assign({ mode: "exam", plan: "wrong" }, P));
      await goHash("#/5/6/exam"); await shot("15-exam-locked.png", false, 900);
      await goHash("#/5/6"); await shotAt("16-lesson-badges.png", "#badges");
      await goHash("#/journal"); await shot("17-journal.png", false, 2000);
      await goHash("#/11/1"); await shotAt("18-debate.png", ".widget.debate");
      await goHash("#/7"); await shot("19-toc-7.png", false, 2000);
      await goHash("#/5/6"); await shot("20-mobile-lesson.png", true, 2600);
      await goHash("#/5"); await shot("21-mobile-toc.png", true, 2200);
      await evaluate("localStorage.removeItem('history-journal'); localStorage.removeItem('history-progress')");
    }
    await send("Browser.close", null, 5000).catch(() => {});
  } finally {
    try { ws && ws.close(); } catch (e) { /* соединение уже закрыто */ }
    for (let i = 0; i < 20 && proc.exitCode === null; i++) await sleep(150);
    if (proc.exitCode === null) proc.kill();
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* профиль ещё занят — останется в %TEMP% */ }
  }
  return failed;
}

main().then(code => { process.exitCode = code; }, e => { console.error("АВАРИЯ запуска: " + (e && e.message || e)); process.exitCode = 1; });
