import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { audit } from "../audit.js";
import { requireRole, STAFF_ROLES } from "../auth.js";

const router = Router();

// Doctors see clinical information. Receptionists and admins see registration details only.
const clinical = requireRole("doctor");
const staff = requireRole(...STAFF_ROLES);

const RED_FLAGS = /chest|breath|faint|unconscious|bleeding|stroke|seizure|suicid/i;

const OWNERS = ["Self", "Parent", "Spouse", "Child", "Sibling", "Relative"];

const caseSchema = z.object({
  fullName: z.string().trim().min(1, "Name is required").max(120),
  age: z.coerce.number().int().min(0).max(120),
  gender: z.enum(["Male", "Female", "Other"]),
  phone: z
    .string()
    .transform((s) => s.replace(/\D/g, ""))
    .refine((s) => s.length === 10, "Phone must have 10 digits"),
  phoneOwner: z.enum(OWNERS, { message: "Select whose number this is" }),
  language: z.string().min(1),
  consent: z.literal(true, { message: "Consent is required" }),
  complaint: z.string().trim().min(5).max(2000),
  duration: z.string().min(1),
  severity: z.enum(["Mild", "Moderate", "Severe"]),
  conditions: z.array(z.string()).min(1),
  allergies: z.string().trim().max(500).default(""),
  medications: z.string().trim().max(1000).default(""),
  smoking: z.string().default(""),
  notes: z.string().trim().max(1000).default(""),
});

const bodySchema = z.object({
  data: caseSchema,
  patientId: z.number().int().positive().optional(),
  forceNew: z.boolean().optional(),
});

const patientCode = (id) => `P-${String(id).padStart(5, "0")}`;
const visitCode = (id) => `PB-${1000 + id}`;

const safeParse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return [];
  }
};

const toPatient = (r) => ({
  id: r.id,
  code: patientCode(r.id),
  fullName: r.full_name,
  age: r.age,
  gender: r.gender,
  phone: r.phone,
  phoneOwner: r.phone_owner,
  language: r.language,
  createdAt: r.created_at,
  visitCount: r.visit_count ?? 0,
  lastVisit: r.last_visit ?? null,
});

const toVisit = (r) => ({
  id: visitCode(r.id),
  patientId: r.patient_id,
  patientCode: patientCode(r.patient_id),
  patientName: r.full_name,
  age: r.age,
  gender: r.gender,
  complaint: r.complaint,
  duration: r.duration,
  severity: r.severity,
  conditions: safeParse(r.conditions),
  allergies: r.allergies,
  medications: r.medications,
  smoking: r.smoking,
  notes: r.notes,
  flagged: r.flagged === 1,
  status: r.status,
  doctorName: r.doctor_name ?? null,
  createdAt: r.created_at,
});

const VISIT_SELECT = `
  SELECT v.*, p.full_name, p.age, p.gender
  FROM visits v
  JOIN patients p ON p.id = v.patient_id
`;

// ---------- Create a visit (and a new patient, unless one is chosen) ----------
router.post("/cases", clinical, (req, res) => {
  const parsed = bodySchema.safeParse(req.body);

  if (!parsed.success) {
    const details = parsed.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    return res
      .status(400)
      .json({ success: false, message: `Please check the form (${details})` });
  }

  const { data, patientId, forceNew } = parsed.data;

  // Duplicate warning: same phone number already registered
  if (!patientId && !forceNew) {
    // One phone number can belong to a whole family, so a shared number alone is
    // not a duplicate. A matching name on the same number is a likely duplicate.
    const norm = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();

    const matches = db
      .prepare("SELECT * FROM patients WHERE phone = ? ORDER BY id")
      .all(data.phone)
      .map((r) => ({
        ...toPatient(r),
        sameName: norm(r.full_name) === norm(data.fullName),
      }))
      .sort((a, b) => Number(b.sameName) - Number(a.sameName));

    if (matches.length > 0) {
      return res.status(409).json({ success: false, duplicate: true, matches });
    }
  }

  if (patientId) {
    const exists = db.prepare("SELECT id FROM patients WHERE id = ?").get(patientId);
    if (!exists) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }
  }

  // Decided on the server so it cannot be skipped by the browser
  const flagged = data.severity === "Severe" || RED_FLAGS.test(data.complaint);
  const now = new Date().toISOString();

  try {
    db.exec("BEGIN");

    let pid = patientId;
    if (!pid) {
      const r = db
        .prepare(
          `INSERT INTO patients (full_name, age, gender, phone, phone_owner, language, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          data.fullName,
          data.age,
          data.gender,
          data.phone,
          data.phoneOwner,
          data.language,
          now
        );
      pid = Number(r.lastInsertRowid);
    }

    const v = db
      .prepare(
        `INSERT INTO visits
         (patient_id, complaint, duration, severity, conditions, allergies,
          medications, smoking, notes, flagged, consent, doctor_id, doctor_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
      )
      .run(
        pid,
        data.complaint,
        data.duration,
        data.severity,
        JSON.stringify(data.conditions),
        data.allergies,
        data.medications,
        data.smoking,
        data.notes,
        flagged ? 1 : 0,
        req.user.id,
        req.user.name,
        now
      );

    db.exec("COMMIT");
    audit(req, "visit.create", "visit", visitCode(Number(v.lastInsertRowid)));

    const patient = db.prepare("SELECT * FROM patients WHERE id = ?").get(pid);

    res.status(201).json({
      success: true,
      case: {
        id: visitCode(Number(v.lastInsertRowid)),
        patientId: pid,
        patientCode: patientCode(pid),
        fullName: patient.full_name,
        flagged,
        newPatient: !patientId,
      },
    });
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {}
    console.error("Failed to save case:", err);
    res.status(500).json({ success: false, message: "Could not save the case" });
  }
});

// ---------- Search patients ----------
router.get("/patients", staff, (req, res) => {
  const q = String(req.query.q || "").trim();
  const like = `%${q}%`;

  const rows = db
    .prepare(
      `SELECT p.*, COUNT(v.id) AS visit_count, MAX(v.created_at) AS last_visit
       FROM patients p
       LEFT JOIN visits v ON v.patient_id = p.id
       WHERE p.full_name LIKE ?
          OR p.phone LIKE ?
          OR ('P-' || printf('%05d', p.id)) LIKE ?
       GROUP BY p.id
       ORDER BY COALESCE(MAX(v.created_at), p.created_at) DESC
       LIMIT 100`
    )
    .all(like, like, like);

  audit(req, q ? "patient.search" : "patient.list", "patient");
  res.json({ success: true, patients: rows.map(toPatient) });
});

// ---------- One patient with all visits & documents ----------
router.get("/patients/:id", staff, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ success: false, message: "Invalid patient ID" });
  }

  const row = db
    .prepare(
      `SELECT p.*, COUNT(v.id) AS visit_count, MAX(v.created_at) AS last_visit
       FROM patients p
       LEFT JOIN visits v ON v.patient_id = p.id
       WHERE p.id = ?
       GROUP BY p.id`
    )
    .get(id);

  if (!row) {
    return res.status(404).json({ success: false, message: "Patient not found" });
  }

  // Clinical notes are for doctors only
  const isDoctor = req.user.role === "doctor";
  const visits = isDoctor
    ? db
        .prepare(`${VISIT_SELECT} WHERE v.patient_id = ? ORDER BY v.created_at DESC, v.id DESC`)
        .all(id)
        .map(toVisit)
    : null;

  // Other people registered with the same phone number (usually family)
  const family = db
    .prepare("SELECT * FROM patients WHERE phone = ? AND id != ? ORDER BY id")
    .all(row.phone, id)
    .map(toPatient);

  // Documents uploaded for this patient
  const documents = db
    .prepare("SELECT * FROM patient_documents WHERE patient_id = ? ORDER BY created_at DESC, id DESC")
    .all(id)
    .map((d) => ({
      id: d.id,
      patientId: d.patient_id,
      originalName: d.original_name,
      documentType: d.document_type,
      fileSize: d.file_size,
      mimeType: d.mime_type,
      uploadedByName: d.uploaded_by_name,
      createdAt: d.created_at,
    }));

  audit(req, isDoctor ? "patient.view" : "patient.view-basic", "patient", id);

  res.json({
    success: true,
    patient: { ...toPatient(row), portalLinked: Boolean(row.portal_user_id) },
    visits,
    documents,
    family,
    restricted: !isDoctor,
  });
});

// ---------- All visits (Case History) ----------
router.get("/visits", clinical, (req, res) => {
  const q = String(req.query.q || "").trim();
  const like = `%${q}%`;
  const flaggedOnly = req.query.flagged === "1" ? 1 : 0;

  const rows = db
    .prepare(
      `${VISIT_SELECT}
       WHERE (? = '' OR p.full_name LIKE ? OR p.phone LIKE ?
              OR v.complaint LIKE ? OR ('PB-' || (1000 + v.id)) LIKE ?)
         AND (? = 0 OR v.flagged = 1)
       ORDER BY v.created_at DESC, v.id DESC
       LIMIT 200`
    )
    .all(q, like, like, like, like, flaggedOnly);

  audit(req, "visit.list", "visit");
  res.json({ success: true, visits: rows.map(toVisit) });
});

export default router;
