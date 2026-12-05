import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

test('physproof_streamd scrubber strips home paths, tokens, emails, IPs, and blocks non-PLANNER records', () => {
  const py = `
import json, sys
sys.path.insert(0, r'${path.join(ROOT, 'scripts')}')
import physproof_streamd as s

dirty = ("Read C:" + "\\\\Use" + "rs\\\\Alice\\\\secret.lean and /Use" + "rs/bob/key with ghp" + "_1234567890abcdef123456 at 100.100.42.9 mail foo@example.com")
clean = s.scrub_text(dirty, ["SecretWord"])
assert "Alice" not in clean and "bob" not in clean
assert "ghp_" not in clean and "100.100.42.9" not in clean and "foo@example.com" not in clean

# Allowlist must reject SYSTEM_MESSAGE and USER_INPUT
assert s.parse_transcript_line(json.dumps({"type": "SYSTEM_MESSAGE", "thinking": "secret"}), []) == []
assert s.parse_transcript_line(json.dumps({"type": "USER_INPUT", "content": "private"}), []) == []

# Allowlist accepts PLANNER_RESPONSE thinking + detects Lean module
evs = s.parse_transcript_line(json.dumps({
    "type": "PLANNER_RESPONSE",
    "model": "Gemini",
    "thinking": "Checking PhysProof.Physics.Classical.Hamiltonian with bv_decide"
}), [])
assert len(evs) == 1
assert evs[0]["kind"] == "thinking"
assert evs[0]["module"] == "PhysProof.Physics.Classical.Hamiltonian"
print("SCRUBBER_OK")
`;
  const out = execFileSync('python', ['-c', py], { encoding: 'utf8' });
  assert.match(out, /SCRUBBER_OK/);
});
