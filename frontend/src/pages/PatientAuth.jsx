import { Link, Navigate } from "react-router-dom";
import { SignIn, SignUp, useUser } from "@clerk/react";
import { HeartPulse } from "lucide-react";
import "./auth.css";

function Frame({ title, children, note }) {
  return (
    <div className="auth-page">
      <div className="auth-stack">
        <div className="auth-brand">
          <div className="brand-icon">
            <HeartPulse size={18} />
          </div>
          {title}
        </div>
        {children}
        <p className="auth-note">
          {note} <Link to="/login">Back</Link>
        </p>
      </div>
    </div>
  );
}

export function PatientSignIn() {
  const { isLoaded, isSignedIn } = useUser();
  if (isLoaded && isSignedIn) return <Navigate to="/portal" replace />;

  return (
    <Frame
      title="PatientBook · Patient sign in"
      note="After you create an account, the clinic links it to your records."
    >
      <SignIn
        routing="path"
        path="/patient/sign-in"
        signUpUrl="/patient/sign-up"
        fallbackRedirectUrl="/portal"
      />
    </Frame>
  );
}

export function PatientSignUp() {
  const { isLoaded, isSignedIn } = useUser();
  if (isLoaded && isSignedIn) return <Navigate to="/portal" replace />;

  return (
    <Frame
      title="PatientBook · Create patient account"
      note="Use the email address the clinic has on file for you."
    >
      <SignUp
        routing="path"
        path="/patient/sign-up"
        signInUrl="/patient/sign-in"
        fallbackRedirectUrl="/portal"
      />
    </Frame>
  );
}
