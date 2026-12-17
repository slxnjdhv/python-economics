/* Unit 2.2 interactive widgets: decisions and loops */
(function () {
  "use strict";
  const P = window.PyMini;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = P.esc;
  const hl = P.highlight;
  const shake = (el) => { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); };
  const fmtNum = (x, d = 0) => x.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const rs = (x) => "Rs " + fmtNum(Math.round(x));
  const pill = (b) => `<span class="pill ${b ? "T" : "F"}">${b ? "True" : "False"}</span>`;
  const pyRepr = (x) => (x === null ? "None" : Number.isInteger(x) ? String(x) : P.floatRepr(x));
  const listRepr = (a) => "[" + a.map(pyRepr).join(", ") + "]";
  function verdict(el, kind, html) { el.innerHTML = `<div class="verdict ${kind}">${html}</div>`; }
  function bindSlider(id, fmt, cb) {
    const inp = $("#" + id), out = $("#" + id + "-o");
    const upd = () => { if (out) out.textContent = fmt(+inp.value); cb && cb(); };
    inp.addEventListener("input", upd);
    return { get v() { return +inp.value; }, init: () => { if (out) out.textContent = fmt(+inp.value); } };
  }

  /* A dark code panel. state(i) returns {s: "run"|"skip"|"cur"|"err"|"", note: html} for line i. */
  function renderTrace(el, lines, state) {
    el.innerHTML = lines.map((src, i) => {
      const st = (state && state(i)) || {};
      return `<div class="ln ${st.s || ""}"><span class="src">${hl(src) || " "}</span>${st.note ? `<span class="note">${st.note}</span>` : ""}</div>`;
    }).join("");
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

  /* ================= generic line-by-line stepper ================= */
  /* Frames are full snapshots, so Back is just k - 1. */
  function recorder() {
    let env = {}, out = [], changed = null;
    const frames = [];
    return {
      frames,
      set(name, v, t) { env = Object.assign({}, env, { [name]: { v, t } }); changed = name; },
      print(s) { out = out.concat([s]); },
      frame(line, note, extra) {
        frames.push(Object.assign({ line, note, env, changed, out }, extra || {}));
        changed = null;
      },
    };
  }
  function makeStepper(root, cfg) {
    root.innerHTML = `<div class="two-col stepper">
        <div><div class="trace"></div><div class="story-note"></div></div>
        <div><div class="vis"></div><div class="memory"></div><div class="terminal small"></div></div>
      </div>
      <div class="btn-row"><button class="btn" data-a="back">◀ Back</button><button class="btn primary" data-a="step">Step ▶</button><button class="btn" data-a="play">Play</button><button class="btn" data-a="reset">Restart</button><span class="mono cnt" style="font-size:.8rem;color:var(--muted)"></span></div>`;
    const trace = $(".trace", root), note = $(".story-note", root), vis = $(".vis", root), mem = $(".memory", root), term = $(".terminal", root);
    const bPlay = $('[data-a="play"]', root);
    let c = cfg, k = 0, timer = null;
    function stop() { if (timer) { clearInterval(timer); timer = null; } bPlay.textContent = "Play"; }
    function render() {
      const f = c.frames[k];
      renderTrace(trace, c.code, (i) => (i === f.line ? { s: f.err ? "err" : "cur", note: f.lnote } : null));
      note.innerHTML = f.note;
      mem.innerHTML = "";
      Object.keys(f.env).forEach((name) => {
        const { v, t } = f.env[name];
        const b = document.createElement("div");
        b.className = "mbox" + (name === f.changed ? " flash" : "");
        b.innerHTML = `<span class="name">${esc(name)}</span><div class="val">${esc(v)}</div><div class="ty"><span class="tchip t-${t}">${t}</span></div>`;
        mem.appendChild(b);
      });
      term.innerHTML = f.out.map((s) => `<span class="${s.startsWith("Traceback") || /Error:/.test(s) ? "err" : ""}">${esc(s)}</span>`).join("\n") || '<span class="info">(output appears here)</span>';
      c.draw(vis, f);
      $(".cnt", root).textContent = `step ${k + 1} of ${c.frames.length}`;
      $('[data-a="back"]', root).disabled = k === 0;
      $('[data-a="step"]', root).disabled = k === c.frames.length - 1;
    }
    $('[data-a="back"]', root).addEventListener("click", () => { stop(); if (k > 0) { k--; render(); } });
    $('[data-a="step"]', root).addEventListener("click", () => { stop(); if (k < c.frames.length - 1) { k++; render(); } });
    $('[data-a="reset"]', root).addEventListener("click", () => { stop(); k = 0; render(); });
    bPlay.addEventListener("click", () => {
      if (timer) { stop(); return; }
      if (k === c.frames.length - 1) k = 0;
      bPlay.textContent = "Pause";
      render();
      timer = setInterval(() => { if (k < c.frames.length - 1) { k++; render(); } else stop(); }, 900);
    });
    return { load(newCfg) { stop(); c = newCfg; k = 0; if (c.init) c.init(vis); render(); } };
  }
  function modeButtons(el, names, onPick) {
    el.innerHTML = names.map((n, i) => `<button class="btn mode${i === 0 ? " active" : ""}" data-i="${i}">${n}</button>`).join("");
    $$("button", el).forEach((b) => b.addEventListener("click", () => {
      $$("button", el).forEach((x) => x.classList.toggle("active", x === b));
      onPick(+b.dataset.i);
    }));
  }

  /* ================= 1. market if/else ================= */
  function market() {
    const svg = $("#mk-chart"), W = 400, H = 300, L = 44, B = 36, T = 14, R = 12;
    const x = (q) => L + (q / 1200) * (W - L - R), y = (p) => H - B - (p / 100) * (H - T - B);
    const lines = ["price = {P}", "qd = 1000 - 8 * price", "qs = 100 + 10 * price", "if qd > qs:", "    gap = qd - qs", '    print(f"Shortage of {gap} units: price will rise")', "else:", '    print("No shortage")', 'print("Quantity traded:", min(qd, qs))'];
    const note = document.createElement("div"); note.className = "story-note"; $("#w-market").appendChild(note);
    const sl = bindSlider("mk-p", (v) => v, run);
    function run() {
      const p = sl.v, qd = 1000 - 8 * p, qs = 100 + 10 * p, short = qd > qs;
      const code = lines.map((l, i) => (i === 0 ? `price = ${p}` : l));
      renderTrace($("#mk-code"), code, (i) => {
        if (i === 1) return { s: "run", note: `qd = ${qd}` };
        if (i === 2) return { s: "run", note: `qs = ${qs}` };
        if (i === 3) return { s: "run", note: `${qd} > ${qs} → ${pill(short)}` };
        if (i === 4 || i === 5) return { s: short ? "run" : "skip" };
        if (i === 6 || i === 7) return { s: short ? "skip" : "run" };
        return { s: "run" };
      });
      const out = [short ? `Shortage of ${qd - qs} units: price will rise` : "No shortage", `Quantity traded: ${Math.min(qd, qs)}`];
      $("#mk-out").textContent = out.join("\n");
      note.innerHTML = short
        ? `The condition is <b>True</b>, so Python runs the indented block under <code>if</code> and skips the <code>else</code> block.`
        : qd === qs
          ? `At P = 50 demand equals supply. <code>qd &gt; qs</code> is False, so the <code>else</code> block runs, even though this is equilibrium, not a surplus. Section 2 shows how <code>elif</code> separates the cases.`
          : `The condition is <b>False</b>: there is a surplus of ${qs - qd} units. Python skips the <code>if</code> block and runs the <code>else</code> block.`;
      // chart
      let s = "";
      s += `<line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="#334155"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="#334155"/>`;
      s += `<text x="${W - R}" y="${H - 8}" text-anchor="end" font-size="12" fill="#5d6676">Quantity</text><text x="${L - 6}" y="${T + 6}" text-anchor="end" font-size="12" fill="#5d6676">P</text>`;
      for (let pp = 0; pp <= 100; pp += 25) s += `<text x="${L - 6}" y="${y(pp) + 4}" text-anchor="end" font-size="10" fill="#5d6676">${pp}</text>`;
      s += `<line x1="${x(200)}" y1="${y(100)}" x2="${x(1000)}" y2="${y(0)}" stroke="#1d4ed8" stroke-width="3"/><text x="${x(960)}" y="${y(12)}" font-size="12" fill="#1d4ed8" font-weight="700">D</text>`;
      s += `<line x1="${x(100)}" y1="${y(0)}" x2="${x(1100)}" y2="${y(100)}" stroke="#c2410c" stroke-width="3"/><text x="${x(1100) - 4}" y="${y(100) + 16}" text-anchor="end" font-size="12" fill="#c2410c" font-weight="700">S</text>`;
      const col = short ? "#b91c1c" : qd === qs ? "#15803d" : "#7c3aed";
      s += `<line x1="${L}" y1="${y(p)}" x2="${W - R}" y2="${y(p)}" stroke="#94a3b8" stroke-dasharray="4 4"/>`;
      s += `<line x1="${x(qs)}" y1="${y(p)}" x2="${x(qd)}" y2="${y(p)}" stroke="${col}" stroke-width="7" stroke-linecap="round" opacity=".8"/>`;
      s += `<circle cx="${x(qd)}" cy="${y(p)}" r="5" fill="#1d4ed8"/><circle cx="${x(qs)}" cy="${y(p)}" r="5" fill="#c2410c"/>`;
      const lbl = short ? `shortage ${qd - qs}` : qd === qs ? "equilibrium" : `surplus ${qs - qd}`;
      s += `<text x="${(x(qd) + x(qs)) / 2}" y="${y(p) - 10}" text-anchor="middle" font-size="12" font-weight="700" fill="${col}">${lbl}</text>`;
      svg.innerHTML = s;
    }
    sl.init(); run();
  }

  /* ================= 2. tax slabs elif ================= */
  function tax() {
    const RIGHT = [
      { c: "income <= 600_000", f: (i) => i <= 600000, body: "tax = 0", short: "tax = 0", t: () => 0, m: 0 },
      { c: "income <= 1_200_000", f: (i) => i <= 1200000, body: "tax = (income - 600_000) * 0.05", short: "5% above 600k", t: (i) => (i - 600000) * 0.05, m: 5 },
      { c: "income <= 2_200_000", f: (i) => i <= 2200000, body: "tax = 30_000 + (income - 1_200_000) * 0.15", short: "30k + 15% above 1.2m", t: (i) => 30000 + (i - 1200000) * 0.15, m: 15 },
      { c: "income <= 3_200_000", f: (i) => i <= 3200000, body: "tax = 180_000 + (income - 2_200_000) * 0.25", short: "180k + 25% above 2.2m", t: (i) => 180000 + (i - 2200000) * 0.25, m: 25 },
      { c: null, body: "tax = 430_000 + (income - 3_200_000) * 0.35", short: "430k + 35% above 3.2m", t: (i) => 430000 + (i - 3200000) * 0.35, m: 35 },
    ];
    const WRONG = [
      { c: "income > 600_000", f: (i) => i > 600000, body: RIGHT[1].body, short: RIGHT[1].short, t: RIGHT[1].t, m: 5 },
      { c: "income > 1_200_000", f: (i) => i > 1200000, body: RIGHT[2].body, short: RIGHT[2].short, t: RIGHT[2].t, m: 15 },
      { c: "income > 2_200_000", f: (i) => i > 2200000, body: RIGHT[3].body, short: RIGHT[3].short, t: RIGHT[3].t, m: 25 },
      { c: "income > 3_200_000", f: (i) => i > 3200000, body: RIGHT[4].body, short: RIGHT[4].short, t: RIGHT[4].t, m: 35 },
      { c: null, body: "tax = 0", short: "tax = 0", t: () => 0, m: 0 },
    ];
    const sl = bindSlider("tx-inc", (v) => fmtNum(v), () => { stopAnim(); run(99); });
    const wrong = $("#tx-wrong");
    let timer = null;
    const stopAnim = () => { if (timer) { clearInterval(timer); timer = null; } };
    const pick = (chain, inc) => { for (let k = 0; k < chain.length; k++) if (!chain[k].c || chain[k].f(inc)) return k; return chain.length - 1; };
    function run(limit) {
      const chain = wrong.checked ? WRONG : RIGHT, inc = sl.v;
      const hit = pick(chain, inc), shown = Math.min(limit, hit);
      const done = limit >= hit;
      // code panel: two lines per branch
      const code = [];
      chain.forEach((b, k) => { code.push(b.c ? (k === 0 ? "if " : "elif ") + b.c + ":" : "else:"); code.push("    " + b.body); });
      renderTrace($("#tx-code"), code, (i) => {
        const k = i >> 1, head = i % 2 === 0;
        if (k > shown) return { s: "skip", note: head && chain[k].c && done ? "not checked" : "" };
        if (head) {
          if (!chain[k].c) return { s: "run", note: "all tests were False" };
          return { s: "run", note: pill(k === hit) };
        }
        return { s: k === hit && done ? "run" : "skip" };
      });
      // flowchart
      const RH = 64, cx = 112, hw = 104, hh = 25, bx = 258, bw = 156;
      let s = `<defs><marker id="tx-ar" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#94a3b8"/></marker><marker id="tx-arg" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#15803d"/></marker></defs>`;
      chain.forEach((b, k) => {
        const cy = 32 + k * RH;
        const tested = k <= shown, isHit = k === hit && done;
        if (b.c) {
          const st = !tested ? "#cbd5e1" : k === hit ? "#15803d" : "#b91c1c";
          const fl = !tested ? "#fff" : k === hit ? "#e3f5e8" : "#fde8e8";
          s += `<polygon class="flow-node" points="${cx - hw},${cy} ${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh}" fill="${fl}" stroke="${st}" stroke-width="2" opacity="${tested ? 1 : 0.55}"/>`;
          s += `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="11" font-family="JetBrains Mono, monospace" fill="#1c2433" opacity="${tested ? 1 : 0.55}">${esc(b.c)}?</text>`;
          const g = isHit;
          s += `<line x1="${cx + hw}" y1="${cy}" x2="${bx - 3}" y2="${cy}" stroke="${g ? "#15803d" : "#94a3b8"}" stroke-width="${g ? 3 : 1.5}" marker-end="url(#${g ? "tx-arg" : "tx-ar"})"/>`;
          s += `<text x="${(cx + hw + bx) / 2}" y="${cy - 5}" text-anchor="middle" font-size="10" fill="${g ? "#15803d" : "#94a3b8"}">True</text>`;
          const goDown = tested && k < hit;
          s += `<line x1="${cx}" y1="${cy + hh}" x2="${cx}" y2="${cy + RH - hh - 3}" stroke="${goDown ? "#b91c1c" : "#94a3b8"}" stroke-width="${goDown ? 3 : 1.5}" marker-end="url(#tx-ar)"/>`;
          s += `<text x="${cx + 6}" y="${cy + RH / 2 + 4}" font-size="10" fill="${goDown ? "#b91c1c" : "#94a3b8"}">False</text>`;
          s += `<rect x="${bx}" y="${cy - 17}" width="${bw}" height="34" rx="8" fill="${isHit ? "#e3f5e8" : "#fff"}" stroke="${isHit ? "#15803d" : "#cbd5e1"}" stroke-width="${isHit ? 2.5 : 1.5}"/>`;
          s += `<text x="${bx + bw / 2}" y="${cy + 4}" text-anchor="middle" font-size="11" fill="${isHit ? "#15803d" : "#5d6676"}" font-weight="${isHit ? 700 : 400}">${esc(b.short)}</text>`;
        } else {
          s += `<rect x="${cx - hw + 8}" y="${cy - 17}" width="${2 * hw - 16}" height="34" rx="8" fill="${isHit ? "#e3f5e8" : "#fff"}" stroke="${isHit ? "#15803d" : "#cbd5e1"}" stroke-width="${isHit ? 2.5 : 1.5}"/>`;
          s += `<text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="11" fill="${isHit ? "#15803d" : "#5d6676"}" font-weight="${isHit ? 700 : 400}">else: ${esc(b.short)}</text>`;
        }
      });
      $("#tx-flow").innerHTML = s;
      // results
      const t = chain[hit].t(inc), right = RIGHT[pick(RIGHT, inc)];
      const tRight = right.t(inc);
      $("#tx-tax").textContent = done ? rs(t) : "…";
      $("#tx-avg").textContent = done ? (inc > 0 ? (100 * t / inc).toFixed(1) + "%" : "–") : "…";
      $("#tx-marg").textContent = done ? chain[hit].m + "%" : "…";
      const msg = $("#tx-msg");
      if (!done) { msg.innerHTML = ""; return; }
      if (wrong.checked && Math.abs(t - tRight) > 0.5) verdict(msg, "no", `Wrong order: Python stopped at the first True test and charged <b>${rs(t)}</b>. The correct tax is <b>${rs(tRight)}</b>. No error message: the code ran perfectly, it just answered the wrong question.`);
      else if (wrong.checked) verdict(msg, "info", `For this income the wrong order happens to give the right answer (${rs(t)}). Try an income above Rs 1,200,000.`);
      else verdict(msg, "ok", `Python tested ${hit + (chain[hit].c ? 1 : 0)} condition${hit ? "s" : ""}${chain[hit].c ? "" : " (all False)"} and ran one branch. Tax ${rs(t)} on ${rs(inc)}.`);
    }
    $("#tx-play").addEventListener("click", () => {
      stopAnim();
      let lim = -1;
      run(lim);
      timer = setInterval(() => { lim++; run(lim); if (lim > 5) stopAnim(); }, 750);
    });
    wrong.addEventListener("change", () => { stopAnim(); run(99); });
    sl.init(); run(99);
  }

  /* ================= 3. loan decision (nested if) ================= */
  function loan() {
    const code = ["debt_ratio = debt / income", "if credit_score >= 650:", "    if debt_ratio < 0.4:", '        decision = "Approved"', "    else:", '        decision = "Debt too high"', "else:", '    decision = "Score too low"'];
    const a = bindSlider("ln-score", (v) => v, run), b = bindSlider("ln-inc", (v) => fmtNum(v), run), c = bindSlider("ln-debt", (v) => fmtNum(v), run);
    function run() {
      const sc = a.v, inc = b.v, debt = c.v, r = debt / inc, ok1 = sc >= 650, ok2 = r < 0.4;
      renderTrace($("#ln-code"), code, (i) => {
        if (i === 0) return { s: "run", note: `= ${r.toFixed(2)}` };
        if (i === 1) return { s: "run", note: `${sc} >= 650 → ${pill(ok1)}` };
        if (i === 2) return ok1 ? { s: "run", note: `${r.toFixed(2)} < 0.4 → ${pill(ok2)}` } : { s: "skip" };
        if (i === 3) return { s: ok1 && ok2 ? "run" : "skip" };
        if (i === 4 || i === 5) return { s: ok1 && !ok2 ? "run" : "skip" };
        return { s: ok1 ? "skip" : "run" };
      });
      const d = !ok1 ? "Score too low" : ok2 ? "Approved" : "Debt too high";
      verdict($("#ln-msg"), ok1 && ok2 ? "ok" : "no", `<b>${d}</b>. Debt payments take ${(100 * r).toFixed(0)}% of income.${ok1 ? "" : " The inner test is never reached, because the outer one was False."}`);
    }
    a.init(); b.init(); c.init(); run();
  }

  /* ================= 3b. truthy / falsy ================= */
  function truthy() {
    const items = [
      ["0", false, "Zero is falsy."], ['"0"', true, "Text with one character, even \"0\", is non-empty, so truthy."], ["[]", false, "An empty list is falsy."],
      ["-1", true, "Any non-zero number is truthy, negative ones too."], ['""', false, "Empty text is falsy."], ["None", false, "None is falsy."],
      ["[0]", true, "A list holding one item (even 0) is not empty, so truthy."], ['"False"', true, "This is text, not the Boolean False. Non-empty text is truthy."],
      ["0.0", false, "Zero is falsy as a float too."], ['" "', true, "A space is a character, so the text is not empty."], ["{}", false, "An empty dictionary is falsy."],
      ["0.001", true, "Small, but not zero: truthy."], ["set()", false, "An empty set is falsy."], ["[None]", true, "A list with one item is truthy, whatever the item."],
    ];
    const binsEl = $("#tf-bins"), valEl = $("#tf-val"), msg = $("#tf-msg"), scoreEl = $("#tf-score");
    let i = 0, score = 0, missed = false;
    binsEl.innerHTML = [[true, "Truthy", "if value: runs"], [false, "Falsy", "if value: is skipped"]].map(([b, n, d]) => `<div class="bin ${b ? "b-int" : "b-NoneType"}" data-b="${b}" tabindex="0" role="button"><div class="bname">${n}</div><div class="bdesc">${d}</div><div class="items"></div></div>`).join("");
    function show() {
      if (i >= items.length) { valEl.textContent = "Done!"; scoreEl.textContent = `Score: ${score} / ${items.length} right first time`; return; }
      valEl.textContent = items[i][0]; missed = false;
      scoreEl.textContent = `Value ${i + 1} of ${items.length} · score ${score}`;
    }
    function pick(bin) {
      if (i >= items.length) return;
      const [src, ans, why] = items[i];
      if (String(ans) === bin.dataset.b) {
        if (!missed) score++;
        verdict(msg, "ok", `✓ <code>${esc(src)}</code> is ${ans ? "truthy" : "falsy"}. ${why}`);
        const s = document.createElement("span"); s.textContent = src; $(".items", bin).appendChild(s);
        valEl.classList.add("fly");
        setTimeout(() => { valEl.classList.remove("fly"); i++; show(); }, 350);
      } else {
        missed = true; shake(bin);
        verdict(msg, "no", `✗ Not quite. Is <code>${esc(src)}</code> zero, empty, or None?`);
      }
    }
    $$(".bin", binsEl).forEach((b) => { b.addEventListener("click", () => pick(b)); b.addEventListener("keydown", (e) => { if (e.key === "Enter") pick(b); }); });
    $("#tf-restart").addEventListener("click", () => { i = 0; score = 0; msg.innerHTML = ""; $$(".items", binsEl).forEach((e) => (e.innerHTML = "")); show(); });
    show();
  }

  /* ================= 4. for-loop pattern stepper ================= */
  function loopPatterns() {
    const sales = [420, 380, 510, 470, 610, 590], months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"];
    const first = "sales = [420, 380, 510, 470, 610, 590]";
    const MODES = [
      { name: "Total", code: [first, "total = 0", "for x in sales:", "    total += x", "print(total)"] },
      { name: "Count", code: [first, "count = 0", "for x in sales:", "    if x > 500:", "        count += 1", "print(count)"] },
      { name: "Maximum", code: [first, "best = sales[0]", "for x in sales:", "    if x > best:", "        best = x", "print(best)"] },
      { name: "Filter", code: [first, "big = []", "for x in sales:", "    if x > 500:", "        big.append(x)", "print(big)"] },
    ];
    function build(m) {
      const r = recorder();
      r.set("sales", listRepr(sales), "list");
      r.frame(0, "Create the list of monthly sales (thousand Rs).", { cur: -1, seen: 0 });
      let acc;
      if (m === 0) { acc = 0; r.set("total", "0", "int"); r.frame(1, "Set the <b>accumulator</b> <code>total</code> to 0, <i>before</i> the loop.", { cur: -1, seen: 0 }); }
      if (m === 1) { acc = 0; r.set("count", "0", "int"); r.frame(1, "Start the counter at 0, <i>before</i> the loop.", { cur: -1, seen: 0 }); }
      if (m === 2) { acc = sales[0]; r.set("best", String(acc), "int"); r.frame(1, "Assume the first item is the largest, until we see a bigger one.", { cur: -1, seen: 0, best: 0 }); }
      if (m === 3) { acc = []; r.set("big", "[]", "list"); r.frame(1, "Start with an empty list to collect the items we keep.", { cur: -1, seen: 0 }); }
      let bestI = 0;
      sales.forEach((v, i) => {
        r.set("x", String(v), "int");
        r.frame(2, `Round ${i + 1} of ${sales.length}: <code>x</code> takes the next item, <b>${v}</b> (${months[i]}).`, { cur: i, seen: i, best: bestI, lnote: `x = ${v}` });
        if (m === 0) {
          const old = acc; acc += v; r.set("total", String(acc), "int");
          r.frame(3, `<code>total</code> becomes ${old} + ${v} = <b>${acc}</b>.`, { cur: i, seen: i + 1, lnote: `${old} + ${v}` });
        } else {
          const test = m === 2 ? v > acc : v > 500;
          r.frame(3, test ? "The test is <b>True</b>, so the indented line below runs." : "The test is <b>False</b>: skip the indented line and go back to the top of the loop.", { cur: i, seen: i, best: bestI, lnote: `${v} > ${m === 2 ? acc : 500} → ${pill(test)}` });
          if (test) {
            if (m === 1) { acc++; r.set("count", String(acc), "int"); r.frame(4, `Count it: <code>count</code> is now <b>${acc}</b>.`, { cur: i, seen: i + 1 }); }
            if (m === 2) { acc = v; bestI = i; r.set("best", String(v), "int"); r.frame(4, `New largest value: <code>best</code> = <b>${v}</b>.`, { cur: i, seen: i + 1, best: bestI }); }
            if (m === 3) { acc = acc.concat([v]); r.set("big", listRepr(acc), "list"); r.frame(4, `Keep it: <code>big</code> is now ${listRepr(acc)}.`, { cur: i, seen: i + 1 }); }
          }
        }
      });
      r.frame(2, "No items left, so the loop ends. Python jumps to the first line after the indented block.", { cur: -1, seen: sales.length, best: bestI, lnote: "no more items" });
      const res = m === 3 ? listRepr(acc) : String(acc);
      r.print(res);
      r.frame(MODES[m].code.length - 1, `This line is not indented, so it runs <b>once</b>, after the loop. Result: <b>${res}</b>.`, { cur: -1, seen: sales.length, best: bestI });
      return r.frames;
    }
    let mode = 0;
    function draw(vis, f) {
      const W = 360, H = 170, L = 8, B = 22, T = 14;
      const bw = (W - L * 2) / sales.length;
      const y = (v) => H - B - (v / 700) * (H - B - T);
      let s = "";
      if (mode === 1 || mode === 3) s += `<line x1="0" x2="${W}" y1="${y(500)}" y2="${y(500)}" stroke="#b91c1c" stroke-dasharray="4 4"/><text x="${W - 2}" y="${y(500) - 4}" text-anchor="end" font-size="10" fill="#b91c1c">500</text>`;
      sales.forEach((v, i) => {
        const done = i < f.seen, isBest = mode === 2 && f.best !== undefined && i === f.best;
        let fill = "#e2ded5";
        if (isBest) fill = "#0f766e";
        else if (done) fill = mode === 0 || (mode !== 2 && v > 500) ? "#0f766e" : "#9ca3af";
        if (i === f.cur && !done && !isBest) fill = "#c2410c";
        const X = L + i * bw + 6;
        s += `<rect class="bar" x="${X}" y="${y(v)}" width="${bw - 12}" height="${H - B - y(v)}" rx="4" fill="${fill}"/>`;
        s += `<text x="${X + (bw - 12) / 2}" y="${y(v) - 4}" text-anchor="middle" font-size="11" font-family="JetBrains Mono, monospace" fill="#1c2433">${v}</text>`;
        s += `<text x="${X + (bw - 12) / 2}" y="${H - 6}" text-anchor="middle" font-size="10" fill="${i === f.cur ? "#c2410c" : "#5d6676"}" font-weight="${i === f.cur ? 700 : 400}">${i === f.cur ? "x →" : months[i]}</text>`;
        if (isBest) s += `<text x="${X + (bw - 12) / 2}" y="${y(v) - 17}" text-anchor="middle" font-size="10" fill="#0f766e" font-weight="700">best</text>`;
      });
      vis.innerHTML = `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Monthly sales bars">${s}</svg>`;
    }
    const st = makeStepper($("#lp-stepper"), { code: MODES[0].code, frames: build(0), draw });
    modeButtons($("#lp-modes"), MODES.map((m) => m.name), (m) => { mode = m; st.load({ code: MODES[m].code, frames: build(m), draw }); });
    st.load({ code: MODES[0].code, frames: build(0), draw });
  }

  /* ================= 5. range() number line ================= */
  function rangeLine() {
    const sIn = $("#rg-start"), eIn = $("#rg-stop"), pIn = $("#rg-step"), svg = $("#rg-line"), out = $("#rg-out");
    const presets = [["", "5", ""], ["1", "6", ""], ["2020", "2025", ""], ["0", "50", "10"], ["10", "0", "-2"], ["2024", "2020", ""], ["2024", "2020", "-1"], ["5", "5", ""]];
    const call = (a, b, c) => "range(" + [a, b, c].filter((x, i) => x !== "" || (i === 0 && c !== "")).map((x) => (x === "" ? "0" : x)).join(", ") + ")";
    $("#rg-presets").innerHTML = presets.map((p, i) => `<button class="btn small mono" data-i="${i}">${call(...p)}</button>`).join("");
    $$("#rg-presets button").forEach((b) => b.addEventListener("click", () => { const p = presets[+b.dataset.i]; sIn.value = p[0]; eIn.value = p[1]; pIn.value = p[2]; run(); }));
    function run() {
      const raw = [sIn.value.trim(), eIn.value.trim(), pIn.value.trim()];
      const src = call(...raw);
      const nums = raw.map((x, i) => (x === "" ? (i === 2 ? 1 : 0) : Number(x)));
      if (raw[1] === "") { out.innerHTML = `<span style="color:var(--bad)"><b>TypeError</b>: range expected at least 1 argument, got 0</span>`; svg.innerHTML = ""; return; }
      const bad = nums.find((n) => !Number.isFinite(n));
      if (bad !== undefined) { out.innerHTML = `<span style="color:var(--bad)">Type whole numbers only.</span>`; svg.innerHTML = ""; return; }
      if (nums.some((n) => !Number.isInteger(n))) { out.innerHTML = `${esc(src)} → <span style="color:var(--bad)"><b>TypeError</b>: 'float' object cannot be interpreted as an integer</span>`; svg.innerHTML = ""; return; }
      const [a, b, c] = nums;
      if (c === 0) { out.innerHTML = `${esc(src)} → <span style="color:var(--bad)"><b>ValueError</b>: range() arg 3 must not be zero</span>`; svg.innerHTML = ""; return; }
      const vals = [];
      for (let v = a; c > 0 ? v < b : v > b; v += c) { vals.push(v); if (vals.length > 200) break; }
      const tooMany = vals.length > 200;
      const shown = vals.slice(0, 40);
      out.innerHTML = `list(${esc(src)}) → <b>[${shown.join(", ")}${vals.length > 40 ? ", …" : ""}]</b> &nbsp;·&nbsp; ${tooMany ? "more than 200" : vals.length} value${vals.length === 1 ? "" : "s"}` +
        (vals.length === 0 ? `<br><span style="color:var(--warm)">Empty: ${c > 0 ? "start is not below stop" : "start is not above stop"}, so a loop over it would run 0 times.${c > 0 && a > b ? " Counting down needs a negative step." : ""}</span>` : "");
      // number line
      const W = 760, H = 120, L = 30, R = 30, Y = 64;
      const lo = Math.min(a, b, ...shown), hi = Math.max(a, b, ...shown);
      const span = Math.max(1, hi - lo);
      const x = (v) => L + ((v - lo) / span) * (W - L - R);
      let s = `<line x1="${L - 14}" y1="${Y}" x2="${W - R + 14}" y2="${Y}" stroke="#334155" stroke-width="1.5"/>`;
      const tickStep = span <= 30 ? 1 : span <= 120 ? 5 : span <= 300 ? 10 : Math.pow(10, Math.ceil(Math.log10(span / 30)));
      for (let t = Math.ceil(lo / tickStep) * tickStep; t <= hi; t += tickStep) s += `<line x1="${x(t)}" x2="${x(t)}" y1="${Y - 4}" y2="${Y + 4}" stroke="#94a3b8"/>`;
      const labelAll = shown.length <= 14;
      shown.forEach((v, i) => {
        s += `<circle class="rg-dot" style="animation-delay:${i * 70}ms" cx="${x(v)}" cy="${Y}" r="7" fill="#0f766e"/>`;
        if (labelAll || i === 0 || i === shown.length - 1) {
          s += `<text x="${x(v)}" y="${Y - 14}" text-anchor="middle" font-size="12" font-family="JetBrains Mono, monospace" fill="#1c2433">${v}</text>`;
          s += `<text x="${x(v)}" y="${Y + 24}" text-anchor="middle" font-size="9" fill="#5d6676">round ${i + 1}</text>`;
        }
      });
      s += `<circle cx="${x(b)}" cy="${Y}" r="7" fill="#fff" stroke="#b91c1c" stroke-width="2.5"/>`;
      s += `<text x="${x(b)}" y="${Y + 42}" text-anchor="middle" font-size="11" fill="#b91c1c" font-weight="700">stop = ${b} (excluded)</text>`;
      s += `<text x="${x(a)}" y="${Y - 34}" text-anchor="middle" font-size="11" fill="#0f766e" font-weight="700">start</text>`;
      svg.innerHTML = s;
    }
    [sIn, eIn, pIn].forEach((e) => e.addEventListener("input", run));
    run();
  }

  /* ================= 6. while loop: doubling ================= */
  function whileDouble() {
    const g = bindSlider("wh-g", (v) => v.toFixed(1), () => draw(true));
    const tSel = $("#wh-t");
    const svg = $("#wh-chart"), W = 400, H = 300, L = 46, B = 34, T = 14, R = 12;
    let timer = null;
    function sim() {
      const rate = g.v / 100, k = +tSel.value, target = 100 * k, cap = rate === 0 ? 40 : 400;
      const vals = [100];
      while (vals[vals.length - 1] < target && vals.length - 1 < cap) vals.push(vals[vals.length - 1] * (1 + rate));
      return { rate, k, target, vals, infinite: vals[vals.length - 1] < target };
    }
    function code(s, n, finished) {
      const lines = ["gdp = 100", "years = 0", `while gdp < ${s.target}:`, `    gdp = gdp * ${P.floatRepr(1 + s.rate)}`, "    years += 1", "print(years)"];
      const cur = s.vals[n];
      renderTrace($("#wh-code"), lines, (i) => {
        if (i < 2) return { s: "run" };
        if (i === 2) return { s: n === 0 && !finished ? "cur" : "run", note: `${cur.toFixed(1)} < ${s.target} → ${pill(cur < s.target)}` };
        if (i === 3 || i === 4) return { s: finished && !s.infinite ? "skip" : n > 0 ? "run" : "" };
        return { s: finished && !s.infinite ? "run" : "skip" };
      });
    }
    function paint(s, n, finished) {
      const N = Math.max(10, s.vals.length - 1);
      const top = s.target * 1.12;
      const x = (i) => L + (i / (N + 1)) * (W - L - R), y = (v) => H - B - (v / top) * (H - T - B);
      const bw = Math.max(1, (W - L - R) / (N + 1) - (N > 60 ? 0.5 : 2));
      let h = `<line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="#334155"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="#334155"/>`;
      h += `<line x1="${L}" x2="${W - R}" y1="${y(s.target)}" y2="${y(s.target)}" stroke="#b91c1c" stroke-dasharray="5 4"/><text x="${W - R}" y="${y(s.target) - 5}" text-anchor="end" font-size="11" fill="#b91c1c">target ${s.target}</text>`;
      for (let v = 0; v <= top; v += s.k > 2 ? 100 : 50) h += `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="#5d6676">${v}</text>`;
      for (let i = 0; i <= n; i++) h += `<rect x="${x(i)}" y="${y(s.vals[i])}" width="${bw}" height="${H - B - y(s.vals[i])}" fill="${i === n && !finished ? "#c2410c" : "#0f766e"}" opacity="${i === 0 ? 0.55 : 1}"/>`;
      h += `<text x="${W - R}" y="${H - 8}" text-anchor="end" font-size="11" fill="#5d6676">years →</text><text x="${L}" y="${H - 8}" font-size="11" fill="#5d6676">0</text>`;
      svg.innerHTML = h;
      $("#wh-years").textContent = n;
      $("#wh-gdp").textContent = s.vals[n].toFixed(1);
      $("#wh-rule").textContent = s.rate > 0 ? "≈ " + (100 * Math.log(s.k) / g.v).toFixed(1) : "∞";
      code(s, n, finished);
      const msg = $("#wh-msg");
      if (!finished) { msg.innerHTML = ""; return; }
      if (s.infinite) verdict(msg, "no", `<b>Infinite loop.</b> With 0% growth <code>gdp</code> stays at 100, so <code>gdp &lt; ${s.target}</code> is always True. This page stopped after ${s.vals.length - 1} rounds; real Python would keep going for ever.`);
      else verdict(msg, "ok", `The loop ran <b>${s.vals.length - 1}</b> times. After that the condition was False and Python moved on to <code>print(years)</code>. The rule of thumb (${s.k === 2 ? "70" : (100 * Math.log(s.k)).toFixed(0)} ÷ ${g.v}) gives ≈ ${(100 * Math.log(s.k) / g.v).toFixed(1)} years.`);
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }
    function draw(final) { stop(); const s = sim(); if (final) paint(s, s.vals.length - 1, true); else paint(s, 0, false); }
    $("#wh-run").addEventListener("click", () => {
      stop();
      const s = sim(), n = s.vals.length - 1;
      let i = 0; paint(s, 0, false);
      const dt = Math.max(25, Math.min(380, 3000 / Math.max(1, n)));
      timer = setInterval(() => { i++; if (i >= n) { stop(); paint(s, n, true); } else paint(s, i, false); }, dt);
    });
    $("#wh-fast").addEventListener("click", () => draw(true));
    tSel.addEventListener("change", () => draw(true));
    g.init(); draw(true);
  }

  /* ================= 7. break / continue stepper ================= */
  function control() {
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"], rev = [710, 680, null, 750, 820, 640];
    const head = "revenue = [710, 680, None, 750, 820, 640]";
    const MODES = [
      { name: "No check", code: [head, "total = 0", "for x in revenue:", "    total += x", "print(total)"] },
      { name: "continue: skip missing", code: [head, "total = 0", "for x in revenue:", "    if x is None:", "        continue", "    total += x", "print(total)"] },
      { name: "break: first month ≥ 800", code: [head, 'months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun"]', "for m, x in zip(months, revenue):", "    if x is not None and x >= 800:", '        print("First month at 800+:", m)', "        break", 'print("Done")'] },
    ];
    function build(m) {
      const r = recorder();
      const tiles = rev.map(() => ""), stat = rev.map(() => "");
      const snap = (cur) => ({ tiles: tiles.map((t, i) => (i === cur ? "cur" : t)), stat: stat.slice() });
      r.set("revenue", listRepr(rev), "list");
      r.frame(0, "Monthly tax revenue (Rs bn). March was not reported: its value is <code>None</code>.", snap(-1));
      if (m === 0 || m === 1) {
        let total = 0;
        r.set("total", "0", "int"); r.frame(1, "Start the total at 0.", snap(-1));
        for (let i = 0; i < rev.length; i++) {
          const v = rev[i];
          r.set("x", pyRepr(v), v === null ? "NoneType" : "int");
          r.frame(2, `Next item: <code>x = ${pyRepr(v)}</code> (${months[i]}).`, Object.assign(snap(i), { lnote: `x = ${pyRepr(v)}` }));
          if (m === 0) {
            if (v === null) {
              tiles[i] = "err"; stat[i] = "crash";
              for (let j = i + 1; j < rev.length; j++) tiles[j] = "never";
              r.print("TypeError: unsupported operand type(s) for +=: 'int' and 'NoneType'");
              r.frame(3, "<b>Crash.</b> Python cannot add <code>None</code> to a number. The program stops here: April to June are never processed, and nothing is printed.", Object.assign(snap(-1), { err: true }));
              return r.frames;
            }
            const old = total; total += v; tiles[i] = "done"; stat[i] = "added";
            r.set("total", String(total), "int"); r.frame(3, `total = ${old} + ${v} = <b>${total}</b>`, snap(i));
          } else {
            const isNone = v === null;
            r.frame(3, isNone ? "The test is True: this month is missing." : "Not missing, so carry on to the next line.", Object.assign(snap(i), { lnote: `${pyRepr(v)} is None → ${pill(isNone)}` }));
            if (isNone) {
              tiles[i] = "skip"; stat[i] = "skipped";
              r.frame(4, "<code>continue</code>: skip the rest of this round and go straight back to the <code>for</code> line for the next item.", snap(i));
            } else {
              const old = total; total += v; tiles[i] = "done"; stat[i] = "added";
              r.set("total", String(total), "int"); r.frame(5, `total = ${old} + ${v} = <b>${total}</b>`, snap(i));
            }
          }
        }
        r.frame(2, "No items left: the loop ends normally.", Object.assign(snap(-1), { lnote: "no more items" }));
        r.print(String(total));
        r.frame(m === 0 ? 4 : 6, `Total of the five reported months: <b>${total}</b>.`, snap(-1));
        return r.frames;
      }
      // break
      r.set("months", "['Jan', …, 'Jun']", "list");
      r.frame(1, "A list of month names, so we can report <i>which</i> month we found.", snap(-1));
      for (let i = 0; i < rev.length; i++) {
        const v = rev[i];
        r.set("m", `'${months[i]}'`, "str"); r.set("x", pyRepr(v), v === null ? "NoneType" : "int");
        r.frame(2,`<code>zip()</code> hands over the next pair: <code>m = "${months[i]}"</code>, <code>x = ${pyRepr(v)}</code>.`, Object.assign(snap(i), { lnote: `m, x = "${months[i]}", ${pyRepr(v)}` }));
        const hit = v !== null && v >= 800;
        const note = v === null ? `None is not None → ${pill(false)} (stop: and needs both)` : `${v} >= 800 → ${pill(hit)}`;
        r.frame(3, v === null ? "<code>x is not None</code> is False, so Python does not even look at <code>x &gt;= 800</code> (that would crash). This is <b>short-circuit</b> evaluation." : hit ? "Found one!" : "Not yet: on to the next month.", Object.assign(snap(i), { lnote: note }));
        if (!hit) { tiles[i] = v === null ? "skip" : "done"; stat[i] = v === null ? "missing" : "< 800"; continue; }
        tiles[i] = "hit"; stat[i] = "found";
        r.print(`First month at 800+: ${months[i]}`);
        r.frame(4, `Print the month.`, snap(i));
        for (let j = i + 1; j < rev.length; j++) { tiles[j] = "never"; stat[j] = "not reached"; }
        r.frame(5, "<code>break</code>: leave the loop immediately. The remaining months are never looked at.", snap(-1));
        r.print("Done");
        r.frame(6,"Execution continues after the loop.", snap(-1));
        break;
      }
      return r.frames;
    }
    function draw(vis, f) {
      vis.innerHTML = `<div class="tiles">${rev.map((v, i) => `<div class="tile ${f.tiles[i]}"><div class="m">${months[i]}</div><div class="v">${pyRepr(v)}</div><div class="s">${f.stat[i] || " "}</div></div>`).join("")}</div>`;
    }
    const st = makeStepper($("#ct-stepper"), { code: MODES[0].code, frames: build(0), draw });
    modeButtons($("#ct-modes"), MODES.map((m) => m.name), (m) => st.load({ code: MODES[m].code, frames: build(m), draw }));
    st.load({ code: MODES[0].code, frames: build(0), draw });
  }

  /* ================= 8. nested loops: interest table ================= */
  function nested() {
    const rates = [0.05, 0.10, 0.15, 0.20], years = [1, 2, 3, 4, 5, 6];
    const code = ["rates = [0.05, 0.10, 0.15, 0.20]", "for r in rates:", "    row = []", "    for t in range(1, 7):", "        row.append(round(1000 * (1 + r) ** t))", "    print(row)"];
    const tbl = $("#ns-table"), total = rates.length * years.length;
    let k = 0, timer = null;
    const amount = (r, t) => Math.round(1000 * Math.pow(1 + r, t));
    const maxA = amount(0.2, 6);
    const shade = (v) => { const a = (v - 1000) / (maxA - 1000); return `rgba(15,118,110,${0.1 + 0.75 * a})`; };
    function render() {
      const ri = k > 0 ? Math.floor((k - 1) / years.length) : -1, ti = k > 0 ? (k - 1) % years.length : -1;
      let h = `<tr><th>r \\ t</th>${years.map((t, j) => `<th style="${j === ti ? "color:var(--warm)" : ""}">${t}</th>`).join("")}</tr>`;
      rates.forEach((r, i) => {
        h += `<tr class="${i === ri ? "rowon" : ""}"><th>${Math.round(r * 100)}%</th>`;
        years.forEach((t, j) => {
          const idx = i * years.length + j + 1;
          if (idx <= k) { const v = amount(r, t); h += `<td class="cell${idx === k ? " now" : ""}" style="background:${shade(v)};color:${v > 1900 ? "#fff" : "inherit"}">${fmtNum(v)}</td>`; }
          else h += `<td class="cell"></td>`;
        });
        h += "</tr>";
      });
      tbl.innerHTML = h;
      renderTrace($("#ns-code"), code, (i) => {
        if (k === 0) return null;
        if (i === 1) return { s: "run", note: `r = ${P.floatRepr(rates[ri])}  (outer round ${ri + 1} of 4)` };
        if (i === 3) return { s: "run", note: `t = ${years[ti]}  (inner round ${ti + 1} of 6)` };
        if (i === 4) return { s: "cur", note: `→ ${amount(rates[ri], years[ti])}` };
        return null;
      });
      $("#ns-count").textContent = `inner line has run ${k} of ${total} times (4 × 6)`;
    }
    const stop = () => { if (timer) { clearInterval(timer); timer = null; $("#ns-play").textContent = "▶ Play"; } };
    $("#ns-step").addEventListener("click", () => { stop(); if (k < total) { k++; render(); } });
    $("#ns-reset").addEventListener("click", () => { stop(); k = 0; render(); });
    $("#ns-play").addEventListener("click", () => {
      if (timer) { stop(); return; }
      if (k >= total) k = 0;
      $("#ns-play").textContent = "Pause";
      timer = setInterval(() => { k++; render(); if (k >= total) stop(); }, 380);
    });
    render();
  }

  /* ================= 8b. comprehension builder ================= */
  function comprehension() {
    const cpi = [29.4, 28.3, 27.4, 31.4, 26.8, 24.0];
    const EX = [["x", (x) => P.floatRepr(x)], ["round(x)", (x) => String(Math.round(x))], ["x / 100", (x) => P.floatRepr(x / 100)], ["round(x - 5, 1)", (x) => P.floatRepr(Number((x - 5).toFixed(1)))], ["x > 28", (x) => (x > 28 ? "True" : "False")]];
    const CO = [["(keep all)", "", () => true], ["if x > 28", " if x > 28", (x) => x > 28], ["if x < 27", " if x < 27", (x) => x < 27], ["if x != 31.4", " if x != 31.4", (x) => x !== 31.4]];
    let e = 0, c = 1;
    const btns = (el, list, cur, cb) => {
      el.innerHTML = list.map((it, i) => `<button class="btn small mono mode${i === cur ? " active" : ""}" data-i="${i}">${esc(it[0])}</button>`).join(" ");
      $$("button", el).forEach((b) => b.addEventListener("click", () => { $$("button", el).forEach((x) => x.classList.toggle("active", x === b)); cb(+b.dataset.i); }));
    };
    function run() {
      const src = `[${EX[e][0]} for x in cpi${CO[c][1]}]`;
      const kept = cpi.filter(CO[c][2]).map(EX[e][1]);
      $("#cp-code").innerHTML = hl(src) + " &nbsp;→&nbsp; <b>[" + esc(kept.join(", ")) + "]</b>";
      $("#cp-flow").innerHTML = cpi.map((x) => {
        const keep = CO[c][2](x);
        return `<div class="flow${keep ? "" : " drop"}"><span class="from">${P.floatRepr(x)}</span>${keep ? ` → <span class="to">${esc(EX[e][1](x))}</span>` : " ✗"}</div>`;
      }).join("");
    }
    btns($("#cp-expr"), EX, e, (i) => { e = i; run(); });
    btns($("#cp-cond"), CO, c, (i) => { c = i; run(); });
    run();
  }

  /* ================= 9a. cobweb lab ================= */
  function cobweb() {
    const a = 100, c = 10;
    const sb = bindSlider("cw-b", (v) => v.toFixed(2), run), sd = bindSlider("cw-d", (v) => v.toFixed(2), run), sp = bindSlider("cw-p0", (v) => v, run);
    function run() {
      const b = sb.v, d = sd.v, p0 = sp.v;
      const ps = (a - c) / (b + d), qs = c + d * ps;
      const prices = [p0], pts = [];
      let p = p0;
      for (let t = 1; t <= 14; t++) {
        const q = c + d * p;
        pts.push([q, p]);
        p = (a - q) / b;
        pts.push([q, p]);
        prices.push(p);
        if (p < 0 || p > 400) break;
      }
      $("#cw-ps").textContent = ps.toFixed(2);
      $("#cw-ratio").textContent = (d / b).toFixed(2);
      const ratio = d / b;
      if (Math.abs(ratio - 1) < 1e-9) verdict($("#cw-msg"), "info", "d ≈ b: the price swings up and down by the same amount for ever, a <b>perpetual cycle</b>.");
      else if (ratio < 1) verdict($("#cw-msg"), "ok", "d &lt; b: supply reacts less than demand, so every swing is smaller. The price <b>converges</b> to equilibrium.");
      else verdict($("#cw-msg"), "no", "d &gt; b: supply over-reacts, so every swing is bigger. The price <b>explodes</b>" + (prices.some((x) => x < 0) ? " until it would turn negative and the loop's <code>break</code> stops the model." : "."));
      // cobweb diagram
      const W = 400, H = 360, L = 40, B = 34, T = 12, R = 12, QM = 110, PM = 130;
      const x = (q) => L + (q / QM) * (W - L - R), y = (pp) => H - B - (pp / PM) * (H - T - B);
      let s = `<defs><clipPath id="cw-clip"><rect x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}"/></clipPath></defs>`;
      s += `<line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="#334155"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="#334155"/>`;
      s += `<text x="${W - R}" y="${H - 8}" text-anchor="end" font-size="12" fill="#5d6676">Quantity</text><text x="${L - 6}" y="${T + 8}" text-anchor="end" font-size="12" fill="#5d6676">P</text>`;
      for (let v = 0; v <= 120; v += 40) s += `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="#5d6676">${v}</text>`;
      s += `<g clip-path="url(#cw-clip)">`;
      s += `<line x1="${x(0)}" y1="${y(a / b)}" x2="${x(a)}" y2="${y(0)}" stroke="#1d4ed8" stroke-width="3"/>`;
      s += `<line x1="${x(c)}" y1="${y(0)}" x2="${x(QM)}" y2="${y((QM - c) / d)}" stroke="#c2410c" stroke-width="3"/>`;
      s += `<polyline points="${pts.map(([q, pp]) => x(q) + "," + y(pp)).join(" ")}" fill="none" stroke="#1c2433" stroke-width="1.6" opacity=".85"/>`;
      pts.forEach(([q, pp], i) => { if (i % 2 === 1 && i < 10) s += `<circle cx="${x(q)}" cy="${y(pp)}" r="3" fill="#1c2433"/>`; });
      s += `</g>`;
      s += `<circle cx="${x(qs)}" cy="${y(ps)}" r="5" fill="#fff" stroke="#15803d" stroke-width="3"/>`;
      s += `<text x="${x(a) - 4}" y="${y(4)}" text-anchor="end" font-size="12" font-weight="700" fill="#1d4ed8">D</text><text x="${W - R - 4}" y="${Math.max(T + 12, y((QM - c) / d) + 14)}" text-anchor="end" font-size="12" font-weight="700" fill="#c2410c">S</text>`;
      $("#cw-chart").innerHTML = s;
      // time series
      const W2 = 400, H2 = 170, L2 = 34, B2 = 24, T2 = 10, R2 = 10, N = 14;
      const x2 = (t) => L2 + (t / N) * (W2 - L2 - R2), y2 = (pp) => H2 - B2 - (Math.max(0, Math.min(PM, pp)) / PM) * (H2 - T2 - B2);
      let h = `<line x1="${L2}" y1="${H2 - B2}" x2="${W2 - R2}" y2="${H2 - B2}" stroke="#334155"/><line x1="${L2}" y1="${T2}" x2="${L2}" y2="${H2 - B2}" stroke="#334155"/>`;
      h += `<line x1="${L2}" x2="${W2 - R2}" y1="${y2(ps)}" y2="${y2(ps)}" stroke="#15803d" stroke-dasharray="4 4"/><text x="${W2 - R2}" y="${y2(ps) - 4}" text-anchor="end" font-size="10" fill="#15803d">P*</text>`;
      h += `<polyline points="${prices.map((pp, t) => x2(t) + "," + y2(pp)).join(" ")}" fill="none" stroke="#0f766e" stroke-width="2"/>`;
      prices.forEach((pp, t) => { h += `<circle cx="${x2(t)}" cy="${y2(pp)}" r="3" fill="#0f766e"/>`; });
      h += `<text x="${W2 - R2}" y="${H2 - 6}" text-anchor="end" font-size="10" fill="#5d6676">period t</text><text x="${L2 + 4}" y="${T2 + 10}" font-size="10" fill="#5d6676">price</text>`;
      $("#cw-ts").innerHTML = h;
    }
    sb.init(); sd.init(); sp.init(); run();
  }

  /* ================= 9b. multiplier lab ================= */
  function multiplier() {
    const sm = bindSlider("mu-mpc", (v) => v.toFixed(2), () => draw(-1)), st = bindSlider("mu-tol", (v) => v.toFixed(1), () => draw(-1));
    const svg = $("#mu-chart"), W = 400, H = 300, L = 44, B = 32, T = 14, R = 12;
    let timer = null;
    function sim() {
      const mpc = sm.v, tol = st.v;
      let spending = 100, total = 0;
      const rounds = [];
      while (spending >= tol) { rounds.push({ before: total, add: spending }); total += spending; spending *= mpc; }
      return { mpc, tol, rounds, total, formula: 100 / (1 - mpc) };
    }
    function draw(n) {
      if (timer && n === -1) { clearInterval(timer); timer = null; }
      const s = sim(), N = n < 0 ? s.rounds.length : n;
      const top = Math.max(s.formula * 1.08, 220);
      const x = (i) => L + (i / Math.max(10, s.rounds.length)) * (W - L - R), y = (v) => H - B - (v / top) * (H - T - B);
      const bw = Math.max(1, (W - L - R) / Math.max(10, s.rounds.length) - 1);
      let h = `<line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="#334155"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="#334155"/>`;
      const step = top > 1200 ? 500 : top > 500 ? 200 : 100;
      for (let v = 0; v <= top; v += step) h += `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="#5d6676">${v}</text>`;
      h += `<line x1="${L}" x2="${W - R}" y1="${y(s.formula)}" y2="${y(s.formula)}" stroke="#b91c1c" stroke-dasharray="5 4"/><text x="${W - R}" y="${y(s.formula) - 5}" text-anchor="end" font-size="11" fill="#b91c1c">limit ${s.formula.toFixed(0)}</text>`;
      for (let i = 0; i < N; i++) {
        const r = s.rounds[i];
        h += `<rect x="${x(i)}" y="${y(r.before)}" width="${bw}" height="${H - B - y(r.before)}" fill="#cfe7e3"/>`;
        h += `<rect x="${x(i)}" y="${y(r.before + r.add)}" width="${bw}" height="${y(r.before) - y(r.before + r.add)}" fill="${i === N - 1 && n >= 0 ? "#c2410c" : "#0f766e"}"/>`;
      }
      h += `<text x="${W - R}" y="${H - 8}" text-anchor="end" font-size="11" fill="#5d6676">round →</text>`;
      h += `<rect x="${L + 8}" y="${T + 2}" width="10" height="10" fill="#0f766e"/><text x="${L + 22}" y="${T + 11}" font-size="10" fill="#5d6676">new spending this round</text><rect x="${L + 8}" y="${T + 18}" width="10" height="10" fill="#cfe7e3"/><text x="${L + 22}" y="${T + 27}" font-size="10" fill="#5d6676">total so far</text>`;
      svg.innerHTML = h;
      const tot = N ? s.rounds[N - 1].before + s.rounds[N - 1].add : 0;
      $("#mu-rounds").textContent = N;
      $("#mu-total").textContent = tot.toFixed(1);
      $("#mu-formula").textContent = s.formula.toFixed(1);
      if (N === s.rounds.length) verdict($("#mu-msg"), "info", `The loop stopped after ${N} rounds because the next round would add only ${(100 * Math.pow(s.mpc, N)).toFixed(2)} bn, below ${s.tol.toFixed(1)}. The loop's total (${tot.toFixed(1)}) gets closer to the formula's ${s.formula.toFixed(1)} as the stopping threshold shrinks. A higher MPC means more rounds and a bigger multiplier.`);
      else $("#mu-msg").innerHTML = "";
    }
    $("#mu-run").addEventListener("click", () => {
      if (timer) clearInterval(timer);
      const n = sim().rounds.length;
      let i = 0; draw(0);
      timer = setInterval(() => { i++; draw(i); if (i >= n) { clearInterval(timer); timer = null; draw(-1); } }, Math.max(30, Math.min(300, 3000 / n)));
    });
    sm.init(); st.init(); draw(-1);
  }

  /* ================= 9c. loan amortisation lab ================= */
  function amortise() {
    const sp = bindSlider("am-p", (v) => fmtNum(v), run), sr = bindSlider("am-r", (v) => v.toFixed(1), run), sy = bindSlider("am-y", (v) => v, run);
    function run() {
      const loan = sp.v, r = sr.v / 1200, n = sy.v * 12;
      const emi = loan * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);
      let bal = loan, m = 0;
      const yi = [], yp = [];
      while (bal > 0.01 && m < 1000) {
        m++;
        const int = bal * r, prin = Math.min(emi - int, bal);
        bal -= prin;
        const yr = Math.floor((m - 1) / 12);
        yi[yr] = (yi[yr] || 0) + int; yp[yr] = (yp[yr] || 0) + prin;
      }
      const totInt = yi.reduce((s, v) => s + v, 0);
      $("#am-emi").textContent = fmtNum(emi, 0);
      $("#am-int").textContent = fmtNum(totInt, 0);
      $("#am-share").textContent = (100 * totInt / (totInt + loan)).toFixed(0) + "%";
      const f1 = yi[0] / (yi[0] + yp[0]), fl = yi[yi.length - 1] / (yi[yi.length - 1] + yp[yp.length - 1]);
      $("#am-msg").innerHTML = `The <code>while</code> loop ran ${m} times (one per month). In year 1, <b>${(100 * f1).toFixed(0)}%</b> of what you pay is interest; in the final year only <b>${(100 * fl).toFixed(0)}%</b>, because interest is charged on a shrinking balance.`;
      const W = 400, H = 300, L = 54, B = 32, T = 30, R = 10, N = yi.length;
      const top = 12 * emi * 1.05;
      const y = (v) => H - B - (v / top) * (H - T - B), bw = (W - L - R) / N;
      let h = `<line x1="${L}" y1="${H - B}" x2="${W - R}" y2="${H - B}" stroke="#334155"/><line x1="${L}" y1="${T}" x2="${L}" y2="${H - B}" stroke="#334155"/>`;
      for (let k = 0; k <= 4; k++) { const v = (top / 1.05) * k / 4; h += `<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10" fill="#5d6676">${v >= 1e6 ? (v / 1e6).toFixed(1) + "m" : Math.round(v / 1000) + "k"}</text>`; }
      for (let i = 0; i < N; i++) {
        const X = L + i * bw + Math.min(3, bw * 0.15), w = Math.max(1, bw - 2 * Math.min(3, bw * 0.15));
        h += `<rect class="bar" x="${X}" y="${y(yp[i])}" width="${w}" height="${H - B - y(yp[i])}" fill="#0f766e"/>`;
        h += `<rect class="bar" x="${X}" y="${y(yp[i] + yi[i])}" width="${w}" height="${y(yp[i]) - y(yp[i] + yi[i])}" fill="#c2410c"/>`;
        if (N <= 12 || i % Math.ceil(N / 10) === 0) h += `<text x="${X + w / 2}" y="${H - B + 14}" text-anchor="middle" font-size="10" fill="#5d6676">${i + 1}</text>`;
      }
      h += `<text x="${W - R}" y="${H - 4}" text-anchor="end" font-size="10" fill="#5d6676">year</text>`;
      h += `<rect x="${L + 6}" y="8" width="10" height="10" fill="#c2410c"/><text x="${L + 20}" y="17" font-size="11" fill="#5d6676">interest</text><rect x="${L + 80}" y="8" width="10" height="10" fill="#0f766e"/><text x="${L + 94}" y="17" font-size="11" fill="#5d6676">principal repaid (paid each year)</text>`;
      $("#am-chart").innerHTML = h;
    }
    sp.init(); sr.init(); sy.init(); run();
  }

  /* ================= 10. bug hunt ================= */
  function bugs() {
    const B = [
      ['if inflation > 10\n    print("tighten")', "<b>SyntaxError</b>: expected ':'. An <code>if</code> line must end with a colon.", "if inflation > 10:"],
      ['if gdp_growth < 0:\nprint("recession")', "<b>IndentationError</b>: expected an indented block after 'if' statement.", '    print("recession")    # indent by 4 spaces'],
      ["if income > 600_000:\n    rate = 0.05\nelif income > 2_200_000:\n    rate = 0.25", "No error, but nobody ever gets 25%: anyone above 2.2 million is already caught by the first test.", "test income > 2_200_000 first"],
      ['if country == "Pakistan" or "India":\n    print("South Asia")', 'Always prints. Python reads it as <code>(country == "Pakistan") or "India"</code>, and non-empty text is truthy.', 'if country in ("Pakistan", "India"):'],
      ["year = 2024\nwhile year < 2030:\n    print(year)", "An <b>infinite loop</b>: <code>year</code> never changes, so <code>year &lt; 2030</code> stays True for ever.", "year += 1    # inside the loop"],
      ["for year in range(2020, 2024):\n    print(year)", "No error, but 2024 is missing: range() stops <i>before</i> the stop value.", "range(2020, 2025)"],
      ["for x in sales:\n    total = 0\n    total += x\nprint(total)", "Prints only the last month: <code>total</code> is reset to 0 in every round.", "total = 0    # above the loop"],
      ["gdp = [348.3, 374.7, 340.6]\nfor i in len(gdp):\n    print(gdp[i])", "<b>TypeError</b>: 'int' object is not iterable. <code>len()</code> gives one number, not a sequence.", "for x in gdp:    # or range(len(gdp))"],
      ['total = 0\nfor x in sales:\n    total += x\n    print("Total:", total)', "Prints a running total every round, because the print is indented inside the loop.", 'print("Total:", total)    # no indent'],
      ["prices = [120, -5, -3, 80]\nfor p in prices:\n    if p < 0:\n        prices.remove(p)\nprint(prices)", "Prints <code>[120, -3, 80]</code>: removing items from a list while looping over it makes Python skip the next item.", "prices = [p for p in prices if p >= 0]"],
    ];
    $("#bugs").innerHTML = B.map(([c, why, fix]) => `<div class="bug" tabindex="0" role="button"><pre class="code">${hl(c)}</pre><div class="ans"><div class="verdict no" style="margin:0 0 .4rem">${why}</div>Fix: <code>${esc(fix)}</code></div><div class="hint" style="font-size:.8rem;color:var(--muted)">What goes wrong? Click to check.</div></div>`).join("");
    $$(".bug").forEach((b) => {
      const tog = () => { b.classList.toggle("open"); $(".hint", b).style.display = b.classList.contains("open") ? "none" : ""; };
      b.addEventListener("click", tog); b.addEventListener("keydown", (e) => { if (e.key === "Enter") tog(); });
    });
  }

  /* ================= 11. quiz ================= */
  function quiz() {
    const Q = [
      ["<code>x = 15</code>. What does this print?<br><code>if x &gt; 10: print(\"A\")</code> · <code>elif x &gt; 5: print(\"B\")</code> · <code>else: print(\"C\")</code>", ["A", "A and B", "B", "C"], 0, "Only the first True branch runs; the elif is never checked."],
      ["How many times does <code>for i in range(2, 10, 3):</code> run?", ["2", "3", "4", "8"], 1, "i = 2, 5, 8. The next value, 11, is past the stop."],
      ["What is <code>list(range(5))</code>?", ["[1, 2, 3, 4, 5]", "[0, 1, 2, 3, 4]", "[0, 1, 2, 3, 4, 5]"], 1, "It starts at 0 and stops before 5."],
      ["Which value is <b>falsy</b>?", ['"0"', "[0]", "0.0", '" "'], 2, "Zero is falsy. Any non-empty text or list is truthy, even \"0\" and [0]."],
      ["What does <code>break</code> do?", ["Skips to the next round of the loop", "Leaves the loop immediately", "Stops the whole program"], 1, "continue skips a round; break leaves the loop, and the code after the loop still runs."],
      ["<code>n = 1</code>, then <code>while n &lt; 100: n *= 2</code>. What is <code>n</code> afterwards?", ["64", "100", "128", "256"], 2, "1, 2, 4, …, 64 is still below 100, so one more round gives 128."],
      ['<code>country = "UK"</code>. Does <code>if country == "Pakistan" or "India":</code> run its block?', ["No", "Yes", "It raises an error"], 1, "\"India\" on its own is truthy, so the whole condition is truthy."],
      ["What is <code>[p * 2 for p in [1, 2, 3] if p &gt; 1]</code>?", ["[2, 4, 6]", "[4, 6]", "[1, 4, 6]", "[2, 3]"], 1, "Keep 2 and 3, then double them."],
      ['<code>growth = 3</code>. What is <code>"boom" if growth &gt; 3 else "slow"</code>?', ['"boom"', '"slow"', "True"], 1, "3 > 3 is False, so the value after else is used."],
      ["You add interest every year until a balance reaches a target, but you don't know how many years that takes. Which fits best?", ["for with range()", "while", "a list comprehension"], 1, "while is for \"repeat until a condition changes\"."],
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
    const parts = [chrome, market, tax, loan, truthy, loopPatterns, rangeLine, whileDouble, control, nested, comprehension, cobweb, multiplier, amortise, bugs, quiz];
    parts.forEach((f) => { try { f(); } catch (e) { console.error("[unit22] " + f.name + " failed:", e); } });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();
