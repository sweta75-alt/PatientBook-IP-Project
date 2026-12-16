import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { getPatients } from "../utils/api";
import { formatDate, OWNER_LABELS } from "../utils/format";
import { useRole } from "../components/RequireRole";
import "../components/records.css";

export default function Patients() {
  const [query, setQuery] = useState("");
  const [patients, setPatients] = useState(null);
  const [error, setError] = useState("");
  const { role } = useRole();

  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const data = await getPatients(query.trim());
        if (!cancelled) {
          setPatients(data.patients);
          setError("");
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      }
    }, 250);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">PATIENT REGISTRY</p>
          <h1>Patients</h1>
          <p className="page-description">
            Search by name, phone number or patient ID. Open a patient to see their visits.
          </p>
        </div>

        {role === "doctor" && (
          <Link to="/new-case" className="primary-button">
            <Plus size={18} />
            New Patient Case
          </Link>
        )}
      </div>

      <section className="panel">
        <div className="search-box" style={{ marginBottom: 18, maxWidth: "none" }}>
          <Search size={16} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search patients..."
          />
        </div>

        {error && <p className="rec-error">{error}</p>}
        {!error && patients === null && <p className="muted">Loading...</p>}

        {patients && patients.length === 0 && (
          <p className="rec-empty">
            {query ? "No patients match your search." : "No patients registered yet."}
          </p>
        )}

        {patients && patients.length > 0 && (
          <div className="table-scroll">
            <table className="case-table">
              <thead>
                <tr>
                  <th>Patient</th>
                  <th>Phone</th>
                  <th>Visits</th>
                  <th>Last visit</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link to={`/patients/${p.id}`} className="row-link">
                        <div className="patient-cell">
                          <div className="avatar">{p.fullName.charAt(0)}</div>
                          <div>
                            <strong>{p.fullName}</strong>
                            <small>
                              ID {p.code} · {p.age} yrs · {p.gender}
                            </small>
                          </div>
                        </div>
                      </Link>
                    </td>
                    <td>
                      {p.phone}
                      <br />
                      <small className="muted">{OWNER_LABELS[p.phoneOwner]}</small>
                    </td>
                    <td>{p.visitCount}</td>
                    <td className="muted">{formatDate(p.lastVisit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
