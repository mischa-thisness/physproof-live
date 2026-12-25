// Pure Landauer bit-erasure thermodynamics helper shared by #lab (lab.js)
// and the lazy Exhibits pop-up (exhibits_ui.js). Zero DOM or cold-boot footprint.

export const LANDAUER_KB = 1.380649e-23;
export const LANDAUER_LN2 = Math.LN2;
export const LANDAUER_EV_J = 1.602176634e-19;
export const LANDAUER_SKY130_J_PER_BIT = 5e-17;

export const LANDAUER_DEFAULTS = Object.freeze({
  tempMinK: 4,
  tempMaxK: 400,
  tempDefaultK: 300,
  labMeasurement: 'Measured 0.71 ± 0.03 kT for full erasure, extrapolated to slow cycles (Jun 2014, Table I); the limit is kT ln 2 = 0.693 kT',
});

export function computeLandauerHeat(bits, tempK) {
  const N = Math.max(0, Number(bits) || 0);
  const T = Math.max(0, Number(tempK) || 0);
  const perBitJ = LANDAUER_KB * T * LANDAUER_LN2;
  const perBitZj = perBitJ * 1e21;
  const totalJ = N * perBitJ;
  const totalZj = totalJ * 1e21;
  const totalAj = totalJ * 1e18;
  const totalEv = totalJ / LANDAUER_EV_J;
  const cmosJ = N * LANDAUER_SKY130_J_PER_BIT;
  const cmosFj = cmosJ * 1e15;
  const cmosRatio = perBitJ > 0 ? Math.round(LANDAUER_SKY130_J_PER_BIT / perBitJ) : 0;
  return {
    bits: N,
    tempK: T,
    perBitJ,
    perBitZj,
    totalJ,
    totalZj,
    totalAj,
    totalEv,
    cmosJ,
    cmosFj,
    cmosRatio,
  };
}
