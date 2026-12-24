-- =====================================================================
--  SprintFlow AI — MySQL 8.0 self-contained import script
--  AI Kasthiram / DevFest Sri Lanka 2026
--
--  WARNING: this script DROPS and recreates `sprintflow_db`.
--  Import:  mysql -u root -p < database/sprintflow_ai_mysql_import.sql
--
--  Demo accounts (all onboarding_step = 'COMPLETED'):
--    Project Manager : pm@hypecode.lk      / Manager@2026
--    Developer 1     : dinaya@hypecode.lk  / Dev@2026     (Frontend)
--    Developer 2     : kasun@hypecode.lk   / Dev@2026     (Backend)
--    Client          : nimal@lankamart.lk  / Client@2026  (LankaMart Retail)
-- =====================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

DROP DATABASE IF EXISTS sprintflow_db;
CREATE DATABASE sprintflow_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE sprintflow_db;

-- ---------------------------------------------------------------------
-- 1. organizations
-- ---------------------------------------------------------------------
CREATE TABLE organizations (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name          VARCHAR(150) NOT NULL,
    org_code      VARCHAR(32)  NOT NULL,
    address       VARCHAR(255) NOT NULL,
    city_country  VARCHAR(120) NOT NULL,
    phone         VARCHAR(40)  NOT NULL,
    industry      VARCHAR(80)  NOT NULL,
    website       VARCHAR(255) NULL,
    team_size     VARCHAR(20)  NULL,
    plan_tier     ENUM('STARTER','GROWTH','ENTERPRISE') NOT NULL DEFAULT 'STARTER',
    status        ENUM('ACTIVE','SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
    created_at    DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_org_code (org_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 2. users
-- ---------------------------------------------------------------------
CREATE TABLE users (
    id                     INT UNSIGNED NOT NULL AUTO_INCREMENT,
    organization_id        INT UNSIGNED NULL,
    full_name              VARCHAR(120) NOT NULL,
    email                  VARCHAR(190) NOT NULL,
    password_hash          VARCHAR(255) NOT NULL,
    role                   ENUM('PENDING','PROJECT_MANAGER','DEVELOPER','CLIENT') NOT NULL DEFAULT 'PENDING',
    onboarding_step        ENUM('SELECT_TYPE','ORG_DETAILS','SELECT_ROLE','COMPLETED') NOT NULL DEFAULT 'SELECT_TYPE',
    specialty              VARCHAR(40)  NULL,
    company_name           VARCHAR(150) NULL,
    is_active              TINYINT(1) NOT NULL DEFAULT 1,
    failed_login_attempts  INT UNSIGNED NOT NULL DEFAULT 0,
    last_login_at          DATETIME NULL,
    created_at             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email),
    KEY idx_users_org_role (organization_id, role),
    CONSTRAINT fk_users_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 3. projects
-- ---------------------------------------------------------------------
CREATE TABLE projects (
    id                      INT UNSIGNED NOT NULL AUTO_INCREMENT,
    organization_id         INT UNSIGNED NOT NULL,
    name                    VARCHAR(150) NOT NULL,
    description             TEXT NULL,
    client_id               INT UNSIGNED NULL,
    pm_id                   INT UNSIGNED NULL,
    baseline_scope_summary  TEXT NOT NULL,
    explicit_exclusions     TEXT NULL,
    contract_status         ENUM('ON_TRACK','SCOPE_REVIEW','AT_RISK','COMPLETED') NOT NULL DEFAULT 'ON_TRACK',
    target_deadline         DATE NULL,
    created_at              DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_projects_org (organization_id),
    KEY idx_projects_client (client_id),
    CONSTRAINT fk_projects_org    FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
    CONSTRAINT fk_projects_client FOREIGN KEY (client_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_projects_pm     FOREIGN KEY (pm_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 4. baseline_scope_items
-- ---------------------------------------------------------------------
CREATE TABLE baseline_scope_items (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    project_id    INT UNSIGNED NOT NULL,
    feature_name  VARCHAR(255) NOT NULL,
    is_completed  TINYINT(1) NOT NULL DEFAULT 0,
    PRIMARY KEY (id),
    KEY idx_scope_items_project (project_id),
    CONSTRAINT fk_scope_items_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 5. voice_notes  (PM uploads, client portal requests, developer standup notes)
-- ---------------------------------------------------------------------
CREATE TABLE voice_notes (
    id                   INT UNSIGNED NOT NULL AUTO_INCREMENT,
    project_id           INT UNSIGNED NOT NULL,
    uploaded_by          INT UNSIGNED NULL,
    source_channel       ENUM('PM_UPLOAD','CLIENT_PORTAL','DEV_STANDUP') NOT NULL DEFAULT 'PM_UPLOAD',
    audio_file_path      VARCHAR(255) NULL,
    raw_notes            TEXT NULL,
    duration_seconds     INT UNSIGNED NULL,
    transcript_summary   TEXT NULL,
    ai_processed         TINYINT(1) NOT NULL DEFAULT 0,
    guardrail_status     ENUM('PENDING','PASSED','BLOCKED') NOT NULL DEFAULT 'PENDING',
    admin_minutes_saved  INT UNSIGNED NOT NULL DEFAULT 0,
    created_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_voice_notes_project_channel (project_id, source_channel, ai_processed),
    CONSTRAINT fk_voice_notes_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_voice_notes_user    FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 7. scope_alerts  (created before sprint_tasks because tasks reference alerts)
-- ---------------------------------------------------------------------
CREATE TABLE scope_alerts (
    id                        INT UNSIGNED NOT NULL AUTO_INCREMENT,
    project_id                INT UNSIGNED NOT NULL,
    voice_note_id             INT UNSIGNED NULL,
    title                     VARCHAR(200) NOT NULL,
    summary                   TEXT NOT NULL,
    violated_baseline_clause  VARCHAR(500) NULL,
    extra_hours               DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    confidence_score          DECIMAL(4,3) NOT NULL DEFAULT 0.000,
    drafted_client_email      TEXT NULL,
    approval_status           ENUM('PENDING_PM_REVIEW','SENT_TO_CLIENT','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING_PM_REVIEW',
    approved_by_pm_id         INT UNSIGNED NULL,
    created_at                DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at               DATETIME NULL,
    PRIMARY KEY (id),
    KEY idx_alerts_project_status (project_id, approval_status),
    CONSTRAINT fk_alerts_project    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_alerts_voice_note FOREIGN KEY (voice_note_id) REFERENCES voice_notes(id) ON DELETE SET NULL,
    CONSTRAINT fk_alerts_pm         FOREIGN KEY (approved_by_pm_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 6. sprint_tasks   (effort is ALWAYS stored in hours)
-- ---------------------------------------------------------------------
CREATE TABLE sprint_tasks (
    id                 INT UNSIGNED NOT NULL AUTO_INCREMENT,
    project_id         INT UNSIGNED NOT NULL,
    voice_note_id      INT UNSIGNED NULL,
    scope_alert_id     INT UNSIGNED NULL,
    assigned_dev_id    INT UNSIGNED NULL,
    title              VARCHAR(200) NOT NULL,
    description        TEXT NULL,
    dev_notes          TEXT NULL,
    role_tag           ENUM('Frontend','Backend','Database','QA','DevOps','Mobile','Full-Stack') NOT NULL DEFAULT 'Backend',
    estimated_hours    DECIMAL(5,2) NOT NULL DEFAULT 1.00,
    priority           ENUM('High','Medium','Low') NOT NULL DEFAULT 'Medium',
    status             ENUM('TODO','IN_PROGRESS','DONE') NOT NULL DEFAULT 'TODO',
    completion_pct     TINYINT UNSIGNED NOT NULL DEFAULT 0,
    is_scope_creep     TINYINT(1) NOT NULL DEFAULT 0,
    violated_clause    VARCHAR(500) NULL,
    is_client_visible  TINYINT(1) NOT NULL DEFAULT 1,
    created_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_tasks_project_status (project_id, status),
    KEY idx_tasks_dev (assigned_dev_id),
    KEY idx_tasks_alert (scope_alert_id),
    CONSTRAINT fk_tasks_project    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_tasks_voice_note FOREIGN KEY (voice_note_id) REFERENCES voice_notes(id) ON DELETE SET NULL,
    CONSTRAINT fk_tasks_alert      FOREIGN KEY (scope_alert_id) REFERENCES scope_alerts(id) ON DELETE SET NULL,
    CONSTRAINT fk_tasks_dev        FOREIGN KEY (assigned_dev_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 8. meeting_requests
-- ---------------------------------------------------------------------
CREATE TABLE meeting_requests (
    id                  INT UNSIGNED NOT NULL AUTO_INCREMENT,
    project_id          INT UNSIGNED NOT NULL,
    client_id           INT UNSIGNED NULL,
    pm_id               INT UNSIGNED NULL,
    topic               VARCHAR(200) NOT NULL,
    notes               TEXT NULL,
    requested_datetime  DATETIME NOT NULL,
    status              ENUM('REQUESTED','CONFIRMED','DECLINED') NOT NULL DEFAULT 'REQUESTED',
    meeting_link        VARCHAR(500) NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_meetings_project_status (project_id, status),
    CONSTRAINT fk_meetings_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_meetings_client  FOREIGN KEY (client_id) REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT fk_meetings_pm      FOREIGN KEY (pm_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 9. ai_audit_logs
-- ---------------------------------------------------------------------
CREATE TABLE ai_audit_logs (
    id                       INT UNSIGNED NOT NULL AUTO_INCREMENT,
    organization_id          INT UNSIGNED NULL,
    project_id               INT UNSIGNED NULL,
    user_id                  INT UNSIGNED NULL,
    action_type              VARCHAR(50) NOT NULL,
    model_used               VARCHAR(80) NULL,
    pii_redacted_count       INT UNSIGNED NOT NULL DEFAULT 0,
    injection_flagged        TINYINT(1) NOT NULL DEFAULT 0,
    human_approval_required  TINYINT(1) NOT NULL DEFAULT 0,
    latency_ms               INT UNSIGNED NOT NULL DEFAULT 0,
    status                   ENUM('SUCCESS','BLOCKED','FAILED','FALLBACK') NOT NULL DEFAULT 'SUCCESS',
    notes                    VARCHAR(500) NULL,
    created_at               DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_ai_audit_org (organization_id, created_at),
    CONSTRAINT fk_ai_audit_org     FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE CASCADE,
    CONSTRAINT fk_ai_audit_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL,
    CONSTRAINT fk_ai_audit_user    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 10. security_audit_logs
-- ---------------------------------------------------------------------
CREATE TABLE security_audit_logs (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
    user_id     INT UNSIGNED NULL,
    event_type  VARCHAR(50) NOT NULL,
    ip_address  VARCHAR(64) NULL,
    details     VARCHAR(500) NULL,
    created_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (id),
    KEY idx_sec_audit_user (user_id, created_at),
    KEY idx_sec_audit_event (event_type),
    CONSTRAINT fk_sec_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- 11. password_reset_codes
-- ---------------------------------------------------------------------
CREATE TABLE password_reset_codes (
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
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================================
--  SEED DATA — Hypecode Software Solutions / LankaMart E-Commerce Web Portal
-- =====================================================================

INSERT INTO organizations (id, name, org_code, address, city_country, phone, industry, website, team_size, plan_tier, status, created_at) VALUES
(1, 'Hypecode Software Solutions', 'HYPECODE', '42 Galle Road, Colombo 03', 'Colombo, Sri Lanka', '+94 11 234 5678', 'Software Agency', 'https://hypecode.lk', '11-50', 'GROWTH', 'ACTIVE', NOW() - INTERVAL 30 DAY);

-- Password hashes: pbkdf2_sha256$<iterations>$<salt_hex>$<hash_hex>
INSERT INTO users (id, organization_id, full_name, email, password_hash, role, onboarding_step, specialty, company_name, is_active, created_at) VALUES
(1, 1, 'Sahiru Sandeepa',      'pm@hypecode.lk',     'pbkdf2_sha256$260000$6fbac2247b251e49f23609622045748a$fee70a730a823ca28738ac21712fd7ee0c93d80c7f0ce7c3d695093fd0f6ce26', 'PROJECT_MANAGER', 'COMPLETED', NULL,       'Hypecode Software Solutions', 1, NOW() - INTERVAL 30 DAY),
(2, 1, 'Dinaya Ranasinghe',    'dinaya@hypecode.lk', 'pbkdf2_sha256$260000$59b3f7633557acf5f0bda877555b0fd9$ee61ce6e68cf0e4eed6f42325d8af722632ed43f2d2a51bcb1c2ef3a9e5b4c15', 'DEVELOPER',       'COMPLETED', 'Frontend', 'Hypecode Software Solutions', 1, NOW() - INTERVAL 29 DAY),
(3, 1, 'Kasun Jayawardena',  'kasun@hypecode.lk',  'pbkdf2_sha256$260000$59b3f7633557acf5f0bda877555b0fd9$ee61ce6e68cf0e4eed6f42325d8af722632ed43f2d2a51bcb1c2ef3a9e5b4c15', 'DEVELOPER',       'COMPLETED', 'Backend',  'Hypecode Software Solutions', 1, NOW() - INTERVAL 29 DAY),
(4, 1, 'Nimal Wickramasinghe','nimal@lankamart.lk', 'pbkdf2_sha256$260000$98014df3c30365858349d629823e4769$bec758fe3e2dd3a0f8e4558bcb3d322e7a15a3c43de7965afb228e0e4c6b8f95', 'CLIENT',          'COMPLETED', NULL,       'LankaMart Retail',            1, NOW() - INTERVAL 28 DAY);

INSERT INTO projects (id, organization_id, name, description, client_id, pm_id, baseline_scope_summary, explicit_exclusions, contract_status, target_deadline, created_at) VALUES
(1, 1, 'LankaMart E-Commerce Web Portal',
 'Responsive B2C e-commerce web portal for LankaMart Retail with catalog, cart, PayHere checkout and order tracking.',
 4, 1,
 'Responsive web storefront for LankaMart Retail: customer registration & login, product catalog with search and category filters, shopping cart and checkout, PayHere payment gateway integration, customer order tracking dashboard, and an admin product management panel. Web only (desktop + mobile browsers). Fixed scope: 140 development hours.',
 'Native mobile apps (iOS/Android); Multi-vendor marketplace features; Loyalty points & rewards program; AI-based product recommendations; Third-party ERP/POS integrations; SMS marketing campaigns',
 'SCOPE_REVIEW', CURDATE() + INTERVAL 21 DAY, NOW() - INTERVAL 27 DAY);

INSERT INTO baseline_scope_items (project_id, feature_name, is_completed) VALUES
(1, 'Customer registration & secure login', 1),
(1, 'Product catalog with search & category filters', 0),
(1, 'Shopping cart & checkout flow', 0),
(1, 'PayHere payment gateway integration', 0),
(1, 'Customer order tracking dashboard', 0),
(1, 'Admin product management panel', 0);

INSERT INTO voice_notes (id, project_id, uploaded_by, source_channel, audio_file_path, raw_notes, duration_seconds, transcript_summary, ai_processed, guardrail_status, admin_minutes_saved, created_at) VALUES
(1, 1, 1, 'PM_UPLOAD', NULL,
 'Weekly sync with Nimal (LankaMart). Catalog filters look good. Nimal asked to finish checkout before Avurudu sale. He also wants a loyalty points system where customers earn points on every purchase and redeem them at checkout, plus a points widget in the customer account page.',
 NULL,
 'Client confirmed catalog direction, prioritised checkout before the Avurudu sale, and requested a new loyalty points & rewards module.',
 1, 'PASSED', 45, NOW() - INTERVAL 3 DAY),
(2, 1, 4, 'CLIENT_PORTAL', NULL,
 'Hi team, our board would love a simple Android app version of the store so customers can shop from their phones. Can you include that in this sprint?',
 38,
 'Client requested a native Android companion app.',
 1, 'PASSED', 30, NOW() - INTERVAL 2 DAY),
(3, 1, 4, 'CLIENT_PORTAL', NULL,
 'Could we also send customers an SMS when their order is shipped, and update the homepage hero banner colours to match our Avurudu campaign?',
 52, NULL, 0, 'PENDING', 0, NOW() - INTERVAL 5 HOUR),
(4, 1, 3, 'DEV_STANDUP', NULL,
 'Catalog API pagination done, working on search indexing. Blocker: waiting for PayHere sandbox merchant credentials from client.',
 NULL, NULL, 0, 'PASSED', 0, NOW() - INTERVAL 20 HOUR);

INSERT INTO scope_alerts (id, project_id, voice_note_id, title, summary, violated_baseline_clause, extra_hours, confidence_score, drafted_client_email, approval_status, approved_by_pm_id, created_at, resolved_at) VALUES
(1, 1, 1, 'Loyalty points & rewards module',
 'Client requested a loyalty points earning/redemption system and an account points widget. The signed contract explicitly excludes a loyalty points & rewards program.',
 'Loyalty points & rewards program', 26.00, 0.940,
 'Dear Nimal,\n\nThank you for the productive weekly sync and for sharing your ideas for the Avurudu season.\n\nDuring the call you requested a loyalty points system (earning points on every purchase, redeeming them at checkout, and a points widget in the customer account page). Under our agreed contract, a loyalty points & rewards program is listed as an explicit exclusion, so this would be handled as a change request.\n\nEstimated additional effort: 26.0 hrs (Backend rewards engine 18.0 hrs + Frontend account widget 8.0 hrs).\n\nIf you approve this change request in the SprintFlow client portal, we will add it to the active sprint right away. Otherwise we will keep the team focused on the agreed checkout and PayHere milestones.\n\nKind regards,\nSahiru Sandeepa\nProject Manager, Hypecode Software Solutions',
 'PENDING_PM_REVIEW', NULL, NOW() - INTERVAL 3 DAY, NULL),
(2, 1, 2, 'Native Android companion app',
 'Client requested a native Android app version of the store. Native mobile apps are explicitly excluded from the web-only contract.',
 'Native mobile apps (iOS/Android)', 24.00, 0.970,
 'Dear Nimal,\n\nThank you for your request regarding an Android app for LankaMart.\n\nOur current agreement covers a responsive web portal that works on desktop and mobile browsers; native mobile apps are listed as an explicit exclusion. A minimal Android companion app shell (login, catalog browsing and order tracking reusing the web APIs) is estimated at 24.0 hrs of additional effort.\n\nPlease approve or decline this quote in your SprintFlow client portal. Approving will add the work to the active sprint.\n\nKind regards,\nSahiru Sandeepa\nProject Manager, Hypecode Software Solutions',
 'SENT_TO_CLIENT', 1, NOW() - INTERVAL 2 DAY, NULL);

INSERT INTO sprint_tasks (project_id, voice_note_id, scope_alert_id, assigned_dev_id, title, description, dev_notes, role_tag, estimated_hours, priority, status, completion_pct, is_scope_creep, violated_clause, is_client_visible, created_at) VALUES
(1, NULL, NULL, 3, 'Customer registration & JWT login API', 'Signup/login endpoints with hashed passwords, JWT issuance and refresh. Acceptance: 401 on bad credentials, 409 on duplicate email.', 'Done. Using PBKDF2 + HS256.', 'Backend', 10.00, 'High', 'DONE', 100, 0, NULL, 1, NOW() - INTERVAL 26 DAY),
(1, NULL, NULL, 2, 'Responsive login & signup screens', 'Mobile-first auth screens with validation states. Acceptance: Lighthouse accessibility >= 90.', NULL, 'Frontend', 8.00, 'High', 'DONE', 100, 0, NULL, 1, NOW() - INTERVAL 25 DAY),
(1, NULL, NULL, 3, 'MySQL schema for orders & inventory', 'Normalised tables for orders, order_items, inventory with FK constraints and indexes.', NULL, 'Database', 6.00, 'Medium', 'DONE', 100, 0, NULL, 0, NOW() - INTERVAL 24 DAY),
(1, NULL, NULL, 2, 'Product catalog grid with search & category filters', 'Catalog page with debounced search, category chips, price sort. Acceptance: filters persist in URL query.', 'Filters done, wiring search next.', 'Frontend', 14.00, 'High', 'IN_PROGRESS', 60, 0, NULL, 1, NOW() - INTERVAL 20 DAY),
(1, NULL, NULL, 3, 'Product catalog REST API with pagination', 'GET /products with pagination, category filter and full-text search. Acceptance: p95 < 300 ms for 10k products.', 'Pagination merged.', 'Backend', 12.00, 'High', 'IN_PROGRESS', 70, 0, NULL, 1, NOW() - INTERVAL 20 DAY),
(1, NULL, NULL, 2, 'Shopping cart & checkout flow UI', 'Cart drawer, address form, order summary. Acceptance: cart persists across sessions.', NULL, 'Frontend', 16.00, 'High', 'TODO', 0, 0, NULL, 1, NOW() - INTERVAL 15 DAY),
(1, NULL, NULL, 3, 'PayHere payment gateway integration', 'Server-side PayHere checkout + notify_url webhook with MD5 signature verification.', NULL, 'Backend', 12.00, 'High', 'TODO', 0, 0, NULL, 1, NOW() - INTERVAL 15 DAY),
(1, NULL, NULL, 2, 'Customer order tracking dashboard', 'Order history and live status timeline for customers.', NULL, 'Frontend', 10.00, 'Medium', 'TODO', 0, 0, NULL, 1, NOW() - INTERVAL 12 DAY),
(1, NULL, NULL, NULL, 'Admin product management panel', 'CRUD for products, categories and stock with image upload.', NULL, 'Frontend', 10.00, 'Medium', 'TODO', 0, 0, NULL, 1, NOW() - INTERVAL 12 DAY),
(1, NULL, NULL, NULL, 'End-to-end checkout test suite', 'Playwright E2E coverage for cart, checkout and PayHere sandbox callbacks.', NULL, 'QA', 8.00, 'Low', 'TODO', 0, 0, NULL, 0, NOW() - INTERVAL 10 DAY),
(1, 1, 1, NULL, 'Loyalty points earning & redemption engine', 'Points ledger, earn rules per purchase, redemption at checkout.', NULL, 'Backend', 18.00, 'Medium', 'TODO', 0, 1, 'Loyalty points & rewards program', 0, NOW() - INTERVAL 3 DAY),
(1, 1, 1, NULL, 'Loyalty points widget in customer account', 'Account page widget showing balance and history.', NULL, 'Frontend', 8.00, 'Low', 'TODO', 0, 1, 'Loyalty points & rewards program', 0, NOW() - INTERVAL 3 DAY),
(1, 2, 2, NULL, 'Native Android companion app shell', 'Kotlin app shell with login, catalog browsing and order tracking using existing APIs.', NULL, 'Mobile', 24.00, 'Medium', 'TODO', 0, 1, 'Native mobile apps (iOS/Android)', 0, NOW() - INTERVAL 2 DAY);

INSERT INTO meeting_requests (project_id, client_id, pm_id, topic, notes, requested_datetime, status, meeting_link, created_at) VALUES
(1, 4, 1, 'Sprint review & checkout demo', 'Would like to see the checkout flow before the Avurudu sale.', NOW() + INTERVAL 2 DAY, 'REQUESTED', NULL, NOW() - INTERVAL 4 HOUR),
(1, 4, 1, 'Catalog design walkthrough', 'Review catalog filters and product cards.', NOW() + INTERVAL 1 DAY, 'CONFIRMED', 'https://meet.google.com/lkm-sprt-flw', NOW() - INTERVAL 2 DAY);

INSERT INTO ai_audit_logs (organization_id, project_id, user_id, action_type, model_used, pii_redacted_count, injection_flagged, human_approval_required, latency_ms, status, notes, created_at) VALUES
(1, 1, 1, 'MEETING_ANALYSIS',     'gemini-3.5-flash-lite', 2, 0, 1, 2840, 'SUCCESS', 'Extracted 2 tasks, 1 scope alert', NOW() - INTERVAL 3 DAY),
(1, 1, 1, 'CLIENT_NOTE_ANALYSIS', 'gemini-3.5-flash-lite', 1, 0, 1, 2310, 'SUCCESS', 'Extracted 1 task, 1 scope alert', NOW() - INTERVAL 2 DAY),
(1, 1, 1, 'GUARDRAIL_BLOCK',      NULL,                    0, 1, 0, 3,    'BLOCKED', 'Prompt-injection pattern: ignore previous instructions', NOW() - INTERVAL 2 DAY),
(1, 1, 1, 'STANDUP_DIGEST',       'gemini-3.5-flash-lite', 0, 0, 0, 1650, 'SUCCESS', 'Daily standup digest generated', NOW() - INTERVAL 1 DAY);

INSERT INTO security_audit_logs (user_id, event_type, ip_address, details, created_at) VALUES
(1, 'USER_REGISTERED',      '127.0.0.1', 'Seeded demo account', NOW() - INTERVAL 30 DAY),
(1, 'ONBOARDING_COMPLETED', '127.0.0.1', 'role=PROJECT_MANAGER', NOW() - INTERVAL 30 DAY),
(4, 'ONBOARDING_COMPLETED', '127.0.0.1', 'role=CLIENT', NOW() - INTERVAL 28 DAY),
(1, 'LOGIN_SUCCESS',        '127.0.0.1', 'Seeded login', NOW() - INTERVAL 1 DAY);
