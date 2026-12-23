// Builds small proof files in the format that Lean's `leanexport` writes.
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

/**
 * Lean's own definitions of the names that the kernel computes with, and everything they rest on. Written by Lean v4.37.0:
 *   leanexport Init -- Nat.add Nat.sub Nat.mul Nat.pow Nat.div Nat.mod Nat.gcd Nat.beq Nat.ble Nat.land Nat.lor Nat.xor \
 *     Nat.shiftLeft Nat.shiftRight String.ofList Char.ofNat | gzip -9n > tests/fixtures/lean_builtins.ndjson.gz
 */
export const LEAN_BUILTINS = zlib
  .gunzipSync(fs.readFileSync(path.join(import.meta.dirname, '..', 'fixtures', 'lean_builtins.ndjson.gz')))
  .toString();

const META = '{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}';

export class NdjsonBuilder {
  /** Starts a new file, or goes on after the given lines. */
  constructor(lines = [META]) {
    this.lines = [...lines];
    this.next = { in: 1, il: 1, ie: 0 };
    this.known = new Map();
    for (const line of lines) {
      const { in: name, il, ie, ...content } = JSON.parse(line);
      const kind = name !== undefined ? 'in' : il !== undefined ? 'il' : ie !== undefined ? 'ie' : null;
      if (kind) this.known.set(kind + JSON.stringify(content), this.next[kind]++);
    }
  }
  push(obj) {
    this.lines.push(JSON.stringify(obj));
  }
  /** The number of a name (`in`), level (`il`) or expression (`ie`). A file may contain each only once. */
  add(kind, content) {
    const key = kind + JSON.stringify(content); // `leanexport` sorts the fields, and so does everything below
    if (!this.known.has(key)) {
      this.push({ ...content, [kind]: this.next[kind] });
      this.known.set(key, this.next[kind]++);
    }
    return this.known.get(key);
  }
  nameStr(pre, str) {
    return this.add('in', { str: { pre, str } });
  }
  namePath(parts) {
    return parts.reduce((pre, part) => this.nameStr(pre, part), 0);
  }
  levelSucc(l) {
    return this.add('il', { succ: l });
  }
  levelParam(name) {
    return this.add('il', { param: name });
  }
  sort(l) {
    return this.add('ie', { sort: l });
  }
  bvar(i) {
    return this.add('ie', { bvar: i });
  }
  cnst(name, us = []) {
    return this.add('ie', { const: { name, us } });
  }
  nat(n) {
    return this.add('ie', { natVal: String(n) });
  }
  app(fn, ...args) {
    return args.reduce((f, arg) => this.add('ie', { app: { arg, fn: f } }), fn);
  }
  pi(name, type, body, binderInfo = 'default') {
    return this.add('ie', { forallE: { binderInfo, body, name, type } });
  }
  lam(name, type, body, binderInfo = 'default') {
    return this.add('ie', { lam: { binderInfo, body, name, type } });
  }
  let(name, type, value, body) {
    return this.add('ie', { letE: { body, name, nondep: false, type, value } });
  }
  /** Declares a definition or theorem and returns it as an expression. */
  def(name, type, value, hints = 'abbrev') {
    this.push({ def: { all: [name], hints, levelParams: [], name, safety: 'safe', type, value } });
    return this.cnst(name);
  }
  thm(name, type, value) {
    this.push({ thm: { all: [name], levelParams: [], name, type, value } });
    return this.cnst(name);
  }
  build() {
    return this.lines.join('\n') + '\n';
  }
}

/** Adds the theorem `good`: every statement implies itself. */
export function addGoodTheorem(b) {
  const [p, h] = ['p', 'h'].map((s) => b.nameStr(0, s));
  const prop = b.sort(0);
  b.thm(b.nameStr(0, 'good'), b.pi(p, prop, b.pi(h, b.bvar(0), b.bvar(1))), b.lam(p, prop, b.lam(h, b.bvar(0), b.bvar(0))));
  return b;
}

/** The theorem `deep`: a statement nested this many levels deep implies itself. The kernel needs more stack for each level. */
export function deepTheorem(levels) {
  const b = new NdjsonBuilder();
  const [p, h] = ['p', 'h'].map((s) => b.nameStr(0, s));
  const truth = b.pi(p, b.sort(0), b.pi(h, b.bvar(0), b.bvar(1)));
  const deep = Array.from({ length: levels }).reduce((e) => b.pi(h, e, truth), truth);
  b.thm(b.nameStr(0, 'deep'), b.pi(h, deep, deep), b.lam(h, deep, b.bvar(0)));
  return b.build();
}

/**
 * The theorem `forged` proves `False` without any axiom. In this file `Nat.add` always gives 0, but the kernel does not
 * look at the definition when it adds two numbers.
 */
export function forgedArithmetic() {
  const lean = LEAN_BUILTINS.split('\n');
  const b = new NdjsonBuilder(lean.slice(0, 1 + lean.findIndex((l) => l.startsWith('{"inductive"')))); // Lean's own `Nat`
  const [n, p, h] = ['n', 'p', 'h'].map((s) => b.nameStr(0, s));
  const [nat, zero] = [['Nat'], ['Nat', 'zero']].map((parts) => b.cnst(b.namePath(parts)));
  const prop = b.sort(0);
  const truth = b.pi(p, prop, b.pi(h, b.bvar(0), b.bvar(1)));
  const falsity = b.pi(p, prop, b.bvar(0));
  const add = b.def(b.namePath(['Nat', 'add']), b.pi(n, nat, b.pi(n, nat, nat)), b.lam(n, nat, b.lam(n, nat, zero)));

  // `isZero` is true for 0 and false for every other number.
  const cases = b.cnst(b.namePath(['Nat', 'rec']), [b.levelSucc(0)]);
  const isZero = b.def(b.nameStr(0, 'isZero'), b.pi(n, nat, prop),
    b.lam(n, nat, b.app(cases, b.lam(n, nat, prop), truth, b.lam(n, nat, b.lam(h, prop, falsity)), b.bvar(0))));
  // `isZero (n + n)` holds for every n, because n + n is 0 by definition ...
  const always = b.thm(b.nameStr(0, 'always'), b.pi(n, nat, b.app(isZero, b.app(add, b.bvar(0), b.bvar(0)))),
    b.lam(n, nat, b.lam(p, prop, b.lam(h, b.bvar(0), b.bvar(0)))));
  // ... but for n = 1 the kernel itself computes 1 + 1 = 2, and `isZero 2` is false.
  b.thm(b.nameStr(0, 'forged'), falsity, b.app(always, b.nat(1)));
  return b.build();
}

/**
 * Here `forged` proves `False` because the kernel numbers open variables with 16 bits. Unless it stops at the limit, the
 * variable after the first 65,536 gets the number 0 again, and the kernel takes it for the first one.
 */
export function forgedVariables() {
  const b = new NdjsonBuilder();
  const [x, h, f] = ['x', 'h', 'f'].map((s) => b.nameStr(0, s));
  const prop = b.sort(0);
  const truth = b.pi(x, prop, b.pi(h, b.bvar(0), b.bvar(1)));
  const falsity = b.pi(x, prop, b.bvar(0));

  // With x and (h : x) from outside: (fun (f : ∀ y, x → y) => f False h) (fun y (h : x) => h). It is wrong unless y is x.
  let body = b.app(
    b.lam(f, b.pi(x, prop, b.pi(h, b.bvar(2), b.bvar(1))), b.app(b.bvar(0), falsity, b.bvar(1))),
    b.lam(x, prop, b.lam(h, b.bvar(2), b.bvar(0))),
  );
  // Between them and y, 65,534 more variables are open. They come in portions, each with new names for x and h, because
  // an index has only 16 bits, too.
  for (let left = 2 ** 16 - 2; left > 0; left -= 500) {
    const portion = Math.min(left, 500);
    body = b.let(x, prop, b.bvar(portion + 1), b.let(h, b.bvar(0), b.bvar(portion + 1), body));
    for (let i = 0; i < portion; i++) body = b.lam(f, prop, body);
    for (let i = 0; i < portion; i++) body = b.app(body, truth);
  }
  const trivial = b.lam(x, prop, b.lam(h, b.bvar(0), b.bvar(0)));
  b.thm(b.nameStr(0, 'forged'), falsity, b.app(b.lam(x, prop, b.lam(h, b.bvar(0), body)), truth, trivial));
  return b.build();
}
