import { Link } from "react-router-dom";
import { AlertTriangle } from "lucide-react";
import { formatDateTime } from "../utils/format";
import "./records.css";

const SEVERITY_BADGE = { Mild: "green", Moderate: "amber", Severe: "red" };

export default function VisitCard({ visit, showPatient = false, defaultOpen = false }) {
  const list = (items) => (items && items.length ? items.join(", ") : "—");

  return (
    <details className={`rec-visit ${visit.flagged ? "flagged" : ""}`} open={defaultOpen}>
      <summary>
        <div className="rec-visit-top">
          <span className="rec-visit-id">Case {visit.id}</span>
          <span className="rec-visit-date">{formatDateTime(visit.createdAt)}</span>

          {visit.flagged && (
            <span className="badge amber">
              <AlertTriangle size={11} style={{ verticalAlign: "-1px" }} /> Priority review
            </span>
          )}
          <span className={`badge ${SEVERITY_BADGE[visit.severity] || "teal"}`}>
            {visit.severity}
          </span>
        </div>

        {showPatient && (
          <div className="rec-visit-patient">
            <Link to={`/patients/${visit.patientId}`} onClick={(e) => e.stopPropagation()}>
              {visit.patientName}
            </Link>{" "}
            · ID {visit.patientCode} · {visit.age} yrs · {visit.gender}
          </div>
        )}

        <p className="rec-visit-complaint">{visit.complaint}</p>
      </summary>

      <div className="rec-visit-body">
        <dl>
          <div>
            <dt>Duration</dt>
            <dd>{visit.duration}</dd>
          </div>
          <div>
            <dt>Severity</dt>
            <dd>{visit.severity}</dd>
          </div>
          <div className="rec-wide">
            <dt>Existing conditions</dt>
            <dd>{list(visit.conditions)}</dd>
          </div>
          <div>
            <dt>Allergies</dt>
            <dd>{visit.allergies || "None reported"}</dd>
          </div>
          <div>
            <dt>Current medicines</dt>
            <dd>{visit.medications || "None reported"}</dd>
          </div>
          <div>
            <dt>Smoking / tobacco</dt>
            <dd>{visit.smoking || "Not specified"}</dd>
          </div>
          <div>
            <dt>Treating doctor</dt>
            <dd>{visit.doctorName || "Not recorded"}</dd>
          </div>
          <div>
            <dt>Other notes</dt>
            <dd>{visit.notes || "—"}</dd>
          </div>
        </dl>

        <div className="rec-note">
          Recorded information only. The priority flag is an automated keyword
          check, not a diagnosis. A qualified clinician must review this visit.
        </div>
      </div>
    </details>
  );
}

