import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "@clerk/react";

import { setTokenProvider } from "./utils/api";
import RequireRole, { RoleOnly, STAFF_ROLES } from "./components/RequireRole";
import Layout from "./components/Layout";

import LoginChoice from "./pages/LoginChoice";
import StaffSignIn from "./pages/StaffSignIn";
import StaffSignUp from "./pages/StaffSignUp";
import { PatientSignIn, PatientSignUp } from "./pages/PatientAuth";
import PatientPortal from "./pages/PatientPortal";

import Dashboard from "./pages/Dashboard";
import NewPatientCase from "./pages/NewPatientCase";
import Patients from "./pages/Patients";
import PatientDetail from "./pages/PatientDetail";
import CaseHistory from "./pages/CaseHistory";
import Placeholder from "./pages/Placeholder";
import DocumentsPage from "./pages/Documents.jsx";
import Settings from "./pages/Settings.jsx";

// Gives the API helper a way to fetch the current sign-in token
function AuthBridge() {
  const { getToken } = useAuth();

  useEffect(() => {
    setTokenProvider(() => getToken());
  }, [getToken]);

  return null;
}

const doctorOnly = (title, element) => (
  <RoleOnly allow={["doctor"]} title={title}>
    {element}
  </RoleOnly>
);

export default function App() {
  return (
    <>
      <AuthBridge />

      <Routes>
        {/* Public sign-in pages */}
        <Route path="/login" element={<LoginChoice />} />
        <Route path="/staff/sign-in/*" element={<StaffSignIn />} />
        <Route path="/staff/sign-up/*" element={<StaffSignUp />} />
        <Route path="/patient/sign-in/*" element={<PatientSignIn />} />
        <Route path="/patient/sign-up/*" element={<PatientSignUp />} />

        {/* Patient area: patients only */}
        <Route
          path="/portal"
          element={
            <RequireRole allow={["patient"]} signInPath="/patient/sign-in">
              <PatientPortal />
            </RequireRole>
          }
        />

        {/* Staff area */}
        <Route
          element={
            <RequireRole allow={STAFF_ROLES} signInPath="/login">
              <Layout />
            </RequireRole>
          }
        >
          <Route path="/" element={<Dashboard />} />
          <Route path="/patients" element={<Patients />} />
          <Route path="/patients/:id" element={<PatientDetail />} />
          <Route path="/new-case" element={doctorOnly("New Patient Case", <NewPatientCase />)} />
          <Route path="/history" element={doctorOnly("Case History", <CaseHistory />)} />
          <Route path="/documents" element={doctorOnly("Documents", <DocumentsPage />)} />
          <Route path="/settings" element={<Settings />} />
          <Route path="*" element={<Placeholder title="Page not found" />} />
        </Route>

        <Route path="/staff" element={<Navigate to="/staff/sign-in" replace />} />
      </Routes>
    </>
  );
}
