// PhysProof Live — Thin DOM Shim for Bare-Metal Rust `ui.wasm` Command Palette (⌘K)
const { loadUiWasm } = await import(`./ui_wasm.js${new URL(import.meta.url).search}`);

const ui = await loadUiWasm();
const enc = new TextEncoder();

export function createCommandPalette(actions) {
  const items = [
    ['VIEWS', '1 · Corpus Index (PPL3 Table)', '1', () => actions.switchView('index')],
    ['VIEWS', '2 · WebGPU Proof Graph', '2 / G', () => actions.switchView('graph')],
    ['VIEWS', '3 · Epistemic Chronicle (#journal)', '3 / J', () => actions.switchView('journal')],
    ['VIEWS', '4 · Verified RISC-V OS Emulator', '4 / O', () => actions.switchView('riscv')],
    ['VIEWS', '5 · PhysProof-SoC Silicon Observatory', '5 / S', () => actions.switchView('soc')],
    ['VIEWS', '6 · Symplectic & Neural Control Lab', '6 / C', () => actions.switchView('control')],
    ['VIEWS', '7 · Track 3 E4 Experimental Lab', '7 / E', () => actions.switchView('lab')],
    ['VIEWS', 'π · The π Lab (BBP, Bailey–Crandall & Borel Normality)', '#lab/pi', () => actions.switchView('lab', 'pi')],
    ['VIEWS', 'Q · Empirical Quest (4-Wave Expedition & room=lab)', '#lab/quest', () => actions.switchView('lab', 'quest')],
    ['VIEWS', 'ζ · Zeta, Quantum Chaos & Entanglement Lab (DPP & SLOCC)', '#lab/zeta', () => actions.switchView('lab', 'zeta')],
    ['VIEWS', 'V2 · Empirical Lab v2 (5-Lens Atlas: Campaigns, Bridges, Omnibus)', '#lab/v2', () => actions.switchView('lab', 'v2')],
    ['VIEWS', 'B · 4 Measure Bridges (alpha, CKM/tau_n, Kerr, Cosmology)', '#lab/bridges', () => actions.switchView('lab', 'bridges')],
    ['VIEWS', 'Ω · Omnibus Validation Ledger (261 Pred · 97 Ref · 60 Bands)', '#lab/omnibus', () => actions.switchView('lab', 'omnibus')],
    ['VIEWS', '8 · Toggle Parallel Live Feeds Drawer', '8 / L', () => actions.toggleLive()],
    ['VIEWS', '9 · Edge, Browser & Colab Telemetry', '9 / T', () => actions.switchView('telemetry')],
    ['VIEWS', 'N · Autonomous Engine Observatory', 'N', () => actions.switchView('engine')],
    ['GLOBAL', 'Verify 79 Proofs in Browser (nanoda_lib)', 'V', () => actions.toggleVerify()],
    ['GLOBAL', '8-Layer Stack & Trust Surface Map', '0', () => actions.toggleStack()],
    ['GLOBAL', 'Read-Only Remote MCP & Agent Hub', 'A', () => actions.toggleAgents()],
    ['GLOBAL', 'Build Provenance, Toolchain & Copy Build', '', () => actions.toggleProv()],
    ['GLOBAL', 'Docs Hub: Context-Aware Research, Council & TRUST.md', 'Docs ▾', () => actions.openDocs?.()],
    ['GLOBAL', 'Glossary: Lean 4, Physics, OS & Silicon Terms', '#glossary', () => actions.openGlossary?.()],
    ['FRAMES', 'Focus / Maximize Active Frame', 'Shift+F', () => actions.focusFrame()],
    ['FRAMES', 'Toggle Secondary Column Fold', ']', () => actions.toggleRightCol()],
    ['FRAMES', 'Toggle Compact / Expanded Index HUD', 'Shift+H', () => actions.toggleHud()],
    ['FRAMES', 'Reset Active View Frame Layout', '', () => actions.resetFrames()],
    ['AUDIT', 'Audit: Top Leverage Sorrys (Blast ↓)', '', () => actions.applyAudit('top-sorry')],
    ['AUDIT', 'Audit: Deepest Pure Targets', '', () => actions.applyAudit('deep-pure')],
    ['AUDIT', 'Audit: PP-XXXX Pillar Modules', '', () => actions.applyAudit('pillars')],
    ['AUDIT', 'Audit: Open Problems / Permanent Gaps', '', () => actions.applyAudit('perm-gaps')],
  ];
  const blobBytes = enc.encode(items.map((x) => `${x[0]} ${x[1]} ${x[2]}`.toLowerCase()).join('\0') + '\0');

  let root = null, inputEl = null, listEl = null, activeIdx = 0, matchIds = [];

  function ensureDom() {
    if (root) return;
    root = document.createElement('div');
    root.id = 'cmd-palette';
    root.className = 'shortcuts-pop prov-pop';
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Command Palette');
    root.hidden = true;

    const hdr = document.createElement('div'); hdr.className = 'sp-hdr';
    const title = document.createElement('span'); title.textContent = 'COMMAND PALETTE (⌘K)';
    const xBtn = document.createElement('button'); xBtn.type = 'button'; xBtn.className = 'btn btn-xs btn-round'; xBtn.textContent = '✕';
    xBtn.addEventListener('click', close);
    hdr.append(title, xBtn);

    inputEl = document.createElement('input');
    inputEl.type = 'search'; inputEl.className = 'log-search-in';
    inputEl.placeholder = 'Jump to view, frame action, or audit preset…';
    inputEl.autocomplete = 'off'; inputEl.spellcheck = false;
    inputEl.addEventListener('input', () => { activeIdx = 0; render(); });
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); activeIdx = Math.min(matchIds.length - 1, activeIdx + 1); render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); activeIdx = Math.max(0, activeIdx - 1); render(); }
      else if (e.key === 'Enter' && matchIds.length) { e.preventDefault(); const fn = items[matchIds[activeIdx]][3]; close(); fn(); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
    });

    listEl = document.createElement('div'); listEl.className = 'frames-pop-list';
    root.append(hdr, inputEl, listEl);
    document.body.appendChild(root);
    document.addEventListener('click', (e) => { if (root && !root.hidden && !e.target.closest('#cmd-palette')) close(); });
  }

  function render() {
    const qPtr = ui.query_ptr();
    const bPtr = ui.bulk_ptr(blobBytes.byteLength);
    new Uint8Array(ui.memory.buffer, bPtr, blobBytes.byteLength).set(blobBytes);
    const { written } = enc.encodeInto((inputEl.value || '').trim(), new Uint8Array(ui.memory.buffer, qPtr, 256));
    const cnt = ui.palette_search(written, blobBytes.byteLength);
    matchIds = Array.from(new Uint16Array(ui.memory.buffer, ui.out_ptr(), cnt));
    if (activeIdx >= matchIds.length) activeIdx = Math.max(0, matchIds.length - 1);

    const frag = document.createDocumentFragment();
    for (let i = 0; i < matchIds.length; i++) {
      const it = items[matchIds[i]];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = i === activeIdx ? 'stack-row stack-row-accent' : 'stack-row';
      const g = document.createElement('span'); g.className = 'stack-l'; g.textContent = it[0];
      const n = document.createElement('span'); n.className = 'stack-n'; n.textContent = it[1];
      const k = document.createElement('span'); k.className = 'stack-d'; k.textContent = it[2];
      btn.append(g, n, k);
      btn.addEventListener('click', () => { close(); it[3](); });
      frag.appendChild(btn);
    }
    listEl.replaceChildren(frag);
  }

  function open() { ensureDom(); root.hidden = false; inputEl.value = ''; activeIdx = 0; render(); inputEl.focus(); }
  function close() { if (root) root.hidden = true; }

  return { open, close, toggle() { if (root && !root.hidden) close(); else open(); }, isOpen() { return Boolean(root && !root.hidden); } };
}
