# Reachy Mini Simulator

Run the Reachy Mini robot in the MuJoCo physics simulator and control it from Python. No hardware is needed.

Verified on Linux (Python 3.13, reachy-mini 1.15.1, MuJoCo 3.3.0). The simulator started, and `hello_reachy.py`
moved the simulated head and antennas. `sim_poses.png` shows three poses: neutral, curious and alert.

## 1. Install

Use Python 3.10–3.13 in a virtual environment.

```bash
python -m venv .venv
# macOS/Linux: source .venv/bin/activate      Windows: .venv\Scripts\activate
pip install -r reachy/requirements.txt
```

**Linux only:** the package builds PyGObject, which needs GStreamer and GObject system libraries.
Without them, `pip install` fails with `gobject-introspection-1.0 not found` or `Namespace GstApp not available`.

```bash
sudo apt install libgirepository1.0-dev libgirepository-2.0-dev libcairo2-dev pkg-config \
  gir1.2-gstreamer-1.0 gir1.2-gst-plugins-base-1.0 gstreamer1.0-plugins-base gstreamer1.0-plugins-good
```

## 2. Start the simulator

| OS | Command |
|---|---|
| Windows / Linux | `reachy-mini-daemon --sim` |
| macOS | `mjpython -m reachy_mini.daemon.app.main --sim` (on macOS, the MuJoCo viewer window only opens under `mjpython`) |
| No screen (server/CI) | `reachy-mini-daemon --sim --headless --no-media` |

A 3D window opens and the robot wakes up. The API runs at `http://localhost:8000`, and its endpoint docs are at `/docs`.
The old web dashboard at `/` is deprecated. For a point-and-click UI, install the **Reachy Mini Control** desktop app.

## 3. Move the robot

In a second terminal with the same venv active:

```bash
python reachy/hello_reachy.py
```

Expected output: the head turns left, then right, then returns to neutral, and the antennas swing.

## What the sim is and isn't good for

- **Good for:** motion and choreography, the SDK and REST API, app logic, and wiring an LLM to robot actions.
- **Not proof of:** real camera and microphone quality, voice latency on the device, motor noise, or how the robot feels in a room.
- The physics lags commands slightly. A 30° yaw command measured about 25° at the end of a 1-second move. Don't tune timing in the sim and expect it to transfer exactly to hardware.
