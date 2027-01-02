#!/usr/bin/env python3
"""Focused unit tests for [WATCH|...] forwarding, rate limiting, coalescing, and room/key isolation in compute_telem.py."""
from __future__ import annotations

import argparse
import contextlib
import io
import json
import sys
import threading
import unittest
from pathlib import Path
from typing import Any

SCRIPTS_DIR = Path(__file__).resolve().parent.parent / "scripts"
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

import compute_telem as ct  # noqa: E402
import watch_line as wl  # noqa: E402


def _make_line(job: str = "turn", kind: str = "tick", n: int = 1, run: str | None = None, **extra: Any) -> str:
    payload: dict[str, Any] = {
        "v": 1,
        "run": run or f"r9-{job}-01",
        "n": n,
        "t": 1798900000 + n,
        "plan": "1a2b3c4",
        "part": "statements",
        "done": n,
        "of": 1000,
    }
    payload.update(extra)
    return wl.make(job, kind, payload)


class _RoomRecorder:
    def __init__(self, room: str = "lab", *, ok: bool = True) -> None:
        self.room = room
        self.endpoint = f"https://example.org/?room={room}" if room != "main" else "https://example.org/"
        self.extra_redactions: list[str] = []
        self.ok = ok
        self.calls: list[tuple[str, dict[str, Any]]] = []

    def post(self, batch: dict[str, Any]) -> bool:
        self.calls.append((self.room, batch))
        return self.ok

    def post_to_room(self, room: str, batch: dict[str, Any]) -> bool:
        if room and room != self.room:
            return False
        self.calls.append((self.room, batch))
        return self.ok


class TestComputeTelemWatch(unittest.TestCase):
    def test_parse_watch_line_event_unchanged_and_rejects_bad(self) -> None:
        series = {"ratio": [[i, round(1.0 + i * 0.01, 4)] for i in range(40)]}
        long_line = _make_line("ring", "state", 7, num={"found": 12}, series=series)
        self.assertGreater(len(long_line), 300)
        ev = ct.parse_watch_line_event(long_line, run_id="local-r1")
        self.assertEqual(
            ev,
            {
                "kind": "status",
                "module": "watch:ring",
                "text": long_line,
                "run_id": "local-r1",
            },
        )
        for bad in (
            "[WATCH|ring|tick] {",
            "[WATCH|other|tick] " + json.dumps({"v": 1, "run": "r9-ring-01", "n": 1, "t": 1, "plan": "1a2b3c4", "part": "x", "done": 1, "of": 2}),
            "[WATCH|ring|tick] " + json.dumps({"v": 1, "run": "r9-ring-01", "n": 1, "t": 1, "plan": "1a2b3c4", "part": "x", "done": 1, "of": 2, "note": "mark passed"}),
            "plain text line",
        ):
            self.assertIsNone(ct.parse_watch_line_event(bad, run_id="local-r1"))

    def test_watch_relay_1000_lines_in_1s_rate_limit_coalescing_and_drop_count(self) -> None:
        clock = [100.0]
        rec = _RoomRecorder(room="lab")
        relay = ct.WatchRelay(rec, "r-flood", "Gemini Neon (XHigh)", clock=lambda: clock[0])  # type: ignore[arg-type]

        # Feed 1,000 watch lines across 1.0 second (t = 100.0 .. 100.999) for 2 runs
        # including states and ends; call periodic flush every 100 lines.
        newest_state_a = ""
        newest_state_b = ""
        end_a = ""
        end_b = ""
        for i in range(1, 1001):
            clock[0] = 100.0 + (i - 1) * 0.001
            if i == 950:
                ln = _make_line("ring", "state", i, run="ring-a", num={"step": i})
                newest_state_a = ln
            elif i == 960:
                ln = _make_line("swing", "state", i, run="swing-b", num={"step": i})
                newest_state_b = ln
            elif i == 999:
                ln = _make_line("ring", "end", i, run="ring-a", status="done")
                end_a = ln
            elif i == 1000:
                ln = _make_line("swing", "end", i, run="swing-b", status="done")
                end_b = ln
            elif i % 100 == 0:
                ln = _make_line("ring", "state", i, run="ring-a", num={"step": i})
            else:
                ln = _make_line("ring" if i % 2 else "swing", "tick", i, run="ring-a" if i % 2 else "swing-b")
            self.assertTrue(relay.add_line(ln))
            if i % 100 == 0:
                relay.flush(final=False)

        # Within the 1-second (< 15s) window: at most ONE post!
        self.assertEqual(relay.post_count, 1)
        self.assertEqual(len(rec.calls), 1)
        self.assertLessEqual(len(rec.calls[0][1]["events"]), 20)

        # Final flush at run end bypasses the 15s timer ONCE
        final_sent = relay.flush(final=True)
        self.assertEqual(final_sent, 20)
        self.assertEqual(relay.post_count, 2)
        self.assertEqual(len(rec.calls), 2)
        # Second final flush must NOT bypass again
        self.assertEqual(relay.flush(final=True), 0)
        self.assertEqual(relay.post_count, 2)

        # Final post keeps both `end` lines, newest `state` per run, and newest `tick`s up to 20
        final_texts = [ev["text"] for ev in rec.calls[-1][1]["events"]]
        self.assertIn(end_a, final_texts)
        self.assertIn(end_b, final_texts)
        self.assertIn(newest_state_a, final_texts)
        self.assertIn(newest_state_b, final_texts)

        # Exact accounting: sent + dropped == 1000
        self.assertEqual(relay.sent_count + relay.dropped_count, 1000)
        self.assertGreater(relay.dropped_count, 900)

        err_buf = io.StringIO()
        with contextlib.redirect_stderr(err_buf):
            relay.report_summary()
        self.assertIn(f"{relay.dropped_count} left out", err_buf.getvalue())

    def test_post_watch_events_and_relay_count_only_succeeded_posts(self) -> None:
        failing = _RoomRecorder(room="lab", ok=False)
        ev = ct.parse_watch_line_event(_make_line("turn", "tick", 1), run_id="r-fail")
        assert ev is not None
        self.assertEqual(ct.post_watch_events(failing, "r-fail", "m", [ev]), 0)  # type: ignore[arg-type]

        clock = [50.0]
        relay = ct.WatchRelay(failing, "r-fail", "m", clock=lambda: clock[0])  # type: ignore[arg-type]
        relay.add_line(_make_line("turn", "tick", 1))
        self.assertEqual(relay.flush(final=False), 0)
        self.assertEqual(relay.sent_count, 0)
        self.assertEqual(relay.post_count, 0)

        # Real BatchShipper with empty token returns False from _post_to -> sent MUST be 0
        no_tok_shipper = ct.BatchShipper(endpoint="https://example.org/", room="lab", token="", extra_redactions=[], dry_run=False)
        self.assertEqual(ct.post_watch_events(no_tok_shipper, "r-fail", "m", [ev]), 0)

    def test_lines_of_a_failed_post_wait_for_the_next_one(self) -> None:
        feed = _RoomRecorder(room="lab", ok=False)
        clock = [50.0]
        relay = ct.WatchRelay(feed, "r-again", "m", clock=lambda: clock[0], sleep=lambda _s: None)  # type: ignore[arg-type]
        relay.add_line(_make_line("turn", "end", 7, status="done"))
        self.assertEqual(relay.flush(), 0)
        self.assertEqual(relay.dropped_count, 0)
        feed.ok = True
        self.assertEqual(relay.flush(), 0, "the 15 seconds also hold after a failed post")
        clock[0] += 15.0
        self.assertEqual(relay.flush(), 1)
        self.assertIn("|end]", feed.calls[-1][1]["events"][0]["text"])

        # The last post of a job is tried three times, then its lines are counted as left out.
        feed.ok = False
        relay.add_line(_make_line("turn", "end", 8, status="done"))
        before = len(feed.calls)
        self.assertEqual(relay.flush(final=True), 0)
        self.assertEqual(len(feed.calls) - before, 3)
        self.assertEqual(relay.dropped_count, 1)

    def test_a_slow_post_does_not_hold_up_the_reader(self) -> None:
        started, go_on = threading.Event(), threading.Event()

        class Slow(_RoomRecorder):
            def post_to_room(self, room: str, batch: dict[str, Any]) -> bool:
                started.set()
                go_on.wait(10)
                return super().post_to_room(room, batch)

        relay = ct.WatchRelay(Slow(), "r-slow", "m")  # type: ignore[arg-type]
        relay.add_line(_make_line("turn", "tick", 1))
        sender = threading.Thread(target=relay.flush, daemon=True)
        sender.start()
        self.assertTrue(started.wait(5))
        reader = threading.Thread(target=relay.add_line, args=(_make_line("turn", "tick", 2),), daemon=True)
        reader.start()
        reader.join(2)
        held_up = reader.is_alive()
        go_on.set()
        sender.join(5)
        self.assertFalse(held_up, "reading the job's output waited for the network")

    def test_room_key_isolation_refuses_non_lab_sender(self) -> None:
        posted: list[tuple[str, str, dict[str, Any]]] = []
        orig_post = ct.streamd.post_batch
        ct.streamd.post_batch = lambda ep, tok, clean: posted.append((ep, tok, clean)) or {"ok": True}
        try:
            # Sender bound to room="engine" with engine's own key MUST NOT post watch lines to lab!
            eng_shipper = ct.BatchShipper(
                endpoint="https://physproof.thisness.us/",
                room="engine",
                token="engine-only-key-do-not-reuse",
                extra_redactions=[],
                dry_run=False,
            )
            ev = ct.parse_watch_line_event(_make_line("turn", "tick", 1), run_id="r-eng")
            assert ev is not None
            self.assertFalse(eng_shipper.post_to_room("lab", {"events": [ev]}))
            self.assertEqual(ct.post_watch_events(eng_shipper, "r-eng", "m", [ev]), 0)

            err_buf = io.StringIO()
            with contextlib.redirect_stderr(err_buf):
                relay = ct.WatchRelay(eng_shipper, "r-eng", "m")
                relay.add_line(_make_line("turn", "tick", 1))
                self.assertEqual(relay.flush(final=True), 0)
            self.assertEqual(posted, [], "non-lab sender must never post watch lines with another room's key")
            self.assertIn("not 'lab'", err_buf.getvalue())
            self.assertNotIn("engine-only-key-do-not-reuse", err_buf.getvalue())

            # Sender bound to room="lab" posts cleanly with its own lab key
            lab_shipper = ct.BatchShipper(
                endpoint="https://physproof.thisness.us/",
                room="lab",
                token="lab-room-token",
                extra_redactions=[],
                dry_run=False,
            )
            self.assertEqual(ct.post_watch_events(lab_shipper, "r-lab", "m", [ev]), 1)
            self.assertEqual(len(posted), 1)
            self.assertIn("room=lab", posted[0][0])
            self.assertEqual(posted[0][1], "lab-room-token")
        finally:
            ct.streamd.post_batch = orig_post

    def test_cmd_local_prints_watch_to_stdout_forwards_in_lab_and_preserves_rc(self) -> None:
        good_long = _make_line("ring", "state", 1, series={"pts": [[i, i * 0.25] for i in range(40)]})
        good_end = _make_line("ring", "end", 2, status="done")
        bad_verdict = '[WATCH|ring|tick] {"v":1,"run":"r9-ring-01","n":3,"t":1798900003,"plan":"1a2b3c4","part":"error","done":1,"of":2,"note":"mark passed"}'
        bad_json = "[WATCH|ring|tick] {not json"
        script = (
            "import sys\n"
            f"for ln in {json.dumps([good_long, bad_verdict, bad_json, good_end])}:\n"
            "    print(ln, flush=True)\n"
        )
        rec = _RoomRecorder(room="lab")
        orig_probe = ct.probe_cf_edge_only
        ct.probe_cf_edge_only = lambda timeout=0: {}
        out_buf, err_buf = io.StringIO(), io.StringIO()
        try:
            with contextlib.redirect_stdout(out_buf), contextlib.redirect_stderr(err_buf):
                rc = ct.cmd_local(
                    argparse.Namespace(
                        cwd="",
                        run_id="local-watch-test",
                        target="watch-test",
                        model="Gemini Neon (XHigh)",
                        interval=0.5,
                        duration=0,
                        dry_run=False,
                        command=["--", sys.executable, "-c", script],
                    ),
                    rec,  # type: ignore[arg-type]
                )
        finally:
            ct.probe_cf_edge_only = orig_probe

        self.assertEqual(rc, 0)
        # Point 3: cmd_local prints every [WATCH| line to stdout so local logs retain them
        stdout_lines = out_buf.getvalue().splitlines()
        for expected in (good_long, bad_verdict, bad_json, good_end):
            self.assertIn(expected, stdout_lines)

        watch_batches = [b for _, b in rec.calls if "build" not in b]
        self.assertEqual(len(watch_batches), 1)
        lab_events = watch_batches[0]["events"]
        self.assertEqual([e["text"] for e in lab_events], [good_long, good_end])
        self.assertTrue(all(e["kind"] == "status" and e["module"] == "watch:ring" and e["run_id"] == "local-watch-test" for e in lab_events))
        # Bad watch line with "error" must NOT leak into build lean events
        build_events = [ev for _, b in rec.calls if "build" in b for ev in b.get("events", [])]
        self.assertFalse(any("[WATCH|" in str(ev.get("text", "")) for ev in build_events))
        self.assertIn("2 invalid skipped", err_buf.getvalue())

    def test_cmd_colab_exec_rate_limits_and_coalesces_watch_lines(self) -> None:
        ticks = [_make_line("turn", "tick", i, num={"step": i}) for i in range(1, 36)]
        state_old = _make_line("turn", "state", 36, num={"step": 36})
        state_new = _make_line("turn", "state", 37, num={"step": 37})
        end_line = _make_line("turn", "end", 38, status="done")
        bad_line = '[WATCH|turn|tick] {"v":1}'
        done_frame = ct.TELEM_PREFIX + json.dumps({"type": "done", "status": "completed", "summary": {"exit_code": 0}})
        stdout_lines = [ln + "\n" for ln in ticks] + [state_old + "\n", bad_line + "\n", state_new + "\n", end_line + done_frame + "\n"]

        class FakeProc:
            def __init__(self) -> None:
                self.stdout = iter(stdout_lines)

            def wait(self) -> int:
                return 0

        rec = _RoomRecorder(room="lab")
        orig_which = ct.shutil.which
        orig_popen = ct.subprocess.Popen
        ct.shutil.which = lambda name: "colab"
        ct.subprocess.Popen = lambda *a, **k: FakeProc()  # type: ignore[assignment]
        out_buf, err_buf = io.StringIO(), io.StringIO()
        try:
            with contextlib.redirect_stdout(out_buf), contextlib.redirect_stderr(err_buf):
                rc = ct.cmd_colab_exec(
                    argparse.Namespace(
                        file="",
                        cmd="true",
                        session="physproof",
                        slot="u2",
                        target="turn-watch",
                        run_id="colab-watch-test",
                        remote_cwd="",
                        dry_run=False,
                        model="Gemini Neon (XHigh)",
                        timeout=0,
                    ),
                    rec,  # type: ignore[arg-type]
                )
        finally:
            ct.shutil.which = orig_which
            ct.subprocess.Popen = orig_popen

        self.assertEqual(rc, 0)
        watch_batches = [b for _, b in rec.calls if "build" not in b]
        self.assertEqual(len(watch_batches), 1, "fast burst must send at most 1 watch post")
        forwarded = watch_batches[0]["events"]
        self.assertEqual(len(forwarded), 20)
        texts = [ev["text"] for ev in forwarded]
        self.assertIn(end_line, texts)
        self.assertIn(state_new, texts)
        self.assertNotIn(state_old, texts)
        self.assertTrue(all(ev["kind"] == "status" and ev["module"] == "watch:turn" and ev["run_id"] == "colab-watch-test" for ev in forwarded))
        self.assertIn("18 left out", err_buf.getvalue())
        self.assertIn("1 invalid skipped", err_buf.getvalue())


if __name__ == "__main__":
    unittest.main()
