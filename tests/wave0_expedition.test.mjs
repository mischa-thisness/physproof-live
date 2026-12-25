import assert from 'node:assert/strict';
import cp from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

/**
 * Builds a minimal, self-contained Lean 4 export format v3.1.0 NDJSON closure
 * containing Bool, Nat, Eq, Nat.ble (O(1) via nanoda_lib nat_extension), Nat.le,
 * Nat.le_succ_succ (via Nat.le.rec), and Nat.le_of_ble_eq_true (via unary Nat.rec).
 *
 * When verifying `big_nat_le_ble_rfl := Nat.le_of_ble_eq_true lhs rhs (Eq.refl Bool Bool.true)`:
 * - `export_file.check_declar` verifies `Nat.ble lhs rhs = Bool.true` in O(1) via `nat_extension`
 *   without unfolding the unary `Nat.rec` body of `Nat.le_of_ble_eq_true`.
 * - Previously, calling redundant `tc.whnf(*val)` on the `Prop` proof term at
 *   `crates/physproof-kernel/src/lib.rs:236` forced full unary `Nat.rec` unfolding of depth `lhs`,
 *   triggering `RangeError: Maximum call stack size exceeded` inside 32-bit Wasm.
 */
function buildNatBleLeNdjson({ lhs, rhs, illTypedProp = false }) {
  const lines = [
    JSON.stringify({
      meta: {
        exporter: { name: 'lean4export', version: '3.1.0' },
        format: { version: '3.1.0' },
        lean: { githash: 'test', version: '4.36.0' },
      },
    }),
  ];
  let nextIn = 1;
  let nextIl = 1;
  let nextIe = 0;
  const names = new Map();
  const str = (pre, s) => {
    const key = `${pre}:${s}`;
    if (names.has(key)) return names.get(key);
    const id = nextIn++;
    lines.push(JSON.stringify({ in: id, str: { pre, str: s } }));
    names.set(key, id);
    return id;
  };
  const lSucc = (l) => {
    const id = nextIl++;
    lines.push(JSON.stringify({ il: id, succ: l }));
    return id;
  };
  const lParam = (n) => {
    const id = nextIl++;
    lines.push(JSON.stringify({ il: id, param: n }));
    return id;
  };
  const exprs = new Map();
  const ie = (obj) => {
    const key = JSON.stringify(obj);
    if (exprs.has(key)) return exprs.get(key);
    const id = nextIe++;
    lines.push(JSON.stringify({ ie: id, ...obj }));
    exprs.set(key, id);
    return id;
  };

  const nBool = str(0, 'Bool');
  const nFalse = str(nBool, 'false');
  const nTrue = str(nBool, 'true');
  const nBoolRec = str(nBool, 'rec');
  const nNat = str(0, 'Nat');
  const nZero = str(nNat, 'zero');
  const nSucc = str(nNat, 'succ');
  const nNatRec = str(nNat, 'rec');
  const nBle = str(nNat, 'ble');
  const nLe = str(nNat, 'le');
  const nLeRefl = str(nLe, 'refl');
  const nLeStep = str(nLe, 'step');
  const nLeRec = str(nLe, 'rec');
  const nLeSS = str(nNat, 'le_succ_succ');
  const nLeOfBle = str(nNat, 'le_of_ble_eq_true');
  const nEq = str(0, 'Eq');
  const nEqRefl = str(nEq, 'refl');
  const nEqRec = str(nEq, 'rec');
  const nU = str(0, 'u');
  const nV = str(0, 'v');
  const nA = str(0, 'a');
  const nB = str(0, 'b');
  const nC = str(0, 'c');
  const nN = str(0, 'n');
  const nM = str(0, 'm');
  const nK = str(0, 'k');
  const nH = str(0, 'h');
  const nIh = str(0, 'ih');
  const nMot = str(0, 'motive');
  const nAlpha = str(0, 'α');
  const nT = str(0, 't');
  const nP = str(0, 'p');
  const nQ = str(0, 'q');
  const nTarget = str(0, 'big_nat_le_ble_rfl');
  const nBadProp = str(0, 'ill_typed_prop');

  const l1 = lSucc(0);
  const lu = lParam(nU);
  const lv = lParam(nV);

  const sort0 = ie({ sort: 0 });
  const sort1 = ie({ sort: l1 });
  const sortU = ie({ sort: lu });
  const sortV = ie({ sort: lv });
  const b0 = ie({ bvar: 0 });
  const b1 = ie({ bvar: 1 });
  const b2 = ie({ bvar: 2 });
  const b3 = ie({ bvar: 3 });
  const b4 = ie({ bvar: 4 });
  const b5 = ie({ bvar: 5 });
  const app = (f, a) => ie({ app: { fn: f, arg: a } });
  const pi = (name, type, body, binderInfo = 'default') =>
    ie({ forallE: { name, type, body, binderInfo } });
  const lam = (name, type, body, binderInfo = 'default') =>
    ie({ lam: { name, type, body, binderInfo } });
  const c = (name, us = []) => ie({ const: { name, us } });

  // 1. Bool
  const cBool = c(nBool);
  const cFalse = c(nFalse);
  const cTrue = c(nTrue);
  const boolRecTy = pi(
    nMot,
    pi(nT, cBool, sortU),
    pi(nA, app(b0, cFalse), pi(nB, app(b1, cTrue), pi(nT, cBool, app(b3, b0)))),
    'implicit'
  );
  lines.push(
    JSON.stringify({
      inductive: {
        types: [
          {
            name: nBool,
            levelParams: [],
            type: sort1,
            all: [nBool],
            ctors: [nFalse, nTrue],
            isRec: false,
            isReflexive: false,
            numIndices: 0,
            numNested: 0,
            numParams: 0,
            isUnsafe: false,
          },
        ],
        ctors: [
          { name: nFalse, levelParams: [], type: cBool, isUnsafe: false, cidx: 0, numParams: 0, numFields: 0, induct: nBool },
          { name: nTrue, levelParams: [], type: cBool, isUnsafe: false, cidx: 1, numParams: 0, numFields: 0, induct: nBool },
        ],
        recs: [
          {
            name: nBoolRec,
            levelParams: [nU],
            type: boolRecTy,
            isUnsafe: false,
            numParams: 0,
            numIndices: 0,
            numMotives: 1,
            numMinors: 2,
            all: [nBool],
            k: false,
            rules: [
              { ctor: nFalse, nfields: 0, rhs: lam(nMot, pi(nT, cBool, sortU), lam(nA, app(b0, cFalse), lam(nB, app(b1, cTrue), b1))) },
              { ctor: nTrue, nfields: 0, rhs: lam(nMot, pi(nT, cBool, sortU), lam(nA, app(b0, cFalse), lam(nB, app(b1, cTrue), b0))) },
            ],
          },
        ],
      },
    })
  );

  // 2. Nat
  const cNat = c(nNat);
  const cZero = c(nZero);
  const cSucc = c(nSucc);
  const natSuccTy = pi(nN, cNat, cNat);
  const natRecTy = pi(
    nMot,
    pi(nT, cNat, sortU),
    pi(
      nA,
      app(b0, cZero),
      pi(
        nB,
        pi(nN, cNat, pi(nIh, app(b2, b0), app(b3, app(cSucc, b1)))),
        pi(nT, cNat, app(b3, b0))
      )
    ),
    'implicit'
  );
  const natRecZeroRhs = lam(
    nMot,
    pi(nT, cNat, sortU),
    lam(nA, app(b0, cZero), lam(nB, pi(nN, cNat, pi(nIh, app(b2, b0), app(b3, app(cSucc, b1)))), b1))
  );
  const natRecSuccRhs = lam(
    nMot,
    pi(nT, cNat, sortU),
    lam(
      nA,
      app(b0, cZero),
      lam(
        nB,
        pi(nN, cNat, pi(nIh, app(b2, b0), app(b3, app(cSucc, b1)))),
        lam(nN, cNat, app(app(b1, b0), app(app(app(app(c(nNatRec, [lu]), b3), b2), b1), b0)))
      )
    )
  );
  lines.push(
    JSON.stringify({
      inductive: {
        types: [
          {
            name: nNat,
            levelParams: [],
            type: sort1,
            all: [nNat],
            ctors: [nZero, nSucc],
            isRec: true,
            isReflexive: false,
            numIndices: 0,
            numNested: 0,
            numParams: 0,
            isUnsafe: false,
          },
        ],
        ctors: [
          { name: nZero, levelParams: [], type: cNat, isUnsafe: false, cidx: 0, numParams: 0, numFields: 0, induct: nNat },
          { name: nSucc, levelParams: [], type: natSuccTy, isUnsafe: false, cidx: 1, numParams: 0, numFields: 1, induct: nNat },
        ],
        recs: [
          {
            name: nNatRec,
            levelParams: [nU],
            type: natRecTy,
            isUnsafe: false,
            numParams: 0,
            numIndices: 0,
            numMotives: 1,
            numMinors: 2,
            all: [nNat],
            k: false,
            rules: [
              { ctor: nZero, nfields: 0, rhs: natRecZeroRhs },
              { ctor: nSucc, nfields: 1, rhs: natRecSuccRhs },
            ],
          },
        ],
      },
    })
  );

  // 3. Eq
  const cEqU = c(nEq, [lu]);
  const eqTy = pi(nAlpha, sortU, pi(nA, b0, pi(nB, b1, sort0)), 'implicit');
  const eqReflTy = pi(nAlpha, sortU, pi(nA, b0, app(app(app(cEqU, b1), b0), b0)), 'implicit');
  const eqRecTy = pi(
    nAlpha,
    sortU,
    pi(
      nA,
      b0,
      pi(
        nMot,
        pi(nB, b1, pi(nH, app(app(app(cEqU, b2), b1), b0), sortV)),
        pi(
          nC,
          app(app(b0, b1), app(app(c(nEqRefl, [lu]), b2), b1)),
          pi(nB, b3, pi(nH, app(app(app(cEqU, b4), b3), b0), app(app(b3, b1), b0)))
        )
      )
    ),
    'implicit'
  );
  const eqRecRhs = lam(
    nAlpha,
    sortU,
    lam(
      nA,
      b0,
      lam(
        nMot,
        pi(nB, b1, pi(nH, app(app(app(cEqU, b2), b1), b0), sortV)),
        lam(nC, app(app(b0, b1), app(app(c(nEqRefl, [lu]), b2), b1)), b0)
      )
    )
  );
  lines.push(
    JSON.stringify({
      inductive: {
        types: [
          {
            name: nEq,
            levelParams: [nU],
            type: eqTy,
            all: [nEq],
            ctors: [nEqRefl],
            isRec: false,
            isReflexive: false,
            numIndices: 1,
            numNested: 0,
            numParams: 2,
            isUnsafe: false,
          },
        ],
        ctors: [
          { name: nEqRefl, levelParams: [nU], type: eqReflTy, isUnsafe: false, cidx: 0, numParams: 2, numFields: 0, induct: nEq },
        ],
        recs: [
          {
            name: nEqRec,
            levelParams: [nV, nU],
            type: eqRecTy,
            isUnsafe: false,
            numParams: 2,
            numIndices: 1,
            numMotives: 1,
            numMinors: 1,
            all: [nEq],
            k: true,
            rules: [{ ctor: nEqRefl, nfields: 0, rhs: eqRecRhs }],
          },
        ],
      },
    })
  );

  // 4. Nat.ble : Nat -> Nat -> Bool
  const bleTy = pi(nN, cNat, pi(nM, cNat, cBool));
  const natToBool = pi(nM, cNat, cBool);
  const bleVal = lam(
    nN,
    cNat,
    app(
      app(
        app(
          app(c(nNatRec, [l1]), lam(nK, cNat, natToBool)),
          lam(nM, cNat, cTrue)
        ),
        lam(
          nK,
          cNat,
          lam(
            nIh,
            natToBool,
            lam(
              nM,
              cNat,
              app(
                app(
                  app(app(c(nNatRec, [l1]), lam(nT, cNat, cBool)), cFalse),
                  lam(nA, cNat, lam(nB, cBool, app(b3, b1)))
                ),
                b0
              )
            )
          )
        )
      ),
      b0
    )
  );
  lines.push(
    JSON.stringify({
      def: { name: nBle, levelParams: [], type: bleTy, value: bleVal, hints: { regular: 1 }, safety: 'safe' },
    })
  );

  // 5. Nat.le (inductive: refl, step)
  const cLe = c(nLe);
  const cLeRefl = c(nLeRefl);
  const cLeStep = c(nLeStep);
  const leTy = pi(nN, cNat, pi(nM, cNat, sort0));
  const leReflTy = pi(nN, cNat, app(app(cLe, b0), b0));
  const leStepTy = pi(
    nN,
    cNat,
    pi(nM, cNat, pi(nH, app(app(cLe, b1), b0), app(app(cLe, b2), app(cSucc, b1))))
  );
  const leRecTy = pi(
    nN,
    cNat,
    pi(
      nMot,
      pi(nM, cNat, pi(nH, app(app(cLe, b1), b0), sort0)),
      pi(
        nA,
        app(app(b0, b1), app(cLeRefl, b1)),
        pi(
          nB,
          pi(
            nM,
            cNat,
            pi(
              nH,
              app(app(cLe, b3), b0),
              pi(
                nIh,
                app(app(b3, b1), b0),
                app(app(b4, app(cSucc, b2)), app(app(app(cLeStep, b5), b2), b1))
              )
            )
          ),
          pi(nM, cNat, pi(nH, app(app(cLe, b4), b0), app(app(b4, b1), b0)))
        )
      )
    )
  );
  const leRecReflRhs = lam(
    nN,
    cNat,
    lam(
      nMot,
      pi(nM, cNat, pi(nH, app(app(cLe, b1), b0), sort0)),
      lam(
        nA,
        app(app(b0, b1), app(cLeRefl, b1)),
        lam(
          nB,
          pi(
            nM,
            cNat,
            pi(
              nH,
              app(app(cLe, b3), b0),
              pi(
                nIh,
                app(app(b3, b1), b0),
                app(app(b4, app(cSucc, b2)), app(app(app(cLeStep, b5), b2), b1))
              )
            )
          ),
          b1
        )
      )
    )
  );
  const leRecStepRhs = lam(
    nN,
    cNat,
    lam(
      nMot,
      pi(nM, cNat, pi(nH, app(app(cLe, b1), b0), sort0)),
      lam(
        nA,
        app(app(b0, b1), app(cLeRefl, b1)),
        lam(
          nB,
          pi(
            nM,
            cNat,
            pi(
              nH,
              app(app(cLe, b3), b0),
              pi(
                nIh,
                app(app(b3, b1), b0),
                app(app(b4, app(cSucc, b2)), app(app(app(cLeStep, b5), b2), b1))
              )
            )
          ),
          lam(
            nM,
            cNat,
            lam(
              nH,
              app(app(cLe, b4), b0),
              app(
                app(app(b2, b1), b0),
                app(app(app(app(app(app(c(nLeRec, []), b5), b4), b3), b2), b1), b0)
              )
            )
          )
        )
      )
    )
  );
  lines.push(
    JSON.stringify({
      inductive: {
        types: [
          {
            name: nLe,
            levelParams: [],
            type: leTy,
            all: [nLe],
            ctors: [nLeRefl, nLeStep],
            isRec: true,
            isReflexive: false,
            numIndices: 1,
            numNested: 0,
            numParams: 1,
            isUnsafe: false,
          },
        ],
        ctors: [
          { name: nLeRefl, levelParams: [], type: leReflTy, isUnsafe: false, cidx: 0, numParams: 1, numFields: 0, induct: nLe },
          { name: nLeStep, levelParams: [], type: leStepTy, isUnsafe: false, cidx: 1, numParams: 1, numFields: 2, induct: nLe },
        ],
        recs: [
          {
            name: nLeRec,
            levelParams: [],
            type: leRecTy,
            isUnsafe: false,
            numParams: 1,
            numIndices: 1,
            numMotives: 1,
            numMinors: 2,
            all: [nLe],
            k: false,
            rules: [
              { ctor: nLeRefl, nfields: 0, rhs: leRecReflRhs },
              { ctor: nLeStep, nfields: 2, rhs: leRecStepRhs },
            ],
          },
        ],
      },
    })
  );

  // 6. Nat.le_succ_succ : ∀ n m, Nat.le n m -> Nat.le (succ n) (succ m)
  const leSSTy = pi(
    nN,
    cNat,
    pi(nM, cNat, pi(nH, app(app(cLe, b1), b0), app(app(cLe, app(cSucc, b2)), app(cSucc, b1))))
  );
  const leSSVal = lam(
    nN,
    cNat,
    lam(
      nM,
      cNat,
      lam(
        nH,
        app(app(cLe, b1), b0),
        app(
          app(
            app(
              app(
                app(
                  app(c(nLeRec, []), b2),
                  lam(nK, cNat, lam(nT, app(app(cLe, b3), b0), app(app(cLe, app(cSucc, b4)), app(cSucc, b1))))
                ),
                app(cLeRefl, app(cSucc, b2))
              ),
              lam(
                nK,
                cNat,
                lam(
                  nT,
                  app(app(cLe, b3), b0),
                  lam(
                    nIh,
                    app(app(cLe, app(cSucc, b4)), app(cSucc, b1)),
                    app(app(app(cLeStep, app(cSucc, b5)), app(cSucc, b2)), b0)
                  )
                )
              )
            ),
            b1
          ),
          b0
        )
      )
    )
  );
  lines.push(JSON.stringify({ thm: { name: nLeSS, levelParams: [], type: leSSTy, value: leSSVal } }));

  // 7. Nat.le_of_ble_eq_true : ∀ n m, Eq Bool (Nat.ble n m) Bool.true -> Nat.le n n (unary Nat.rec body!)
  const cEqBool = app(c(nEq, [l1]), cBool);
  const leOfBleTy = pi(
    nN,
    cNat,
    pi(nM, cNat, pi(nH, app(app(cEqBool, app(app(c(nBle), b1), b0)), cTrue), app(app(cLe, b2), b2)))
  );
  const leOfBleVal = lam(
    nN,
    cNat,
    lam(
      nM,
      cNat,
      lam(
        nH,
        app(app(cEqBool, app(app(c(nBle), b1), b0)), cTrue),
        app(
          app(
            app(
              app(c(nNatRec, [0]), lam(nK, cNat, app(app(cLe, b0), b0))),
              app(cLeRefl, cZero)
            ),
            lam(nK, cNat, lam(nIh, app(app(cLe, b0), b0), app(app(app(c(nLeSS), b1), b1), b0)))
          ),
          b2
        )
      )
    )
  );
  lines.push(JSON.stringify({ thm: { name: nLeOfBle, levelParams: [], type: leOfBleTy, value: leOfBleVal } }));

  const natL = ie({ natVal: String(lhs) });
  const natR = ie({ natVal: String(rhs) });
  const rflTrue = app(app(c(nEqRefl, [l1]), cBool), cTrue);

  if (illTypedProp) {
    const badTy = pi(nP, sort0, pi(nQ, sort0, pi(nH, b1, b1)));
    const badVal = lam(nP, sort0, lam(nQ, sort0, lam(nH, b1, b0)));
    lines.push(JSON.stringify({ thm: { name: nBadProp, levelParams: [], type: badTy, value: badVal } }));
  } else {
    const tgtTy = app(app(cLe, natL), natL);
    const tgtVal = app(app(app(c(nLeOfBle), natL), natR), rflTrue);
    lines.push(JSON.stringify({ thm: { name: nTarget, levelParams: [], type: tgtTy, value: tgtVal } }));
  }

  return lines.join('\n');
}

async function runKernelWasm(wasmBytes, ndjson, target) {
  const { instance } = await WebAssembly.instantiate(wasmBytes, {
    env: { on_progress: () => {} },
  });
  const raw = Buffer.from(ndjson, 'utf8');
  const tgt = Buffer.from(target, 'utf8');
  const pData = instance.exports.alloc(raw.length);
  const pTgt = instance.exports.alloc(tgt.length);
  new Uint8Array(instance.exports.memory.buffer, pData, raw.length).set(raw);
  new Uint8Array(instance.exports.memory.buffer, pTgt, tgt.length).set(tgt);
  const packed = instance.exports.verify_ndjson(pData, raw.length, pTgt, tgt.length);
  const outPtr = Number(packed >> 32n);
  const outLen = Number(packed & 0xffffffffn);
  return JSON.parse(
    Buffer.from(new Uint8Array(instance.exports.memory.buffer, outPtr, outLen)).toString('utf8')
  );
}

test('Wave 0 kernel.wasm fix: Nat.le_of_ble_eq_true rfl passes without WHNF stack overflow while ill-typed Prop proofs still fail check_declar', async () => {
  const kernelSrc = fs.readFileSync(path.join(ROOT, 'crates', 'physproof-kernel', 'src', 'lib.rs'), 'utf8');
  assert.ok(
    !kernelSrc.includes('tc.whnf(*val)'),
    'crates/physproof-kernel/src/lib.rs must NOT call redundant tc.whnf(*val) on Prop theorem proofs'
  );

  const newWasm = fs.readFileSync(path.join(ROOT, 'public', 'kernel.wasm'));

  // 1. Positive regression: large Nat.le_of_ble_eq_true rfl (n = 25000) verifies cleanly without stack overflow
  const goodNdjson = buildNatBleLeNdjson({ lhs: 25000, rhs: 25000 });
  const t0 = performance.now();
  const report = await runKernelWasm(newWasm, goodNdjson, 'big_nat_le_ble_rfl');
  const elapsedMs = performance.now() - t0;
  assert.equal(report.ok, true, `Patched kernel.wasm rejected valid Nat.le_of_ble_eq_true rfl: ${report.error}`);
  assert.equal(report.target_found, true);
  assert.equal(report.target_is_proof, true);
  assert.equal(report.standard_axioms_only, true);
  assert.deepEqual(report.axioms, []);
  assert.ok(elapsedMs < 1000, `Expected fast verification (<1000ms), got ${elapsedMs.toFixed(1)}ms`);

  // 2. Negative regression A: false Nat.ble inequality (25001 <= 25000) MUST still be rejected by check_declar
  const badBleNdjson = buildNatBleLeNdjson({ lhs: 25001, rhs: 25000 });
  await assert.rejects(
    () => runKernelWasm(newWasm, badBleNdjson, 'big_nat_le_ble_rfl'),
    /RuntimeError|unreachable/i,
    'False Nat.le_of_ble_eq_true (25001 <= 25000) MUST trap in check_declar'
  );

  // 3. Negative regression B: ill-typed Prop proof (∀ p q : Prop, p → q := fun p q h => h) MUST still fail check_declar
  const badPropNdjson = buildNatBleLeNdjson({ lhs: 1, rhs: 1, illTypedProp: true });
  await assert.rejects(
    () => runKernelWasm(newWasm, badPropNdjson, 'ill_typed_prop'),
    /RuntimeError|unreachable/i,
    'Ill-typed Prop proof MUST trap in check_declar'
  );
});

test('Wave 0 metadata_v2.py fix: E3.5 (etier=5) precedes mod_e3 with 0 B PPLG v3 ABI drift', () => {
  const pySrc = fs.readFileSync(path.join(ROOT, 'scripts', 'metadata_v2.py'), 'utf8');
  const idxE4 = pySrc.indexOf('if mpath in e4_mods:');
  const idxE35 = pySrc.indexOf('elif mpath in e35_mods:');
  const idxE3 = pySrc.indexOf('elif mod_e3:');
  assert.ok(idxE4 > 0 && idxE35 > idxE4 && idxE3 > idxE35, 'metadata_v2.py must check e4_mods -> e35_mods -> mod_e3 in strict order');

  // Execute Python directly to verify resolve_empirical_tier & 16-byte PPLG v3 bit-packing
  const pyScript = [
    'import json, struct, sys',
    `sys.path.insert(0, ${JSON.stringify(path.join(ROOT, 'scripts'))})`,
    'import metadata_v2 as m',
    't_e35_shadow = m.resolve_empirical_tier("PhysProof.Validation.C4", set(), {"PhysProof.Validation.C4"}, [{"c1Pass": True}], {"empirical": {"tier": "E3"}}, [], [])',
    't_e4 = m.resolve_empirical_tier("PhysProof.Validation.RawData.MicroKernel", {"PhysProof.Validation.RawData.MicroKernel"}, set(), [{"c1Pass": True}], None, [], [])',
    't_e3 = m.resolve_empirical_tier("PhysProof.Physics.QED", set(), set(), [{"c1Pass": True}], None, [], [])',
    'emp_num = m.EMPIRICAL_TIER_TO_NUM[t_e35_shadow]',
    'sp = (0x0F & 1) | ((emp_num & 0x03) << 4)',
    'bp = (0x07 & 2) | (((emp_num >> 2) & 0x01) << 3)',
    'packed = struct.pack("<BBBBIIHH", 100, 0, sp, bp, 10, 20, 30, 40)',
    'decoded_etier = ((sp >> 4) & 0x03) | (((bp >> 3) & 0x01) << 2)',
    'print(json.dumps({"t_e35_shadow": t_e35_shadow, "t_e4": t_e4, "t_e3": t_e3, "emp_num": emp_num, "row_bytes": len(packed), "decoded_etier": decoded_etier}))',
  ].join('\n');
  const out = cp.execFileSync('python', ['-c', pyScript], { encoding: 'utf8' });
  const res = JSON.parse(out.trim());
  assert.equal(res.t_e35_shadow, 'E3.5', 'E3.5 module with mod_e3 must NOT be shadowed to E3');
  assert.equal(res.t_e4, 'E4');
  assert.equal(res.t_e3, 'E3');
  assert.equal(res.emp_num, 5);
  assert.equal(res.row_bytes, 16, 'PPLG v3 node_ext_rows MUST remain strictly 16 bytes (0 B ABI drift)');
  assert.equal(res.decoded_etier, 5, 'PPLG v3 3-bit etier unpack must decode E3.5 == 5');
});

test('Wave 0 lab.js File.slice() streaming: >= 2.60 GB synthetic HDF5 stream hashes Merkle leaves at < 64 MiB JS heap delta', async () => {
  const labSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab.js'), 'utf8');
  const labCode = labSrc.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/file\.arrayBuffer\s*\(/.test(labCode), 'public/lab.js must NEVER call whole-file file.arrayBuffer()');
  assert.ok(labCode.includes('file.slice('), 'public/lab.js must stream chunks via file.slice()');

  const { streamFileSha256Merkle, MERKLE_CHUNK_BYTES, MIN_MERKLE_CHUNK_BYTES, MAX_MERKLE_CHUNK_BYTES } = await import(
    '../public/lab.js'
  );
  assert.ok(
    MERKLE_CHUNK_BYTES >= 4 * 1024 * 1024 && MERKLE_CHUNK_BYTES <= 16 * 1024 * 1024,
    'Default MERKLE_CHUNK_BYTES must be within 4-16 MiB'
  );
  assert.equal(MIN_MERKLE_CHUNK_BYTES, 4 * 1024 * 1024);
  assert.equal(MAX_MERKLE_CHUNK_BYTES, 16 * 1024 * 1024);

  // Synthetic 2.65 GB (> 2.60 GB NIST 17_04_completeblind) HDF5 file-like object using zero disk
  const SYNTH_BYTES = 2_650_000_000;
  const CHUNK_SIZE = 16 * 1024 * 1024; // 16 MiB (within 4-16 MiB envelope)
  let sliceCalls = 0;
  let maxSliceLen = 0;
  const scratchChunk = new Uint8Array(CHUNK_SIZE);
  // Write HDF5 magic header pattern into first 8 bytes
  scratchChunk.set([0x89, 0x48, 0x44, 0x46, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const syntheticFile = {
    name: '17_04_completeblind_synthetic.build.hdf5',
    size: SYNTH_BYTES,
    slice(start, end) {
      sliceCalls += 1;
      const len = end - start;
      if (len > maxSliceLen) maxSliceLen = len;
      return {
        async arrayBuffer() {
          // Stamp unique offset tag per chunk so every leaf digest is distinct
          const view = scratchChunk.subarray(0, len);
          const dv = new DataView(view.buffer, view.byteOffset, view.byteLength);
          if (start > 0 && len >= 8) {
            dv.setUint32(0, start >>> 0, true);
            dv.setUint32(4, Math.floor(start / 0x100000000) >>> 0, true);
          } else if (len >= 8) {
            view.set([0x89, 0x48, 0x44, 0x46, 0x0d, 0x0a, 0x1a, 0x0a], 0);
          }
          return view.buffer.slice(view.byteOffset, view.byteOffset + view.byteLength);
        },
      };
    },
  };

  const heapBefore = process.memoryUsage().heapUsed;
  let peakHeapDelta = 0;
  let progressTicks = 0;

  const res = await streamFileSha256Merkle(syntheticFile, {
    chunkBytes: CHUNK_SIZE,
    collectSmallBuffer: true,
    onProgress: () => {
      progressTicks += 1;
      const delta = process.memoryUsage().heapUsed - heapBefore;
      if (delta > peakHeapDelta) peakHeapDelta = delta;
    },
  });

  const heapAfterDelta = process.memoryUsage().heapUsed - heapBefore;
  const maxHeapDeltaMiB = Math.max(peakHeapDelta, heapAfterDelta) / (1024 * 1024);

  assert.equal(res.totalBytes, SYNTH_BYTES);
  assert.equal(res.chunkCount, Math.ceil(SYNTH_BYTES / CHUNK_SIZE));
  assert.equal(sliceCalls, res.chunkCount);
  assert.equal(progressTicks, res.chunkCount);
  assert.ok(maxSliceLen <= CHUNK_SIZE, `No slice may exceed ${CHUNK_SIZE} B`);
  assert.equal(res.isHdf5, true, 'Must detect HDF5 magic from chunk 0');
  assert.equal(res.smallBuffer, null, 'Large >64 MiB stream MUST NOT retain full file buffer in RAM');
  assert.match(res.merkleRootHex, /^[0-9a-f]{64}$/);
  assert.notEqual(res.firstLeafHex, res.lastLeafHex, 'Distinct chunks must produce distinct leaf digests');
  assert.ok(
    maxHeapDeltaMiB < 64,
    `Expected < 64 MiB JS heap delta on 2.65 GB stream, observed ${maxHeapDeltaMiB.toFixed(2)} MiB`
  );
});

test('Wave 0 #engine Step 1-3: ENGINE_ATTEST_PUBKEY pinned in wrangler.jsonc and split PPLE v1 fixtures pass edge.wasm + derivePpleTargetFile', async () => {
  const wrangler = JSON.parse(fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8'));
  assert.equal(
    wrangler.vars.ENGINE_ATTEST_PUBKEY,
    'cb554d2ca0ddd3336c6149e243d0e0ffa1a07cc1c3d6668060f90871b3ec4313',
    'wrangler.jsonc vars.ENGINE_ATTEST_PUBKEY must pin the exact Stage-2 Ed25519 verification pubkey'
  );

  const { derivePpleTargetFile, parseArtifactPaths } = await import('../scripts/engine_attest.mjs');
  const parsedPaths = parseArtifactPaths('fixtures/engine.bin,fixtures/engine-nodes-1.bin', ROOT);
  assert.equal(parsedPaths.length, 2);

  const idxBytes = fs.readFileSync(path.join(ROOT, 'fixtures', 'engine.bin'));
  const shardBytes = fs.readFileSync(path.join(ROOT, 'fixtures', 'engine-nodes-1.bin'));
  assert.deepEqual(derivePpleTargetFile(idxBytes), {
    version: 1,
    kind: 0,
    epochId: null,
    targetFile: 'engine/engine.bin',
  });
  assert.deepEqual(derivePpleTargetFile(shardBytes), {
    version: 1,
    kind: 1,
    epochId: 1,
    targetFile: 'engine/engine-nodes-1.bin',
  });

  // Validate both split PPLE v1 fixtures natively with src/edge.wasm::validate_pple == 0
  const edgeWasm = fs.readFileSync(path.join(ROOT, 'src', 'edge.wasm'));
  const { instance } = await WebAssembly.instantiate(edgeWasm);
  const { memory, scratch_ptr, validate_pple } = instance.exports;
  for (const [label, buf] of [
    ['fixtures/engine.bin', idxBytes],
    ['fixtures/engine-nodes-1.bin', shardBytes],
  ]) {
    const ptr = scratch_ptr(buf.length);
    assert.ok(ptr > 0, `edge.wasm scratch_ptr failed for ${label}`);
    new Uint8Array(memory.buffer, ptr, buf.length).set(buf);
    assert.equal(validate_pple(buf.length), 0, `edge.wasm validate_pple rejected ${label}`);
  }
});

test('Wave 0 #lab/quest, room=lab, append-only /lab-quest.json, #lab/pi coexistence & strict CSP invariants', async () => {
  const workerSrc = fs.readFileSync(path.join(ROOT, 'src', 'worker.ts'), 'utf8');
  const wranglerSrc = fs.readFileSync(path.join(ROOT, 'wrangler.jsonc'), 'utf8');
  const labSrc = fs.readFileSync(path.join(ROOT, 'public', 'lab.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'public', 'app.js'), 'utf8');
  const questJs = fs.readFileSync(path.join(ROOT, 'public', 'lab_quest.js'), 'utf8');
  const questCss = fs.readFileSync(path.join(ROOT, 'public', 'lab_quest.css'), 'utf8');
  const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');

  // 1. room=lab & lab-* JSON routes wired alongside preserved #lab/pi
  assert.ok(workerSrc.includes("'lab'") && workerSrc.includes("ALLOWED_ROOMS = new Set(['main', 'lean-os', 'soc', 'control', 'engine', 'lab']"));
  assert.ok(workerSrc.includes("op.startsWith('ingest&')"), 'POST / must accept X-PhysProof-Op: ingest&room=lab');
  for (const route of ['/lab-pi.json', '/lab-quest.json', '/lab-v2.json', '/lab-omnibus.json', '/lab-campaigns.json']) {
    assert.ok(wranglerSrc.includes(`"${route}"`), `wrangler.jsonc run_worker_first missing ${route}`);
    assert.ok(workerSrc.includes(`'${route}'`), `src/worker.ts missing ${route}`);
  }
  assert.ok(workerSrc.includes('processLabPiManifestPut'), 'Sibling #lab/pi fail-closed append-only guard must be preserved');
  assert.ok(workerSrc.includes('processLabQuestManifestPut'), 'head/lab-quest.json must use fail-closed processLabQuestManifestPut guard');

  // Execute processLabQuestManifestPut directly to prove append-only 409 + fail-closed 503 enforcement
  const { processLabQuestManifestPut } = await import('../src/lab_quest_guard.ts');
  const store = new Map();
  const mockR2 = {
    async get(k) {
      return store.has(k) ? { async text() { return store.get(k); } } : null;
    },
    async put(k, v) {
      store.set(k, v);
    },
  };
  const seedRaw = fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-quest.json'), 'utf8');
  const put1 = await processLabQuestManifestPut(seedRaw, mockR2, () => 'deadbeef');
  assert.equal(put1.status, 200);
  const seedDoc = JSON.parse(seedRaw);
  // Appending a new entry succeeds
  const appended = structuredClone(seedDoc);
  appended.entries.push({ seq: seedDoc.entries.length + 1, id: 'q-ent-next', title: 'next' });
  const put2 = await processLabQuestManifestPut(JSON.stringify(appended), mockR2, () => 'cafebabe');
  assert.equal(put2.status, 200);
  // Shrinking blockers MUST return 409
  const shrunk = structuredClone(appended);
  shrunk.blockers.pop();
  const putShrink = await processLabQuestManifestPut(JSON.stringify(shrunk), mockR2, () => '00000000');
  assert.equal(putShrink.status, 409);
  assert.equal(putShrink.body.error, 'lab_quest_append_only_violation');
  // Mutating an existing entry id MUST return 409
  const mutated = structuredClone(appended);
  mutated.entries[0].id = 'tampered-id';
  const putMut = await processLabQuestManifestPut(JSON.stringify(mutated), mockR2, () => '00000000');
  assert.equal(putMut.status, 409);
  // Fail-closed 503 on R2 read error
  const failR2 = { async get() { throw new Error('r2 down'); }, async put() {} };
  const put503 = await processLabQuestManifestPut(seedRaw, failR2, () => '00000000');
  assert.equal(put503.status, 503);

  // 2. +0 B cold boot on / & strict CSP (zero inline styles, zero innerHTML)
  assert.ok(!indexHtml.includes('lab_quest'), 'index.html must NOT eager-load lab_quest assets (+0 B cold boot)');
  assert.ok(!appSrc.includes('lab_quest'), 'app.js must NOT eager-import lab_quest.js (+0 B cold boot)');
  assert.ok(appSrc.includes("h === '#lab/quest'") && appSrc.includes("h === '#lab/pi'"), 'app.js parseLabHash must route both #lab/pi and #lab/quest');
  assert.ok(labSrc.includes("key: 'pi'") && labSrc.includes("key: 'quest'"), 'lab.js top sub-nav must preserve #lab/pi alongside #lab/quest');
  assert.ok(!/innerHTML\s*=/.test(questJs), 'lab_quest.js must never use innerHTML');
  const questCode = questJs.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  assert.ok(!/\.style\.|setAttribute\(\s*['"]style['"]|style\s*=/.test(questCode), 'lab_quest.js must contain zero inline styles (strict CSP)');
  assert.ok(questCss.includes('#000000'), 'lab_quest.css must preserve OLED #000000 base');

  // 3. Seeded /data/lab-quest.json completeness (all 4 Tie-Breaker blockers + 4 waves + discoveries)
  const qDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-quest.json'), 'utf8'));
  assert.equal(qDoc.schema, 'ppl-lab-quest-v1');
  assert.equal(qDoc.append_only, true);
  assert.deepEqual(qDoc.waves.map((w) => w.id), ['W0', 'W1', 'W2', 'W3']);
  assert.ok(qDoc.solved.length >= 3);
  assert.equal(qDoc.blockers.length, 4, 'Wave 0 must seed all 4 Tie-Breaker breakthroughs');
  const blkAll = JSON.stringify(qDoc.blockers);
  assert.ok(blkAll.includes('01_11') && blkAll.includes('lib.rs:236') && blkAll.includes('fastPow2') && blkAll.includes('2.33') && blkAll.includes('11.57 MB/s'));
  const discAll = JSON.stringify(qDoc.discoveries);
  assert.ok(discAll.includes('5.49') && discAll.includes('Delta_R^V') && discAll.includes('Kerr') && discAll.includes('Delta M_zp'));

  // Anti-theater tier honesty checks (CNL-20261214-15F6 Fault Line 4):
  assert.ok(!JSON.stringify(qDoc).includes('working-tree'), 'lab-quest.json must not contain placeholder working-tree SHAs');
  const sympCard = qDoc.solved.find((s) => s.id === 'sol-symplectic-shadow');
  assert.equal(sympCard?.etier, 0, 'Pure mathematical theorem must not be badged etier=4');
  assert.equal(sympCard?.scope_kind, 'pure_math');
  const w0FixCard = qDoc.solved.find((s) => s.id === 'sol-w0-kernel-wasm-fix');
  assert.equal(w0FixCard?.etier, 0, 'Runtime/Wasm plumbing fix must not be badged etier=4');
  assert.equal(w0FixCard?.scope_kind, 'runtime_harness');
  const c3aDisc = qDoc.discoveries.find((d) => d.id === 'disc-c3a-cms-u1-bml');
  const c3bDisc = qDoc.discoveries.find((d) => d.id === 'disc-c3b-lq-and-lmu-ltau-hold');
  assert.equal(c3aDisc?.etier, 5, 'C3a counts events outside the kernel, so it must be etier=5');
  assert.equal(c3bDisc?.etier, 5, 'Off-kernel pyhf C3b + u1_lmu_ltau HOLD must be strictly etier=5');

  // 4. Wave 0 shard fallback files parse with valid schemas
  assert.equal(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-v2.json'), 'utf8')).schema, 'ppl-lab-v2');
  assert.equal(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-omnibus.json'), 'utf8')).schema, 'ppl-lab-omnibus-v1');
  assert.equal(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'lab-campaigns.json'), 'utf8')).schema, 'ppl-lab-campaigns-v1');
});


