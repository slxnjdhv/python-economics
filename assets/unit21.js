/* Unit 2.1 interactive widgets */
(function () {
  "use strict";
  const P = window.PyMini;
  const V = P.V;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = P.esc;
  const SVGNS = "http://www.w3.org/2000/svg";
  const tchip = (val) => `<span class="tchip t-${val.t}">${val.t === "type" ? "type" : val.t}</span>`;
  const boolHtml = (b) => `<span class="v-${b ? "True" : "False"}">${b ? "True" : "False"}</span>`;
  const shake = (el) => { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); };
  const fmtNum = (x, d = 0) => x.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  function svgEl(tag, attrs, parent) {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function verdict(el, kind, html) { el.innerHTML = `<div class="verdict ${kind}">${html}</div>`; }
  function errHtml(e) {
    if (e instanceof P.PyError) return `<b>${e.pytype}</b>: ${esc(e.message)}`;
    return esc(String(e.message || e));
  }

  /* ================= page chrome ================= */
  function chrome() {
    const root = document.documentElement;
    if (localStorage.getItem("projector") === "1") root.classList.add("projector");
    $("#projector").addEventListener("click", () => {
      root.classList.toggle("projector");
      localStorage.setItem("projector", root.classList.contains("projector") ? "1" : "0");
    });
    const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.05 });
    $$(".reveal").forEach((el) => io.observe(el));
    const links = $$("#toc a");
    const secs = links.map((a) => $(a.getAttribute("href")));
    const bar = $("#progress");
    const onScroll = () => {
      const h = document.documentElement;
      bar.style.width = (100 * h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)) + "%";
      let cur = 0;
      secs.forEach((s, i) => { if (s && s.getBoundingClientRect().top < 140) cur = i; });
      links.forEach((a, i) => a.classList.toggle("active", i === cur));
    };
    document.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  /* ================= 1. memory boxes ================= */
  function memory() {
    const story = [
      ["price = 250", "Python creates a box labelled <b>price</b> and puts the whole number 250 in it. Its type is <b>int</b>."],
      ["quantity = 40", "A second, separate box. Every variable has its own name and value."],
      ["revenue = price * quantity", "Python works out the <b>right side first</b>: 250 × 40 = 10000. Then it stores the result in a new box, <b>revenue</b>."],
      ["price = 300", "Assigning again <b>replaces</b> the value in the price box. Look: <b>revenue did not change</b>. It holds the number 10000, not a formula. Python is not Excel!"],
      ["quantity = quantity + 10", "Right side first: the old quantity (40) + 10 = 50. Then 50 is stored back in quantity. That is why <code>x = x + 1</code> makes sense in Python."],
      ["tax_rate = 0.17", "A number with a decimal point is a <b>float</b>."],
      ['country = "Pakistan"', "Text inside quotes is a <b>string</b> (str)."],
      ["in_recession = revenue < 5000", "A comparison produces a <b>Boolean</b>: is 10000 &lt; 5000? No, so the value is False."],
    ];
    let k = 0;
    let env = {};
    const codeEl = $("#mem-code"), note = $("#mem-note"), boxes = $("#mem-boxes"), msg = $("#mem-msg");
    function drawCode() {
      codeEl.innerHTML = story.map(([c], i) => {
        const cls = i < k - 1 ? "done" : i === k - 1 ? "cur" : "";
        return `<div class="${cls}">${i === k - 1 ? "▶ " : "&nbsp;&nbsp;"}${P.highlight(c)}</div>`;
      }).join("");
    }
    function drawBoxes(changed, isNew) {
      boxes.innerHTML = "";
      Object.keys(env).forEach((name) => {
        const val = env[name];
        const b = document.createElement("div");
        b.className = "mbox";
        if (name === changed && !isNew) b.classList.add("flash");
        if (name !== changed) b.style.animation = "none";
        b.innerHTML = `<span class="name">${esc(name)}</span><div class="val">${esc(P.repr(val))}</div><div class="ty">${tchip(val)}</div>`;
        boxes.appendChild(b);
      });
    }
    function replay(n) {
      env = {};
      let last = null;
      for (let i = 0; i < n; i++) last = P.runStatement(story[i][0], env);
      return last;
    }
    function go(n) {
      k = Math.max(0, Math.min(story.length, n));
      const r = replay(k);
      drawCode();
      drawBoxes(r && r.name, r && !r.existed);
      note.innerHTML = k === 0 ? "Press <b>Next line</b> to begin." : story[k - 1][1];
      $("#mem-back").disabled = k === 0;
      $("#mem-next").disabled = k === story.length;
      msg.innerHTML = "";
    }
    $("#mem-next").addEventListener("click", () => go(k + 1));
    $("#mem-back").addEventListener("click", () => go(k - 1));
    $("#mem-reset").addEventListener("click", () => go(0));
    const run = () => {
      const line = $("#mem-input").value;
      if (!line.trim()) return;
      try {
        const r = P.runStatement(line, env);
        if (r.kind === "assign") {
          drawBoxes(r.name, !r.existed);
          verdict(msg, "ok", r.existed ? `Updated <code>${esc(r.name)}</code> → ${esc(P.repr(r.val))}` : `Created <code>${esc(r.name)}</code> = ${esc(P.repr(r.val))} ${tchip(r.val)}`);
        } else if (r.kind === "print") verdict(msg, "info", `Output: <span class="mono">${esc(r.text)}</span>`);
        else if (r.kind === "expr") verdict(msg, "info", `Value: <span class="mono">${esc(P.repr(r.val))}</span> ${tchip(r.val)} <small>(not stored — use <code>name = …</code> to keep it)</small>`);
        $("#mem-input").select();
      } catch (e) {
        verdict(msg, "no", errHtml(e)); shake(msg);
      }
    };
    $("#mem-run").addEventListener("click", run);
    $("#mem-input").addEventListener("keydown", (e) => { if (e.key === "Enter") run(); });
    go(0);
  }

  /* ================= 1b. name checker ================= */
  function names() {
    const KW = "False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield".split(" ");
    const BUILTIN = "print input int float str bool list tuple set dict sum min max len type round abs sorted range id".split(" ");
    const inp = $("#name-input"), out = $("#name-verdict");
    function check() {
      const n = inp.value;
      if (!n) return verdict(out, "info", "Type a name…");
      if (/\s/.test(n.trim()) || /\s/.test(n)) return verdict(out, "no", `✗ Spaces are not allowed. Join words with an underscore: <code>${esc(n.trim().replace(/\s+/g, "_"))}</code>`);
      if (/^\d/.test(n)) return verdict(out, "no", "✗ A name cannot start with a digit. Try <code>" + esc(n.replace(/^(\d+)(.*)$/, "$2_$1").replace(/^_/, "")) + "</code>");
      const bad = n.match(/[^A-Za-z0-9_]/);
      if (bad) {
        const why = bad[0] === "-" ? " Python would read <code>" + esc(n) + "</code> as a subtraction." : bad[0] === "%" ? " % is the remainder operator." : "";
        return verdict(out, "no", `✗ The character <code>${esc(bad[0])}</code> is not allowed.${why}`);
      }
      if (KW.includes(n)) return verdict(out, "no", `✗ <code>${n}</code> is a Python keyword. Choose another word, e.g. <code>${n.toLowerCase()}_name</code>.`);
      if (BUILTIN.includes(n)) return verdict(out, "info", `⚠ Allowed, but it hides Python's built-in <code>${n}()</code> function. Avoid it: try <code>total_${n}</code> or <code>my_${n}</code>.`);
      if (/^[A-Z0-9_]+$/.test(n) && /[A-Z]/.test(n)) return verdict(out, "ok", "✓ Valid. ALL_CAPS is the convention for <b>constants</b>, e.g. <code>TAX_RATE = 0.17</code>.");
      if (/[A-Z]/.test(n)) return verdict(out, "info", `✓ Valid, but Python style prefers lowercase snake_case: <code>${esc(n.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase())}</code>. Remember names are case-sensitive.`);
      if (n.length === 1) return verdict(out, "info", "✓ Valid, but a descriptive name such as <code>price</code> or <code>rate</code> is clearer.");
      return verdict(out, "ok", "✓ Valid and good style.");
    }
    inp.addEventListener("input", check);
    check();
  }

  /* ================= 2. type sorter ================= */
  function sorter() {
    const items = [
      ["2024", "int", "A whole number with no decimal point."],
      ["3.75", "float", "It has a decimal point."],
      ['"Lahore"', "str", "Text inside quotes."],
      ["True", "bool", "True and False (capital first letter) are Booleans."],
      ['"100"', "str", "The quotes make it text, even though it looks like a number."],
      ["None", "NoneType", "None means 'no value'."],
      ["0.05", "float", "An interest rate of 5% written as a decimal is a float."],
      ["7.0", "float", "The decimal point makes it a float, even though the value is whole."],
      ["1_500_000", "int", "Underscores just make big whole numbers readable."],
      ['"True"', "str", "In quotes it is the text T-r-u-e, not the Boolean."],
      ["-3", "int", "Negative whole numbers are ints too."],
      ["1.2e6", "float", "Scientific notation (1.2 × 10⁶) always gives a float."],
      ["False", "bool", "A Boolean."],
      ["'PKR'", "str", "Single quotes work just like double quotes."],
    ];
    const bins = [["int", "whole number"], ["float", "decimal"], ["str", "text"], ["bool", "True/False"], ["NoneType", "no value"]];
    const binsEl = $("#sort-bins"), valEl = $("#sort-val"), msg = $("#sort-msg"), scoreEl = $("#sort-score");
    let i = 0, score = 0, missed = false;
    binsEl.innerHTML = bins.map(([t, d]) => `<div class="bin b-${t}" data-t="${t}" role="button" tabindex="0"><div class="bname">${t}</div><div class="bdesc">${d}</div><div class="items"></div></div>`).join("");
    function show() {
      if (i >= items.length) {
        valEl.textContent = "🎉 Done";
        verdict(msg, "ok", `Finished! ${score} of ${items.length} right on the first try.`);
      } else valEl.textContent = items[i][0];
      valEl.classList.remove("fly");
      scoreEl.textContent = `Score: ${score} / ${items.length}`;
    }
    function pick(t, binEl) {
      if (i >= items.length) return;
      const [src, ans, why] = items[i];
      if (t === ans) {
        if (!missed) score++;
        missed = false;
        valEl.classList.add("fly");
        verdict(msg, "ok", `✓ <code>${esc(src)}</code> is <b>${ans}</b>. ${why}`);
        setTimeout(() => {
          const s = document.createElement("span"); s.textContent = src; binEl.querySelector(".items").appendChild(s);
          i++; show();
        }, 320);
      } else {
        missed = true; shake(valEl);
        verdict(msg, "no", `✗ Not <b>${t}</b>. Look again: does it have quotes? a decimal point?`);
      }
    }
    $$(".bin", binsEl).forEach((b) => {
      b.addEventListener("click", () => pick(b.dataset.t, b));
      b.addEventListener("keydown", (e) => { if (e.key === "Enter") pick(b.dataset.t, b); });
    });
    $("#sort-restart").addEventListener("click", () => { i = 0; score = 0; missed = false; $$(".bin .items", binsEl).forEach((x) => (x.innerHTML = "")); msg.innerHTML = ""; show(); });
    show();
  }

  /* ================= 2b. conversion explorer ================= */
  function convert() {
    const fn = $("#conv-fn"), val = $("#conv-val"), out = $("#conv-out");
    const presets = [["int", '"45"'], ["int", "9.8"], ["int", '"9.8"'], ["float", '"3.5"'], ["float", '"abc"'], ["str", "2024"], ["bool", "0"], ["bool", '""'], ["bool", '"False"'], ["int", "True"], ["type", '"100"']];
    $("#conv-presets").innerHTML = presets.map(([f, v], j) => `<button class="btn small mono" data-j="${j}">${f}(${esc(v)})</button>`).join("");
    $$("#conv-presets button").forEach((b) => b.addEventListener("click", () => { const [f, v] = presets[+b.dataset.j]; fn.value = f; val.value = v; run(); }));
    function run() {
      const src = `${fn.value}(${val.value})`;
      try {
        const r = P.evaluate(P.parse(src), {});
        let note = "";
        if (fn.value === "int" && /^\s*-?\d+\.\d+\s*$/.test(val.value)) note = " — int() <b>cuts off</b> the decimal part; it does not round.";
        if (fn.value === "bool") note = " — only <code>0</code>, <code>0.0</code>, empty text <code>\"\"</code> and <code>None</code> are False. Any non-empty text is True, even \"False\"!";
        out.innerHTML = `<span class="mono">${esc(src)}</span> → <b class="mono">${esc(P.repr(r))}</b> ${tchip(r)}<span style="font-family:var(--font);font-size:.88rem">${note}</span>`;
      } catch (e) {
        out.innerHTML = `<span class="mono">${esc(src)}</span> → <span style="color:var(--bad)">${errHtml(e)}</span>`;
        shake(out);
      }
    }
    fn.addEventListener("change", run); val.addEventListener("input", run);
    run();
  }

  /* ================= 3. arithmetic table ================= */
  function arith() {
    const ops = [["+", "addition"], ["-", "subtraction"], ["*", "multiplication"], ["/", "division — always gives a float"], ["//", "floor division — whole number of times b fits in a (e.g. whole weeks)"], ["%", "modulus — the remainder (e.g. days left over)"], ["**", "power: a to the power b"]];
    const tbl = $("#ar-table");
    function run() {
      let a, b;
      try { a = P.evaluate(P.parse($("#ar-a").value), {}); b = P.evaluate(P.parse($("#ar-b").value), {}); }
      catch (e) { tbl.innerHTML = `<tr><td>${errHtml(e)}</td></tr>`; return; }
      tbl.innerHTML = `<tr><th>Code</th><th>Result</th><th>Type</th><th>Meaning</th></tr>` + ops.map(([op, m]) => {
        let r, t;
        try { const v = P.evaluate({ k: "bin", op, l: { k: "lit", val: a }, r: { k: "lit", val: b } }); r = esc(P.repr(v)); if (r.length > 40) r = r.slice(0, 40) + "…"; t = tchip(v); }
        catch (e) { r = `<span style="color:var(--bad)">${errHtml(e)}</span>`; t = ""; }
        return `<tr><td class="mono">${esc(P.repr(a))} ${esc(op)} ${esc(P.repr(b))}</td><td class="mono"><b>${r}</b></td><td>${t}</td><td>${m}</td></tr>`;
      }).join("");
    }
    $("#ar-a").addEventListener("input", run); $("#ar-b").addEventListener("input", run);
    run();
  }

  /* ================= 3b. step-by-step evaluator ================= */
  function stepper() {
    const env = { gdp_2023: V.float(340.6), gdp_2024: V.float(374.9), principal: V.int(1000), rate: V.float(0.1), years: V.int(3), growth: V.float(-0.5), unemployment: V.float(9.2), inflation: V.float(12.6) };
    const presets = ["2 + 3 * 4", "(2 + 3) * 4", "(gdp_2024 - gdp_2023) / gdp_2023 * 100", "principal * (1 + rate) ** years", "-2 ** 2", "2 ** 3 ** 2", "17 // 5 + 17 % 5", "growth < 0 and unemployment > 8", "inflation > 20 or growth < -3", "not 5 > 3 or 2 == 2"];
    $("#st-presets").innerHTML = presets.map((p, j) => `<button class="btn small mono" data-j="${j}">${esc(p)}</button>`).join("");
    $("#st-vars").innerHTML = "Variables available: " + Object.keys(env).map((k) => `${k} = ${esc(P.repr(env[k]))}`).join(" · ");
    const exprEl = $("#st-expr"), list = $("#st-list");
    let data = null, i = 0, timer = null;
    function load(src) {
      stop();
      $("#st-input").value = src;
      try {
        data = P.steps(src, env);
        i = 0;
        list.innerHTML = "";
        exprEl.innerHTML = data.steps.length ? data.steps[0].before : esc(P.repr(data.result));
        $("#st-step").disabled = !data.steps.length;
      } catch (e) {
        data = null; exprEl.innerHTML = `<span style="color:var(--bad);font-size:1rem">${errHtml(e)}</span>`; $("#st-step").disabled = true;
      }
    }
    function step() {
      if (!data || i >= data.steps.length) return false;
      const s = data.steps[i];
      exprEl.innerHTML = s.after;
      $$("li", list).forEach((li) => li.classList.remove("now"));
      const li = document.createElement("li"); li.className = "now"; li.innerHTML = s.explain; list.appendChild(li);
      i++;
      if (i < data.steps.length) {
        const nxt = data.steps[i].before;
        setTimeout(() => { if (data && data.steps[i] && data.steps[i].before === nxt) exprEl.innerHTML = nxt; }, 750);
      } else {
        exprEl.innerHTML = s.after + `<div style="font-size:.9rem;margin-top:.4rem">Final value ${tchip(data.result)}</div>`;
        $("#st-step").disabled = true;
      }
      return true;
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    $$("#st-presets button").forEach((b) => b.addEventListener("click", () => load(presets[+b.dataset.j])));
    $("#st-load").addEventListener("click", () => load($("#st-input").value));
    $("#st-input").addEventListener("keydown", (e) => { if (e.key === "Enter") load($("#st-input").value); });
    $("#st-step").addEventListener("click", () => { stop(); step(); });
    $("#st-reset").addEventListener("click", () => load($("#st-input").value));
    $("#st-play").addEventListener("click", () => {
      load($("#st-input").value);
      timer = setInterval(() => { if (!step()) stop(); }, 1500);
      setTimeout(() => step(), 400);
    });
    load(presets[2]);
  }

  /* ================= 3c. macro warning lights ================= */
  function macro() {
    const g = $("#mc-g"), u = $("#mc-u"), inf = $("#mc-i");
    const pill = (b) => `<span class="pill ${b ? "T" : "F"}">${b ? "True" : "False"}</span>`;
    function run() {
      const G = +g.value, U = +u.value, I = +inf.value;
      $("#mc-g-o").textContent = G.toFixed(1); $("#mc-u-o").textContent = U.toFixed(1); $("#mc-i-o").textContent = I.toFixed(1);
      const a = G < 0, b = U > 8, c = G < 1, d = I > 10, e = I > 20, f = G < -3;
      const rec = a && b, stag = c && d, pol = e || f;
      const line = (code, v) => `<div>${P.highlight(code)} <span class="tok-com">→</span> ${pill(v)}</div>`;
      $("#mc-board").innerHTML =
        `<div>${P.highlight(`growth = ${G.toFixed(1)}; unemployment = ${U.toFixed(1)}; inflation = ${I.toFixed(1)}`)}</div><div>&nbsp;</div>` +
        line("growth < 0", a) + line("unemployment > 8", b) + line("growth < 0 and unemployment > 8", rec) +
        line("growth < 1 and inflation > 10", stag) + line("inflation > 20 or growth < -3", pol) + line("not (growth < 0)", !a);
      $("#mc-l1").classList.toggle("on", rec); $("#mc-l2").classList.toggle("on", stag); $("#mc-l3").classList.toggle("on", pol);
    }
    [g, u, inf].forEach((x) => x.addEventListener("input", run));
    run();
  }

  /* ================= 3d. savings account ================= */
  function savings() {
    let env;
    const valEl = $("#sv-val"), log = $("#sv-log");
    function reset() {
      env = { savings: V.int(10000) };
      log.innerHTML = P.highlight("savings = 10000");
      draw(0);
    }
    function draw(dir) {
      valEl.textContent = P.repr(env.savings);
      $("#sv-type").className = "tchip t-" + env.savings.t; $("#sv-type").textContent = env.savings.t;
      valEl.classList.remove("up", "down"); void valEl.offsetWidth;
      if (dir) valEl.classList.add(dir > 0 ? "up" : "down");
    }
    $$("[data-sv]").forEach((b) => b.addEventListener("click", () => {
      const before = env.savings.v;
      const line = "savings " + b.dataset.sv;
      try {
        P.runStatement(line, env);
        const d = document.createElement("div");
        d.innerHTML = P.highlight(line) + ` <span class="tok-com"># → ${esc(P.repr(env.savings))}</span>`;
        log.appendChild(d); log.scrollTop = log.scrollHeight;
        draw(env.savings.v > before ? 1 : env.savings.v < before ? -1 : 0);
      } catch (e) { verdict(log, "no", errHtml(e)); }
    }));
    $("#sv-reset").addEventListener("click", reset);
    reset();
  }

  /* ================= 4. terminal ================= */
  function terminal() {
    const term = $("#term"), codeEl = $("#term-code"), bug = $("#term-bug");
    const good = `principal = float(input("Principal amount (Rs): "))
rate = float(input("Annual interest rate (%): "))
years = int(input("Number of years: "))

interest = principal * rate * years / 100
total = principal + interest

print(f"Simple interest: Rs {interest:,.2f}")
print(f"Total amount:    Rs {total:,.2f}")`;
    const bad = good.replace('float(input("Principal amount (Rs): "))', 'input("Principal amount (Rs): ")').replace('float(input("Annual interest rate (%): "))', 'input("Annual interest rate (%): ")');
    const drawCode = () => { codeEl.innerHTML = P.highlight(bug.checked ? bad : good); };
    bug.addEventListener("change", () => { drawCode(); term.innerHTML = ""; });
    drawCode();
    const prompts = [["principal", "Principal amount (Rs): ", "float"], ["rate", "Annual interest rate (%): ", "float"], ["years", "Number of years: ", "int"]];
    let running = false;
    function addText(t, cls) { const s = document.createElement("span"); if (cls) s.className = cls; s.textContent = t; term.appendChild(s); }
    function ask(prompt) {
      return new Promise((res) => {
        addText(prompt);
        const inp = document.createElement("input"); inp.setAttribute("aria-label", prompt);
        term.appendChild(inp); inp.focus();
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") { const v = inp.value; inp.remove(); addText(v + "\n"); res(v); }
        });
      });
    }
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    async function run() {
      if (running) return;
      running = true; term.innerHTML = "";
      addText("$ python interest.py\n", "info");
      const env = {};
      let lineNo = 0;
      try {
        for (const [name, prompt, conv] of prompts) {
          lineNo++;
          const text = await ask(prompt);
          const raw = V.str(text);
          const useConv = conv === "int" || !bug.checked;
          env[name] = useConv ? P.evaluate(P.parse(conv + "(x)"), { x: raw }) : raw;
        }
        await sleep(300);
        lineNo = 5;
        const interest = P.evaluate(P.parse("principal * rate * years / 100"), env);
        const total = P.evaluate(P.parse("principal + interest"), Object.assign({ interest }, env));
        addText("Simple interest: Rs " + P.formatSpec(interest, ",.2f") + "\n");
        await sleep(250);
        addText("Total amount:    Rs " + P.formatSpec(total, ",.2f") + "\n");
      } catch (e) {
        addText(`Traceback (most recent call last):\n  File "interest.py", line ${lineNo}, in <module>\n${e.pytype}: ${e.message}\n`, "err");
        if (e.pytype === "ValueError") addText("\n# The text you typed is not a number. Type digits only, e.g. 50000\n", "info");
        if (bug.checked && e.pytype === "TypeError") addText("\n# input() returned text, and Python cannot multiply text by text.\n# Fix: wrap input() in float().\n", "info");
      }
      running = false;
    }
    $("#term-run").addEventListener("click", run);
  }

  /* ================= 4b. format playground ================= */
  function fmt() {
    const presets = [["1234567.891", ",.2f"], ["3.14159", ".2f"], ["1500000", ","], ["0.0456", ".1%"], ["374.9", ">10.1f"], ["'GDP'", ">10"], ["'GDP'", "<10"], ["'GDP'", "*^11"], ["0.000123", ".2e"], ["42", "05d"]];
    $("#fmt-presets").innerHTML = presets.map(([v, s], j) => `<button class="btn small mono" data-j="${j}">{${esc(v)}:${esc(s)}}</button>`).join("");
    $$("#fmt-presets button").forEach((b) => b.addEventListener("click", () => { const [v, s] = presets[+b.dataset.j]; $("#fmt-val").value = v; $("#fmt-spec").value = s; run(); }));
    function explain(spec) {
      const m = spec.match(/^(?:(.)?([<>^]))?(0)?(\d+)?([,_])?(?:\.(\d+))?([fFe%dsg])?$/);
      if (!m) return "";
      const parts = [];
      if (m[2]) parts.push({ "<": "align left", ">": "align right", "^": "centre" }[m[2]] + (m[1] ? `, fill with "${m[1]}"` : ""));
      if (m[3]) parts.push("pad with zeros");
      if (m[4]) parts.push(`at least ${m[4]} characters wide`);
      if (m[5]) parts.push("thousands separator");
      if (m[6] !== undefined) parts.push(m[7] === "e" ? `${m[6]} digits after the point in the mantissa` : `${m[6]} decimal places`);
      if (m[7]) parts.push({ f: "fixed-point number", F: "fixed-point number", e: "scientific notation", "%": "percentage (×100, adds %)", d: "whole number", s: "string", g: "general format" }[m[7]]);
      return parts.length ? "Means: " + parts.join(" · ") : "Empty format: the value as print() shows it.";
    }
    function run() {
      const vs = $("#fmt-val").value, spec = $("#fmt-spec").value;
      $("#fmt-code").innerHTML = P.highlight(`value = ${vs}`) + "<br>" + `<span class="tok-fn">print</span>(f"{value:${esc(spec)}}")`;
      try {
        const v = P.evaluate(P.parse(vs), {});
        const s = P.formatSpec(v, spec);
        $("#fmt-out").innerHTML = esc(s).replace(/ /g, '<span class="sp">·</span>');
        $("#fmt-explain").textContent = explain(spec);
      } catch (e) {
        $("#fmt-out").innerHTML = `<span style="color:var(--bad);font-size:.9rem">${errHtml(e)}</span>`;
        $("#fmt-explain").textContent = "";
      }
    }
    $("#fmt-val").addEventListener("input", run); $("#fmt-spec").addEventListener("input", run);
    run();
  }

  /* ================= 5. list explorer ================= */
  function lists() {
    const svg = $("#ls-chart"), res = $("#ls-result"), stats = $("#ls-stats");
    const W = 760, H = 300, L = 30, R = 20, T = 30, B = 66;
    const init = [29.4, 28.3, 27.4, 31.4, 26.8, 24.0];
    let items, nextId, sel = new Set();
    const groups = new Map();
    const reprList = () => "[" + items.map((x) => P.repr(x.val)).join(", ") + "]";
    svgEl("line", { x1: L, x2: W - R, y1: H - B, y2: H - B, stroke: "#9aa3b2" }, svg);
    svgEl("text", { x: 4, y: H - B + 20, "font-size": 12, fill: "#1d4ed8" }, svg).textContent = "i";
    svgEl("text", { x: 2, y: H - B + 40, "font-size": 12, fill: "#c2410c" }, svg).textContent = "-i";
    const layer = svgEl("g", {}, svg);
    function reset() {
      items = init.map((v, j) => ({ id: j, val: V.float(v) })); nextId = init.length; sel = new Set();
      groups.forEach((g) => g.remove()); groups.clear();
      draw(); res.innerHTML = P.highlight("inflation = " + reprList()) + `  <span class="tok-com"># monthly CPI inflation, %</span>`;
    }
    function draw() {
      const n = items.length;
      const maxV = Math.max(35, ...items.map((x) => Number(x.val.v) || 0));
      const slot = (W - L - R) / Math.max(n, 1);
      const bw = Math.min(70, slot * 0.7);
      const seen = new Set();
      items.forEach((it, j) => {
        seen.add(it.id);
        let g = groups.get(it.id);
        const h = Math.max(2, ((Number(it.val.v) || 0) / maxV) * (H - T - B));
        if (!g) {
          g = svgEl("g", { class: "bar-g", style: "cursor:pointer" }, layer);
          svgEl("rect", { class: "bar", rx: 5 }, g);
          svgEl("text", { class: "val-label", "text-anchor": "middle", "font-size": 13, "font-weight": 600 }, g);
          svgEl("text", { class: "pos-label", "text-anchor": "middle", "font-size": 13, fill: "#1d4ed8", "font-family": "monospace" }, g);
          svgEl("text", { class: "neg-label", "text-anchor": "middle", "font-size": 13, fill: "#c2410c", "font-family": "monospace" }, g);
          g.style.transition = "transform .45s cubic-bezier(.3,1.2,.5,1), opacity .3s";
          g.style.transform = `translate(${L + j * slot + slot / 2}px, 40px)`;
          g.style.opacity = "0";
          g.addEventListener("click", () => {
            const idx = items.findIndex((x) => x.id === it.id);
            sel = new Set([idx]);
            res.innerHTML = `${P.highlight(`inflation[${idx}]`)} → <b>${esc(P.repr(items[idx].val))}</b>  <span class="tok-com">(the same item as inflation[${idx - items.length}])</span>`;
            draw();
          });
          groups.set(it.id, g);
          g._entering = true;
          requestAnimationFrame(() => requestAnimationFrame(() => { g._entering = false; g.style.opacity = "1"; g.style.transform = `translate(${g._tx}px, 0px)`; }));
        }
        g._tx = L + j * slot + slot / 2;
        if (!g._entering) g.style.transform = `translate(${g._tx}px, 0px)`;
        const [rect, vl, pl, nl] = g.children;
        rect.setAttribute("x", -bw / 2); rect.setAttribute("width", bw);
        rect.setAttribute("y", H - B - h); rect.setAttribute("height", h);
        rect.setAttribute("fill", sel.has(j) ? "#0f766e" : "#c9d3e3");
        vl.setAttribute("y", H - B - h - 7); vl.setAttribute("fill", sel.has(j) ? "#0f766e" : "#5d6676"); vl.textContent = P.repr(it.val);
        pl.setAttribute("y", H - B + 20); pl.textContent = j;
        nl.setAttribute("y", H - B + 40); nl.textContent = j - n;
      });
      groups.forEach((g, id) => {
        if (!seen.has(id)) { g.style.opacity = "0"; g.style.pointerEvents = "none"; setTimeout(() => g.remove(), 350); groups.delete(id); }
      });
      const nums = items.map((x) => x.val);
      if (nums.length) {
        let sum = nums[0];
        for (let j = 1; j < nums.length; j++) sum = P.evaluate({ k: "bin", op: "+", l: { k: "lit", val: sum }, r: { k: "lit", val: nums[j] } });
        const mean = V.float(sum.v / nums.length);
        const mx = nums.reduce((a, b) => (b.v > a.v ? b : a)), mn = nums.reduce((a, b) => (b.v < a.v ? b : a));
        stats.innerHTML = `<span class="stat">len → <b>${nums.length}</b></span><span class="stat">sum → <b>${esc(P.repr(sum))}</b></span><span class="stat">min → <b>${esc(P.repr(mn))}</b></span><span class="stat">max → <b>${esc(P.repr(mx))}</b></span><span class="stat">sum / len → <b>${esc(P.repr(mean))}</b></span>`;
      } else stats.innerHTML = `<span class="stat">len → <b>0</b></span><span class="stat">the list is empty: []</span>`;
    }
    function sliceIdx(n, a, b, c) {
      const st = c === "" ? 1 : parseInt(c, 10);
      if (st === 0) throw new P.PyError("ValueError", "slice step cannot be zero");
      const norm = (x, def) => {
        if (x === "") return def;
        let v = parseInt(x, 10);
        if (Number.isNaN(v)) throw new P.PyError("TypeError", "slice indices must be integers");
        if (v < 0) v += n;
        return st > 0 ? Math.min(Math.max(v, 0), n) : Math.min(Math.max(v, -1), n - 1);
      };
      const s = norm(a, st > 0 ? 0 : n - 1), e = norm(b, st > 0 ? n : -1);
      const out = [];
      if (st > 0) for (let k = s; k < e; k += st) out.push(k); else for (let k = s; k > e; k += st) out.push(k);
      return out;
    }
    function doSlice() {
      const a = $("#ls-start").value.trim(), b = $("#ls-stop").value.trim(), c = $("#ls-step").value.trim();
      const code = `inflation[${a}:${b}${c !== "" ? ":" + c : ""}]`;
      try {
        const idx = sliceIdx(items.length, a, b, c);
        sel = new Set(idx);
        res.innerHTML = `${P.highlight(code)} → <b>[${idx.map((k) => esc(P.repr(items[k].val))).join(", ")}]</b>  <span class="tok-com">${idx.length ? "positions " + idx.join(", ") : "empty list"}</span>`;
      } catch (e) { res.innerHTML = errHtml(e); sel = new Set(); }
      draw();
    }
    ["#ls-start", "#ls-stop", "#ls-step"].forEach((s) => $(s).addEventListener("input", doSlice));
    $$("[data-slice]").forEach((btn) => btn.addEventListener("click", () => {
      const [a, b, c] = btn.dataset.slice.split(":");
      $("#ls-start").value = a; $("#ls-stop").value = b; $("#ls-step").value = c; doSlice();
    }));
    function getX() { return P.evaluate(P.parse($("#ls-val").value || "0"), {}); }
    function method(code, fn) {
      try {
        const ret = fn();
        sel = new Set();
        res.innerHTML = `${P.highlight(code)}${ret !== undefined ? " → returns <b>" + esc(P.repr(ret)) + "</b>" : ""}<br><span class="tok-com">inflation is now</span> ${esc(reprList())}`;
        draw();
      } catch (e) { res.innerHTML = P.highlight(code) + "<br>" + `<span style="color:var(--bad)">${errHtml(e)}</span>`; shake(res); }
    }
    $("#ls-append").addEventListener("click", () => { const x = getX(); method(`inflation.append(${P.repr(x)})`, () => { items.push({ id: nextId++, val: x }); }); });
    $("#ls-insert").addEventListener("click", () => { const x = getX(); method(`inflation.insert(0, ${P.repr(x)})`, () => { items.unshift({ id: nextId++, val: x }); }); });
    $("#ls-remove").addEventListener("click", () => {
      const x = getX();
      method(`inflation.remove(${P.repr(x)})`, () => {
        const k = items.findIndex((it) => P.truthy(P.evaluate({ k: "bin", op: "==", l: { k: "lit", val: it.val }, r: { k: "lit", val: x } })));
        if (k < 0) throw new P.PyError("ValueError", "list.remove(x): x not in list");
        items.splice(k, 1);
      });
    });
    $("#ls-pop").addEventListener("click", () => method("inflation.pop()", () => { if (!items.length) throw new P.PyError("IndexError", "pop from empty list"); return items.pop().val; }));
    $("#ls-sort").addEventListener("click", () => method("inflation.sort()", () => { items.sort((a, b) => a.val.v - b.val.v); }));
    $("#ls-rev").addEventListener("click", () => method("inflation.reverse()", () => { items.reverse(); }));
    $("#ls-reset").addEventListener("click", reset);
    reset();
  }

  /* ================= 6. tuple / supply-demand ================= */
  function tuples() {
    const svg = $("#tp-chart"), W = 400, H = 300, L = 46, Bm = 36, T = 14, Rm = 14;
    const qMax = 1500, pMax = 300;
    const x = (q) => L + (q / qMax) * (W - L - Rm), y = (p) => H - Bm - (p / pMax) * (H - T - Bm);
    const b = 5, d = 4;
    svgEl("line", { x1: L, y1: H - Bm, x2: W - Rm, y2: H - Bm, stroke: "#334155" }, svg);
    svgEl("line", { x1: L, y1: T, x2: L, y2: H - Bm, stroke: "#334155" }, svg);
    svgEl("text", { x: W - Rm, y: H - 10, "text-anchor": "end", "font-size": 12, fill: "#5d6676" }, svg).textContent = "Quantity";
    svgEl("text", { x: 8, y: T + 8, "font-size": 12, fill: "#5d6676" }, svg).textContent = "Price";
    const dl = svgEl("line", { stroke: "#1d4ed8", "stroke-width": 3 }, svg);
    const sl = svgEl("line", { stroke: "#c2410c", "stroke-width": 3 }, svg);
    const dt = svgEl("text", { "font-size": 13, fill: "#1d4ed8", "font-weight": 700 }, svg); dt.textContent = "D";
    const st = svgEl("text", { "font-size": 13, fill: "#c2410c", "font-weight": 700 }, svg); st.textContent = "S";
    const gx = svgEl("line", { stroke: "#0f766e", "stroke-dasharray": "4 4" }, svg);
    const gy = svgEl("line", { stroke: "#0f766e", "stroke-dasharray": "4 4" }, svg);
    const dot = svgEl("circle", { r: 7, fill: "#0f766e", stroke: "#fff", "stroke-width": 2 }, svg);
    const lab = svgEl("text", { "font-size": 12, fill: "#0f766e", "font-weight": 700 }, svg);
    const pl = svgEl("text", { "font-size": 11, fill: "#0f766e", "text-anchor": "end" }, svg);
    const ql = svgEl("text", { "font-size": 11, fill: "#0f766e", "text-anchor": "middle" }, svg);
    let count = 0;
    function clipLine(el, pts) {
      el.setAttribute("x1", x(pts[0][0])); el.setAttribute("y1", y(pts[0][1]));
      el.setAttribute("x2", x(pts[1][0])); el.setAttribute("y2", y(pts[1][1]));
    }
    function run() {
      const a = +$("#tp-a").value, c = +$("#tp-c").value;
      $("#tp-a-o").textContent = a; $("#tp-c-o").textContent = c;
      // Demand: Q = a - 5P, from P = 0 (Q = a) to Q = 0 (P = a/5)
      const dq0 = Math.min(a, qMax), dp0 = (a - dq0) / b;
      clipLine(dl, [[dq0, dp0], [0, Math.min(a / b, pMax)]]);
      dt.setAttribute("x", x(dq0) - 14); dt.setAttribute("y", y(dp0) - 6);
      // Supply: Q = c + 4P
      const sp0 = Math.max(0, -c / d), sp1 = Math.min(pMax, (qMax - c) / d);
      clipLine(sl, [[c + d * sp0, sp0], [c + d * sp1, sp1]]);
      st.setAttribute("x", x(c + d * sp1) + 4); st.setAttribute("y", y(sp1) + 14);
      const ps = (a - c) / (b + d), qs = a - b * ps;
      dot.setAttribute("cx", x(qs)); dot.setAttribute("cy", y(ps));
      gx.setAttribute("x1", L); gx.setAttribute("x2", x(qs)); gx.setAttribute("y1", y(ps)); gx.setAttribute("y2", y(ps));
      gy.setAttribute("x1", x(qs)); gy.setAttribute("x2", x(qs)); gy.setAttribute("y1", y(ps)); gy.setAttribute("y2", H - Bm);
      lab.setAttribute("x", x(qs) + 10); lab.setAttribute("y", y(ps) - 10); lab.textContent = "equilibrium";
      pl.setAttribute("x", L - 4); pl.setAttribute("y", y(ps) + 4); pl.textContent = ps.toFixed(1);
      ql.setAttribute("x", x(qs)); ql.setAttribute("y", H - Bm + 14); ql.textContent = Math.round(qs);
      count++;
      const P_ = V.float(ps), Q_ = V.float(qs);
      $("#tp-code").innerHTML = P.highlight(`a, c = ${a}, ${c}          # demand & supply intercepts
p_star = (a - c) / (5 + 4)
q_star = a - 5 * p_star
equilibrium = (round(p_star, 2), round(q_star, 2))
print(equilibrium)   # (${P.repr(V.float(+ps.toFixed(2)))}, ${P.repr(V.float(+qs.toFixed(2)))})`) + `\n<span class="tok-com"># new tuple object #${count} created — the old one was not edited</span>`;
      $("#tp-msg").innerHTML = "";
    }
    $("#tp-a").addEventListener("input", run); $("#tp-c").addEventListener("input", run);
    $("#tp-mutate").addEventListener("click", () => {
      shake($("#tp-code"));
      verdict($("#tp-msg"), "no", "<b>TypeError</b>: 'tuple' object does not support item assignment.<br><span style='color:var(--ink)'>To get a different point, build a <b>new</b> tuple: <code>equilibrium = (50, q_star)</code>. Need to edit items in place? Use a list.</span>");
    });
    run();
  }

  /* ================= 7. sets ================= */
  function sets() {
    const ship = ["USA", "China", "UK", "USA", "UAE", "China", "Germany", "USA", "UK", "UAE", "China", "USA"];
    const listEl = $("#dd-list"), setEl = $("#dd-set");
    function reset() {
      listEl.innerHTML = `<span class="mono">shipments = [</span>` + ship.map((c, j) => `<span class="chipv" data-j="${j}">"${c}"</span>`).join(", ") + `<span class="mono">]</span>  <span class="tok-com" style="font-family:var(--mono);font-size:.8rem"># ${ship.length} items</span>`;
      setEl.innerHTML = "";
    }
    $("#dd-go").addEventListener("click", () => {
      reset();
      const seen = new Set();
      const chips = $$(".chipv", listEl);
      chips.forEach((ch, j) => {
        setTimeout(() => {
          if (seen.has(ship[j])) ch.classList.add("dup"); else { seen.add(ship[j]); ch.classList.add("keep"); }
          if (j === chips.length - 1) {
            const u = [...seen];
            setEl.innerHTML = P.highlight("set(shipments)") + ` → <b class="mono">{${u.map((c) => "'" + c + "'").join(", ")}}</b><br>` + P.highlight("len(set(shipments))") + ` → <b>${u.length}</b> different countries  <span class="tok-com">(set order may vary)</span>`;
          }
        }, 180 * j);
      });
    });
    $("#dd-reset").addEventListener("click", reset);
    reset();

    // Venn
    const ex = ["USA", "China", "UK", "Germany", "UAE"], im = ["China", "UAE", "Saudi Arabia", "Japan"];
    const svg = $("#venn");
    const defs = svgEl("defs", {}, svg);
    const ca = { cx: 195, cy: 170, r: 135 }, cb = { cx: 325, cy: 170, r: 135 };
    const clipA = svgEl("clipPath", { id: "clipA" }, defs); svgEl("circle", ca, clipA);
    const mA = svgEl("mask", { id: "notA" }, defs); svgEl("rect", { x: 0, y: 0, width: 520, height: 330, fill: "#fff" }, mA); svgEl("circle", Object.assign({ fill: "#000" }, ca), mA);
    const mB = svgEl("mask", { id: "notB" }, defs); svgEl("rect", { x: 0, y: 0, width: 520, height: 330, fill: "#fff" }, mB); svgEl("circle", Object.assign({ fill: "#000" }, cb), mB);
    const rA = svgEl("circle", Object.assign({ fill: "#1d4ed8", "fill-opacity": 0, mask: "url(#notB)", class: "venn-region" }, ca), svg);
    const rB = svgEl("circle", Object.assign({ fill: "#c2410c", "fill-opacity": 0, mask: "url(#notA)", class: "venn-region" }, cb), svg);
    const rAB = svgEl("circle", Object.assign({ fill: "#0f766e", "fill-opacity": 0, "clip-path": "url(#clipA)", class: "venn-region" }, cb), svg);
    svgEl("circle", Object.assign({ fill: "none", stroke: "#1d4ed8", "stroke-width": 2.5 }, ca), svg);
    svgEl("circle", Object.assign({ fill: "none", stroke: "#c2410c", "stroke-width": 2.5 }, cb), svg);
    svgEl("text", { x: 90, y: 28, "font-size": 15, "font-weight": 700, fill: "#1d4ed8" }, svg).textContent = "exports";
    svgEl("text", { x: 370, y: 28, "font-size": 15, "font-weight": 700, fill: "#c2410c" }, svg).textContent = "imports";
    const onlyA = ex.filter((c) => !im.includes(c)), both = ex.filter((c) => im.includes(c)), onlyB = im.filter((c) => !ex.includes(c));
    const nameEls = {};
    const place = (arr, cx) => arr.forEach((c, j) => {
      const t = svgEl("text", { x: cx, y: 170 + (j - (arr.length - 1) / 2) * 30, "text-anchor": "middle", "font-size": 15, fill: "#1c2433" }, svg);
      t.textContent = c; nameEls[c] = t;
    });
    place(onlyA, 125); place(both, 260); place(onlyB, 395);
    const ops = [
      ["exports | imports", "union", [1, 1, 1]],
      ["exports & imports", "intersection", [0, 1, 0]],
      ["exports - imports", "difference", [1, 0, 0]],
      ["imports - exports", "difference", [0, 0, 1]],
      ["exports ^ imports", "symmetric difference", [1, 0, 1]],
    ];
    $("#venn-ops").innerHTML = ops.map(([c, n], j) => `<button class="btn small mono" data-j="${j}" title="${n}">${esc(c)}</button>`).join("");
    const code = $("#venn-code");
    const setRepr = (arr) => "{" + arr.map((c) => "'" + c + "'").join(", ") + "}";
    code.innerHTML = P.highlight(`exports = ${setRepr(ex)}\nimports = ${setRepr(im)}`);
    $$("#venn-ops button").forEach((b) => b.addEventListener("click", () => {
      const [c, n, m] = ops[+b.dataset.j];
      [rA, rAB, rB].forEach((r, j) => r.setAttribute("fill-opacity", m[j] ? 0.33 : 0));
      const res = [...(m[0] ? onlyA : []), ...(m[1] ? both : []), ...(m[2] ? onlyB : [])];
      Object.values(nameEls).forEach((t) => t.setAttribute("font-weight", 400));
      res.forEach((r) => nameEls[r].setAttribute("font-weight", 700));
      code.innerHTML = P.highlight(`exports = ${setRepr(ex)}\nimports = ${setRepr(im)}\n\n${c}    # ${n}`) + `\n<span class="tok-com"># →</span> <span class="tok-str">${esc(setRepr(res))}</span>   <span class="tok-com"># ${res.length} items</span>`;
    }));
    $("#venn-test").addEventListener("click", () => {
      const v = $("#venn-in").value.trim();
      const r = ex.includes(v);
      Object.values(nameEls).forEach((t) => t.setAttribute("fill", "#1c2433"));
      if (nameEls[v] && r) nameEls[v].setAttribute("fill", "#15803d");
      verdict($("#venn-msg"), r ? "ok" : "no", `<span class="mono">"${esc(v)}" in exports</span> → <b>${r ? "True" : "False"}</b>${!r && im.includes(v) ? " (it is in imports, though)" : ""}. Spelling and capitals must match exactly.`);
    });
  }

  /* ================= 8. dictionary ================= */
  function dicts() {
    const init = [["name", V.str("Pakistan")], ["currency", V.str("PKR")], ["gdp_usd_bn", V.float(374.9)], ["population_mn", V.float(241.5)], ["in_saarc", V.bool(true)]];
    let d;
    const view = $("#dc-view"), out = $("#dc-out");
    function draw(hit, isNew) {
      view.innerHTML = `<div>country = {</div>` + d.map(([k, v]) => `<div class="row${k === hit ? (isNew ? " hit new" : " hit") : ""}">&nbsp;&nbsp;&nbsp;&nbsp;<span class="k">${esc(P.repr(V.str(k)))}</span>: <span class="v">${esc(P.repr(v))}</span>,</div>`).join("") + `<div>}</div>`;
      $("#dc-keys").innerHTML = d.map(([k]) => `<option value="${esc(k)}">`).join("");
    }
    const find = (k) => d.findIndex(([kk]) => kk === k);
    function reset() { d = init.map(([k, v]) => [k, v]); draw(); out.innerHTML = "…"; }
    $("#dc-brk").addEventListener("click", () => {
      const k = $("#dc-key").value.trim(), j = find(k);
      if (j < 0) { draw(); out.innerHTML = `${P.highlight(`country["${k}"]`)} → <span style="color:var(--bad)"><b>KeyError</b>: '${esc(k)}'</span> — the key does not exist. Use <code>.get()</code> to avoid the error.`; shake(out); return; }
      draw(k); out.innerHTML = `${P.highlight(`country["${k}"]`)} → <b class="mono">${esc(P.repr(d[j][1]))}</b> ${tchip(d[j][1])}`;
    });
    $("#dc-get").addEventListener("click", () => {
      const k = $("#dc-key").value.trim(), j = find(k);
      draw(j >= 0 ? k : null);
      out.innerHTML = j >= 0 ? `${P.highlight(`country.get("${k}")`)} → <b class="mono">${esc(P.repr(d[j][1]))}</b>` : `${P.highlight(`country.get("${k}")`)} → <b class="mono">None</b>  <span class="tok-com">no error; get("${esc(k)}", 0) would give 0</span>`;
    });
    $("#dc-set").addEventListener("click", () => {
      const k = $("#dc-nk").value.trim(), vs = $("#dc-nv").value;
      if (!/^[A-Za-z_]\w*$/.test(k)) { out.innerHTML = "Use a simple key such as <code>inflation</code>."; return; }
      let v;
      try { v = P.evaluate(P.parse(vs), {}); }
      catch (e) { out.innerHTML = `<span style="color:var(--bad)">${errHtml(e)}</span> — text values need quotes, e.g. <code>"PKR"</code>.`; shake(out); return; }
      const j = find(k);
      if (j >= 0) d[j][1] = v; else d.push([k, v]);
      draw(k, j < 0);
      out.innerHTML = `${P.highlight(`country["${k}"] = ${P.repr(v)}`)}  <span class="tok-com"># ${j >= 0 ? "value updated" : "new pair added"}</span>`;
    });
    $("#dc-del").addEventListener("click", () => {
      const k = $("#dc-nk").value.trim(), j = find(k);
      if (j < 0) { out.innerHTML = `${P.highlight(`del country["${k}"]`)} → <span style="color:var(--bad)"><b>KeyError</b>: '${esc(k)}'</span>`; shake(out); return; }
      d.splice(j, 1); draw();
      out.innerHTML = `${P.highlight(`del country["${k}"]`)}  <span class="tok-com"># pair removed</span>`;
    });
    $("#dc-reset").addEventListener("click", reset);
    reset();
  }

  /* ================= 9. scenarios ================= */
  function scenarios() {
    const S = [
      ["Monthly inflation figures for 2024; you add a new figure every month.", "list", "Ordered, and you need to append to it."],
      ["The (price, quantity) equilibrium of a model, which must not be changed by accident.", "tuple", "A fixed pair of values that belong together."],
      ["All the different countries a firm exported to, taken from 5,000 shipment records.", "set", "set() keeps only unique items."],
      ["GDP, population and currency of one country, looked up by name.", "dict", "Look-ups by a name (key) are what dictionaries are for."],
      ["Exchange rate for each currency code: 'USD' → 278.5, 'EUR' → 301.2.", "dict", "Each currency code (key) maps to a rate (value)."],
      ["Thirty survey answers in the order received, including repeats.", "list", "Order matters and duplicates must be kept."],
      ["Quickly checking whether a product code is on a banned-imports list.", "set", "Membership tests (in) on a set are very fast, and order doesn't matter."],
    ];
    const el = $("#scen-list");
    el.innerHTML = S.map(([q], j) => `<div class="scen" data-j="${j}"><div>${q}</div><div class="opts">${["list", "tuple", "set", "dict"].map((o) => `<button class="btn small mono" data-o="${o}">${o}</button>`).join("")}</div><div class="why"></div></div>`).join("");
    $$(".scen", el).forEach((row) => {
      const [, ans, why] = S[+row.dataset.j];
      $$("button", row).forEach((b) => b.addEventListener("click", () => {
        if (b.dataset.o === ans) { row.classList.add("ok"); $(".why", row).innerHTML = `✓ <b>${ans}</b> — ${why}`; }
        else { shake(row); $(".why", row).innerHTML = `✗ Not a ${b.dataset.o}. Think: does order matter? Can it change? Are there duplicates? Do you look items up by name?`; }
      }));
    });
  }

  /* ================= 10a. elasticity lab ================= */
  function elasticity() {
    const ids = ["p1", "p2", "q1", "q2"];
    const svg = $("#el-chart"), W = 400, H = 300, L = 46, Bm = 36, T = 14, Rm = 14;
    const x = (q) => L + (q / 2000) * (W - L - Rm), y = (p) => H - Bm - (p / 100) * (H - T - Bm);
    svgEl("line", { x1: L, y1: H - Bm, x2: W - Rm, y2: H - Bm, stroke: "#334155" }, svg);
    svgEl("line", { x1: L, y1: T, x2: L, y2: H - Bm, stroke: "#334155" }, svg);
    svgEl("text", { x: W - Rm, y: H - 10, "text-anchor": "end", "font-size": 12, fill: "#5d6676" }, svg).textContent = "Quantity";
    svgEl("text", { x: 8, y: T + 8, "font-size": 12, fill: "#5d6676" }, svg).textContent = "Price";
    const r1 = svgEl("rect", { fill: "#1d4ed8", "fill-opacity": 0.13, stroke: "#1d4ed8", "stroke-opacity": .4 }, svg);
    const r2 = svgEl("rect", { fill: "#c2410c", "fill-opacity": 0.13, stroke: "#c2410c", "stroke-opacity": .4 }, svg);
    const ln = svgEl("line", { stroke: "#1c2433", "stroke-width": 2.5 }, svg);
    const A = svgEl("circle", { r: 6, fill: "#1d4ed8" }, svg), B = svgEl("circle", { r: 6, fill: "#c2410c" }, svg);
    const tA = svgEl("text", { "font-size": 12, fill: "#1d4ed8", "font-weight": 700 }, svg), tB = svgEl("text", { "font-size": 12, fill: "#c2410c", "font-weight": 700 }, svg);
    function run() {
      const [p1, p2, q1, q2] = ids.map((k) => +$("#el-" + k).value);
      ids.forEach((k) => ($("#el-" + k + "-o").textContent = $("#el-" + k).value));
      r1.setAttribute("x", L); r1.setAttribute("y", y(p1)); r1.setAttribute("width", x(q1) - L); r1.setAttribute("height", H - Bm - y(p1));
      r2.setAttribute("x", L); r2.setAttribute("y", y(p2)); r2.setAttribute("width", x(q2) - L); r2.setAttribute("height", H - Bm - y(p2));
      ln.setAttribute("x1", x(q1)); ln.setAttribute("y1", y(p1)); ln.setAttribute("x2", x(q2)); ln.setAttribute("y2", y(p2));
      A.setAttribute("cx", x(q1)); A.setAttribute("cy", y(p1)); B.setAttribute("cx", x(q2)); B.setAttribute("cy", y(p2));
      tA.setAttribute("x", x(q1) + 8); tA.setAttribute("y", y(p1) - 8); tA.textContent = "A  TR = " + fmtNum(p1 * q1);
      tB.setAttribute("x", x(q2) + 8); tB.setAttribute("y", y(p2) - 8); tB.textContent = "B  TR = " + fmtNum(p2 * q2);
      const dR = p2 * q2 - p1 * q1;
      $("#el-r").textContent = (dR >= 0 ? "+" : "") + fmtNum(dR);
      const msg = $("#el-msg");
      if (p1 === p2) { $("#el-e").textContent = "—"; $("#el-type").textContent = "undefined"; msg.innerHTML = "P₁ = P₂, so the % change in price is 0 and Python would raise <b>ZeroDivisionError</b>."; return; }
      const e = ((q2 - q1) / ((q1 + q2) / 2)) / ((p2 - p1) / ((p1 + p2) / 2));
      $("#el-e").textContent = e.toFixed(2);
      const ae = Math.abs(e);
      const kind = Math.abs(ae - 1) < 0.005 ? "unit elastic" : ae > 1 ? "elastic" : "inelastic";
      $("#el-type").textContent = e > 0 ? "upward sloping?" : kind;
      if (e > 0) msg.innerHTML = "Price and quantity moved in the same direction: that is not a normal demand curve. Check your numbers.";
      else {
        const up = p2 > p1;
        msg.innerHTML = `<code>abs(elasticity) ${ae > 1 ? "&gt;" : "&lt;"} 1</code> → demand is <b>${kind}</b>. Price ${up ? "rose" : "fell"}, so total revenue ${dR > 0 ? "rose" : dR < 0 ? "fell" : "did not change"} (the shaded rectangles are P × Q). Total revenue test: when demand is elastic, price and revenue move in opposite directions.`;
      }
    }
    ids.forEach((k) => $("#el-" + k).addEventListener("input", run));
    run();
  }

  /* ================= 10b. CPI lab ================= */
  function cpi() {
    const goods = [["wheat_flour", 20, 120, 135], ["milk", 30, 180, 210], ["sugar", 5, 140, 150], ["cooking_oil", 4, 550, 520]];
    const tbl = $("#cpi-table");
    tbl.innerHTML = `<tr><th>Good</th><th>Qty</th><th>Price 2023</th><th>Price 2024</th></tr>` + goods.map(([g, q, a, b], j) => `<tr><td class="mono">${g}</td><td><input type="number" min="0" data-j="${j}" data-c="1" value="${q}"></td><td><input type="number" min="0" data-j="${j}" data-c="2" value="${a}"></td><td><input type="number" min="0" data-j="${j}" data-c="3" value="${b}"></td></tr>`).join("");
    const svg = $("#cpi-chart");
    function run() {
      $$("input", tbl).forEach((i) => { goods[+i.dataset.j][+i.dataset.c] = Math.max(0, +i.value || 0); });
      const c1 = goods.reduce((s, g) => s + g[1] * g[2], 0), c2 = goods.reduce((s, g) => s + g[1] * g[3], 0);
      $("#cpi-c1").textContent = "Rs " + fmtNum(c1); $("#cpi-c2").textContent = "Rs " + fmtNum(c2);
      if (c1 === 0) { $("#cpi-i").textContent = "—"; $("#cpi-inf").textContent = "÷ 0!"; return; }
      const idx = (c2 / c1) * 100;
      $("#cpi-i").textContent = idx.toFixed(1);
      $("#cpi-inf").textContent = (idx - 100 >= 0 ? "+" : "") + (idx - 100).toFixed(1) + "%";
      $("#cpi-inf").style.color = idx >= 100 ? "var(--bad)" : "var(--good)";
      svg.innerHTML = "";
      const mx = Math.max(1, ...goods.map((g) => Math.max(g[1] * g[2], g[1] * g[3])));
      svgEl("text", { x: 0, y: 12, "font-size": 11, fill: "#5d6676" }, svg).textContent = "Spending per good (Rs):";
      const k1 = svgEl("rect", { x: 160, y: 3, width: 10, height: 10, fill: "#94a3b8" }, svg); svgEl("text", { x: 174, y: 12, "font-size": 11 }, svg).textContent = "2023";
      svgEl("rect", { x: 210, y: 3, width: 10, height: 10, fill: "#0f766e" }, svg); svgEl("text", { x: 224, y: 12, "font-size": 11 }, svg).textContent = "2024";
      goods.forEach((g, j) => {
        const y0 = 24 + j * 43;
        svgEl("text", { x: 0, y: y0 + 18, "font-size": 11, fill: "#1c2433" }, svg).textContent = g[0];
        const w1 = (g[1] * g[2] / mx) * 230, w2 = (g[1] * g[3] / mx) * 230;
        svgEl("rect", { x: 80, y: y0 + 4, width: w1, height: 14, fill: "#94a3b8", rx: 3 }, svg);
        svgEl("rect", { x: 80, y: y0 + 20, width: w2, height: 14, fill: "#0f766e", rx: 3 }, svg);
        svgEl("text", { x: 84 + w1, y: y0 + 15, "font-size": 10, fill: "#5d6676" }, svg).textContent = fmtNum(g[1] * g[2]);
        svgEl("text", { x: 84 + w2, y: y0 + 31, "font-size": 10, fill: "#0f766e" }, svg).textContent = fmtNum(g[1] * g[3]);
      });
    }
    tbl.addEventListener("input", run);
    run();
  }

  /* ================= 10c. budget lab ================= */
  function budget() {
    const cats = [["Food", 32000, "#0f766e"], ["Rent", 25000, "#1d4ed8"], ["Transport", 8000, "#7c3aed"], ["Education", 6000, "#c2410c"], ["Utilities", 7500, "#ca8a04"]];
    $("#bd-sliders").innerHTML = cats.map(([c, v], j) => `<label class="slider">${c} <input type="range" min="0" max="150000" step="500" value="${v}" data-j="${j}"><output>${fmtNum(v)}</output></label>`).join("");
    const svg = $("#bd-chart");
    function arc(cx, cy, r0, r1, a0, a1) {
      const p = (r, a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
      const large = a1 - a0 > Math.PI ? 1 : 0;
      const [x0, y0] = p(r1, a0), [x1, y1] = p(r1, a1), [x2, y2] = p(r0, a1), [x3, y3] = p(r0, a0);
      return `M${x0},${y0} A${r1},${r1} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${large} 0 ${x3},${y3} Z`;
    }
    function run() {
      const inc = +$("#bd-inc").value; $("#bd-inc-o").textContent = fmtNum(inc);
      $$("#bd-sliders input").forEach((s) => { cats[+s.dataset.j][1] = +s.value; s.nextElementSibling.textContent = fmtNum(+s.value); });
      const spent = cats.reduce((s, c) => s + c[1], 0), sav = inc - spent;
      $("#bd-sav").textContent = (sav < 0 ? "−" : "") + "Rs " + fmtNum(Math.abs(sav)); $("#bd-sav").style.color = sav < 0 ? "var(--bad)" : "var(--good)";
      $("#bd-rate").textContent = ((sav / inc) * 100).toFixed(1) + "%";
      const food = spent ? cats[0][1] / spent : 0;
      $("#bd-food").textContent = (food * 100).toFixed(1) + "%";
      const msgs = [];
      if (sav < 0) msgs.push("Spending is higher than income: the household is <b>dissaving</b> (borrowing or using past savings).");
      msgs.push(food > 0.4 ? "A food share above 40% is typical of lower-income households." : "A food share below 40% is typical of better-off households.");
      msgs.push("<b>Engel's law</b>: as income rises, the <i>share</i> of income spent on food falls, even if spending on food rises. Raise income and see how the saving rate changes.");
      $("#bd-msg").innerHTML = msgs.join(" ");
      svg.innerHTML = "";
      const parts = cats.map((c) => [c[0], c[1], c[2]]);
      if (sav > 0) parts.push(["Savings", sav, "#cbd5e1"]);
      const total = parts.reduce((s, p) => s + p[1], 0) || 1;
      let a = 0;
      parts.forEach(([n, v, col]) => {
        if (v <= 0) return;
        const a1 = a + (v / total) * Math.PI * 2 - 1e-6;
        const path = svgEl("path", { d: arc(160, 125, 62, 105, a, a1), fill: col, stroke: "#fff", "stroke-width": 2 }, svg);
        svgEl("title", {}, path).textContent = `${n}: Rs ${fmtNum(v)} (${((v / total) * 100).toFixed(1)}%)`;
        a = a1;
      });
      svgEl("text", { x: 160, y: 120, "text-anchor": "middle", "font-size": 13, fill: "#5d6676" }, svg).textContent = "food share";
      svgEl("text", { x: 160, y: 142, "text-anchor": "middle", "font-size": 22, "font-weight": 700, fill: "#0f766e" }, svg).textContent = (food * 100).toFixed(1) + "%";
      svgEl("text", { x: 20, y: 250, "font-size": 11, fill: "#5d6676" }, svg).textContent = sav > 0 ? "Share of income:" : "Share of spending:";
      parts.forEach(([n, v, col], j) => {
        const lx = 20 + (j % 3) * 100, ly = 270 + Math.floor(j / 3) * 26;
        svgEl("rect", { x: lx, y: ly - 10, width: 12, height: 12, rx: 3, fill: col }, svg);
        svgEl("text", { x: lx + 17, y: ly, "font-size": 12 }, svg).textContent = `${n} ${((v / total) * 100).toFixed(0)}%`;
      });
    }
    $("#bd-inc").addEventListener("input", run);
    $("#bd-sliders").addEventListener("input", run);
    run();
  }

  /* ================= 11. bug hunt ================= */
  function bugs() {
    const B = [
      ['price = input("Price: ")   # user types 100\nprint(price * 2)', "Prints <code>100100</code>: input() returns text, and text × 2 repeats it.", 'price = float(input("Price: "))'],
      ['gdp = 374.9\nprint("GDP: " + gdp)', "<b>TypeError</b>: can only concatenate str (not \"float\") to str.", 'print(f"GDP: {gdp}")'],
      ["revenue = 5000\nprint(Revenue)", "<b>NameError</b>: name 'Revenue' is not defined. Names are case-sensitive.", "print(revenue)"],
      ["if price = 100:\n    print(\"cheap\")", "<b>SyntaxError</b>: <code>=</code> stores a value; a test needs <code>==</code>.", "if price == 100:"],
      ["gdp = [314.6, 348.3, 374.9]\nprint(gdp[3])", "<b>IndexError</b>: list index out of range. Indexes are 0, 1, 2.", "print(gdp[2])  # or gdp[-1]"],
      ['country = {"gdp": 374.9}\nprint(country["inflation"])', "<b>KeyError</b>: 'inflation'. The key does not exist.", 'country.get("inflation")'],
      ["point = (120, 450)\npoint[0] = 130", "<b>TypeError</b>: 'tuple' object does not support item assignment.", "point = (130, 450)"],
      ["partners = {}\npartners.add(\"UAE\")", "<b>AttributeError</b>: 'dict' object has no attribute 'add'. <code>{}</code> is an empty dictionary.", "partners = set()"],
      ["rate = 5          # meant 5%\nprint(1000 * (1 + rate))", "No error, but the answer is 6000, not 1050. Rates must be decimals.", "rate = 0.05"],
      ["a = [1, 2, 3]\nb = a\nb.append(4)\nprint(a)", "Prints <code>[1, 2, 3, 4]</code>: <code>b = a</code> gives the same list a second name, it does not copy it.", "b = a.copy()"],
    ];
    $("#bugs").innerHTML = B.map(([c, why, fix]) => `<div class="bug" tabindex="0" role="button"><pre class="code">${P.highlight(c)}</pre><div class="ans"><div class="verdict no" style="margin:0 0 .4rem">${why}</div>Fix: <code>${esc(fix)}</code></div><div class="hint" style="font-size:.8rem;color:var(--muted)">What goes wrong? Click to check.</div></div>`).join("");
    $$(".bug").forEach((b) => {
      const tog = () => { b.classList.toggle("open"); $(".hint", b).style.display = b.classList.contains("open") ? "none" : ""; };
      b.addEventListener("click", tog); b.addEventListener("keydown", (e) => { if (e.key === "Enter") tog(); });
    });
  }

  /* ================= 12. quiz ================= */
  function quiz() {
    const Q = [
      ["What does <code>type(7.0)</code> return?", ["<class 'int'>", "<class 'float'>", "<class 'str'>"], 1, "The decimal point makes 7.0 a float."],
      ['<code>x = "5"</code> then <code>print(x * 3)</code> shows…', ["15", "555", "an error"], 1, "x is text, and text × 3 repeats it."],
      ["What are <code>17 // 5</code> and <code>17 % 5</code>?", ["3 and 2", "3.4 and 2", "2 and 3"], 0, "17 = 5 × 3 + 2: floor division gives 3, the remainder is 2."],
      ["Which variable name is valid?", ["2nd_quarter", "gdp-growth", "gdp_growth", "class"], 2, "Letters, digits and _, not starting with a digit, and not a keyword."],
      ["What is <code>2 + 3 * 2 ** 2</code>?", ["14", "20", "100", "22"], 0, "** first (4), then * (12), then + (14)."],
      ['<code>price = input("Price: ")</code> and the user types 100. What is <code>type(price)</code>?', ["int", "float", "str"], 2, "input() always returns a string."],
      ["Which collection removes duplicates automatically?", ["list", "tuple", "set", "dict"], 2, "A set keeps only unique items."],
      ["<code>eq = (120, 450)</code> then <code>eq[0] = 130</code>. What happens?", ["eq becomes (130, 450)", "TypeError", "eq becomes [130, 450]"], 1, "Tuples are immutable."],
      ['<code>country = {"gdp": 374.9}</code>. What is <code>country.get("inflation")</code>?', ["KeyError", "None", "0"], 1, "get() returns None for a missing key instead of raising an error."],
      ['What does <code>f"{0.0456:.1%}"</code> produce?', ["4.6%", "0.0%", "4.56%"], 0, "% multiplies by 100 and .1 keeps one decimal place."],
    ];
    let score = 0;
    const el = $("#quiz-list");
    el.innerHTML = Q.map(([q, opts], j) => `<div class="q" data-j="${j}"><div class="qt">${j + 1}. ${q}</div><div class="opts">${opts.map((o, k) => `<button class="btn opt" data-k="${k}">${esc(o)}</button>`).join("")}</div><div class="fb"></div></div>`).join("");
    $$(".q", el).forEach((qe) => {
      const [, , ans, why] = Q[+qe.dataset.j];
      let tried = false, done = false;
      $$(".opt", qe).forEach((b) => b.addEventListener("click", () => {
        if (done) return;
        if (+b.dataset.k === ans) {
          b.classList.add("right"); done = true;
          if (!tried) score++;
          $(".fb", qe).innerHTML = (tried ? "✓ Got it. " : "✓ Correct! ") + why;
          $("#quiz-score").textContent = `Score: ${score} / ${Q.length}`;
        } else {
          tried = true; b.classList.add("wrong"); shake(b);
          $(".fb", qe).textContent = "Not quite. Try again.";
        }
      }));
    });
  }

  function start() {
    const parts = [chrome, memory, names, sorter, convert, arith, stepper, macro, savings, terminal, fmt, lists, tuples, sets, dicts, scenarios, elasticity, cpi, budget, bugs, quiz];
    parts.forEach((f) => { try { f(); } catch (e) { console.error("[unit21] " + f.name + " failed:", e); } });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
