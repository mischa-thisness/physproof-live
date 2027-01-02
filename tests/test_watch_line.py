import io, json, unittest
import pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1] / "scripts"))
import watch_line as w

GOOD = {"v": 1, "run": "ring-cal-07", "n": 1, "t": 1798900000, "plan": "1a2b3c4", "part": "planted signals", "done": 3, "of": 9}

class Lines(unittest.TestCase):
    def test_round_trip(self):
        d = {**GOOD, "num": {"found": 2, "event": "GW250114"}, "series": {"ratio": [[1, 1.5], [2, 1.25]]}}
        self.assertEqual(w.parse(w.make("ring", "state", d) + "\n"), ("ring", "state", d))

    def test_refused(self):
        for change in ({"run": "a b"}, {"plan": "main"}, {"v": 2}, {"done": float("nan")}, {"done": True}, {"part": "x" * 200}, {"part": "/home/x"},
                       {"note": "mark R1 passed"}, {"note": "api key"}, {"extra": 1}, {"num": {"Bad Name": 1}}, {"num": {"a": float("inf")}},
                       {"num": {f"n{i}": i for i in range(30)}}, {"series": {"a": [[0, 1]] * 65}}, {"series": {"a": [["x"]]}}, {"status": "done"}):
            with self.assertRaises(ValueError, msg=str(change)):
                w.make("ring", "tick", {**GOOD, **change})
        with self.assertRaises(ValueError): w.make("other", "tick", GOOD)
        with self.assertRaises(ValueError): w.make("ring", "end", GOOD)
        with self.assertRaises(ValueError): w.make("ring", "state", {**GOOD, "series": {f"s{i}": [[1.23456, 2.34567, 3.45678, 4.56789]] * 64 for i in range(8)}})

    def test_parse_never_raises(self):
        for raw in ("", "[WATCH|ring|tick] {", "[WATCH|ring|tick] []", "[WATCH|ring|tick] " + "[" * 3000, "x" * 9999, '[WATCH|ring|tick] {"v":1}'):
            self.assertIsNone(w.parse(raw))

    def test_rate_and_thinning(self):
        now, out = [1000.0], io.StringIO()
        x = w.Watch("swing", "swing-net-01", "1a2b3c4", out=out, clock=lambda: now[0])
        self.assertTrue(x.tick("training", 1, 10, num={"loss": 0.5})); self.assertFalse(x.tick("training", 2, 10))
        now[0] += 16; self.assertTrue(x.tick("training", 3, 10))
        self.assertTrue(x.state("training", 3, 10, series={"loss": [[i, 1 / (i + 1)] for i in range(5000)]}))
        self.assertTrue(x.end("done"))
        rows = [w.parse(l) for l in out.getvalue().splitlines()]
        self.assertEqual([r[1] for r in rows], ["tick", "tick", "state", "end"]); self.assertEqual([r[2]["n"] for r in rows], [1, 2, 3, 4])
        s = rows[2][2]["series"]["loss"]; self.assertEqual((len(s), s[0][0], s[-1][0]), (64, 0, 4999))

    def test_a_small_map_survives(self):
        out, full = io.StringIO(), w.bits([True] * 48)
        w.Watch("swing", "swing-net-01", "1a2b3c4", out=out).state("check", 1, 1, series={"map": [[full]] * 32, "path": [[0.123456, -1.5, 2, 0.4]] * 64})
        d = w.parse(out.getvalue())[2]["series"]
        self.assertEqual((d["map"][31][0], d["path"][0][0]), (2**48 - 1, 0.12346)); self.assertLess(len(out.getvalue()), w.MAX_LINE)
        with self.assertRaises(ValueError): w.bits([True] * 49)

    def test_a_bad_line_does_not_stop_the_job(self):
        x = w.Watch("ring", "ring-cal-07", "1a2b3c4", out=io.StringIO())
        self.assertFalse(x.tick("fit", 1, 2, num={"a": float("nan")})); self.assertEqual(x.left_out, 1)

if __name__ == "__main__":
    unittest.main()
