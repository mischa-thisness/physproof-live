// #lab/core: a visitor types a RISC-V program, and the processor circuit of physproof-system runs it, wire by wire.
// The page loads nothing of this before the tab is opened, and draws only while something changes.

const VERSION = new URL(import.meta.url).search;
const assetUrl = (path) => `${path}${VERSION}`;
const [{ assemble, REGISTERS, ORIGIN }, { createMachine, csrName, reachOf, translatedPages, CAUSES, CSRS, MODES, PHASES, protectedRanges }, { PROGRAMS }, { MISSING }] = await Promise.all([
  import(assetUrl('./rv64_asm.js')),
  import(assetUrl('./core64.js')),
  import(assetUrl('./core64_programs.js')),
  import(assetUrl('./figures.js')),
]);

const REPOSITORY = 'https://github.com/mischa-thisness/physproof-system/blob/main/';
const OUTPUT_LIMIT = 65536;
const LISTING_ROWS = 15;
const SHOWN_CSRS = ['mode', 'mstatus', 'mtvec', 'mepc', 'mcause', 'mtval', 'mscratch', 'satp', 'mcycle', 'minstret'];
const PHASE_LABELS = { 0: 'FETCH', 1: 'DECODE', 2: 'EXECUTE', 3: 'MEMORY', 4: 'MULTIPLY OR DIVIDE', 6: 'EXCEPTION', 7: 'READ PAGE TABLE', 8: 'CHECK ENTRY' };
// The memory of the operating system, and the tables that say what its two programs see of it.
const SYSTEM_MEMORY = [
  [0x80000000n, 'Kernel'],
  [0x80001000n, 'Vault: k₁, k₂, m, tag'],
  [0x80002000n, 'Text A'],
  [0x80003000n, 'Data A'],
  [0x80004000n, 'Text B'],
  [0x80005000n, 'Data B'],
  [0x80008000n, 'Page tables'],
];
const SYSTEM_PROGRAMS = [
  ['A', 0x8000000000080008n],
  ['B', 0x800000000008000bn],
];
const HALTED = PHASES.indexOf('halted');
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
/** Marks a node for its rollover. */
function tip(node, key) {
  node.dataset.tipKey = `core.${key}`;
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
  pages: { x: 244, y: 392, w: 436, h: 68, title: 'ADDRESS TRANSLATION' },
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
  entry: 'M268 290V392',
  table: 'M296 392V290',
};

/** Which connections carry a value in this cycle. `translate` has no line: the walk through the page tables starts. */
export function activeConnections(phase, on) {
  if (on('start_walk')) return phase === 0 ? ['translate'] : ['operands', 'translate'];
  if (phase === 0) return ['fetch'];
  if (phase === 1) return ['word', 'numbers'];
  if (phase === 3) return ['loaded', 'advance'];
  if (phase === 4) return on('md_done') ? ['operands', 'result', 'advance'] : ['operands', 'result'];
  if (phase === 6) return ['advance'];
  if (phase === 7) return ['table'];
  if (phase === 8) return ['entry'];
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
/** Why a load or store of this cycle is an exception. */
function refusal(wire) {
  const store = wire('is_store') === 1n;
  if (wire('permitted') === 1n) return `There is no memory at ${hex(wire('addr'))}.`;
  if (wire('need_walk') === 1n) return `Page tables cannot contain the address ${hex(wire('vaddr'))}.`;
  if (wire('crosses') === 1n) return `The access at ${hex(wire('vaddr'))} would go on in the next page.`;
  return `Memory protection does not allow ${MODES[Number(wire('acc_priv'))]} to ${store ? 'write to' : 'read'} ${hex(wire('fault_addr'))}.`;
}

/** The address that a page of an entry at `level` gives for the address `virtual`. */
const inPage = (entry, level, virtual) => {
  const inside = (1n << (12n + 9n * level)) - 1n;
  return ((((entry >> 10n) & ((1n << 44n) - 1n)) << 12n) & ~inside) | (virtual & inside);
};
/** One sentence on a cycle of the walk through the page tables. */
function describeWalk(wire, checks) {
  const level = wire('level');
  const table = `Page table ${3n - level} of 3 for the address ${hex(wire('vaddr'))}`;
  if (!checks) {
    if (wire('permitted') === 0n) return `${table}: memory protection does not allow the entry at ${hex(wire('addr'))} to be read. This is an exception.`;
    if (wire('in_ram') === 0n) return `${table}: there is no memory at ${hex(wire('addr'))}. This is an exception.`;
    return `${table}: the memory reads the entry at ${hex(wire('addr'))}.`;
  }
  const entry = wire('pte');
  if (!(entry & 1n)) return `${table}: the entry ${hex(entry)} is not valid, so there is no such page. This is an exception.`;
  const wanted = wire('data') === 0n ? 'run' : wire('is_store') === 1n ? 'write to' : 'read';
  if (wire('pte_fault') === 1n) return `${table}: the entry ${hex(entry)} does not allow ${MODES[Number(wire('acc_priv'))]} to ${wanted} this address. This is an exception.`;
  if (wire('pte_leaf') === 1n) return `${table}: the entry ${hex(entry)} allows this. In the memory the address is ${hex(inPage(entry, level, wire('vaddr')))}.`;
  return `${table}: the entry ${hex(entry)} leads to the next table, at ${hex(((entry >> 10n) & ((1n << 44n) - 1n)) << 12n)}.`;
}

/** One sentence on what the circuit does in this cycle. */
export function describeCycle({ phase, wire, disassemble, unhandled = false }) {
  const on = (name) => wire(name) === 1n;
  const name = (number) => REGISTERS[Number(number)];
  const destination = () => (wire('rd') === 0n ? 'nowhere, because zero always stays 0' : `to ${name(wire('rd'))}`);
  switch (PHASES[phase]) {
    case 'fetch':
      if (unhandled) return 'Stopped: the program has no handler for the exception. The circuit itself would go on at address 0, where there is no memory.';
      if (on('start_walk')) return `Fetch: the next instruction is at ${hex(wire('pc'))} for ${modeName(wire)}. The page tables have to say where that is in the memory.`;
      if (on('need_walk')) return `Fetch: page tables cannot contain the address ${hex(wire('pc'))}. This is an exception.`;
      if (on('physical') && on('permitted') && on('in_ram')) return `Fetch: the memory reads the instruction at ${hex(wire('addr'))}, which the program knows as ${hex(wire('pc'))}.`;
      if (!on('permitted')) return `Fetch: memory protection does not allow ${modeName(wire)} to run the instruction at ${hex(wire('addr'))}. This is an exception.`;
      if (!on('in_ram')) return `Fetch: there is no memory at ${hex(wire('addr'))}. This is an exception.`;
      return `Fetch: the memory reads the instruction at ${hex(wire('pc'))}.`;
    case 'decode': {
      const word = Number(wire('word'));
      return `Decode: ${hex(word, 8)} means "${disassemble(word)}". The registers ${name((word >>> 15) & 31)} and ${name((word >>> 20) & 31)} are read.`;
    }
    case 'execute': {
      const at = hex(wire('addr'));
      if (on('start_walk')) return `Execute: the program wants to ${on('is_store') ? 'write to' : 'read'} its address ${hex(wire('vaddr'))}. The page tables have to say where that is in the memory.`;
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
    case 'page table: read':
      return describeWalk(wire, false);
    default:
      return describeWalk(wire, true);
  }
}

function drawCircuit() {
  const root = svg('svg', { viewBox: '0 20 960 456', class: 'cr-svg', role: 'img', 'aria-label': 'Drawing of the processor with the values of this clock cycle' });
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
  value('pages', 'pages', 1);
  value('pagesNote', 'pages', 2, 'cr-box-note');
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
  let pagesShown = null;
  let system = null; // the example with steps, while its program is loaded
  let done = []; // what each finished step has shown
  let stepStart = null;

  const card = (title, tipKey) => {
    const section = el('section', 'pn cr-card');
    const head = el('div', 'cr-head');
    head.append(tip(el('h3', 'cr-title', title), tipKey));
    section.append(head);
    return { section, head };
  };

  // Statement
  const intro = card('core64 · RV64IM · M/S/U · PMP · Sv39 · 64 KB RAM · UART TX', 'soc');
  const bootButton = tip(button('BOOT THE OPERATING SYSTEM', () => choose(PROGRAMS.find(({ steps }) => steps)), 'cr-main'), 'boot');
  bootButton.id = 'cr-boot';
  intro.head.append(bootButton);
  const statement = (key, text) => tip(el('p', 'fx-t cr-fx', text), key);
  intro.section.append(
    statement('correct', 'core64_correct : (∀ {w} (r : R w), s.reg r = core.init r) → ∀ n, ∃ c, n ≤ c ∧ c ≤ 75 * n ∧ Sync (core.run c s) (runStage3 n (modelOf s)) ∧ (runStage3 n (modelOf s)).uartTx = sent c s'),
    statement('boots', 'baseline_boots : Loaded s bootStage3BaselineRom domAPayload domBPayload → ∃ c, c ≤ 75 * STAGE3_FUEL ∧ ∀ d, c ≤ d → Booted s d'),
    tip(el('p', 'cr-note', 'axioms = {propext, Classical.choice, Quot.sound}'), 'axioms')
  );

  // Program
  const program = card('PROGRAM · RV64IM ASSEMBLY', 'program');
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
  const run = card('CIRCUIT ∥ EMULATOR, LOCKSTEP', 'lockstep');
  const runButton = button('RUN', () => (running ? stop() : start()), 'cr-main');
  runButton.id = 'cr-run';
  const cycleButton = button('ONE CYCLE', () => step('cycle'));
  tip(cycleButton, 'cycle').id = 'cr-cycle';
  const instructionButton = button('ONE INSTRUCTION', () => step('instruction'));
  tip(instructionButton, 'instruction').id = 'cr-instruction';
  const resetButton = button('RESET', () => reload());
  resetButton.id = 'cr-reset';
  const flipButton = button('FLIP A BIT', flip, 'cr-fault');
  flipButton.id = 'cr-flip';
  tip(flipButton, 'flip');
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
  run.section.append(controls, speeds, status, tip(el('div', 'lab-t', 'UART TX · 0x10000000'), 'uart'), output);

  // The boot, step by step
  const boot = card('BOOT TRACE · STAGE-3 KERNEL · DOMAINS A, B', 'boot');
  boot.section.id = 'cr-steps';
  const nextButton = button('NEXT STEP', nextStep, 'cr-main');
  nextButton.id = 'cr-next';
  boot.head.append(nextButton);
  const stepList = el('ol', 'cr-step-list');
  const stepItems = PROGRAMS.find(({ steps }) => steps).steps.map(({ title, text }, i) => {
    const item = tip(el('li', 'cr-step'), `step${i + 1}`);
    const shown = el('div', 'cr-step-shown');
    const cost = el('span', 'cr-step-cost');
    const head = el('div', 'cr-step-title');
    head.append(el('span', '', `${i + 1} · ${title}`), cost);
    item.append(head, el('p', 'cr-step-text', text), shown);
    stepList.append(item);
    return { item, cost, shown };
  });
  const reach = el('table', 't-t cr-reach');
  reach.id = 'cr-reach';
  const reachHead = el('tr');
  for (const text of ['PA', ...SYSTEM_PROGRAMS.map(([name, satp]) => `${name} · satp ${hex(satp)}`)]) reachHead.append(Object.assign(el('th', '', text), { scope: 'col' }));
  const reachRows = SYSTEM_MEMORY.map(([address, name]) => {
    const row = el('tr');
    const first = el('th');
    first.scope = 'row';
    first.append(el('span', '', name), el('span', 'cr-reach-address', hex(address)));
    const cells = SYSTEM_PROGRAMS.map(() => el('td'));
    row.append(first, ...cells);
    return { row, address, cells };
  });
  const reachBody = el('tbody');
  reachBody.append(...reachRows.map(({ row }) => row));
  const reachTop = el('thead');
  reachTop.append(reachHead);
  reach.append(reachTop, reachBody);
  const side = el('div', 'cr-side');
  const stepOutput = el('pre', 'cr-step-output');
  stepOutput.id = 'cr-step-output';
  side.append(tip(el('div', 'lab-t', 'REACH(U) = Sv39(satp) ∩ PMP · CELL = VA: RIGHTS'), 'reach'), reach, tip(el('div', 'lab-t', 'UART TX'), 'uart'), stepOutput);
  const bootBody = el('div', 'cr-pair');
  bootBody.append(stepList, side);
  boot.section.append(bootBody);

  // Circuit
  const circuit = card('DATAPATH, CYCLE t', 'datapath');
  const phases = el('ol', 'cr-phases');
  const phaseItems = Object.entries(PHASE_LABELS).map(([phase, label]) => ({ phase: Number(phase), item: el('li', 'cr-phase', label) }));
  phases.append(...phaseItems.map(({ item }) => item));
  circuit.head.append(phases);
  const sentence = el('p', 'cr-sentence');
  sentence.id = 'cr-sentence';
  const drawing = drawCircuit();
  const canvas = el('div', 'cr-canvas');
  canvas.append(drawing.root);
  circuit.section.append(sentence, canvas);

  // Registers, trap state and listing
  const registerCell = (grid, name) => {
    const cell = el('div', 'cr-register');
    const label = el('span', 'cr-register-name', name);
    const value = el('span', 'cr-register-value', '0');
    cell.append(label, value);
    grid.append(cell);
    return { cell, label, value, last: 0n };
  };
  const registers = card('x0..x31', 'gpr');
  const registerGrid = el('div', 'cr-registers cr-gpr');
  const registerCells = REGISTERS.map((name, i) => {
    const register = registerCell(registerGrid, name);
    register.label.dataset.x = `x${i}`;
    return register;
  });
  registers.section.append(registerGrid);

  const traps = card('TRAP STATE', 'trap');
  const trapNow = el('p', 'cr-trap');
  trapNow.id = 'cr-trap';
  const controlGrid = el('div', 'cr-registers');
  controlGrid.id = 'cr-control';
  const controlCells = SHOWN_CSRS.map((name) => {
    const register = registerCell(controlGrid, name);
    tip(register.cell, name);
    return { ...register, index: CSRS.indexOf(name) };
  });
  const protection = el('div', 'cr-protection');
  protection.id = 'cr-protection';
  const pages = el('div', 'cr-protection');
  pages.id = 'cr-pages';
  traps.section.append(trapNow, el('p', 'fx-t', 'trap: mepc ← pc, mcause ← cause, mtval ← tval, priv ← M, pc ← mtvec & ~3'), controlGrid, tip(el('div', 'lab-t', 'PMP · pmpaddr0..7 · RIGHTS IN S, U'), 'pmp'), protection, tip(el('div', 'lab-t', 'Sv39 LEAVES · VA → PA'), 'sv39'), pages);

  const instructions = card('IMEM · ADDRESS, WORD, DISASSEMBLY', 'imem');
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
  const wires = el('details', 'pn cr-card cr-wires');
  const summary = tip(el('summary', 'cr-title', `NETLIST · ${count(machine.wires.length)} WIRES AND REGISTERS · pp_rv64im_core.v`), 'netlist');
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
  wires.append(summary, filter, wireGrid);

  // What is known
  const claims = card('PROVED / MEASURED / OPEN', 'claims');
  const compared = record?.compared;
  const ledger = el('table', 't-t cr-claims');
  const ledgerHead = el('thead');
  const ledgerTop = el('tr');
  for (const text of ['STATUS', 'PROPERTY', 'STATEMENT', 'BOUND / VALUE', 'SOURCE']) ledgerTop.append(Object.assign(el('th', '', text), { scope: 'col' }));
  ledgerHead.append(ledgerTop);
  const ledgerBody = el('tbody');
  const claim = (status, property, text, bound, source) => {
    const row = el('tr');
    row.append(el('td', `cr-${status.toLowerCase()}`, status), el('td', 'cr-property', property), el('td', '', text), el('td', '', bound), el('td', 'cr-source', source));
    ledgerBody.append(row);
  };
  claim('PROVED', 'ISA refinement', '∀ RAM, registers, n: pc, x0..x31, RAM, CSRs, mode and UART after n instructions equal those of stepStage3. Traps and handler, M/S/U, PMP, Sv39 included', 'n ≤ c ≤ 75 · n cycles', 'core64_correct');
  claim('PROVED', 'Boot', 'RAM = kernel ‖ A ‖ B ‖ 0, x = 0: UART = IPC_MAC_REJ_MMU_OK, wfi, stable for all later cycles; mcause = load access fault of B on the vault, canary unchanged. This image only', 'c ≤ 26,625 cycles; 1,625 here', 'baseline_boots');
  claim('PROVED', 'Kernel calls', 'send, check and every refused call return as specified ∀ caller registers and memory, on the RISC-V model, for the shorter kernel. The verdict of check is in the next row. k₁, k₂ are in the image', MISSING, 'Stage3Sv39Ipc.lean');
  claim('PROVED', 'Verdict of check', 'on the same model and kernel, while the vault holds m with its tag: check confirms m′ to B if and only if m′ ≡ m mod (2⁶¹ − 1). So the tag does not show every change: for m = 1 the kernel also confirms 2⁶¹. A kernel that confirms only m is proved, but is not the one on this page', '7 or 8 other 64-bit values per m', 'confirmed_exactly');
  claim('PROVED', 'Isolation of A and B', '∀ code and data of A and B, x = 0, rest of RAM 0, shorter kernel: neither changes the memory of the other or of the kernel; A learns nothing about B, and B only one 64-bit message. A can keep B from ever running. What a program learns is compared at the starts of instructions; timing seen from outside is not covered', 'memory: ∀ cycles', 'CoreIsolation.lean');
  claim('PROVED', 'Constant-time M extension', 'cycles(mul*, div*, rem*) independent of the operands, divisor 0 included; plus the Sv39 walk of the fetch', '68 cycles', 'core_muldiv');
  claim('PROVED', 'Interrupts, larger circuit', 'not the circuit on this page, but one that contains it unchanged: ∀ RAM, registers, n and interrupt signals in each cycle, the state and UART after n steps equal those of stepIrq. Software, timer and external; all go to M-mode. The same kernel boots', 'n ≤ c ≤ 75 · n cycles', 'core64_irq_correct');
  claim('PROVED', 'Programmable timer', 'msip, mtimecmp and mtime in a second circuit around that one', 'n ≤ c ≤ 75 · n cycles', 'core64_clint_correct');
  claim('PROVED', 'Timer ends the turn of A', 'another kernel, on the circuit with the timer, not on this page: ∀ code and data of A and B, any registers and rest of RAM, B always starts, and neither changes the memory of the other. B learns only the message and its tag; A learns nothing about B if the timer expires at the same instruction in both runs. One switch from A to B, none back', 'B starts at c ≤ 1,014,000 cycles', 'core_preempt_anti_starvation');
  claim('PROVED', 'Programs take turns', 'a third kernel, on the circuit with the timer, not on this page: ∀ code and data of A and B, any registers and rest of RAM, any number of switches: pc and x1..x31 come back unchanged, and neither changes the memory of the other. Compared at the n-th instruction that the watched program carries out, for every n that both runs reach, whenever the timer expires: A learns nothing about B. For B, the mailbox must hold the same at each of its instructions; then all else it sees is the same. UART bytes: under the same conditions, all bytes agree while B runs; for A, the records of sent messages agree, and all bytes if B never asks for a check. A program can still show its own secret there: two examples are proved. Elapsed time not compared; k₁, k₂ are public', '8,192 cycles per turn; B starts at c ≤ 1,347,300 cycles', 'CoreRoundRobinIsolation.lean, CoreRoundRobinNoTimer.lean, CoreRoundRobinUart.lean');
  claim('PROVED', 'Printed Verilog', 'the text that Lean prints for this circuit and the two larger ones: read with our own Lean model of a small part of Verilog, it gives the same state after reset and after n cycles. 0 and 1 only, definite start values, reset as a step of its own, right-hand sides without sign. UART bytes are compared on the Lean circuit, not on the output wires', '∀ n cycles', 'core64_verilog_sound');
  claim('PROVED', 'Taking turns, on that Verilog', 'the same about A and B, now stated on the text of the circuit with the timer and read with the same model: A learns nothing about B, and B learns only the mailbox. Both runs get equally far within a stated bound, and B starts even if A loops forever. Compared at instructions, not in elapsed time. That our .v file equals this text is tested, not proved', 'B starts at c ≤ 1,347,300 cycles', 'verilog_roundRobin_A_learns_nothing_no_timer');
  claim('MEASURED', 'CPI', 'most other instructions; + 3, 5 or 7 per translated address (3-level walk, no TLB)', '3 cycles', 'core64.wasm');
  claim('MEASURED', 'Area, ECP5', 'synthesis only', '≈ 18,300 LUT4 · 1,760 FF', 'Yosys 0.33');
  claim('TESTED', 'Lean → Verilog → Yosys → clang → wasm', 'Yosys and clang are not verified, and our model of Verilog is only tested against other programs. core64.wasm against the Lean model after each instruction, mostly random programs', `${count(compared?.programs)} programs · ${count(compared?.instructions)} instructions · ${count(compared?.differences)} differences`, 'core64.json');
  claim('TESTED', 'Lockstep on this page', 'riscv.wasm (Rust emulator, not the Lean model): x0..x31, CSRs, pc, UART after each instruction; RAM at halt', '64 KB RAM', 'riscv.wasm');
  claim('TESTED', 'Verilog of the larger circuit', 'Verilator against stepIrq after each step, mostly random programs with random interrupts', '4,583 programs · 1,345,423 steps · 0 differences', 'core_irq_lockstep.py');
  claim('TESTED', 'Verilog of the circuit with the timer', 'Verilator against stepIrq with the timer registers after each step', '534 programs · 103,662 steps · 0 differences · 34 of 34 planted faults found', 'core_clint_lockstep.py');
  claim('TESTED', 'Kernels on the printed Verilog', 'three kernels, the one that takes turns included, in Verilator against the Lean model after each step. Timer and interrupt values are taken from the run of the circuit', '7 runs · 88,966 steps · 0 differences · 7 of 7 planted faults found', 'core_kernel_verilog.py');
  claim('OPEN', 'Interrupts here, taking turns', 'core64.wasm on this page runs without interrupts, and its kernel uses none: a program without ecall keeps the core. The kernels with a timer are not on this page. mcycle and minstret count instructions', MISSING, MISSING);
  claim('OPEN', 'Trap with mtvec = 0', 'this page halts; the circuit goes on at pc = 0', MISSING, MISSING);
  claim('OPEN', 'Hardware', 'none of these circuits has run on an FPGA or was fabricated', MISSING, MISSING);
  ledger.append(ledgerHead, ledgerBody);
  const links = el('div', 'cr-row');
  for (const [label, path] of [['CIRCUIT IN LEAN ↗', 'silicon/PhysProofSoC/Core64.lean'], ['THEOREM ↗', 'silicon/PhysProofSoC/Core64Correct.lean'], ['BOOT THEOREM ↗', 'integration/PhysProofSystem/CoreBoot.lean'], ['INTERRUPTS ↗', 'silicon/PhysProofSoC/Core64IrqCorrect.lean'], ['KERNEL ↗', 'os/PhysProofOS/Stage3Sv39Ipc.lean'], ['VERILOG ↗', 'silicon/rtl/pp_rv64im_core.v']]) {
    const link = el('a', 'btn btn-xs', label);
    link.href = REPOSITORY + path;
    link.target = '_blank';
    link.rel = 'noopener';
    links.append(link);
  }
  claims.section.append(ledger, links);

  const pair = (...sections) => {
    const node = el('div', 'cr-pair cr-wide');
    node.append(...sections.map(({ section }) => section));
    return node;
  };
  const root = el('div', 'cr-root');
  root.append(intro.section, pair(program, run), boot.section, pair(circuit, traps), pair(registers, instructions), wires, claims.section);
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
    system = PROGRAMS.find(({ steps, source }) => steps && source === editor.value) ?? null;
    done = [];
    stepStart = { instructions: 0, cycles: 0 };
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
    clock(kind);
    draw();
  }

  /** One cycle or instruction of the circuit. Notes the end of a step of the boot. */
  function clock(kind) {
    machine[kind]();
    if (!system || done.length === system.steps.length) return;
    const state = machine.state;
    if (machine.stopped() ? state.phase !== HALTED : state.instructions === stepStart.instructions || state.pc !== system.steps[done.length + 1]?.at) return;
    const { memory, csr, register } = system.steps[done.length].shows;
    const value = memory ? machine.read(memory) : csr ? machine.csrs[CSRS.indexOf(csr)] : machine.registers[register];
    done.push({ value, instructions: state.instructions - stepStart.instructions, cycles: state.cycles - stepStart.cycles });
    stepStart = state;
  }

  function nextStep() {
    stop();
    if ((dirty || machine.stopped() || fault) && !reload()) return;
    if (!system) return;
    for (const before = done.length; done.length === before && !machine.stopped(); ) clock('instruction');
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
      if (speed === 'slow') clock('cycle');
      else if (speed === 'medium') clock('instruction');
      else for (const end = performance.now() + FRAME_MS; performance.now() < end && !machine.stopped() && printed < OUTPUT_LIMIT; ) for (let i = 0; i < 200 && !machine.stopped(); i++) clock('instruction');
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
    let text = `reset · pc = ${hex(ORIGIN)}`;
    if (fault) [kind, title, text] = ['is-warn', 'STOPPED', fault];
    else if (dirty) [kind, title, text] = ['is-warn', 'CHANGED', errors.childElementCount ? 'The program has errors.' : 'RUN loads the new program.'];
    else if (difference) [kind, title, text] = ['is-bad', 'THE CIRCUIT AND THE EMULATOR DIFFER', `${/^x\d/.test(difference.what) ? REGISTERS[Number(difference.what.slice(1))] : difference.what} is ${difference.core} in the circuit and ${difference.model} in the emulator, after instruction ${count(state.instructions)}.`];
    else if (machine.stopped()) {
      const at = machine.memoryDifference();
      const memory = at < 0 ? 'All registers and all 64 KB of memory agree with the emulator.' : `The memories differ at ${hex(at)}.`;
      kind = at < 0 ? 'is-good' : 'is-bad';
      title = state.unhandled ? 'STOPPED AT AN EXCEPTION' : 'FINISHED';
      text = state.unhandled ? `Cause: ${CAUSES[state.cause] ?? state.cause}, value ${hex(state.value)}. The program has set no handler in mtvec. ${memory}` : memory;
    } else if (running) [kind, title, text] = ['is-good', 'RUNNING', 'The emulator agrees after every instruction so far.'];
    else if (state.cycles) [kind, title, text] = ['', 'PAUSED', 'The emulator agrees after every instruction so far.'];
    status.className = `cr-status ${kind}`.trim();
    put(statusTitle, title);
    put(statusText, [dirty ? '' : flipped, text].filter(Boolean).join(' '));
    put(counts, `${count(state.instructions)} instructions · ${count(state.cycles)} clock cycles${state.instructions ? ` · CPI ${(state.cycles / state.instructions).toFixed(2)}` : ''}`);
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
    put(values.addressNote, inRounds ? 'hi: upper half of the pair' : isAccess ? 'address in memory' : PHASES[state.phase].startsWith('page table') ? 'address of the entry' : 'address, not used');
    put(values.sent, on('uart_we') ? hex(wire('uart_data'), 2) : 'nothing');
    put(values.sentNote, on('uart_we') ? 'byte sent' : 'in this cycle');
    const walks = state.phase === 7 || state.phase === 8;
    const seen = hex(wire('vaddr'));
    if (walks) [values.pages.textContent, values.pagesNote.textContent] = [`${seen}: page table ${3n - wire('level')} of 3`, state.phase === 7 ? `reads the entry at ${hex(wire('addr'))}` : `entry ${hex(wire('pte'))}`];
    else if (on('start_walk')) [values.pages.textContent, values.pagesNote.textContent] = [`${seen}: where is it?`, 'starts with page table 1 of 3'];
    else if (on('physical')) [values.pages.textContent, values.pagesNote.textContent] = [`${seen} is ${hex(wire('pa'))}`, 'found in the page tables'];
    else [values.pages.textContent, values.pagesNote.textContent] = wire('satp') >> 63n ? ['not needed', 'in this cycle'] : ['off', 'satp is 0'];
    const active = new Set(activeConnections(state.phase, on));
    for (const [key, path] of Object.entries(connections)) path.classList.toggle('is-on', active.has(key));
    const lit = { pc: ['fetch', 'advance'], next: ['target', 'advance'], memory: ['fetch', 'word', 'loaded', 'stored', 'address', 'table', 'entry'], instruction: ['word', 'numbers'], registers: ['numbers', 'operands', 'loaded', 'stored', 'result'], alu: ['operands', 'result', 'address'], output: ['sent'], pages: ['translate', 'table', 'entry'] };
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

  function drawTrap() {
    const csr = (name) => machine.csrs[CSRS.indexOf(name)];
    const cause = csr('mcause');
    trapNow.classList.toggle('is-trap', PHASES[machine.state.phase] === 'exception' || machine.state.unhandled);
    put(trapNow, `priv = ${MODES[Number(csr('mode'))] ?? MISSING} · mcause = ${cause}${cause ? ` (${CAUSES[Number(cause)] ?? MISSING})` : ''} · satp ${csr('satp') >> 63n ? 'Sv39' : 'Bare'}`);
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

  function drawPages() {
    const found = translatedPages(machine.csrs[CSRS.indexOf('satp')], machine.read);
    const key = found ? [found.complete, ...found.pages.flatMap(Object.values)].join() : 'off';
    if (key === pagesShown) return found?.pages ?? [];
    pagesShown = key;
    const lines = (found?.pages ?? []).map(({ first, size, physical, rights, user }) => {
      const line = el('div', 'cr-range');
      line.append(el('span', '', `${hex(first)} to ${hex(first + size - 1n)} at ${hex(physical)}`), el('span', '', `${user ? 'user mode' : 'supervisor mode'}: ${rights}`));
      return line;
    });
    if (found && !found.complete) lines.push(el('div', 'cr-note', 'There are more pages.'));
    if (!lines.length) lines.push(el('div', 'cr-note', found ? 'The page tables give no pages.' : 'Address translation is off. Every address is one of the memory.'));
    pages.replaceChildren(...lines);
    return found?.pages ?? [];
  }

  function drawBoot() {
    boot.section.hidden = !system;
    if (!system) return;
    stepItems.forEach(({ item, cost, shown }, i) => {
      const result = done[i];
      const { label, csr } = system.steps[i].shows;
      const current = i === done.length;
      item.classList.toggle('is-done', Boolean(result));
      item.classList.toggle('active', current);
      if (current) item.setAttribute('aria-current', 'step');
      else item.removeAttribute('aria-current');
      put(cost, result ? `${count(result.instructions)} instructions, ${count(result.cycles)} cycles` : '');
      put(shown, result ? `${label}: ${csr === 'mcause' ? `${result.value}, ${CAUSES[Number(result.value)]}` : hex(result.value)}` : '');
    });
    put(stepOutput, output.textContent.trimEnd() || '\u00a0');
    put(nextButton, machine.stopped() ? 'START AGAIN' : 'NEXT STEP');
    const at = CSRS.indexOf('pmpcfg0');
    const ranges = protectedRanges(machine.csrs[at], [...machine.csrs.slice(at + 1, at + 9)]);
    const views = SYSTEM_PROGRAMS.map(([, satp]) => translatedPages(satp, machine.read).pages);
    for (const { address, cells } of reachRows) {
      cells.forEach((cell, i) => {
        const { at: seen, rights } = reachOf(views[i], ranges, address);
        cell.className = rights ? 'can' : seen === null ? '' : 'refused';
        put(cell, seen === null ? 'nothing' : `${hex(seen)}: ${rights || 'refused by the memory protection'}`);
      });
    }
  }

  function drawListing(found) {
    const state = machine.state;
    const { phase, unhandled } = state;
    const page = state.mode === 3 ? null : found.find(({ first, size }) => first <= state.pc && state.pc < first + size);
    const pc = page ? Number(page.physical - page.first) + state.pc : state.pc;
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
    drawTrap();
    drawProtection();
    drawListing(drawPages());
    drawBoot();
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
