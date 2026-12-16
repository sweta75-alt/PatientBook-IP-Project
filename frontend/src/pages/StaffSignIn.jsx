import { Link, Navigate } from "react-router-dom";
import { SignIn, useUser } from "@clerk/react";
import { HeartPulse } from "lucide-react";
import "./auth.css";

export default function StaffSignIn() {
  const { isLoaded, isSignedIn } = useUser();

  if (isLoaded && isSignedIn) return <Navigate to="/" replace />;

  return (
    <div className="auth-page">
      <div className="auth-stack">
        <div className="auth-brand">
          <div className="brand-icon">
            <HeartPulse size={18} />
          </div>
          PatientBook · Clinic staff
        </div>

        <SignIn
          routing="path"
          path="/staff/sign-in"
          signUpUrl="/staff/sign-up"
          fallbackRedirectUrl="/"
        />

        <p className="auth-note">
          New staff accounts need approval from the clinic administrator before
          they can see any patient information. <Link to="/login">Back</Link>
        </p>
      </div>
    </div>
  );
}
