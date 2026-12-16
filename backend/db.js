import { DatabaseSync } from "node:sqlite";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const dataDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "data");
fs.mkdirSync(dataDir, { recursive: true });

const uploadsDir = path.join(dataDir, "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

export const db = new DatabaseSync(path.join(dataDir, "patientbook.db"));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS patients (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    full_name   TEXT NOT NULL,
    age         INTEGER NOT NULL,
    gender      TEXT NOT NULL,
    phone       TEXT NOT NULL,
    language    TEXT NOT NULL,
    created_at  TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_patients_phone ON patients(phone);

  CREATE TABLE IF NOT EXISTS visits (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id  INTEGER NOT NULL REFERENCES patients(id),
    complaint   TEXT NOT NULL,
    duration    TEXT NOT NULL,
    severity    TEXT NOT NULL,
    conditions  TEXT NOT NULL,
    allergies   TEXT NOT NULL DEFAULT '',
    medications TEXT NOT NULL DEFAULT '',
    smoking     TEXT NOT NULL DEFAULT '',
    notes       TEXT NOT NULL DEFAULT '',
    flagged     INTEGER NOT NULL DEFAULT 0,
    consent     INTEGER NOT NULL,
    status      TEXT NOT NULL DEFAULT 'finalized',
    created_at  TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_visits_patient ON visits(patient_id);

  CREATE TABLE IF NOT EXISTS patient_documents (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    patient_id       INTEGER NOT NULL REFERENCES patients(id),
    file_name        TEXT NOT NULL,
    original_name    TEXT NOT NULL,
    file_path        TEXT NOT NULL,
    file_size        INTEGER NOT NULL,
    mime_type        TEXT NOT NULL,
    document_type    TEXT NOT NULL DEFAULT 'Lab Report',
    uploaded_by      TEXT NOT NULL,
    uploaded_by_name TEXT NOT NULL,
    created_at       TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_documents_patient ON patient_documents(patient_id);

  CREATE TABLE IF NOT EXISTS clinic_settings (
    id              INTEGER PRIMARY KEY CHECK (id = 1),
    clinic_name     TEXT NOT NULL DEFAULT '',
    clinic_phone    TEXT NOT NULL DEFAULT '',
    specialization  TEXT NOT NULL DEFAULT 'General Medicine',
    registration_no TEXT NOT NULL DEFAULT '',
    address         TEXT NOT NULL DEFAULT '',
    language        TEXT NOT NULL DEFAULT 'English',
    date_format     TEXT NOT NULL DEFAULT 'DD/MM/YYYY',
    updated_at      TEXT NOT NULL
  );
`);

// Insert default clinic settings if empty
const existingSettings = db.prepare("SELECT id FROM clinic_settings WHERE id = 1").get();
if (!existingSettings) {
  db.prepare(`
    INSERT INTO clinic_settings (id, clinic_name, clinic_phone, specialization, registration_no, address, language, date_format, updated_at)
    VALUES (1, 'PatientBook Healthcare Clinic', '', 'General Medicine', '', '', 'English', 'DD/MM/YYYY', datetime('now'))
  `).run();
}

// ---------- Migrations (safe to run every time) ----------
const patientColumns = db
  .prepare("PRAGMA table_info(patients)")
  .all()
  .map((c) => c.name);

// Whose phone number is this? (the patient's own, a parent's, a spouse's ...)
if (!patientColumns.includes("phone_owner")) {
  db.exec("ALTER TABLE patients ADD COLUMN phone_owner TEXT NOT NULL DEFAULT 'Self'");
}

// Which doctor treated each visit (from the signed-in Clerk user)
const visitColumns = db
  .prepare("PRAGMA table_info(visits)")
  .all()
  .map((c) => c.name);

if (!visitColumns.includes("doctor_id")) {
  db.exec("ALTER TABLE visits ADD COLUMN doctor_id TEXT");
}
if (!visitColumns.includes("doctor_name")) {
  db.exec("ALTER TABLE visits ADD COLUMN doctor_name TEXT");
}

// Which patient login (Clerk user) may see this patient in the portal.
// Several patients can share one login, for example a parent's account.
if (!patientColumns.includes("portal_user_id")) {
  db.exec("ALTER TABLE patients ADD COLUMN portal_user_id TEXT");
}
db.exec("CREATE INDEX IF NOT EXISTS idx_patients_portal ON patients(portal_user_id)");

db.exec(`
  CREATE TABLE IF NOT EXISTS audit_logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    at         TEXT NOT NULL,
    actor      TEXT NOT NULL,
    role       TEXT NOT NULL,
    action     TEXT NOT NULL,
    entity     TEXT NOT NULL,
    entity_id  TEXT,
    ip         TEXT
  );
`);
