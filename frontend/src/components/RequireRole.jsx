import { Link, Navigate } from "react-router-dom";
import { useClerk, useUser } from "@clerk/react";
import { LockKeyhole } from "lucide-react";
import "../pages/auth.css";

export const STAFF_ROLES = ["doctor", "receptionist", "admin"];

// The role comes from Clerk public metadata. This is only used to decide what to
// SHOW. The backend checks the role again on every request.
export function useRole() {
  const { isLoaded, isSignedIn, user } = useUser();
  const raw = user?.publicMetadata?.role;
  const role = STAFF_ROLES.includes(raw) ? raw : "patient";
  return { isLoaded, isSignedIn, role, user };
}

// Whole-area guard: signed out goes to that area's login page
export default function RequireRole({ allow, signInPath, children }) {
  const { isLoaded, isSignedIn, role } = useRole();
  const { signOut } = useClerk();

  if (!isLoaded) return <p className="muted" style={{ padding: 24 }}>Loading...</p>;
  if (!isSignedIn) return <Navigate to={signInPath} replace />;

  if (!allow.includes(role)) {
    const isPatient = role === "patient";

    return (
      <div className="auth-page">
        <div className="auth-card">
          <LockKeyhole size={34} className="auth-lock" />
          <h1>{isPatient ? "Staff access needed" : "This area is for patients"}</h1>
          <p>
            {isPatient
              ? "This area is for clinic staff. If you work at the clinic, ask your administrator to approve your account. If you are a patient, open your patient portal."
              : "Your staff account does not have access to the patient portal. Staff members use the clinic dashboard."}
          </p>

          <div className="auth-actions">
            <Link to={isPatient ? "/portal" : "/"} className="primary-button">
              {isPatient ? "Go to patient portal" : "Go to dashboard"}
            </Link>
            <button type="button" className="npc-secondary" onClick={() => signOut()}>
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return children;
}

// Page-level guard inside the staff area, for example doctor-only pages
export function RoleOnly({ allow, title, children }) {
  const { role } = useRole();

  if (!allow.includes(role)) {
    return (
      <section className="panel">
        <h2>{title || "Restricted"}</h2>
        <p className="muted" style={{ marginTop: 8 }}>
          This page is available to {allow.join(" / ")} accounts only. Your account
          is signed in as {role}.
        </p>
      </section>
    );
  }

  return children;
}
