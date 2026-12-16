import { Router } from "express";
import { clerkClient } from "@clerk/express";
import { z } from "zod";
import { db } from "../db.js";
import { audit } from "../audit.js";
import { requireRole, STAFF_ROLES } from "../auth.js";

const router = Router();

const patientCode = (id) => `P-${String(id).padStart(5, "0")}`;
const visitCode = (id) => `PB-${1000 + id}`;

const safeParse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return [];
  }
};

// Who am I? (the browser asks the server instead of trusting itself)
router.get("/me", (req, res) => {
  const { id, role, name } = req.user;
  res.json({ success: true, user: { id, role, name } });
});

// ---------- Patient portal: only records linked to THIS login ----------
router.get("/me/patients", requireRole("patient"), (req, res) => {
  const patients = db
    .prepare("SELECT * FROM patients WHERE portal_user_id = ? ORDER BY id")
    .all(req.user.id);

  const result = patients.map((p) => ({
    id: p.id,
    code: patientCode(p.id),
    fullName: p.full_name,
    age: p.age,
    gender: p.gender,
    // Internal fields such as the triage flag are deliberately not sent to patients
    visits: db
      .prepare("SELECT * FROM visits WHERE patient_id = ? ORDER BY created_at DESC, id DESC")
      .all(p.id)
      .map((v) => ({
        id: visitCode(v.id),
        createdAt: v.created_at,
        doctorName: v.doctor_name ?? null,
        complaint: v.complaint,
        duration: v.duration,
        severity: v.severity,
        conditions: safeParse(v.conditions),
        allergies: v.allergies,
        medications: v.medications,
      })),
    documents: db
      .prepare(
        "SELECT id, original_name, document_type, file_size, mime_type, uploaded_by_name, created_at FROM patient_documents WHERE patient_id = ? ORDER BY created_at DESC, id DESC"
      )
      .all(p.id)
      .map((d) => ({
        id: d.id,
        originalName: d.original_name,
        documentType: d.document_type,
        fileSize: d.file_size,
        mimeType: d.mime_type,
        uploadedByName: d.uploaded_by_name,
        createdAt: d.created_at,
      })),
  }));

  audit(req, "portal.view", "patient", patients.map((p) => p.id).join(",") || "none");
  res.json({ success: true, patients: result });
});

// ---------- Staff: connect a patient record to a patient login ----------
const linkSchema = z.object({ email: z.string().trim().toLowerCase().email() });

router.post(
  "/patients/:id/portal-link",
  requireRole(...STAFF_ROLES),
  async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(400).json({ success: false, message: "Invalid patient ID" });
    }

    const parsed = linkSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ success: false, message: "Enter a valid email address" });
    }

    const patient = db.prepare("SELECT id FROM patients WHERE id = ?").get(id);
    if (!patient) {
      return res.status(404).json({ success: false, message: "Patient not found" });
    }

    let target;
    try {
      const list = await clerkClient.users.getUserList({
        emailAddress: [parsed.data.email],
      });
      target = (list.data ?? list)[0];
    } catch (err) {
      console.error("Clerk lookup failed:", err.message);
      return res.status(500).json({ success: false, message: "Could not look up that account" });
    }

    if (!target) {
      return res.status(404).json({
        success: false,
        message:
          "No account found with that email. Ask the patient to create a patient account first.",
      });
    }

    if (STAFF_ROLES.includes(target.publicMetadata?.role)) {
      return res.status(400).json({
        success: false,
        message: "That is a staff account and cannot be used as a patient login.",
      });
    }

    const emailRecord = target.emailAddresses.find(
      (e) => e.emailAddress.toLowerCase() === parsed.data.email
    );
    if (emailRecord?.verification?.status !== "verified") {
      return res.status(400).json({
        success: false,
        message: "That email address has not been verified yet.",
      });
    }

    db.prepare("UPDATE patients SET portal_user_id = ? WHERE id = ?").run(target.id, id);
    audit(req, "patient.portal-link", "patient", id);
    res.json({ success: true });
  }
);

router.delete("/patients/:id/portal-link", requireRole(...STAFF_ROLES), (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return res.status(400).json({ success: false, message: "Invalid patient ID" });
  }

  db.prepare("UPDATE patients SET portal_user_id = NULL WHERE id = ?").run(id);
  audit(req, "patient.portal-unlink", "patient", id);
  res.json({ success: true });
});

export default router;
