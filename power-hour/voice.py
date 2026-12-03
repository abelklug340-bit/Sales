"""Push-to-talk voice for the power hour: record, transcribe, understand, answer.

Push-to-talk on purpose: an always-listening assistant would hear your cold calls and answer the agency owner.
"""
from __future__ import annotations

import io
import os
import re
import wave
from pathlib import Path

import numpy as np

RATE, BLOCK = 16000, 1600  # 0.1 s blocks

# Checked in this order: the most specific outcome wins ("no answer, left a voicemail" -> voicemail).
_RULES = [
    ("quit", r"\b(quit|stop|i'?m done|done for (the day|today)|end (the )?session)\b"),
    ("6", r"\b(booked|book(ed)? a meeting|set (a|the) meeting|scheduled|set an appointment|meeting (is )?set)\b"),
    ("5", r"\b(replied|responded|wrote back|got back to me|messaged me back|answered (my|the) (email|message))\b"),
    ("2", r"\b(voice ?mail|left (a |him a |her a |them a )?message)\b"),
    ("1", r"\b(no answer|didn'?t (answer|pick up)|did not (answer|pick up)|no pick ?up|rang out|straight to)\b"),
    ("3", r"\b(linked ?in|dm'?d|sent (a |them a )?dm|connection request|inmail)\b"),
    ("4", r"\b(e-?mail(ed)?|sent (an |them an )?email)\b"),
    ("skip", r"\b(skip|next one|pass on (this|that)|move on)\b"),
    ("score", r"\b(how am i doing|score|how many (touches|meetings))\b"),
    ("repeat", r"\b(repeat|say (that|it) again|who is this|what was that)\b"),
]


def understand(text: str) -> str:
    """Map what you said to an outcome key (1-6) or a command; anything else is a question."""
    t = text.lower().strip()
    for key, pattern in _RULES:
        if re.search(pattern, t):
            return key
    return "question"


def record(read_block, max_seconds: float = 12, silence_seconds: float = 1.0) -> tuple[np.ndarray, bool]:
    """Record until you stop talking. read_block() returns 0.1 s of int16 mono samples."""
    blocks, heard, quiet = [], False, 0  # quiet counts 0.1 s blocks
    floor = None
    for i in range(int(max_seconds * 10)):
        b = read_block()
        blocks.append(b)
        level = float(np.abs(b.astype(np.float32)).mean()) / 32768
        if i < 3:  # first 0.3 s: measure the room
            floor = level if floor is None else max(floor, level)
            continue
        if level > max(0.004, floor * 3):
            heard, quiet = True, 0
        elif heard:
            quiet += 1
            if quiet >= round(silence_seconds * 10):
                break
    return np.concatenate(blocks), heard


def to_wav(samples: np.ndarray) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes(samples.astype(np.int16).tobytes())
    return buf.getvalue()


def load_key(here: Path) -> None:
    """Reads OPENAI_API_KEY from power-hour/.env if it isn't already set. The .env file is git-ignored."""
    env = here / ".env"
    if os.environ.get("OPENAI_API_KEY") or not env.exists():
        return
    for line in env.read_text(encoding="utf-8").splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"'))


SYSTEM = """You are the desk robot in an outreach power hour for Monarch, recruiting insurance agencies.
The user cold-prospects agency owners and books meetings. Answer out loud: two or three short sentences, no lists,
no markdown. If asked what to say, give one natural opener or follow-up line they can use right now.
Monarch outreach rules: never promise shared leads or booked appointments, never claim an agency won't have to switch
carriers, never invent offers, numbers or calendar times. If you don't know a fact, say so."""


class Ears:
    """Microphone + OpenAI transcription + OpenAI answers. Needs OPENAI_API_KEY."""

    def __init__(self):
        from openai import OpenAI
        self.client = OpenAI(timeout=30, max_retries=1)
        self.stt = os.getenv("OPENAI_TRANSCRIBE_MODEL", "gpt-4o-mini-transcribe")
        self.llm = os.getenv("OPENAI_MODEL", "gpt-5-mini")

    def listen(self) -> str:
        import sounddevice as sd
        with sd.InputStream(samplerate=RATE, channels=1, dtype="int16", blocksize=BLOCK) as stream:
            samples, heard = record(lambda: stream.read(BLOCK)[0][:, 0].copy())
        if not heard:
            return ""
        r = self.client.audio.transcriptions.create(
            model=self.stt, file=("speech.wav", to_wav(samples), "audio/wav"), language="en",
            prompt="Outreach log: no answer, left a voicemail, messaged on LinkedIn, emailed, they replied, "
                   "booked a meeting, skip, what should I say.")
        return r.text.strip()

    def answer(self, question: str, account: dict) -> str:
        r = self.client.responses.create(model=self.llm, store=False, instructions=SYSTEM,
                                         input=f"Current account: {account}\n\nThey asked: {question}")
        return r.output_text.strip()
