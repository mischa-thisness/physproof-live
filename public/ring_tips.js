// Rollover texts for #lab/ring (kept in its own file so tips.wasm stays untouched).
// Each entry is [title, tag, technical, plain], consumed via lab_kit.js tip().

export const RING_TIPS = Object.freeze({
  bannerUnfinished: [
    'Unfinished live run',
    'LIVE STATUS',
    'All numbers on this page arrive from live [WATCH|ring|...] lines on the feed while computations are still underway. No pass mark is decided here.',
    'These numbers come from a computer run that is still going. Nothing here is a final answer yet.',
  ],
  bannerStanding: [
    'Run standing',
    'FEED STATE',
    'Derived strictly by watch_feed.js standing(run): RUNNING · UNFINISHED, NO SIGNAL FOR 10 MINUTES, RUN ENDED · NOT JUDGED HERE, RUN FAILED, or RUN STOPPED.',
    'Whether the machine is sending numbers now, has gone quiet for ten minutes, or has stopped. Even an ended run is not judged on this page.',
  ],
  bannerPlan: [
    'Fixed plan commit',
    'PRE-REGISTERED PLAN',
    'Git commit hash of the pre-registered RING plan in physproof-forge carrying the 27-merger rule, cut rule, priors, seeds, and fixed pass marks.',
    'The exact version of the plan written down before any closed merger box was opened.',
  ],
  bannerLink: [
    'Live feed connection',
    'WEBSOCKET + HISTORY',
    'Reads stored watch:ring history via /?log=live&room=lab&module=watch:ring and listens for new events on /?ch=live&room=lab.',
    'Shows whether this browser tab is currently connected to the live feed.',
  ],
  markR1: [
    'Pass mark R1: known results back',
    'FIXED MARK',
    'GW150914: chance that the area grew between 0.90 and 0.995 with the published start and tones. GW250114: post-peak mass and spin regions overlap the published 90% regions.',
    'Before trusting any new merger, our own program must get back the already published answers for GW150914 and GW250114.',
  ],
  markR2: [
    'Pass mark R2: planted signals held',
    'FIXED MARK',
    '300 planted signals in real detector noise drawn from the assumed prior: the 90% credible interval for g holds the true value in 255 to 285 of them (or 168 to 192 of 200 if shortened beforehand).',
    'When we hide fake mergers with known growth inside real noise, our 90% range must actually cover the true answer roughly 9 times out of 10.',
  ],
  markR3: [
    'Pass mark R3: no false growth',
    'FIXED MARK',
    '300 planted signals whose area does not grow (g = 0): at most 26 show growth at the 95% threshold.',
    'When we hide fake mergers that did not grow at all, our program must almost never claim that they grew.',
  ],
  markR4: [
    'Pass mark R4: planted mistakes caught',
    'FIXED MARK',
    'Four deliberate bugs (cut moved by 5 ms, one detector with flipped sign, event left inside the noise estimate, swapped delay between detectors) must each break R1 or R2.',
    'We deliberately break the analysis four different ways and check that our tests catch every one of those mistakes.',
  ],
  markR5: [
    'Pass mark R5: independent second program',
    'FIXED MARK',
    'A second implementation written by a worker who did not read the original code must agree on the 5 loudest mergers: middle of g within 1/4 of its interval width.',
    'A completely separate program written from scratch must get nearly the same answer on the five loudest mergers.',
  ],
  markE1: [
    'Pass mark E1: planted echoes found',
    'FIXED MARK',
    '200 planted echoes with strength r = 0.6 in the noise of the 3 loudest mergers: at least 180 must be detected.',
    'If we inject 200 strong fake echoes into real detector noise, our search must find at least 180 of them.',
  ],
  markE2: [
    'Pass mark E2: honest echo upper limits',
    'FIXED MARK',
    '300 planted echoes of random strength: the 95% upper limit holds the true strength in at least 274 of them (too few is a mistake; more is only cautious).',
    'When our program states how strong an echo could still be hiding, that ceiling must stay above the true strength in at least 274 of 300 tests.',
  ],
  markE3: [
    'Pass mark E3: pure noise calibration',
    'FIXED MARK',
    'At least 1,000 non-overlapping stretches of real detector noise per merger: between 30 and 70 of each 1,000 have p below 0.05.',
    'On plain detector noise with no black hole signal, a 5% alarm should go off roughly 50 times per 1,000 tries, not much more and not much less.',
  ],
  filterAll: [
    'Show all 27 mergers',
    'FILTER',
    'Displays the complete rule-fixed list of 27 GWOSC mergers ordered from quietest (SNR 20.0) to loudest (SNR 78.6).',
    'Show every merger on the fixed list, both closed boxes and opened ones.',
  ],
  filterOpen: [
    'Show opened boxes only',
    'FILTER',
    'Filters the list to mergers that have received area or growth rows in a watch:ring state line.',
    'Show only the mergers whose runs have already come in.',
  ],
  filterClosed: [
    'Show closed boxes only',
    'FILTER',
    'Filters the list to mergers whose boxes have not yet been opened in the live feed.',
    'Show only the mergers that are still waiting for their turn.',
  ],
  combAll: [
    'Combined growth: all mergers together',
    'COMBINED g',
    'Joint growth ratio g = (A_after - A_before) / (A_pred - A_before) with 90% interval across all opened mergers included in the combined set.',
    'What all opened mergers say when put together. Always compare this with the two checks beside it.',
  ],
  combNoLoud: [
    'Combined growth without GW250114',
    'SENSITIVITY CHECK',
    'Combined g with the loudest merger (GW250114, SNR 78.6) left out, to show whether one event drives the whole result.',
    'What the other mergers say on their own, without the single loudest merger.',
  ],
  combNoCal: [
    'Combined growth without GW250207',
    'CALIBRATION CHECK',
    'Combined g with GW250207 (Hanford calibration note) left out, per the pre-registered calibration rule.',
    'What the combined answer looks like when the merger with a detector calibration note is left out.',
  ],
  plantedChart: [
    'Planted signals against truth',
    'CALIBRATION CHECK (R2)',
    'Each horizontal segment plots [g_lo - truth, g_hi - truth] with center dot g_mid - truth against the vertical truth line at 0. Cyan segments cross 0; amber hollow segments miss 0.',
    'Each short line is a fake merger with a known growth. It should cross the dashed center line about 9 times out of 10.',
  ],
  noGrowthChart: [
    'Planted signals without growth (g = 0)',
    'FALSE-POSITIVE CHECK (R3)',
    'Each horizontal segment plots [g_lo, g_hi] for a planted signal constructed with zero area growth (g = 0). Amber marks intervals lying strictly above 0.',
    'Fake mergers whose area did not grow at all. Their ranges should sit across zero almost every time.',
  ],
  mistakesStrip: [
    'Four deliberate mistakes (R4)',
    'NEGATIVE CONTROLS',
    'Cut moved by 5 ms, one detector sign flipped, event left inside noise PSD, and inter-detector delay swapped. Each planted bug must fail R1 or R2 before boxes open.',
    'Four ways of breaking the pipeline on purpose so we know the checks can actually catch errors.',
  ],
  echoWave: [
    'Post-peak signal and 1-bit echo moment',
    'ECHO SEARCH',
    'Thinned post-peak strain trace (at most 64 points from series.echo_wave) with vertical dashed marker at num.echo_t_ms = 16 pi^2 / (4 ln 2 * kappa).',
    'The wave after the merger settles down, with a dashed line where a 1-bit echo would arrive.',
  ],
  echoNoise: [
    'Pure-noise spread vs merger statistic',
    'NOISE CALIBRATION (E3)',
    'Histogram of the echo search statistic across non-overlapping pure-noise stretches (series.echo_noise), with a vertical line at the merger value (num.echo_ev_stat).',
    'How big the echo score usually gets in plain detector noise, compared with the score measured for this merger.',
  ],
  echoDelay: [
    'Expected 1-bit echo delay',
    'ECHO TIMING',
    'Delay 2 pi / Delta = 16 pi^2 / (4 ln 2 * kappa) for a 1-bit horizon area step (4 ln 2 Planck areas), where kappa is surface gravity.',
    'How many milliseconds after the merger a 1-bit echo would show up.',
  ],
  echoP: [
    'Noise tail share (p)',
    'EMPIRICAL TAIL',
    'Fraction of pure-noise stretches scoring at least as high as the merger. Among 27 mergers, roughly one value below 0.05 is expected by chance alone.',
    'How often plain noise scores as high as this merger. One low value in 27 mergers can happen by chance.',
  ],
  echoR95: [
    'Strongest fitting echo (r95)',
    '95% UPPER LIMIT',
    'Strongest repeated-tone echo amplitude r still compatible with the post-peak data at 95% under the repeated-copy echo model.',
    'How strong an echo could still hide in the noise without standing out. A real echo might look different from a simple repeat.',
  ],
  echoGMin: [
    'Smallest line width',
    'LINE-WIDTH BOUND',
    'From r = exp(-pi Gamma / Delta), no echo stronger than r implies line width Gamma >= (Delta / pi) ln(1 / r) in the uniform-comb model.',
    'If the black hole has evenly spaced energy levels, their lines would have to be at least this blurred to hide the echo.',
  ],
  machineStanding: [
    'Overall machine standing',
    'WATCH STATUS',
    'Status of the newest active or ended watch:ring run via watch_feed.js standing(run). Never reports a pass mark as met.',
    'Whether a calculation for this page is running right now, quiet for ten minutes, or finished.',
  ],
  machineLink: [
    'Live feed link',
    'CONNECTION',
    'Transport status of followWatch("ring", ...): history fetch and WebSocket stream on room=lab.',
    'Whether your browser is linked to the live feed.',
  ],
  machineRuns: [
    'Runs seen on feed',
    'RUN COUNT',
    'Count of active and total distinct ring-* runs observed in the watch:ring history and live stream.',
    'How many calculation runs have reported to this page.',
  ],
  machineLast: [
    'Last received line',
    'TIMESTAMP',
    'UTC time and age of the newest [WATCH|ring|...] line received. Silent for over 10 minutes switches standing to NO SIGNAL FOR 10 MINUTES.',
    'When the newest number arrived from the machine.',
  ],
});

/** Per-merger rollover [title, tag, technical, plain]. */
export function mergerTip(merger, openData) {
  const notes = [];
  if (merger.oneDetector) notes.push('Observed in one detector only (no second witness).');
  if (merger.calNote) notes.push('Hanford calibration note: shown separately and also left out of the combined sum.');
  if (merger.lookedAtBefore) notes.push('Already analyzed by other teams and by us before, so this box is not truly closed.');
  if (merger.calCare) notes.push('Requires joint calibration treatment per the pre-registered plan.');
  if (merger.highMassSpin) notes.push('High mass and spin region where waveform models can differ.');

  const statusTech = openData
    ? `Box opened in live run. Area before=${openData.before ?? '--'}, after=${openData.after ?? '--'}, predicted=${openData.pred ?? '--'}; g=${openData.gMid ?? '--'} [${openData.gLo ?? '--'}, ${openData.gHi ?? '--'}]. Unfinished computed output.`
    : 'Closed box: no watch:ring area or growth row has arrived for this merger yet. Boxes open from quietest to loudest after calibration and freeze.';
  const statusPlain = openData
    ? `This box is open with live numbers from the running job (g = ${openData.gMid ?? '--'}). Still unfinished and not judged here.`
    : 'Still a closed box waiting for its turn in the quietest-to-loudest order.';

  const extra = notes.length ? ` ${notes.join(' ')}` : '';
  return [
    `#${merger.idx} ${merger.name} (SNR ${merger.snr.toFixed(1)})`,
    openData ? 'OPENED BOX · UNFINISHED' : 'CLOSED BOX',
    `GWOSC rule list #${merger.idx} of 27 (network SNR ${merger.snr.toFixed(1)}). ${statusTech}${extra}`,
    `Merger #${merger.idx} of 27 (signal strength ${merger.snr.toFixed(1)}). ${statusPlain}${extra}`,
  ];
}

/** Per-run rollover [title, tag, technical, plain]. */
export function runTip(run, statusText) {
  const last = run.last;
  const note = last.note ? ` Note: ${last.note}.` : '';
  return [
    run.run,
    statusText,
    `Run ${run.run} (plan ${run.plan}), part "${last.part}", progress ${last.done} / ${last.of}, seq n=${last.n}.${note}`,
    `Computer run ${run.run}, currently on "${last.part}" (${last.done} of ${last.of}). Numbers are computed and unfinished.`,
  ];
}
