"""The robot's body language for a power hour. Works the same in the simulator and on the real robot."""
from __future__ import annotations

import numpy as np

try:
    from reachy_mini import ReachyMini
    from reachy_mini.utils import create_head_pose
except ImportError:  # lets --no-robot run without the SDK installed
    ReachyMini = None


def _ant(right_deg: float, left_deg: float):
    return np.radians([right_deg, left_deg])


class Robot:
    """Pitch < 0 looks up; antennas (+, -) spread outward, (0, 0) stand straight up."""

    def __init__(self, host: str = "localhost", wait_seconds: int = 90):
        import time
        mode = "localhost_only" if host == "localhost" else "network"
        deadline = time.time() + wait_seconds
        while True:  # the simulator can take a while to start
            try:
                self.mini = ReachyMini(host=host, connection_mode=mode)
                return
            except Exception:
                if time.time() > deadline:
                    raise SystemExit("Can't reach the robot or simulator. Is reachy-mini-daemon --sim running?")
                print("  Waiting for the simulator...")
                time.sleep(3)

    def close(self):
        self.mini.__exit__(None, None, None)

    def _go(self, d: float = 0.5, **pose):
        ant = pose.pop("antennas", (0, 0))
        self.mini.goto_target(head=create_head_pose(degrees=True, **pose), antennas=_ant(*ant), duration=d)

    def attention(self):        # turns to you, ready
        self._go(0.6, pitch=-8, antennas=(10, -10))

    def present(self):          # "next account" - small lean in
        self._go(0.4, pitch=4, z=-3, mm=False, antennas=(25, -25))
        self._go(0.4, pitch=-6, antennas=(10, -10))

    def listen(self):           # head tilt while you make the touch
        self._go(0.6, roll=12, pitch=-6, antennas=(30, -5))

    def hear(self):             # push-to-talk: antennas up, looking at you
        self._go(0.3, pitch=-10, antennas=(-10, 10))

    def ack(self):              # quick nod: "logged"
        self._go(0.25, pitch=10, antennas=(10, -10))
        self._go(0.3, pitch=-6, antennas=(10, -10))

    def hot(self):              # a reply came in: antennas snap up, twitch
        self._go(0.3, pitch=-12, z=8, antennas=(0, 0))
        for _ in range(3):
            self._go(0.12, pitch=-12, z=8, antennas=(-15, 15))
            self._go(0.12, pitch=-12, z=8, antennas=(0, 0))

    def celebrate(self):        # meeting booked
        for side in (1, -1, 1, -1):
            self._go(0.25, yaw=18 * side, roll=8 * side, pitch=-10, antennas=(45 * side, 45 * side))
        self.attention()

    def overdue(self):          # disappointed head shake, droopy antennas
        self._go(0.5, pitch=8, antennas=(70, -70))
        for side in (1, -1, 1):
            self._go(0.3, yaw=12 * side, pitch=8, antennas=(70, -70))
        self._go(0.5, pitch=0, antennas=(10, -10))

    def rest(self):
        self._go(0.8, antennas=(0, 0))


class NoRobot:
    """Same calls, no hardware or simulator: for --no-robot."""
    def __getattr__(self, _):
        return lambda *a, **k: None
