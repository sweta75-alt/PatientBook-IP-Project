import { useEffect, useState } from "react";
import { useUser } from "@clerk/react";
import { useRole } from "../components/RequireRole";
import { getSettings, updateSettings } from "../utils/api";
import "./Settings.css";

const DEFAULT_CLINIC = {
  clinicName: "",
  clinicPhone: "",
  specialization: "General Medicine",
  address: "",
  registrationNo: "",
  language: "English",
  dateFormat: "DD/MM/YYYY",
};

const SPECIALISATIONS = [
  "General Medicine",
  "Ayurveda",
  "Homeopathy",
  "Unani",
  "Siddha",
  "Dentistry",
  "Paediatrics",
  "Other",
];

export default function Settings() {
  const { user } = useUser();
  const { role } = useRole();

  const [clinic, setClinic] = useState(DEFAULT_CLINIC);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  // Load directly from backend SQLite database on mount
  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    getSettings()
      .then((res) => {
        if (!cancelled && res.success && res.settings) {
          setClinic({
            ...DEFAULT_CLINIC,
            ...res.settings,
          });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.warn("Could not load server settings, checking local fallback:", err.message);
          try {
            const raw = localStorage.getItem("patientbook-settings");
            if (raw) setClinic({ ...DEFAULT_CLINIC, ...JSON.parse(raw) });
          } catch {}
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function handleChange(e) {
    const { name, value } = e.target;
    setClinic((prev) => ({ ...prev, [name]: value }));
    setSaved(false);
    setError("");
  }

  async function handleSave(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setSaved(false);

    try {
      // 1. Save directly to backend SQLite database
      const res = await updateSettings(clinic);
      if (res.success) {
        // Also keep local copy synced
        localStorage.setItem("patientbook-settings", JSON.stringify(clinic));
        setSaved(true);
      } else {
        setError(res.message || "Failed to save settings on server.");
      }
    } catch (err) {
      setError(err.message || "Could not reach the server to save settings.");
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setClinic(DEFAULT_CLINIC);
    setSaved(false);
    setError("");
  }

  const ROLE_LABEL = { doctor: "Doctor", receptionist: "Receptionist", admin: "Administrator" };
  const ROLE_COLOR = { doctor: "#2563eb", receptionist: "#7c3aed", admin: "#0891b2" };

  return (
    <main className="settings-page">
      {/* Header */}
      <header className="settings-header">
        <div>
          <p className="settings-eyebrow">PREFERENCES & CONFIGURATION</p>
          <h1>Settings</h1>
          <p className="settings-subtitle">
            Manage your clinic details and application preferences.
          </p>
        </div>
        <div className="settings-header-icon" aria-hidden="true">
          ⚙
        </div>
      </header>

      {/* Notice — Connected to Server Database */}
      <section className="settings-notice">
        <span className="settings-notice-icon">✓</span>
        <div>
          <strong>Database-Connected Configuration</strong>
          <p>
            Clinic profile and preferences are saved directly to your server's SQLite database.
            Changes persist across all doctor and staff sessions.
          </p>
        </div>
      </section>

      {/* Account info — read-only, from Clerk */}
      <section className="settings-card">
        <div className="settings-card-heading">
          <div>
            <h2>Account</h2>
            <p>Your Clerk-authenticated identity and system role.</p>
          </div>
          <span aria-hidden="true" className="settings-card-icon">
            👤
          </span>
        </div>

        <div className="settings-account-row">
          <div className="settings-account-field">
            <span className="settings-account-label">Full name</span>
            <span className="settings-account-value">
              {user?.fullName || user?.firstName || "—"}
            </span>
          </div>
          <div className="settings-account-field">
            <span className="settings-account-label">Email</span>
            <span className="settings-account-value">
              {user?.primaryEmailAddress?.emailAddress || "—"}
            </span>
          </div>
          <div className="settings-account-field">
            <span className="settings-account-label">System role</span>
            <span
              className="settings-role-badge"
              style={{
                background: `${ROLE_COLOR[role]}18`,
                color: ROLE_COLOR[role],
                borderColor: `${ROLE_COLOR[role]}40`,
              }}
            >
              {ROLE_LABEL[role] || role || "—"}
            </span>
          </div>
          <div className="settings-account-field">
            <span className="settings-account-label">User ID</span>
            <span className="settings-account-value settings-mono">
              {user?.id ? user.id.slice(0, 18) + "…" : "—"}
            </span>
          </div>
        </div>

        <p className="settings-account-note">
          To change your name or email, use the Clerk profile button (top-right avatar).
          Role changes require an administrator.
        </p>
      </section>

      {/* Clinic + Doctor settings — editable */}
      <form onSubmit={handleSave}>
        <section className="settings-card">
          <div className="settings-card-heading">
            <div>
              <h2>Clinic information</h2>
              <p>Saved in backend database and displayed across reports.</p>
            </div>
            <span className="settings-card-icon" aria-hidden="true">
              ⌂
            </span>
          </div>

          <div className="settings-grid">
            <div className="settings-field">
              <label htmlFor="clinicName">Clinic / hospital name</label>
              <input
                id="clinicName"
                name="clinicName"
                value={clinic.clinicName}
                onChange={handleChange}
                placeholder="e.g. City Health Clinic"
                maxLength={100}
                disabled={loading}
              />
            </div>

            <div className="settings-field">
              <label htmlFor="clinicPhone">Clinic contact number</label>
              <input
                id="clinicPhone"
                name="clinicPhone"
                type="tel"
                value={clinic.clinicPhone}
                onChange={handleChange}
                placeholder="e.g. 98XXXXXXXX"
                maxLength={20}
                disabled={loading}
              />
            </div>

            <div className="settings-field">
              <label htmlFor="specialization">Specialisation</label>
              <select
                id="specialization"
                name="specialization"
                value={clinic.specialization}
                onChange={handleChange}
                disabled={loading}
              >
                {SPECIALISATIONS.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="settings-field">
              <label htmlFor="registrationNo">
                Registration / license number <span className="settings-optional">(optional)</span>
              </label>
              <input
                id="registrationNo"
                name="registrationNo"
                value={clinic.registrationNo}
                onChange={handleChange}
                placeholder="e.g. MCI-XXXXX"
                maxLength={50}
                disabled={loading}
              />
            </div>

            <div className="settings-field settings-field-full">
              <label htmlFor="address">
                Clinic address <span className="settings-optional">(optional)</span>
              </label>
              <input
                id="address"
                name="address"
                value={clinic.address}
                onChange={handleChange}
                placeholder="Street, city, PIN code"
                maxLength={200}
                disabled={loading}
              />
            </div>
          </div>
        </section>

        <section className="settings-card">
          <div className="settings-card-heading">
            <div>
              <h2>Display preferences</h2>
              <p>How dates and language appear in the interface.</p>
            </div>
            <span className="settings-card-icon" aria-hidden="true">
              ☷
            </span>
          </div>

          <div className="settings-grid">
            <div className="settings-field">
              <label htmlFor="language">Interface language</label>
              <select
                id="language"
                name="language"
                value={clinic.language}
                onChange={handleChange}
                disabled={loading}
              >
                <option value="English">English</option>
                <option value="Hindi">Hindi (coming soon)</option>
              </select>
            </div>

            <div className="settings-field">
              <label htmlFor="dateFormat">Date format</label>
              <select
                id="dateFormat"
                name="dateFormat"
                value={clinic.dateFormat}
                onChange={handleChange}
                disabled={loading}
              >
                <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                <option value="YYYY-MM-DD">YYYY-MM-DD (ISO)</option>
              </select>
            </div>
          </div>
        </section>

        {/* Feedback */}
        {saved && (
          <p className="settings-message success" role="status">
            ✓ Settings saved to server database successfully.
          </p>
        )}
        {error && (
          <p className="settings-message error" role="alert">
            {error}
          </p>
        )}

        <div className="settings-actions">
          <button
            type="button"
            className="settings-reset-button"
            onClick={handleReset}
            disabled={saving}
          >
            Reset to defaults
          </button>
          <button type="submit" className="settings-save-button" disabled={saving}>
            {saving ? "Saving to database..." : "Save settings"}
          </button>
        </div>
      </form>

      {/* System info — read-only */}
      <section className="settings-card settings-system-card">
        <div className="settings-card-heading">
          <div>
            <h2>System information</h2>
            <p>Current build details for reference.</p>
          </div>
          <span className="settings-card-icon" aria-hidden="true">
            ℹ
          </span>
        </div>

        <div className="settings-sysinfo-grid">
          {[
            ["Application", "PatientBook"],
            ["Version", "2.1 · Clinical Preparation"],
            ["Frontend", "React 18 + Vite"],
            ["Backend", "Node.js + Express"],
            ["Database", "SQLite (better-sqlite3)"],
            ["Settings Storage", "SQLite database (clinic_settings table)"],
            ["Auth", "Clerk (JWT, role-based)"],
            ["Document Storage", "Server filesystem + SQLite link"],
            ["Audit trail", "Active (database logged)"],
          ].map(([k, v]) => (
            <div key={k} className="settings-sysinfo-row">
              <span className="settings-sysinfo-key">{k}</span>
              <span className="settings-sysinfo-val">{v}</span>
            </div>
          ))}
        </div>
      </section>

      <p className="settings-footer">
        PatientBook 2.1 · Clinical preparation system · Connected to SQLite database
      </p>
    </main>
  );
}
