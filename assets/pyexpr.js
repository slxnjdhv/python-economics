/* Mini Python expression engine for the teaching widgets.
   Supports int/float/str/bool/None literals, names, arithmetic, comparisons,
   and/or/not, in, is, and a few built-in calls. Values are {t, v}. */
(function (global) {
  "use strict";

  class PyError extends Error {
    constructor(type, msg) { super(msg); this.pytype = type; }
    toString() { return this.pytype + ": " + this.message; }
  }

  const V = {
    int: (v) => ({ t: "int", v: Math.trunc(v) }),
    float: (v) => ({ t: "float", v }),
    str: (v) => ({ t: "str", v }),
    bool: (v) => ({ t: "bool", v: !!v }),
    none: () => ({ t: "NoneType", v: null }),
    type: (name) => ({ t: "type", v: name }),
  };

  /* ---------- repr / str ---------- */
  function floatRepr(x) {
    if (Number.isNaN(x)) return "nan";
    if (!Number.isFinite(x)) return x > 0 ? "inf" : "-inf";
    if (x === 0) return Object.is(x, -0) ? "-0.0" : "0.0";
    const ex = x.toExponential(); // shortest round-trip digits
    const m = ex.match(/^(-?)(\d)(?:\.(\d+))?e([+-]\d+)$/);
    const sign = m[1], digits = m[2] + (m[3] || ""), exp = parseInt(m[4], 10);
    if (exp >= -4 && exp < 16) {
      let s;
      if (exp >= 0) {
        const intPart = digits.slice(0, exp + 1).padEnd(exp + 1, "0");
        const frac = digits.slice(exp + 1);
        s = intPart + "." + (frac || "0");
      } else {
        s = "0." + "0".repeat(-exp - 1) + digits;
      }
      return sign + s;
    }
    const mant = digits.length > 1 ? digits[0] + "." + digits.slice(1) : digits;
    const e = Math.abs(exp) < 10 ? "0" + Math.abs(exp) : String(Math.abs(exp));
    return sign + mant + "e" + (exp < 0 ? "-" : "+") + e;
  }
  function strRepr(s) {
    const q = s.includes("'") && !s.includes('"') ? '"' : "'";
    let body = s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/\t/g, "\\t");
    if (q === "'") body = body.replace(/'/g, "\\'");
    return q + body + q;
  }
  function repr(val) {
    switch (val.t) {
      case "int": return String(val.v);
      case "float": return floatRepr(val.v);
      case "str": return strRepr(val.v);
      case "bool": return val.v ? "True" : "False";
      case "NoneType": return "None";
      case "type": return "<class '" + val.v + "'>";
    }
    return String(val.v);
  }
  function str(val) { return val.t === "str" ? val.v : repr(val); }
  function truthy(val) {
    if (val.t === "NoneType") return false;
    if (val.t === "str") return val.v.length > 0;
    if (val.t === "type") return true;
    return !!val.v;
  }

  /* ---------- tokenizer ---------- */
  const KEYWORDS = new Set(["and", "or", "not", "in", "is", "True", "False", "None"]);
  function tokenize(src) {
    const toks = [];
    const re = /\s*(?:(\d[\d_]*\.?[\d_]*(?:[eE][+-]?\d+)?|\.\d[\d_]*(?:[eE][+-]?\d+)?)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')|([A-Za-z_][A-Za-z0-9_]*)|(\*\*|\/\/|==|!=|<=|>=|[-+*\/%<>(),=]))/y;
    let pos = 0;
    src = src.replace(/\s+$/, "");
    while (pos < src.length) {
      re.lastIndex = pos;
      const m = re.exec(src);
      if (!m || m[0].length === 0) {
        throw new PyError("SyntaxError", "invalid syntax near '" + src.slice(pos).trim().slice(0, 12) + "'");
      }
      pos = re.lastIndex;
      if (m[1] !== undefined) {
        const raw = m[1].replace(/_/g, "");
        const isFloat = /[.eE]/.test(raw);
        toks.push({ k: "num", raw: m[1], val: isFloat ? V.float(parseFloat(raw)) : V.int(parseInt(raw, 10)) });
      } else if (m[2] !== undefined) {
        const inner = m[2].slice(1, -1).replace(/\\n/g, "\n").replace(/\\t/g, "\t").replace(/\\(['"\\])/g, "$1");
        toks.push({ k: "str", raw: m[2], val: V.str(inner) });
      } else if (m[3] !== undefined) {
        toks.push({ k: KEYWORDS.has(m[3]) ? "kw" : "name", raw: m[3] });
      } else {
        toks.push({ k: "op", raw: m[4] });
      }
    }
    return toks;
  }

  /* ---------- parser (Python precedence) ---------- */
  function parse(src) {
    const toks = tokenize(src);
    let i = 0;
    const peek = () => toks[i];
    const isOp = (raw) => toks[i] && (toks[i].k === "op" || toks[i].k === "kw") && toks[i].raw === raw;
    const eat = (raw) => {
      if (!isOp(raw)) throw new PyError("SyntaxError", "expected '" + raw + "'");
      return toks[i++];
    };

    function orExpr() {
      let l = andExpr();
      while (isOp("or")) { i++; l = { k: "boolop", op: "or", l, r: andExpr() }; }
      return l;
    }
    function andExpr() {
      let l = notExpr();
      while (isOp("and")) { i++; l = { k: "boolop", op: "and", l, r: notExpr() }; }
      return l;
    }
    function notExpr() {
      if (isOp("not")) { i++; return { k: "un", op: "not", x: notExpr() }; }
      return comparison();
    }
    function comparison() {
      let l = arith();
      for (;;) {
        let op = null;
        if (peek() && ["==", "!=", "<", ">", "<=", ">="].includes(peek().raw) && peek().k === "op") { op = peek().raw; i++; }
        else if (isOp("in")) { op = "in"; i++; }
        else if (isOp("not") && toks[i + 1] && toks[i + 1].raw === "in") { op = "not in"; i += 2; }
        else if (isOp("is")) { i++; if (isOp("not")) { i++; op = "is not"; } else op = "is"; }
        if (!op) break;
        l = { k: "bin", op, l, r: arith() };
      }
      return l;
    }
    function arith() {
      let l = term();
      while (peek() && peek().k === "op" && (peek().raw === "+" || peek().raw === "-")) {
        const op = toks[i++].raw; l = { k: "bin", op, l, r: term() };
      }
      return l;
    }
    function term() {
      let l = unary();
      while (peek() && peek().k === "op" && ["*", "/", "//", "%"].includes(peek().raw)) {
        const op = toks[i++].raw; l = { k: "bin", op, l, r: unary() };
      }
      return l;
    }
    function unary() {
      if (peek() && peek().k === "op" && (peek().raw === "-" || peek().raw === "+")) {
        const op = toks[i++].raw; return { k: "un", op, x: unary() };
      }
      return power();
    }
    function power() {
      const base = atom();
      if (peek() && peek().k === "op" && peek().raw === "**") {
        i++; return { k: "bin", op: "**", l: base, r: unary() };
      }
      return base;
    }
    function atom() {
      const t = peek();
      if (!t) throw new PyError("SyntaxError", "unexpected end of expression");
      if (t.k === "num" || t.k === "str") {
        i++;
        // implicit string concatenation "a" "b"
        if (t.k === "str" && peek() && peek().k === "str") {
          let s = t.val.v, raw = t.raw;
          while (peek() && peek().k === "str") { s += peek().val.v; raw += " " + peek().raw; i++; }
          return { k: "lit", val: V.str(s) };
        }
        return { k: "lit", val: t.val };
      }
      if (t.k === "kw" && (t.raw === "True" || t.raw === "False")) { i++; return { k: "lit", val: V.bool(t.raw === "True") }; }
      if (t.k === "kw" && t.raw === "None") { i++; return { k: "lit", val: V.none() }; }
      if (t.k === "name") {
        i++;
        if (isOp("(")) {
          i++;
          const args = [];
          if (!isOp(")")) {
            args.push(orExpr());
            while (isOp(",")) { i++; args.push(orExpr()); }
          }
          eat(")");
          return { k: "call", fn: t.raw, args };
        }
        return { k: "name", name: t.raw };
      }
      if (isOp("(")) { i++; const x = orExpr(); eat(")"); return { k: "paren", x }; }
      throw new PyError("SyntaxError", "invalid syntax at '" + t.raw + "'");
    }
    const tree = orExpr();
    if (i < toks.length) throw new PyError("SyntaxError", "invalid syntax at '" + toks[i].raw + "'");
    return tree;
  }

  /* ---------- operations ---------- */
  const isNum = (x) => x.t === "int" || x.t === "float" || x.t === "bool";
  const numV = (x) => (x.t === "bool" ? (x.v ? 1 : 0) : x.v);
  function mkNum(v, asFloat) { return asFloat ? V.float(v) : V.int(v); }
  function tname(x) { return x.t; }
  function unsupported(op, a, b) {
    return new PyError("TypeError", "unsupported operand type(s) for " + op + ": '" + tname(a) + "' and '" + tname(b) + "'");
  }

  function binop(op, a, b) {
    switch (op) {
      case "+":
        if (isNum(a) && isNum(b)) return mkNum(numV(a) + numV(b), a.t === "float" || b.t === "float");
        if (a.t === "str" && b.t === "str") return V.str(a.v + b.v);
        if (a.t === "str") throw new PyError("TypeError", 'can only concatenate str (not "' + tname(b) + '") to str');
        throw unsupported("+", a, b);
      case "-": case "*": case "/": case "//": case "%": case "**": {
        if (op === "*" && a.t === "str" && (b.t === "int" || b.t === "bool")) return V.str(a.v.repeat(Math.max(0, numV(b))));
        if (op === "*" && b.t === "str" && (a.t === "int" || a.t === "bool")) return V.str(b.v.repeat(Math.max(0, numV(a))));
        if (op === "*" && (a.t === "str" || b.t === "str")) {
          const other = a.t === "str" ? b : a;
          throw new PyError("TypeError", "can't multiply sequence by non-int of type '" + tname(other) + "'");
        }
        if (!(isNum(a) && isNum(b))) throw unsupported(op === "**" ? "** or pow()" : op, a, b);
        const x = numV(a), y = numV(b);
        const fl = a.t === "float" || b.t === "float";
        if ((op === "/" || op === "//" || op === "%") && y === 0) {
          throw new PyError("ZeroDivisionError", op === "/" ? "division by zero" : fl ? "float " + (op === "%" ? "modulo" : "floor division") + " by zero" : "integer " + (op === "%" ? "modulo" : "division or modulo") + " by zero");
        }
        if (op === "-") return mkNum(x - y, fl);
        if (op === "*") return mkNum(x * y, fl);
        if (op === "/") return V.float(x / y);
        if (op === "//") return mkNum(Math.floor(x / y), fl);
        if (op === "%") return mkNum(x - y * Math.floor(x / y), fl);
        if (op === "**") {
          if (!fl && y < 0) return V.float(Math.pow(x, y));
          return mkNum(Math.pow(x, y), fl);
        }
      }
      case "==": return V.bool(eq(a, b));
      case "!=": return V.bool(!eq(a, b));
      case "<": case ">": case "<=": case ">=": {
        let x, y;
        if (isNum(a) && isNum(b)) { x = numV(a); y = numV(b); }
        else if (a.t === "str" && b.t === "str") { x = a.v; y = b.v; }
        else throw new PyError("TypeError", "'" + op + "' not supported between instances of '" + tname(a) + "' and '" + tname(b) + "'");
        return V.bool(op === "<" ? x < y : op === ">" ? x > y : op === "<=" ? x <= y : x >= y);
      }
      case "in": case "not in": {
        if (b.t !== "str") throw new PyError("TypeError", "argument of type '" + tname(b) + "' is not iterable");
        if (a.t !== "str") throw new PyError("TypeError", "'in <string>' requires string as left operand, not " + tname(a));
        const r = b.v.includes(a.v);
        return V.bool(op === "in" ? r : !r);
      }
      case "is": return V.bool(same(a, b));
      case "is not": return V.bool(!same(a, b));
    }
    throw new PyError("SyntaxError", "unknown operator " + op);
  }
  function eq(a, b) {
    if (isNum(a) && isNum(b)) return numV(a) === numV(b);
    return a.t === b.t && a.v === b.v;
  }
  function same(a, b) {
    if (a.t === "NoneType" || b.t === "NoneType") return a.t === b.t;
    if (a.t === "bool" && b.t === "bool") return a.v === b.v;
    return a.t === b.t && a.v === b.v && (a.t !== "float");
  }
  function unop(op, x) {
    if (op === "not") return V.bool(!truthy(x));
    if (!isNum(x)) throw new PyError("TypeError", "bad operand type for unary " + op + ": '" + tname(x) + "'");
    const v = numV(x);
    return mkNum(op === "-" ? -v : v, x.t === "float");
  }

  function pyRound(x, nd) {
    if (nd === undefined) {
      const f = Math.floor(x), d = x - f;
      if (d === 0.5) return f % 2 === 0 ? f : f + 1;
      return Math.round(x);
    }
    const s = x.toFixed(nd);
    return parseFloat(s);
  }

  const BUILTINS = {
    int(args) {
      const x = args[0];
      if (!x) return V.int(0);
      if (x.t === "int" || x.t === "bool") return V.int(numV(x));
      if (x.t === "float") {
        if (!Number.isFinite(x.v)) throw new PyError("OverflowError", "cannot convert float infinity to integer");
        return V.int(Math.trunc(x.v));
      }
      if (x.t === "str") {
        const s = x.v.trim();
        if (/^[+-]?\d+(_\d+)*$/.test(s)) return V.int(parseInt(s.replace(/_/g, ""), 10));
        throw new PyError("ValueError", "invalid literal for int() with base 10: " + strRepr(x.v));
      }
      throw new PyError("TypeError", "int() argument must be a string or a number, not '" + tname(x) + "'");
    },
    float(args) {
      const x = args[0];
      if (!x) return V.float(0);
      if (isNum(x)) return V.float(numV(x));
      if (x.t === "str") {
        const s = x.v.trim().toLowerCase();
        if (/^[+-]?(\d+(_\d+)*\.?\d*|\.\d+)(e[+-]?\d+)?$/.test(s)) return V.float(parseFloat(s.replace(/_/g, "")));
        if (/^[+-]?(inf|infinity)$/.test(s)) return V.float(s.startsWith("-") ? -Infinity : Infinity);
        if (/^[+-]?nan$/.test(s)) return V.float(NaN);
        throw new PyError("ValueError", "could not convert string to float: " + strRepr(x.v));
      }
      throw new PyError("TypeError", "float() argument must be a string or a real number, not '" + tname(x) + "'");
    },
    str(args) { return V.str(args[0] ? str(args[0]) : ""); },
    bool(args) { return V.bool(args[0] ? truthy(args[0]) : false); },
    type(args) { return V.type(args[0].t); },
    abs(args) {
      const x = args[0];
      if (!isNum(x)) throw new PyError("TypeError", "bad operand type for abs(): '" + tname(x) + "'");
      return mkNum(Math.abs(numV(x)), x.t === "float");
    },
    round(args) {
      const x = args[0];
      if (!isNum(x)) throw new PyError("TypeError", "type " + tname(x) + " doesn't define __round__ method");
      if (args.length < 2 || args[1].t === "NoneType") return V.int(pyRound(numV(x)));
      const r = pyRound(numV(x), numV(args[1]));
      return x.t === "float" ? V.float(r) : V.int(r);
    },
    len(args) {
      const x = args[0];
      if (x.t !== "str") throw new PyError("TypeError", "object of type '" + tname(x) + "' has no len()");
      return V.int(x.v.length);
    },
    isinstance(args) { return V.bool(args[1] && args[1].t === "type" && args[0].t === args[1].v); },
  };
  const TYPE_NAMES = { int: 1, float: 1, str: 1, bool: 1 };

  function lookup(name, env) {
    if (env && Object.prototype.hasOwnProperty.call(env, name)) return env[name];
    if (TYPE_NAMES[name]) return V.type(name);
    throw new PyError("NameError", "name '" + name + "' is not defined");
  }

  function evaluate(node, env) {
    switch (node.k) {
      case "lit": return node.val;
      case "name": return lookup(node.name, env);
      case "paren": return evaluate(node.x, env);
      case "un": return unop(node.op, evaluate(node.x, env));
      case "bin": return binop(node.op, evaluate(node.l, env), evaluate(node.r, env));
      case "boolop": {
        const l = evaluate(node.l, env);
        if (node.op === "and") return truthy(l) ? evaluate(node.r, env) : l;
        return truthy(l) ? l : evaluate(node.r, env);
      }
      case "call": {
        const f = BUILTINS[node.fn];
        if (!f) {
          if (env && env[node.fn]) throw new PyError("TypeError", "'" + env[node.fn].t + "' object is not callable");
          throw new PyError("NameError", "name '" + node.fn + "' is not defined");
        }
        return f(node.args.map((a) => evaluate(a, env)));
      }
    }
  }

  /* ---------- step-by-step reduction (for the precedence animator) ---------- */
  function clone(n) { return JSON.parse(JSON.stringify(n)); }
  // Find the next node to reduce (Python evaluation order) and return a path.
  function nextReducible(node) {
    switch (node.k) {
      case "lit": return null;
      case "name": return { node, path: [] };
      case "paren": {
        if (node.x.k === "lit") return { node, path: [], silent: true };
        const r = nextReducible(node.x); if (r) { r.path.unshift("x"); return r; }
        return null;
      }
      case "un": {
        if (node.x.k !== "lit") { const r = nextReducible(node.x); r.path.unshift("x"); return r; }
        return { node, path: [] };
      }
      case "bin": {
        if (node.l.k !== "lit") { const r = nextReducible(node.l); r.path.unshift("l"); return r; }
        if (node.r.k !== "lit") { const r = nextReducible(node.r); r.path.unshift("r"); return r; }
        return { node, path: [] };
      }
      case "boolop": {
        if (node.l.k !== "lit") { const r = nextReducible(node.l); r.path.unshift("l"); return r; }
        const lt = truthy(node.l.val);
        if ((node.op === "and" && !lt) || (node.op === "or" && lt)) return { node, path: [], short: true };
        if (node.r.k !== "lit") { const r = nextReducible(node.r); r.path.unshift("r"); return r; }
        return { node, path: [] };
      }
      case "call": {
        for (let a = 0; a < node.args.length; a++) {
          if (node.args[a].k !== "lit") { const r = nextReducible(node.args[a]); r.path.unshift("args", a); return r; }
        }
        return { node, path: [] };
      }
    }
    return null;
  }
  function reduceNode(n, env) {
    if (n.k === "paren") return n.x;
    if (n.k === "boolop") {
      const lt = truthy(n.l.val);
      if (n.op === "and") return lt ? n.r : n.l;
      return lt ? n.l : n.r;
    }
    return { k: "lit", val: evaluate(n, env) };
  }
  function getAt(root, path) { let n = root; for (const p of path) n = n[p]; return n; }
  function setAt(root, path, val) {
    if (path.length === 0) return val;
    let n = root; for (let j = 0; j < path.length - 1; j++) n = n[path[j]];
    n[path[path.length - 1]] = val; return root;
  }
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  function render(node, markPath, newPath, here) {
    here = here || [];
    const same = (p) => p && p.length === here.length && p.every((x, j) => x === here[j]);
    let s;
    switch (node.k) {
      case "lit": s = esc(repr(node.val)); break;
      case "name": s = esc(node.name); break;
      case "paren": s = "(" + render(node.x, markPath, newPath, here.concat("x")) + ")"; break;
      case "un": s = (node.op === "not" ? "not " : node.op) + render(node.x, markPath, newPath, here.concat("x")); break;
      case "bin": case "boolop":
        s = render(node.l, markPath, newPath, here.concat("l")) + " " + esc(node.op) + " " + render(node.r, markPath, newPath, here.concat("r")); break;
      case "call": s = node.fn + "(" + node.args.map((a, j) => render(a, markPath, newPath, here.concat("args", j))).join(", ") + ")"; break;
    }
    if (same(markPath)) return "<mark>" + s + "</mark>";
    if (same(newPath)) return '<span class="newval">' + s + "</span>";
    return s;
  }
  function plain(node) { return render(node).replace(/<[^>]+>/g, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"); }
  // Returns array of {html, mark, explain, newHtml}
  function steps(src, env) {
    let tree = parse(src);
    const out = [];
    let guard = 0;
    for (;;) {
      let r = nextReducible(tree);
      while (r && r.silent) { tree = setAt(tree, r.path, reduceNode(getAt(tree, r.path), env)); r = nextReducible(tree); }
      if (!r || guard++ > 60) break;
      const target = getAt(tree, r.path);
      const before = render(tree, r.path, null);
      const piece = plain(target);
      const reduced = reduceNode(clone(target), env);
      let explain;
      if (target.k === "name") explain = "Look up the variable <code>" + target.name + "</code> → " + esc(repr(reduced.val));
      else if (r.short) explain = "<code>" + esc(piece) + "</code>: the left side already decides the answer, so Python skips the right side (short-circuit) → " + esc(plain(reduced));
      else explain = "<code>" + esc(piece) + "</code> → " + esc(reduced.k === "lit" ? repr(reduced.val) : plain(reduced));
      tree = setAt(tree, r.path, reduced);
      // collapse any parens around a literal
      let s2 = nextReducible(tree);
      while (s2 && s2.silent) { tree = setAt(tree, s2.path, reduceNode(getAt(tree, s2.path), env)); s2 = nextReducible(tree); }
      // find where the new value now sits (a collapsed paren may have shortened the path)
      let np = r.path.slice();
      const isLitAt = (p) => { try { const n = getAt(tree, p); return n && n.k === "lit"; } catch (e) { return false; } };
      while (np.length && !isLitAt(np)) np.pop();
      out.push({ before, explain, after: render(tree, null, np) });
    }
    return { steps: out, result: tree.k === "lit" ? tree.val : evaluate(tree, env) };
  }

  /* ---------- statements (for the memory widget) ---------- */
  function runStatement(line, env) {
    line = line.replace(/#.*$/, "").trim();
    if (!line) return { kind: "empty" };
    const m = line.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*(\+|-|\*\*|\*|\/\/|\/|%)?=(?!=)\s*(.+)$/);
    if (m) {
      const name = m[1];
      if (KEYWORDS.has(name) || ["if", "for", "while", "class", "def", "import", "return", "else", "elif", "print"].includes(name)) {
        throw new PyError("SyntaxError", "'" + name + "' is a Python keyword and cannot be a variable name");
      }
      let val = evaluate(parse(m[3]), env);
      if (m[2]) val = binop(m[2], lookup(name, env), val);
      const existed = Object.prototype.hasOwnProperty.call(env, name);
      env[name] = val;
      return { kind: "assign", name, val, existed };
    }
    if (/^\d/.test(line) && /=/.test(line) && !/==/.test(line)) {
      throw new PyError("SyntaxError", "a variable name cannot start with a digit");
    }
    const pm = line.match(/^print\((.*)\)$/);
    if (pm) {
      const parts = pm[1].trim() ? splitArgs(pm[1]) : [];
      return { kind: "print", text: parts.map((p) => str(evaluate(parse(p), env))).join(" ") };
    }
    return { kind: "expr", val: evaluate(parse(line), env) };
  }
  function splitArgs(s) {
    const out = []; let depth = 0, cur = "", q = null;
    for (const ch of s) {
      if (q) { cur += ch; if (ch === q) q = null; continue; }
      if (ch === "'" || ch === '"') { q = ch; cur += ch; continue; }
      if (ch === "(") depth++;
      if (ch === ")") depth--;
      if (ch === "," && depth === 0) { out.push(cur); cur = ""; continue; }
      cur += ch;
    }
    if (cur.trim()) out.push(cur);
    return out;
  }

  /* ---------- format spec (subset of Python's format mini-language) ---------- */
  function groupInt(s) { return s.replace(/\B(?=(\d{3})+(?!\d))/g, ","); }
  function formatSpec(val, spec) {
    const m = spec.match(/^(?:(.)?([<>^]))?(0)?(\d+)?([,_])?(?:\.(\d+))?([fFe%dsg])?$/);
    if (!m) throw new PyError("ValueError", "Invalid format specifier '" + spec + "'");
    const fill = m[1] || (m[3] ? "0" : " ");
    const align = m[2] || (val.t === "str" ? "<" : ">");
    const width = m[4] ? parseInt(m[4], 10) : 0;
    const group = m[5];
    const prec = m[6] !== undefined ? parseInt(m[6], 10) : undefined;
    const type = m[7];
    let s;
    if (val.t === "str") {
      if (type && type !== "s") throw new PyError("ValueError", "Unknown format code '" + type + "' for object of type 'str'");
      s = prec !== undefined ? val.v.slice(0, prec) : val.v;
    } else {
      if (!isNum(val)) throw new PyError("TypeError", "unsupported format string passed to " + val.t + ".__format__");
      let x = numV(val);
      if (type === "d" && val.t === "float") throw new PyError("ValueError", "Unknown format code 'd' for object of type 'float'");
      if (type === "f" || type === "F") s = x.toFixed(prec === undefined ? 6 : prec);
      else if (type === "%") s = (x * 100).toFixed(prec === undefined ? 6 : prec);
      else if (type === "e") s = x.toExponential(prec === undefined ? 6 : prec).replace(/e([+-])(\d)$/, "e$10$2");
      else if (type === "g") s = String(parseFloat(x.toPrecision(prec || 6)));
      else if (prec !== undefined && val.t === "float") s = String(parseFloat(x.toPrecision(prec)));
      else s = val.t === "float" ? floatRepr(x) : String(x);
      if (group) {
        const neg = s.startsWith("-"); if (neg) s = s.slice(1);
        const [ip, fp] = s.split(".");
        s = (neg ? "-" : "") + groupInt(ip).replace(/,/g, group) + (fp !== undefined ? "." + fp : "");
      }
      if (type === "%") s += "%";
    }
    if (s.length < width) {
      const pad = width - s.length;
      if (align === "<") s = s + fill.repeat(pad);
      else if (align === "^") s = fill.repeat(Math.floor(pad / 2)) + s + fill.repeat(Math.ceil(pad / 2));
      else s = fill.repeat(pad) + s;
    }
    return s;
  }

  /* ---------- syntax highlighter ---------- */
  const HL_KW = new Set(["False", "None", "True", "and", "as", "break", "class", "continue", "def", "del", "elif", "else", "except", "for", "from", "if", "import", "in", "is", "lambda", "not", "or", "pass", "return", "try", "while", "with", "yield"]);
  const HL_FN = new Set(["print", "input", "int", "float", "str", "bool", "type", "len", "sum", "min", "max", "round", "abs", "sorted", "list", "tuple", "set", "dict", "isinstance", "zip", "range", "enumerate"]);
  function highlight(code) {
    const re = /(#[^\n]*)|([fF]?(?:"""[\s\S]*?"""|'''[\s\S]*?'''|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'))|(\b\d[\d_]*\.?\d*(?:e[+-]?\d+)?\b)|([A-Za-z_]\w*)/g;
    let out = "", last = 0, m;
    while ((m = re.exec(code))) {
      out += esc(code.slice(last, m.index));
      const t = m[0];
      if (m[1]) out += '<span class="tok-com">' + esc(t) + "</span>";
      else if (m[2]) out += '<span class="tok-str">' + esc(t) + "</span>";
      else if (m[3]) out += '<span class="tok-num">' + esc(t) + "</span>";
      else if (HL_KW.has(t)) out += '<span class="' + (t === "True" || t === "False" || t === "None" ? "tok-const" : "tok-kw") + '">' + t + "</span>";
      else if (HL_FN.has(t)) out += '<span class="tok-fn">' + t + "</span>";
      else out += esc(t);
      last = re.lastIndex;
    }
    return out + esc(code.slice(last));
  }

  global.PyMini = { parse, evaluate, steps, runStatement, repr, str, truthy, formatSpec, floatRepr, highlight, PyError, V, esc };
})(window);
