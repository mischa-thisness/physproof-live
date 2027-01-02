// Single shared concept/synonym search table & scoring engine for PhysProof Live.
// Shared cleanly by browser UI (public/index_toolbar.js) and Cloudflare Worker MCP/search (src/agent_interop.ts).

export const CONCEPT_CLUSTERS = Object.freeze([
  { label: 'awareness', terms: ['consciousness', 'conscious', 'awareness', 'aware', 'cognition', 'cognitive', 'observer', 'participatory', 'sentient', 'qualia', 'mind', 'selfreference', 'chiang', 'globalworkspace'] },
  { label: 'thermodynamics', terms: ['heat', 'landauer', 'thermo', 'thermodynamics', 'entropy', 'boltzmann', 'dissipation', 'calorimeter', 'erasure', 'erasing', 'erase', 'temperature', 'secondlaw', 'freeenergy', 'bit'] },
  { label: 'entanglement', terms: ['entanglement', 'entangled', 'bell', 'chsh', 'epr', 'nonlocality', 'density', 'vonneumann', 'slocc', 'qubit', 'teleportation', 'decoherence', 'darwinism', 'hensen', 'loophole'] },
  { label: 'gravity', terms: ['gravity', 'gravitational', 'einstein', 'curvature', 'relativity', 'geodesic', 'metric', 'spacetime', 'lorentz', 'minkowski', 'riemannian', 'ricci', 'christoffel', 'schwarzschild'] },
  { label: 'blackhole', terms: ['blackhole', 'kerr', 'hawking', 'horizon', 'holography', 'holographic', 'bekenstein', 'schwarzschild', 'photonsphere', 'area', 'ads', 'cft'] },
  { label: 'primes & zeta', terms: ['primes', 'prime', 'zeta', 'riemann', 'dirichlet', 'euler', 'numbertheory', 'montgomery', 'gue', 'lfunction', 'chebyshev'] },
  { label: 'quantum chaos', terms: ['chaos', 'chaotic', 'spectral', 'randommatrix', 'dpp', 'sine', 'eigenvalue', 'hamiltonian', 'berry', 'wigner'] },
  { label: 'pi & irrationality', terms: ['pi', 'irrational', 'irrationality', 'mahler', 'normality', 'normal', 'bbp', 'piexponent', 'transcendental', 'continuedfraction'] },
  { label: 'silicon & os', terms: ['chip', 'silicon', 'soc', 'rtl', 'cmos', 'riscv', 'rv64', 'pmp', 'hardware', 'verilog', 'firmware', 'microkernel', 'sky130', 'vault'] },
  { label: 'complexity', terms: ['complexity', 'busybeaver', 'kolmogorov', 'turing', 'computable', 'algorithmic', 'solomonoff', 'halting', 'chaitin', 'circuit', 'cellprobe'] },
  { label: 'quantum', terms: ['quantum', 'hilbert', 'operator', 'dirac', 'schrodinger', 'heisenberg', 'born', 'qft', 'gauge', 'fock', 'boson', 'fermion', 'pauli', 'spin'] },
  { label: 'symmetry & lie', terms: ['symmetry', 'noether', 'lie', 'group', 'cartan', 'killing', 'e8', 'representation', 'algebra', 'su2', 'su3', 'so3', 'poincare', 'su5', 'so10', 'grandunification', 'unification', 'gut'] },
  { label: 'information', terms: ['information', 'shannon', 'channel', 'coding', 'mutual', 'kl', 'divergence', 'renyi', 'privacy', 'crypto', 'mac61', 'huffman', 'kraft', 'bekenstein', 'landauer'] },
  { label: 'metatheory', terms: ['proof', 'kernel', 'soundness', 'godel', 'metatheory', 'sheaf', 'incompleteness', 'consistency', 'tarski', 'fixedpoint', 'kleene', 'sorry'] },
  { label: 'topology', terms: ['topology', 'topological', 'bundle', 'fiber', 'connection', 'homotopy', 'cohomology', 'manifold', 'chern', 'stokes', 'derham', 'curv'] },
  { label: 'particles', terms: ['particle', 'standardmodel', 'yangmills', 'quark', 'lepton', 'ckm', 'higgs', 'neutrino', 'gluon', 'photon', 'baryon', 'leptoquark', 'grandunification', 'gut'] },
  { label: 'cosmology', terms: ['universe', 'cosmology', 'cosmological', 'friedmann', 'flrw', 'desi', 'darkenergy', 'inflation', 'wheeler', 'pagewootters', 'noboundary', 'cpl', 'supernova', 'w0', 'wa'] },
  { label: 'control', terms: ['control', 'symplectic', 'lyapunov', 'duffing', 'pendulum', 'integrator', 'hamilton', 'lagrangian', 'cegis', 'neural', 'stability'] },
]);

export const PHRASE_CONCEPT_MAP = Object.freeze([
  { phrase: 'grand unified theory', canonical: 'grand unification', synonyms: ['grandunification', 'unification', 'gut', 'su5', 'so10', 'e8', 'standardmodel'] },
  { phrase: 'grand unified', canonical: 'grand unification', synonyms: ['grandunification', 'unification', 'gut', 'su5', 'so10', 'e8'] },
  { phrase: 'photon sphere', canonical: 'photon sphere', synonyms: ['photonsphere', 'schwarzschild', 'null'] },
  { phrase: 'bell inequality', canonical: 'bell inequality', synonyms: ['bell', 'belltheorem', 'chsh', 'hensen', 'nonlocality'] },
  { phrase: 'dark energy', canonical: 'dark energy', synonyms: ['darkenergy', 'cosmology', 'cosmologyldlcert', 'desi', 'friedmann', 'cpl', 'w0', 'wa'] },
  { phrase: 'yang mills', canonical: 'yang mills', synonyms: ['yangmills', 'massgap', 'gauge'] },
  { phrase: 'mass gap', canonical: 'mass gap', synonyms: ['massgap', 'yangmills', 'spectral', 'gap'] },
  { phrase: 'quantum darwinism', canonical: 'quantum darwinism', synonyms: ['darwinism', 'broadcast', 'envariance', 'decoherence'] },
  { phrase: 'black hole', canonical: 'black hole', synonyms: ['blackhole', 'schwarzschild', 'kerr', 'hawking', 'bekenstein', 'horizon'] },
  { phrase: 'information weight', canonical: 'bekenstein', synonyms: ['bekenstein', 'landauer', 'holography', 'blackhole', 'mass', 'entropy', 'informationthermodynamics'] },
  { phrase: 'have weight', canonical: 'weight', synonyms: ['bekenstein', 'mass', 'energy', 'landauer', 'holography', 'gravity'] },
]);

export const EXTRA_TOKEN_SYNONYMS = Object.freeze({
  weight: ['mass', 'energy', 'bekenstein', 'landauer', 'holography', 'gravity'],
  erasing: ['erasure', 'landauer', 'dissipation', 'entropy', 'heat'],
  erase: ['erasure', 'landauer', 'dissipation', 'entropy', 'heat'],
  cost: ['bound', 'energy', 'landauer', 'dissipation', 'minimum'],
  evolving: ['evolution', 'desi', 'cpl', 'cosmology', 'cosmologyldlcert', 'w0', 'wa', 'supernova'],
  inequality: ['chsh', 'bell', 'bound', 'hensen'],
  bit: ['bits', 'landauer', 'erasure', 'shannon', 'entropy', 'qubit'],
  theory: ['unification', 'model', 'theorem', 'field'],
});

export const SEARCH_STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'do', 'does', 'did', 'has', 'have', 'had', 'of', 'in', 'on', 'at',
  'to', 'for', 'from', 'by', 'with', 'about', 'into', 'as', 'and', 'or',
  'but', 'if', 'then', 'that', 'this', 'these', 'those', 'it', 'its',
  'can', 'could', 'would', 'should', 'what', 'why', 'how', 'when', 'where',
  'who', 'which', 'there', 'here', 'any', 'some', 'all', 'more', 'most',
  'very', 'just', 'so', 'than', 'too', 'also', 'only', 'not', 'no', 'nor',
]);

// Correct words that are one or two letters away from a term with the same first letter. They are not typos of it.
const NOT_TYPOS = new Set([
  'arena', 'awake', 'award', 'belle', 'bernstein', 'carton', 'cartoon', 'chars', 'chirp', 'churn', 'collection',
  'coming', 'commutable', 'comparable', 'compatible', 'composable', 'condition', 'connecting', 'connector',
  'contention', 'convection', 'convention', 'correction', 'finer', 'fixer', 'flock', 'hacking', 'halving', 'heart',
  'inflection', 'informative', 'isolation', 'neutral', 'operation', 'price', 'prices', 'pride', 'primacy', 'primed',
  'prize', 'quart', 'relatively', 'shear', 'shine', 'silicone', 'since', 'spine', 'spokes', 'stakes', 'stones',
  'stores', 'strokes', 'temperate', 'tuning', 'turning', 'typology', 'wagner', 'wiener', 'winner',
]);

const TERM_TO_CLUSTER = new Map();
for (const cl of CONCEPT_CLUSTERS) {
  for (const t of cl.terms) TERM_TO_CLUSTER.set(t.toLowerCase(), cl);
}

export function osaLe(a, b, maxD) {
  const al = a.length;
  const bl = b.length;
  if (Math.abs(al - bl) > maxD) return false;
  let i = 0;
  const m = Math.min(al, bl);
  while (i < m && a.charCodeAt(i) === b.charCodeAt(i)) i++;
  if (i === m) return true;
  if (maxD === 0) return false;
  const d1 = maxD - 1;
  const ra = a.slice(i);
  const rb = b.slice(i);
  if (osaLe(ra.slice(1), rb.slice(1), d1)) return true;
  if (osaLe(ra.slice(1), rb, d1)) return true;
  if (osaLe(ra, rb.slice(1), d1)) return true;
  if (ra.length > 1 && rb.length > 1 && ra.charCodeAt(0) === rb.charCodeAt(1) && ra.charCodeAt(1) === rb.charCodeAt(0)) {
    return osaLe(ra.slice(2), rb.slice(2), d1);
  }
  return false;
}

export function lookupConceptCluster(word) {
  const exact = TERM_TO_CLUSTER.get(word);
  if (exact) return { cluster: exact, typo: false };
  if (word.length < 5 || NOT_TYPOS.has(word)) return null;
  // Typos rarely hit the first letter, but other words often differ there: function/lfunction, model/godel, formal/normal.
  const maxD = word.length >= 9 ? 2 : 1;
  for (const [k, cl] of TERM_TO_CLUSTER) {
    if (k.length >= 4 && k[0] === word[0] && osaLe(word, k, maxD)) return { cluster: cl, typo: true };
  }
  return null;
}

/**
 * Split CamelCase / PascalCase / snake_case / dotted module identifiers into space-separated words
 * while preserving the original identifier for exact matching.
 * Example: "PhysProof.Physics.Gravity.PhotonSphere" -> "... photon sphere ..."
 */
export function splitIdentifierWords(text) {
  if (!text) return '';
  const spaced = String(text)
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/[._/\-:]+/g, ' ');
  return `${String(text)} ${spaced}`.toLowerCase();
}

/**
 * Expand natural-language query terms using curated physics/math concept synonyms (and typo recovery
 * on synonym words) into `|`-separated SIMD128 OR-groups understood by physproof.wasm & vendor_index.js.
 */
export function expandHybridQuery(rawQuery) {
  const raw = String(rawQuery || '').trim();
  if (!raw) return { query: '', expanded: false, labels: [], typoCorrected: false };
  const toks = raw.split(/\s+/);
  const out = [];
  const labels = [];
  let expanded = false;
  let typoCorrected = false;

  for (const tok of toks) {
    const low = tok.toLowerCase();
    if (
      /^-?(?:is|scope|depth|loc|thm):/.test(low) ||
      /^pp-\d+/i.test(low) ||
      low.includes('.') ||
      low.includes('|') ||
      low.length < 2
    ) {
      out.push(tok);
      continue;
    }
    const clean = low.replace(/[^a-z0-9]/g, '');
    const hit = clean.length >= 2 ? lookupConceptCluster(clean) : null;
    if (hit) {
      const peers = hit.cluster.terms.slice(0, 8);
      const group = peers.includes(clean) ? peers.join('|') : `${clean}|${peers.join('|')}`;
      out.push(group);
      expanded = true;
      if (hit.typo) typoCorrected = true;
      if (!labels.includes(hit.cluster.label)) labels.push(hit.cluster.label);
    } else {
      out.push(tok);
    }
  }
  const joined = out.join(' ');
  return {
    query: joined.length <= 750 ? joined : raw,
    expanded: expanded && joined.length <= 750,
    labels,
    typoCorrected,
  };
}

/**
 * Match a lowercased haystack string against an expanded hybrid query (supports space-AND + `|` OR groups
 * + optional OSA Damerau-Levenshtein typo-tolerant fuzzy fallback matching physproof.wasm).
 */
export function matchesHybridText(hayLower, expandedQuery, fuzzy = false) {
  const q = String(expandedQuery || '').trim().toLowerCase();
  if (!q) return true;
  const terms = q.split(/\s+/).filter(Boolean);
  for (let t = 0; t < terms.length; t++) {
    const alts = terms[t].split('|');
    let ok = false;
    for (let j = 0; j < alts.length; j++) {
      const sub = alts[j];
      if (!sub) continue;
      if (hayLower.includes(sub)) {
        ok = true;
        break;
      }
      if (fuzzy && sub.length >= 4) {
        const maxD = sub.length >= 7 ? 2 : 1;
        const words = hayLower.match(/[a-z0-9]{3,}/g);
        if (words) {
          for (let w = 0; w < words.length; w++) {
            const wd = words[w];
            if (wd.length > sub.length + maxD && sub.length >= 5) {
              if (osaLe(sub, wd.slice(0, sub.length), 1) || osaLe(sub, wd.slice(0, sub.length + 1), 1)) {
                ok = true;
                break;
              }
            } else if (osaLe(sub, wd, maxD)) {
              ok = true;
              break;
            }
          }
        }
        if (ok) break;
      }
    }
    if (!ok) return false;
  }
  return true;
}

/**
 * Prepare a natural-language or technical query for ranked multi-layer agent search.
 * Strips filler stopwords, extracts multi-word physics phrases, and attaches shared CONCEPT_CLUSTERS synonyms.
 */
export function prepareAgentSearchQuery(rawQuery) {
  const normalized = String(rawQuery || '')
    .trim()
    .toLowerCase()
    .replace(/[?!,;:"'()[\]{}]+/g, ' ')
    .replace(/\s+/g, ' ');
  if (!normalized) return { raw: '', normalized: '', slots: [] };

  let remainder = ` ${normalized} `;
  const slots = [];
  const seenPrimary = new Set();

  // 1. Extract multi-word domain phrases first
  for (const entry of PHRASE_CONCEPT_MAP) {
    const needle = ` ${entry.phrase} `;
    if (remainder.includes(needle)) {
      remainder = remainder.split(needle).join(' ');
      if (!seenPrimary.has(entry.canonical)) {
        seenPrimary.add(entry.canonical);
        slots.push({
          primary: entry.canonical,
          compact: entry.canonical.replace(/\s+/g, ''),
          synonyms: entry.synonyms,
          isPhrase: true,
        });
      }
    }
  }

  // 2. Remaining meaningful words (ignore stopwords unless every word is a stopword)
  const rawToks = remainder.trim().split(/\s+/).filter(Boolean);
  const filtered = rawToks.filter((t) => t.length >= 2 && !SEARCH_STOPWORDS.has(t));
  const useToks = filtered.length > 0 ? filtered : (slots.length === 0 ? rawToks.filter((t) => t.length >= 1) : []);

  for (const tok of useToks.slice(0, 8)) {
    const clean = tok.replace(/[^a-z0-9._-]/g, '').replace(/^\.+|\.+$/g, '');
    if (!clean || seenPrimary.has(clean)) continue;
    seenPrimary.add(clean);
    const synSet = new Set();
    const extra = EXTRA_TOKEN_SYNONYMS[clean];
    if (extra) for (const s of extra) synSet.add(s);
    const clHit = clean.length >= 3 ? lookupConceptCluster(clean) : null;
    if (clHit) {
      for (const s of clHit.cluster.terms) {
        if (s !== clean) synSet.add(s);
      }
    }
    slots.push({
      primary: clean,
      compact: clean.replace(/[._-]+/g, ''),
      synonyms: [...synSet],
      isPhrase: false,
    });
  }

  return { raw: String(rawQuery || '').trim(), normalized, slots };
}

function hasWordMatch(hay, term) {
  const idx = hay.indexOf(term);
  if (idx === -1) return 0;
  const before = idx === 0 ? ' ' : hay[idx - 1];
  const after = idx + term.length >= hay.length ? ' ' : hay[idx + term.length];
  const bOk = !/[a-z0-9]/.test(before);
  const aOk = !/[a-z0-9]/.test(after);
  if (bOk && aOk) return 2;
  if (bOk) return 1.5;
  return 1;
}

/** Synonyms of up to three letters (wa, pi, lie) are part of many other words, so they count only as a whole word. */
function hasSynonymMatch(hay, syn) {
  if (syn.length > 3) return hasWordMatch(hay, syn);
  return new RegExp(`(?<![a-z0-9])${syn}(?![a-z0-9])`).test(hay) ? 2 : 0;
}

/**
 * Score a candidate text (with CamelCase/identifier splitting) against a prepared query.
 * Full matches always outrank partial matches; direct hits outrank synonym-only hits; 0 if nothing matches.
 */
export function scoreAgentText(hayRaw, prepared, titleBoostRaw = '') {
  if (!prepared || !prepared.slots.length || !hayRaw) return 0;
  const hay = splitIdentifierWords(hayRaw);
  const titleHay = titleBoostRaw ? splitIdentifierWords(titleBoostRaw) : '';

  let directMatched = 0;
  let anyMatched = 0;
  let score = 0;

  for (const slot of prepared.slots) {
    const pm = Math.max(
      hasWordMatch(hay, slot.primary),
      slot.compact !== slot.primary ? hasWordMatch(hay, slot.compact) : 0
    );
    if (pm > 0) {
      directMatched++;
      anyMatched++;
      const base = slot.isPhrase ? 16 : 10;
      score += base * (pm >= 2 ? 1.4 : pm >= 1.5 ? 1.15 : 0.9);
      if (titleHay && (hasWordMatch(titleHay, slot.primary) > 0 || hasWordMatch(titleHay, slot.compact) > 0)) {
        score += slot.isPhrase ? 18 : 10;
      }
      continue;
    }

    // Synonym match from shared CONCEPT_CLUSTERS / phrase map
    let bestSyn = 0;
    let bestTitleSyn = false;
    for (const syn of slot.synonyms) {
      const sm = hasSynonymMatch(hay, syn);
      if (sm > bestSyn) {
        bestSyn = sm;
        if (titleHay && hasSynonymMatch(titleHay, syn) > 0) bestTitleSyn = true;
        if (sm >= 2 && bestTitleSyn) break;
      }
    }
    if (bestSyn > 0) {
      anyMatched++;
      const base = slot.isPhrase ? 11 : 6;
      score += base * (bestSyn >= 2 ? 1.2 : 0.85);
      if (bestTitleSyn) score += slot.isPhrase ? 10 : 5;
    }
  }

  if (anyMatched === 0) return 0;

  const nSlots = prepared.slots.length;
  const coverage = anyMatched / nSlots;
  if (anyMatched === nSlots) {
    // Full match tier: strictly outranks partial matches
    score += 40 + (directMatched === nSlots ? 25 : Math.round((directMatched / nSlots) * 15));
  } else {
    // Partial match tier: ranked cleanly below full matches by coverage ratio
    score = Math.round(score * (0.45 + 0.45 * coverage));
  }

  if (prepared.normalized.length >= 4 && hay.includes(prepared.normalized)) {
    score += 20;
    if (titleHay && titleHay.includes(prepared.normalized)) score += 15;
  }

  return Math.round(score);
}
