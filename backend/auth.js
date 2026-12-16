import { clerkClient, getAuth } from "@clerk/express";

export const STAFF_ROLES = ["doctor", "receptionist", "admin"];

// The role lives in Clerk "public metadata", which only an administrator can
// change (users cannot edit it themselves). Anyone without a staff role is a patient.
const cache = new Map();
const TTL_MS = 30 * 1000;

async function loadUser(userId) {
  const hit = cache.get(userId);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.user;

  const u = await clerkClient.users.getUser(userId);
  const raw = u.publicMetadata?.role;

  const user = {
    id: userId,
    role: STAFF_ROLES.includes(raw) ? raw : "patient",
    name:
      [u.firstName, u.lastName].filter(Boolean).join(" ") ||
      u.username ||
      u.emailAddresses?.[0]?.emailAddress ||
      "User",
  };

  cache.set(userId, { user, at: Date.now() });
  return user;
}

// Everything under /api needs a signed-in user
export async function attachUser(req, res, next) {
  const { isAuthenticated, userId } = getAuth(req);

  if (!isAuthenticated) {
    return res.status(401).json({ success: false, message: "Please sign in to continue" });
  }

  try {
    req.user = await loadUser(userId);
    next();
  } catch (err) {
    console.error("Could not load user from Clerk:", err.message);
    res.status(500).json({ success: false, message: "Could not verify your account" });
  }
}

// Enforced on the server, so hiding a button in the browser is never the only protection
export const requireRole =
  (...roles) =>
  (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res
        .status(403)
        .json({ success: false, message: "You do not have access to this information" });
    }
    next();
  };
