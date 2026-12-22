import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

test('U1 review: virtualized sessions table preserves scrollTop at bottom (including thead) and clamps to new end, never jumping to 0', async () => {
  const telSrc = fs.readFileSync(path.join(ROOT, 'public', 'telemetry_ui.js'), 'utf8');
  assert.ok(
    !telSrc.includes('if (sessionsWrapEl.scrollTop > maxTop) sessionsWrapEl.scrollTop = 0'),
    'telemetry_ui.js must not reset sessionsWrapEl.scrollTop to 0 when past maxTop'
  );

  const mod = await import('../public/telemetry_ui.js');
  assert.equal(typeof mod.clampSessionsScrollTop, 'function', 'telemetry_ui.js must export clampSessionsScrollTop');

  // Reader scrolled to very bottom of 1,214 sessions (28px rows + 24px thead, 320px viewport)
  const rowH = 28;
  const theadH = 24;
  const viewH = 320;
  const bottomTop = theadH + 1214 * rowH - viewH; // 33696
  assert.equal(
    mod.clampSessionsScrollTop(bottomTop, 1214, rowH, theadH, viewH),
    bottomTop,
    'Re-render at the bottom must preserve scrollTop instead of jumping to 0'
  );

  // Live update adds a new session: reader position stays exact
  assert.equal(
    mod.clampSessionsScrollTop(bottomTop, 1215, rowH, theadH, viewH),
    bottomTop,
    'Adding a live session must preserve reader scrollTop'
  );

  // List genuinely shrinks (e.g. switching ALL -> HUMAN with 100 rows): clamp to new end, NOT 0
  const newEnd = theadH + 100 * rowH - viewH; // 2504
  assert.equal(
    mod.clampSessionsScrollTop(bottomTop, 100, rowH, theadH, viewH),
    newEnd,
    'Shrinking list must clamp scrollTop to new end, not 0'
  );

  // Tiny list shorter than viewport clamps cleanly to 0
  assert.equal(mod.clampSessionsScrollTop(500, 3, rowH, theadH, viewH), 0);
});

test('U1 review: SESS_ROW_H constant agrees with locked CSS row height & unused tel.show_all_sessions tooltip removed', () => {
  const telSrc = fs.readFileSync(path.join(ROOT, 'public', 'telemetry_ui.js'), 'utf8');
  const vizCss = fs.readFileSync(path.join(ROOT, 'public', 'telemetry_viz.css'), 'utf8');
  const catalogRs = fs.readFileSync(path.join(ROOT, 'crates', 'physproof-tips', 'src', 'catalog.rs'), 'utf8');

  const mJs = telSrc.match(/const SESS_ROW_H\s*=\s*(\d+)/);
  const mCss = vizCss.match(/#sessions-body tr:not\(\.tel-sess-spacer\)\{height:(\d+)px\}/);
  assert.ok(mJs && mCss, 'Both SESS_ROW_H and #sessions-body tr CSS height must exist');
  assert.equal(mJs[1], mCss[1], `SESS_ROW_H (${mJs[1]}) must equal CSS row height (${mCss[1]}px)`);
  assert.ok(
    vizCss.includes('#sessions-body tr:not(.tel-sess-spacer) td{'),
    'telemetry_viz.css must lock td height/line-height so rendered rows match SESS_ROW_H at every viewport'
  );
  assert.ok(
    !catalogRs.includes('"tel.show_all_sessions"'),
    'Unused tel.show_all_sessions tooltip must be removed from crates/physproof-tips/src/catalog.rs'
  );
});
