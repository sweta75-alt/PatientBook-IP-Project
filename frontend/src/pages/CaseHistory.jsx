import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Plus, Search } from "lucide-react";
import { getVisits } from "../utils/api";
import VisitCard from "../components/VisitCard";
import "../components/records.css";

export default function CaseHistory() {
  const [query, setQuery] = useState("");
  const [flagged, setFlagged] = useState(false);
  const [visits, setVisits] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    const timer = setTimeout(async () => {
      try {
        const res = await getVisits({ q: query.trim(), flagged });
        if (!cancelled) {
          setVisits(res.visits);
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
  }, [query, flagged]);

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">CLINICAL RECORDS</p>
          <h1>Case History</h1>
          <p className="page-description">
            Every saved consultation, newest first. Search by patient, phone,
            complaint or case ID.
          </p>
        </div>

        <Link to="/new-case" className="primary-button">
          <Plus size={18} /> New Patient Case
        </Link>
      </div>

      <section className="panel">
        <div className="rec-toolbar">
          <label className="search-box">
            <Search size={16} />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search cases..."
            />
          </label>

          <label className="rec-toggle">
            <input
              type="checkbox"
              checked={flagged}
              onChange={(e) => setFlagged(e.target.checked)}
            />
            Priority review only
          </label>
        </div>

        {error && <p className="rec-error">{error}</p>}
        {!error && visits === null && <p className="muted">Loading...</p>}

        {visits && visits.length === 0 && (
          <p className="rec-empty">
            {query || flagged ? "No cases match your filters." : "No cases saved yet."}
          </p>
        )}

        {visits && visits.length > 0 && (
          <>
            <p className="muted" style={{ marginBottom: 12 }}>
              {visits.length} case{visits.length === 1 ? "" : "s"} found
            </p>
            <div className="rec-visits">
              {visits.map((v) => (
                <VisitCard key={v.id} visit={v} showPatient />
              ))}
            </div>
          </>
        )}
      </section>
    </>
  );
}
