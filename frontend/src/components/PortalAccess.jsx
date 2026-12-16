import { useState } from "react";
import { Link2, Unlink } from "lucide-react";
import { linkPortal, unlinkPortal } from "../utils/api";

export default function PortalAccess({ patient }) {
  const [linked, setLinked] = useState(patient.portalLinked);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  const link = async (e) => {
    e.preventDefault();
    setBusy(true);
    setMessage(null);

    try {
      await linkPortal(patient.id, email);
      setLinked(true);
      setEmail("");
      setMessage({ type: "ok", text: "Patient portal access connected." });
    } catch (err) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  const unlink = async () => {
    setBusy(true);
    setMessage(null);

    try {
      await unlinkPortal(patient.id);
      setLinked(false);
      setMessage({ type: "ok", text: "Patient portal access removed." });
    } catch (err) {
      setMessage({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="panel no-print" style={{ marginBottom: 20 }}>
      <div className="panel-header">
        <div>
          <h2>Patient portal access</h2>
          <p>
            {linked
              ? "This patient can sign in and view their own visit summaries."
              : "Not connected. Check the patient's identity before linking."}
          </p>
        </div>

        {linked && (
          <button type="button" className="npc-secondary" onClick={unlink} disabled={busy}>
            <Unlink size={16} /> Remove access
          </button>
        )}
      </div>

      {!linked && (
        <form className="portal-link-form" onSubmit={link}>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="Email the patient used to create their account"
          />
          <button type="submit" className="primary-button" disabled={busy}>
            <Link2 size={16} /> {busy ? "Linking..." : "Connect"}
          </button>
        </form>
      )}

      {message && (
        <p className={message.type === "ok" ? "portal-ok" : "rec-error"} style={{ marginTop: 10 }}>
          {message.text}
        </p>
      )}
    </section>
  );
}
