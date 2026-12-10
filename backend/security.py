"""Security primitives for SprintFlow AI.

- Salted PBKDF2-HMAC-SHA256 password hashing (260,000 iterations) with constant-time compare.
- Dependency-free HS256 JWT signing / verification.
- Sliding-window per-IP rate limiter.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import secrets
import threading
import time
from collections import defaultdict, deque
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env")

PBKDF2_ITERATIONS = 260_000
HASH_ALGO = "pbkdf2_sha256"

_JWT_SECRET = os.getenv("JWT_SECRET") or ""
if len(_JWT_SECRET) < 32:
    # Ephemeral secret keeps dev usable, but tokens will not survive a restart.
    _JWT_SECRET = secrets.token_urlsafe(48)
    print("[security] WARNING: JWT_SECRET missing/short in backend/.env - using an ephemeral secret.")

JWT_TTL_SECONDS = int(os.getenv("JWT_TTL_SECONDS", str(12 * 60 * 60)))


# ---------------------------------------------------------------------------
# Password hashing
# ---------------------------------------------------------------------------
def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, PBKDF2_ITERATIONS)
    return f"{HASH_ALGO}${PBKDF2_ITERATIONS}${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        algo, iterations, salt_hex, hash_hex = stored_hash.split("$")
        if algo != HASH_ALGO:
            return False
        digest = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), bytes.fromhex(salt_hex), int(iterations)
        )
        return hmac.compare_digest(digest.hex(), hash_hex)
    except (ValueError, TypeError):
        return False


def generate_verification_code() -> str:
    """Return a cryptographically random 6-digit numeric OTP string."""
    return f"{secrets.randbelow(1_000_000):06d}"


def hash_verification_code(code: str) -> str:
    """Hash a short-lived verification code with a 16-byte random salt."""
    salt = os.urandom(16)
    digest = hashlib.sha256(salt + code.encode("utf-8")).hexdigest()
    return f"sha256${salt.hex()}${digest}"


def verify_verification_code(code: str, stored_hash: str) -> bool:
    """Verify a verification code in constant time against a salted SHA-256 hash."""
    try:
        algo, salt_hex, hash_hex = stored_hash.split("$")
        if algo != "sha256":
            return False
        digest = hashlib.sha256(bytes.fromhex(salt_hex) + code.encode("utf-8")).hexdigest()
        return hmac.compare_digest(digest, hash_hex)
    except (ValueError, TypeError):
        return False


# ---------------------------------------------------------------------------
# JWT (HS256)
# ---------------------------------------------------------------------------
def _b64url_encode(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _b64url_decode(segment: str) -> bytes:
    padding = "=" * (-len(segment) % 4)
    return base64.urlsafe_b64decode(segment + padding)


class TokenError(Exception):
    pass


def create_access_token(user: dict) -> str:
    now = int(time.time())
    payload = {
        "sub": str(user["id"]),
        "role": user["role"],
        "organization_id": user.get("organization_id"),
        "email": user["email"],
        "full_name": user["full_name"],
        "onboarding_step": user["onboarding_step"],
        "iat": now,
        "exp": now + JWT_TTL_SECONDS,
    }
    header = {"alg": "HS256", "typ": "JWT"}
    signing_input = (
        _b64url_encode(json.dumps(header, separators=(",", ":")).encode())
        + "."
        + _b64url_encode(json.dumps(payload, separators=(",", ":")).encode())
    )
    signature = hmac.new(_JWT_SECRET.encode(), signing_input.encode(), hashlib.sha256).digest()
    return signing_input + "." + _b64url_encode(signature)


def decode_access_token(token: str) -> dict:
    try:
        header_b64, payload_b64, sig_b64 = token.split(".")
    except ValueError as exc:
        raise TokenError("Malformed token") from exc
    try:
        header = json.loads(_b64url_decode(header_b64))
        if header.get("alg") != "HS256":
            raise TokenError("Unsupported token algorithm")
        expected = hmac.new(
            _JWT_SECRET.encode(), f"{header_b64}.{payload_b64}".encode(), hashlib.sha256
        ).digest()
        if not hmac.compare_digest(expected, _b64url_decode(sig_b64)):
            raise TokenError("Invalid token signature")
        payload = json.loads(_b64url_decode(payload_b64))
    except (ValueError, json.JSONDecodeError) as exc:
        raise TokenError("Malformed token") from exc
    if int(payload.get("exp", 0)) < int(time.time()):
        raise TokenError("Token expired")
    return payload


# ---------------------------------------------------------------------------
# Sliding-window rate limiter
# ---------------------------------------------------------------------------
class SlidingWindowRateLimiter:
    def __init__(self, max_requests: int, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def allow(self, key: str) -> tuple[bool, int]:
        """Returns (allowed, retry_after_seconds)."""
        now = time.monotonic()
        with self._lock:
            hits = self._hits[key]
            while hits and now - hits[0] > self.window_seconds:
                hits.popleft()
            if len(hits) >= self.max_requests:
                retry_after = int(self.window_seconds - (now - hits[0])) + 1
                return False, retry_after
            hits.append(now)
            return True, 0


SECURITY_HEADERS = {
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Cache-Control": "no-store",
}
