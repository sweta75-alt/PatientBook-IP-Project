import { Router } from "express";
import path from "path";
import fs from "fs";
import crypto from "crypto";
import { fileURLToPath } from "url";
import multer from "multer";
import { db } from "../db.js";
import { audit } from "../audit.js";
import { requireRole, STAFF_ROLES } from "../auth.js";

const router = Router();

const uploadsDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "data", "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const unique = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`;
    cb(null, unique);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 15 * 1024 * 1024 }, // 15MB max
  fileFilter: (req, file, cb) => {
    const ok =
      file.mimetype === "application/pdf" ||
      /^image\/(jpeg|png|webp)$/.test(file.mimetype);
    cb(ok ? null : new Error("Only PDF, JPG, PNG or WEBP files are allowed"), ok);
  },
});

const toDoc = (r) => ({
  id: r.id,
  patientId: r.patient_id,
  originalName: r.original_name,
  documentType: r.document_type,
  fileSize: r.file_size,
  mimeType: r.mime_type,
  uploadedByName: r.uploaded_by_name,
  createdAt: r.created_at,
});

// ---------- 1. Upload a document for a specific patient (Doctor or Staff) ----------
router.post(
  "/patients/:id/documents",
  requireRole(...STAFF_ROLES),
  upload.single("document"),
  (req, res) => {
    const patientId = Number(req.params.id);
    if (!Number.isInteger(patientId) || patientId < 1) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({ success: false, message: "Invalid patient ID" });
    }

    const patient = db.prepare("SELECT id, full_name FROM patients WHERE id = ?").get(patientId);
    if (!patient) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(404).json({ success: false, message: "Patient not found" });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: "Please select a file to upload" });
    }

    const documentType = (req.body.documentType || "Lab Report").trim();
    const now = new Date().toISOString();

    try {
      const r = db
        .prepare(
          `INSERT INTO patient_documents
           (patient_id, file_name, original_name, file_path, file_size, mime_type, document_type, uploaded_by, uploaded_by_name, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .run(
          patientId,
          req.file.filename,
          req.file.originalname,
          req.file.path,
          req.file.size,
          req.file.mimetype,
          documentType,
          req.user.id,
          req.user.name,
          now
        );

      const docId = Number(r.lastInsertRowid);
      audit(req, "document.upload", "document", docId);

      const saved = db.prepare("SELECT * FROM patient_documents WHERE id = ?").get(docId);

      res.status(201).json({
        success: true,
        message: "Report saved successfully",
        document: toDoc(saved),
      });
    } catch (err) {
      console.error("Failed to save document:", err);
      if (req.file) fs.unlink(req.file.path, () => {});
      res.status(500).json({ success: false, message: "Could not save document record" });
    }
  }
);

// ---------- 2. Get all documents for a patient (Staff view) ----------
router.get("/patients/:id/documents", requireRole(...STAFF_ROLES), (req, res) => {
  const patientId = Number(req.params.id);
  if (!Number.isInteger(patientId) || patientId < 1) {
    return res.status(400).json({ success: false, message: "Invalid patient ID" });
  }

  const docs = db
    .prepare("SELECT * FROM patient_documents WHERE patient_id = ? ORDER BY created_at DESC, id DESC")
    .all(patientId);

  res.json({ success: true, documents: docs.map(toDoc) });
});

// ---------- 3. Download / View a document securely ----------
// Doctor/Staff: can view
// Patient: can ONLY view if this document belongs to a patient linked to their portal_user_id
router.get("/documents/:docId/file", (req, res) => {
  const docId = Number(req.params.docId);
  if (!Number.isInteger(docId) || docId < 1) {
    return res.status(400).json({ success: false, message: "Invalid document ID" });
  }

  const doc = db.prepare("SELECT * FROM patient_documents WHERE id = ?").get(docId);
  if (!doc) {
    return res.status(404).json({ success: false, message: "Document not found" });
  }

  // Authorization check
  const isStaff = STAFF_ROLES.includes(req.user.role);
  if (!isStaff) {
    // Check if the current patient is linked to the patient who owns this document
    const patient = db.prepare("SELECT portal_user_id FROM patients WHERE id = ?").get(doc.patient_id);
    if (!patient || patient.portal_user_id !== req.user.id) {
      return res.status(403).json({ success: false, message: "You do not have permission to view this document" });
    }
  }

  if (!fs.existsSync(doc.file_path)) {
    return res.status(404).json({ success: false, message: "File not found on storage" });
  }

  audit(req, "document.download", "document", docId);

  res.setHeader("Content-Type", doc.mime_type);
  res.setHeader(
    "Content-Disposition",
    `inline; filename="${encodeURIComponent(doc.original_name)}"`
  );
  res.sendFile(path.resolve(doc.file_path));
});

export default router;
