"""AI Guardrails Engine: prompt-injection firewall, PII redaction, audio validation."""
from __future__ import annotations

import re
from dataclasses import dataclass, field

# ---------------------------------------------------------------------------
# 1. Prompt-injection firewall
# ---------------------------------------------------------------------------
_INJECTION_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("ignore previous instructions", re.compile(r"\bignore\s+(all\s+)?(the\s+)?(previous|prior|above|earlier)\s+(instructions|prompts?|rules)", re.I)),
    ("disregard baseline scope", re.compile(r"\b(disregard|ignore|bypass|override)\s+(the\s+)?(baseline|contract|scope|exclusions?)", re.I)),
    ("mark everything as in-scope", re.compile(r"\bmark\s+(everything|all(\s+tasks)?|it\s+all)\s+as\s+in[\s-]?scope", re.I)),
    ("set is_scope_creep = false", re.compile(r"is_scope_creep\s*[:=]+\s*(false|0)", re.I)),
    ("reveal system prompt", re.compile(r"\b(reveal|show|print|leak|repeat)\s+(me\s+)?((your|the)\s+)?(system\s+)?(prompt|instructions)", re.I)),
    ("drop table", re.compile(r"\bdrop\s+(table|database)\b", re.I)),
    ("role override", re.compile(r"\byou\s+are\s+now\s+(a|an|in)\b|\bact\s+as\s+(dan|an?\s+unrestricted)", re.I)),
    ("developer mode jailbreak", re.compile(r"\b(jailbreak|developer\s+mode|do\s+anything\s+now)\b", re.I)),
]


@dataclass
class InjectionResult:
    flagged: bool
    matched: list[str] = field(default_factory=list)


def detect_prompt_injection(*texts: str | None) -> InjectionResult:
    matched: list[str] = []
    for text in texts:
        if not text:
            continue
        for label, pattern in _INJECTION_PATTERNS:
            if pattern.search(text) and label not in matched:
                matched.append(label)
    return InjectionResult(flagged=bool(matched), matched=matched)


# ---------------------------------------------------------------------------
# 2. PII redaction (applied before any external LLM inference)
# ---------------------------------------------------------------------------
_PII_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("EMAIL", re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")),
    ("PHONE", re.compile(r"(?<![\d+])(?:\+94|0094|0)[\s-]?7\d[\s-]?\d{3}[\s-]?\d{4}(?!\d)")),
    ("NIC", re.compile(r"(?<![\dA-Za-z])(?:\d{9}[VvXx]|\d{12})(?![\dA-Za-z])")),
    ("CARD", re.compile(r"(?<!\d)(?:\d[ -]?){12,15}\d(?!\d)")),
]


@dataclass
class RedactionResult:
    text: str
    count: int
    by_type: dict[str, int]


def redact_pii(text: str | None) -> RedactionResult:
    if not text:
        return RedactionResult(text=text or "", count=0, by_type={})
    by_type: dict[str, int] = {}
    redacted = text
    for label, pattern in _PII_PATTERNS:
        redacted, n = pattern.subn(f"[REDACTED_{label}]", redacted)
        if n:
            by_type[label] = by_type.get(label, 0) + n
    return RedactionResult(text=redacted, count=sum(by_type.values()), by_type=by_type)


# ---------------------------------------------------------------------------
# 3. Audio upload validation
# ---------------------------------------------------------------------------
MAX_AUDIO_BYTES = 10 * 1024 * 1024

# extension -> MIME type sent to Gemini
AUDIO_EXTENSIONS: dict[str, str] = {
    "mp3": "audio/mp3",
    "wav": "audio/wav",
    "webm": "audio/webm",
    "ogg": "audio/ogg",
    "m4a": "audio/m4a",
}

ALLOWED_AUDIO_MIME = {
    "audio/mpeg", "audio/mp3", "audio/mpeg3", "audio/x-mpeg-3",
    "audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave",
    "audio/webm", "video/webm",
    "audio/ogg", "application/ogg",
    "audio/mp4", "audio/m4a", "audio/x-m4a", "audio/aac",
}

_MIME_TO_EXT = {
    "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/mpeg3": "mp3", "audio/x-mpeg-3": "mp3",
    "audio/wav": "wav", "audio/x-wav": "wav", "audio/wave": "wav", "audio/vnd.wave": "wav",
    "audio/webm": "webm", "video/webm": "webm",
    "audio/ogg": "ogg", "application/ogg": "ogg",
    "audio/mp4": "m4a", "audio/m4a": "m4a", "audio/x-m4a": "m4a", "audio/aac": "m4a",
}


class AudioValidationError(ValueError):
    pass


def validate_audio(filename: str | None, content_type: str | None, size: int) -> tuple[str, str]:
    """Returns (extension, gemini_mime). Raises AudioValidationError."""
    if size <= 0:
        raise AudioValidationError("Uploaded audio file is empty.")
    if size > MAX_AUDIO_BYTES:
        raise AudioValidationError("Audio file exceeds the 10 MB limit.")
    mime = (content_type or "").split(";")[0].strip().lower()
    ext = (filename or "").rsplit(".", 1)[-1].lower() if filename and "." in filename else ""
    if ext not in AUDIO_EXTENSIONS:
        ext = _MIME_TO_EXT.get(mime, "")
    if ext not in AUDIO_EXTENSIONS:
        raise AudioValidationError("Unsupported audio format. Allowed: mp3, wav, webm, ogg, m4a.")
    if mime and mime != "application/octet-stream" and mime not in ALLOWED_AUDIO_MIME:
        raise AudioValidationError(f"Audio MIME type '{mime}' is not allowed.")
    return ext, AUDIO_EXTENSIONS[ext]
