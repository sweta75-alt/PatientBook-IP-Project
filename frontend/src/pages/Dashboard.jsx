import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ClipboardList, Plus, ShieldCheck, UserCheck, Users } from "lucide-react";
import { getDashboard } from "../utils/api";
import { timeAgo } from "../utils/format";
import { useRole } from "../components/RequireRole";
import "../components/records.css";
import "./Dashboard.css";

const SEVERITY_BADGE = { Mild: "green", Moderate: "amber", Severe: "red" };

const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
};

const compare = (today, yesterday) => {
  const diff = today - yesterday;
  if (diff === 0) return "Same as yesterday";
  return `${diff > 0 ? "+" : "−"}${Math.abs(diff)} vs yesterday`;
};

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const { role, user } = useRole();

  const load = useCallback(async () => {
    try {
      const res = await getDashboard();
      setData(res);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }, []);

  // Load now, then refresh every 30 seconds and when the tab is shown again
  useEffect(() => {
    load();

    const timer = setInterval(load, 30000);
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [load]);

  const stats = data?.stats;
  // Triage numbers are only sent to doctors
  const clinical = stats ? stats.flaggedToday !== null : false;

  const cards = stats
    ? [
        {
          icon: ClipboardList,
          title: "Today's Visits",
          value: stats.visitsToday,
          note: compare(stats.visitsToday, stats.visitsYesterday),
        },
        {
          icon: UserCheck,
          title: "Patients Seen Today",
          value: stats.patientsSeenToday,
          note: "Different people, not visits",
        },
        {
          icon: Users,
          title: "Registered Patients",
          value: stats.patientsTotal,
          note: `${stats.patientsToday} new today`,
        },
        {
          icon: ShieldCheck,
          title: "Priority Review",
          value: stats.flaggedToday,
          note: `${stats.flaggedTotal} flagged in total`,
        },
      ].filter((card) => card.value !== null)
    : [];

  const maxCount = data ? Math.max(1, ...data.last7.map((d) => d.count)) : 1;

  return (
    <>
      <div className="page-heading">
        <div>
          <p className="eyebrow">OVERVIEW</p>
          <h1>{greeting()}{user?.firstName ? `, ${user.firstName}` : ""}</h1>
          <p className="page-description">
            Live summary of the cases saved in PatientBook.
          </p>
        </div>

        {role === "doctor" && (
          <Link to="/new-case" className="primary-button">
            <Plus size={18} />
            New Patient Case
          </Link>
        )}
      </div>

      {error && (
        <section className="panel" style={{ marginBottom: 20 }}>
          <p className="rec-error">{error}</p>
        </section>
      )}

      {!data && !error && <p className="muted">Loading...</p>}

      {data && (
        <>
          <div className="stats-grid">
            {cards.map(({ icon: Icon, title, value, note }) => (
              <div className="stat-card" key={title}>
                <div className="stat-icon">
                  <Icon size={21} />
                </div>
                <div>
                  <p>{title}</p>
                  <h3>{value}</h3>
                  <span>{note}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="dash-grid">
            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Recent Cases</h2>
                  <p>The latest consultations saved</p>
                </div>
                <Link to="/history" className="text-link">View all</Link>
              </div>

              {data.recent.length === 0 ? (
                <p className="dash-empty">
                  No cases yet. <Link to="/new-case">Create the first one</Link>.
                </p>
              ) : (
                <div className="table-scroll">
                  <table className="case-table">
                    <thead>
                      <tr>
                        <th>Patient</th>
                        {clinical && <th>Complaint</th>}
                        {clinical && <th>Severity</th>}
                        <th>Saved</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.recent.map((c) => (
                        <tr key={c.id}>
                          <td>
                            <Link to={`/patients/${c.patientId}`} className="row-link">
                              <div className="patient-cell">
                                <div className="avatar">{c.patientName.charAt(0)}</div>
                                <div>
                                  <strong>{c.patientName}</strong>
                                  <small>
                                    ID {c.patientCode} · Case {c.id}
                                  </small>
                                </div>
                              </div>
                            </Link>
                          </td>
                          {clinical && (
                            <>
                              <td>
                                {c.complaint.length > 50
                                  ? `${c.complaint.slice(0, 50)}…`
                                  : c.complaint}
                              </td>
                              <td>
                                <span className={`badge ${SEVERITY_BADGE[c.severity] || "teal"}`}>
                                  {c.severity}
                                </span>
                                {c.flagged && (
                                  <span className="badge amber" style={{ marginLeft: 6 }}>
                                    Priority
                                  </span>
                                )}
                              </td>
                            </>
                          )}
                          <td className="muted">{timeAgo(c.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="panel">
              <div className="panel-header">
                <div>
                  <h2>Visits per Day</h2>
                  <p>Last 7 days</p>
                </div>
              </div>

              <div className="dash-bars">
                {data.last7.map((d, i) => (
                  <div
                    key={d.date}
                    className={`dash-bar ${i === data.last7.length - 1 ? "today" : ""}`}
                  >
                    <strong>{d.count}</strong>
                    <div
                      className="dash-bar-fill"
                      style={{ height: `${(d.count / maxCount) * 100 - 20}%` }}
                    />
                    <span>{d.label}</span>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <p className="dash-updated">
            Updated {timeAgo(data.generatedAt)}. Refreshes automatically.
          </p>
        </>
      )}
    </>
  );
}
