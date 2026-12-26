// #lab/core: a visitor types a RISC-V program, and the processor circuit of physproof-system runs it, wire by wire.
// The page loads nothing of this before the tab is opened, and draws only while something changes.

const VERSION = new URL(import.meta.url).search;
const assetUrl = (path) => `${path}${VERSION}`;
const [{ assemble, REGISTERS, ORIGIN }, { createMachine, csrName, CAUSES, CSRS, MODES, PHASES, protectedRanges }, { PROGRAMS }, { MISSING }] = await Promise.all([
  import(assetUrl('./rv64_asm.js')),
  import(assetUrl('./core64.js')),
  import(assetUrl('./core64_programs.js')),
  import(assetUrl('./figures.js')),
]);

const REPOSITORY = 'https://github.com/mischa-thisness/physproof-system/blob/main/silicon/';
const OUTPUT_LIMIT = 65536;
const LISTING_ROWS = 15;
const SHOWN_CSRS = ['mode', 'mstatus', 'mtvec', 'mepc', 'mcause', 'mtval', 'mscratch', 'mcycle', 'minstret'];
const PHASE_LABELS = { 0: 'FETCH', 1: 'DECODE', 2: 'EXECUTE', 3: 'MEMORY', 4: 'MULTIPLY OR DIVIDE', 6: 'EXCEPTION' };
const FRAME_MS = 9; // how long one frame computes at full speed
const SPEEDS = [
  { key: 'slow', label: '3 CYCLES/S' },
  { key: 'medium', label: '1 INSTRUCTION/FRAME' },
  { key: 'full', label: 'FULL SPEED' },
];

const hex = (value, digits = 1) => `0x${value.toString(16).padStart(digits, '0')}`;
const count = (value) => (Number.isFinite(value) ? value.toLocaleString('en-US') : MISSING);

function el(tag, className = '', text = null) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== null) node.textContent = text;
  return node;
}
function svg(tag, attributes = {}, text = null) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  if (text !== null) node.textContent = text;
  return node;
}
function button(label, action, className = '') {
  const node = el('button', `btn btn-xs ${className}`.trim(), label);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}
/** Sets the text only if it differs, so that an unchanged value costs no layout. */
function put(node, text) {
  if (node.textContent !== text) node.textContent = text;
}

// Boxes and connections of the drawing. A connection is lit in the cycles in which the circuit uses its value.
const BOXES = {
  pc: { x: 16, y: 36, w: 164, h: 68, title: 'PROGRAM COUNTER' },
  next: { x: 16, y: 222, w: 164, h: 68, title: 'NEXT ADDRESS' },
  memory: { x: 244, y: 36, w: 164, h: 254, title: 'MEMORY · 8 BANKS' },
  instruction: { x: 474, y: 36, w: 206, h: 68, title: 'INSTRUCTION' },
  registers: { x: 474, y: 150, w: 206, h: 140, title: 'REGISTERS' },
  output: { x: 746, y: 36, w: 198, h: 68, title: 'OUTPUT' },
  alu: { x: 746, y: 150, w: 198, h: 140, title: 'ARITHMETIC' },
};
const CONNECTIONS = {
  fetch: 'M180 70H244',
  word: 'M408 70H474',
  numbers: 'M577 104V150',
  operands: 'M680 220H746',
  loaded: 'M408 200H474',
  stored: 'M474 258H408',
  address: 'M790 290V318H326V290',
  result: 'M860 290V340H577V290',
  target: 'M920 290V362H98V290',
  advance: 'M98 222V104',
  sent: 'M845 150V104',
};

/** Which connections carry a value in this cycle. */
export function activeConnections(phase, on) {
  if (phase === 0) return on('unsupported') ? [] : ['fetch'];
  if (phase === 1) return ['word', 'numbers'];
  if (phase === 3) return ['loaded', 'advance'];
  if (phase === 4) return on('md_done') ? ['operands', 'result', 'advance'] : ['operands', 'result'];
  if (phase === 6) return ['advance'];
  if (phase !== 2) return [];
  const active = ['operands'];
  if (on('is_load') || on('is_store')) active.push('address');
  if (on('store')) active.push('stored');
  if (on('uart_we')) active.push('sent');
  if (on('write_rd')) active.push('result');
  if (on('jump')) active.push('target');
  if (!on('trap') && !on('start_load') && !on('md_start')) active.push('advance');
  return active;
}

const modeName = (wire) => MODES[Number(wire('priv'))];
/** Why the circuit stops before the next instruction, or '' if it doesn't. */
const missingPart = (wire) => (wire('unsupported') === 1n ? `the program has switched on address translation for ${wire('priv') === 3n ? 'its data' : modeName(wire)}` : '');
/** Why a load or store of this cycle is an exception. */
function refusal(wire) {
  const store = wire('is_store') === 1n;
  if (wire('permitted') === 1n) return `There is no memory at ${hex(wire('addr'))}.`;
  return `Memory protection does not allow ${MODES[Number(wire('acc_priv'))]} to ${store ? 'write to' : 'read'} ${hex(wire('fault_addr'))}.`;
}

/** One sentence on what the circuit does in this cycle. */
export function describeCycle({ phase, wire, disassemble, unhandled = false }) {
  const on = (name) => wire(name) === 1n;
  const name = (number) => REGISTERS[Number(number)];
  const destination = () => (wire('rd') === 0n ? 'nowhere, because zero always stays 0' : `to ${name(wire('rd'))}`);
  switch (PHASES[phase]) {
    case 'fetch':
      if (unhandled) return 'Stopped: the program has no handler for the exception. The circuit itself would go on at address 0, where there is no memory.';
      if (missingPart(wire)) return `Fetch: ${missingPart(wire)}, and this circuit does not have that. It stops.`;
      if (!on('permitted')) return `Fetch: memory protection does not allow ${modeName(wire)} to run the instruction at ${hex(wire('pc'))}. This is an exception.`;
      if (!on('in_ram')) return `Fetch: there is no memory at ${hex(wire('pc'))}. This is an exception.`;
      return `Fetch: the memory reads the instruction at ${hex(wire('pc'))}.`;
    case 'decode': {
      const word = Number(wire('word'));
      return `Decode: ${hex(word, 8)} means "${disassemble(word)}". The registers ${name((word >>> 15) & 31)} and ${name((word >>> 20) & 31)} are read.`;
    }
    case 'execute': {
      const at = hex(wire('addr'));
      if (on('trap')) return `Execute: this is an exception. ${on('mem_fault') ? `${refusal(wire)} ` : ''}The instruction changes nothing, and the next cycle prepares the handler.`;
      if (on('is_mret') || on('is_sret')) return `Execute: back from the exception. The program goes on at ${hex(wire('npc'))}.`;
      if (on('is_csr')) {
        const csr = csrName(Number(wire('csr_no')));
        return `Execute: the value ${hex(wire('csr_rd'))} of ${csr} goes ${destination()}${on('csr_writes') ? `, and ${hex(wire('csr_new'))} is written to ${csr}` : ''}.`;
      }
      if (on('is_wfi')) return 'Execute: wfi stops the processor.';
      if (on('is_fence')) return 'Execute: a fence has nothing to do here, because the memory is always in order.';
      if (on('uart_we')) return `Execute: the byte ${hex(wire('uart_data'), 2)} goes to the output.`;
      if (on('md_start')) return 'Execute: the unit for multiplication and division takes the absolute values of both numbers. 64 rounds with one bit each follow.';
      if (on('is_store')) return on('store') ? `Execute: ${count(Number(wire('size')) + 1)} byte${on('is_byte') ? '' : 's'} of ${hex(wire('b'))} go to address ${at}.` : `Execute: the store to ${at} has no effect.`;
      if (on('start_load')) return `Execute: the address is ${at}. The memory starts to read there.`;
      if (on('is_branch')) return on('taken') ? `Execute: the condition holds. The program goes on at ${hex(wire('target'))}.` : 'Execute: the condition does not hold. The program goes on with the next instruction.';
      if (on('jump')) return `Execute: jump to ${hex(wire('target'))}. The address after this instruction goes ${destination()}.`;
      return `Execute: the result ${hex(wire('result'))} goes ${destination()}.`;
    }
    case 'memory':
      return `Memory: the loaded value ${hex(wire('loaded'))} goes ${destination()}.`;
    case 'multiply or divide': {
      const round = `Round ${65 - Number(wire('cnt'))} of 64`;
      if (on('md_done')) return `Last cycle: the result ${hex(wire('md_val'))}, with its sign, goes ${destination()}.`;
      if (wire('f3') & 4n) return on('md_fits') ? `${round}: the divisor ${hex(wire('b'))} fits into ${hex(wire('md_rest'))} and is subtracted. The next bit of the quotient is 1.` : `${round}: the divisor ${hex(wire('b'))} does not fit into ${hex(wire('md_rest'))}. The next bit of the quotient is 0.`;
      return `${round}: the lowest bit of a is ${wire('a') & 1n}, so ${wire('a') & 1n ? hex(wire('b')) : 'nothing'} is added to hi. Then hi and a move one place to the right.`;
    }
    case 'halted':
      return 'The program has ended with wfi.';
    case 'exception':
      return `Exception: cause ${wire('cause')} (${CAUSES[Number(wire('cause'))]}) goes to mcause, ${hex(wire('tval'))} to mtval and ${hex(wire('pc'))} to mepc. The handler starts at the address in mtvec, ${hex(wire('mtvec') & ~3n)}.`;
    default:
      return `Stopped: ${missingPart(wire)}, and this circuit does not have that.`;
  }
}

function drawCircuit() {
  const root = svg('svg', { viewBox: '0 20 960 358', class: 'cr-svg', role: 'img', 'aria-label': 'Drawing of the processor with the values of this clock cycle' });
  const defs = svg('defs');
  for (const kind of ['off', 'on']) {
    const marker = svg('marker', { id: `cr-arrow-${kind}`, viewBox: '0 0 8 8', refX: 7, refY: 4, markerWidth: 8, markerHeight: 8, markerUnits: 'userSpaceOnUse', orient: 'auto' });
    marker.append(svg('path', { d: 'M0 0.5L8 4L0 7.5Z', class: `cr-arrow-${kind}` }));
    defs.append(marker);
  }
  root.append(defs);
  const connections = {};
  for (const [key, d] of Object.entries(CONNECTIONS)) root.append((connections[key] = svg('path', { d, class: 'cr-wire', 'data-wire': key })));
  const boxes = {};
  for (const [key, box] of Object.entries(BOXES)) {
    const group = svg('g', { class: 'cr-box', 'data-box': key });
    group.append(svg('rect', { x: box.x, y: box.y, width: box.w, height: box.h }), svg('text', { x: box.x + 10, y: box.y + 18, class: 'cr-box-title' }, box.title));
    root.append(group);
    boxes[key] = group;
  }
  const values = {};
  const value = (key, box, line, className = 'cr-box-value') => {
    const { x, y } = BOXES[box];
    boxes[box].append((values[key] = svg('text', { x: x + 10, y: y + 18 + 20 * line, class: className })));
  };
  value('pc', 'pc', 1);
  value('phase', 'pc', 2, 'cr-box-note');
  value('next', 'next', 1);
  value('nextNote', 'next', 2, 'cr-box-note');
  for (let i = 0; i < 8; i++) value(`bank${i}`, 'memory', 1.4 + 1.25 * i, 'cr-box-note');
  value('word', 'instruction', 1);
  value('text', 'instruction', 2, 'cr-box-note');
  value('a', 'registers', 1.3);
  value('aNote', 'registers', 2.2, 'cr-box-note');
  value('b', 'registers', 3.7);
  value('bNote', 'registers', 4.6, 'cr-box-note');
  value('result', 'alu', 1.3);
  value('resultNote', 'alu', 2.2, 'cr-box-note');
  value('address', 'alu', 3.7);
  value('addressNote', 'alu', 4.6, 'cr-box-note');
  value('sent', 'output', 1);
  value('sentNote', 'output', 2, 'cr-box-note');
  return { root, connections, boxes, values };
}

function addStylesheet() {
  if (document.getElementById('lab-core-css-link')) return;
  const link = el('link');
  link.id = 'lab-core-css-link';
  link.rel = 'stylesheet';
  link.href = assetUrl('/lab_core.css');
  document.head.append(link);
}

async function load(path, kind = 'arrayBuffer') {
  const response = await fetch(assetUrl(path), { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`${path} could not be loaded (HTTP ${response.status}).`);
  return response[kind]();
}

export async function mountCoreLabPanel(container) {
  addStylesheet();
  const [coreBytes, modelBytes, record] = await Promise.all([load('/core64.wasm'), load('/riscv.wasm'), load('/core64.json', 'json').catch(() => null)]);
  const machine = await createMachine(coreBytes, modelBytes);
  const on = (name) => machine.wire(name) === 1n;

  let speed = 'full';
  let running = false;
  let paused = false;
  let dirty = false;
  let timer = 0;
  let frame = 0;
  let printed = 0;
  let decoder = new TextDecoder();
  let listing = [];
  let flipped = '';
  let fault = '';
  let protectionShown = null;

  const card = (title) => {
    const section = el('section', 'lab-card cr-card');
    const head = el('div', 'cr-head');
    head.append(el('h3', 'cr-title', title));
    section.append(head);
    return { section, head };
  };

  // Introduction
  const intro = card('A PROCESSOR WITH A PROOF, RUNNING YOUR PROGRAM');
  intro.section.append(
    el('p', 'cr-p', 'This 64-bit RISC-V processor is a circuit written in Lean. A theorem says that it runs every program as the RISC-V model of this project does. Type a program and watch the circuit run it: every value below comes from its wires and registers.')
  );

  // Program
  const program = card('PROGRAM');
  const examples = el('div', 'cr-row');
  const exampleButtons = new Map();
  for (const example of PROGRAMS) {
    const chip = button(example.label, () => choose(example), 'cr-chip');
    exampleButtons.set(example.key, chip);
    examples.append(chip);
  }
  const editor = el('textarea', 'cr-editor');
  editor.id = 'cr-editor';
  editor.spellcheck = false;
  editor.autocapitalize = 'off';
  editor.setAttribute('autocorrect', 'off');
  editor.setAttribute('aria-label', 'Program in RISC-V assembly language');
  editor.addEventListener('input', () => {
    stop();
    dirty = true;
    for (const chip of exampleButtons.values()) chip.classList.remove('active');
    check();
    drawControls();
  });
  const errors = el('ul', 'cr-errors');
  errors.id = 'cr-errors';
  errors.setAttribute('aria-live', 'polite');
  program.section.append(examples, editor, errors);

  // Controls, state and output
  const run = card('RUN');
  const runButton = button('RUN', () => (running ? stop() : start()), 'cr-main');
  runButton.id = 'cr-run';
  const cycleButton = button('ONE CYCLE', () => step('cycle'));
  cycleButton.id = 'cr-cycle';
  const instructionButton = button('ONE INSTRUCTION', () => step('instruction'));
  instructionButton.id = 'cr-instruction';
  const resetButton = button('RESET', () => reload());
  resetButton.id = 'cr-reset';
  const flipButton = button('FLIP A BIT', flip, 'cr-fault');
  flipButton.id = 'cr-flip';
  flipButton.title = 'Changes one bit of a register in the circuit only. The comparison should notice.';
  const controls = el('div', 'cr-row');
  controls.append(runButton, cycleButton, instructionButton, resetButton, flipButton);
  const speeds = el('div', 'cr-row');
  speeds.setAttribute('role', 'group');
  speeds.setAttribute('aria-label', 'Speed');
  const speedButtons = SPEEDS.map(({ key, label }) => {
    const chip = button(label, () => {
      speed = key;
      drawControls();
      if (running) schedule();
    }, 'cr-chip');
    speeds.append(chip);
    return [key, chip];
  });
  const status = el('div', 'cr-status');
  status.id = 'cr-status';
  const statusTitle = el('div', 'cr-status-title');
  const statusText = el('div', 'cr-status-text');
  const counts = el('div', 'cr-counts');
  status.append(statusTitle, statusText, counts);
  statusText.setAttribute('aria-live', 'polite');
  const output = el('pre', 'cr-output');
  output.id = 'cr-output';
  output.tabIndex = 0;
  output.setAttribute('aria-label', 'Output of the program');
  run.section.append(controls, speeds, status, el('div', 'cr-label', 'OUTPUT'), output);

  // Circuit
  const circuit = card('THE CIRCUIT IN THIS CLOCK CYCLE');
  const phases = el('ol', 'cr-phases');
  const phaseItems = Object.entries(PHASE_LABELS).map(([phase, label]) => ({ phase: Number(phase), item: el('li', 'cr-phase', label) }));
  phases.append(...phaseItems.map(({ item }) => item));
  circuit.head.append(phases);
  const sentence = el('p', 'cr-p cr-sentence');
  sentence.id = 'cr-sentence';
  const drawing = drawCircuit();
  const canvas = el('div', 'cr-canvas');
  canvas.append(drawing.root);
  circuit.section.append(sentence, canvas);

  // Registers and listing
  const registers = card('REGISTERS');
  const registerGrid = el('div', 'cr-registers');
  const registerCell = (grid, name) => {
    const cell = el('div', 'cr-register');
    const value = el('span', 'cr-register-value', '0');
    cell.append(el('span', 'cr-register-name', name), value);
    grid.append(cell);
    return { cell, value, last: 0n };
  };
  const registerCells = REGISTERS.map((name, i) => {
    const register = registerCell(registerGrid, name);
    register.cell.title = `x${i}`;
    return register;
  });
  const controlGrid = el('div', 'cr-registers');
  controlGrid.id = 'cr-control';
  const controlCells = SHOWN_CSRS.map((name) => ({ ...registerCell(controlGrid, name), index: CSRS.indexOf(name) }));
  const protection = el('div', 'cr-protection');
  protection.id = 'cr-protection';
  registers.section.append(registerGrid, el('div', 'cr-label', 'CONTROL REGISTERS'), controlGrid, el('div', 'cr-label', 'WHAT USER AND SUPERVISOR MODE MAY DO'), protection);
  const instructions = card('INSTRUCTIONS IN MEMORY');
  const table = el('table', 'cr-listing');
  const body = el('tbody');
  const listingRows = Array.from({ length: LISTING_ROWS }, () => {
    const row = el('tr');
    const cells = [el('td'), el('td'), el('td')];
    row.append(...cells);
    body.append(row);
    return { row, cells };
  });
  table.append(body);
  instructions.section.append(table);

  // All wires
  const wires = el('details', 'lab-card cr-card cr-wires');
  const summary = el('summary', 'cr-title', `ALL ${count(machine.wires.length)} WIRES AND REGISTERS OF THE CIRCUIT`);
  const filter = el('input', 'cr-filter');
  filter.type = 'search';
  filter.placeholder = 'Name';
  filter.setAttribute('aria-label', 'Show only wires whose name contains this');
  const wireGrid = el('div', 'cr-wire-grid');
  const wireCells = machine.wires.map(({ name, width }) => {
    const cell = el('div', 'cr-wire-cell');
    const value = el('span', 'cr-wire-value');
    cell.append(el('span', 'cr-wire-name', width === 1 ? name : `${name}[${width}]`), value);
    wireGrid.append(cell);
    return { name, width, cell, value };
  });
  filter.addEventListener('input', () => {
    const wanted = filter.value.trim().toLowerCase();
    for (const { name, cell } of wireCells) cell.hidden = !name.includes(wanted);
  });
  wires.addEventListener('toggle', drawWires);
  wires.append(summary, el('p', 'cr-note', 'The names are those in the Verilog file. A changed value is highlighted.'), filter, wireGrid);

  // What is known
  const claims = card('WHAT IS PROVED AND WHAT IS NOT');
  const compared = record?.compared;
  const list = el('dl', 'cr-claims');
  const claim = (term, text) => list.append(el('dt', '', term), el('dd', '', text));
  claim('Proved', 'After a reset, for every content of the memory and of the registers and for every number of instructions, the circuit described in Lean has the program counter, registers, memory, control registers, mode and output of the RISC-V model. This includes exceptions and the handler of the program, user and supervisor mode, and memory protection for every instruction, load and store. The circuit stops only at wfi, or before the first instruction that needs address translation, which it lacks. The proof uses only the three standard axioms of Lean (propext, Classical.choice, Quot.sound).');
  claim('Same time for all numbers', 'A multiplication or division always takes 68 clock cycles, whatever the numbers are. This is part of the proof, division by zero included.');
  claim('Slow, but small', 'Most other instructions take 3 cycles, so a multiplication takes as long as about 23 additions. The unit works on one bit per cycle, which saves space. The whole circuit needs about 16,500 logic cells (LUT4) and 1,700 one-bit registers of an ECP5 FPGA. More than a third of the cells check the memory protection. These sizes come from the synthesis tool Yosys 0.33.');
  claim('Tested', `The way from Lean to this page: a printer writes the circuit as Verilog, Yosys and clang turn that into WebAssembly. None of the three is verified. The result ran ${count(compared?.programs)} programs, most of them random, and was compared with the Lean model after each of ${count(compared?.instructions)} instructions. Differences: ${count(compared?.differences)}.`);
  claim('Compared here', 'While your program runs, a separate RISC-V emulator written in Rust runs it too. After every instruction the page compares all registers, the control registers, the program counter and the output, and at the end the whole memory. The emulator is not the Lean model.');
  claim('Operating system', '“Protected memory” and “A tiny kernel” are two test images of the project\'s own operating system, bit for bit. Lean theorems say that both end with their message, and that the kernel answers every call as its specification says. Those theorems are about another RISC-V model of the project, not about this circuit. The complete system also needs address translation.');
  claim('Not covered', 'Neither the circuit nor the RISC-V model has interrupts. Their counters mcycle and minstret count instructions, not clock cycles. The circuit has no address translation. After an exception without a handler this page stops, although the circuit would go on at address 0. The circuit has not run on an FPGA, and nobody has made a chip of it.');
  const links = el('div', 'cr-row');
  for (const [label, path] of [['CIRCUIT IN LEAN ↗', 'PhysProofSoC/Core64.lean'], ['THEOREM ↗', 'PhysProofSoC/Core64Correct.lean'], ['VERILOG ↗', 'rtl/pp_rv64im_core.v']]) {
    const link = el('a', 'btn btn-xs', label);
    link.href = REPOSITORY + path;
    link.target = '_blank';
    link.rel = 'noopener';
    links.append(link);
  }
  claims.section.append(list, links);

  const pair = (...sections) => {
    const node = el('div', 'cr-pair');
    node.append(...sections.map(({ section }) => section));
    return node;
  };
  const root = el('div', 'cr-root');
  root.append(intro.section, pair(program, run), circuit.section, pair(registers, instructions), wires, claims.section);
  container.replaceChildren(root);

  /* Actions */

  function check() {
    const result = assemble(editor.value);
    errors.replaceChildren(
      ...result.errors.slice(0, 8).map(({ line, message }) => {
        const item = el('li');
        item.append(button(`LINE ${line}`, () => selectLine(line)), el('span', '', message));
        return item;
      })
    );
    if (result.errors.length > 8) errors.append(el('li', '', `and ${result.errors.length - 8} more`));
    return result;
  }

  function selectLine(line) {
    const lines = editor.value.split('\n');
    const start = lines.slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
    editor.focus();
    editor.setSelectionRange(start, start + lines[line - 1].length);
  }

  function choose(example) {
    stop();
    editor.value = example.source;
    editor.scrollTop = 0;
    for (const [key, chip] of exampleButtons) chip.classList.toggle('active', key === example.key);
    reload();
  }

  /** Puts the typed program into both machines. False if it has errors. */
  function reload() {
    stop();
    const result = check();
    if (result.errors.length) {
      dirty = true;
      drawControls();
      return false;
    }
    machine.load(result.bytes);
    const view = new DataView(result.bytes.buffer);
    listing = [...result.lines.keys()].map((address) => {
      const word = view.getUint32(address - ORIGIN, true);
      return { address, word, text: machine.disassemble(word) };
    });
    dirty = false;
    flipped = '';
    fault = '';
    printed = 0;
    decoder = new TextDecoder();
    output.textContent = '';
    for (const register of registerCells) register.last = 0n;
    for (const register of controlCells) register.last = machine.csrs[register.index];
    draw();
    return true;
  }

  function start() {
    if ((dirty || machine.stopped() || fault) && !reload()) return;
    running = true;
    drawControls();
    schedule();
  }

  function stop() {
    if (!running) return;
    running = false;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    draw();
  }

  function step(kind) {
    stop();
    if ((dirty || machine.stopped() || fault) && !reload()) return;
    machine[kind]();
    draw();
  }

  function flip() {
    if (dirty || machine.stopped()) return;
    const used = registerCells.map((_, i) => i).filter((i) => i && machine.registers[i] !== 0n);
    const register = used.length ? used[Math.floor(Math.random() * used.length)] : 10;
    const bit = Math.floor(Math.random() * 64);
    machine.flipBit(register, bit);
    flipped = `Bit ${bit} of ${REGISTERS[register]} was flipped in the circuit only.`;
    draw();
  }

  function schedule() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    if (!running || paused) return;
    if (speed === 'slow') timer = setTimeout(advance, 333);
    else frame = requestAnimationFrame(advance);
  }

  function advance() {
    try {
      if (speed === 'slow') machine.cycle();
      else if (speed === 'medium') machine.instruction();
      else for (const end = performance.now() + FRAME_MS; performance.now() < end && !machine.stopped() && printed < OUTPUT_LIMIT; ) for (let i = 0; i < 200 && !machine.stopped(); i++) machine.instruction();
      takeOutput();
      if (printed >= OUTPUT_LIMIT) fault = `The program has printed more than ${count(OUTPUT_LIMIT)} bytes. The page stops here.`;
    } catch (error) {
      fault = error.message;
    }
    if (machine.stopped() || fault) running = false;
    draw();
    schedule();
  }

  /* Drawing */

  function takeOutput() {
    const bytes = machine.takeOutput();
    if (!bytes.length) return;
    printed += bytes.length;
    output.append(decoder.decode(new Uint8Array(bytes), { stream: true }));
    output.scrollTop = output.scrollHeight;
  }

  function drawControls() {
    put(runButton, running ? 'PAUSE' : 'RUN');
    flipButton.disabled = dirty || machine.stopped();
    for (const [key, chip] of speedButtons) {
      chip.classList.toggle('active', key === speed);
      chip.setAttribute('aria-pressed', String(key === speed));
    }
    drawStatus();
  }

  function drawStatus() {
    const state = machine.state;
    const { difference } = state;
    let kind = '';
    let title = 'READY';
    let text = 'Press RUN, or go cycle by cycle.';
    if (fault) [kind, title, text] = ['is-warn', 'STOPPED', fault];
    else if (dirty) [kind, title, text] = ['is-warn', 'CHANGED', errors.childElementCount ? 'The program has errors.' : 'RUN loads the new program.'];
    else if (difference) [kind, title, text] = ['is-bad', 'THE CIRCUIT AND THE EMULATOR DIFFER', `${/^x\d/.test(difference.what) ? REGISTERS[Number(difference.what.slice(1))] : difference.what} is ${difference.core} in the circuit and ${difference.model} in the emulator, after instruction ${count(state.instructions)}.`];
    else if (machine.stopped()) {
      const at = machine.memoryDifference();
      const memory = at < 0 ? 'All registers and all 64 KB of memory agree with the emulator.' : `The memories differ at ${hex(at)}.`;
      kind = at < 0 ? 'is-good' : 'is-bad';
      const reason = missingPart(machine.wire);
      title = state.unhandled ? 'STOPPED AT AN EXCEPTION' : reason ? 'STOPPED: NO ADDRESS TRANSLATION' : 'FINISHED';
      if (state.unhandled) text = `Cause: ${CAUSES[state.cause] ?? state.cause}, value ${hex(state.value)}. The program has set no handler in mtvec. ${memory}`;
      else text = reason ? `${reason[0].toUpperCase()}${reason.slice(1)}. This circuit does not have that yet. ${memory}` : memory;
    } else if (running) [kind, title, text] = ['is-good', 'RUNNING', 'The emulator agrees after every instruction so far.'];
    else if (state.cycles) [kind, title, text] = ['', 'PAUSED', 'The emulator agrees after every instruction so far.'];
    status.className = `cr-status ${kind}`.trim();
    put(statusTitle, title);
    put(statusText, [dirty ? '' : flipped, text].filter(Boolean).join(' '));
    put(counts, `${count(state.instructions)} instructions · ${count(state.cycles)} clock cycles`);
  }

  function drawCircuitValues() {
    const state = machine.state;
    const { wire } = machine;
    const { values, connections, boxes } = drawing;
    const word = Number(wire(state.phase === 1 ? 'word' : 'ir'));
    const text = machine.disassemble(word);
    const register = (shift) => REGISTERS[(word >>> shift) & 31];
    const executing = state.phase === 2;
    const inRounds = PHASES[state.phase] === 'multiply or divide';
    const isAccess = executing && (on('is_load') || on('is_store'));
    put(values.pc, hex(wire('pc')));
    put(values.phase, PHASES[state.phase]);
    const handles = PHASES[state.phase] === 'exception';
    put(values.next, hex(handles ? wire('mtvec') & ~3n : wire('npc')));
    put(values.nextNote, handles ? 'handler, from mtvec' : executing && on('returns') ? 'back from the handler' : executing && on('jump') ? 'jump' : 'address + 4');
    for (let i = 0; i < 8; i++) put(values[`bank${i}`], `bank ${i} reads ${hex(wire(`q${i}`), 2)}`);
    put(values.word, state.cycles ? hex(word, 8) : MISSING);
    put(values.text, state.cycles ? text : 'nothing read yet');
    put(values.a, hex(wire('a')));
    put(values.aNote, inRounds ? 'a: lower half of the pair' : `a: value of ${register(15)}`);
    put(values.b, hex(wire('b')));
    put(values.bNote, inRounds ? (wire('f3') & 4n ? 'b: divisor' : 'b: added number') : `b: value of ${register(20)}`);
    put(values.result, hex(wire('result')));
    put(values.resultNote, on('write_rd') ? `result, goes to ${REGISTERS[Number(wire('rd'))]}` : 'result, not stored');
    put(values.address, hex(wire(inRounds ? 'hi' : 'addr')));
    put(values.addressNote, inRounds ? 'hi: upper half of the pair' : isAccess ? 'address in memory' : 'address, not used');
    put(values.sent, on('uart_we') ? hex(wire('uart_data'), 2) : 'nothing');
    put(values.sentNote, on('uart_we') ? 'byte sent' : 'in this cycle');
    const active = new Set(activeConnections(state.phase, on));
    for (const [key, path] of Object.entries(connections)) path.classList.toggle('is-on', active.has(key));
    const lit = { pc: ['fetch', 'advance'], next: ['target', 'advance'], memory: ['fetch', 'word', 'loaded', 'stored', 'address'], instruction: ['word', 'numbers'], registers: ['numbers', 'operands', 'loaded', 'stored', 'result'], alu: ['operands', 'result', 'address'], output: ['sent'] };
    for (const [key, group] of Object.entries(boxes)) group.classList.toggle('is-on', lit[key].some((name) => active.has(name)));
    for (const { phase, item } of phaseItems) item.classList.toggle('active', phase === state.phase && !state.unhandled);
    put(sentence, describeCycle({ phase: state.phase, wire, disassemble: machine.disassemble, unhandled: state.unhandled }));
  }

  function drawRegisters() {
    const show = (register, value, text = value === 0n ? '0' : hex(value)) => {
      register.cell.classList.toggle('is-new', value !== register.last);
      register.cell.classList.toggle('is-zero', value === 0n);
      register.last = value;
      put(register.value, text);
    };
    registerCells.forEach((register, i) => show(register, machine.registers[i]));
    for (const register of controlCells) {
      const value = machine.csrs[register.index];
      const name = CSRS[register.index];
      show(register, value, name === 'mode' ? MODES[Number(value)] : name === 'mcycle' || name === 'minstret' ? count(Number(value)) : undefined);
    }
  }

  function drawProtection() {
    const at = CSRS.indexOf('pmpcfg0');
    const key = machine.csrs.slice(at, at + 9).join();
    if (key === protectionShown) return;
    protectionShown = key;
    const ranges = protectedRanges(machine.csrs[at], [...machine.csrs.slice(at + 1, at + 9)]);
    const lines = ranges.map(({ first, last, rights, locked }) => {
      const line = el('div', 'cr-range');
      line.append(el('span', '', last < first ? 'empty range' : `${hex(first)} to ${hex(last)}`), el('span', '', `${rights.join(', ') || 'nothing'}${locked ? ' (machine mode too)' : ''}`));
      return line;
    });
    protection.replaceChildren(...(lines.length ? lines : [el('div', 'cr-note', 'No rules. Machine mode may do everything, the other modes nothing.')]));
  }

  function drawListing() {
    const { pc, phase, unhandled } = machine.state;
    // wfi has moved the program counter on. After an exception without a handler it is 0.
    const executed = unhandled ? Number(machine.csrs[CSRS.indexOf('mepc')]) : PHASES[phase] === 'halted' ? pc - 4 : pc;
    const current = listing.findIndex(({ address }) => address === executed);
    const first = Math.max(0, Math.min(current - (LISTING_ROWS >> 1), listing.length - LISTING_ROWS));
    listingRows.forEach(({ row, cells }, i) => {
      const entry = listing[first + i];
      row.classList.toggle('active', Boolean(entry) && entry.address === executed);
      put(cells[0], entry ? hex(entry.address) : '\u00a0');
      put(cells[1], entry ? hex(entry.word, 8).slice(2) : '');
      put(cells[2], entry ? entry.text : '');
    });
  }

  function drawWires() {
    if (!wires.open) return;
    for (const entry of wireCells) {
      const value = entry.width === 1 ? `${machine.wire(entry.name)}` : hex(machine.wire(entry.name));
      entry.cell.classList.toggle('is-new', entry.value.textContent !== '' && entry.value.textContent !== value);
      put(entry.value, value);
    }
  }

  function draw() {
    takeOutput();
    drawControls();
    drawCircuitValues();
    drawRegisters();
    drawProtection();
    drawListing();
    drawWires();
  }

  choose(PROGRAMS[0]);

  return {
    setPaused(next) {
      if (paused === Boolean(next)) return;
      paused = Boolean(next);
      schedule();
    },
    destroy: stop,
  };
}
