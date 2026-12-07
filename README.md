# SprintFlow AI
**An AI-Powered Meeting-to-Execution & Scope-Creep Shield for Modern Software Teams**

Built for **AI Kasthiram — DevFest Sri Lanka 2026** (*Track: Future of Work*)

---

## Key Capabilities
1. **Multi-Tenant Onboarding & Strict JWT RBAC:** Guided 3-step onboarding for Organizations (`PROJECT_MANAGER`, `DEVELOPER`) and Stakeholders (`CLIENT`) with workspace invite codes, salted PBKDF2-SHA256 hashing, and server-side RBAC enforcement.
2. **Multimodal Voice & Transcript Ingestion:** Upload client audio recordings (`.mp3`, `.wav`, `.webm`, `.ogg`, `.m4a`, max 10 MB) or meeting notes—processed by Google Gemini into structured sprint tasks (`hrs` effort, role tags, priorities, acceptance criteria).
3. **Baseline-Aware Scope-Creep Radar & Human-in-the-Loop Gate:** Compares requests against `baseline_scope_summary` and `explicit_exclusions`, locks out-of-scope tasks until approved, and requires explicit PM review before sending drafted change-request emails to the Client Portal.
4. **AI Guardrails Engine:** Prompt-injection firewall, automatic PII redaction (emails, card numbers, Sri Lankan NICs, Sri Lankan mobile numbers), audio validation, rate limiting, and full AI & security audit logging.
5. **Three Dedicated Portals:**
   - **Project Manager Command Center (`/pm`)**
   - **Developer Execution Workspace (`/developer`)**
   - **Client Portal (`/client`)**

---

## Tech Stack
- **AI Engine:** Google Gemini (`google-genai` SDK) with 503/429 retry & model fallback chain
- **Backend:** Python, FastAPI, Pydantic, MySQL Connector (`http://127.0.0.1:8002`)
- **Frontend:** React 18, Vite, Tailwind CSS v3, Lucide Icons, Recharts (`http://127.0.0.1:5173`)
- **Database:** MySQL 8.0 (`sprintflow_db`, 10 tables)

---

## Local Setup & Running (Windows)

### 1. Import MySQL 8.0 Database & Seed Data
```powershell
mysql -u root -p < database\sprintflow_ai_mysql_import.sql
```
*(Or open `database/sprintflow_ai_mysql_import.sql` in MySQL Workbench and execute the full script.)*

### 2. Configure Environment Variables
Edit `backend/.env` (see `backend/.env.example`) and set your MySQL credentials (`DB_PASSWORD`) and `GEMINI_API_KEY`.
Confirm `frontend/.env` has:
```env
VITE_API_BASE=http://127.0.0.1:8002
```

### 3. One-Click Dev Launch
From the project root:
```powershell
.\start_dev.ps1
```
Or run manually in two terminals:
```powershell
# Terminal 1 (Backend on port 8002)
cd backend
.\venv\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8002

# Terminal 2 (Frontend on port 5173)
cd frontend
npm run dev
```

---

## Seeded Demo Accounts (`HYPECODE` / `LankaMart E-Commerce Web Portal`)
| Role | Email | Password |
| :--- | :--- | :--- |
| **Project Manager** | `pm@hypecode.lk` | `Manager@2026` |
| **Developer (Frontend)** | `dinaya@hypecode.lk` | `Dev@2026` |
| **Developer (Backend)** | `kasun@hypecode.lk` | `Dev@2026` |
| **Client** | `nimal@lankamart.lk` | `Client@2026` |

---

## Verification
```powershell
backend\venv\Scripts\python.exe -m py_compile backend\main.py backend\security.py backend\guardrails.py backend\ai_service.py backend\database.py backend\test_smoke.py
cd frontend; npm run build
backend\venv\Scripts\python.exe backend\test_smoke.py
```
