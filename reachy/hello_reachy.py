"""Smoke test: connect to a running Reachy Mini daemon (sim or real) and move it.

Start the simulator first:   reachy-mini-daemon --sim
Then run:                    python reachy/hello_reachy.py
"""
import numpy as np
from reachy_mini import ReachyMini
from reachy_mini.utils import create_head_pose


def antennas_deg(mini):
    return np.round(np.degrees(mini.get_present_antenna_joint_positions()), 1).tolist()


def head_rpy_deg(mini):
    pose = mini.get_current_head_pose()  # 4x4 homogeneous transform
    r = pose[:3, :3]
    yaw = np.degrees(np.arctan2(r[1, 0], r[0, 0]))
    pitch = np.degrees(np.arcsin(-r[2, 0]))
    roll = np.degrees(np.arctan2(r[2, 1], r[2, 2]))
    return [round(float(roll), 1), round(float(pitch), 1), round(float(yaw), 1)]


with ReachyMini(host="localhost", connection_mode="localhost_only") as mini:
    print("start      head rpy:", head_rpy_deg(mini), "antennas:", antennas_deg(mini))

    # Look left and tilt, antennas up
    mini.goto_target(head=create_head_pose(yaw=30, pitch=-10, degrees=True),
                     antennas=np.radians([40, -40]), duration=1.0)
    print("look left  head rpy:", head_rpy_deg(mini), "antennas:", antennas_deg(mini))

    # Look right
    mini.goto_target(head=create_head_pose(yaw=-30, roll=10, degrees=True),
                     antennas=np.radians([-40, 40]), duration=1.0)
    print("look right head rpy:", head_rpy_deg(mini), "antennas:", antennas_deg(mini))

    # Back to neutral
    mini.goto_target(head=create_head_pose(), antennas=[0.0, 0.0], duration=1.0)
    print("neutral    head rpy:", head_rpy_deg(mini), "antennas:", antennas_deg(mini))
