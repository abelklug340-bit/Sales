"""Run: python -m pytest power-hour -q   (no robot, microphone or API key needed)"""
import json
from datetime import date
from pathlib import Path

import numpy as np

import power_hour as ph
from outreach_queue import MockQueue
from robot_moves import NoRobot
from voice import record, understand, to_wav

HERE = Path(__file__).parent


def test_understands_outcomes_and_commands():
    cases = {
        "no answer": "1", "he didn't pick up": "1", "called, no answer, left a voicemail": "2",
        "left her a message": "2", "sent a LinkedIn message": "3", "I emailed him the overview": "4",
        "they replied, want to talk Friday": "5", "booked a meeting for Tuesday": "6", "skip this one": "skip",
        "I'm done for today": "quit", "how am I doing": "score", "say that again": "repeat",
        "what should I say to her": "question",
    }
    for said, want in cases.items():
        assert understand(said) == want, said


def test_record_stops_after_silence():
    blocks = [np.zeros(1600, np.int16)] * 3 + [np.full(1600, 3000, np.int16)] * 8 + [np.zeros(1600, np.int16)] * 50
    it = iter(blocks)
    samples, heard = record(lambda: next(it), silence_seconds=1.0)
    assert heard and len(samples) == 1600 * (3 + 8 + 10)
    assert to_wav(samples)[:4] == b"RIFF"


def test_record_reports_silence():
    it = iter([np.zeros(1600, np.int16)] * 200)
    _, heard = record(lambda: next(it), max_seconds=2)
    assert not heard


class FakeEars:
    def __init__(self, said): self.said, self.questions = iter(said), []
    def listen(self): return next(self.said)
    def answer(self, q, account):
        self.questions.append((q, account["company"])); return "Try: quick follow-up on my note."


class Mouth:
    def __init__(self): self.lines = []
    def say(self, t): self.lines.append(t)


def test_spoken_session(tmp_path):
    q = MockQueue(tmp_path / "q.json", HERE / "sample_queue.json", date(2026, 12, 3))
    ears = FakeEars(["what should I say to Dana", "how am I doing", "no answer, left a voicemail",
                     "", "booked a meeting for Thursday", "I'm done"])
    mouth = Mouth()
    touches, meetings = ph.run(q, NoRobot(), mouth, goal=5, today=date(2026, 12, 3), read=lambda p: "", ears=ears)
    assert (touches, meetings) == (2, 1)
    assert ears.questions == [("what should I say to Dana", "Lone Star Senior Benefits")]
    assert "I didn't catch anything. Try again." in mouth.lines
    saved = {a["id"]: a for a in json.loads((tmp_path / "q.json").read_text())}
    assert saved["a1"]["last_touch"]["what"] == "Left voicemail: no answer, left a voicemail"
    assert saved["a1"]["next_step"]["date"] == "2026-12-05"
    assert saved["a2"]["last_touch"]["what"].startswith("Meeting booked") and saved["a2"]["next_step"] is None


def test_keys_still_work(tmp_path):
    q = MockQueue(tmp_path / "q.json", HERE / "sample_queue.json", date(2026, 12, 3))
    keys = iter(["3", "s", "q"])
    touches, _ = ph.run(q, NoRobot(), Mouth(), goal=5, today=date(2026, 12, 3), read=lambda p: next(keys))
    assert touches == 1
