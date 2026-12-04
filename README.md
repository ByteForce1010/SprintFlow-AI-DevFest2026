# SprintFlow AI 🚀
**An AI-Powered Meeting-to-Execution & Scope-Creep Shield for Modern Software Teams**

Built for **AI Kasthiram — DevFest Sri Lanka 2026** (*Track: Future of Work*)

---

## 🎯 Problem Statement
Software engineering teams and agencies lose **6–10 hours weekly** manually translating client voice notes and meeting transcripts into sprint tasks. Worse, clients frequently add unagreed feature requests mid-sprint—leading to **unbilled scope creep**, missed deadlines, and developer burnout.

## 💡 Solution
**SprintFlow AI** bridges client communication and sprint execution using **Google Gemini's multimodal reasoning**:
1. **Multimodal Voice & Transcript Ingestion:** Upload client audio recordings (`.mp3`, `.wav`, `.m4a`) or meeting notes to automatically generate structured developer tasks with role tags (`Frontend`, `Backend`, `Database`, `QA`), priorities, and hour estimates.
2. **Baseline-Aware Scope-Creep Radar:** Compares every new client request against the project's **Agreed Baseline Scope** stored in MySQL, flagging out-of-scope tasks with amber warning badges and quantifying extra hours added.
3. **Human-in-the-Loop Change-Request Drafter:** Generates a polite, professional change-request email for managers to review, edit, and copy before sending to the client.
4. **1-Click Daily Standup & Client Digest:** Synthesizes live Kanban board progress into an instant daily team standup and client status report.

---

## 🛠️ Tech Stack & Google AI Tools
* **AI Engine:** Google Gemini API (`gemini-3.8-flash`) via the official `google-genai` Python SDK & Google AI Studio
* **AI-Assisted Development:** Google Antigravity IDE
* **Frontend:** React (Vite), Tailwind CSS, Lucide Icons
* **Backend:** Python 3.11+, FastAPI, Pydantic (Structured JSON Outputs)
* **Database:** MySQL 8.0

---

## ⚙️ Local Setup Instructions

### 1. Database Setup (MySQL)
Run the schema script in MySQL Workbench to create `sprintflow_db` along with the `projects`, `sprint_tasks`, and `scope_alerts` tables.

### 2. Backend Setup (FastAPI)
```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate | Mac/Linux: source venv/bin/activate
pip install fastapi uvicorn google-genai pydantic mysql-connector-python python-multipart python-dotenv
