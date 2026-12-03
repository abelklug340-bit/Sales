"""Outreach power hour: the robot runs your due follow-ups with you, one account at a time.

  python power_hour.py                      # simulator/robot + practice queue
  python power_hour.py --no-robot           # just the terminal
  python power_hour.py --monarch URL        # your live Monarch queue (needs the robot endpoints)
"""
from __future__ import annotations

import argparse
import sys
import time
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
            except Exception:
                pass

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


def run(queue, robot, voice, goal: int, today: date, read=input, on_touch=None):
    due = queue.due()
    touches = meetings = 0
    robot.attention()
    overdue = sum(1 for a in due if date.fromisoformat(a["next_step"]["date"]) < today)
    voice.say(f"Power hour. {len(due)} follow-ups due, {overdue} overdue. Goal: {goal} touches. Let's go.")
    if overdue:
        robot.overdue()
    menu = "  " + "   ".join(f"[{k}] {v}" for k, v in OUTCOMES.items()) + "   [s] skip   [q] quit"
    for a in due:
        for r in queue.new_replies():
            robot.hot()
            voice.say(f"Heads up: {r['person']} at {r['company']} just replied on {r['channel']}.")
        robot.present()
        voice.say(brief(a, today))
        robot.listen()
        print(menu)
        choice = read("  What happened? ").strip().lower()
        if choice == "q":
            break
        if choice not in OUTCOMES:
            voice.say("Skipped.")
            continue
        outcome = OUTCOMES[choice]
        nxt = queue.log_touch(a["id"], outcome)
        touches += 1
        if outcome == "Meeting booked":
            meetings += 1
            robot.celebrate()
            voice.say(f"Meeting booked with {a['person']['name']}! That's {meetings} today.")
        else:
            robot.ack()
            voice.say(f"Logged. Next touch {nxt['date']}." if nxt else "Logged.")
        if touches % 5 == 0:
            voice.say(f"{touches} touches, {meetings} meetings. {max(goal - touches, 0)} to go.")
        if on_touch:
            on_touch(a, outcome)
    robot.attention()
    voice.say(f"Done. {touches} touches, {meetings} meeting{'' if meetings == 1 else 's'} booked."
              + (" Goal hit." if touches >= goal else f" {goal - touches} short of the goal."))
    robot.rest()
    return touches, meetings


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-robot", action="store_true", help="run without the simulator or robot")
    ap.add_argument("--quiet", action="store_true", help="print only, no speech")
    ap.add_argument("--monarch", metavar="URL", help="use the live Monarch Outreach queue at this URL")
    ap.add_argument("--goal", type=int, default=20)
    ap.add_argument("--today", help="pretend today is YYYY-MM-DD (practice queue only)")
    args = ap.parse_args()

    today = date.fromisoformat(args.today) if args.today else date.today()
    queue = MonarchQueue(args.monarch) if args.monarch else MockQueue(
        HERE / "data" / "practice_queue.json", HERE / "sample_queue.json", today)
    robot = NoRobot() if args.no_robot else Robot()
    try:
        run(queue, robot, Voice(not args.quiet), args.goal, today)
    finally:
        if not args.no_robot:
            robot.close()


if __name__ == "__main__":
    sys.exit(main())
