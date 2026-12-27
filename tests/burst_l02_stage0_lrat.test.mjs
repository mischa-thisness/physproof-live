// stage0_lrat.wasm refuses what Stage-0 of physproof-system refuses, compares the same numbers in floating point and in
// integers, and finds repeated JSON keys wherever they are.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { crc32 } from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');
const bytes = fs.readFileSync(path.join(ROOT, 'public', 'stage0_lrat.wasm'));
const e = (await WebAssembly.instantiate(bytes)).instance.exports;
const mem = new Uint8Array(e.memory.buffer, e.lrat_buf_ptr(), e.lrat_buf_cap());

const CNF = [2, 0, 4, 0, 6, 0, 8, 0, 10, 0, 12, 0, 3, 5, 7, 9, 11, 13, 0];
const LRAT = [0x61, 8, 0, 1, 2, 3, 4, 5, 6, 7, 0];
const ADDI_A0 = 0x40000513;
const ADDI_A7_93 = 0x05d00893;
const ECALL = 0x00000073;

/** A `.pcbm` file with correct checksums around the given header fields. */
function buildPcbm({ words = [ADDI_A0, ADDI_A7_93, ECALL], wcet = 16, arenaBase = 0x80020000n, arenaSize = 4096n, vars = 6, clauses = 7 } = {}) {
  const text = Buffer.from(new Uint32Array(words).buffer);
  const header = Buffer.alloc(72);
  header.write('PCBM', 0, 'latin1');
  [1, 3, 0, text.length, 36 + CNF.length + LRAT.length, wcet, 16].forEach((v, i) => header.writeUInt32LE(v, 4 + 4 * i));
  header.writeBigUInt64LE(arenaBase, 32);
  header.writeBigUInt64LE(arenaSize, 40);
  header.writeUInt32LE(crc32(header.subarray(0, 64)), 64);
  const proofHead = Buffer.alloc(36);
  proofHead.write('VMP1', 0, 'latin1');
  proofHead.writeUInt16LE(1, 4);
  [vars, clauses, CNF.length, LRAT.length, crc32(text), header.readUInt32LE(64)].forEach((v, i) => proofHead.writeUInt32LE(v, 8 + 4 * i));
  const body = Buffer.from([...CNF, ...LRAT]);
  proofHead.writeUInt32LE(crc32(Buffer.concat([proofHead.subarray(0, 32), body])), 32);
  const payload = Buffer.concat([text, proofHead, body]);
  header.writeUInt32LE(crc32(payload), 68);
  return Buffer.concat([header, payload]);
}

function verify(fields) {
  const file = buildPcbm(fields);
  mem.set(file, 4096);
  return e.pcbm_verify_v1_rv64(4096, file.length);
}

test('a .pcbm file with limits that Stage-0 refuses is refused', () => {
  assert.equal(verify(), 0);
  assert.equal(verify({ wcet: 1_000_000 }), 0);
  assert.equal(verify({ vars: 5000 }), 24);
  assert.equal(verify({ clauses: 0 }), 24);
  assert.equal(verify({ clauses: 99999 }), 24);
  assert.equal(verify({ arenaSize: 0n }), 21);
  assert.equal(verify({ arenaBase: 0xffff_ffff_ffff_f000n, arenaSize: 4096n }), 21);
  assert.equal(verify({ wcet: 0xffffffff }), 21);
  assert.equal(verify({ wcet: 1_000_001 }), 21);
});

test('a store far outside the 16 slots traps', () => {
  const words = [0x00100293, 0x02329293, 0x04d00313, 0x0062b423, ADDI_A7_93, ECALL]; // sd 77 at 2^35 + 8
  const file = buildPcbm({ words, arenaBase: 0n, arenaSize: 1n << 40n });
  mem.fill(0, 0, 16);
  mem.set(file, 4096);
  assert.equal(e.pcbm_verify_v1_rv64(4096, file.length), 0);
  assert.equal(e.pcbm_exec_rv64_zoh(4096, file.length, 0, 1, 1, 0), 28);
  assert.equal(mem[8], 0, 'no output was written');
});

test('sizes near 2^32 in the header count as truncated and do not stop the module', () => {
  mem.fill(0, 4096, 4296);
  const view = new DataView(mem.buffer, mem.byteOffset + 4096, 200);
  view.setUint32(16, 0xffffffb2, true);
  assert.equal(e.pca1_mac61_verify(4096, 200), 30);
  view.setUint32(16, 0xfffffffc, true);
  assert.equal(e.pcbm_exec_rv64_zoh(4096, 200, 0, 1, 1, 1), 20);
});

test('the floating-point sums add the same numbers as the integer sum', () => {
  for (const k of [1, 2, 4, 8]) {
    e.q411_vs_fp_splitk_probe(k, 42);
    const view = new DataView(e.memory.buffer, e.lrat_buf_ptr(), 448);
    const sums = [0, 0];
    for (let i = 0; i < 64; i++) {
      const x = view.getInt16(320 + 2 * i, true);
      sums[0] += view.getInt16(64 + 2 * i, true) * x;
      sums[1] += view.getInt16(192 + 2 * i, true) * x;
    }
    const exact = (sums[0] - sums[1]) / 2 ** 22;
    assert.ok(Math.abs(view.getFloat32(16, true) - exact) < 1e-3, `K=${k}: the FP32 margin is the exact one up to rounding`);
  }
});

test('the integer dot product does not report an instruction count', () => {
  const file = buildPcbm();
  mem.set(file, 4096);
  assert.equal(e.pcbm_exec_rv64_zoh(4096, file.length, 0, 1, 1, 0), 0);
  assert.equal(e.pcbm_last_rv64_insns(), 3);
  e.q411_rv64_dot_exec(64, 320, 64);
  assert.equal(e.pcbm_last_rv64_insns(), 3);
});

const [BIG, DUPLICATE] = [2, 4];
function audit(text) {
  const wire = new TextEncoder().encode(text);
  mem.set(wire, 0);
  return e.pcc_wire_gate_audit(0, wire.length);
}

test('the wire gate finds a repeated key after many others, in inner objects and behind escapes', () => {
  const many = Array.from({ length: 32 }, (_, i) => `"k${i}":${i}`).join(',');
  assert.equal(audit(`{${many},"cmd":1}`), 0);
  assert.equal(audit(`{${many},"cmd":1,"cmd":2}`), DUPLICATE);
  assert.equal(audit(String.raw`{"a":1,"\u0061":2}`), DUPLICATE);
  assert.equal(audit(String.raw`{"é":1,"\u00E9":2}`), DUPLICATE);
  assert.equal(audit(String.raw`{"😀":1,"\ud83d\ude00":2}`), DUPLICATE);
  assert.equal(audit(String.raw`{"a/\n":1,"a\/\u000a":2}`), DUPLICATE);
  assert.equal(audit('[{"a":1,"a":2}]'), DUPLICATE);
  assert.equal(audit('{"x":[{"b":0}],"y":{"a":1},"x":2}'), DUPLICATE);
  const full = `{${'"":0,'.repeat(6000)}"":0}`;
  assert.equal(audit(full), DUPLICATE);
  assert.equal(audit('['.repeat(32768)), 0);
});

test('the wire gate lets valid input through', () => {
  assert.equal(audit('[{"a":1},{"a":2}]'), 0);
  assert.equal(audit('{"a":{"a":1},"b":["a","a"]}'), 0);
  assert.equal(audit(String.raw`{"\\u0061":1,"a":2,"ab":3,"A":4}`), 0);
  assert.equal(audit('{"a":0.12345678901234567}'), 0);
  assert.equal(audit('{"a":9007199254740992}'), 0);
  assert.equal(audit('{"a":9007199254740993}'), BIG);
  assert.equal(audit('{"a":9007199254740993.5}'), BIG);
  assert.equal(audit('{"a":0.5,"b":9007199254740993}'), BIG);
});
