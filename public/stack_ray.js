// The proof ray in the STACK popover: one chain from a physics theorem down to the machine code, checked layer by layer on
// the visitor's own processor. Loaded when the popover opens for the first time.

const ASSETS = (() => { try { return new URL(import.meta.url).search; } catch { return ''; } })();
let mounted = null;

export function mountStackRay(host, opts = {}) {
  if (!host) return Promise.resolve();
  return (mounted ||= mount(host, opts).catch((err) => { mounted = null; throw err; }));
}

async function mount(host, { onVerifyProof }) {
  const [Ray, L, { ensureStage0Css }, Receipt] = await Promise.all([
    import(`./vertical_ray.js${ASSETS}`), import(`./stage0_lrat.js${ASSETS}`), import(`./stage0_ui.js${ASSETS}`), import(`./receipt_card.js${ASSETS}`),
  ]);
  await ensureStage0Css();
  const runs = new Map();
  let shown = Ray.VERTICAL_PROOF_RAYS[0].id;

  const draw = () => host.replaceChildren(Ray.buildVerticalProofRayCard({
    activeRayId: shown,
    rayRuns: runs,
    onSelectRay: (id) => { shown = id; draw(); },
    onRunRay: run,
    onVerifySingle: onVerifyProof,
    onCopyReceiptSvg: Receipt.copyReceiptSvg,
    onCopyReceiptMd: Receipt.copyReceiptMarkdown,
  }));

  async function run(ray) {
    if (runs.get(ray.id)?.status === 'running') return;
    const update = (state) => { runs.set(ray.id, state); if (shown === ray.id) draw(); };
    update({ status: 'running', layerResults: {}, totalMs: 0, totalDecls: 0 });
    const gate = await L.loadStage0Gate().catch(() => null); // without it, the layer says that it was not checked
    const cnf = Uint8Array.from(L.STAGE0_VCG_CANONICAL_CNF_BYTES), lrat = Uint8Array.from(L.STAGE0_VCG_CANONICAL_LRAT_BYTES);
    await Ray.executeVerticalProofRay(ray, { verifyLratFn: () => L.verifyWithStage0LratWasm(gate, cnf, cnf, lrat, 6), onProgress: update });
  }

  host.className = 'eng-host stack-ray';
  draw();
}
