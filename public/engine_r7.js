// Round 7 panels (#engine/refute, #engine/prove). Strict CSP: no inline styles, innerHTML, or hardcoded figures.
const nat = (v) => Number.isInteger(v) && v >= 0;
const num = (v) => typeof v === 'number' && Number.isFinite(v);
const txt = (v) => typeof v === 'string' && v.trim() !== '';
const okI = (o, s) => Boolean(o) && s.split(' ').every((k) => nat(o[k]));
const QK = 'Q1 Q2 Q3 Q4 Q5 Q6 Q7'.split(' ');
const DK = 'easy medium hard frontier'.split(' ');
const EK = 'drafted stopped_by_machine sent_back_by_critic pin_changed sent_back_by_blind_reader proved_and_passed'.split(' ');

export function summarizeEngineR7(d) {
  if (d?.schema !== 'physproof-engine-r7/v1' || d.kernel_authority !== 0 || d.epistemic_label !== 'computed_not_proved') return null;
  const { refute_funnel: f, prove_paired: p, sources: s } = d;
  if (!f || !p || !s || f.controls_counted_apart !== true || f.unmapped_events !== 0) return null;
  if (![s.funnel_sha256, s.paired_sha256, f.accounting_note, p.verdict].every(txt)) return null;
  if (!okI(f, `${EK.slice(0, 5).join(' ')} total_events project_events control_events proved passed controls_passed controls_total`)) return null;
  if (f.project_events + f.control_events !== f.total_events || f.controls_passed > f.controls_total || !okI(f.q_tags, QK.join(' '))) return null;
  if (!Array.isArray(f.examples) || f.examples.length !== EK.length) return null;
  const ex = EK.map((k) => f.examples.find((e) => e?.key === k));
  if (!ex.every((e) => e && nat(e.count) && txt(e.title) && txt(e.plain_text))) return null;
  const n = p.n_goals;
  const arm = (a) => okI(a, 'final_solved cold_r1 attempts total_tokens') && num(a.lean_wall_s) && a.lean_wall_s >= 0 && a.final_solved <= n && a.cold_r1 <= n;
  const pr = (c) => okI(c, 'both engine_only baseline_only neither') && c.both + c.engine_only + c.baseline_only + c.neither === n && num(c.mcnemar_p) && c.mcnemar_p >= 0 && c.mcnemar_p <= 1;
  const df = p.by_difficulty && DK.every((k) => { const x = p.by_difficulty[k]; return okI(x, 'total baseline_solved frozen_solved') && x.baseline_solved <= x.total && x.frozen_solved <= x.total; });
  if (!okI(p, 'n_goals max_rounds aborted_runs isolation_violations zero_axiom_goals standard_goals') || !n || p.zero_axiom_goals + p.standard_goals !== n) return null;
  if (!num(p.alpha) || p.alpha <= 0 || !num(p.token_ratio) || !num(p.wall_ratio) || !arm(p.baseline) || !arm(p.frozen) || !pr(p.paired_final) || !pr(p.paired_r1) || !df) return null;
  return {
    authority: d.kernel_authority, label: d.epistemic_label, sources: s,
    funnel: { ...f, critic: f.sent_back_by_critic, blindReader: f.sent_back_by_blind_reader, examples: ex },
    paired: { ...p, n, final: p.paired_final, r1: p.paired_r1 },
  };
}

const sgn = (x) => (x > 0 ? `+${x}` : x < 0 ? `−${Math.abs(x)}` : '0');
const box = (h, t, note, tt, tip, plain, ...k) => h('div', { class: 'eg-pn eg-full' },
  h('h3', null, h('span', { tabindex: 0, 'data-tip-title': tt, 'data-tip-tag': 'CLASS C', 'data-tip-tone': 'sorry', 'data-tip': tip }, t), note ? h('small', null, note) : null), plain, ...k);

export function renderRefuteFunnelPanel({ h, nf, say, r7, missing }) {
  const tip = 'Rows in the log of round 7. Counted, not proved.\x1eDrafts that were stopped, sent back or passed. Planted statements are counted apart.';
  const f = r7?.funnel, sp = (c, ...x) => h('span', c ? { class: c } : null, ...x);
  if (!f) return box(h, 'ROUND 7 STATEMENT FUNNEL', '', 'Round 7 funnel', tip, say('eng.r7.funnel'), missing);
  const { project_events: pe, control_events: ce, total_events: te, unmapped_events: ue, controls_passed: cp, controls_total: ct } = f;
  const rows = [
    ...[['drafted', 'drafted', 'eg-w'], ['stopped by machine', 'stopped_by_machine', 'eg-r'], ['sent back by critics', 'critic', 'eg-a'], ['changed after it was fixed', 'pin_changed', 'eg-a'], ['sent back by blind readers', 'blindReader', 'eg-a']]
      .map(([l, k, on]) => [l, f[k] ? nf(f[k]) : f.examples.some((e) => e.status === 'none_logged' && e.key.startsWith(k)) ? 'not logged' : '0', f[k] ? on : 'eg-dim']),
    ['proved / passed', `${nf(f.proved)} / ${nf(f.passed)}`, 'eg-g'],
  ];
  return box(h, 'ROUND 7 STATEMENT FUNNEL', `${nf(pe)} rows, ${nf(ce)} more on planted statements`, 'Round 7 funnel', tip, say('eng.r7.funnel'),
    h('div', { class: 'eg-r7-list' },
      h('div', { class: 'eg-r7-item eg-r7-hdr' }, sp(0, 'stage'), sp('eg-r7-cnt', 'rows'), sp(0, 'example')),
      ...rows.map(([l, v, c], i) => { const e = f.examples[i]; return h('div', { class: 'eg-r7-item' }, sp('eg-w', l), sp(`eg-r7-cnt ${c}`, v), sp('eg-r7-ex', h('b', null, `${e.title}. `), e.plain_text)); })),
    h('div', { class: 'eg-r7-meta' },
      sp(0, sp('eg-w', `planted statements judged right: ${nf(cp)}/${nf(ct)}`), ` · ${nf(pe)} + ${nf(ce)} = ${nf(te)} (${nf(ue)} unmapped)`),
      sp(0, `critic checks: ${QK.map((q) => `${q} ${nf(f.q_tags[q])}`).join(' · ')}`)),
    h('p', { class: 'eg-dim' }, f.accounting_note));
}

export function renderProvePairedPanel({ h, nf, say, r7, missing }) {
  const tip = 'The same unseen goals for both setups, with the same number of tries. One may look up definitions.\x1ep is from an exact McNemar test. A gap that chance could make stays undecided.';
  const p = r7?.paired;
  if (!p) return box(h, 'BLIND PAIRED TEST (UNSEEN GOALS)', '', 'Blind paired test', tip, say('eng.r7.paired'), missing);
  const { baseline: b, frozen: z, final: pf, r1, n } = p, inc = p.verdict !== 'SIGNIFICANT_GAIN' || pf.mcnemar_p >= p.alpha;
  const fr = (a, t) => `${nf(a)}/${nf(t)}`, dc = (x, d) => `${nf(x.engine_only)}–${nf(x.baseline_only)} (${nf(x.both)} both, ${nf(x.neither)} neither), p = ${x.mcnemar_p.toFixed(d)}`;
  const tbl = (hd, rs) => h('table', { class: 'eg-t eg-r7-t' }, h('thead', null, h('tr', null, hd.map((t) => h('th', null, t)))), h('tbody', null, rs.map((r) => h('tr', null, r.map((v, i) => h('td', i ? null : { class: 'eg-w' }, v))))));
  return box(h, `BLIND PAIRED TEST (${nf(n)} UNSEEN GOALS)`, `max ${nf(p.max_rounds)} rounds · ${nf(p.aborted_runs)} aborted · ${nf(p.isolation_violations)} isolation violations`, 'Blind paired test', tip, say('eng.r7.paired'),
    h('div', { class: `eg-res ${inc ? 'warn' : 'ok'}` },
      h('b', { class: inc ? 'eg-a' : 'eg-g' }, inc ? 'UNDECIDED: COULD BE CHANCE' : 'STATISTICALLY SIGNIFICANT GAIN'),
      h('span', null, `after all tries, only with lookup – only without: ${dc(pf, 3)} (${pf.mcnemar_p}) · exact two-sided McNemar`),
      h('span', { class: 'eg-dim' }, `first try: ${dc(r1, 2)}`)),
    h('div', { class: 'eg-r7-cols' },
      tbl(['', 'without lookup', 'with lookup', 'difference'], [
        ['solved', fr(b.final_solved, n), fr(z.final_solved, n), `${sgn(z.final_solved - b.final_solved)} (p=${pf.mcnemar_p.toFixed(3)})`],
        ['solved at first try', fr(b.cold_r1, n), fr(z.cold_r1, n), `${sgn(z.cold_r1 - b.cold_r1)} (p=${r1.mcnemar_p.toFixed(2)})`],
        ['attempts', nf(b.attempts), nf(z.attempts), sgn(z.attempts - b.attempts)],
        ['tokens', nf(b.total_tokens), nf(z.total_tokens), `${p.token_ratio.toFixed(4)}×`],
        ['time in Lean', `${b.lean_wall_s.toFixed(2)} s`, `${z.lean_wall_s.toFixed(2)} s`, `${p.wall_ratio.toFixed(3)}×`],
      ]),
      tbl(['difficulty', 'without', 'with'], DK.map((k) => { const x = p.by_difficulty[k]; return [k, fr(x.baseline_solved, x.total), fr(x.frozen_solved, x.total)]; }))),
    h('p', { class: 'eg-dim' }, `All ${nf(p.standard_goals)} held-out targets used standard axioms (${nf(p.zero_axiom_goals)} zero-axiom targets); computed, not proved.`));
}
