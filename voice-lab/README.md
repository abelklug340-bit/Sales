# Reachy Voice Lab
A hardware-free, local voice assistant prototype for Abel. Compare natural conversation latency with OpenAI Realtime and the ElevenLabs voice you already have. No Reachy Mini is required.

## Quick start (Windows)
1. Extract this ZIP to a new folder on your Windows PC.
2. Install Node.js 22 LTS or newer if necessary: https://nodejs.org/
3. Double-click `start-windows.bat`. It creates a local `.env` file if one is missing.
4. In Chrome or Edge, open http://127.0.0.1:8765 . Choose **Microphone check**, click Test microphone, and allow mic access. Speak; the meter and virtual robot should react. This check is entirely local.
5. For live voice, stop the server with Ctrl+C. Open the generated `.env` in Notepad, set the credentials for the provider(s) below, save, and restart the launcher.
6. Select a provider and click Start conversation. Use headphones, stay on the lab tab, and click End session when done. A session automatically stops after 10 minutes.

On macOS/Linux: `cp .env.example .env`, edit it, then `node server.mjs`. There are no npm dependencies.

## OpenAI native voice
- Create a project API key securely at https://platform.openai.com/api-keys and configure billing or available API credits in your account. A ChatGPT subscription isn't a guarantee of API credits.
- In your **local** .env file, set OPENAI_API_KEY. Do not paste it in chat, commit it to Git, or share it. Leave the model default, or select the mini model from the UI.
- Start a session and speak. The browser connects to OpenAI using WebRTC; the local server only creates the call using your API key. You can choose an OpenAI voice, change the personality prompt and adjust end-of-turn silence.
- The native OpenAI voice is not the exact ChatGPT app, and it does not automatically have your chat memory.

## ElevenLabs voice
- Go to https://elevenlabs.io/app and open ElevenAgents. Create a **private** conversational agent (or duplicate an existing agent so you don't modify a production one). Select your existing voice in the Voice settings.
- For a first comparison, use the same concise personality prompt shown in Voice Lab. Pick Eleven Realtime Mini if available in your workspace, or Custom mode with a fast LLM and a low-latency speech model (Eleven Flash v2.5 or v4 Turbo when available). If you want GPT/Claude as the LLM, use Custom mode and choose a supported model. The realtime preset and a custom LLM are mutually exclusive.
- Choose PCM audio input and output (pcm_16000 is the simplest). Make sure the agent's client events include **audio**, **interruption**, **user_transcript**, and **agent_response**. Publish your private test agent.
- Copy its agent ID (not a voice ID). Obtain a restricted API key with access to ElevenAgents from your ElevenLabs account. In your local .env file set ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID.
- The app requests a signed URL, then streams mic audio to the selected private agent. Your ElevenLabs agent determines voice, LLM, prompt and turn behavior. You can test each configuration independently by updating the agent in the dashboard and reconnecting. The API may incur usage charges.

## Testing conversational quality
- Test the microphone first and adjust the measurement threshold so background noise does not trigger the listening state.
- Use the same headphones, computer, internet connection, questions and prompt across the two providers.
- Ask 5–10 short questions per engine. Note the median and P90 latency; export a CSV for deeper review. Don't conflate model API latency with the sound you hear.
- Interrupt the AI mid-reply; ask a question with a pause mid-sentence; see whether it yields or talks over you. Judge responsiveness and naturalness by ear. Overlapping turns are excluded from latency measurements. The visual avatar follows audio levels, not actual robot motion.
- If audio arrives before your speech is judged complete, the sample may be skipped; if background noise or an unsolicited reply occurs, the estimate can be inaccurate. This is an app-level comparison, not a calibrated acoustic benchmark.
- Clear measurements between model/agent settings when comparing. Use CSV exports to label each experiment. P90 is only meaningful with enough samples.

## Privacy and cost
- The app binds to loopback only and keeps provider keys in .env on your machine. It does not expose keys or .env to the browser. Do not expose the server to the public internet.
- Local microphone-only mode never sends audio to providers. In a live session, your microphone audio is sent to the selected provider. Each provider handles recording/retention under its account settings. This app displays transcripts only in memory; it doesn't save recordings or persist chat history. Exported CSV contains timing, not speech.
- Sessions can cost money, depending on your account and usage. Stop the session when you're done. Don't send client or agency PII or use it in sensitive meetings without appropriate consent, controls, and provider agreements.
- The prototype doesn't activate a camera or connect to business accounts. Those are future modules. There is no actual robot motor control yet.

## Tests
Run `npm test` to check audio conversion, latency statistics, static routes, missing-credential behavior and local API restrictions. Browser microphone mode may be tested without keys. Full provider sessions must be tested with your own credentials and real microphone; no live provider audio was verified while assembling this starter.

## If you want to take over with Claude Code
Open this extracted folder in a terminal, then run Claude Code there. `CLAUDE.md` includes the architecture and next tasks. Keep the .env file private; configure it yourself and tell Claude to avoid reading or printing it.

## References
- OpenAI WebRTC: https://developers.openai.com/api/docs/guides/realtime-webrtc
- OpenAI Realtime conversations: https://developers.openai.com/api/docs/guides/realtime-conversations
- ElevenAgents WebSocket: https://elevenlabs.io/docs/eleven-agents/libraries/web-sockets
- ElevenLabs realtime models: https://elevenlabs.io/docs/eleven-agents/customization/realtime-models
- Reachy Mini SDK for later hardware integration: https://github.com/pollen-robotics/reachy_mini
