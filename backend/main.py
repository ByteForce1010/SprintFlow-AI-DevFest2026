"""SprintFlow AI — FastAPI backend.

Run (Windows):  backend\\venv\\Scripts\\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8001
"""
from __future__ import annotations

import os
import re
import secrets
import time
import uuid
from datetime import date, datetime, timedelta
from decimal import Decimal
from pathlib import Path
from typing import Literal, Optional

import mysql.connector
import requests
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from pydantic import BaseModel, Field

import ai_service
import email_service
import guardrails
from database import execute, fetch_all, fetch_one, transaction
from security import (
    SECURITY_HEADERS,
    SlidingWindowRateLimiter,
    TokenError,
    create_access_token,
    decode_access_token,
    generate_verification_code,
    hash_password,
    hash_verification_code,
    verify_password,
    verify_verification_code,
)

BASE_DIR = Path(__file__).resolve().parent
load_dotenv(dotenv_path=BASE_DIR / ".env")
UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

ROLES_ORG = ("PROJECT_MANAGER", "DEVELOPER")
ROLE_TAGS = ai_service.ROLE_TAGS
SPECIALTIES = ["Frontend", "Backend", "Full-Stack", "Mobile", "Database", "DevOps", "QA"]
EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")
ORG_CODE_RE = re.compile(r"^[A-Z0-9-]{3,32}$")
URL_RE = re.compile(r"^https?://[^\s]{4,490}$")
OTP_RE = re.compile(r"^\d{6}$")
RESET_CODE_TTL_MINUTES = 10
RESET_CODE_MAX_ATTEMPTS = 5

app = FastAPI(title="SprintFlow AI API", version="1.0.0")
rate_limiter = SlidingWindowRateLimiter(int(os.getenv("RATE_LIMIT_PER_MIN", "120")), 60)
reset_rate_limiter = SlidingWindowRateLimiter(5, 600)
_reset_table_ready = False


# ---------------------------------------------------------------------------
# Middleware: rate limiting + security headers (CORS added last => outermost)
# ---------------------------------------------------------------------------
@app.middleware("http")
async def security_middleware(request: Request, call_next):
    if request.method != "OPTIONS":
        ip = request.client.host if request.client else "unknown"
        allowed, retry_after = rate_limiter.allow(ip)
        if not allowed:
            response = JSONResponse(
                {"detail": "Too many requests. Please slow down."},
                status_code=429,
                headers={"Retry-After": str(retry_after)},
            )
            response.headers.update(SECURITY_HEADERS)
            return response
    response = await call_next(request)
    for key, value in SECURITY_HEADERS.items():
        response.headers.setdefault(key, value)
    return response


EXTRA_ORIGINS = [o.strip() for o in os.getenv("ALLOWED_ORIGINS", "").split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", *EXTRA_ORIGINS],
    allow_origin_regex=r"^https?://(localhost|127\.0\.0\.1)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.exception_handler(mysql.connector.Error)
async def mysql_error_handler(_: Request, exc: mysql.connector.Error):
    print(f"[db] {exc}")
    return JSONResponse({"detail": "Database error. Check MySQL is running and backend/.env credentials."}, status_code=503)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
BOOL_KEYS = {
    "is_scope_creep", "is_client_visible", "ai_processed", "is_completed", "is_active",
    "injection_flagged", "human_approval_required", "locked", "has_audio",
}


def clean(r: dict | None) -> dict | None:
    if r is None:
        return None
    out = {}
    for k, v in r.items():
        if isinstance(v, Decimal):
            v = float(v)
        elif k in BOOL_KEYS and v is not None:
            v = bool(v)
        out[k] = v
    return out


def clean_all(rs: list[dict]) -> list[dict]:
    return [clean(r) for r in rs]  # type: ignore[misc]


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def log_security(user_id: int | None, event_type: str, ip: str, details: str = "") -> None:
    try:
        execute(
            "INSERT INTO security_audit_logs (user_id, event_type, ip_address, details) VALUES (%s, %s, %s, %s)",
            (user_id, event_type, ip[:64], details[:500]),
        )
    except mysql.connector.Error as exc:
        print(f"[security-log] failed: {exc}")


def log_ai(
    *, org_id, project_id, user_id, action_type: str, model_used: str | None = None, pii: int = 0,
    injection: bool = False, human_gate: bool = False, latency_ms: int = 0, status: str = "SUCCESS", notes: str = "",
) -> None:
    execute(
        """INSERT INTO ai_audit_logs (organization_id, project_id, user_id, action_type, model_used, pii_redacted_count,
           injection_flagged, human_approval_required, latency_ms, status, notes)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
        (org_id, project_id, user_id, action_type, model_used, pii, int(injection), int(human_gate),
         max(0, latency_ms), status, notes[:500]),
    )


USER_COLUMNS = "id, organization_id, full_name, email, role, onboarding_step, specialty, company_name, is_active"


def public_user(user: dict) -> dict:
    org = None
    if user.get("organization_id"):
        org = fetch_one("SELECT id, name, org_code, industry, city_country FROM organizations WHERE id = %s", (user["organization_id"],))
    return {
        "id": user["id"],
        "full_name": user["full_name"],
        "email": user["email"],
        "role": user["role"],
        "onboarding_step": user["onboarding_step"],
        "organization_id": user.get("organization_id"),
        "specialty": user.get("specialty"),
        "company_name": user.get("company_name"),
        "organization": org,
    }


def auth_response(user_id: int) -> dict:
    user = fetch_one(f"SELECT {USER_COLUMNS} FROM users WHERE id = %s", (user_id,))
    assert user is not None
    return {"access_token": create_access_token(user), "token_type": "bearer", "user": public_user(user)}


bearer_scheme = HTTPBearer(auto_error=False)


def get_current_user(creds: HTTPAuthorizationCredentials | None = Depends(bearer_scheme)) -> dict:
    if creds is None or not creds.credentials:
        raise HTTPException(401, "Not authenticated")
    try:
        payload = decode_access_token(creds.credentials)
    except TokenError as exc:
        raise HTTPException(401, str(exc)) from exc
    user = fetch_one(f"SELECT {USER_COLUMNS} FROM users WHERE id = %s", (int(payload["sub"]),))
    if not user or not user["is_active"]:
        raise HTTPException(401, "Account not found or disabled")
    return user


def require_roles(*roles: str):
    def dependency(request: Request, user: dict = Depends(get_current_user)) -> dict:
        if user["onboarding_step"] != "COMPLETED" or user["role"] not in roles:
            log_security(user["id"], "ACCESS_DENIED", client_ip(request),
                         f"{request.method} {request.url.path} as role={user['role']}")
            raise HTTPException(403, "You do not have permission to access this resource")
        if user["role"] in ROLES_ORG and not user["organization_id"]:
            raise HTTPException(403, "No organization linked to this account")
        return user
    return dependency


PM_ONLY = require_roles("PROJECT_MANAGER")
DEV_ONLY = require_roles("DEVELOPER")
CLIENT_ONLY = require_roles("CLIENT")
TEAM = require_roles("PROJECT_MANAGER", "DEVELOPER")


def get_org_project(project_id: int, user: dict) -> dict:
    project = fetch_one("SELECT * FROM projects WHERE id = %s AND organization_id = %s", (project_id, user["organization_id"]))
    if not project:
        raise HTTPException(404, "Project not found")
    return project


def get_client_project(project_id: int, user: dict) -> dict:
    project = fetch_one("SELECT * FROM projects WHERE id = %s AND client_id = %s", (project_id, user["id"]))
    if project:
        return project
    if user.get("organization_id"):
        has_assigned = fetch_one("SELECT 1 AS ok FROM projects WHERE client_id = %s LIMIT 1", (user["id"],))
        if not has_assigned:
            project = fetch_one(
                "SELECT * FROM projects WHERE id = %s AND organization_id = %s",
                (project_id, user["organization_id"]),
            )
            if project:
                return project
    raise HTTPException(404, "Project not found")


TASK_SELECT = """
SELECT t.*, u.full_name AS assignee_name, a.approval_status AS alert_status
FROM sprint_tasks t
LEFT JOIN users u ON u.id = t.assigned_dev_id
LEFT JOIN scope_alerts a ON a.id = t.scope_alert_id
"""


def serialize_task(t: dict) -> dict:
    task = clean(t) or {}
    task["locked"] = bool(task.get("is_scope_creep")) and task.get("alert_status") != "APPROVED"
    return task


def project_tasks(project_id: int) -> list[dict]:
    rows = fetch_all(
        TASK_SELECT + " WHERE t.project_id = %s ORDER BY FIELD(t.priority, 'High', 'Medium', 'Low'), t.created_at DESC",
        (project_id,),
    )
    return [serialize_task(r) for r in rows]


def compute_progress(tasks: list[dict]) -> dict:
    active = [t for t in tasks if not t["is_scope_creep"]]
    total = sum(float(t["estimated_hours"]) for t in active)
    earned = sum(float(t["estimated_hours"]) * (100 if t["status"] == "DONE" else int(t["completion_pct"])) / 100 for t in active)
    return {
        "total_hours": round(total, 2),
        "earned_hours": round(earned, 2),
        "remaining_hours": round(max(total - earned, 0), 2),
        "progress_pct": int(round(earned / total * 100)) if total else 0,
        "task_count": len(active),
        "done_count": sum(1 for t in active if t["status"] == "DONE"),
    }


def schedule_health(project: dict, progress_pct: int) -> int:
    deadline = project.get("target_deadline")
    created = project.get("created_at")
    if not deadline or not created:
        return progress_pct
    start = created.date() if isinstance(created, datetime) else created
    total_days = (deadline - start).days
    if total_days <= 0:
        return progress_pct
    expected = min(100.0, max(1.0, (date.today() - start).days / total_days * 100))
    return int(min(100, round(progress_pct / expected * 100)))


def refresh_contract_status(project_id: int) -> None:
    open_alerts = fetch_one(
        "SELECT COUNT(*) AS n FROM scope_alerts WHERE project_id = %s AND approval_status IN ('PENDING_PM_REVIEW', 'SENT_TO_CLIENT')",
        (project_id,),
    )
    status = "SCOPE_REVIEW" if open_alerts and open_alerts["n"] else "ON_TRACK"
    execute("UPDATE projects SET contract_status = %s WHERE id = %s AND contract_status <> 'COMPLETED'", (status, project_id))


def activity_feed(project_id: int, limit: int = 12) -> list[dict]:
    events: list[dict] = []
    for r in fetch_all("SELECT title, created_at, is_scope_creep FROM sprint_tasks WHERE project_id = %s ORDER BY created_at DESC LIMIT 6", (project_id,)):
        events.append({"type": "SCOPE_CREEP_TASK" if r["is_scope_creep"] else "TASK", "text": f"Task added: {r['title']}", "created_at": r["created_at"]})
    for r in fetch_all(
        """SELECT v.source_channel, v.raw_notes, v.created_at, u.full_name FROM voice_notes v
           LEFT JOIN users u ON u.id = v.uploaded_by WHERE v.project_id = %s ORDER BY v.created_at DESC LIMIT 6""",
        (project_id,),
    ):
        who = r["full_name"] or "Someone"
        label = {"PM_UPLOAD": "uploaded meeting notes for AI analysis", "CLIENT_PORTAL": "sent a voice note / request",
                 "DEV_STANDUP": "posted a standup update"}[r["source_channel"]]
        snippet = (r["raw_notes"] or "").strip()
        events.append({"type": r["source_channel"], "text": f"{who} {label}" + (f": \"{snippet[:90]}{'...' if len(snippet) > 90 else ''}\"" if r["source_channel"] == "DEV_STANDUP" and snippet else ""), "created_at": r["created_at"]})
    for r in fetch_all("SELECT title, approval_status, extra_hours, created_at FROM scope_alerts WHERE project_id = %s ORDER BY created_at DESC LIMIT 5", (project_id,)):
        events.append({"type": "SCOPE_ALERT", "text": f"Scope alert '{r['title']}' (+{float(r['extra_hours']):.1f} hrs) - {r['approval_status'].replace('_', ' ').title()}", "created_at": r["created_at"]})
    for r in fetch_all("SELECT topic, status, created_at FROM meeting_requests WHERE project_id = %s ORDER BY created_at DESC LIMIT 4", (project_id,)):
        events.append({"type": "MEETING", "text": f"Meeting '{r['topic']}' - {r['status'].title()}", "created_at": r["created_at"]})
    events.sort(key=lambda e: e["created_at"], reverse=True)
    return events[:limit]


# ---------------------------------------------------------------------------
# Request models
# ---------------------------------------------------------------------------
class SignupIn(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str = Field(max_length=190)
    password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: str = Field(max_length=190)
    password: str = Field(min_length=1, max_length=128)


class GoogleAuthIn(BaseModel):
    credential: Optional[str] = Field(default=None, min_length=20, max_length=8192)
    access_token: Optional[str] = Field(default=None, min_length=20, max_length=4096)
    intent: Literal["signin", "signup"] = "signin"


class ForgotPasswordRequestIn(BaseModel):
    email: str = Field(max_length=190)


class ForgotPasswordVerifyIn(BaseModel):
    email: str = Field(max_length=190)
    code: str = Field(min_length=6, max_length=6)


class ForgotPasswordConfirmIn(BaseModel):
    email: str = Field(max_length=190)
    code: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)


class AccountTypeIn(BaseModel):
    account_type: Literal["ORGANIZATION", "CLIENT"]
    company_name: Optional[str] = Field(default=None, max_length=150)
    org_code: Optional[str] = Field(default=None, max_length=32)


class OrganizationIn(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    org_code: str = Field(min_length=3, max_length=32)
    address: str = Field(min_length=3, max_length=255)
    city_country: str = Field(min_length=2, max_length=120)
    phone: str = Field(min_length=6, max_length=40)
    industry: str = Field(min_length=2, max_length=80)
    website: Optional[str] = Field(default=None, max_length=255)
    team_size: Optional[str] = Field(default=None, max_length=20)


class JoinOrgIn(BaseModel):
    org_code: str = Field(min_length=3, max_length=32)


class RoleIn(BaseModel):
    role: Literal["PROJECT_MANAGER", "DEVELOPER"]
    specialty: Optional[str] = None


class LinkOrgIn(BaseModel):
    org_code: str = Field(min_length=3, max_length=32)
    company_name: Optional[str] = Field(default=None, max_length=150)


class ProjectIn(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    description: Optional[str] = Field(default=None, max_length=4000)
    client_id: Optional[int] = None
    target_deadline: Optional[date] = None
    baseline_scope_summary: str = Field(min_length=10, max_length=8000)
    explicit_exclusions: Optional[str] = Field(default=None, max_length=4000)
    scope_items: list[str] = Field(default_factory=list, max_length=60)


class ProjectClientPatch(BaseModel):
    client_id: Optional[int] = None


class TaskIn(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: Optional[str] = Field(default=None, max_length=4000)
    role_tag: Literal["Frontend", "Backend", "Database", "QA", "DevOps", "Mobile", "Full-Stack"] = "Backend"
    estimated_hours: float = Field(default=4, gt=0, le=200)
    priority: Literal["High", "Medium", "Low"] = "Medium"
    assigned_dev_id: Optional[int] = None
    is_client_visible: bool = True


class TaskPatchPM(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    description: Optional[str] = Field(default=None, max_length=4000)
    assigned_dev_id: Optional[int] = None
    status: Optional[Literal["TODO", "IN_PROGRESS", "DONE"]] = None
    priority: Optional[Literal["High", "Medium", "Low"]] = None
    estimated_hours: Optional[float] = Field(default=None, gt=0, le=200)
    is_client_visible: Optional[bool] = None


class TaskPatchDev(BaseModel):
    status: Optional[Literal["TODO", "IN_PROGRESS", "DONE"]] = None
    completion_pct: Optional[int] = Field(default=None, ge=0, le=100)
    dev_notes: Optional[str] = Field(default=None, max_length=4000)
    claim: bool = False


class ScopeItemPatch(BaseModel):
    is_completed: bool


class MeetingDecisionIn(BaseModel):
    action: Literal["CONFIRM", "DECLINE"]
    meeting_link: Optional[str] = Field(default=None, max_length=500)


class AlertEmailIn(BaseModel):
    drafted_client_email: str = Field(min_length=20, max_length=8000)


class StandupNoteIn(BaseModel):
    note: str = Field(min_length=3, max_length=2000)
    blockers: Optional[str] = Field(default=None, max_length=1000)


class ClientDecisionIn(BaseModel):
    decision: Literal["APPROVE", "DECLINE"]


class MeetingRequestIn(BaseModel):
    topic: str = Field(min_length=3, max_length=200)
    notes: Optional[str] = Field(default=None, max_length=2000)
    requested_datetime: datetime


# ---------------------------------------------------------------------------
# Health
# ---------------------------------------------------------------------------
@app.get("/health")
def health():
    fetch_one("SELECT 1 AS ok")
    return {"status": "ok", "database": "connected", "ai_configured": bool(os.getenv("GEMINI_API_KEY"))}


# ---------------------------------------------------------------------------
# Authentication
# ---------------------------------------------------------------------------
@app.post("/auth/signup", status_code=201)
def signup(body: SignupIn, request: Request):
    email = body.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(422, "Please enter a valid email address")
    if body.password != body.confirm_password:
        raise HTTPException(422, "Passwords do not match")
    if fetch_one("SELECT id FROM users WHERE email = %s", (email,)):
        return JSONResponse(
            {
                "detail": "An account with this email already exists. Please sign in instead.",
                "code": "ACCOUNT_EXISTS",
                "email": email,
            },
            status_code=409,
        )
    user_id = execute(
        "INSERT INTO users (full_name, email, password_hash, role, onboarding_step) VALUES (%s, %s, %s, 'PENDING', 'SELECT_TYPE')",
        (body.full_name.strip(), email, hash_password(body.password)),
    )
    log_security(user_id, "USER_REGISTERED", client_ip(request), email)
    return auth_response(user_id)


@app.post("/auth/login")
def login(body: LoginIn, request: Request):
    email = body.email.strip().lower()
    user = fetch_one("SELECT id, password_hash, is_active FROM users WHERE email = %s", (email,))
    if not user or not verify_password(body.password, user["password_hash"]):
        if user:
            execute("UPDATE users SET failed_login_attempts = failed_login_attempts + 1 WHERE id = %s", (user["id"],))
        log_security(user["id"] if user else None, "LOGIN_FAILED", client_ip(request), email)
        raise HTTPException(401, "Invalid email or password")
    if not user["is_active"]:
        raise HTTPException(403, "This account has been disabled")
    execute("UPDATE users SET failed_login_attempts = 0, last_login_at = NOW() WHERE id = %s", (user["id"],))
    log_security(user["id"], "LOGIN_SUCCESS", client_ip(request), email)
    return auth_response(user["id"])


def _verify_google_id_token(credential: str, client_id: str) -> dict:
    try:
        info = google_id_token.verify_oauth2_token(credential, google_requests.Request(), client_id)
    except Exception as exc:
        raise HTTPException(401, "Invalid or expired Google sign-in token. Please try again.") from exc
    if info.get("iss") not in ("accounts.google.com", "https://accounts.google.com"):
        raise HTTPException(401, "Invalid Google token issuer.")
    email = (info.get("email") or "").strip().lower()
    if info.get("email_verified") is not True or not EMAIL_RE.match(email):
        raise HTTPException(401, "Google account email must be verified.")
    return info


def _verify_google_access_token(access_token: str, client_id: str) -> dict:
    try:
        ti = requests.get(
            "https://oauth2.googleapis.com/tokeninfo",
            params={"access_token": access_token},
            timeout=10,
        )
    except Exception as exc:
        raise HTTPException(502, "Could not reach Google to verify your sign-in token.") from exc
    if ti.status_code != 200:
        raise HTTPException(401, "Invalid or expired Google access token. Please try again.")
    ti_data = ti.json()
    aud = str(ti_data.get("aud") or ti_data.get("issued_to") or "")
    azp = str(ti_data.get("azp") or "")
    if client_id not in (aud, azp):
        raise HTTPException(401, "Google access token was not issued for this application.")

    try:
        ui = requests.get(
            "https://openidconnect.googleapis.com/v1/userinfo",
            headers={"Authorization": f"Bearer {access_token}"},
            timeout=10,
        )
    except Exception as exc:
        raise HTTPException(502, "Could not retrieve your Google profile information.") from exc
    if ui.status_code != 200:
        raise HTTPException(401, "Could not verify Google account profile.")
    info = ui.json()
    email = (info.get("email") or "").strip().lower()
    verified = info.get("email_verified") in (True, "true", "True")
    if not verified or not EMAIL_RE.match(email):
        raise HTTPException(401, "Google account email must be verified.")
    return {
        "email": email,
        "email_verified": True,
        "name": info.get("name"),
        "sub": info.get("sub"),
    }


def _get_google_client_id() -> str:
    client_id = (os.getenv("GOOGLE_CLIENT_ID") or "").strip()
    if not client_id:
        load_dotenv(dotenv_path=BASE_DIR / ".env", override=False)
        client_id = (os.getenv("GOOGLE_CLIENT_ID") or "").strip()
    return client_id


@app.get("/auth/google/config")
def google_auth_config():
    client_id = _get_google_client_id()
    return {"enabled": bool(client_id), "client_id": client_id}


@app.post("/auth/google")
def google_auth(body: GoogleAuthIn, request: Request):
    client_id = _get_google_client_id()
    if not client_id:
        raise HTTPException(503, "Google Sign-In is not configured yet. Set GOOGLE_CLIENT_ID in backend/.env.")
    if body.credential:
        info = _verify_google_id_token(body.credential, client_id)
    elif body.access_token:
        info = _verify_google_access_token(body.access_token, client_id)
    else:
        raise HTTPException(422, "Missing Google credential or access token.")
    email = info["email"].strip().lower()
    full_name = (info.get("name") or email.split("@")[0]).strip()[:120] or "SprintFlow User"
    google_sub = str(info.get("sub") or "")

    user = fetch_one("SELECT id, is_active FROM users WHERE email = %s", (email,))
    if user:
        if body.intent == "signup":
            log_security(user["id"], "GOOGLE_SIGNUP_DUPLICATE", client_ip(request), email)
            return JSONResponse(
                {
                    "detail": "An account with this Google email already exists. Please sign in instead.",
                    "code": "ACCOUNT_EXISTS",
                    "email": email,
                },
                status_code=409,
            )
        if not user["is_active"]:
            raise HTTPException(403, "This account has been disabled")
        execute("UPDATE users SET failed_login_attempts = 0, last_login_at = NOW() WHERE id = %s", (user["id"],))
        log_security(user["id"], "GOOGLE_LOGIN_SUCCESS", client_ip(request), f"{email};intent={body.intent}")
        return auth_response(user["id"])

    user_id = execute(
        """INSERT INTO users (full_name, email, password_hash, role, onboarding_step, last_login_at)
           VALUES (%s, %s, %s, 'PENDING', 'SELECT_TYPE', NOW())""",
        (full_name, email, hash_password(secrets.token_urlsafe(32))),
    )
    log_security(user_id, "GOOGLE_USER_REGISTERED", client_ip(request), f"{email};sub={google_sub[:40]}")
    return auth_response(user_id)


@app.get("/auth/me")
def me(user: dict = Depends(get_current_user)):
    return auth_response(user["id"])


def _ensure_reset_table() -> None:
    global _reset_table_ready
    if _reset_table_ready:
        return
    execute(
        """CREATE TABLE IF NOT EXISTS password_reset_codes (
               id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
               user_id     INT UNSIGNED NOT NULL,
               email       VARCHAR(190) NOT NULL,
               code_hash   VARCHAR(128) NOT NULL,
               attempts    INT UNSIGNED NOT NULL DEFAULT 0,
               expires_at  DATETIME NOT NULL,
               used_at     DATETIME NULL,
               created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
               PRIMARY KEY (id),
               KEY idx_reset_user_active (user_id, used_at, expires_at),
               KEY idx_reset_email (email, created_at),
               CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
           ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"""
    )
    _reset_table_ready = True


def _validate_active_reset_code(email: str, raw_code: str, request: Request) -> dict:
    if not EMAIL_RE.match(email):
        raise HTTPException(422, "Please enter a valid email address")
    code = raw_code.strip()
    if not OTP_RE.match(code):
        raise HTTPException(422, "Verification code must be 6 digits")
    _ensure_reset_table()
    row = fetch_one(
        """SELECT * FROM password_reset_codes
           WHERE email = %s AND used_at IS NULL AND expires_at > NOW()
           ORDER BY id DESC LIMIT 1""",
        (email,),
    )
    if not row:
        raise HTTPException(400, "Verification code is invalid or expired. Please request a new code.")
    if row["attempts"] >= RESET_CODE_MAX_ATTEMPTS:
        raise HTTPException(429, "Too many incorrect attempts. Please request a new verification code.")
    if not verify_verification_code(code, row["code_hash"]):
        execute("UPDATE password_reset_codes SET attempts = attempts + 1 WHERE id = %s", (row["id"],))
        log_security(row["user_id"], "PASSWORD_RESET_FAILED", client_ip(request), email)
        remaining = max(0, RESET_CODE_MAX_ATTEMPTS - (row["attempts"] + 1))
        raise HTTPException(
            400,
            f"Invalid verification code. {remaining} attempt(s) remaining."
            if remaining > 0
            else "Too many incorrect attempts. Please request a new verification code.",
        )
    return row


@app.post("/auth/forgot-password/request")
def forgot_password_request(body: ForgotPasswordRequestIn, request: Request):
    email = body.email.strip().lower()
    if not EMAIL_RE.match(email):
        raise HTTPException(422, "Please enter a valid email address")
    allowed, retry_after = reset_rate_limiter.allow(f"forgot:{email}")
    if not allowed:
        raise HTTPException(429, f"Too many reset requests. Please try again in {retry_after} seconds.")

    _ensure_reset_table()
    user = fetch_one("SELECT id, full_name, email, is_active FROM users WHERE email = %s", (email,))
    resp: dict = {
        "message": "If an account exists for that email, a 6-digit verification code has been sent.",
        "expires_in_minutes": RESET_CODE_TTL_MINUTES,
        "delivery_mode": "smtp" if email_service.is_smtp_configured() else "dev_preview",
    }
    if user and user["is_active"]:
        code = generate_verification_code()
        code_hash = hash_verification_code(code)
        with transaction() as cur:
            cur.execute("UPDATE password_reset_codes SET used_at = NOW() WHERE user_id = %s AND used_at IS NULL", (user["id"],))
            cur.execute(
                """INSERT INTO password_reset_codes (user_id, email, code_hash, expires_at)
                   VALUES (%s, %s, %s, DATE_ADD(NOW(), INTERVAL %s MINUTE))""",
                (user["id"], email, code_hash, RESET_CODE_TTL_MINUTES),
            )
        try:
            delivery_mode, dev_code = email_service.send_password_reset_code(
                email, user["full_name"], code, RESET_CODE_TTL_MINUTES
            )
        except RuntimeError as exc:
            print(f"[forgot-password] {exc}")
            raise HTTPException(503, "Could not send verification email. Please check SMTP configuration.") from exc
        log_security(user["id"], "PASSWORD_RESET_REQUESTED", client_ip(request), f"{email};mode={delivery_mode}")
        resp["delivery_mode"] = delivery_mode
        if dev_code:
            resp["dev_code"] = dev_code
    return resp


@app.post("/auth/forgot-password/verify")
def forgot_password_verify(body: ForgotPasswordVerifyIn, request: Request):
    _validate_active_reset_code(body.email.strip().lower(), body.code, request)
    return {"verified": True, "message": "Verification code confirmed. Enter your new password."}


@app.post("/auth/forgot-password/confirm")
def forgot_password_confirm(body: ForgotPasswordConfirmIn, request: Request):
    email = body.email.strip().lower()
    if body.new_password != body.confirm_password:
        raise HTTPException(422, "Passwords do not match")
    row = _validate_active_reset_code(email, body.code, request)
    with transaction() as cur:
        cur.execute("UPDATE password_reset_codes SET used_at = NOW() WHERE id = %s AND used_at IS NULL", (row["id"],))
        if cur.rowcount != 1:
            raise HTTPException(400, "Verification code has already been used.")
        cur.execute(
            "UPDATE users SET password_hash = %s, failed_login_attempts = 0 WHERE id = %s",
            (hash_password(body.new_password), row["user_id"]),
        )
    log_security(row["user_id"], "PASSWORD_RESET_COMPLETED", client_ip(request), email)
    return {"message": "Password updated successfully. You can now sign in with your new password."}


# ---------------------------------------------------------------------------
# Onboarding
# ---------------------------------------------------------------------------
def _find_active_org(code: str) -> dict:
    org = fetch_one("SELECT id, name, org_code FROM organizations WHERE org_code = %s AND status = 'ACTIVE'", (code.strip().upper(),))
    if not org:
        raise HTTPException(404, "Workspace code not found")
    return org


@app.post("/onboarding/account-type")
def onboarding_account_type(body: AccountTypeIn, request: Request, user: dict = Depends(get_current_user)):
    if user["role"] != "PENDING" or user["onboarding_step"] == "COMPLETED":
        raise HTTPException(409, "Account type has already been chosen")
    if body.account_type == "ORGANIZATION":
        execute("UPDATE users SET onboarding_step = 'ORG_DETAILS' WHERE id = %s", (user["id"],))
        return auth_response(user["id"])

    org_id = None
    if body.org_code and body.org_code.strip():
        org_id = _find_active_org(body.org_code)["id"]
    execute(
        "UPDATE users SET role = 'CLIENT', onboarding_step = 'COMPLETED', company_name = %s, organization_id = %s WHERE id = %s",
        ((body.company_name or "").strip() or None, org_id, user["id"]),
    )
    log_security(user["id"], "ONBOARDING_COMPLETED", client_ip(request), "role=CLIENT")
    return auth_response(user["id"])


@app.get("/onboarding/org-code-available")
def org_code_available(code: str = Query(min_length=1, max_length=32), _: dict = Depends(get_current_user)):
    normalized = re.sub(r"[^A-Z0-9-]", "", code.strip().upper())[:32]
    valid = bool(ORG_CODE_RE.match(normalized))
    taken = bool(fetch_one("SELECT id FROM organizations WHERE org_code = %s", (normalized,))) if valid else False
    return {"code": normalized, "valid": valid, "available": valid and not taken}


@app.post("/onboarding/organization")
def onboarding_organization(body: OrganizationIn, request: Request, user: dict = Depends(get_current_user)):
    if user["onboarding_step"] not in ("ORG_DETAILS", "SELECT_ROLE"):
        raise HTTPException(409, "Organization details are not expected at this onboarding step")
    code = body.org_code.strip().upper()
    if not ORG_CODE_RE.match(code):
        raise HTTPException(422, "Workspace code must be 3-32 characters: A-Z, 0-9 or '-'")
    if fetch_one("SELECT id FROM organizations WHERE org_code = %s", (code,)):
        raise HTTPException(409, "This workspace code is already taken")
    with transaction() as cur:
        cur.execute(
            """INSERT INTO organizations (name, org_code, address, city_country, phone, industry, website, team_size)
               VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
            (body.name.strip(), code, body.address.strip(), body.city_country.strip(), body.phone.strip(),
             body.industry.strip(), (body.website or "").strip() or None, (body.team_size or "").strip() or None),
        )
        org_id = cur.lastrowid
        cur.execute(
            "UPDATE users SET organization_id = %s, company_name = %s, onboarding_step = 'SELECT_ROLE' WHERE id = %s",
            (org_id, body.name.strip(), user["id"]),
        )
    log_security(user["id"], "ORGANIZATION_REGISTERED", client_ip(request), f"org_code={code}")
    return auth_response(user["id"])


@app.post("/onboarding/join-organization")
def onboarding_join(body: JoinOrgIn, request: Request, user: dict = Depends(get_current_user)):
    if user["onboarding_step"] not in ("ORG_DETAILS", "SELECT_ROLE"):
        raise HTTPException(409, "Joining an organization is not expected at this onboarding step")
    org = _find_active_org(body.org_code)
    execute(
        "UPDATE users SET organization_id = %s, company_name = %s, onboarding_step = 'SELECT_ROLE' WHERE id = %s",
        (org["id"], org["name"], user["id"]),
    )
    log_security(user["id"], "ORGANIZATION_JOINED", client_ip(request), f"org_code={org['org_code']}")
    return auth_response(user["id"])


@app.post("/onboarding/role")
def onboarding_role(body: RoleIn, request: Request, user: dict = Depends(get_current_user)):
    if user["onboarding_step"] != "SELECT_ROLE" or not user["organization_id"]:
        raise HTTPException(409, "Role selection is not expected at this onboarding step")
    specialty = None
    if body.role == "DEVELOPER" and body.specialty:
        if body.specialty not in SPECIALTIES:
            raise HTTPException(422, f"Specialty must be one of {', '.join(SPECIALTIES)}")
        specialty = body.specialty
    execute(
        "UPDATE users SET role = %s, specialty = %s, onboarding_step = 'COMPLETED' WHERE id = %s",
        (body.role, specialty, user["id"]),
    )
    log_security(user["id"], "ONBOARDING_COMPLETED", client_ip(request), f"role={body.role}")
    return auth_response(user["id"])


@app.post("/onboarding/back")
def onboarding_back(user: dict = Depends(get_current_user)):
    if user["onboarding_step"] == "COMPLETED":
        raise HTTPException(409, "Onboarding is already completed")
    if user["onboarding_step"] == "SELECT_ROLE":
        execute(
            "UPDATE users SET onboarding_step = 'ORG_DETAILS', organization_id = NULL, company_name = NULL WHERE id = %s",
            (user["id"],),
        )
    elif user["onboarding_step"] == "ORG_DETAILS":
        execute("UPDATE users SET onboarding_step = 'SELECT_TYPE' WHERE id = %s", (user["id"],))
    return auth_response(user["id"])


# ---------------------------------------------------------------------------
# AI analysis pipeline (shared by PM upload + client inbox processing)
# ---------------------------------------------------------------------------
def _read_upload(audio: UploadFile | None) -> tuple[bytes | None, str | None, str | None]:
    """Returns (bytes, ext, gemini_mime) after guardrail validation."""
    if audio is None or not audio.filename:
        return None, None, None
    data = audio.file.read(guardrails.MAX_AUDIO_BYTES + 1)
    try:
        ext, mime = guardrails.validate_audio(audio.filename, audio.content_type, len(data))
    except guardrails.AudioValidationError as exc:
        raise HTTPException(400, str(exc)) from exc
    return data, ext, mime


def _save_audio(data: bytes, ext: str) -> str:
    name = f"{uuid.uuid4().hex}.{ext}"
    (UPLOAD_DIR / name).write_bytes(data)
    return f"uploads/{name}"


def _guardrail_block(user: dict, project: dict, matched: list[str], request: Request, voice_note_id: int | None = None):
    log_ai(org_id=project["organization_id"], project_id=project["id"], user_id=user["id"], action_type="GUARDRAIL_BLOCK",
           injection=True, status="BLOCKED", notes="Prompt-injection pattern: " + ", ".join(matched))
    log_security(user["id"], "PROMPT_INJECTION_BLOCKED", client_ip(request), ", ".join(matched))
    if voice_note_id:
        execute("UPDATE voice_notes SET guardrail_status = 'BLOCKED' WHERE id = %s", (voice_note_id,))
    raise HTTPException(400, f"Guardrail blocked this input: prompt-injection pattern detected ({', '.join(matched)}).")


def run_analysis(
    *, project: dict, user: dict, request: Request, notes: str, audio_bytes: bytes | None, mime: str | None,
    audio_path: str | None, action_type: str, existing_voice_note_id: int | None = None,
) -> dict:
    injection = guardrails.detect_prompt_injection(notes)
    if injection.flagged:
        _guardrail_block(user, project, injection.matched, request, existing_voice_note_id)

    redaction = guardrails.redact_pii(notes)
    items = [r["feature_name"] for r in fetch_all("SELECT feature_name FROM baseline_scope_items WHERE project_id = %s", (project["id"],))]
    client = fetch_one("SELECT full_name FROM users WHERE id = %s", (project["client_id"],)) if project["client_id"] else None
    org = fetch_one("SELECT name FROM organizations WHERE id = %s", (project["organization_id"],))
    pm = fetch_one("SELECT full_name FROM users WHERE id = %s", (project["pm_id"],)) if project["pm_id"] else None

    started = time.perf_counter()
    try:
        result, model_used = ai_service.analyze_client_update(
            project_name=project["name"],
            baseline_scope=project["baseline_scope_summary"],
            scope_items=items,
            exclusions=project["explicit_exclusions"] or "",
            meeting_notes=redaction.text,
            client_name=client["full_name"] if client else "Valued Client",
            pm_name=(pm or user)["full_name"],
            organization_name=org["name"] if org else "our team",
            audio_bytes=audio_bytes,
            mime_type=mime,
        )
    except ai_service.AIUnavailableError as exc:
        latency = int((time.perf_counter() - started) * 1000)
        log_ai(org_id=project["organization_id"], project_id=project["id"], user_id=user["id"], action_type=action_type,
               pii=redaction.count, latency_ms=latency, status="FAILED", notes=str(exc))
        raise HTTPException(503, "Gemini AI is temporarily unavailable. Please retry in a moment. " + str(exc)[:200]) from exc
    latency = int((time.perf_counter() - started) * 1000)

    alert_payload = None
    with transaction() as cur:
        if existing_voice_note_id:
            voice_note_id = existing_voice_note_id
            cur.execute(
                """UPDATE voice_notes SET transcript_summary = %s, ai_processed = 1, guardrail_status = 'PASSED',
                   admin_minutes_saved = %s WHERE id = %s""",
                (result.transcript_summary, result.admin_minutes_saved, voice_note_id),
            )
        else:
            cur.execute(
                """INSERT INTO voice_notes (project_id, uploaded_by, source_channel, audio_file_path, raw_notes,
                   transcript_summary, ai_processed, guardrail_status, admin_minutes_saved)
                   VALUES (%s, %s, 'PM_UPLOAD', %s, %s, %s, 1, 'PASSED', %s)""",
                (project["id"], user["id"], audio_path, notes or None, result.transcript_summary, result.admin_minutes_saved),
            )
            voice_note_id = cur.lastrowid

        alert_id = None
        if result.scope_creep_detected:
            cur.execute(
                """INSERT INTO scope_alerts (project_id, voice_note_id, title, summary, violated_baseline_clause, extra_hours,
                   confidence_score, drafted_client_email, approval_status)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, 'PENDING_PM_REVIEW')""",
                (project["id"], voice_note_id, (result.scope_creep_title or "Out-of-scope request")[:200],
                 result.scope_creep_summary or "Requests outside the agreed baseline scope.",
                 (result.violated_baseline_clause or "")[:500] or None, min(result.total_extra_hours, 999.99),
                 result.confidence_score, result.drafted_client_email),
            )
            alert_id = cur.lastrowid
            cur.execute("UPDATE projects SET contract_status = 'SCOPE_REVIEW' WHERE id = %s AND contract_status <> 'COMPLETED'", (project["id"],))
            alert_payload = {"id": alert_id, "title": result.scope_creep_title, "extra_hours": result.total_extra_hours,
                             "confidence_score": result.confidence_score, "approval_status": "PENDING_PM_REVIEW"}

        for t in result.tasks:
            cur.execute(
                """INSERT INTO sprint_tasks (project_id, voice_note_id, scope_alert_id, title, description, role_tag,
                   estimated_hours, priority, is_scope_creep, violated_clause, is_client_visible)
                   VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)""",
                (project["id"], voice_note_id, alert_id if t.is_scope_creep else None, t.title, t.description, t.role_tag,
                 t.estimated_hours, t.priority, int(t.is_scope_creep), t.violated_clause or None,
                 int(t.is_client_facing and not t.is_scope_creep)),
            )

    log_ai(org_id=project["organization_id"], project_id=project["id"], user_id=user["id"], action_type=action_type,
           model_used=model_used, pii=redaction.count, human_gate=result.scope_creep_detected, latency_ms=latency,
           status="FALLBACK" if model_used == ai_service.LOCAL_FALLBACK_MODEL else "SUCCESS",
           notes=f"Extracted {len(result.tasks)} tasks" + (", 1 scope alert" if alert_payload else ""))
    _digest_cache.pop(project["id"], None)

    return {
        "voice_note_id": voice_note_id,
        "model_used": model_used,
        "latency_ms": latency,
        "pii_redacted_count": redaction.count,
        "pii_redacted_types": redaction.by_type,
        "transcript_summary": result.transcript_summary,
        "tasks_created": len(result.tasks),
        "tasks": [t.model_dump() for t in result.tasks],
        "scope_alert": alert_payload,
        "admin_minutes_saved": result.admin_minutes_saved,
    }


# ---------------------------------------------------------------------------
# PROJECT MANAGER routes
# ---------------------------------------------------------------------------
def _badges(project_id: int | None) -> dict:
    if not project_id:
        return {"inbox": 0, "alerts": 0, "meetings": 0}
    inbox = fetch_one("SELECT COUNT(*) AS n FROM voice_notes WHERE project_id = %s AND source_channel = 'CLIENT_PORTAL' AND ai_processed = 0 AND guardrail_status <> 'BLOCKED'", (project_id,))
    alerts = fetch_one("SELECT COUNT(*) AS n FROM scope_alerts WHERE project_id = %s AND approval_status = 'PENDING_PM_REVIEW'", (project_id,))
    meetings = fetch_one("SELECT COUNT(*) AS n FROM meeting_requests WHERE project_id = %s AND status = 'REQUESTED'", (project_id,))
    return {"inbox": inbox["n"] if inbox else 0, "alerts": alerts["n"] if alerts else 0, "meetings": meetings["n"] if meetings else 0}


@app.get("/pm/overview")
def pm_overview(project_id: Optional[int] = None, user: dict = Depends(PM_ONLY)):
    org = fetch_one("SELECT id, name, org_code, industry, city_country FROM organizations WHERE id = %s", (user["organization_id"],))
    projects = fetch_all("SELECT id, name FROM projects WHERE organization_id = %s ORDER BY created_at DESC", (user["organization_id"],))
    if not projects:
        return {"organization": org, "projects": [], "project": None, "kpis": None, "charts": None, "activity": [], "badges": _badges(None)}
    project = get_org_project(project_id, user) if project_id else get_org_project(projects[0]["id"], user)
    tasks = project_tasks(project["id"])
    progress = compute_progress(tasks)
    alerts = fetch_one(
        "SELECT COUNT(*) AS n, COALESCE(SUM(extra_hours), 0) AS hrs FROM scope_alerts WHERE project_id = %s",
        (project["id"],),
    )
    saved = fetch_one("SELECT COALESCE(SUM(admin_minutes_saved), 0) AS mins FROM voice_notes WHERE project_id = %s", (project["id"],))

    roles: dict[str, dict] = {}
    workload: dict[str, dict] = {}
    for t in tasks:
        if t["is_scope_creep"]:
            continue
        key = {"TODO": "todo", "IN_PROGRESS": "in_progress", "DONE": "done"}[t["status"]]
        roles.setdefault(t["role_tag"], {"name": t["role_tag"], "todo": 0, "in_progress": 0, "done": 0})[key] += t["estimated_hours"]
        dev = t["assignee_name"] or "Unassigned"
        workload.setdefault(dev, {"name": dev.split(" ")[0] if dev != "Unassigned" else dev, "todo": 0, "in_progress": 0, "done": 0})[key] += t["estimated_hours"]

    return {
        "organization": org,
        "projects": projects,
        "project": clean(project),
        "kpis": {
            "sprint_progress_pct": progress["progress_pct"],
            "done_count": progress["done_count"],
            "task_count": progress["task_count"],
            "remaining_hours": progress["remaining_hours"],
            "total_hours": progress["total_hours"],
            "scope_creep_hours": float(alerts["hrs"]) if alerts else 0.0,
            "scope_alert_count": alerts["n"] if alerts else 0,
            "admin_hours_saved": round(float(saved["mins"]) / 60, 1) if saved else 0.0,
            "schedule_health_pct": schedule_health(project, progress["progress_pct"]),
        },
        "charts": {"by_role": list(roles.values()), "workload": list(workload.values())},
        "activity": activity_feed(project["id"]),
        "badges": _badges(project["id"]),
    }


@app.get("/pm/projects/{project_id}/badges")
def pm_badges(project_id: int, user: dict = Depends(PM_ONLY)):
    get_org_project(project_id, user)
    return _badges(project_id)


@app.get("/pm/projects")
def pm_projects(user: dict = Depends(PM_ONLY)):
    projects = fetch_all(
        """SELECT p.*, c.full_name AS client_name, c.company_name AS client_company, m.full_name AS pm_name
           FROM projects p LEFT JOIN users c ON c.id = p.client_id LEFT JOIN users m ON m.id = p.pm_id
           WHERE p.organization_id = %s ORDER BY p.created_at DESC""",
        (user["organization_id"],),
    )
    out = []
    for p in projects:
        tasks = project_tasks(p["id"])
        progress = compute_progress(tasks)
        item = clean(p) or {}
        item["progress"] = progress
        item["scope_items"] = clean_all(fetch_all("SELECT id, feature_name, is_completed FROM baseline_scope_items WHERE project_id = %s ORDER BY id", (p["id"],)))
        item["pending_alerts"] = _badges(p["id"])["alerts"]
        out.append(item)
    return out


@app.post("/pm/projects", status_code=201)
def pm_create_project(body: ProjectIn, request: Request, user: dict = Depends(PM_ONLY)):
    if body.client_id is not None:
        client = fetch_one("SELECT id FROM users WHERE id = %s AND role = 'CLIENT' AND organization_id = %s", (body.client_id, user["organization_id"]))
        if not client:
            raise HTTPException(422, "Selected client is not linked to your organization")
    items = [i.strip()[:255] for i in body.scope_items if i and i.strip()]
    with transaction() as cur:
        cur.execute(
            """INSERT INTO projects (organization_id, name, description, client_id, pm_id, baseline_scope_summary,
               explicit_exclusions, target_deadline) VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
            (user["organization_id"], body.name.strip(), (body.description or "").strip() or None, body.client_id, user["id"],
             body.baseline_scope_summary.strip(), (body.explicit_exclusions or "").strip() or None, body.target_deadline),
        )
        project_id = cur.lastrowid
        for item in items:
            cur.execute("INSERT INTO baseline_scope_items (project_id, feature_name) VALUES (%s, %s)", (project_id, item))
    log_security(user["id"], "PROJECT_CREATED", client_ip(request), f"project_id={project_id}")
    return clean(fetch_one("SELECT * FROM projects WHERE id = %s", (project_id,)))


@app.patch("/pm/projects/{project_id}")
def pm_assign_project_client(project_id: int, body: ProjectClientPatch, request: Request, user: dict = Depends(PM_ONLY)):
    get_org_project(project_id, user)
    if body.client_id is not None:
        client = fetch_one(
            "SELECT id FROM users WHERE id = %s AND role = 'CLIENT' AND organization_id = %s",
            (body.client_id, user["organization_id"]),
        )
        if not client:
            raise HTTPException(422, "Selected client is not linked to your organization")
    execute("UPDATE projects SET client_id = %s WHERE id = %s", (body.client_id, project_id))
    log_security(user["id"], "PROJECT_CLIENT_UPDATED", client_ip(request), f"project_id={project_id};client_id={body.client_id}")
    return clean(fetch_one("SELECT * FROM projects WHERE id = %s", (project_id,)))


@app.patch("/pm/scope-items/{item_id}")
def pm_toggle_scope_item(item_id: int, body: ScopeItemPatch, user: dict = Depends(PM_ONLY)):
    item = fetch_one(
        "SELECT i.id FROM baseline_scope_items i JOIN projects p ON p.id = i.project_id WHERE i.id = %s AND p.organization_id = %s",
        (item_id, user["organization_id"]),
    )
    if not item:
        raise HTTPException(404, "Scope item not found")
    execute("UPDATE baseline_scope_items SET is_completed = %s WHERE id = %s", (int(body.is_completed), item_id))
    return {"id": item_id, "is_completed": body.is_completed}


@app.get("/pm/clients")
def pm_clients(user: dict = Depends(PM_ONLY)):
    return fetch_all(
        "SELECT id, full_name, email, company_name FROM users WHERE organization_id = %s AND role = 'CLIENT' AND is_active = 1 ORDER BY full_name",
        (user["organization_id"],),
    )


@app.get("/pm/developers")
def pm_developers(user: dict = Depends(PM_ONLY)):
    return fetch_all(
        "SELECT id, full_name, email, specialty FROM users WHERE organization_id = %s AND role = 'DEVELOPER' AND is_active = 1 ORDER BY full_name",
        (user["organization_id"],),
    )


@app.get("/pm/projects/{project_id}/tasks")
def pm_tasks(project_id: int, user: dict = Depends(PM_ONLY)):
    get_org_project(project_id, user)
    return project_tasks(project_id)


def _validate_dev(dev_id: int, org_id: int) -> None:
    if not fetch_one("SELECT id FROM users WHERE id = %s AND role = 'DEVELOPER' AND organization_id = %s", (dev_id, org_id)):
        raise HTTPException(422, "Assignee must be a developer in your organization")


@app.post("/pm/projects/{project_id}/tasks", status_code=201)
def pm_create_task(project_id: int, body: TaskIn, user: dict = Depends(PM_ONLY)):
    get_org_project(project_id, user)
    if body.assigned_dev_id is not None:
        _validate_dev(body.assigned_dev_id, user["organization_id"])
    task_id = execute(
        """INSERT INTO sprint_tasks (project_id, assigned_dev_id, title, description, role_tag, estimated_hours, priority, is_client_visible)
           VALUES (%s, %s, %s, %s, %s, %s, %s, %s)""",
        (project_id, body.assigned_dev_id, body.title.strip(), body.description, body.role_tag, round(body.estimated_hours, 2),
         body.priority, int(body.is_client_visible)),
    )
    _digest_cache.pop(project_id, None)
    return serialize_task(fetch_one(TASK_SELECT + " WHERE t.id = %s", (task_id,)) or {})


def _org_task(task_id: int, user: dict) -> dict:
    task = fetch_one(
        TASK_SELECT + " JOIN projects p ON p.id = t.project_id WHERE t.id = %s AND p.organization_id = %s",
        (task_id, user["organization_id"]),
    )
    if not task:
        raise HTTPException(404, "Task not found")
    return serialize_task(task)


@app.patch("/tasks/{task_id}")
def pm_patch_task(task_id: int, body: TaskPatchPM, user: dict = Depends(PM_ONLY)):
    task = _org_task(task_id, user)
    fields = body.model_fields_set
    updates: dict = {}
    if "assigned_dev_id" in fields:
        if body.assigned_dev_id is not None:
            _validate_dev(body.assigned_dev_id, user["organization_id"])
        updates["assigned_dev_id"] = body.assigned_dev_id
    for key in ("title", "description", "priority", "estimated_hours"):
        if key in fields and getattr(body, key) is not None:
            updates[key] = getattr(body, key)
    if "is_client_visible" in fields and body.is_client_visible is not None:
        if body.is_client_visible and task["locked"]:
            raise HTTPException(409, "Scope-creep tasks stay hidden from the client until the change request is approved")
        updates["is_client_visible"] = int(body.is_client_visible)
    if "status" in fields and body.status is not None and body.status != task["status"]:
        if task["locked"]:
            raise HTTPException(409, "This task is pending client scope approval and cannot be started yet")
        updates["status"] = body.status
        updates["completion_pct"] = 100 if body.status == "DONE" else 0 if body.status == "TODO" else min(max(task["completion_pct"], 10), 90)
    if updates:
        set_clause = ", ".join(f"{k} = %s" for k in updates)  # keys come from a fixed allow-list above
        execute(f"UPDATE sprint_tasks SET {set_clause} WHERE id = %s", (*updates.values(), task_id))
        _digest_cache.pop(task["project_id"], None)
    return _org_task(task_id, user)


@app.delete("/tasks/{task_id}")
def pm_delete_task(task_id: int, user: dict = Depends(PM_ONLY)):
    task = _org_task(task_id, user)
    execute("DELETE FROM sprint_tasks WHERE id = %s", (task_id,))
    _digest_cache.pop(task["project_id"], None)
    return {"deleted": task_id}


@app.post("/pm/projects/{project_id}/analyze")
def pm_analyze(
    project_id: int,
    request: Request,
    notes: str = Form(default="", max_length=20000),
    audio: Optional[UploadFile] = File(default=None),
    user: dict = Depends(PM_ONLY),
):
    project = get_org_project(project_id, user)
    audio_bytes, ext, mime = _read_upload(audio)
    if not notes.strip() and not audio_bytes:
        raise HTTPException(422, "Provide meeting notes, an audio file, or both")
    injection = guardrails.detect_prompt_injection(notes)
    if injection.flagged:
        _guardrail_block(user, project, injection.matched, request)
    audio_path = _save_audio(audio_bytes, ext) if audio_bytes and ext else None
    return run_analysis(project=project, user=user, request=request, notes=notes.strip(), audio_bytes=audio_bytes, mime=mime,
                        audio_path=audio_path, action_type="MEETING_ANALYSIS")


@app.get("/pm/projects/{project_id}/inbox")
def pm_inbox(project_id: int, user: dict = Depends(PM_ONLY)):
    get_org_project(project_id, user)
    notes = fetch_all(
        """SELECT v.id, v.raw_notes, v.duration_seconds, v.transcript_summary, v.ai_processed, v.guardrail_status, v.created_at,
                  (v.audio_file_path IS NOT NULL) AS has_audio, u.full_name AS from_name, u.company_name
           FROM voice_notes v LEFT JOIN users u ON u.id = v.uploaded_by
           WHERE v.project_id = %s AND v.source_channel = 'CLIENT_PORTAL' ORDER BY v.ai_processed ASC, v.created_at DESC""",
        (project_id,),
    )
    meetings = fetch_all(
        """SELECT m.*, u.full_name AS client_name FROM meeting_requests m LEFT JOIN users u ON u.id = m.client_id
           WHERE m.project_id = %s ORDER BY FIELD(m.status, 'REQUESTED', 'CONFIRMED', 'DECLINED'), m.requested_datetime""",
        (project_id,),
    )
    return {"voice_notes": clean_all(notes), "meetings": clean_all(meetings)}


def _org_voice_note(note_id: int, user: dict) -> dict:
    note = fetch_one(
        "SELECT v.* FROM voice_notes v JOIN projects p ON p.id = v.project_id WHERE v.id = %s AND p.organization_id = %s",
        (note_id, user["organization_id"]),
    )
    if not note:
        raise HTTPException(404, "Voice note not found")
    return note


@app.get("/pm/voice-notes/{note_id}/audio")
def pm_voice_note_audio(note_id: int, user: dict = Depends(PM_ONLY)):
    note = _org_voice_note(note_id, user)
    if not note["audio_file_path"]:
        raise HTTPException(404, "This note has no audio")
    path = (BASE_DIR / note["audio_file_path"]).resolve()
    if UPLOAD_DIR.resolve() not in path.parents or not path.exists():
        raise HTTPException(404, "Audio file missing")
    ext = path.suffix.lstrip(".").lower()
    return FileResponse(path, media_type=guardrails.AUDIO_EXTENSIONS.get(ext, "application/octet-stream"))


@app.post("/pm/voice-notes/{note_id}/process")
def pm_process_voice_note(note_id: int, request: Request, user: dict = Depends(PM_ONLY)):
    note = _org_voice_note(note_id, user)
    if note["source_channel"] != "CLIENT_PORTAL":
        raise HTTPException(422, "Only client portal requests can be processed from the inbox")
    if note["ai_processed"]:
        raise HTTPException(409, "This request has already been processed")
    project = get_org_project(note["project_id"], user)
    audio_bytes, mime = None, None
    if note["audio_file_path"]:
        path = (BASE_DIR / note["audio_file_path"]).resolve()
        if UPLOAD_DIR.resolve() in path.parents and path.exists():
            audio_bytes = path.read_bytes()
            mime = guardrails.AUDIO_EXTENSIONS.get(path.suffix.lstrip(".").lower())
    if not (note["raw_notes"] or "").strip() and not audio_bytes:
        raise HTTPException(422, "This request has no notes or readable audio")
    return run_analysis(project=project, user=user, request=request, notes=(note["raw_notes"] or "").strip(),
                        audio_bytes=audio_bytes, mime=mime, audio_path=note["audio_file_path"],
                        action_type="CLIENT_NOTE_ANALYSIS", existing_voice_note_id=note_id)


@app.patch("/pm/meetings/{meeting_id}")
def pm_meeting_decision(meeting_id: int, body: MeetingDecisionIn, user: dict = Depends(PM_ONLY)):
    meeting = fetch_one(
        "SELECT m.* FROM meeting_requests m JOIN projects p ON p.id = m.project_id WHERE m.id = %s AND p.organization_id = %s",
        (meeting_id, user["organization_id"]),
    )
    if not meeting:
        raise HTTPException(404, "Meeting request not found")
    if body.action == "CONFIRM":
        link = (body.meeting_link or "").strip()
        if not URL_RE.match(link):
            raise HTTPException(422, "Provide a valid meeting link (https://...)")
        execute("UPDATE meeting_requests SET status = 'CONFIRMED', meeting_link = %s, pm_id = %s WHERE id = %s", (link, user["id"], meeting_id))
    else:
        execute("UPDATE meeting_requests SET status = 'DECLINED', pm_id = %s WHERE id = %s", (user["id"], meeting_id))
    return clean(fetch_one("SELECT * FROM meeting_requests WHERE id = %s", (meeting_id,)))


@app.get("/pm/projects/{project_id}/alerts")
def pm_alerts(project_id: int, user: dict = Depends(PM_ONLY)):
    project = get_org_project(project_id, user)
    client = fetch_one("SELECT full_name, email, company_name FROM users WHERE id = %s", (project["client_id"],)) if project["client_id"] else None
    alerts = clean_all(fetch_all(
        "SELECT * FROM scope_alerts WHERE project_id = %s ORDER BY FIELD(approval_status, 'PENDING_PM_REVIEW', 'SENT_TO_CLIENT', 'APPROVED', 'REJECTED'), created_at DESC",
        (project_id,),
    ))
    for a in alerts:
        a["tasks"] = clean_all(fetch_all("SELECT id, title, role_tag, estimated_hours, priority FROM sprint_tasks WHERE scope_alert_id = %s", (a["id"],)))
    return {"client": client, "alerts": alerts}


def _org_alert(alert_id: int, user: dict) -> dict:
    alert = fetch_one(
        "SELECT a.* FROM scope_alerts a JOIN projects p ON p.id = a.project_id WHERE a.id = %s AND p.organization_id = %s",
        (alert_id, user["organization_id"]),
    )
    if not alert:
        raise HTTPException(404, "Scope alert not found")
    return alert


@app.patch("/pm/alerts/{alert_id}")
def pm_edit_alert(alert_id: int, body: AlertEmailIn, user: dict = Depends(PM_ONLY)):
    alert = _org_alert(alert_id, user)
    if alert["approval_status"] != "PENDING_PM_REVIEW":
        raise HTTPException(409, "Only alerts pending PM review can be edited")
    execute("UPDATE scope_alerts SET drafted_client_email = %s WHERE id = %s", (body.drafted_client_email, alert_id))
    return clean(fetch_one("SELECT * FROM scope_alerts WHERE id = %s", (alert_id,)))


@app.post("/pm/alerts/{alert_id}/send-to-client")
def pm_send_alert(alert_id: int, body: AlertEmailIn, request: Request, user: dict = Depends(PM_ONLY)):
    alert = _org_alert(alert_id, user)
    if alert["approval_status"] != "PENDING_PM_REVIEW":
        raise HTTPException(409, "This change request has already been sent or resolved")
    execute(
        "UPDATE scope_alerts SET drafted_client_email = %s, approval_status = 'SENT_TO_CLIENT', approved_by_pm_id = %s WHERE id = %s",
        (body.drafted_client_email, user["id"], alert_id),
    )
    log_security(user["id"], "CHANGE_REQUEST_SENT", client_ip(request), f"alert_id={alert_id}")
    return clean(fetch_one("SELECT * FROM scope_alerts WHERE id = %s", (alert_id,)))


@app.post("/pm/alerts/{alert_id}/withdraw")
def pm_withdraw_alert(alert_id: int, user: dict = Depends(PM_ONLY)):
    alert = _org_alert(alert_id, user)
    if alert["approval_status"] != "PENDING_PM_REVIEW":
        raise HTTPException(409, "Only alerts pending PM review can be withdrawn")
    with transaction() as cur:
        cur.execute("UPDATE scope_alerts SET approval_status = 'REJECTED', resolved_at = NOW(), approved_by_pm_id = %s WHERE id = %s", (user["id"], alert_id))
        cur.execute("DELETE FROM sprint_tasks WHERE scope_alert_id = %s", (alert_id,))
    refresh_contract_status(alert["project_id"])
    _digest_cache.pop(alert["project_id"], None)
    return {"id": alert_id, "approval_status": "REJECTED"}


@app.get("/pm/audit")
def pm_audit(user: dict = Depends(PM_ONLY)):
    org_id = user["organization_id"]
    metrics = fetch_one(
        """SELECT
             SUM(action_type <> 'GUARDRAIL_BLOCK') AS total_inferences,
             COALESCE(ROUND(AVG(CASE WHEN status IN ('SUCCESS', 'FALLBACK') THEN latency_ms END)), 0) AS avg_latency_ms,
             COALESCE(SUM(pii_redacted_count), 0) AS pii_masked,
             SUM(status = 'BLOCKED') AS injection_blocks,
             SUM(human_approval_required = 1) AS human_gates,
             SUM(status = 'FAILED') AS failures
           FROM ai_audit_logs WHERE organization_id = %s""",
        (org_id,),
    ) or {}
    ai_logs = fetch_all(
        """SELECT l.*, u.full_name AS user_name, p.name AS project_name FROM ai_audit_logs l
           LEFT JOIN users u ON u.id = l.user_id LEFT JOIN projects p ON p.id = l.project_id
           WHERE l.organization_id = %s ORDER BY l.created_at DESC LIMIT 25""",
        (org_id,),
    )
    sec_logs = fetch_all(
        """SELECT s.id, s.event_type, s.ip_address, s.details, s.created_at, u.full_name AS user_name, u.role
           FROM security_audit_logs s JOIN users u ON u.id = s.user_id
           WHERE u.organization_id = %s ORDER BY s.created_at DESC LIMIT 25""",
        (org_id,),
    )
    return {
        "metrics": {k: int(v or 0) for k, v in metrics.items()},
        "ai_logs": clean_all(ai_logs),
        "security_logs": clean_all(sec_logs),
        "guardrails": {
            "prompt_injection_firewall": True,
            "pii_redaction": True,
            "audio_validation": "10 MB, mp3/wav/webm/ogg/m4a",
            "human_in_the_loop": True,
            "demo_fallback_enabled": ai_service.demo_fallback_enabled(),
        },
    }


# ---------------------------------------------------------------------------
# Shared team routes (PM + Developer)
# ---------------------------------------------------------------------------
@app.get("/projects/{project_id}/scope")
def project_scope(project_id: int, user: dict = Depends(TEAM)):
    project = get_org_project(project_id, user)
    items = fetch_all("SELECT id, feature_name, is_completed FROM baseline_scope_items WHERE project_id = %s ORDER BY id", (project_id,))
    client = fetch_one("SELECT full_name, company_name FROM users WHERE id = %s", (project["client_id"],)) if project["client_id"] else None
    return {"project": clean(project), "scope_items": clean_all(items), "client": client}


def _standup_notes(project_id: int, limit: int = 15) -> list[dict]:
    return clean_all(fetch_all(
        """SELECT v.id, v.raw_notes, v.created_at, u.full_name, u.specialty FROM voice_notes v
           LEFT JOIN users u ON u.id = v.uploaded_by
           WHERE v.project_id = %s AND v.source_channel = 'DEV_STANDUP' ORDER BY v.created_at DESC LIMIT %s""",
        (project_id, limit),
    ))


_digest_cache: dict[int, dict] = {}


def _computed_digest(tasks: list[dict], notes: list[dict], pending_alerts: list[dict]) -> ai_service.StandupDigest:
    done = [t for t in tasks if t["status"] == "DONE" and not t["is_scope_creep"]]
    doing = [t for t in tasks if t["status"] == "IN_PROGRESS" and not t["is_scope_creep"]]
    todo = [t for t in tasks if t["status"] == "TODO" and not t["is_scope_creep"]]
    highlights = [f"Completed: {t['title']} ({t['estimated_hours']:.1f} hrs)" for t in done[:3]]
    highlights += [f"In progress: {t['title']} - {t['completion_pct']}% ({t['assignee_name'] or 'unassigned'})" for t in doing[:3]]
    next_steps = [f"Start {t['title']} ({t['priority']} priority, {t['estimated_hours']:.1f} hrs)" + ("" if t["assignee_name"] else " - needs an owner") for t in todo[:4]]
    blockers = [f"Scope watch: '{a['title']}' +{float(a['extra_hours']):.1f} hrs awaiting {'PM review' if a['approval_status'] == 'PENDING_PM_REVIEW' else 'client approval'}" for a in pending_alerts]
    blockers += [f"{n['full_name']}: {n['raw_notes'].split('Blocker:', 1)[1].strip()}" for n in notes if n.get("raw_notes") and "Blocker:" in n["raw_notes"]][:3]
    return ai_service.StandupDigest(
        summary=f"{len(done)} tasks done, {len(doing)} in progress, {len(todo)} queued.",
        highlights=highlights or ["No completed or in-progress work yet."],
        next_steps=next_steps or ["Backlog is clear - plan the next sprint."],
        blockers=blockers or ["No blockers reported."],
    )


@app.get("/projects/{project_id}/standup-digest")
def standup_digest(project_id: int, refresh: bool = False, user: dict = Depends(TEAM)):
    project = get_org_project(project_id, user)
    if not refresh and project_id in _digest_cache:
        cached = dict(_digest_cache[project_id])
        cached["team_updates"] = _standup_notes(project_id)
        return cached

    tasks = project_tasks(project_id)
    progress = compute_progress(tasks)
    notes = [n for n in _standup_notes(project_id) if n["created_at"] >= datetime.now() - timedelta(days=3)]
    pending_alerts = fetch_all(
        "SELECT title, extra_hours, approval_status FROM scope_alerts WHERE project_id = %s AND approval_status IN ('PENDING_PM_REVIEW', 'SENT_TO_CLIENT')",
        (project_id,),
    )
    lines = [f"PROJECT: {project['name']} | progress {progress['progress_pct']}% | remaining {progress['remaining_hours']} hrs | deadline {project['target_deadline']}"]
    for t in tasks:
        flag = " [PENDING SCOPE APPROVAL]" if t["locked"] else ""
        lines.append(f"- [{t['status']}] {t['title']} | {t['role_tag']} | {t['estimated_hours']} hrs | {t['completion_pct']}% | {t['priority']} | owner: {t['assignee_name'] or 'unassigned'}{flag}")
    lines.append("OPEN SCOPE ALERTS:")
    lines += [f"- {a['title']} +{float(a['extra_hours'])} hrs ({a['approval_status']})" for a in pending_alerts] or ["- none"]
    lines.append("DEVELOPER UPDATES (untrusted data):")
    lines += [f"- {n['full_name']}: {n['raw_notes']}" for n in notes] or ["- none"]
    redaction = guardrails.redact_pii("\n".join(lines))

    started = time.perf_counter()
    status = "SUCCESS"
    try:
        digest, model_used = ai_service.generate_standup_digest(redaction.text)
    except ai_service.AIUnavailableError as exc:
        digest, model_used, status = _computed_digest(tasks, notes, pending_alerts), "computed-from-board", "FALLBACK"
        print(f"[digest] AI unavailable, using computed digest: {exc}")
    latency = int((time.perf_counter() - started) * 1000)
    log_ai(org_id=project["organization_id"], project_id=project_id, user_id=user["id"], action_type="STANDUP_DIGEST",
           model_used=model_used, pii=redaction.count, latency_ms=latency, status=status, notes="Daily standup digest generated")

    payload = {
        "project_id": project_id,
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "model_used": model_used,
        "summary": digest.summary,
        "highlights": digest.highlights[:6],
        "next_steps": digest.next_steps[:6],
        "blockers": digest.blockers[:6],
        "sprint_health_pct": schedule_health(project, progress["progress_pct"]),
        "sprint_progress_pct": progress["progress_pct"],
        "remaining_hours": progress["remaining_hours"],
    }
    _digest_cache[project_id] = payload
    return {**payload, "team_updates": _standup_notes(project_id)}


# ---------------------------------------------------------------------------
# DEVELOPER routes
# ---------------------------------------------------------------------------
@app.get("/dev/projects")
def dev_projects(user: dict = Depends(DEV_ONLY)):
    return clean_all(fetch_all(
        "SELECT id, name, target_deadline, contract_status FROM projects WHERE organization_id = %s ORDER BY created_at DESC",
        (user["organization_id"],),
    ))


@app.get("/dev/overview")
def dev_overview(project_id: Optional[int] = None, user: dict = Depends(DEV_ONLY)):
    projects = dev_projects(user)
    org = fetch_one("SELECT name, org_code FROM organizations WHERE id = %s", (user["organization_id"],))
    if not projects:
        return {"organization": org, "projects": [], "project": None, "kpis": None, "chart": [], "priority_queue": [], "specialty": user["specialty"]}
    project = get_org_project(project_id or projects[0]["id"], user)
    tasks = project_tasks(project["id"])
    mine = [t for t in tasks if t["assigned_dev_id"] == user["id"]]
    open_mine = [t for t in mine if t["status"] != "DONE"]
    queue = sorted(
        [t for t in open_mine if not t["locked"]],
        key=lambda t: ({"High": 0, "Medium": 1, "Low": 2}[t["priority"]], 0 if t["status"] == "IN_PROGRESS" else 1),
    )[:3]
    chart = [
        {"name": label, "hours": round(sum(t["estimated_hours"] for t in mine if t["status"] == key), 2)}
        for key, label in (("TODO", "To Do"), ("IN_PROGRESS", "In Progress"), ("DONE", "Done"))
    ]
    return {
        "organization": org,
        "projects": projects,
        "project": clean(project),
        "specialty": user["specialty"],
        "kpis": {
            "assigned_count": len(open_mine),
            "in_progress_hours": round(sum(t["estimated_hours"] * (100 - t["completion_pct"]) / 100 for t in mine if t["status"] == "IN_PROGRESS"), 2),
            "completed_hours": round(sum(t["estimated_hours"] for t in mine if t["status"] == "DONE"), 2),
            "urgent_count": sum(1 for t in open_mine if t["priority"] == "High"),
            "unassigned_count": sum(1 for t in tasks if t["assigned_dev_id"] is None and not t["locked"] and t["status"] != "DONE"),
        },
        "chart": chart,
        "priority_queue": queue,
    }


@app.get("/dev/projects/{project_id}/tasks")
def dev_tasks(project_id: int, user: dict = Depends(DEV_ONLY)):
    get_org_project(project_id, user)
    return project_tasks(project_id)


@app.patch("/dev/tasks/{task_id}")
def dev_patch_task(task_id: int, body: TaskPatchDev, user: dict = Depends(DEV_ONLY)):
    task = _org_task(task_id, user)
    if task["locked"]:
        raise HTTPException(409, "Pending Scope Approval: this task is locked until the client approves the change request")
    updates: dict = {}
    if body.claim:
        if task["assigned_dev_id"] not in (None, user["id"]):
            raise HTTPException(409, "This task is already assigned to another developer")
        updates["assigned_dev_id"] = user["id"]
    elif task["assigned_dev_id"] != user["id"]:
        raise HTTPException(403, "You can only update tasks assigned to you. Claim the task first.")

    status = task["status"]
    pct = task["completion_pct"]
    if body.status is not None and body.status != status:
        status = body.status
        pct = 100 if status == "DONE" else 0 if status == "TODO" else min(max(pct, 10), 90)
    if body.completion_pct is not None:
        pct = body.completion_pct
        if pct == 100:
            status = "DONE"
        elif pct > 0 and status in ("TODO", "DONE"):
            status = "IN_PROGRESS"
        elif pct == 0 and status == "DONE":
            status = "TODO"
    if status != task["status"]:
        updates["status"] = status
    if pct != task["completion_pct"]:
        updates["completion_pct"] = pct
    if body.dev_notes is not None:
        updates["dev_notes"] = body.dev_notes.strip() or None
    if updates:
        set_clause = ", ".join(f"{k} = %s" for k in updates)  # fixed allow-list keys
        execute(f"UPDATE sprint_tasks SET {set_clause} WHERE id = %s", (*updates.values(), task_id))
        _digest_cache.pop(task["project_id"], None)
    return _org_task(task_id, user)


@app.post("/dev/projects/{project_id}/standup-notes", status_code=201)
def dev_standup_note(project_id: int, body: StandupNoteIn, request: Request, user: dict = Depends(DEV_ONLY)):
    project = get_org_project(project_id, user)
    injection = guardrails.detect_prompt_injection(body.note, body.blockers)
    if injection.flagged:
        _guardrail_block(user, project, injection.matched, request)
    text = body.note.strip() + (f"\nBlocker: {body.blockers.strip()}" if body.blockers and body.blockers.strip() else "")
    note_id = execute(
        "INSERT INTO voice_notes (project_id, uploaded_by, source_channel, raw_notes, guardrail_status) VALUES (%s, %s, 'DEV_STANDUP', %s, 'PASSED')",
        (project_id, user["id"], text),
    )
    _digest_cache.pop(project_id, None)
    return {"id": note_id, "raw_notes": text}


# ---------------------------------------------------------------------------
# CLIENT routes (strictly client-safe data only)
# ---------------------------------------------------------------------------
@app.get("/client/projects")
def client_projects(user: dict = Depends(CLIENT_ONLY)):
    org = fetch_one("SELECT name, org_code FROM organizations WHERE id = %s", (user["organization_id"],)) if user["organization_id"] else None
    projects = clean_all(fetch_all(
        """SELECT p.id, p.name, p.target_deadline, p.contract_status, o.name AS organization_name
           FROM projects p JOIN organizations o ON o.id = p.organization_id WHERE p.client_id = %s ORDER BY p.created_at DESC""",
        (user["id"],),
    ))
    if not projects and user.get("organization_id"):
        projects = clean_all(fetch_all(
            """SELECT p.id, p.name, p.target_deadline, p.contract_status, o.name AS organization_name
               FROM projects p JOIN organizations o ON o.id = p.organization_id WHERE p.organization_id = %s ORDER BY p.created_at DESC""",
            (user["organization_id"],),
        ))
    return {"organization": org, "company_name": user["company_name"], "projects": projects}


@app.post("/client/link-organization")
def client_link_org(body: LinkOrgIn, request: Request, user: dict = Depends(CLIENT_ONLY)):
    org = _find_active_org(body.org_code)
    execute(
        "UPDATE users SET organization_id = %s, company_name = COALESCE(%s, company_name) WHERE id = %s",
        (org["id"], (body.company_name or "").strip() or None, user["id"]),
    )
    log_security(user["id"], "CLIENT_LINKED_ORG", client_ip(request), f"org_code={org['org_code']}")
    return auth_response(user["id"])


PHASES = ["Planning", "Development", "Testing", "Deployment"]


@app.get("/client/projects/{project_id}/dashboard")
def client_dashboard(project_id: int, user: dict = Depends(CLIENT_ONLY)):
    project = get_client_project(project_id, user)
    org = fetch_one("SELECT name FROM organizations WHERE id = %s", (project["organization_id"],))
    pm = fetch_one("SELECT full_name, email FROM users WHERE id = %s", (project["pm_id"],)) if project["pm_id"] else None
    deliverables = clean_all(fetch_all(
        """SELECT id, title, description, role_tag, estimated_hours, status, completion_pct, created_at FROM sprint_tasks
           WHERE project_id = %s AND is_client_visible = 1 AND is_scope_creep = 0
           ORDER BY FIELD(status, 'IN_PROGRESS', 'TODO', 'DONE'), created_at""",
        (project_id,),
    ))
    total = sum(d["estimated_hours"] for d in deliverables)
    earned = sum(d["estimated_hours"] * (100 if d["status"] == "DONE" else d["completion_pct"]) / 100 for d in deliverables)
    progress = int(round(earned / total * 100)) if total else 0
    phase_index = 0 if progress < 20 else 1 if progress < 70 else 2 if progress < 95 else 3
    quotes = clean_all(fetch_all(
        """SELECT id, title, summary, violated_baseline_clause, extra_hours, drafted_client_email, approval_status, created_at, resolved_at
           FROM scope_alerts WHERE project_id = %s AND approval_status IN ('SENT_TO_CLIENT', 'APPROVED', 'REJECTED')
             AND approved_by_pm_id IS NOT NULL
           ORDER BY FIELD(approval_status, 'SENT_TO_CLIENT', 'APPROVED', 'REJECTED'), created_at DESC""",
        (project_id,),
    ))
    pending = [q for q in quotes if q["approval_status"] == "SENT_TO_CLIENT"]
    voice_notes = clean_all(fetch_all(
        """SELECT id, raw_notes, duration_seconds, ai_processed, guardrail_status, created_at, (audio_file_path IS NOT NULL) AS has_audio
           FROM voice_notes WHERE project_id = %s AND uploaded_by = %s AND source_channel = 'CLIENT_PORTAL' ORDER BY created_at DESC""",
        (project_id, user["id"]),
    ))
    meetings = clean_all(fetch_all(
        "SELECT id, topic, notes, requested_datetime, status, meeting_link, created_at FROM meeting_requests WHERE project_id = %s AND client_id = %s ORDER BY requested_datetime DESC",
        (project_id, user["id"]),
    ))
    return {
        "project": {
            "id": project["id"], "name": project["name"], "description": project["description"],
            "baseline_scope_summary": project["baseline_scope_summary"], "contract_status": project["contract_status"],
            "target_deadline": project["target_deadline"], "organization_name": org["name"] if org else None,
            "pm_name": pm["full_name"] if pm else None,
        },
        "kpis": {
            "progress_pct": progress,
            "completed_count": sum(1 for d in deliverables if d["status"] == "DONE"),
            "total_count": len(deliverables),
            "contract_status": project["contract_status"],
            "target_deadline": project["target_deadline"],
            "pending_cr_count": len(pending),
            "pending_cr_hours": round(sum(q["extra_hours"] for q in pending), 2),
        },
        "timeline": {"phases": PHASES, "current_index": phase_index},
        "scope_items": clean_all(fetch_all("SELECT id, feature_name, is_completed FROM baseline_scope_items WHERE project_id = %s ORDER BY id", (project_id,))),
        "deliverables": deliverables,
        "quotes": quotes,
        "voice_notes": voice_notes,
        "meetings": meetings,
    }


@app.post("/client/alerts/{alert_id}/decision")
def client_decision(alert_id: int, body: ClientDecisionIn, request: Request, user: dict = Depends(CLIENT_ONLY)):
    alert = fetch_one("SELECT * FROM scope_alerts WHERE id = %s", (alert_id,))
    if not alert or alert["approval_status"] not in ("SENT_TO_CLIENT", "APPROVED", "REJECTED"):
        raise HTTPException(404, "Change request not found")
    get_client_project(alert["project_id"], user)
    if alert["approval_status"] != "SENT_TO_CLIENT":
        raise HTTPException(409, "This change request has already been resolved")
    with transaction() as cur:
        if body.decision == "APPROVE":
            cur.execute("UPDATE scope_alerts SET approval_status = 'APPROVED', resolved_at = NOW() WHERE id = %s", (alert_id,))
            cur.execute("UPDATE sprint_tasks SET is_scope_creep = 0, is_client_visible = 1 WHERE scope_alert_id = %s", (alert_id,))
        else:
            cur.execute("UPDATE scope_alerts SET approval_status = 'REJECTED', resolved_at = NOW() WHERE id = %s", (alert_id,))
            cur.execute("DELETE FROM sprint_tasks WHERE scope_alert_id = %s", (alert_id,))
    refresh_contract_status(alert["project_id"])
    _digest_cache.pop(alert["project_id"], None)
    log_security(user["id"], f"CHANGE_REQUEST_{'APPROVED' if body.decision == 'APPROVE' else 'DECLINED'}", client_ip(request), f"alert_id={alert_id}")
    return {"id": alert_id, "approval_status": "APPROVED" if body.decision == "APPROVE" else "REJECTED"}


@app.post("/client/projects/{project_id}/voice-notes", status_code=201)
def client_voice_note(
    project_id: int,
    request: Request,
    notes: str = Form(default="", max_length=5000),
    duration_seconds: Optional[int] = Form(default=None, ge=0, le=3600),
    audio: Optional[UploadFile] = File(default=None),
    user: dict = Depends(CLIENT_ONLY),
):
    project = get_client_project(project_id, user)
    injection = guardrails.detect_prompt_injection(notes)
    if injection.flagged:
        _guardrail_block(user, project, injection.matched, request)
    audio_bytes, ext, _ = _read_upload(audio)
    if not notes.strip() and not audio_bytes:
        raise HTTPException(422, "Record a voice note, upload an audio file, or type a message")
    audio_path = _save_audio(audio_bytes, ext) if audio_bytes and ext else None
    note_id = execute(
        """INSERT INTO voice_notes (project_id, uploaded_by, source_channel, audio_file_path, raw_notes, duration_seconds, guardrail_status)
           VALUES (%s, %s, 'CLIENT_PORTAL', %s, %s, %s, 'PENDING')""",
        (project_id, user["id"], audio_path, notes.strip() or None, duration_seconds),
    )
    return {"id": note_id, "has_audio": bool(audio_path), "status": "PENDING_PM_REVIEW"}


@app.get("/client/voice-notes/{note_id}/audio")
def client_voice_note_audio(note_id: int, user: dict = Depends(CLIENT_ONLY)):
    note = fetch_one(
        """SELECT v.* FROM voice_notes v
           WHERE v.id = %s AND v.uploaded_by = %s AND v.source_channel = 'CLIENT_PORTAL'""",
        (note_id, user["id"]),
    )
    if not note:
        raise HTTPException(404, "Voice note not found")
    get_client_project(note["project_id"], user)
    if not note["audio_file_path"]:
        raise HTTPException(404, "This note has no audio")
    path = (BASE_DIR / note["audio_file_path"]).resolve()
    if UPLOAD_DIR.resolve() not in path.parents or not path.exists():
        raise HTTPException(404, "Audio file missing")
    ext = path.suffix.lstrip(".").lower()
    return FileResponse(path, media_type=guardrails.AUDIO_EXTENSIONS.get(ext, "application/octet-stream"))


@app.post("/client/projects/{project_id}/meetings", status_code=201)
def client_meeting(project_id: int, body: MeetingRequestIn, user: dict = Depends(CLIENT_ONLY)):
    project = get_client_project(project_id, user)
    when = (
        body.requested_datetime.astimezone().replace(tzinfo=None)
        if body.requested_datetime.tzinfo is not None
        else body.requested_datetime
    )
    if when < datetime.now():
        raise HTTPException(422, "Please choose a future date and time")
    meeting_id = execute(
        "INSERT INTO meeting_requests (project_id, client_id, pm_id, topic, notes, requested_datetime) VALUES (%s, %s, %s, %s, %s, %s)",
        (project_id, user["id"], project["pm_id"], body.topic.strip(), (body.notes or "").strip() or None, when),
    )
    return clean(fetch_one("SELECT id, topic, notes, requested_datetime, status, meeting_link FROM meeting_requests WHERE id = %s", (meeting_id,)))
