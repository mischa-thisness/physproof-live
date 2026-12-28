import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

import { createMachine } from '../public/core64.js';
import { PROGRAMS } from '../public/core64_programs.js';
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
