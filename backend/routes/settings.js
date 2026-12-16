import { Router } from "express";
import { z } from "zod";
import { db } from "../db.js";
import { audit } from "../audit.js";
import { requireRole, STAFF_ROLES } from "../auth.js";

const router = Router();

const settingsSchema = z.object({
  clinicName: z.string().trim().max(100).default(""),
  clinicPhone: z.string().trim().max(25).default(""),
  specialization: z.string().trim().max(100).default("General Medicine"),
  registrationNo: z.string().trim().max(50).default(""),
  address: z.string().trim().max(200).default(""),
  language: z.string().trim().default("English"),
  dateFormat: z.string().trim().default("DD/MM/YYYY"),
});

// GET /api/settings - Read clinic settings directly from Turso database
router.get("/settings", async (req, res) => {
  try {
    const row = await db.get("SELECT * FROM clinic_settings WHERE id = 1");
    res.json({
      success: true,
      settings: {
        clinicName: row?.clinic_name || "",
        clinicPhone: row?.clinic_phone || "",
        specialization: row?.specialization || "General Medicine",
        registrationNo: row?.registration_no || "",
        address: row?.address || "",
        language: row?.language || "English",
        dateFormat: row?.date_format || "DD/MM/YYYY",
        updatedAt: row?.updated_at,
      },
    });
  } catch (err) {
    console.error("Get settings error:", err);
    res.status(500).json({ success: false, message: "Failed to load settings" });
  }
});

// POST /api/settings - Update clinic settings in Turso database (Staff only)
router.post("/settings", requireRole(...STAFF_ROLES), async (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({ success: false, message: "Invalid settings data" });
  }

  const { clinicName, clinicPhone, specialization, registrationNo, address, language, dateFormat } =
    parsed.data;
  const now = new Date().toISOString();

  try {
    await db.run(
      `INSERT INTO clinic_settings (id, clinic_name, clinic_phone, specialization, registration_no, address, language, date_format, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         clinic_name = excluded.clinic_name,
         clinic_phone = excluded.clinic_phone,
         specialization = excluded.specialization,
         registration_no = excluded.registration_no,
         address = excluded.address,
         language = excluded.language,
         date_format = excluded.date_format,
         updated_at = excluded.updated_at`,
      [
        clinicName,
        clinicPhone,
        specialization,
        registrationNo,
        address,
        language,
        dateFormat,
        now,
      ]
    );

    await audit(req, "settings.update", "settings", "1");

    res.json({ success: true, message: "Clinic settings saved to cloud database successfully" });
  } catch (err) {
    console.error("Save settings error:", err);
    res.status(500).json({ success: false, message: "Failed to save settings" });
  }
});

export default router;
