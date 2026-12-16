import { Router } from "express";
import { db } from "../db.js";
import { requireRole, STAFF_ROLES } from "../auth.js";

const router = Router();

const patientCode = (id) => `P-${String(id).padStart(5, "0")}`;
const visitCode = (id) => `PB-${1000 + id}`;

// Midnight at the start of a day, in the server's local time zone
const startOfDay = (offsetDays = 0) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offsetDays);
  return d;
};

const dayKey = (date) => date.toLocaleDateString("en-CA"); // YYYY-MM-DD, local

const count = async (sql, ...params) => {
  const row = await db.get(sql, params);
  return Number(row?.n || 0);
};

router.get("/dashboard", requireRole(...STAFF_ROLES), async (req, res) => {
  try {
    const isDoctor = req.user.role === "doctor";
    const today = startOfDay(0).toISOString();
    const yesterday = startOfDay(-1).toISOString();
    const weekStart = startOfDay(-6).toISOString();

    const visitsToday = await count("SELECT COUNT(*) AS n FROM visits WHERE created_at >= ?", today);
    const visitsYesterday = await count(
      "SELECT COUNT(*) AS n FROM visits WHERE created_at >= ? AND created_at < ?",
      yesterday,
      today
    );
    const visitsWeek = await count("SELECT COUNT(*) AS n FROM visits WHERE created_at >= ?", weekStart);

    const patientsSeenToday = await count(
      "SELECT COUNT(DISTINCT patient_id) AS n FROM visits WHERE created_at >= ?",
      today
    );

    const patientsTotal = await count("SELECT COUNT(*) AS n FROM patients");
    const patientsToday = await count("SELECT COUNT(*) AS n FROM patients WHERE created_at >= ?", today);

    const flaggedToday = await count(
      "SELECT COUNT(*) AS n FROM visits WHERE flagged = 1 AND created_at >= ?",
      today
    );
    const flaggedTotal = await count("SELECT COUNT(*) AS n FROM visits WHERE flagged = 1");

    // Visits per day for the last 7 days (local dates, oldest first)
    const perDay = new Map();
    for (let i = 6; i >= 0; i--) perDay.set(dayKey(startOfDay(-i)), 0);

    const weekRows = await db.all(
      "SELECT created_at FROM visits WHERE created_at >= ?",
      [weekStart]
    );

    for (const row of weekRows) {
      const key = dayKey(new Date(row.created_at));
      if (perDay.has(key)) perDay.set(key, perDay.get(key) + 1);
    }

    const last7 = [...perDay].map(([date, n]) => ({
      date,
      label: new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short" }),
      count: n,
    }));

    const recentRows = await db.all(
      `SELECT v.id, v.patient_id, v.complaint, v.severity, v.flagged, v.created_at,
              p.full_name, p.age, p.gender
       FROM visits v
       JOIN patients p ON p.id = v.patient_id
       ORDER BY v.created_at DESC, v.id DESC
       LIMIT 6`
    );

    const recent = recentRows.map((r) => ({
      id: visitCode(Number(r.id)),
      patientId: Number(r.patient_id),
      patientCode: patientCode(Number(r.patient_id)),
      patientName: r.full_name,
      age: Number(r.age),
      gender: r.gender,
      complaint: r.complaint,
      severity: r.severity,
      flagged: Number(r.flagged) === 1,
      createdAt: r.created_at,
    }));

    res.json({
      success: true,
      stats: {
        visitsToday,
        visitsYesterday,
        visitsWeek,
        patientsSeenToday,
        patientsTotal,
        patientsToday,
        // Triage information is clinical, so it is hidden from non-doctors
        flaggedToday: isDoctor ? flaggedToday : null,
        flaggedTotal: isDoctor ? flaggedTotal : null,
      },
      last7,
      recent: isDoctor
        ? recent
        : recent.map(({ complaint, severity, flagged, ...basic }) => basic),
      generatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error("Dashboard error:", err);
    res.status(500).json({ success: false, message: "Failed to load dashboard" });
  }
});

export default router;
