import { Link } from "react-router-dom";
import { useClerk } from "@clerk/react";
import { HeartPulse, Stethoscope, UserRound } from "lucide-react";
import { useRole } from "../components/RequireRole";
import "./auth.css";

export default function LoginChoice() {
  const { isLoaded, isSignedIn, role, user } = useRole();
  const { signOut } = useClerk();

  const email = user?.primaryEmailAddress?.emailAddress;

  return (
    <div className="auth-page">
      <div className="auth-card" style={{ maxWidth: 560 }}>
        <div className="auth-brand" style={{ justifyContent: "center", marginBottom: 6 }}>
          <div className="brand-icon">
            <HeartPulse size={18} />
          </div>
          PatientBook
        </div>

        {isLoaded && isSignedIn && (
          <div className="auth-signed">
            <p>
              You are signed in as <strong>{email || "your account"}</strong> ({role}).
            </p>
            <div className="auth-actions" style={{ marginTop: 12 }}>
              <Link to={role === "patient" ? "/portal" : "/"} className="primary-button">
                Continue
              </Link>
              <button type="button" className="npc-secondary" onClick={() => signOut()}>
                Sign out to use another account
              </button>
            </div>
          </div>
        )}

        <p>Choose how you want to sign in.</p>

        <div className="role-grid">
          <Link to="/staff/sign-in" className="role-card">
            <Stethoscope size={26} />
            <strong>Clinic staff</strong>
            <span>Doctors, receptionists and administrators.</span>
          </Link>

          <Link to="/patient/sign-in" className="role-card">
            <UserRound size={26} />
            <strong>Patient</strong>
            <span>View your own visit summaries.</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
