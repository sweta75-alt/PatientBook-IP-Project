import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Plus, Printer } from "lucide-react";
import { getPatient } from "../utils/api";
import { formatDate, OWNER_LABELS } from "../utils/format";
import VisitCard from "../components/VisitCard";
import PortalAccess from "../components/PortalAccess";
import PatientDocuments from "../components/PatientDocuments";
import { useRole } from "../components/RequireRole";
import "../components/records.css";

export default function PatientDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const { role } = useRole();

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError("");

    getPatient(id)
      .then((res) => !cancelled && setData(res))
      .catch((err) => !cancelled && setError(err.message));

    return () => {
      cancelled = true;
    };
  }, [id]);

  if (error) {
    return (
      <section className="panel">
        <p className="rec-error">{error}</p>
        <p style={{ marginTop: 12 }}>
          <Link to="/patients" className="rec-back">← Back to patients</Link>
        </p>
      </section>
    );
  }

  if (!data) return <p className="muted">Loading...</p>;

  const { patient, visits: rawVisits, documents = [], family = [], restricted } = data;
  const visits = rawVisits ?? [];

  return (
    <>
      <p className="no-print" style={{ marginBottom: 14 }}>
        <Link to="/patients" className="rec-back">
          <ArrowLeft size={14} style={{ verticalAlign: "-2px" }} /> All patients
        </Link>
      </p>

      <section className="panel" style={{ marginBottom: 20 }}>
        <div className="rec-profile">
          <div className="avatar">{patient.fullName.charAt(0)}</div>
          <div>
            <h2>{patient.fullName}</h2>
            <small>Patient ID {patient.code}</small>
          </div>

          <div className="rec-profile-actions no-print">
            <button className="npc-secondary" onClick={() => window.print()}>
              <Printer size={16} /> Print
            </button>
            {role === "doctor" && (
              <Link to="/new-case" className="primary-button">
                <Plus size={17} /> New case
              </Link>
            )}
          </div>
        </div>

        <div className="rec-facts">
          <div className="rec-fact"><span>Age / Gender</span><strong>{patient.age} yrs · {patient.gender}</strong></div>
          <div className="rec-fact"><span>Phone</span><strong>{patient.phone}</strong><small className="muted">{OWNER_LABELS[patient.phoneOwner]}</small></div>
          <div className="rec-fact"><span>Language</span><strong>{patient.language}</strong></div>
          <div className="rec-fact"><span>Registered</span><strong>{formatDate(patient.createdAt)}</strong></div>
        </div>
      </section>

      {/* Patient Portal Linking */}
      <PortalAccess key={patient.id} patient={patient} />

      {/* Medical Documents & Reports Section */}
      <PatientDocuments patientId={patient.id} initialDocuments={documents} />

      {/* Same phone / Family section */}
      {family.length > 0 && (
        <section className="panel" style={{ marginBottom: 20 }}>
          <div className="panel-header">
            <div>
              <h2>Same phone number</h2>
              <p>Other people registered with {patient.phone}, usually family members.</p>
            </div>
          </div>

          <div className="rec-family">
            {family.map((m) => (
              <Link key={m.id} to={`/patients/${m.id}`} className="rec-family-item">
                <div className="avatar">{m.fullName.charAt(0)}</div>
                <div>
                  <strong>{m.fullName}</strong>
                  <small>
                    ID {m.code} · {m.age} yrs · {m.gender}
                  </small>
                </div>
                <span className="badge teal">{OWNER_LABELS[m.phoneOwner]}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      {restricted && (
        <section className="panel">
          <h2>Clinical records</h2>
          <p className="muted" style={{ marginTop: 8 }}>
            Visit notes and clinical details are visible to doctors only. You can
            see registration details, the shared phone number and portal access.
          </p>
        </section>
      )}

      {!restricted && (
        <section className="panel">
          <div className="panel-header">
            <div>
              <h2>Visit history</h2>
              <p>
                {visits.length} visit{visits.length === 1 ? "" : "s"}, newest first. Click a visit to open it.
              </p>
            </div>
          </div>

          {visits.length === 0 ? (
            <p className="rec-empty">No visits recorded yet.</p>
          ) : (
            <div className="rec-visits">
              {visits.map((v, i) => (
                <VisitCard key={v.id} visit={v} defaultOpen={i === 0} />
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}
