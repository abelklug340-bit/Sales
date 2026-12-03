"""Outreach power hour: the robot runs your due follow-ups with you, one account at a time.

  python power_hour.py --voice              # talk to it (push-to-talk, needs OPENAI_API_KEY)
  python power_hour.py                      # keys only
  python power_hour.py --no-robot           # just the terminal
  python power_hour.py --monarch URL        # your live Monarch queue (needs the robot endpoints)
"""
from __future__ import annotations

import argparse
import sys
from datetime import date
from pathlib import Path

from outreach_queue import OUTCOMES, MockQueue, MonarchQueue
from robot_moves import NoRobot, Robot

HERE = Path(__file__).parent


class Voice:
    """Speaks through the computer's speakers if pyttsx3 is installed; always prints too."""
    def __init__(self, enabled: bool):
        self.engine = None
        if enabled:
            try:
                import pyttsx3
                self.engine = pyttsx3.init()
                self.engine.setProperty("rate", 185)
            except Exception as e:
                print(f"  (No speech output: {e}. Install it with: pip install pyttsx3)")

    def say(self, text: str):
        print(f"\n  🤖 {text}")
        if self.engine:
            self.engine.say(text)
            self.engine.runAndWait()


def days_ago(iso: str, today: date) -> str:
    n = (today - date.fromisoformat(iso)).days
    return "today" if n == 0 else "yesterday" if n == 1 else f"{n} days ago"


def brief(a: dict, today: date) -> str:
    p, last = a["person"], a["last_touch"]
    late = (today - date.fromisoformat(a["next_step"]["date"])).days
    due = f" Follow-up is {late} days overdue." if late > 0 else ""
    return (f"Next: {a['company']}, {a['city']}. {p['name']}, {p['title']}. "
            f"Last touch {days_ago(last['date'], today)}: {last['what']}.{due} Best way: {a['best_way']}.")


def run(queue, robot, voice, goal: int, today: date, read=input, ears=None, on_touch=None):
    """ears: object with listen() -> str and answer(question, account) -> str, or None for keys only."""
    from voice import understand
    due = queue.due()
    touches = meetings = 0
    score = lambda: f"{touches} touches, {meetings} meeting{'' if meetings == 1 else 's'}. {max(goal - touches, 0)} to go."
    robot.attention()
    overdue = sum(1 for a in due if date.fromisoformat(a["next_step"]["date"]) < today)
    voice.say(f"Power hour. {len(due)} follow-ups due, {overdue} overdue. Goal: {goal} touches. Let's go.")
    if overdue:
        robot.overdue()
    keys = "   ".join(f"[{k}] {v}" for k, v in OUTCOMES.items()) + "   [s] skip   [q] quit"
    prompt = ("  Press Enter and talk, or type a key: " if ears else "  What happened? ")
    for a in due:
        for r in queue.new_replies():
            robot.hot()
            voice.say(f"Heads up: {r['person']} at {r['company']} just replied on {r['channel']}.")
        robot.present()
        voice.say(brief(a, today))
        action = note = None
        while action is None:
            robot.listen()
            print("  " + keys)
            typed = read(prompt).strip().lower()
            if typed or not ears:
                action = {"s": "skip", "q": "quit"}.get(typed, typed if typed in OUTCOMES else "skip")
                break
            robot.hear()
            print("  🎙  Listening... (stops when you go quiet)")
            try:
                said = ears.listen()
            except Exception as e:
                voice.say(f"I couldn't hear that: {e}. Type a key instead.")
                continue
            if not said:
                voice.say("I didn't catch anything. Try again.")
                continue
            print(f"  🗣  You: {said}")
            kind = understand(said)
            if kind == "score":
                voice.say(score())
            elif kind == "repeat":
                voice.say(brief(a, today))
            elif kind == "question":
                robot.attention()
                try:
                    voice.say(ears.answer(said, a))
                except Exception as e:
                    voice.say(f"I couldn't get an answer: {e}")
            else:
                action, note = kind, said
        if action == "quit":
            break
        if action == "skip":
            voice.say("Skipped.")
            continue
        outcome = OUTCOMES[action]
        nxt = queue.log_touch(a["id"], outcome, note or "")
        touches += 1
        if outcome == "Meeting booked":
            meetings += 1
            robot.celebrate()
            voice.say(f"Meeting booked with {a['person']['name']}! That's {meetings} today.")
        else:
            robot.ack()
            when = "today" if nxt and nxt["date"] == today.isoformat() else nxt["date"] if nxt else ""
            nxt_line = f" {nxt['what']} {when}." if nxt else ""
            voice.say(f"Logged {outcome.lower()}.{nxt_line}")
        if touches % 5 == 0:
            voice.say(score())
        if on_touch:
            on_touch(a, outcome)
    robot.attention()
    voice.say(f"Done. {touches} touches, {meetings} meeting{'' if meetings == 1 else 's'} booked."
              + (" Goal hit." if touches >= goal else f" {goal - touches} short of the goal."))
    robot.rest()
    return touches, meetings


def main():
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", action="store_true", help="push-to-talk: press Enter and speak")
    ap.add_argument("--no-robot", action="store_true", help="run without the simulator or robot")
    ap.add_argument("--quiet", action="store_true", help="print only, no speech output")
    ap.add_argument("--monarch", metavar="URL", help="use the live Monarch Outreach queue at this URL")
    ap.add_argument("--goal", type=int, default=20)
    ap.add_argument("--today", help="pretend today is YYYY-MM-DD (practice queue only)")
    args = ap.parse_args()

    ears = None
    if args.voice:
        from voice import Ears, load_key
        load_key(HERE)
        if __import__("os").environ.get("OPENAI_API_KEY"):
            ears = Ears()
        else:
            print("  No OpenAI key in power-hour/.env, so voice is off. Using keys instead.")
    today = date.fromisoformat(args.today) if args.today else date.today()
    queue = MonarchQueue(args.monarch) if args.monarch else MockQueue(
        HERE / "data" / "practice_queue.json", HERE / "sample_queue.json", today)
    robot = NoRobot() if args.no_robot else Robot()
    try:
        run(queue, robot, Voice(not args.quiet), args.goal, today, ears=ears)
    finally:
        if not args.no_robot:
            robot.close()


if __name__ == "__main__":
    sys.exit(main())
