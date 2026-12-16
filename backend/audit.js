import { db } from "./db.js";

// Records who did what. Only IDs go in here, never patient details.
export async function audit(req, action, entity, entityId = null) {
  try {
    await db.run(
      `INSERT INTO audit_logs (at, actor, role, action, entity, entity_id, ip)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        new Date().toISOString(),
        req.user?.id ?? "anonymous",
        req.user?.role ?? "none",
        action,
        entity,
        entityId === null ? null : String(entityId),
        req.ip ?? null,
      ]
    );
  } catch (err) {
    console.error("Audit log failed:", err.message);
  }
}
