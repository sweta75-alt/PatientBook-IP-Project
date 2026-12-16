import { useEffect, useState } from "react";
import { UserButton, useUser } from "@clerk/react";
import {
  HeartPulse,
  Stethoscope,
  FileText,
  Clock,
  User,
  Phone,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Download,
  Image,
  FileSpreadsheet,
} from "lucide-react";
import { getMyPatients, downloadDocument } from "../utils/api";
import { formatDateTime } from "../utils/format";
import "./PatientPortal.css";

function formatFileSize(bytes) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getDocIcon(mimeType) {
  if (mimeType?.includes("pdf")) return <FileText size={18} className="pdoc-icon-pdf" />;
  if (mimeType?.startsWith("image/")) return <Image size={18} className="pdoc-icon-img" />;
  return <FileSpreadsheet size={18} className="pdoc-icon-generic" />;
}

/* ── Single visit card ── */
function VisitCard({ visit }) {
  const [open, setOpen] = useState(false);

  const severityColor = {
    Mild:     { bg: "#f0fdf4", border: "#86efac", text: "#15803d" },
    Moderate: { bg: "#fffbeb", border: "#fcd34d", text: "#b45309" },
    Severe:   { bg: "#fff1f2", border: "#fca5a5", text: "#b91c1c" },
  }[visit.severity] || { bg: "#f8fafc", border: "#e2e8f0", text: "#475569" };

  return (
    <div className="pv-card">
      {/* Card header — always visible */}
      <div className="pv-card-header" onClick={() => setOpen((o) => !o)}>
        <div className="pv-card-left">
          <span className="pv-visit-id">{visit.id}</span>
          <span className="pv-date">{formatDateTime(visit.createdAt)}</span>
        </div>
        <div className="pv-card-mid">
          <p className="pv-complaint">{visit.complaint}</p>
          {visit.doctorName && (
            <span className="pv-doctor-pill">
              <Stethoscope size={12} />
              Dr. {visit.doctorName}
            </span>
          )}
        </div>
        <div className="pv-card-right">
          <span
            className="pv-severity"
            style={{
              background: severityColor.bg,
              borderColor: severityColor.border,
              color: severityColor.text,
            }}
          >
            {visit.severity}
          </span>
          <button className="pv-toggle" aria-label={open ? "Collapse" : "Expand"}>
            {open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </button>
        </div>
      </div>

      {/* Expanded details */}
      {open && (
        <div className="pv-card-body">
          <div className="pv-detail-grid">
            {visit.doctorName && (
              <div className="pv-detail-block pv-detail-wide">
                <span className="pv-detail-label">
                  <Stethoscope size={12} /> Treating doctor
                </span>
                <span className="pv-detail-value pv-doctor-name">Dr. {visit.doctorName}</span>
              </div>
            )}

            <div className="pv-detail-block">
              <span className="pv-detail-label">
                <Clock size={12} /> Duration of complaint
              </span>
              <span className="pv-detail-value">{visit.duration || "—"}</span>
            </div>

            <div className="pv-detail-block">
              <span className="pv-detail-label">Severity</span>
              <span className="pv-detail-value">{visit.severity}</span>
            </div>

            {visit.conditions?.length > 0 && (
              <div className="pv-detail-block pv-detail-wide">
                <span className="pv-detail-label">Known medical conditions</span>
                <div className="pv-tag-row">
                  {visit.conditions.map((c) => (
                    <span key={c} className="pv-tag">
                      {c}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {visit.allergies && (
              <div className="pv-detail-block">
                <span className="pv-detail-label">
                  <AlertCircle size={12} /> Allergies
                </span>
                <span className="pv-detail-value">{visit.allergies}</span>
              </div>
            )}

            {visit.medications && (
              <div className="pv-detail-block">
                <span className="pv-detail-label">
                  <FileText size={12} /> Current medicines
                </span>
                <span className="pv-detail-value">{visit.medications}</span>
              </div>
            )}
          </div>

          <p className="pv-note">
            This is a summary of what was recorded during your visit. For questions about your
            treatment, contact your clinic directly.
          </p>
        </div>
      )}
    </div>
  );
}

/* ── Patient section ── */
function PatientSection({ patient }) {
  const [downloadingId, setDownloadingId] = useState(null);
  const [docError, setDocError] = useState("");

  const initials = patient.fullName
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  const latestVisit = patient.visits?.[0];
  const documents = patient.documents || [];

  async function handleDownload(doc) {
    setDownloadingId(doc.id);
    setDocError("");
    try {
      await downloadDocument(doc.id, doc.originalName);
    } catch (err) {
      setDocError(err.message || "Failed to download document");
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <section className="pv-patient-section">
      {/* Patient identity header */}
      <div className="pv-patient-header">
        <div className="pv-avatar">{initials}</div>
        <div className="pv-patient-info">
          <h2>{patient.fullName}</h2>
          <div className="pv-patient-meta">
            <span>
              <User size={12} /> {patient.code}
            </span>
            <span>·</span>
            <span>{patient.age} yrs</span>
            <span>·</span>
            <span>{patient.gender}</span>
          </div>
        </div>
        <div className="pv-patient-stats">
          <div className="pv-stat">
            <span className="pv-stat-num">{patient.visits.length}</span>
            <span className="pv-stat-label">Visit{patient.visits.length !== 1 ? "s" : ""}</span>
          </div>
          <div className="pv-stat">
            <span className="pv-stat-num">{documents.length}</span>
            <span className="pv-stat-label">Report{documents.length !== 1 ? "s" : ""}</span>
          </div>
          {latestVisit && (
            <div className="pv-stat">
              <span className="pv-stat-num pv-stat-date">
                {new Date(latestVisit.createdAt).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                })}
              </span>
              <span className="pv-stat-label">Last visit</span>
            </div>
          )}
        </div>
      </div>

      {/* Medical Documents & Reports */}
      <div className="pv-reports-section">
        <div className="pv-visits-heading">
          <h3>Your Lab Reports & Medical Documents</h3>
          <span className="pv-visits-count">
            {documents.length} report{documents.length !== 1 ? "s" : ""}
          </span>
        </div>

        {docError && (
          <p className="rec-error" style={{ marginBottom: 12 }}>
            {docError}
          </p>
        )}

        {documents.length === 0 ? (
          <p className="pv-empty-sub">No lab reports or documents uploaded yet for this patient.</p>
        ) : (
          <div className="pv-reports-list">
            {documents.map((doc) => (
              <div key={doc.id} className="pv-report-card">
                <div className="pv-report-left">
                  <div className="pv-report-icon">{getDocIcon(doc.mimeType)}</div>
                  <div>
                    <strong className="pv-report-name">{doc.originalName}</strong>
                    <div className="pv-report-meta">
                      <span className="pv-tag">{doc.documentType}</span>
                      <span>·</span>
                      <span>{formatDateTime(doc.createdAt)}</span>
                      <span>·</span>
                      <span>{formatFileSize(doc.fileSize)}</span>
                      {doc.uploadedByName && <span>· By {doc.uploadedByName}</span>}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  className="npc-secondary pv-download-btn"
                  onClick={() => handleDownload(doc)}
                  disabled={downloadingId === doc.id}
                >
                  <Download size={14} />
                  {downloadingId === doc.id ? "Loading..." : "View / Download"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Visit history */}
      <div className="pv-visits-list">
        <div className="pv-visits-heading">
          <h3>Visit history</h3>
          <span className="pv-visits-count">
            {patient.visits.length} visit{patient.visits.length !== 1 ? "s" : ""}
          </span>
        </div>

        {patient.visits.length === 0 ? (
          <div className="pv-empty-visits">
            <Clock size={20} />
            <p>No visits recorded yet for this patient.</p>
          </div>
        ) : (
          patient.visits.map((v) => <VisitCard key={v.id} visit={v} />)
        )}
      </div>
    </section>
  );
}

/* ── Main portal page ── */
export default function PatientPortal() {
  const { user } = useUser();
  const [patients, setPatients] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getMyPatients()
      .then((res) => !cancelled && setPatients(res.patients))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, []);

  const email = user?.primaryEmailAddress?.emailAddress;
  const firstName = user?.firstName || "there";

  return (
    <div className="pv-page">
      {/* Top nav */}
      <header className="pv-topbar">
        <div className="pv-brand">
          <div className="pv-brand-icon">
            <HeartPulse size={18} />
          </div>
          <span>PatientBook</span>
          <span className="pv-brand-badge">Patient Portal</span>
        </div>
        <UserButton />
      </header>

      <main className="pv-body">
        {/* Welcome */}
        <div className="pv-welcome">
          <div>
            <p className="pv-eyebrow">PATIENT PORTAL</p>
            <h1>Hello, {firstName} 👋</h1>
            <p className="pv-subtitle">
              Your health records and lab reports from the clinic — visible only to you.
            </p>
          </div>
          {email && (
            <div className="pv-account-pill">
              <Phone size={12} />
              {email}
            </div>
          )}
        </div>

        {/* Loading */}
        {!error && patients === null && (
          <div className="pv-loading">
            <div className="pv-spinner" />
            <p>Loading your records…</p>
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="pv-error-box">
            <AlertCircle size={18} />
            <div>
              <strong>Could not load records</strong>
              <p>{error}</p>
            </div>
          </div>
        )}

        {/* Not linked yet */}
        {patients && patients.length === 0 && (
          <div className="pv-not-linked">
            <div className="pv-not-linked-icon">
              <User size={28} />
            </div>
            <h2>Your account is not connected yet</h2>
            <p>
              Ask the clinic reception to link your records to{" "}
              {email ? (
                <>
                  <strong>{email}</strong>
                </>
              ) : (
                "your account"
              )}
              . This keeps your health data private and accessible only to you.
            </p>
            <div className="pv-steps">
              <div className="pv-step">
                <span>1</span>
                <p>Visit the clinic and give your registered email to the receptionist</p>
              </div>
              <div className="pv-step">
                <span>2</span>
                <p>The clinic links your medical record to this account</p>
              </div>
              <div className="pv-step">
                <span>3</span>
                <p>Come back here — your visits and reports will appear automatically</p>
              </div>
            </div>
          </div>
        )}

        {/* Patient records */}
        {patients && patients.length > 0 && (
          <>
            {patients.length > 1 && (
              <div className="pv-multi-notice">
                <User size={14} />
                {patients.length} patient records linked to your account (e.g. family members)
              </div>
            )}
            {patients.map((p) => (
              <PatientSection key={p.id} patient={p} />
            ))}
          </>
        )}

        <p className="pv-footer-note">
          PatientBook · Patient Portal · Records are read-only. Contact your clinic for corrections.
        </p>
      </main>
    </div>
  );
}
