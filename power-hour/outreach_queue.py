"""Where the power hour gets its accounts and logs touches.

MockQueue  - a local JSON file shaped like the Monarch Outreach page. Use it to try the robot today.
MonarchQueue - talks to the Monarch Agency acquisition app once it exposes the three endpoints below.

Endpoints MonarchQueue expects (bearer token in MONARCH_ROBOT_TOKEN):
  GET  /api/robot/queue                -> [account, ...]  accounts due today or overdue
  POST /api/robot/touch                <- {"account_id", "outcome", "note"}  -> {"next_step": {"date", "what"}}
  GET  /api/robot/replies?since=<iso>  -> [{"account_id", "company", "person", "channel"}, ...]
An account is: {"id", "company", "city", "lines", "fit", "person": {"name", "title"},
                "best_way": str, "last_touch": {"date", "what"}, "next_step": {"date", "what"}}
"""
from __future__ import annotations

import json
import os
import urllib.request
from datetime import date, datetime, timedelta
from pathlib import Path

OUTCOMES = {
    "1": "Called, no answer",
    "2": "Left voicemail",
    "3": "Messaged on LinkedIn",
    "4": "Emailed",
    "5": "They replied",
    "6": "Meeting booked",
}
# Days until the next touch after each outcome. None = no follow-up needed.
FOLLOW_UP_DAYS = {"Called, no answer": 1, "Left voicemail": 2, "Messaged on LinkedIn": 3,
                  "Emailed": 3, "They replied": 0, "Meeting booked": None}


def due_order(accounts: list[dict], today: date) -> list[dict]:
    """Most overdue first, then highest fit."""
    due = [a for a in accounts if a.get("next_step") and date.fromisoformat(a["next_step"]["date"]) <= today]
    return sorted(due, key=lambda a: (a["next_step"]["date"], -a.get("fit", 0)))


class MockQueue:
    def __init__(self, path: Path, sample: Path, today: date | None = None):
        self.path, self.today = path, today or date.today()
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(sample.read_text())
        self.accounts = json.loads(path.read_text())
        self._replies: list[dict] = []

    def due(self) -> list[dict]:
        return due_order(self.accounts, self.today)

    def log_touch(self, account_id: str, outcome: str, note: str = "") -> dict | None:
        acct = next(a for a in self.accounts if a["id"] == account_id)
        acct["last_touch"] = {"date": self.today.isoformat(), "what": outcome + (f": {note}" if note else "")}
        days = FOLLOW_UP_DAYS[outcome]
        acct["next_step"] = None if days is None else {
            "date": (self.today + timedelta(days=days)).isoformat(),
            "what": "Reply to them" if outcome == "They replied" else "Follow up"}
        self.path.write_text(json.dumps(self.accounts, indent=1))
        return acct["next_step"]

    def simulate_reply(self, account_id: str, channel: str = "LinkedIn"):
        acct = next(a for a in self.accounts if a["id"] == account_id)
        self._replies.append({"account_id": account_id, "company": acct["company"],
                              "person": acct["person"]["name"], "channel": channel})

    def new_replies(self) -> list[dict]:
        out, self._replies = self._replies, []
        return out


class MonarchQueue:
    """Not yet tested against the live app: the endpoints above have to be added to it first."""

    def __init__(self, base_url: str, token: str | None = None):
        self.base = base_url.rstrip("/")
        self.token = token or os.environ["MONARCH_ROBOT_TOKEN"]
        self.since = datetime.now().isoformat(timespec="seconds")

    def _call(self, method: str, path: str, body: dict | None = None):
        req = urllib.request.Request(self.base + path, method=method,
                                     data=json.dumps(body).encode() if body else None,
                                     headers={"Authorization": f"Bearer {self.token}",
                                              "Content-Type": "application/json"})
        with urllib.request.urlopen(req, timeout=15) as r:
            return json.loads(r.read() or b"null")

    def due(self) -> list[dict]:
        return due_order(self._call("GET", "/api/robot/queue"), date.today())

    def log_touch(self, account_id: str, outcome: str, note: str = "") -> dict | None:
        return self._call("POST", "/api/robot/touch",
                          {"account_id": account_id, "outcome": outcome, "note": note}).get("next_step")

    def new_replies(self) -> list[dict]:
        now = datetime.now().isoformat(timespec="seconds")
        replies = self._call("GET", f"/api/robot/replies?since={self.since}")
        self.since = now
        return replies
