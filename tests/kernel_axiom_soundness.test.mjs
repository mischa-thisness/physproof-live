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
