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
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ok =
      file.mimetype === "application/pdf" ||
      /^image\/(jpeg|png|webp)$/.test(file.mimetype);
    cb(ok ? null : new Error("Only PDF, JPG, PNG or WEBP files are allowed"), ok);
  },
});

const toDoc = (r) => ({
  id: Number(r.id),
  patientId: Number(r.patient_id),
  originalName: r.original_name,
  documentType: r.document_type,
  fileSize: Number(r.file_size),
  mimeType: r.mime_type,
  uploadedByName: r.uploaded_by_name,
  createdAt: r.created_at,
});

// ---------- 1. Upload a document for a specific patient ----------
router.post(
  "/patients/:id/documents",
  requireRole(...STAFF_ROLES),
  upload.single("document"),
  async (req, res) => {
    const patientId = Number(req.params.id);
    if (!Number.isInteger(patientId) || patientId < 1) {
      if (req.file) fs.unlink(req.file.path, () => {});
      return res.status(400).json({ success: false, message: "Invalid patient ID" });
    }

    try {
      const patient = await db.get("SELECT id, full_name FROM patients WHERE id = ?", [patientId]);
      if (!patient) {
        if (req.file) fs.unlink(req.file.path, () => {});
        return res.status(404).json({ success: false, message: "Patient not found" });
      }

      if (!req.file) {
        return res.status(400).json({ success: false, message: "Please select a file to upload" });
      }

      const documentType = (req.body.documentType || "Lab Report").trim();
      const now = new Date().toISOString();

      const r = await db.run(
        `INSERT INTO patient_documents
         (patient_id, file_name, original_name, file_path, file_size, mime_type, document_type, uploaded_by, uploaded_by_name, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          patientId,
          req.file.filename,
          req.file.originalname,
          req.file.path,
          req.file.size,
          req.file.mimetype,
          documentType,
          req.user.id,
          req.user.name,
          now,
        ]
      );

      const docId = Number(r.lastInsertRowid);
      await audit(req, "document.upload", "document", docId);

      const saved = await db.get("SELECT * FROM patient_documents WHERE id = ?", [docId]);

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

// ---------- 2. Get all documents for a patient ----------
router.get("/patients/:id/documents", requireRole(...STAFF_ROLES), async (req, res) => {
  const patientId = Number(req.params.id);
  if (!Number.isInteger(patientId) || patientId < 1) {
    return res.status(400).json({ success: false, message: "Invalid patient ID" });
  }

  try {
    const docs = await db.all(
      "SELECT * FROM patient_documents WHERE patient_id = ? ORDER BY created_at DESC, id DESC",
      [patientId]
    );

    res.json({ success: true, documents: docs.map(toDoc) });
  } catch (err) {
    console.error("Fetch documents error:", err);
    res.status(500).json({ success: false, message: "Failed to load documents" });
  }
});

// ---------- 3. Download / View a document securely ----------
router.get("/documents/:docId/file", async (req, res) => {
  const docId = Number(req.params.docId);
  if (!Number.isInteger(docId) || docId < 1) {
    return res.status(400).json({ success: false, message: "Invalid document ID" });
  }

  try {
    const doc = await db.get("SELECT * FROM patient_documents WHERE id = ?", [docId]);
    if (!doc) {
      return res.status(404).json({ success: false, message: "Document not found" });
    }

    const isStaff = STAFF_ROLES.includes(req.user.role);
    if (!isStaff) {
      const patient = await db.get("SELECT portal_user_id FROM patients WHERE id = ?", [doc.patient_id]);
      if (!patient || patient.portal_user_id !== req.user.id) {
        return res.status(403).json({ success: false, message: "You do not have permission to view this document" });
      }
    }

    if (!fs.existsSync(doc.file_path)) {
      return res.status(404).json({ success: false, message: "File not found on storage" });
    }

    await audit(req, "document.download", "document", docId);

    res.setHeader("Content-Type", doc.mime_type);
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${encodeURIComponent(doc.original_name)}"`
    );
    res.sendFile(path.resolve(doc.file_path));
  } catch (err) {
    console.error("Download document error:", err);
    res.status(500).json({ success: false, message: "Failed to access document" });
  }
});

export default router;

