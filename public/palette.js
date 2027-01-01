// PhysProof Live — Thin DOM Shim for Bare-Metal Rust `ui.wasm` Command Palette (Ctrl+K, ⌘K on a Mac)
const [{ COUNTS }, { loadUiWasm }] = await Promise.all([
  import(`./counts_generated.js${new URL(import.meta.url).search}`),
  import(`./ui_wasm.js${new URL(import.meta.url).search}`),
]);
let hybridMod = null;
let hybridP = null;
const loadHybrid = () => (hybridMod ? Promise.resolve(hybridMod) : (hybridP ||= import(`./search_concepts.js${new URL(import.meta.url).search}`).then((m) => (hybridMod = m)).catch(() => null)));

const ui = await loadUiWasm();
const enc = new TextEncoder();

export function createCommandPalette(actions) {
  const items = [
    ['VIEWS', 'Corpus Index (PPL3 Table)', '1', () => actions.switchView('index')],
    ['VIEWS', 'WebGPU Proof Graph', '2 / G', () => actions.switchView('graph')],
    ['VIEWS', 'Epistemic Chronicle (#journal)', '3 / J', () => actions.switchView('journal')],
    ['VIEWS', 'Lab (Experiments, Proved Results, Exhibits)', '4 / E', () => actions.switchView('lab')],
    ['VIEWS', 'Lab · Card List of All Labs and Exhibits', '#lab/all', () => actions.switchView('lab', 'all')],
    ['VIEWS', 'Symplectic & Neural Control Lab', '5 / C', () => actions.switchView('control')],
    ['VIEWS', 'Formally Modelled RISC-V OS Emulator', '6 / O', () => actions.switchView('riscv')],
    ['VIEWS', 'PhysProof-SoC Silicon Observatory', '7 / S', () => actions.switchView('soc')],
    ['VIEWS', 'π · The π Lab (BBP, Bailey–Crandall & Borel Normality)', '#lab/pi', () => actions.switchView('lab', 'pi')],
    ['VIEWS', 'Q · Empirical Quest (4-Wave Expedition & room=lab)', '#lab/quest', () => actions.switchView('lab', 'quest')],
    ['VIEWS', 'ζ · Zeta, Quantum Chaos & Entanglement Lab (DPP & SLOCC)', '#lab/zeta', () => actions.switchView('lab', 'zeta')],
    ['VIEWS', 'V2 · Empirical Lab v2 (5-Lens Atlas: Campaigns, Bridges, Omnibus)', '#lab/v2', () => actions.switchView('lab', 'v2')],
    ['VIEWS', 'Δ · Undecidable Spectral Gap (Programs, Tiles & Spin Waves)', '#lab/gap', () => actions.switchView('lab', 'gap')],
    ['VIEWS', 'B · 4 Measure Bridges (alpha, CKM/tau_n, Kerr, Cosmology)', '#lab/bridges', () => actions.switchView('lab', 'bridges')],
    ['VIEWS', `Ω · Omnibus Validation Ledger (${COUNTS.predictions} Pred · ${COUNTS.refutations} Ref · ${COUNTS.bands} Bands)`, '#lab/omnibus', () => actions.switchView('lab', 'omnibus')],
    ['VIEWS', 'Toggle Parallel Live Feeds Drawer', '8 / L', () => actions.toggleLive()],
    ['VIEWS', 'Edge, Browser & Colab Telemetry', '9 / T', () => actions.switchView('telemetry')],
    ['VIEWS', 'Proof engine, six stages', '0 / N', () => actions.switchView('engine')],
    ['GLOBAL', `Verify ${COUNTS.proofs_total} Proofs in Browser (nanoda_lib)`, 'V', () => actions.toggleVerify()],
    ['GLOBAL', '8-Layer Stack & Trust Surface Map', 'B', () => actions.toggleStack()],
    ['GLOBAL', 'Read-Only Remote MCP & Agent Hub', 'A', () => actions.toggleAgents()],
    ['GLOBAL', 'Build Provenance, Toolchain & Copy Build', '', () => actions.toggleProv()],
    ['GLOBAL', 'Docs Hub: Archive Frame, Dates, Recency Sort & TRUST.md', 'Docs', () => actions.openDocs?.()],
    ['GLOBAL', 'Glossary: Lean 4, Physics, OS & Silicon Terms', '#glossary', () => actions.openGlossary?.()],
    ['FRAMES', 'Focus / Maximize Active Frame', 'Shift+F', () => actions.focusFrame()],
    ['FRAMES', 'Toggle Secondary Column Fold', ']', () => actions.toggleRightCol()],
    ['FRAMES', 'Toggle Compact / Expanded Index HUD', 'Shift+H', () => actions.toggleHud()],
    ['FRAMES', 'Reset Active View Frame Layout', '', () => actions.resetFrames()],
    ['AUDIT', 'Audit: Top Leverage Sorrys (Blast ↓)', '', () => actions.applyAudit('top-sorry')],
    ['AUDIT', 'Audit: Deepest Pure Targets', '', () => actions.applyAudit('deep-pure')],
    ['AUDIT', 'Audit: PP-XXXX Pillar Modules', '', () => actions.applyAudit('pillars')],
    ['AUDIT', 'Audit: Open Problems / Permanent Gaps', '', () => actions.applyAudit('perm-gaps')],
    ['AUDIT', 'What-If Purity Simulator (True Marginal Unlock Attack Board)', 'WHAT-IF', () => actions.openWhatIf?.()],
    ['AUDIT', 'Zero-Mathlib Graduation Frontier (0 Mathlib · Kernel-Ready)', 'ZERO-ML', () => actions.filterGrad?.('zero')],
    ['AUDIT', 'Near-Zero-Mathlib Frontier (≤5 External Imports Away)', 'NEAR-0', () => actions.filterGrad?.('near')],
  ];
  const blobBytes = enc.encode(items.map((x) => `${x[0]} ${x[1]} ${x[2]}`.toLowerCase()).join('\0') + '\0');

  let root = null, inputEl = null, listEl = null, activeIdx = 0, renderedItems = [];

  function ensureDom() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'cmd-palette';
    root.className = 'shortcuts-pop prov-pop';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Command Palette');
    root.hidden = true;

    const hdr = document.createElement('div'); hdr.className = 'sp-hdr';
    hdr.dataset.tipKey = 'palette.hdr';
    const title = document.createElement('span'); title.textContent = `COMMAND PALETTE (${'mac' in document.documentElement.dataset ? '⌘' : 'Ctrl+'}K)`;
    const xBtn = document.createElement('button'); xBtn.type = 'button'; xBtn.className = 'btn btn-xs btn-round'; xBtn.textContent = '✕';
    xBtn.dataset.tipKey = 'palette.close';
    xBtn.addEventListener('click', close);
    hdr.append(title, xBtn);

    inputEl = document.createElement('input');
    inputEl.type = 'search'; inputEl.className = 'log-search-in';
    inputEl.dataset.tipKey = 'palette.input';
    inputEl.placeholder = 'Jump to view, What-If simulator, concept ray (e.g. consciousness)…';
    inputEl.autocomplete = 'off'; inputEl.spellcheck = false;
    inputEl.addEventListener('input', () => { activeIdx = 0; if (!hybridMod) loadHybrid().then(() => render()); render(); });
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(renderedItems.length - 1, activeIdx + 1); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(0, activeIdx - 1); render(); }
      else if (e.key === 'Enter' && renderedItems.length) { e.preventDefault(); const fn = renderedItems[activeIdx][3]; close(); fn(); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });

    listEl = document.createElement('div'); listEl.className = 'frames-pop-list';
    root.append(hdr, inputEl, listEl);
    document.body.appendChild(root);
    document.addEventListener('click', (e) => { if (root && !root.hidden && !e.target.closest('#cmd-palette')) close(); });
  }

  function render() {
    const rawQ = (inputEl.value || '').trim();
    const qPtr = ui.query_ptr();
    const bPtr = ui.bulk_ptr(blobBytes.byteLength);
    new Uint8Array(ui.memory.buffer, bPtr, blobBytes.byteLength).set(blobBytes);
    const { written } = enc.encodeInto(rawQ, new Uint8Array(ui.memory.buffer, qPtr, 256));
    const cnt = ui.palette_search(written, blobBytes.byteLength);
    const staticIds = Array.from(new Uint16Array(ui.memory.buffer, ui.out_ptr(), cnt));
    renderedItems = staticIds.map((id) => items[id]);

    if (rawQ.length >= 3 && actions.conceptRay) {
      const hq = hybridMod ? hybridMod.expandHybridQuery(rawQ) : null;
      const tag = hq?.expanded && hq.labels?.length ? `~ ${hq.labels.slice(0, 2).join(', ')}` : 'hybrid';
      const dyn = [
        ['RAY', `Search "${rawQ}" in Corpus Index`, tag, () => actions.conceptRay(rawQ, 'index')],
        ['RAY', `Concept Ray "${rawQ}" → Isolate in WebGPU #graph`, '⌖ GRAPH', () => actions.conceptRay(rawQ, 'graph')],
      ];
      if (hq?.expanded || renderedItems.length <= 3) renderedItems = [...dyn, ...renderedItems];
      else renderedItems = [...renderedItems, ...dyn];
    }

    if (activeIdx >= renderedItems.length) activeIdx = Math.max(0, renderedItems.length - 1);

    const frag = document.createDocumentFragment();
    for (let i = 0; i < renderedItems.length; i++) {
      const it = renderedItems[i];
      if (it[0] !== renderedItems[i - 1]?.[0]) {
        const g = document.createElement('div'); g.className = 'pal-grp'; g.textContent = it[0];
        frag.appendChild(g);
      }
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = i === activeIdx ? 'stack-row is-active' : 'stack-row';
      const n = document.createElement('span'); n.className = 'stack-n'; n.textContent = it[1];
      const k = document.createElement('kbd'); k.textContent = it[2]; k.hidden = !it[2];
      btn.append(n, k);
      btn.addEventListener('click', () => { close(); it[3](); });
      frag.appendChild(btn);
    }
    listEl.replaceChildren(frag);
    listEl.querySelector('.is-active')?.scrollIntoView({ block: 'nearest' });
  }

  function open() { ensureDom(); loadHybrid(); root.hidden = false; inputEl.value = ''; activeIdx = 0; render(); inputEl.focus(); }
  function close() { if (root) root.hidden = true; }

  return { open, close, toggle() { if (root && !root.hidden) close(); else open(); }, isOpen() { return Boolean(root && !root.hidden); } };
}
