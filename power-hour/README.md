# Outreach Power Hour

The robot runs your due follow-ups with you, one account at a time, so your hands stay on the phone.

![demo](power_hour_demo.gif)

1. **Hands you the next account:** most overdue first, then highest fit. It tells you who the person is, the last touch, and the best way to reach them.
2. **You make the touch and press one key for what happened.** It logs the touch and sets the next step.
3. **Alerts you when someone replies:** antennas snap up and it tells you who.
4. **Keeps score:** touches, meetings booked, distance to your goal. A booked meeting gets a celebration.

## Run it

Start the simulator first (see `../reachy/README.md`), then:

```bash
python power-hour/power_hour.py                 # robot in the simulator + practice queue
python power-hour/power_hour.py --no-robot      # terminal only
pip install pyttsx3                             # optional: speaks out loud through your speakers
```

The practice queue uses made-up agencies in `sample_queue.json`. Your progress is saved to `power-hour/data/`, which is git-ignored.

## Connect it to Monarch Agency acquisition

`--monarch https://<your-app>` uses your live Outreach queue. The app needs three small endpoints first; `outreach_queue.py` documents their exact shapes:

| Endpoint | Purpose |
|---|---|
| `GET /api/robot/queue` | Accounts due today or overdue |
| `POST /api/robot/touch` | Log what happened; returns the next step |
| `GET /api/robot/replies?since=` | New replies since the last check |

Put the token in the `MONARCH_ROBOT_TOKEN` environment variable. Never put it in this repo: **this repo is public.**

## Status

- **Tested:** practice queue, terminal mode, and the robot in the simulator (the GIF above is a recording of a real run).
- **Not tested:** `MonarchQueue` against the live app, since the endpoints don't exist yet; and speech on Windows.
- **Next:** say the outcome out loud ("no answer, left voicemail") instead of pressing a key, using the Voice Lab.
