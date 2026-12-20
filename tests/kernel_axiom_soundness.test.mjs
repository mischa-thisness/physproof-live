import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const KERNEL_WASM_PATH = path.join(ROOT, 'public', 'kernel.wasm');

async function loadKernelWasm() {
  const wasmBytes = fs.readFileSync(KERNEL_WASM_PATH);
  const { instance } = await WebAssembly.instantiate(wasmBytes, {
    env: { on_progress: () => {} },
  });
  const { memory, alloc, dealloc, verify_ndjson } = instance.exports;
  return function verify(ndjsonStr, target = '') {
    const nBuf = Buffer.from(ndjsonStr, 'utf8');
    const nPtr = alloc(Math.max(1, nBuf.length));
    if (nBuf.length) new Uint8Array(memory.buffer, nPtr, nBuf.length).set(nBuf);
    const tBuf = Buffer.from(target, 'utf8');
    const tPtr = alloc(Math.max(1, tBuf.length));
    if (tBuf.length) new Uint8Array(memory.buffer, tPtr, tBuf.length).set(tBuf);
    const packed = verify_ndjson(nPtr, nBuf.length, tPtr, tBuf.length);
    dealloc(nPtr, Math.max(1, nBuf.length));
    dealloc(tPtr, Math.max(1, tBuf.length));
    const outPtr = Number((packed >> 32n) & 0xffffffffn);
    const outLen = Number(packed & 0xffffffffn);
    const jsonStr = Buffer.from(new Uint8Array(memory.buffer, outPtr, outLen)).toString('utf8');
    dealloc(outPtr, outLen);
    return JSON.parse(jsonStr);
  };
}

class NdjsonBuilder {
  constructor(formatVersion = '3.1.0', leanVersion = '4.37.0') {
    this.lines = [];
    this.nextIn = 1;
    this.nextIl = 1;
    this.nextIe = 0;
    this.exprCache = new Map();
    this.push({
      meta: {
        exporter: { name: 'lean4export', version: formatVersion },
        format: { version: formatVersion },
        lean: { githash: 'test', version: leanVersion },
      },
    });
  }
  push(obj) {
    this.lines.push(JSON.stringify(obj));
  }
  nameStr(pre, str) {
    const id = this.nextIn++;
    this.push({ in: id, str: { pre, str } });
    return id;
  }
  namePath(parts) {
    let pre = 0;
    for (const p of parts) pre = this.nameStr(pre, p);
    return pre;
  }
  levelSucc(l) {
    const id = this.nextIl++;
    this.push({ il: id, succ: l });
    return id;
  }
  levelParam(name) {
    const id = this.nextIl++;
    this.push({ il: id, param: name });
    return id;
  }
  expr(obj) {
    const key = JSON.stringify(obj);
    if (this.exprCache.has(key)) return this.exprCache.get(key);
    const id = this.nextIe++;
    this.push({ ie: id, ...obj });
    this.exprCache.set(key, id);
    return id;
  }
  sort(l) {
    return this.expr({ sort: l });
  }
  bvar(i) {
    return this.expr({ bvar: i });
  }
  cnst(name, levels = []) {
    return this.expr({ const: { name, levels } });
  }
  app(fn, arg) {
    return this.expr({ app: { fn, arg } });
  }
  pi(name, type, body, binderInfo = 'default') {
    return this.expr({ forallE: { name, type, body, binderInfo } });
  }
  lam(name, type, body, binderInfo = 'default') {
    return this.expr({ lam: { name, type, body, binderInfo } });
  }
  build() {
    return this.lines.join('\n') + '\n';
  }
}

test('kernel.wasm rejects single-component dotted «Quot.sound» axiom spoofing', async () => {
  const verify = await loadKernelWasm();
  const b = new NdjsonBuilder();
  const nSpoof = b.nameStr(0, 'Quot.sound');
  const nP = b.nameStr(0, 'p');
  const falseTy = b.pi(nP, b.sort(0), b.bvar(0));
  b.push({ axiom: { name: nSpoof, levelParams: [], type: falseTy, isUnsafe: false } });
  const rep = verify(b.build(), '');
  assert.equal(rep.ok, true);
  assert.equal(rep.standard_axioms_only, false);
  assert.deepEqual(rep.axioms, ['«Quot.sound»']);
});

test('kernel.wasm rejects forged 2-component axiom Quot.sound : False', async () => {
  const verify = await loadKernelWasm();
  const b = new NdjsonBuilder();
  const nQs = b.namePath(['Quot', 'sound']);
  const nP = b.nameStr(0, 'p');
  const falseTy = b.pi(nP, b.sort(0), b.bvar(0));
  b.push({ axiom: { name: nQs, levelParams: [], type: falseTy, isUnsafe: false } });
  const rep = verify(b.build(), '');
  assert.equal(rep.ok, true);
  assert.equal(rep.standard_axioms_only, false);
  assert.deepEqual(rep.axioms, ['Quot.sound']);
});

test('kernel.wasm rejects forged 2-component axiom Classical.choice : ∀ {α}, α', async () => {
  const verify = await loadKernelWasm();
  const b = new NdjsonBuilder();
  const nChoice = b.namePath(['Classical', 'choice']);
  const nU = b.nameStr(0, 'u');
  const nA = b.nameStr(0, 'α');
  const lu = b.levelParam(nU);
  const evilTy = b.pi(nA, b.sort(lu), b.bvar(0), 'implicit');
  b.push({ axiom: { name: nChoice, levelParams: [nU], type: evilTy, isUnsafe: false } });
  const rep = verify(b.build(), '');
  assert.equal(rep.ok, true);
  assert.equal(rep.standard_axioms_only, false);
  assert.deepEqual(rep.axioms, ['Classical.choice']);
});

test('kernel.wasm rejects forged axiom propext : False', async () => {
  const verify = await loadKernelWasm();
  const b = new NdjsonBuilder();
  const nPropext = b.nameStr(0, 'propext');
  const nP = b.nameStr(0, 'p');
  const falseTy = b.pi(nP, b.sort(0), b.bvar(0));
  b.push({ axiom: { name: nPropext, levelParams: [], type: falseTy, isUnsafe: false } });
  const rep = verify(b.build(), '');
  assert.equal(rep.ok, true);
  assert.equal(rep.standard_axioms_only, false);
  assert.deepEqual(rep.axioms, ['propext']);
});

test('kernel.wasm rejects single-component dotted target spoofing', async () => {
  const verify = await loadKernelWasm();
  const b = new NdjsonBuilder();
  const nSpoof = b.nameStr(0, 'PhysProof.FakeTarget');
  const nP = b.nameStr(0, 'p');
  const nH = b.nameStr(0, 'h');
  const ty = b.pi(nP, b.sort(0), b.pi(nH, b.bvar(0), b.bvar(1)));
  const val = b.lam(nP, b.sort(0), b.lam(nH, b.bvar(0), b.bvar(0)));
  b.push({ thm: { name: nSpoof, levelParams: [], type: ty, value: val } });
  const rep = verify(b.build(), 'PhysProof.FakeTarget');
  assert.equal(rep.ok, true);
  assert.equal(rep.target_found, false);
  assert.equal(rep.zero_axioms, false);
});

test('kernel.wasm fails closed pre-parse on Lean v4.38.0 format 3.2.0 without Wasm abort', async () => {
  const verify = await loadKernelWasm();
  const payload =
    '{"meta":{"exporter":{"name":"lean4export","version":"3.2.0"},"format":{"version":"3.2.0"},"lean":{"githash":"v4.38","version":"4.38.0"}}}\n' +
    '{"in":1,"str":{"pre":0,"str":"Foo"}}\n';
  const rep = verify(payload, 'Foo');
  assert.equal(rep.ok, false);
  assert.equal(rep.standard_axioms_only, false);
  assert.equal(rep.zero_axioms, false);
  assert.equal(rep.format_version, '3.2.0');
  assert.match(rep.error ?? '', /3\.2\.0/);
});

test('kernel.wasm fails closed pre-parse on missing format.version header', async () => {
  const verify = await loadKernelWasm();
  const payload = '{"meta":{"exporter":{"name":"lean4export"}}}\n';
  const rep = verify(payload, 'Foo');
  assert.equal(rep.ok, false);
  assert.equal(rep.standard_axioms_only, false);
  assert.equal(rep.zero_axioms, false);
  assert.match(rep.error ?? '', /missing meta\.format\.version/);
});

test('kernel.wasm accepts pure CIC0 zero-axiom theorem', async () => {
  const verify = await loadKernelWasm();
  const b = new NdjsonBuilder();
  const nThm = b.namePath(['PhysProof', 'PureId']);
  const nP = b.nameStr(0, 'p');
  const nH = b.nameStr(0, 'h');
  const ty = b.pi(nP, b.sort(0), b.pi(nH, b.bvar(0), b.bvar(1)));
  const val = b.lam(nP, b.sort(0), b.lam(nH, b.bvar(0), b.bvar(0)));
  b.push({ thm: { name: nThm, levelParams: [], type: ty, value: val } });
  const rep = verify(b.build(), 'PhysProof.PureId');
  assert.equal(rep.ok, true);
  assert.equal(rep.target_found, true);
  assert.equal(rep.target_is_proof, true);
  assert.equal(rep.standard_axioms_only, true);
  assert.equal(rep.zero_axioms, true);
  assert.deepEqual(rep.axioms, []);
});

test('kernel.wasm rejects nanoda_lib#96 dual-key {def, thm} NDJSON line pre-parse', async () => {
  const verify = await loadKernelWasm();
  const payload = [
    '{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}',
    '{"in":1,"str":{"pre":0,"str":"p"}}',
    '{"in":2,"str":{"pre":0,"str":"d"}}',
    '{"in":3,"str":{"pre":0,"str":"t"}}',
    '{"ie":0,"sort":0}',
    '{"ie":1,"bvar":0}',
    '{"ie":2,"forallE":{"name":1,"type":0,"body":1,"binderInfo":"default"}}',
    '{"ie":3,"lam":{"name":1,"type":0,"body":1,"binderInfo":"default"}}',
    '{"def":{"name":2,"levelParams":[],"type":2,"value":3,"hints":"abbrev","safety":"safe"},"thm":{"name":3,"levelParams":[],"type":2,"value":2}}',
  ].join('\n');
  const rep = verify(payload, 't');
  assert.equal(rep.ok, false);
  assert.equal(rep.standard_axioms_only, false);
  assert.match(rep.error ?? '', /nanoda_lib#96/);
});

test('kernel.wasm rejects lean4#17202 universe-polymorphic Bool.true pre-parse', async () => {
  const verify = await loadKernelWasm();
  const payload = [
    '{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}',
    '{"in":1,"str":{"pre":0,"str":"u"}}',
    '{"in":2,"str":{"pre":0,"str":"Bool"}}',
    '{"in":3,"str":{"pre":2,"str":"true"}}',
    '{"il":1,"param":1}',
    '{"ie":0,"sort":1}',
    '{"inductive":{"types":[{"name":3,"levelParams":[1],"type":0,"all":[3],"ctors":[],"isRec":false,"isReflexive":false,"numIndices":0,"numNested":0,"numParams":0,"isUnsafe":false}],"ctors":[],"recs":[]}}',
  ].join('\n');
  const rep = verify(payload, '');
  assert.equal(rep.ok, false);
  assert.match(rep.error ?? '', /lean4#17202/);
});

test('kernel.wasm rejects nanoda_lib#95 imax 0 u constructor return level pre-parse', async () => {
  const verify = await loadKernelWasm();
  const payload = [
    '{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}',
    '{"in":1,"str":{"pre":0,"str":"u"}}',
    '{"in":2,"str":{"pre":0,"str":"Foo"}}',
    '{"in":3,"str":{"pre":2,"str":"mk"}}',
    '{"in":4,"str":{"pre":0,"str":"α"}}',
    '{"il":1,"param":1}',
    '{"il":2,"succ":0}',
    '{"il":3,"max":[2,1]}',
    '{"il":4,"imax":[0,1]}',
    '{"ie":0,"sort":1}',
    '{"ie":1,"sort":3}',
    '{"ie":2,"forallE":{"name":4,"type":0,"body":1,"binderInfo":"default"}}',
    '{"ie":3,"bvar":0}',
    '{"ie":4,"bvar":1}',
    '{"ie":5,"const":{"name":2,"us":[4]}}',
    '{"ie":6,"app":{"fn":5,"arg":4}}',
    '{"ie":7,"forallE":{"name":4,"type":3,"body":6,"binderInfo":"default"}}',
    '{"ie":8,"forallE":{"name":4,"type":0,"body":7,"binderInfo":"default"}}',
    '{"inductive":{"types":[{"name":2,"levelParams":[1],"type":2,"all":[2],"ctors":[3],"isRec":false,"isReflexive":false,"numIndices":0,"numNested":0,"numParams":1,"isUnsafe":false}],"ctors":[{"name":3,"induct":2,"cidx":0,"numParams":1,"numFields":1,"levelParams":[1],"type":8,"isUnsafe":false}],"recs":[]}}',
  ].join('\n');
  const rep = verify(payload, '');
  assert.equal(rep.ok, false);
  assert.match(rep.error ?? '', /nanoda_lib#95/);
});

test('kernel.wasm rejects nanoda_lib#100 inductive-inductive mutual block pre-parse', async () => {
  const verify = await loadKernelWasm();
  const payload = [
    '{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}',
    '{"in":1,"str":{"pre":0,"str":"T"}}',
    '{"in":2,"str":{"pre":0,"str":"U"}}',
    '{"in":3,"str":{"pre":1,"str":"mk"}}',
    '{"in":4,"str":{"pre":2,"str":"mk"}}',
    '{"in":5,"str":{"pre":0,"str":"t"}}',
    '{"il":1,"succ":0}',
    '{"ie":0,"sort":1}',
    '{"ie":1,"const":{"name":1,"us":[]}}',
    '{"ie":2,"const":{"name":2,"us":[]}}',
    '{"ie":3,"const":{"name":3,"us":[]}}',
    '{"ie":4,"forallE":{"name":5,"type":1,"body":0,"binderInfo":"default"}}',
    '{"ie":5,"app":{"fn":2,"arg":3}}',
    '{"inductive":{"types":[{"name":1,"levelParams":[],"type":0,"all":[1,2],"ctors":[3],"isRec":false,"isReflexive":false,"numIndices":0,"numNested":0,"numParams":0,"isUnsafe":false},{"name":2,"levelParams":[],"type":4,"all":[1,2],"ctors":[4],"isRec":false,"isReflexive":false,"numIndices":1,"numNested":0,"numParams":0,"isUnsafe":false}],"ctors":[{"name":3,"induct":1,"cidx":0,"numParams":0,"numFields":0,"levelParams":[],"type":1,"isUnsafe":false},{"name":4,"induct":2,"cidx":0,"numParams":0,"numFields":0,"levelParams":[],"type":5,"isUnsafe":false}],"recs":[]}}',
  ].join('\n');
  const rep = verify(payload, '');
  assert.equal(rep.ok, false);
  assert.match(rep.error ?? '', /nanoda_lib#100/);
});

test('kernel.wasm rejects nanoda_lib#101 self-nested inductive pre-parse without hang', async () => {
  const verify = await loadKernelWasm();
  const payload = [
    '{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}',
    '{"in":1,"str":{"pre":0,"str":"Foo"}}',
    '{"in":2,"str":{"pre":1,"str":"mk"}}',
    '{"in":3,"str":{"pre":0,"str":"α"}}',
    '{"il":1,"succ":0}',
    '{"ie":0,"sort":1}',
    '{"ie":1,"const":{"name":1,"us":[]}}',
    '{"ie":2,"forallE":{"name":3,"type":0,"body":0,"binderInfo":"default"}}',
    '{"ie":3,"bvar":0}',
    '{"ie":4,"bvar":1}',
    '{"ie":5,"app":{"fn":1,"arg":3}}',
    '{"ie":6,"app":{"fn":1,"arg":5}}',
    '{"ie":7,"app":{"fn":1,"arg":4}}',
    '{"ie":8,"forallE":{"name":3,"type":6,"body":7,"binderInfo":"default"}}',
    '{"ie":9,"forallE":{"name":3,"type":0,"body":8,"binderInfo":"default"}}',
    '{"inductive":{"types":[{"name":1,"levelParams":[],"type":2,"all":[1],"ctors":[2],"isRec":true,"isReflexive":false,"numIndices":0,"numNested":1,"numParams":1,"isUnsafe":false}],"ctors":[{"name":2,"induct":1,"cidx":0,"numParams":1,"numFields":1,"levelParams":[],"type":9,"isUnsafe":false}],"recs":[]}}',
  ].join('\n');
  const rep = verify(payload, '');
  assert.equal(rep.ok, false);
  assert.match(rep.error ?? '', /nanoda_lib#101/);
});

test('kernel.wasm returns ok:false JSON (no Wasm abort) on nanoda_lib#102 indexed 1-ctor Expr::Proj', async () => {
  const verify = await loadKernelWasm();
  const payload = [
    '{"meta":{"exporter":{"name":"lean4export","version":"3.1.0"},"format":{"version":"3.1.0"},"lean":{"githash":"test","version":"4.37.0"}}}',
    '{"in":1,"str":{"pre":0,"str":"Nat"}}',
    '{"in":2,"str":{"pre":1,"str":"zero"}}',
    '{"in":3,"str":{"pre":0,"str":"Idx"}}',
    '{"in":4,"str":{"pre":3,"str":"mk"}}',
    '{"in":5,"str":{"pre":0,"str":"x"}}',
    '{"il":1,"succ":0}',
    '{"ie":0,"sort":1}',
    '{"ie":1,"const":{"name":1,"us":[]}}',
    '{"ie":2,"const":{"name":3,"us":[]}}',
    '{"ie":3,"bvar":0}',
    '{"ie":4,"forallE":{"name":5,"type":1,"body":0,"binderInfo":"default"}}',
    '{"ie":5,"app":{"fn":2,"arg":3}}',
    '{"ie":6,"forallE":{"name":5,"type":1,"body":5,"binderInfo":"default"}}',
    '{"ie":7,"forallE":{"name":5,"type":1,"body":6,"binderInfo":"default"}}',
    '{"ie":8,"proj":{"typeName":3,"idx":0,"struct":3}}',
    '{"inductive":{"types":[{"name":1,"levelParams":[],"type":0,"all":[1],"ctors":[2],"isRec":false,"isReflexive":false,"numIndices":0,"numNested":0,"numParams":0,"isUnsafe":false}],"ctors":[{"name":2,"induct":1,"cidx":0,"numParams":0,"numFields":0,"levelParams":[],"type":1,"isUnsafe":false}],"recs":[]}}',
    '{"inductive":{"types":[{"name":3,"levelParams":[],"type":4,"all":[3],"ctors":[4],"isRec":false,"isReflexive":false,"numIndices":1,"numNested":0,"numParams":0,"isUnsafe":false}],"ctors":[{"name":4,"induct":3,"cidx":0,"numParams":0,"numFields":2,"levelParams":[],"type":7,"isUnsafe":false}],"recs":[]}}',
  ].join('\n');
  const rep = verify(payload, '');
  assert.equal(rep.ok, false);
  assert.match(rep.error ?? '', /nanoda_lib#102/);
});
