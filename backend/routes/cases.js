import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { audit } from "../audit.js";
import { requireRole, STAFF_ROLES } from "../auth.js";

const router = Router();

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

const toPatient = (r) => {
  const id = Number(r.id);
  return {
    id,
    code: patientCode(id),
    fullName: r.full_name,
    age: Number(r.age),
    gender: r.gender,
    phone: r.phone,
    phoneOwner: r.phone_owner,
    language: r.language,
    createdAt: r.created_at,
    visitCount: Number(r.visit_count ?? 0),
    lastVisit: r.last_visit ?? null,
  };
};

const toVisit = (r) => {
  const id = Number(r.id);
  const pid = Number(r.patient_id);
  return {
    id: visitCode(id),
    patientId: pid,
    patientCode: patientCode(pid),
    patientName: r.full_name,
    age: Number(r.age),
    gender: r.gender,
    complaint: r.complaint,
    duration: r.duration,
    severity: r.severity,
    conditions: safeParse(r.conditions),
    allergies: r.allergies,
    medications: r.medications,
    smoking: r.smoking,
    notes: r.notes,
    flagged: Number(r.flagged) === 1,
    status: r.status,
    doctorName: r.doctor_name ?? null,
    createdAt: r.created_at,
  };
};

const VISIT_SELECT = `
  SELECT v.*, p.full_name, p.age, p.gender
  FROM visits v
  JOIN patients p ON p.id = v.patient_id
`;

// ---------- Create a visit (and a new patient, unless one is chosen) ----------
router.post("/cases", clinical, async (req, res) => {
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

  try {
    // Duplicate warning: same phone number already registered
    if (!patientId && !forceNew) {
      const norm = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();

      const phoneRows = await db.all(
        "SELECT * FROM patients WHERE phone = ? ORDER BY id",
        [data.phone]
      );
      const matches = phoneRows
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
      const exists = await db.get("SELECT id FROM patients WHERE id = ?", [patientId]);
      if (!exists) {
        return res.status(404).json({ success: false, message: "Patient not found" });
      }
    }

    const flagged = data.severity === "Severe" || RED_FLAGS.test(data.complaint);
    const now = new Date().toISOString();

    let pid = patientId;
    if (!pid) {
      const r = await db.run(
        `INSERT INTO patients (full_name, age, gender, phone, phone_owner, language, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          data.fullName,
          data.age,
          data.gender,
          data.phone,
          data.phoneOwner,
          data.language,
          now,
        ]
      );
      pid = Number(r.lastInsertRowid);
    }

    const v = await db.run(
      `INSERT INTO visits
       (patient_id, complaint, duration, severity, conditions, allergies,
        medications, smoking, notes, flagged, consent, doctor_id, doctor_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
      [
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
        now,
      ]
    );

    const visitId = Number(v.lastInsertRowid);
    await audit(req, "visit.create", "visit", visitCode(visitId));

    const patient = await db.get("SELECT * FROM patients WHERE id = ?", [pid]);

    res.status(201).json({
      success: true,
      case: {
        id: visitCode(visitId),
        patientId: pid,
        patientCode: patientCode(pid),
        fullName: patient.full_name,
        flagged,
        newPatient: !patientId,
      },
    });
  } catch (err) {
    console.error("Failed to save case:", err);
    res.status(500).json({ success: false, message: "Could not save the case" });
  }
});

// ---------- Search patients ----------
router.get("/patients", staff, async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    const like = `%${q}%`;

    const rows = await db.all(
      `SELECT p.*, COUNT(v.id) AS visit_count, MAX(v.created_at) AS last_visit
       FROM patients p
       LEFT JOIN visits v ON v.patient_id = p.id
       WHERE p.full_name LIKE ?
          OR p.phone LIKE ?
          OR ('P-' || printf('%05d', p.id)) LIKE ?
       GROUP BY p.id
       ORDER BY COALESCE(MAX(v.created_at), p.created_at) DESC
       LIMIT 100`,
      [like, like, like]
    );

    await audit(req, q ? "patient.search" : "patient.list", "patient");
    res.json({ success: true, patients: rows.map(toPatient) });
  } catch (err) {
    console.error("Search patients error:", err);
    res.status(500).json({ success: false, message: "Failed to load patients" });
  }
});

// ---------- One patient with all visits & documents ----------
router.get("/patients/:id", staff, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ success: false, message: "Invalid patient ID" });
  }

  try {
    const row = await db.get(
      `SELECT p.*, COUNT(v.id) AS visit_count, MAX(v.created_at) AS last_visit
       FROM patients p
       LEFT JOIN visits v ON v.patient_id = p.id
       WHERE p.id = ?
       GROUP BY p.id`,
      [id]
    );

    if (!row) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }

    const isDoctor = req.user.role === "doctor";
    const visitRows = isDoctor
      ? await db.all(
          `${VISIT_SELECT} WHERE v.patient_id = ? ORDER BY v.created_at DESC, v.id DESC`,
          [id]
        )
      : null;

    const familyRows = await db.all(
      "SELECT * FROM patients WHERE phone = ? AND id != ? ORDER BY id",
      [row.phone, id]
    );

    const docRows = await db.all(
      "SELECT * FROM patient_documents WHERE patient_id = ? ORDER BY created_at DESC, id DESC",
      [id]
    );

    await audit(req, isDoctor ? "patient.view" : "patient.view-basic", "patient", id);

    res.json({
      success: true,
      patient: { ...toPatient(row), portalLinked: Boolean(row.portal_user_id) },
      visits: visitRows ? visitRows.map(toVisit) : null,
      documents: docRows.map((d) => ({
        id: Number(d.id),
        patientId: Number(d.patient_id),
        originalName: d.original_name,
        documentType: d.document_type,
        fileSize: Number(d.file_size),
        mimeType: d.mime_type,
        uploadedByName: d.uploaded_by_name,
        createdAt: d.created_at,
      })),
      family: familyRows.map(toPatient),
      restricted: !isDoctor,
    });
  } catch (err) {
    console.error("Get patient error:", err);
    res.status(500).json({ success: false, message: "Failed to load patient details" });
  }
});

// ---------- All visits (Case History) ----------
router.get("/visits", clinical, async (req, res) => {
  try {
    const q = String(req.query.q || "").trim();
    const like = `%${q}%`;
    const flaggedOnly = req.query.flagged === "1" ? 1 : 0;

    const rows = await db.all(
      `${VISIT_SELECT}
       WHERE (? = '' OR p.full_name LIKE ? OR p.phone LIKE ?
              OR v.complaint LIKE ? OR ('PB-' || (1000 + v.id)) LIKE ?)
         AND (? = 0 OR v.flagged = 1)
       ORDER BY v.created_at DESC, v.id DESC
       LIMIT 200`,
      [q, like, like, like, like, flaggedOnly]
    );

    await audit(req, "visit.list", "visit");
    res.json({ success: true, visits: rows.map(toVisit) });
  } catch (err) {
    console.error("List visits error:", err);
    res.status(500).json({ success: false, message: "Failed to load visits" });
  }
});

export default router;

