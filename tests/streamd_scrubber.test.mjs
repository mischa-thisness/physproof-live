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

dirty = ("Read C:" + "\\\\Use" + "rs\\\\Alice\\\\secret.lean and /Use" + "rs/bob/key with ghp" + "_1234567890abcdef123456 and ya29" + ".a0AfH6SMBxyz12345 at 100" + ".100.42.9 and 172" + ".28.0.12 mail foo@example.com")
clean = s.scrub_text(dirty, ["SecretWord"])
assert "Alice" not in clean and "bob" not in clean
assert "ghp_" not in clean and "ya29." not in clean and ("100" + ".100.42.9") not in clean and ("172" + ".28.0.12") not in clean and "foo@example.com" not in clean

nested = s.scrub_obj({"host": {"note": "172" + ".28.0.12 alice@" + "example.org"}, "arr": ["10" + ".0.0.5"]}, [])
assert ("172" + ".28.0.12") not in nested["host"]["note"] and "example.org" not in nested["host"]["note"] and ("10" + ".0.0.5") not in nested["arr"][0]

# split_ingest_batches must enforce <= 256 KiB and <= 100 rows AND defer terminal build status to final batch
big_payload = {
    "session_id": "test-run",
    "active": True,
    "clear": True,
    "events": [{"kind": "lean", "text": "x" * 2200} for _ in range(135)],
    "build": {
        "run_id": "run-1",
        "status": "completed",
        "host": {"cpu_model": "Xeon"},
        "summary": {"elapsed_s": 12.5},
        "samples": [{"cpu_pct": 55.0, "ram_used_gb": 8.0, "ram_total_gb": 32.0} for _ in range(120)],
        "modules": [{"module": f"PhysProof.M{i}", "elapsed_ms": 10.0} for i in range(45)],
    },
}
parts = s.split_ingest_batches(big_payload)
assert len(parts) >= 4, f"Expected >= 4 split batches, got {len(parts)}"
assert parts[0].get("clear") is True
for idx, part in enumerate(parts):
    raw_len = len(json.dumps(part, ensure_ascii=False).encode("utf-8"))
    rows = len(part.get("events", [])) + len(part.get("build", {}).get("samples", [])) + len(part.get("build", {}).get("modules", []))
    assert raw_len <= 256 * 1024, f"Batch {idx} exceeded 256 KiB ({raw_len} B)"
    assert rows <= 100, f"Batch {idx} exceeded 100 rows ({rows})"
    if idx > 0:
        assert "clear" not in part
build_parts = [p["build"] for p in parts if "build" in p]
assert all(bp["status"] == "running" for bp in build_parts[:-1]), "Intermediate build batches must stay 'running'"
assert build_parts[-1]["status"] == "completed" and build_parts[-1].get("summary") == {"elapsed_s": 12.5}
assert sum(len(bp.get("samples", [])) for bp in build_parts) == 120
assert sum(len(bp.get("modules", [])) for bp in build_parts) == 45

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

# v0.18.0 Field Dispatch scrubber + CheckpointTracker breakthrough & build-wave triggers
dp_txt = s.format_dispatch_event(
    module="PhysProof.Thermo.LandauerErasure",
    trigger="breakthrough",
    summary="Closed Landauer bound from C:" + "\\\\Use" + "rs\\\\Alice\\\\repo",
    delta="-1 sorry, +1 built",
    physics="Minimum k_B T ln 2 energy per bit erased",
)
assert dp_txt.startswith("[DISPATCH|breakthrough] PhysProof.Thermo.LandauerErasure")
assert "Alice" not in dp_txt and "k_B T ln 2" in dp_txt

tr = s.CheckpointTracker(checkpoint_minutes=20.0)
assert tr.observe({"kind": "thinking", "module": "PhysProof.BellBridge", "text": "Try linarith and ring"}, now=10.0) is None
assert tr.observe({"kind": "lean", "module": "PhysProof.BellBridge", "text": "error: PhysProof/BellBridge.lean:10:2: type mismatch"}, now=20.0) is None
assert tr.observe({"kind": "lean", "module": "PhysProof.BellBridge", "text": "error: PhysProof/BellBridge.lean:11:2: unsolved goals"}, now=30.0) is None
assert tr.observe({"kind": "lean", "module": "PhysProof.BellBridge", "text": "error: PhysProof/BellBridge.lean:12:2: tactic simp failed"}, now=40.0) is None
bt_ev = tr.observe({"kind": "lean", "module": "PhysProof.BellBridge", "text": "✔ [5/5] Built PhysProof.BellBridge (8s)"}, now=95.0)
assert bt_ev is not None and bt_ev["kind"] == "status" and bt_ev["text"].startswith("[DISPATCH|breakthrough] PhysProof.BellBridge")
assert "3 faults overcome" in bt_ev["text"]
print("SCRUBBER_OK")
`;
  const out = execFileSync('python', ['-c', py], { encoding: 'utf8' });
  assert.match(out, /SCRUBBER_OK/);
});
