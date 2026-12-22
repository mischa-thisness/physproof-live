/**
 * Full totals for one build, counted as its lines are stored.
 *
 * The live feed only holds the lines a browser has loaded, so a card that counts them shows less than the build
 * really printed. These totals cover every line. Lines are classified by the same `log.wasm` the feed uses, so the
 * two agree by construction.
 */
export interface BuildTally {
  /** "Built" lines. Lake prints one per module it compiles. */
  built: number;
  /** The part of `built` that finished with warnings. */
  built_warn: number;
  /** Steps that needed no compiling: replayed from cache, fetched, unpacked. */
  cached: number;
  warn: number;
  note: number;
  hint: number;
  /** Set when the build's first lines were stored without its id, so the real totals are higher. */
  partial?: boolean;
}

export interface TallyLine {
  seq: number;
  ts: number;
  kind: string;
  module: string;
  model: string;
  text: string;
}

interface LogWasmExports {
  memory: WebAssembly.Memory;
  scratch_ptr(minLen: number): number;
  push_batch(count: number, totalTextBytes: number): number;
  record_count(): number;
  subtypes_ptr(): number;
}

const SUB_LEAN = 3;
const SUB_BUILT = 4;
const SUB_WARN = 8;
const SUB_NOTE = 9;
const SUB_HINT = 10;

const KIND_NUM: Record<string, number> = { status: 0, thinking: 1, tool: 2, lean: 3 };
const RECORD_HEADER_BYTES = 24;
/** The classifier keeps every line it has seen, so it is replaced after this many. */
const MAX_RECORDS = 8192;
/** Lines replayed into a new classifier, because a continuation line is read in the light of the one above it. */
export const TALLY_CONTEXT_LINES = 200;

const BUILT_RE = /^([✔✓⚠ℹ])?\s*(?:\[\d+\/\d+\]\s*)?Built\s+[A-Za-z0-9_.]+/;
const CACHED_RE = /^(?:[✔✓⚠ℹ]\s*)?(?:\[\d+\/\d+\]\s*)?(?:Fetched|Fetching|Building|Ran|Replayed|Unpacked|Extracted|Compiled|Checked|Checking)\s+[A-Za-z0-9_.]*[A-Za-z][A-Za-z0-9_.]*(?=[\s:(]|$)[^\n]*$/i;

const textEnc = new TextEncoder();

export function emptyTally(): BuildTally {
  return { built: 0, built_warn: 0, cached: 0, warn: 0, note: 0, hint: 0 };
}

export function addTally(a: BuildTally, b: BuildTally): BuildTally {
  return {
    built: a.built + b.built,
    built_warn: a.built_warn + b.built_warn,
    cached: a.cached + b.cached,
    warn: a.warn + b.warn,
    note: a.note + b.note,
    hint: a.hint + b.hint,
    ...(a.partial || b.partial ? { partial: true } : {}),
  };
}

/** Read a stored tally. Undefined for a run that has not been counted, or whose lines carry no build id. */
export function parseTally(json: string | null | undefined): BuildTally | undefined {
  if (!json || json === '{}') return undefined;
  try {
    return { ...emptyTally(), ...(JSON.parse(json) as Partial<BuildTally>) };
  } catch (_) {
    return undefined;
  }
}

/** Classifies lines in the order they were stored, exactly as the feed does. */
export class LineClassifier {
  private readonly module: WebAssembly.Module;
  private wasm: LogWasmExports | null = null;

  constructor(module: WebAssembly.Module) {
    this.module = module;
  }

  /** True when the next `classify` call starts without context, so earlier lines should be passed to `prime`. */
  get needsContext(): boolean {
    return !this.wasm || this.wasm.record_count() >= MAX_RECORDS;
  }

  /** Forget everything, for example after a failure part-way through a batch. */
  reset(): void {
    this.wasm = null;
  }

  prime(context: TallyLine[]): void {
    this.wasm = new WebAssembly.Instance(this.module).exports as unknown as LogWasmExports;
    if (context.length) this.classify(context);
  }

  /** One subtype per line, in the same order. */
  classify(lines: TallyLine[]): Uint8Array {
    if (!this.wasm) this.prime([]);
    const e = this.wasm as LogWasmExports;
    if (!lines.length) return new Uint8Array(0);
    const texts = lines.map((l) => textEnc.encode(`${l.text}\x1f${l.module} ${l.model} ${l.kind} #${l.seq}`));
    const textBytes = texts.reduce((n, t) => n + t.byteLength, 0);
    const size = textBytes + texts.length * RECORD_HEADER_BYTES;
    const ptr = e.scratch_ptr(size);
    if (!ptr) throw new Error('log_wasm_oom');
    const first = e.record_count();
    const bytes = new Uint8Array(e.memory.buffer, ptr, size);
    const view = new DataView(e.memory.buffer, ptr, size);
    let off = 0;
    lines.forEach((l, i) => {
      view.setUint32(off, l.seq >>> 0, true);
      view.setUint32(off + 4, l.ts >>> 0, true);
      view.setUint32(off + 8, Math.floor(l.ts / 0x100000000) >>> 0, true);
      view.setUint32(off + 12, KIND_NUM[l.kind] ?? 0, true);
      view.setUint32(off + 16, texts[i].byteLength, true);
      view.setUint32(off + 20, first + i, true);
      bytes.set(texts[i], off + RECORD_HEADER_BYTES);
      off += RECORD_HEADER_BYTES + texts[i].byteLength;
    });
    if (e.push_batch(lines.length, textBytes) !== first + lines.length) throw new Error('log_wasm_push_failed');
    // Read the pointer before the buffer: classifying can grow memory, which detaches the old one.
    const subtypes = e.subtypes_ptr();
    return new Uint8Array(e.memory.buffer, subtypes + first, lines.length).slice();
  }
}

/** Add up the lines `belongs` accepts. `subtypes` comes from classifying the same `lines`. */
export function tallyLines(
  lines: TallyLine[],
  subtypes: Uint8Array,
  belongs: (line: TallyLine, index: number) => boolean = () => true
): BuildTally {
  const t = emptyTally();
  lines.forEach((line, i) => {
    if (!belongs(line, i)) return;
    const sub = subtypes[i];
    if (sub === SUB_WARN) t.warn++;
    else if (sub === SUB_NOTE) t.note++;
    else if (sub === SUB_HINT) t.hint++;
    else if (sub === SUB_BUILT) {
      const m = BUILT_RE.exec(line.text.trim());
      if (m) {
        t.built++;
        if (m[1] === '⚠') t.built_warn++;
      }
    } else if (sub === SUB_LEAN && CACHED_RE.test(line.text.trim())) t.cached++;
  });
  return t;
}
