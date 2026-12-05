// Lazy-loaded In-Browser Lean 4 Kernel Verifier Controller (`nanoda_lib 0.4.33` Wasm Web Worker)

let worker = null;
let reqSeq = 0;

function ensureWorker() {
  if (!worker) {
    worker = new Worker('/kernel_worker.js', { type: 'module' });
  }
  return worker;
}

function fmtBytes(n) {
  if (n >= 1048576) return `${(n / 1048576).toFixed(2)} MB`;
  if (n >= 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${n} B`;
}

export function createKernelVerifier({ listEl, resultEl, statusEl }) {
  let manifest = null;
  let activeReq = 0;

  async function loadManifest() {
    if (manifest) return manifest;
    const res = await fetch('/proofs.json');
    if (!res.ok) throw new Error(`No proof manifest available (HTTP ${res.status})`);
    manifest = await res.json();
    renderProofList();
    return manifest;
  }

  function renderProofList() {
    if (!listEl || !manifest) return;
    const frag = document.createDocumentFragment();
    for (const item of manifest.proofs || []) {
      const card = document.createElement('div');
      card.className = 'k-card';

      const top = document.createElement('div');
      top.className = 'k-card-top';
      const title = document.createElement('span');
      title.className = 'k-card-decl';
      title.textContent = item.decl;
      const tier = document.createElement('span');
      tier.className = 'pill';
      tier.textContent = `${item.tier} · ${fmtBytes(item.gz_bytes)} gz`;
      top.append(title, tier);

      const desc = document.createElement('div');
      desc.className = 'k-card-desc';
      desc.textContent = `${item.module} — ${item.summary}`;

      const act = document.createElement('div');
      act.className = 'k-card-act';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-verify';
      btn.textContent = 'VERIFY ON YOUR CPU (nanoda_lib Wasm)';
      btn.addEventListener('click', () => verifyProof(item));
      act.appendChild(btn);

      card.append(top, desc, act);
      frag.appendChild(card);
    }
    listEl.replaceChildren(frag);
  }

  function renderResult(htmlNodes) {
    resultEl.replaceChildren(...htmlNodes);
  }

  function kvRow(k, v, cls = '') {
    const row = document.createElement('div');
    row.className = 'insp-kv';
    const ek = document.createElement('span');
    ek.className = 'insp-k';
    ek.textContent = k;
    const ev = document.createElement('span');
    ev.className = `insp-v ${cls}`.trim();
    ev.textContent = String(v);
    row.append(ek, ev);
    return row;
  }

  async function verifyProof(item) {
    const w = ensureWorker();
    const myId = ++reqSeq;
    activeReq = myId;
    statusEl.textContent = 'LOADING WASM…';

    const progBox = document.createElement('div');
    progBox.className = 'k-prog';
    const progTxt = document.createElement('div');
    progTxt.className = 'k-prog-txt';
    progTxt.textContent = `Fetching /kernel.wasm + ${item.url}…`;
    progBox.appendChild(progTxt);
    renderResult([progBox]);

    w.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg || msg.id !== activeReq) return;
      if (msg.type === 'stage') {
        if (msg.stage === 'decompressing') {
          statusEl.textContent = 'DECOMPRESSING';
          progTxt.textContent = `Fetched ${fmtBytes(msg.gzBytes)} in ${msg.fetchMs}ms · streaming gunzip…`;
        } else if (msg.stage === 'typechecking') {
          statusEl.textContent = 'TYPECHECKING';
          progTxt.textContent = `Decompressed ${fmtBytes(msg.rawBytes)} NDJSON in ${msg.decompressMs}ms · running nanoda_lib kernel…`;
        }
      } else if (msg.type === 'progress') {
        const pct = msg.total ? Math.round((100 * msg.checked) / msg.total) : 0;
        statusEl.textContent = `CHECKING ${pct}%`;
        progTxt.textContent = `Independent Rust kernel checking declaration ${msg.checked.toLocaleString()} / ${msg.total.toLocaleString()} (${pct}%)…`;
      } else if (msg.type === 'done') {
        const r = msg.report;
        const t = msg.timings;
        statusEl.textContent = r.ok ? `VERIFIED · ${t.verifyMs}ms` : 'FAILED';

        const cert = document.createElement('div');
        cert.className = 'k-cert';

        const banner = document.createElement('div');
        banner.className = r.ok ? 'k-banner k-ok' : 'k-banner k-err';
        banner.textContent = r.ok
          ? `✓ KERNEL VERIFIED IN BROWSER (${r.decls_checked.toLocaleString()} declarations, 0 errors)`
          : `✗ KERNEL REJECTED: ${r.error || 'unknown error'}`;
        cert.appendChild(banner);

        cert.append(
          kvRow('Target Theorem', r.target_name || item.decl, r.target_found ? 'c-pure' : 'c-sorry'),
          kvRow('Independent Kernel', r.engine),
          kvRow('Lean / Export Format', `${r.lean_version} · ${r.exporter} (v${r.format_version})`),
          kvRow(
            'Visitor CPU Timing',
            `check ${t.verifyMs}ms · gunzip ${t.decompressMs}ms · fetch ${t.fetchMs}ms · total ${t.totalMs}ms`,
            'c-live'
          ),
          kvRow('Wire / NDJSON Size', `${fmtBytes(t.gzBytes)} gzip -> ${fmtBytes(t.rawBytes)} raw`),
          kvRow(
            'Declarations Verified',
            `${r.decls_checked.toLocaleString()} total (${r.theorems} thm · ${r.definitions} def · ${r.inductives} ind · ${r.constructors} ctor · ${r.recursors} rec · ${r.quots} quot)`
          ),
          kvRow(
            'Kernel DAG Nodes',
            `${r.expr_nodes.toLocaleString()} exprs · ${r.level_nodes.toLocaleString()} levels · ${r.name_nodes.toLocaleString()} names`
          ),
          kvRow(
            'Target Proof Audit',
            `is_proof=${r.target_is_proof} · AST DAG=${r.target_ast_nodes.toLocaleString()} nodes · WHNF checks=${r.target_whnf_steps}`
          ),
          kvRow(
            'Axiom Closure',
            r.axioms.length ? r.axioms.join(', ') : '0 axioms (pure intuitionistic)',
            r.standard_axioms_only ? 'c-pure' : 'c-ax'
          )
        );

        if (r.target_type) {
          const tyLbl = document.createElement('div');
          tyLbl.className = 'k-ty-lbl';
          tyLbl.textContent = 'KERNEL-VERIFIED TYPE SIGNATURE (pretty-printed by nanoda_lib):';
          const pre = document.createElement('pre');
          pre.className = 'k-ty-pre';
          pre.textContent = r.target_type;
          cert.append(tyLbl, pre);
        }

        renderResult([cert]);
      } else if (msg.type === 'error') {
        statusEl.textContent = 'ERROR';
        const errBox = document.createElement('div');
        errBox.className = 'k-banner k-err';
        errBox.textContent = `Verification error: ${msg.error}`;
        renderResult([errBox]);
      }
    };

    w.postMessage({ id: myId, url: item.url, targetDecl: item.decl });
  }

  return { loadManifest, verifyProof };
}
