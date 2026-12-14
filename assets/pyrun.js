/* Real Python in the browser (Pyodide) for editable code cells,
   plus highlighting for static code blocks. */
(function () {
  "use strict";
  const PYODIDE_URL = "https://cdn.jsdelivr.net/pyodide/v0.26.4/full/pyodide.js";
  let pyPromise = null;

  function loadScript(src) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = src; s.onload = res; s.onerror = () => rej(new Error("Could not load " + src));
      document.head.appendChild(s);
    });
  }
  function getPython() {
    if (!pyPromise) {
      pyPromise = (async () => {
        await loadScript(PYODIDE_URL);
        const py = await window.loadPyodide();
        await py.runPythonAsync(`
import builtins
def _make_input(values):
    queue = list(values)
    def _input(prompt=""):
        if not queue:
            raise EOFError("input() needs a value: type one in the 'Inputs' box above the output")
        v = str(queue.pop(0))
        print(f"{prompt}{v}")
        return v
    return _input
`);
        return py;
      })();
      pyPromise.catch(() => { pyPromise = null; });
    }
    return pyPromise;
  }
  window.getPython = getPython;

  function cleanError(msg) {
    const lines = String(msg).trim().split("\n");
    let lineNo = null;
    for (const l of lines) {
      const m = l.match(/File "<exec>", line (\d+)/);
      if (m) lineNo = m[1];
    }
    const last = lines[lines.length - 1];
    return (lineNo ? "Line " + lineNo + " → " : "") + last;
  }

  function buildCell(el) {
    const code = el.querySelector("textarea") ? el.querySelector("textarea").value : el.textContent;
    const original = code.replace(/^\n/, "").replace(/\s+$/, "");
    const title = el.dataset.title || "Try it in Python";
    const inputs = el.dataset.inputs;
    const needsInput = inputs !== undefined || /\binput\(/.test(original);
    el.innerHTML = "";
    el.classList.add("pycell");
    el.innerHTML = `
      <div class="pycell-head"><span class="dot"></span><span class="title">${PyMini.esc(title)}</span>
        <button class="btn small" data-act="reset" title="Restore the original code">Reset</button>
        <button class="btn small primary" data-act="run" title="Ctrl+Enter">▶ Run</button></div>
      <div class="editor"><pre aria-hidden="true"></pre><textarea spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="Python code editor"></textarea></div>
      ${needsInput ? `<div class="pycell-inputs">Inputs <input type="text" value="${PyMini.esc(inputs || "")}" placeholder="values for input(), separated by |"></div>` : ""}
      <div class="pycell-out" aria-live="polite"></div>`;
    const ta = el.querySelector("textarea");
    const pre = el.querySelector(".editor pre");
    const out = el.querySelector(".pycell-out");
    const inp = el.querySelector(".pycell-inputs input");
    ta.value = original;
    const sync = () => {
      pre.innerHTML = PyMini.highlight(ta.value) + "\n";
      ta.style.height = pre.scrollHeight + "px";
    };
    ta.addEventListener("input", sync);
    ta.addEventListener("scroll", () => { pre.scrollLeft = ta.scrollLeft; });
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const s = ta.selectionStart;
        ta.setRangeText("    ", s, ta.selectionEnd, "end"); sync();
      } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault(); run();
      }
    });
    sync();
    // ensure height is right once fonts load
    if (document.fonts) document.fonts.ready.then(sync);

    async function run() {
      const btn = el.querySelector('[data-act="run"]');
      btn.disabled = true;
      out.innerHTML = "";
      let first = !window.__pyReady;
      if (first) out.innerHTML = '<span class="info">Starting Python in your browser… (first run takes 5–15 seconds)</span>\n';
      try {
        const py = await getPython();
        window.__pyReady = true;
        if (first) out.innerHTML = "";
        const lines = [];
        const push = (s, cls) => {
          const span = document.createElement("span");
          if (cls) span.className = cls;
          span.textContent = s + "\n";
          out.appendChild(span);
        };
        py.setStdout({ batched: (s) => push(s) });
        py.setStderr({ batched: (s) => push(s, "err") });
        const ns = py.globals.get("dict")();
        const values = inp ? inp.value.split("|").map((v) => v.trim()).filter((v, i, a) => !(v === "" && a.length === 1)) : [];
        const mk = py.globals.get("_make_input");
        const builtins = py.pyimport("builtins");
        builtins.input = mk(py.toPy(values));
        try {
          await py.runPythonAsync(ta.value, { globals: ns });
          if (!out.textContent.trim()) push("(no output — add a print() to see a result)", "info");
        } catch (err) {
          push(cleanError(err.message), "err");
        } finally {
          ns.destroy && ns.destroy();
        }
      } catch (e) {
        out.innerHTML = '<span class="err">Could not start Python: ' + PyMini.esc(e.message) + ". Check your internet connection and try again.</span>";
      } finally {
        btn.disabled = false;
      }
    }
    el.querySelector('[data-act="run"]').addEventListener("click", run);
    el.querySelector('[data-act="reset"]').addEventListener("click", () => { ta.value = original; sync(); out.innerHTML = ""; });
  }

  function init() {
    document.querySelectorAll("pre.code").forEach((p) => { p.innerHTML = PyMini.highlight(p.textContent.replace(/^\n/, "")); });
    document.querySelectorAll("div[data-py]").forEach(buildCell);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
