// The ten refuted statements of the ENGINE page, each with an exact counterexample, and the program that checks one again.
// Everything here is whole numbers and fractions (BigInt), so no rounding decides anything. Loaded with the page on demand.
// Statements, witnesses and times of nanoda_lib: docs/research/forge_falsifier_receipt.md and forge_falsifier_wave2_receipt.md
// in physproof-forge. The eight coefficients of the magic witness are not in the receipt: linear programming gave them again.
const B = BigInt, abs = x => (x < 0n ? -x : x);
const gcd = (a, b) => { a = abs(a); b = abs(b); while (b) [a, b] = [b, a % b]; return a || 1n; };
export const fr = (n, d = 1n) => { n = B(n); d = B(d); if (d < 0n) { n = -n; d = -d; } const g = gcd(n, d); return { n: n / g, d: d / g }; };
const sub = (a, b) => fr(a.n * b.d - b.n * a.d, a.d * b.d);
const cmp = (a, b) => { const x = a.n * b.d - b.n * a.d; return x < 0n ? -1 : x > 0n ? 1 : 0; };
export function dec(q, k = 8) {
  if (!q.n || q.d === 1n) return String(q.n).replace('-', '−');
  const p = 10n ** B(k), t = (2n * abs(q.n) * p + q.d) / (2n * q.d), w = String(t).padStart(k + 1, '0');
  return (q.n < 0n ? '−' : '') + w.slice(0, -k) + '.' + w.slice(-k);
}
const num = q => { const k = 10n ** 18n; return Number(q.n * k / q.d) / 1e18; };
const psd = (a, b, d) => a > 0n && a * d - b * b >= 0n;
const mul = (X, Y) => X.map(r => Y[0].map((_, j) => r.reduce((s, v, k) => s + v * Y[k][j], 0n)));
const tr = X => X.reduce((s, r, i) => s + r[i], 0n);
const T = X => X[0].map((_, j) => X.map(r => r[j]));
const dot = (u, v) => u.reduce((s, x, i) => s + x * v[i], 0n);
const sq = ([a, b, d]) => [a * a + b * b, b * (a + d), b * b + d * d];
const quad = ([a, b, d], [x, y]) => a * x * x + 2n * b * x * y + d * y * y;

// cubic field Q(c), c^3 = 2
const c3 = { add: (x, y) => x.map((v, i) => v + y[i]), sub: (x, y) => x.map((v, i) => v - y[i]), sc: (k, x) => x.map(v => k * v),
  mul: ([a, b, c], [p, q, r]) => [a * p + 2n * (b * r + c * q), a * q + b * p + 2n * c * r, a * r + b * q + c * p] };
const m2 = (P, Q) => [c3.add(c3.mul(P[0], Q[0]), c3.mul(P[1], Q[2])), c3.add(c3.mul(P[0], Q[1]), c3.mul(P[1], Q[3])),
  c3.add(c3.mul(P[2], Q[0]), c3.mul(P[3], Q[2])), c3.add(c3.mul(P[2], Q[1]), c3.mul(P[3], Q[3]))];
const C40 = 12599210498948731647672106072782283505702n; // floor(2^(1/3) * 10^40)

const PAULI = { I: [[1n, 0n], [0n, 1n]], X: [[0n, 1n], [1n, 0n]], Z: [[1n, 0n], [0n, -1n]] };
const kron = (P, Q) => [0, 1, 2, 3].map(i => [0, 1, 2, 3].map(j => P[i >> 1][j >> 1] * Q[i & 1][j & 1]));
const STAB = [['XI', 'IX', 1n], ['ZI', 'IZ', 1n], ['XI', 'IZ', 1n], ['IX', 'ZI', 1n], ['XI', 'IZ', -1n], ['IX', 'ZI', -1n], ['XX', 'ZZ', -1n], ['XZ', 'ZX', -1n]];

function i3322(W, psi, bound) {
  const n = W.dim, mat = s => {
    const m = Array.from({ length: n }, () => Array(n).fill(0n)), o = s.m === 'even' ? 1 : 0;
    s.b.forEach(([a, b, d], k) => { const i = o + 2 * k; m[i][i] = B(a); m[i][i + 1] = m[i + 1][i] = B(b); m[i + 1][i + 1] = B(d); });
    const e = o ? 0 : n - 1; m[e][e] = B(s.c); return m;
  };
  const A = W.a.map(mat), Q = W.b.map(mat), ad = B(W.a_den), bd = B(W.b_den), D = B(W.psi_den);
  const proj = [[A, ad], [Q, bd]].every(([L, d]) => L.every(P => mul(P, P).every((r, i) => r.every((v, j) => v === d * P[i][j]))));
  const J = (P, R) => { let s = 0n; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (P[i][j] && R[i][j]) s += P[i][j] * R[i][j] * psi[i] * psi[j]; return s; };
  const M = P => psi.reduce((s, x, i) => s + P[i][i] * x * x, 0n);
  const j = J(A[0], Q[0]) + J(A[0], Q[1]) + J(A[0], Q[2]) + J(A[1], Q[0]) + J(A[1], Q[1]) - J(A[1], Q[2]) + J(A[2], Q[0]) - J(A[2], Q[1]);
  const v = j - M(A[0]) * bd - 2n * M(Q[0]) * ad - M(Q[1]) * ad;
  return { hyp: [['‖ψ‖ = 1', dot(psi, psi) === D * D], ['P² = P = Pᵀ (6 projectors)', proj]], got: fr(v, D * D * ad * bd), bound, dir: 1 };
}

// Projectors and states for I3322: blocks of 2 x 2 matrices on the diagonal, and a Schmidt state psi.
const big = {
  d15:{dim:15,psi_den:4063,psi:[219,372,496,620,682,806,868,992,1116,1178,1302,1426,1488,1550,1364],
    a_den:2210,b_den:2210,
    a:[{m:'even',c:2210,b:[[104,468,2106],[130,520,2080],[130,520,2080],[130,520,2080],[130,520,2080],[153,561,2057],[405,855,1805]]},{m:'even',c:2210,b:[[104,-468,2106],[130,-520,2080],[130,-520,2080],[130,-520,2080],[130,-520,2080],[153,-561,2057],[405,-855,1805]]},{m:'odd',c:2210,b:[[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105]]}],
    b:[{m:'odd',c:2210,b:[[2125,425,85],[2106,468,104],[2080,520,130],[2080,520,130],[2080,520,130],[2080,520,130],[2048,576,162]]},{m:'odd',c:0,b:[[2125,-425,85],[2106,-468,104],[2080,-520,130],[2080,-520,130],[2080,-520,130],[2080,-520,130],[2048,-576,162]]},{m:'even',c:2210,b:[[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105]]}]},
  d21:{dim:21,psi_den:97,psi:[3,4,6,8,8,10,12,12,14,16,18,20,22,24,26,28,30,32,34,34,30],
    a_den:2210,b_den:2210,
    a:[{m:'even',c:2210,b:[[104,468,2106],[104,468,2106],[130,520,2080],[130,520,2080],[130,520,2080],[130,520,2080],[130,520,2080],[130,520,2080],[153,561,2057],[405,855,1805]]},{m:'even',c:2210,b:[[104,-468,2106],[104,-468,2106],[130,-520,2080],[130,-520,2080],[130,-520,2080],[130,-520,2080],[130,-520,2080],[130,-520,2080],[153,-561,2057],[405,-855,1805]]},{m:'odd',c:2210,b:[[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105]]}],
    b:[{m:'odd',c:2210,b:[[2125,425,85],[2106,468,104],[2080,520,130],[2080,520,130],[2080,520,130],[2080,520,130],[2080,520,130],[2080,520,130],[2080,520,130],[2048,576,162]]},{m:'odd',c:0,b:[[2125,-425,85],[2106,-468,104],[2080,-520,130],[2080,-520,130],[2080,-520,130],[2080,-520,130],[2080,-520,130],[2080,-520,130],[2080,-520,130],[2048,-576,162]]},{m:'even',c:2210,b:[[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105],[1105,1105,1105]]}]}};

export const WITNESSES = Object.freeze([
  { id: 'loewner', name: 'Squaring keeps the Löwner order', f: '0 ≼ A ≼ B ⇒ A² ≼ B²', q: 'vᵀ(B²−A²)v', dom: 'matrix analysis', key: 'falsifier_loewner_cic0', ms: 59.80, decls: 232, wave: 1, den: '8',
    p: [['A · 8', 's', [461, -331, 239]], ['B · 8', 's', [462, -310, 774]], ['v', 'v', [-4, -1]]],
    run([A, M, v]) {
      const D = M.map((x, i) => x - A[i]), a = sq(A), b = sq(M), qa = quad(a, v), qb = quad(b, v);
      return { hyp: [['A ≽ 0', psd(...A)], ['B − A ≽ 0', psd(...D)]], got: fr(qb - qa, 64n), bound: fr(0), dir: -1, scale: fr(qa, 64n), raw: `${qb - qa}/64` };
    } },
  { id: 'i3322-15', name: 'I₃₃₂₂ never exceeds 1/4', f: 'I₃₃₂₂ ≤ 1/4 in every dimension', q: 'I₃₃₂₂', dom: 'Bell inequalities', key: 'falsifier_i3322_cic0', ms: 274.13, decls: 274, wave: 1, den: String(big.d15.psi_den),
    p: [[`ψ · ${big.d15.psi_den}   (d = 15)`, 'l', big.d15.psi]], run([psi]) { return i3322(big.d15, psi, fr(1, 4)); } },
  { id: 'kirkwood', name: 'Kirkwood–Dirac values are never negative', f: 'Tr(ρEF) ≥ 0', q: 'Tr(ρEF)', dom: 'quasiprobability', key: 'falsifier_kirkwood_dirac_cic0', ms: 57.87, decls: 232, wave: 1,
    p: [['ρ · 7', 's', [4, -3, 3]], ['E · 8', 's', [1, 1, 7]], ['F · 7', 's', [6, 2, 1]]],
    run([r, e, f]) {
      const M = ([a, b, d]) => [[a, b], [b, d]], P = mul(M(r), M(e)), F = M(f), t = [P[0][0] * F[0][0], P[0][1] * F[1][0], P[1][0] * F[0][1], P[1][1] * F[1][1]];
      const eff = ([a, b, d], k) => psd(a, b, d) && psd(k - a, -b, k - d);
      return { hyp: [['Tr ρ = 1', r[0] + r[2] === 7n], ['ρ ≽ 0', psd(...r)], ['0 ≼ E ≼ 1', eff(e, 8n)], ['0 ≼ F ≼ 1', eff(f, 7n)]],
        got: fr(t.reduce((a, b) => a + b), 392n), bound: fr(0), dir: -1, scale: fr(t.reduce((a, b) => a + abs(b), 0n), 392n) };
    } },
  { id: 'yoshida', name: 'Yoshida-4 is stable wherever Verlet is', f: '0 < h ≤ 2 ⇒ |Tr M₄(h)| ≤ 2', q: 'Tr M₄(h)', dom: 'symplectic integrators', key: 'falsifier_yoshida4_cic0', ms: 76.64, decls: 204, wave: 1,
    p: [['h = p / q', 'v', [31, 16]]],
    run([[p, q]]) {
      if (q <= 0n) return { hyp: [['q > 0', false]], got: fr(0), bound: fr(2), dir: 1 };
      const S = 12n * q, S2 = S * S, S3 = S2 * S, h = ht => { const a = c3.mul(ht, ht), b = c3.mul(a, ht), m = c3.sub([S3, 0n, 0n], c3.sc(2n * S, a)); return [m, c3.sc(2n * S2, ht), c3.sub(c3.sc(2n, b), c3.sc(2n * S2, ht)), m]; };
      const M1 = h([4n * p, 2n * p, p]), M0 = h([-2n * p, -4n * p, -2n * p]), M = m2(m2(M1, M0), M1), t = c3.add(M[0], M[3]), k = 10n ** 40n;
      return { hyp: [['0 < h ≤ 2', p > 0n && p <= 2n * q]], got: fr(t[0] * k * k + t[1] * C40 * k + t[2] * C40 * C40, S3 * S3 * S3 * k * k), bound: fr(2), dir: 1, raw: 'in ℤ[∛2]' };
    } },
  { id: 'werner', name: 'Rényi-5 output purity is multiplicative', f: 'max Tr Φ₃⊗Φ₃(σ)⁵ = (1/16)²', q: 'Tr Φ₃⊗Φ₃(|w⟩⟨w|)⁵', dom: 'quantum channels', key: 'falsifier_werner_holevo_cic0', ms: 162.46, decls: 334, wave: 1,
    p: [['w ∈ ℂ³⊗ℂ³', 'm3', [1, 0, 0, 0, 1, 0, 0, 0, 1]]],
    run([w]) {
      const n = dot(w, w); if (!n) return { hyp: [['w ≠ 0', false]], got: fr(0), bound: fr(1, 256), dir: 1 };
      const I = [0, 1, 2, 3, 4, 5, 6, 7, 8], g = (i, k) => w[3 * i + k], rA = (i, j) => g(i, 0) * g(j, 0) + g(i, 1) * g(j, 1) + g(i, 2) * g(j, 2), rB = (i, j) => g(0, i) * g(0, j) + g(1, i) * g(1, j) + g(2, i) * g(2, j);
      const M = I.map(r => I.map(c => { const a = r / 3 | 0, b = r % 3, x = c / 3 | 0, y = c % 3; return (r === c ? n : 0n) - (a === x ? rB(y, b) : 0n) - (b === y ? rA(x, a) : 0n) + w[r] * w[c]; }));
      const M2 = mul(M, M);
      return { hyp: [['w ≠ 0', true]], got: fr(tr(mul(mul(M2, M2), M)), (4n * n) ** 5n), bound: fr(1, 256), dir: 1 };
    } },
  { id: 'kcbs', name: 'The five-cycle stays noncontextual', f: 'Σ ⟨v|uᵢ⟩² ≤ 2', q: 'Σ ⟨v|uᵢ⟩²', dom: 'contextuality', ms: 68.31, decls: 232, wave: 2,
    p: [['v', 'v', [0, -5, 12]], ['u₀', 'v', [1, -4, -7]], ['u₁', 'v', [9, -10, 7]], ['u₂', 'v', [5, 1, -5]], ['u₃', 'v', [1, 0, 1]], ['u₄', 'v', [1, 2, -1]]],
    run([v, ...u]) {
      const N = dot(v, v), ok = N > 0n && u.every(x => dot(x, x) > 0n); let s = fr(0);
      if (ok) for (const x of u) { const t = fr(dot(v, x) ** 2n, N * dot(x, x)); s = fr(s.n * t.d + t.n * s.d, s.d * t.d); }
      const bad = u.map((x, i) => [i, dot(x, u[(i + 1) % 5])]).filter(x => x[1]);
      return { hyp: [['v, uᵢ ≠ 0', ok], [bad.length ? `u${bad[0][0]} · u${(bad[0][0] + 1) % 5} = ${bad[0][1]}, not 0` : 'uᵢ · uᵢ₊₁ = 0', !bad.length]], got: s, bound: fr(2), dir: 1 };
    } },
  { id: 'magic', name: 'Robustness of magic multiplies', f: 'R(ρ⊗ρ) = R(ρ)²', q: 'R(ρ⊗ρ) ≤ ‖c‖₁', dom: 'stabilizer polytope', ms: 114.05, decls: 360, wave: 2, post: '≤ R(ρ)²',
    p: [['ρ · 20', 's', [17, 7, 3]], ['c · 100 over 8 stabilizer states', 'l', [33, 33, 35, 35, -2, -2, -16, -16]]],
    run([r, c]) {
      const S = [0, 1, 2, 3].map(() => [0n, 0n, 0n, 0n]), I = kron(PAULI.I, PAULI.I);
      STAB.forEach(([a, b, s], k) => { const P = kron(PAULI[a[0]], PAULI[a[1]]), Q = kron(PAULI[b[0]], PAULI[b[1]]), R = mul(P, Q); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) S[i][j] += c[k] * (I[i][j] + s * P[i][j] + s * Q[i][j] + R[i][j]); });
      const R = [[r[0], r[1]], [r[1], r[2]]], K = kron(R, R), o = r[0] - r[2] + 2n * r[1];
      return { hyp: [['Tr ρ = 1', r[0] + r[2] === 20n], ['ρ ≽ 0', psd(...r)], ['Σ cᵢ|sᵢ⟩⟨sᵢ| = ρ⊗ρ', K.every((x, i) => x.every((v, j) => 400n * v === 400n * S[i][j]))]],
        got: fr(c.reduce((s, x) => s + abs(x), 0n), 100n), bound: fr(o * o, 400n), dir: -1 };
    } },
  { id: 'word6', name: 'This word in two PSD matrices has trace ≥ 0', f: 'A, B ≽ 0 ⇒ Tr(A²B²AB) ≥ 0', q: 'Tr(A²B²AB)', dom: 'matrix words', ms: 186.56, decls: 221, wave: 2,
    p: [['L_A   (A = L_A L_Aᵀ)', 'm3', [45, 0, 0, 64, 27, 0, -1, 3, 0]], ['L_B   (B = L_B L_Bᵀ)', 'm3', [5, 0, 0, -4, 0, 0, 10, -1, 32]]],
    run([a, b]) {
      const m = x => [x.slice(0, 3), x.slice(3, 6), x.slice(6)], g = x => mul(m(x), T(m(x))), A = g(a), Q = g(b), W = mul(mul(mul(mul(A, A), mul(Q, Q)), A), Q);
      return { hyp: [['A, B ≽ 0 by construction', true]], got: fr(tr(W)), bound: fr(0), dir: -1, scale: fr(W.reduce((s, r, i) => s + abs(r[i]), 0n)) };
    } },
  { id: 'qca', name: 'The BCC walk is isotropic to second order', f: 'K² ≤ 1/4 ⇒ v_g² ≤ 1 + K²', q: 'v_g²', dom: 'lattice dispersion', ms: 66.73, decls: 225, wave: 2, bq: '1 + K² =',
    p: [['(cₓ, sₓ) · 25', 'v', [24, 7]], ['(c_y, s_y) · 25', 'v', [24, 7]], ['(c_z, s_z) · 25', 'v', [24, 7]]],
    run([[a, x], [b, y], [c, z]]) {
      const d2 = 625n, k = x * x + y * y + z * z, D = a * b * c - x * y * z, o = d2 ** 3n - D * D, G = [x * b * c + a * y * z, a * y * c + x * b * z, a * b * z + x * y * c];
      return { hyp: [['c² + s² = 1', [[a, x], [b, y], [c, z]].every(([u, v]) => u * u + v * v === d2 && u >= 0n)], ['K² ≤ 1/4', 4n * k <= d2], ['D² < 1', o > 0n]], got: o > 0n ? fr(dot(G, G), o) : fr(0), bound: fr(d2 + k, d2), dir: 1 };
    } },
  { id: 'i3322-21', name: 'I₃₃₂₂ never exceeds 1001/4000', f: 'I₃₃₂₂ ≤ 1001/4000 in every dimension', q: 'I₃₃₂₂', dom: 'Bell inequalities', ms: 235.90, decls: 310, wave: 2,
    p: [[`ψ · ${big.d21.psi_den}   (d = 21)`, 'l', big.d21.psi]], run([psi]) { return i3322(big.d21, psi, fr(1001, 4000)); } },
]);

/** Checks the witness `c`, or other numbers in its place: do they meet every condition, and do they break the bound? */
export function evaluate(c, vals = c.p.map(x => x[2])) {
  const t = performance.now(), r = c.run(vals.map(v => v.map(x => B(x)))), s = cmp(r.got, r.bound);
  const hyp = r.hyp.every(h => h[1]), breaks = s === r.dir, gap = sub(r.got, r.bound), ref = r.bound.n ? r.bound : r.scale || fr(1);
  return { ...r, ok: hyp && breaks, hypOk: hyp, breaks, gap, margin: ref.n ? Math.abs(num(gap) / num(ref)) : 0, us: (performance.now() - t) * 1000 };
}

const at = (c, vals) => { try { return evaluate(c, vals); } catch { return null; } };

/** How many of the witnesses that differ from `c` by 1 in one number still refute the statement. */
export function neighbours(c) {
  let still = 0, total = 0;
  c.p.forEach(([, , x], a) => x.forEach((_, b) => { for (const d of [1, -1]) { const v = c.p.map((p) => [...p[2]]); v[a][b] += d; total++; if (at(c, v)?.ok) still++; } }));
  return { still, total };
}

/** What the search with 32-bit numbers reported for I3322 above 1/4, and what was left of it as an exact fraction (null: nothing). */
export const SEARCHES = Object.freeze([
  { d: 3, fp32: 1.04e-6, exact: null },
  { d: 15, fp32: 4.437e-4, exact: 5.4790547e-5 },
  { d: 21, fp32: 7.30e-4, exact: 2.6845573e-4 },
]);
/** The second receipt: sub-lemmas for PhysProof that were searched for counterexamples before anybody tried to prove them. */
export const SCREENED = Object.freeze({ total: 8, stopped: 5 });
export const RECEIPTS = Object.freeze({ 1: 'docs/research/forge_falsifier_receipt.md', 2: 'docs/research/forge_falsifier_wave2_receipt.md' });
