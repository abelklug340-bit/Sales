# Reachy Voice Lab — coding handoff
Goal: make a desk companion feel conversationally as responsive as ChatGPT Voice; benchmark voice quality before purchasing hardware.

## Architecture
Dependency-free Node 22+ loopback backend (`server.mjs`), plain browser UI (`public/index.html`, `app.js`, `style.css`), audio conversion (`audio-core.js`, `capture.js`). OpenAI uses native WebRTC and data channel; ElevenLabs uses signed WebSocket URL for an existing private agent. Mic meter and playback waveform estimates drive UI and latency measurement. No audio persisted locally. User controls start/stop; sessions capped at 10 minutes.

## Non-negotiables
- Never read, print, commit or transmit the local .env; user manages API keys. Use .env.example only.
- Keep local server loopback-only, validate origins and provider endpoints; do not add public credential proxies. No automatic camera, microphone, business-system access, or purchases.
- Preserve provider-independent response-latency metrics; do not represent estimates as certified measures. Never invent successful provider sessions or performance numbers.
- Test before changes are merged. Run npm test and test local microphone mode. Mock provider events for tests, then test actual calls only when Abel starts them.
- Read official provider SDK/API docs before modifying protocols.

## Next milestone
1. Run with Abel's keys; tune end-of-turn detection, no unintended interruption, prompt length and audio buffering. Use identical questions and a quiet room. Save a CSV from each provider configuration.
2. Add robust per-utterance trace timestamps and an interruption benchmark. Test p50/p90 latency, transcriptions, and whether it talks over Abel. Keep all metrics honest.
3. Evaluate GPT-Live full-duplex with separate reasoning model vs the Realtime mode and ElevenLabs; implement as another option only after current modes pass.
4. Add optional local memory with consent, deletion/export and explicit privacy controls.
5. Once the voice feels right, use the official Reachy Mini SDK/simulator to adapt audio and non-blocking motion. Hardware-independent code remains reusable.
