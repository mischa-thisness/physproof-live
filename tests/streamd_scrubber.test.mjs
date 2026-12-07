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

dirty = ("Read C:" + "\\\\Use" + "rs\\\\Alice\\\\secret.lean and /Use" + "rs/bob/key with ghp" + "_1234567890abcdef123456 and ya29" + ".a0AfH6SMBxyz12345 at 100.100.42.9 and 172.28.0.12 mail foo@example.com")
clean = s.scrub_text(dirty, ["SecretWord"])
assert "Alice" not in clean and "bob" not in clean
assert "ghp_" not in clean and "ya29." not in clean and "100.100.42.9" not in clean and "172.28.0.12" not in clean and "foo@example.com" not in clean

nested = s.scrub_obj({"host": {"note": "172.28.0.12 alice@" + "example.org"}, "arr": ["10.0.0.5"]}, [])
assert "172.28.0.12" not in nested["host"]["note"] and "example.org" not in nested["host"]["note"] and "10.0.0.5" not in nested["arr"][0]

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

# PhysProof System (Wave 2 diamond + legacy LeanOS) module/file detection and multi-room URL routing
assert s.detect_module("Proving PhysProofOS.BootProof.superopt_equiv_baseline") == "PhysProofOS.BootProof.superopt_equiv_baseline"
assert s.detect_module("Checking PhysProofISA/Rv64Isa.lean") == "PhysProofISA.Rv64Isa"
assert s.detect_module("Building PhysProofSoC/RefinementProof.lean") == "PhysProofSoC.RefinementProof"
assert s.detect_module("Checking PhysProofSystem/BootVerification.lean") == "PhysProofSystem.BootVerification"
assert s.detect_module("Proving LeanOS.BootProof.superopt_equiv_baseline") == "LeanOS.BootProof.superopt_equiv_baseline"
assert s.detect_module("Checking LeanOS/Rv64Isa.lean") == "LeanOS.Rv64Isa"
assert s.detect_module("Updated firmware/src/lib.rs PMP mask") == "firmware/src/lib.rs"
assert s.build_room_endpoint("https://physproof.thisness.us/", "main") == "https://physproof.thisness.us/"
assert s.build_room_endpoint("https://physproof.thisness.us/", "lean-os") == "https://physproof.thisness.us/?room=lean-os"
print("SCRUBBER_OK")
`;
  const out = execFileSync('python', ['-c', py], { encoding: 'utf8' });
  assert.match(out, /SCRUBBER_OK/);
});
