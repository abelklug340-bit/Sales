# Outreach Power Hour

The robot runs your due follow-ups with you, one account at a time, so your hands stay on the phone.

![demo](power_hour_demo.gif)

1. **Hands you the next account:** most overdue first, then highest fit. It tells you who the person is, the last touch, and the best way to reach them.
2. **You make the touch and press one key for what happened.** It logs the touch and sets the next step.
3. **Alerts you when someone replies:** antennas snap up and it tells you who.
4. **Keeps score:** touches, meetings booked, distance to your goal. A booked meeting gets a celebration.

## See it live and talk to it (Windows)

1. Install **Python 3.12** from python.org and tick **"Add python.exe to PATH"**.
2. Download this branch as a ZIP from GitHub (green **Code** button, then **Download ZIP**) and extract it.
3. Double-click **`power-hour\start-windows.bat`**. The first run installs everything (a few minutes), then opens Notepad.
4. Paste your OpenAI key after `OPENAI_API_KEY=`, save, close Notepad, and double-click the launcher again.
5. A 3D window opens with the robot. In the black window: **press Enter, talk, then stop talking**. It stops listening on its own when you go quiet.

Things you can say: *"no answer"*, *"left a voicemail"*, *"sent a LinkedIn message"*, *"emailed"*, *"they replied"*, *"booked a meeting"*, *"skip"*, *"how am I doing"*, *"say that again"*, *"I'm done"*. Anything else is treated as a question about the current account, like *"what should I say to her?"*

**Push-to-talk on purpose:** if it listened all the time, it would hear your cold calls and answer the agency owner.

No key? It still runs: type 1–6 instead of talking.

Mac/Linux: `pip install -r power-hour/requirements.txt`, start `reachy-mini-daemon --sim` (Mac: `mjpython -m reachy_mini.daemon.app.main --sim`), then `python power-hour/power_hour.py --voice`.

## Connect it to Monarch Agency acquisition

`--monarch https://<your-app>` uses your live Outreach queue. The app needs three small endpoints first; `outreach_queue.py` documents their exact shapes:

| Endpoint | Purpose |
|---|---|
| `GET /api/robot/queue` | Accounts due today or overdue |
| `POST /api/robot/touch` | Log what happened; returns the next step |
| `GET /api/robot/replies?since=` | New replies since the last check |

Put the token in the `MONARCH_ROBOT_TOKEN` environment variable. Never put it in this repo: **this repo is public.**

## Status

- **Tested:** the practice queue, keys and voice sessions (with scripted speech), the "stops when you go quiet" logic, and the robot in the simulator, including waiting for the simulator to start. Run `python -m pytest power-hour`.
- **Not tested:** a real microphone, OpenAI transcription, spoken output on Windows, the Windows launcher, and `MonarchQueue` against the live app (the endpoints don't exist yet).
- Speech costs: each push-to-talk turn is one short OpenAI transcription; questions use `OPENAI_MODEL` (default `gpt-5-mini`, the same as Monarch).
