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

const count = (sql, ...params) => db.prepare(sql).get(...params).n;

router.get("/dashboard", requireRole(...STAFF_ROLES), (req, res) => {
  const isDoctor = req.user.role === "doctor";
  const today = startOfDay(0).toISOString();
  const yesterday = startOfDay(-1).toISOString();
  const weekStart = startOfDay(-6).toISOString();

  const visitsToday = count("SELECT COUNT(*) AS n FROM visits WHERE created_at >= ?", today);
  const visitsYesterday = count(
    "SELECT COUNT(*) AS n FROM visits WHERE created_at >= ? AND created_at < ?",
    yesterday,
    today
  );
  const visitsWeek = count("SELECT COUNT(*) AS n FROM visits WHERE created_at >= ?", weekStart);

  const patientsSeenToday = count(
    "SELECT COUNT(DISTINCT patient_id) AS n FROM visits WHERE created_at >= ?",
    today
  );

  const patientsTotal = count("SELECT COUNT(*) AS n FROM patients");
  const patientsToday = count("SELECT COUNT(*) AS n FROM patients WHERE created_at >= ?", today);

  const flaggedToday = count(
    "SELECT COUNT(*) AS n FROM visits WHERE flagged = 1 AND created_at >= ?",
    today
  );
  const flaggedTotal = count("SELECT COUNT(*) AS n FROM visits WHERE flagged = 1");

  // Visits per day for the last 7 days (local dates, oldest first)
  const perDay = new Map();
  for (let i = 6; i >= 0; i--) perDay.set(dayKey(startOfDay(-i)), 0);

  const weekRows = db
    .prepare("SELECT created_at FROM visits WHERE created_at >= ?")
    .all(weekStart);

  for (const row of weekRows) {
    const key = dayKey(new Date(row.created_at));
    if (perDay.has(key)) perDay.set(key, perDay.get(key) + 1);
  }

  const last7 = [...perDay].map(([date, n]) => ({
    date,
    label: new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", { weekday: "short" }),
    count: n,
  }));

  const recent = db
    .prepare(
      `SELECT v.id, v.patient_id, v.complaint, v.severity, v.flagged, v.created_at,
              p.full_name, p.age, p.gender
       FROM visits v
       JOIN patients p ON p.id = v.patient_id
       ORDER BY v.created_at DESC, v.id DESC
       LIMIT 6`
    )
    .all()
    .map((r) => ({
      id: visitCode(r.id),
      patientId: r.patient_id,
      patientCode: patientCode(r.patient_id),
      patientName: r.full_name,
      age: r.age,
      gender: r.gender,
      complaint: r.complaint,
      severity: r.severity,
      flagged: r.flagged === 1,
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
});

export default router;
