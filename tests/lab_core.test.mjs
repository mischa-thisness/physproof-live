import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createMachine } from '../public/core64.js';
import { PROGRAMS } from '../public/core64_programs.js';
import {
  KS18_FORMULA,
  KS18_PROOF,
  KS18_RAYS,
  KS18_TETRADS,
  RESOLUTION_MEM,
  RESOLUTION_PRESETS,
  RESOLUTION_PROG_SOURCE,
  buildResolutionImage,
  checkResolution64Js,
  readOnlyRamDiffs,
} from '../public/lab_core.js';
import { INSTRUCTIONS, ORIGIN, REGISTERS, assemble } from '../public/rv64_asm.js';
import { closeServer, findChromeBinary, launchChrome, openCdpPage } from './helpers/chrome.mjs';
import { startStaticServer } from './helpers/static_server.mjs';
import { cardId } from '../public/lab_cards.js';
import { hasCard } from './helpers/lab_module.mjs';

const PUB = path.resolve(import.meta.dirname, '..', 'public');
const bytes = (name) => fs.readFileSync(path.join(PUB, name));
const text = (name) => fs.readFileSync(path.join(PUB, name), 'utf8');
const machine = await createMachine(bytes('core64.wasm'), bytes('riscv.wasm'));

const HALTED = 5;
const words = (program) => {
  const view = new DataView(program.bytes.buffer);
  return Array.from({ length: program.bytes.length / 4 }, (_, i) => view.getUint32(4 * i, true));
};
const hex = (word) => word.toString(16).padStart(8, '0');

/** Runs a program to its end and gives the final state, the output and the state of the memories. */
function run(source, limit = 5_000_000) {
  const program = typeof source === 'string' ? assemble(source) : { bytes: source, errors: [] };
  assert.deepEqual(program.errors, []);
  machine.load(program.bytes);
  while (!machine.stopped() && machine.state.instructions < limit) machine.instruction();
  return { ...machine.state, output: Buffer.from(machine.takeOutput()).toString(), memory: machine.memoryDifference() };
}

// `llvm-mc -triple=riscv64 -mattr=-relax,-c` (LLVM 18) gives these words, with the label `start` before the first statement
// and `end` after the last.
const LLVM = `
00c58533  add a0, a1, a2
407302b3  sub t0, t1, t2
01499933  sll s2, s3, s4
007322b3  slt x5, x6, x7
002231b3  sltu gp, tp, sp
008040b3  xor ra, zero, fp
01eede33  srl t3, t4, t5
41addfb3  sra t6, s11, s10
00f868b3  or a7, a6, a5
00e4f433  and s0, s1, a4
00c5853b  addw a0, a1, a2
40c5853b  subw a0, a1, a2
00c5953b  sllw a0, a1, a2
00c5d53b  srlw a0, a1, a2
40c5d53b  sraw a0, a1, a2
80050513  addi a0, a0, -2048
7ff5a513  slti a0, a1, 2047
fff5b513  sltiu a0, a1, -1
07f5c513  xori a0, a1, 0x7f
0415e513  ori a0, a1, 'A'
00a5f513  andi a0, a1, 0b1010
ff95851b  addiw a0, a1, -7
03f59513  slli a0, a1, 63
0205d513  srli a0, a1, 32
4215d513  srai a0, a1, 33
01f5951b  slliw a0, a1, 31
0015d51b  srliw a0, a1, 1
40f5d51b  sraiw a0, a1, 15
fff10503  lb a0, -1(sp)
00211503  lh a0, 2(sp)
00412503  lw a0, 4(sp)
7ff13503  ld a0, 2047(sp)
00014503  lbu a0, (sp)
00015503  lhu a0, 0(sp)
80016503  lwu a0, -2048(sp)
fea10fa3  sb a0, -1(sp)
00a11123  sh a0, 2(sp)
7ea12fa3  sw a0, 2047(sp)
80a13023  sd a0, -2048(sp)
fffff537  lui a0, 0xfffff
00001517  auipc a0, 1
f4b50ee3  beq a0, a1, start
0ab51863  bne a0, a1, end
f4b54ae3  blt a0, a1, start
0ab55463  bge a0, a1, end
f4b566e3  bltu a0, a1, start
0ab57063  bgeu a0, a1, end
08a5ce63  bgt a0, a1, end
08a5dc63  ble a0, a1, end
08a5ea63  bgtu a0, a1, end
08a5f863  bleu a0, a1, end
08050663  beqz a0, end
08051463  bnez a0, end
08a05263  blez a0, end
08055063  bgez a0, end
06054e63  bltz a0, end
06a04c63  bgtz a0, end
074000ef  jal end
f19ff2ef  jal t0, start
f15ff06f  j start
000500e7  jalr a0
010502e7  jalr t0, 16(a0)
00050067  jr a0
00008067  ret
00058513  mv a0, a1
fff5c513  not a0, a1
40b00533  neg a0, a1
40b0053b  negw a0, a1
0005851b  sext.w a0, a1
0ff5f513  zext.b a0, a1
0015b513  seqz a0, a1
00b03533  snez a0, a1
0005a533  sltz a0, a1
00b02533  sgtz a0, a1
00b62533  sgt a0, a1, a2
00b63533  sgtu a0, a1, a2
00000013  nop
0ff0000f  fence
0000100f  fence.i
00000073  ecall
00100073  ebreak
10500073  wfi
7ff00513  li a0, 2047
12345537 6785051b  li a0, 0x12345678
fffff537  li a0, -4096
end:
30002573  csrr a0, mstatus
30529073  csrw mtvec, t0
3045a073  csrs mie, a1
30033073  csrc mstatus, t1
340fd073  csrwi mscratch, 31
30046073  csrsi mstatus, 8
10017073  csrci sstatus, 2
34159573  csrrw a0, mepc, a1
3424aff3  csrrs t6, mcause, s1
34303173  csrrc sp, mtval, zero
3a02d573  csrrwi a0, pmpcfg0, 5
3b7065f3  csrrsi a1, pmpaddr7, 0
1800f673  csrrci a2, satp, 1
f14026f3  csrr a3, 0xf14
b0202773  csrr a4, minstret
b00027f3  csrr a5, mcycle
30a02873  csrr a6, menvcfg
10a028f3  csrr a7, senvcfg
14202973  csrr s2, scause
30200073  mret
10200073  sret
12000073  sfence.vma
12b50073  sfence.vma a0, a1
`.trim().split('\n').map((line) => /^((?:[\da-f]{8} ?)*) *(.*)$/.exec(line).slice(1));

test('rv64_asm.js gives the same words as LLVM', () => {
  const program = assemble(['start:', ...LLVM.map(([, statement]) => statement)].join('\n'));
  assert.deepEqual(program.errors, []);
  assert.deepEqual(words(program).map(hex), LLVM.flatMap(([expected]) => expected.match(/\S+/g) ?? []));
  const tested = new Set(LLVM.map(([, statement]) => statement.split(' ')[0]));
  assert.deepEqual(INSTRUCTIONS.filter((name) => !tested.has(name) && !/^(mul|div|rem)/.test(name)), ['call', 'la', 'tail'], 'LLVM uses two instructions for call and tail');
});

test('rv64_asm.js: constants, addresses, data and labels', () => {
  for (const value of [0n, 1n, -1n, 1n << 31n, -(1n << 31n), 1n << 63n, (1n << 64n) - 1n, 0x7ffff800n, 0x1122334455667788n, -0x123456789abcdefn]) {
    run(`li a0, ${value}\nwfi`);
    assert.equal(machine.registers[10], BigInt.asUintN(64, value), `li a0, ${value}`);
  }
  run('la a0, there\ncall set\nwfi\nset: li a1, 7\ntail back\nback: ret\n.zero 5000\nthere: .byte 1');
  assert.equal(machine.registers[10], BigInt(ORIGIN + 5000 + 28));
  assert.equal(machine.registers[11], 7n);

  const data = assemble(`.equ N, 3 # a comment; not a statement
    .byte N, -1, 'a', '\\n'; .half N+1 // two statements
    .align 3
    x: y: .dword y, 18446744073709551615
    .asciz "a;,#\\"\\0é"
    .word x-y`);
  assert.deepEqual(data.errors, []);
  assert.equal(Buffer.from(data.bytes).toString('hex'), '03ff610a04000000' + '0800008000000000' + 'ffffffffffffffff' + '613b2c232200c3a900' + '00000000');
});

test('rv64_asm.js names the line and the problem', () => {
  for (const [statement, message] of [
    ['rdcycle a0', /This processor has no rdcycle/],
    ['csrr a0, mtime', /no control register "mtime"/],
    ['csrr a0, 0x1000', /outside 0 to 4095/],
    ['csrwi mscratch, 32', /outside 0 to 31/],
    ['add a0, a1', /add needs 3 operands, not 2/],
    ['addi a0, a0, 2048', /outside -2048 to 2047/],
    ['slliw a0, a0, 32', /outside 0 to 31/],
    ['ld a0, 8', /needs an address such as 8\(sp\)/],
    ['mv a0, x32', /"x32" is not a register/],
    ['j nowhere', /no label or constant "nowhere"/],
    ['beqz a0, far\n.zero 5000\nfar:', /too far for beq/],
    ['li a0, 18446744073709551616', /more than 64 bits/],
    ['.byte 256', /does not fit into 1 byte/],
    ['.zero 65536', /does not fit into the 64 KB/],
    ['twice: nop\ntwice: nop', /"twice" is taken/],
    ['.ascii "open', /double quotes/],
    ['li a0, 1 2', /don't understand/],
    ['constructor a0', /don't know "constructor"/],
  ]) {
    const { errors } = assemble(`nop\n${statement}`);
    assert.equal(errors.length, 1, statement);
    assert.ok(errors[0].line >= 2 && message.test(errors[0].message), `${statement}: ${JSON.stringify(errors)}`);
  }
});

test('core64.wasm is the file that was compared with the Lean model', () => {
  const record = JSON.parse(text('core64.json'));
  assert.equal(createHash('sha256').update(bytes('core64.wasm')).digest('hex'), record.wasm_sha256);
  assert.equal(record.wasm_bytes, bytes('core64.wasm').length);
  assert.ok(record.compared.instructions >= 1_000_000 && record.compared.programs >= 20_000);
  assert.equal(record.compared.differences, 0);
  assert.match(record.verilog_sha256, /^[\da-f]{64}$/);
});

test('#lab/core: every example runs as it says, and circuit and emulator agree', () => {
  const results = Object.fromEntries(PROGRAMS.map(({ key, source }) => [key, run(source)]));
  for (const [key, { difference, memory }] of Object.entries(results)) assert.deepEqual([key, difference, memory], [key, null, -1]);
  const { hello, sierpinski, mandelbrot, fibonacci, edges } = results;
  for (const result of [hello, sierpinski, mandelbrot, fibonacci]) assert.equal(result.phase, HALTED);
  assert.equal(hello.output, 'Hello from a circuit with a proof.\n');

  let row = 1n << 31n;
  const triangle = Array.from({ length: 32 }, () => {
    const line = row.toString(2).padStart(64, '0').replaceAll('0', ' ').replaceAll('1', '*');
    row = BigInt.asUintN(64, (row << 1n) ^ (row >> 1n));
    return `${line}\n`;
  });
  assert.equal(sierpinski.output, triangle.join(''));

  const numbers = [0n, 1n];
  while (numbers.at(-1) + numbers.at(-2) < 1n << 64n) numbers.push(numbers.at(-1) + numbers.at(-2));
  assert.equal(fibonacci.output, numbers.map((n) => `${n}\n`).join(''));

  const rows = mandelbrot.output.slice(0, -1).split('\n');
  assert.deepEqual([rows.length, new Set(rows.map((r) => r.length)).size], [24, 1]);
  assert.ok(mandelbrot.output.split('@').length > 300);

  assert.deepEqual([edges.unhandled, edges.cause, edges.value], [true, 5, 0x80010000n]);
  const value = (name) => BigInt.asIntN(64, machine.registers[REGISTERS.indexOf(name)]);
  run(PROGRAMS.find(({ key }) => key === 'edges').source);
  assert.deepEqual([value('t1'), value('t2'), value('t3'), value('t4')], [0x1122334455667788n, 0x33445566n, 0x1122n, 0x11n]);
});

test('#lab/core: the circuit and riscv.wasm agree on random programs, also on words that are no instruction', () => {
  let seed = 1;
  const random = (n) => {
    seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
    return (seed >>> 8) % n;
  };
  const register = () => `x${random(32)}`;
  const three = 'add sub sll slt sltu xor srl sra or and addw subw sllw srlw sraw mul mulh mulhsu mulhu div divu rem remu mulw divw divuw remw remuw'.split(' ');
  const immediate = 'addi slti sltiu xori ori andi addiw'.split(' ');
  const branches = 'beq bne blt bge bltu bgeu'.split(' ');
  const pick = (list) => list[random(list.length)];
  const statement = () => {
    switch (random(9)) {
      case 0:
      case 1:
        return `${pick(three)} ${register()}, ${register()}, ${register()}`;
      case 2:
        return `${pick(immediate)} ${register()}, ${register()}, ${random(4096) - 2048}`;
      case 3:
        return `${pick(['slli', 'srli', 'srai'])} ${register()}, ${register()}, ${random(64)}`;
      case 4:
        return `${pick(['lb', 'lh', 'lw', 'ld', 'lbu', 'lhu', 'lwu'])} x${random(30)}, ${random(64) - 32}(x31)`;
      case 5:
        return `${pick(['sb', 'sh', 'sw', 'sd'])} ${register()}, ${random(64) - 32}(x31)`;
      case 6:
        return `${pick(branches)} ${register()}, ${register()}, skip`;
      case 7:
        return `sb ${register()}, 0(x30)`;
      default:
        // Mostly a short instruction, sometimes one of the system, a word close to an instruction or any word.
        if (!random(3)) return pick(['ecall', 'ebreak', 'mret', `${pick(['csrrw', 'csrrs', 'csrrc'])} x${random(30)}, ${pick(['mstatus', 'mepc', 'mtval', 'mscratch', 'mcycle', 'minstret', 'sstatus', 'pmpaddr3', 'stvec', 'satp'])}, ${register()}`]);
        return random(3) ? `${pick(immediate)} x${random(30)}, ${register()}, 1` : `.word ${random(4) ? pick([0x00000067, 0x0000006f, 0x00001013, 0x0000101b, 0x0000501b, 0x0000000f, 0x00000063]) + (random(1 << 20) << 7) * 2 ** 5 : random(1 << 24) * 256 + random(256)}`;
    }
  };
  const ends = new Map();
  let instructions = 0;
  for (let n = 0; n < 1500; n++) {
    const body = Array.from({ length: 40 }, (_, i) => `${i % 10 === 9 ? 'skip:' : ''} ${statement()}`.replace('skip:', `skip${(i - 9) / 10}:`).replace(/skip$/, `skip${Math.floor(i / 10) + (i % 10 === 9 ? 1 : 0)}`));
    const constants = Array.from({ length: 29 }, (_, i) => `li x${i + 1}, ${(BigInt(random(1 << 24)) << 40n | BigInt(random(1 << 24)) << 16n | BigInt(random(65536))) >> BigInt(random(64))}`);
    // Two of three programs have a handler, which goes on behind the instruction. It ends the program after a wild jump.
    const handler = n % 3 ? 'la x1, handler\ncsrw mtvec, x1\n' : '';
    // Some open the memory to all modes, so that the program goes on after a mret, and some switch on address translation, with
    // the program itself as page tables.
    const open = n % 2 ? 'li x1, 31\ncsrw pmpcfg0, x1\nli x1, -1\ncsrw pmpaddr0, x1\n' : '';
    const translate = n % 5 ? '' : 'li x1, 0x8000000000000000\ncsrw satp, x1\n';
    const lower = n % 4 === 1 ? 'la x1, below\ncsrw mepc, x1\nli x1, 0x1800\ncsrc mstatus, x1\nmret\nbelow:\n' : '';
    const result = run(`${handler}${open}${translate}${lower}${constants.join('\n')}\nla x31, data\nli x30, 0x10000000\n${body.join('\n')}\nskip4: wfi\nhandler: csrw sscratch, x1\ncsrr x1, mcause\naddi x1, x1, -1\nbeqz x1, skip4\ncsrr x1, mepc\naddi x1, x1, 4\ncsrw mepc, x1\ncsrr x1, sscratch\nmret\n.align 3\n.zero 32\ndata: .dword 0x8182838485868788, -1, 1, 0x7fffffffffffffff\n.zero 32`, 2000);
    assert.equal(result.difference, null, `program ${n}: ${JSON.stringify(result.difference)}\n${body.join('\n')}`);
    assert.equal(result.memory, -1, `program ${n}`);
    instructions += result.instructions;
    const end = result.unhandled ? `cause ${result.cause}` : result.phase;
    ends.set(end, (ends.get(end) ?? 0) + 1);
  }
  assert.ok(instructions > 60_000, `only ${instructions} instructions`);
  for (const end of [HALTED, 'cause 0', 'cause 2']) assert.ok(ends.get(end) > 5, `${end}: ${JSON.stringify([...ends])}`);
});

test('riscv.wasm refuses what the RISC-V model refuses', () => {
  for (const [name, word, cause, value] of [
    ['jalr with funct3 = 1', 0x00009067, 2],
    ['slli with a bit above the distance', 0x04009093, 2],
    ['srli with a bit above the distance', 0x0400d093, 2],
    ['slliw by 32', 0x0200909b, 2],
    ['sraiw by 32', 0x4200d09b, 2],
    ['fence with funct3 = 2', 0x0000200f, 2],
    ['jal to an odd half-word', 0x002000ef, 0, 0x80000002n],
    ['jalr to an odd half-word', 0x002000e7, 0, 2n],
    ['beq to an odd half-word', 0x00000163, 0, 0x80000002n],
    ['ebreak', 0x00100073, 3, 0n],
  ]) {
    const result = run(new Uint8Array(new Uint32Array([word]).buffer));
    assert.deepEqual([name, result.unhandled, result.cause, result.value, result.difference], [name, true, cause, value ?? BigInt(word), null]);
    assert.equal(machine.registers[1], 0n, `${name} must not write a register`);
  }
});

test('#lab/core: a flipped bit is noticed, and cycles and instructions give the same run', () => {
  const { bytes: program } = assemble(PROGRAMS.find(({ key }) => key === 'sierpinski').source);
  machine.load(program);
  for (let i = 0; i < 40; i++) machine.instruction();
  machine.flipBit(18, 5);
  machine.instruction();
  assert.deepEqual(machine.state.difference, { what: 'x18', core: '0x0', model: '0x20' });
  assert.ok(machine.stopped());

  const whole = run(program);
  machine.load(program);
  for (let i = 0; !machine.stopped(); i++) i % 3 ? machine.cycle() : machine.instruction();
  const { phase, pc, cycles, instructions, difference } = machine.state;
  assert.deepEqual({ phase, pc, cycles, instructions, difference }, { phase: whole.phase, pc: whole.pc, cycles: whole.cycles, instructions: whole.instructions, difference: null });
  assert.equal(Buffer.from(machine.takeOutput()).toString(), whole.output);
});

test('#lab/core loads nothing before the tab is opened and keeps to the rules of the site', () => {
  const lab = text('lab.js');
  for (const name of ['index.html', 'app.js']) assert.ok(!/lab_core|core64|rv64_asm/.test(text(name)), `${name} must not mention the processor page`);
  assert.ok(hasCard('core') && lab.includes('./lab_core.js'));
  const js = ['lab_core.js', 'core64.js', 'core64_programs.js', 'rv64_asm.js'].map(text).join('\n');
  assert.ok(!/\.style\b|innerHTML|eval\(/.test(js), 'no inline styles, no innerHTML');
  assert.ok(!/^import /m.test(js), 'other modules are loaded with the version number');
  assert.ok(!text('lab_core.css').includes('@keyframes'));
  const tips = bytes('tips.wasm');
  for (const key of ['lab-tab-core', 'lab.core.scope']) assert.ok((key === cardId('core') || lab.includes(`'${key}'`)) && tips.includes(`${key}\x1f`), `tips.wasm must explain ${key}`);
});

test('#lab/core in Chrome: type, step, run, flip a bit, and stand still afterwards', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
  t.after(() => cdp.close());
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/core` });
  const seen = await cdp.evalJs(`(async () => {
    const until = async (ready) => { for (let i = 0; i < 400 && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); };
    const get = (id) => document.getElementById(id);
    const status = () => get('cr-status').innerText;
    const type = (program) => { get('cr-editor').value = program; get('cr-editor').dispatchEvent(new Event('input')); };
    await until(() => get('cr-run') && getComputedStyle(get('cr-output')).whiteSpace === 'pre');
    const out = {};
    get('cr-cycle').click();
    out.decode = get('cr-sentence').textContent;
    get('cr-cycle').click();
    out.execute = get('cr-sentence').textContent;
    out.lit = [...document.querySelectorAll('.cr-wire.is-on')].map((wire) => wire.dataset.wire);
    get('cr-run').click();
    await until(() => status().includes('FINISHED'));
    out.finished = status();
    out.output = get('cr-output').textContent;
    type('li a0, 1\\nrdtime a0');
    out.errors = get('cr-errors').innerText;
    out.changed = status();
    type('loop: addi a0, a0, 1\\nj loop');
    get('cr-run').click();
    await until(() => /[\\d,]{5,} instructions/.test(status()));
    out.running = status();
    get('cr-run').click();
    out.paused = status();
    await new Promise((r) => setTimeout(r, 200));
    out.still = status();
    get('cr-flip').click();
    get('cr-run').click();
    await until(() => status().includes('DIFFER'));
    out.differ = status();
    const view = get('lab-view');
    out.overflow = view.scrollWidth - view.clientWidth;
    return out;
  })()`);
  assert.equal(seen.decode, 'Decode: 0x00000517 means "auipc a0, 0x0". The registers zero and zero are read.');
  assert.equal(seen.execute, 'Execute: the result 0x80000000 goes to a0.');
  assert.deepEqual(seen.lit.sort(), ['advance', 'operands', 'result']);
  assert.match(seen.finished, /All registers and all 64 KB of memory agree[^]*183 instructions · 585 clock cycles/);
  assert.equal(seen.output, 'Hello from a circuit with a proof.\n');
  assert.match(seen.errors, /LINE 2[^]*This processor has no rdtime/);
  assert.match(seen.changed, /The program has errors/);
  assert.match(seen.running, /RUNNING/);
  assert.match(seen.paused, /PAUSED/);
  assert.equal(seen.still, seen.paused);
  assert.match(seen.differ, /Bit \d+ of a0 was flipped in the circuit only\. a0 is 0x[\da-f]+ in the circuit and 0x[\da-f]+ in the emulator/);
  assert.equal(seen.overflow, 0);
});

test('#lab/core: 76-instruction resolution checker matches ResolutionCore64.lean word for word and runs KS-18 & guards in lockstep', () => {
  // Independent RV64I instruction encoder matching physproof-system/isa/PhysProofISA/Rv64Isa.lean.
  const u32 = (x) => x >>> 0;
  const bits = (v, n) => (v >>> 0) & ((1 << n) - 1);
  const encLui = (rd, imm20) => u32((bits(imm20, 20) << 12) | (rd << 7) | 0x37);
  const encAuipc = (rd, imm20) => u32((bits(imm20, 20) << 12) | (rd << 7) | 0x17);
  const encJal = (rd, off) => {
    const o = off & 0x1fffff;
    return u32((((o >>> 20) & 1) << 31) | (((o >>> 1) & 0x3ff) << 21) | (((o >>> 11) & 1) << 20) | (((o >>> 12) & 0xff) << 12) | (rd << 7) | 0x6f);
  };
  const encBr = (f3, rs1, rs2, off) => {
    const o = off & 0x1fff;
    return u32((((o >>> 12) & 1) << 31) | (((o >>> 5) & 0x3f) << 25) | (rs2 << 20) | (rs1 << 15) | (f3 << 12) | (((o >>> 1) & 0xf) << 8) | (((o >>> 11) & 1) << 7) | 0x63);
  };
  const encLd = (rd, rs1, imm12) => u32((bits(imm12, 12) << 20) | (rs1 << 15) | (3 << 12) | (rd << 7) | 0x03);
  const encSt = (f3, rs1, rs2, imm12) => {
    const m = bits(imm12, 12);
    return u32(((m >>> 5) << 25) | (rs2 << 20) | (rs1 << 15) | (f3 << 12) | ((m & 0x1f) << 7) | 0x23);
  };
  const encI = (f3, rd, rs1, imm12) => u32((bits(imm12, 12) << 20) | (rs1 << 15) | (f3 << 12) | (rd << 7) | 0x13);
  const encSlli = (rd, rs1, sh) => u32(((sh & 0x3f) << 20) | (rs1 << 15) | (1 << 12) | (rd << 7) | 0x13);
  const encOp = (f7, f3, rd, rs1, rs2) => u32((f7 << 25) | (rs2 << 20) | (rs1 << 15) | (f3 << 12) | (rd << 7) | 0x33);
  const [rX0, rI, rJ, rV, rForm, rWork, rPtr, rP1, rN1, rP2, rN2, rMask, rTmp, rProof, rWPtr, rNumC, rTot, rRem, rLP, rLN, r64, rUart] =
    [0, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 18, 19, 20, 21, 22, 23, 24, 25, 26];
  const off = (s, d) => 4 * (d - s);
  const expectedWords = [
    encAuipc(rTmp, 0), encLui(rPtr, 1), encOp(0, 0, rPtr, rTmp, rPtr),
    encLui(rForm, 2), encOp(0, 0, rForm, rTmp, rForm),
    encLui(rWork, 4), encOp(0, 0, rWork, rTmp, rWork),
    encLui(rProof, 8), encOp(0, 0, rProof, rTmp, rProof),
    encI(0, rWPtr, rWork, 0), encLui(rUart, 0x10000), encI(0, r64, rX0, 64),
    encLd(rNumC, rPtr, 0), encLd(rRem, rPtr, 8),
    encBr(0, rNumC, rX0, off(14, 73)), encI(0, rTmp, rX0, 512), encBr(6, rTmp, rNumC, off(16, 73)),
    encI(0, rTmp, rX0, 1024), encBr(6, rTmp, rRem, off(18, 73)),
    encI(0, rTot, rNumC, 0), encI(0, rTmp, rNumC, 0xfff), encSlli(rTmp, rTmp, 4),
    encOp(0, 0, rPtr, rForm, rTmp), encLd(rLP, rPtr, 0), encLd(rLN, rPtr, 8),
    encBr(0, rRem, rX0, off(25, 68)),
    encLd(rI, rProof, 0), encLd(rJ, rProof, 8), encLd(rV, rProof, 16),
    encBr(7, rV, r64, off(29, 73)), encBr(7, rI, rTot, off(30, 73)), encBr(7, rJ, rTot, off(31, 73)),
    encBr(6, rI, rNumC, off(32, 37)), encOp(0x20, 0, rTmp, rI, rNumC), encSlli(rTmp, rTmp, 4),
    encOp(0, 0, rPtr, rWork, rTmp), encJal(rX0, off(36, 39)),
    encSlli(rTmp, rI, 4), encOp(0, 0, rPtr, rForm, rTmp), encLd(rP1, rPtr, 0), encLd(rN1, rPtr, 8),
    encBr(6, rJ, rNumC, off(41, 46)), encOp(0x20, 0, rTmp, rJ, rNumC), encSlli(rTmp, rTmp, 4),
    encOp(0, 0, rPtr, rWork, rTmp), encJal(rX0, off(45, 48)),
    encSlli(rTmp, rJ, 4), encOp(0, 0, rPtr, rForm, rTmp), encLd(rP2, rPtr, 0), encLd(rN2, rPtr, 8),
    encI(0, rMask, rX0, 1), encOp(0, 1, rMask, rMask, rV),
    encOp(0, 7, rTmp, rP1, rMask), encBr(0, rTmp, rX0, off(53, 73)),
    encOp(0, 7, rTmp, rN2, rMask), encBr(0, rTmp, rX0, off(55, 73)),
    encI(4, rMask, rMask, 0xfff), encOp(0, 7, rP1, rP1, rMask), encOp(0, 6, rLP, rP1, rP2),
    encOp(0, 7, rN2, rN2, rMask), encOp(0, 6, rLN, rN1, rN2),
    encSt(3, rWPtr, rLP, 0), encSt(3, rWPtr, rLN, 8),
    encI(0, rWPtr, rWPtr, 16), encI(0, rProof, rProof, 24),
    encI(0, rTot, rTot, 1), encI(0, rRem, rRem, 0xfff), encJal(rX0, off(67, 25)),
    encOp(0, 6, rTmp, rLP, rLN), encBr(1, rTmp, rX0, off(69, 73)),
    encI(0, rTmp, rX0, 0x52), encSt(0, rUart, rTmp, 0), 0x10500073,
    encI(0, rTmp, rX0, 0x46), encSt(0, rUart, rTmp, 0), 0x10500073,
  ];
  const prog = assemble(RESOLUTION_PROG_SOURCE);
  assert.deepEqual(prog.errors, []);
  assert.deepEqual(words(prog), expectedWords);

  // KS-18 geometry & double incidence independent check
  assert.equal(KS18_RAYS.length, 18);
  assert.equal(KS18_TETRADS.length, 9);
  assert.equal(KS18_FORMULA.length, 63);
  assert.equal(KS18_PROOF.length, 135);
  const dot = (a, b) => a.reduce((acc, v, k) => acc + v * b[k], 0);
  const freq = Array(18).fill(0);
  for (const t of KS18_TETRADS) {
    for (let p = 0; p < 4; p++) {
      freq[t[p]]++;
      for (let q = p + 1; q < 4; q++) assert.equal(dot(KS18_RAYS[t[p]], KS18_RAYS[t[q]]), 0);
    }
  }
  assert.deepEqual(freq, Array(18).fill(2));

  // Every preset matches on Core64 lockstep + JS mirror + zero read-only DRAM writes
  for (const preset of RESOLUTION_PRESETS) {
    const mirror = checkResolution64Js(preset.formula, preset.steps);
    assert.equal(mirror.accepted ? 'R' : 'F', preset.expectedUart, `${preset.key} mirror`);
    const image = buildResolutionImage(preset.formula, preset.steps);
    machine.load(image);
    while (!machine.stopped() && machine.state.instructions < 50_000) machine.instruction();
    const uart = Buffer.from(machine.takeOutput()).toString();
    assert.deepEqual(
      [preset.key, machine.state.phase, machine.state.difference, machine.memoryDifference(), uart, readOnlyRamDiffs(image, machine)],
      [preset.key, HALTED, null, -1, preset.expectedUart, 0]
    );
    assert.ok(machine.state.cycles <= 75 * (32 + 39 * preset.steps.length), `${preset.key} cycle bound`);
    if (preset.key === 'ks18') {
      assert.deepEqual([machine.state.instructions, machine.state.cycles], [5044, 16081]);
      // Final derived clause at WORK_BASE + 16 * 134 must be (0, 0)
      assert.deepEqual([machine.read(RESOLUTION_MEM.WORK_BASE + 16 * 134), machine.read(RESOLUTION_MEM.WORK_BASE + 16 * 134 + 8)], [0n, 0n]);
    }
    if (preset.key === 'ks18_spoiled') assert.deepEqual([machine.state.instructions, machine.state.cycles], [5027, 16030]);
  }
});

test('#lab/core in Chrome: resolution proof checker runs KS-18, spoils a bit, steps, and has zero overflow', async (t) => {
  const chromeBin = findChromeBinary();
  if (!chromeBin) {
    t.skip('No local Chromium/Chrome binary available');
    return;
  }
  const { srv, port } = await startStaticServer();
  t.after(() => closeServer(srv));
  const chrome = await launchChrome(chromeBin);
  t.after(() => chrome.shutdown());
  for (const [width, height, mobile] of [[1440, 900, false], [390, 844, true]]) {
    const cdp = await openCdpPage(chrome.cdpPort, 'about:blank');
    t.after(() => cdp.close());
    await cdp.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile });
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${port}/#lab/core` });
    const seen = await cdp.evalJs(`(async () => {
      const until = async (ready) => { for (let i = 0; i < 400 && !ready(); i++) await new Promise((r) => setTimeout(r, 25)); };
      const get = (id) => document.getElementById(id);
      await until(() => get('cr-res-run') && get('cr-theorems'));
      const out = {};
      out.theoremsClosed = !get('cr-theorems').open;
      out.verdictText = document.querySelector('.cr-verdict').innerText;
      out.theoremsText = get('cr-theorems').textContent;
      out.claimsRows = [...document.querySelectorAll('.cr-claims tbody tr')].map((tr) => [...tr.children].map((td) => td.textContent));
      out.resBadge = document.querySelector('.cr-res-badge').textContent;
      out.parityInit = get('cr-ks-parity').textContent;
      get('cr-res-run').click();
      out.ks18Verdict = get('cr-res-verdict').innerText;
      get('cr-res-spoil').click();
      out.spoiledVerdict = get('cr-res-verdict').innerText;
      get('cr-res-restore').click();
      document.querySelector('[data-preset="v64"]').click();
      get('cr-res-run').click();
      out.v64Verdict = get('cr-res-verdict').innerText;
      document.querySelector('[data-preset="unsat3"]').click();
      get('cr-res-step').click();
      out.step1 = get('cr-res-verdict').innerText;
      get('cr-res-step').click();
      out.step2 = get('cr-res-verdict').innerText;
      // Regression: stepping onto a failing step advances inspector & picker to the failing step (OOB step 1 and KS-18 spoiled step 2)
      document.querySelector('[data-preset="oob"]').click();
      get('cr-res-step').click();
      out.oobPick = get('cr-res-step-pick').value;
      out.oobDetail = get('cr-res-detail').innerText;
      document.querySelector('[data-preset="trunc"]').click();
      get('cr-res-run').click();
      out.truncVerdict = get('cr-res-verdict').innerText;
      document.querySelector('[data-preset="ks18"]').click();
      get('cr-res-step-pick').value = '1';
      get('cr-res-step-pick').dispatchEvent(new Event('change'));
      get('cr-res-spoil').click();
      get('cr-res-reset').click();
      get('cr-res-step').click();
      out.ksStep1Pick = get('cr-res-step-pick').value;
      get('cr-res-step').click();
      out.ksStep2Pick = get('cr-res-step-pick').value;
      out.ksStep2Detail = get('cr-res-detail').innerText;
      const view = get('lab-view');
      const tbl = document.querySelector('.cr-claims');
      out.overflow = view.scrollWidth - view.clientWidth;
      out.claimsClipped = Math.max(0, Math.round(tbl.getBoundingClientRect().right - view.getBoundingClientRect().right));
      return out;
    })()`);
    assert.equal(seen.theoremsClosed, true, `${width}px: formal Lean statements start collapsed`);
    assert.match(seen.verdictText, /CORE64 CHECKER: PROVED/);
    assert.match(seen.verdictText, /BROWSER RUNS ARE COMPUTED/);
    assert.doesNotMatch(seen.verdictText, /PINNED|awaiting proof|currently sorry/i);
    for (const thm of [
      'PhysProofSystem.ResolutionCore64.resolutionCore64_uart_refuted_implies_unsat',
      'PhysProofSystem.ResolutionCore64.resolutionCore64_bounded_steps_uart_refuted_implies_unsat',
      'PhysProofSystem.ResolutionCore64.resolutionCore64_ks18_refutation_and_controls',
    ]) assert.ok(seen.theoremsText.includes(thm), `${width}px: theorem box names ${thm}`);
    assert.doesNotMatch(seen.theoremsText, /pinned|awaiting proof|currently sorry/i);
    const resCoreRow = seen.claimsRows.find((r) => r[1] === 'Resolution checker on Core64');
    assert.ok(resCoreRow, `${width}px: Resolution checker on Core64 ledger row exists`);
    assert.equal(resCoreRow[0], 'PROVED', `${width}px: Resolution checker on Core64 must be PROVED`);
    assert.match(resCoreRow[4], /resolutionCore64_uart_refuted_implies_unsat[^]*resolutionCore64_bounded_steps_uart_refuted_implies_unsat[^]*resolutionCore64_ks18_refutation_and_controls/);
    const hwRow = seen.claimsRows.find((r) => r[1] === 'Hardware');
    assert.equal(hwRow?.[0], 'OPEN', `${width}px: Hardware must stay OPEN`);
    assert.match(seen.resBadge, /COMPUTED IN WASM/);
    assert.match(seen.parityInit, /8 \/ 9.*always even, never 9/);
    assert.match(seen.ks18Verdict, /UART R \(0x52\) · REFUTED ON CORE64[^]*5,044 instructions · 16,081 clock cycles[^]*lockstep 0 diffs · RO DRAM 0 \/ 49,152 B changed/);
    assert.match(seen.spoiledVerdict, /UART F \(0x46\) · REJECTED ON CORE64[^]*Bit 0 flipped in step 135 v \(9 → 8\)[^]*5,027 instructions · 16,030 clock cycles[^]*RO DRAM 0 \/ 49,152 B changed/);
    assert.match(seen.v64Verdict, /UART F \(0x46\) · REJECTED ON CORE64[^]*pivot v = 64/);
    assert.match(seen.step1, /STEPPING ON CORE64 · 1 \/ 2 STEPS DERIVED/);
    assert.match(seen.step2, /UART R \(0x52\) · REFUTED ON CORE64/);
    assert.equal(seen.oobPick, '0', `${width}px: OOB failure selects step 1 (index 0)`);
    assert.match(seen.oobDetail, /STEP 1 \/ 2[^]*REJECTED/);
    assert.match(seen.truncVerdict, /after step 1: final clause is not empty/);
    assert.equal(seen.ksStep1Pick, '0', `${width}px: KS-18 step 1 selects index 0`);
    assert.equal(seen.ksStep2Pick, '1', `${width}px: KS-18 spoiled step 2 failure advances inspector to index 1`);
    assert.match(seen.ksStep2Detail, /STEP 2 \/ 135[^]*REJECTED/);
    assert.equal(seen.overflow, 0, `${width}px overflow`);
    assert.equal(seen.claimsClipped, 0, `${width}px claims table clipped past #lab-view`);
  }
});
