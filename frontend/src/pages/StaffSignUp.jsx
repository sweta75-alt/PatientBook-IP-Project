import { Link, Navigate } from "react-router-dom";
import { SignUp, useUser } from "@clerk/react";
import { HeartPulse } from "lucide-react";
import "./auth.css";

export default function StaffSignUp() {
  const { isLoaded, isSignedIn } = useUser();

  if (isLoaded && isSignedIn) return <Navigate to="/" replace />;

  return (
    <div className="auth-page">
      <div className="auth-stack">
        <div className="auth-brand">
          <div className="brand-icon">
            <HeartPulse size={18} />
          </div>
          PatientBook · Create staff account
        </div>

        <SignUp
          routing="path"
          path="/staff/sign-up"
          signInUrl="/staff/sign-in"
          fallbackRedirectUrl="/"
        />

        <p className="auth-note">
          After you register, the clinic administrator must approve your role
          (doctor, receptionist or admin) before you can open patient records.{" "}
          <Link to="/login">Back</Link>
        </p>
      </div>
    </div>
  );
}
