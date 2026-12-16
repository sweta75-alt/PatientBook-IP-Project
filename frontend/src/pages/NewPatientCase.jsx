import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import { createCase } from "../utils/api";
import "./NewPatientCase.css";

const STEPS = [
  { label: "Patient", sub: "Basic details" },
  { label: "Complaint", sub: "Current problem" },
  { label: "History", sub: "Medical background" },
  { label: "Review", sub: "Confirm and create" },
];

const CONDITIONS = [
  "Diabetes",
  "Hypertension",
  "Asthma",
  "Heart disease",
  "Thyroid disorder",
  "Kidney disease",
  "None",
];

const OWNERS = [
  ["Self", "The patient's own number"],
  ["Parent", "Parent / guardian's number"],
  ["Spouse", "Spouse's number"],
  ["Child", "Child's number"],
  ["Sibling", "Sibling's number"],
  ["Relative", "Other relative's number"],
];

const OWNER_LABEL = Object.fromEntries(OWNERS);

const RED_FLAGS = /chest|breath|faint|unconscious|bleeding|stroke|seizure|suicid/i;

const initialData = {
  fullName: "",
  age: "",
  gender: "",
  phone: "",
  phoneOwner: "",
  language: "",
  consent: false,
  complaint: "",
  duration: "",
  severity: "",
  conditions: [],
  allergies: "",
  medications: "",
  smoking: "",
  notes: "",
};

function validate(step, d) {
  const e = {};

  if (step === 1) {
    const age = Number(d.age);
    if (!d.fullName.trim()) e.fullName = "Enter the patient's full name";
    if (!d.age || !Number.isFinite(age) || age < 0 || age > 120)
      e.age = "Enter a valid age (0–120)";
    if (!d.gender) e.gender = "Select a gender";
    if (!/^\d{10}$/.test(d.phone.replace(/\s/g, "")))
      e.phone = "Enter a 10-digit phone number";
    if (!d.phoneOwner) e.phoneOwner = "Select whose number this is";
    if (!d.language) e.language = "Select a language";
    if (!d.consent) e.consent = "Consent is required to continue";
  }

  if (step === 2) {
    if (d.complaint.trim().length < 5) e.complaint = "Describe the main complaint";
    if (!d.duration) e.duration = "Select how long it has been happening";
    if (!d.severity) e.severity = "Select the severity";
  }

  if (step === 3) {
    if (d.conditions.length === 0)
      e.conditions = "Select at least one option, or 'None'";
  }

  return e;
}

function Field({ id, label, error, full, children }) {
  return (
    <div className={`npc-field ${full ? "full" : ""}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error && <span className="npc-error">{error}</span>}
    </div>
  );
}

export default function NewPatientCase() {
  const [step, setStep] = useState(1);
  const [data, setData] = useState(initialData);
  const [errors, setErrors] = useState({});
  const [savedCase, setSavedCase] = useState(null);
  const [saving, setSaving] = useState(false);
  const [duplicates, setDuplicates] = useState(null);
  const [submitError, setSubmitError] = useState("");

  const set = (field, value) => {
    setData((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
    setDuplicates(null);
  };

  const toggleCondition = (name) => {
    let next;
    if (name === "None") {
      next = data.conditions.includes("None") ? [] : ["None"];
    } else {
      const without = data.conditions.filter((c) => c !== "None");
      next = without.includes(name)
        ? without.filter((c) => c !== name)
        : [...without, name];
    }
    set("conditions", next);
  };

  const next = () => {
    const found = validate(step, data);
    if (Object.values(found).some(Boolean)) {
      setErrors(found);
      return;
    }
    setErrors({});
    setStep((s) => s + 1);
  };

  const back = () => {
    setErrors({});
    setStep((s) => s - 1);
  };

  const flagged = data.severity === "Severe" || RED_FLAGS.test(data.complaint);

  const submit = async (options = {}) => {
    setSaving(true);
    setSubmitError("");

    try {
      const result = await createCase({ data, ...options });

      if (result.duplicate) {
        setDuplicates(result.matches);
        return;
      }

      setDuplicates(null);
      setSavedCase(result.case);
    } catch (err) {
      setSubmitError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const reset = () => {
    setData(initialData);
    setErrors({});
    setStep(1);
    setSavedCase(null);
    setDuplicates(null);
    setSubmitError("");
  };

  /* ---------- Success screen ---------- */
  if (savedCase) {
    return (
      <div className="npc-page">
        <div className="panel npc-success">
          <CheckCircle2 size={44} />
          <h1>Case created</h1>
          <p>
            <strong>{savedCase.fullName}</strong> was saved as case{" "}
            <strong>{savedCase.id}</strong> (patient {savedCase.patientCode}).
          </p>

          {savedCase.flagged && (
            <div className="npc-flag">
              <AlertTriangle size={18} />
              <span>This case is flagged for priority clinician review.</span>
            </div>
          )}

          <div className="npc-success-actions">
            <button className="primary-button" onClick={reset}>
              Start another case
            </button>
            <Link to="/patients" className="npc-secondary">
              View patients
            </Link>
          </div>
        </div>
      </div>
    );
  }

  /* ---------- Form ---------- */
  return (
    <div className="npc-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">NEW PATIENT CASE</p>
          <h1>Start a Patient Case</h1>
          <p className="page-description">
            Capture the patient's story before the doctor consultation.
          </p>
        </div>
        <Link to="/" className="npc-secondary">
          Exit case
        </Link>
      </div>

      <ol className="npc-progress">
        {STEPS.map((s, i) => {
          const number = i + 1;
          const state = number < step ? "done" : number === step ? "active" : "";
          return (
            <li key={s.label} className={`npc-progress-step ${state}`}>
              <span className="npc-progress-dot">
                {number < step ? <Check size={15} /> : number}
              </span>
              <div>
                <strong>{s.label}</strong>
                <small>{s.sub}</small>
              </div>
            </li>
          );
        })}
      </ol>

      <div className="panel npc-card">
        {step === 1 && (
          <>
            <h2 className="npc-title">Patient Information</h2>
            <div className="npc-grid">
              <Field id="fullName" label="Full name" error={errors.fullName} full>
                <input
                  id="fullName"
                  value={data.fullName}
                  onChange={(e) => set("fullName", e.target.value)}
                  placeholder="e.g. Rahul Sharma"
                />
              </Field>

              <Field id="age" label="Age" error={errors.age}>
                <input
                  id="age"
                  type="number"
                  min="0"
                  max="120"
                  value={data.age}
                  onChange={(e) => set("age", e.target.value)}
                />
              </Field>

              <Field id="gender" label="Gender" error={errors.gender}>
                <select
                  id="gender"
                  value={data.gender}
                  onChange={(e) => set("gender", e.target.value)}
                >
                  <option value="">Select gender</option>
                  <option>Male</option>
                  <option>Female</option>
                  <option>Other</option>
                </select>
              </Field>

              <Field id="phone" label="Phone number" error={errors.phone}>
                <input
                  id="phone"
                  type="tel"
                  inputMode="numeric"
                  value={data.phone}
                  onChange={(e) => set("phone", e.target.value)}
                  placeholder="10-digit mobile number"
                />
              </Field>

              <Field id="phoneOwner" label="Whose number is this?" error={errors.phoneOwner}>
                <select
                  id="phoneOwner"
                  value={data.phoneOwner}
                  onChange={(e) => set("phoneOwner", e.target.value)}
                >
                  <option value="">Select</option>
                  {OWNERS.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
                <small className="npc-hint">
                  Several family members can share one number. For a child, use
                  a parent's or guardian's number.
                </small>
              </Field>

              <Field id="language" label="Preferred language" error={errors.language}>
                <select
                  id="language"
                  value={data.language}
                  onChange={(e) => set("language", e.target.value)}
                >
                  <option value="">Select language</option>
                  <option>English</option>
                  <option>Hindi</option>
                  <option>Chhattisgarhi</option>
                  <option>Marathi</option>
                  <option>Bengali</option>
                  <option>Tamil</option>
                  <option>Telugu</option>
                  <option>Other</option>
                </select>
              </Field>
            </div>

            <label className="npc-consent">
              <input
                type="checkbox"
                checked={data.consent}
                onChange={(e) => set("consent", e.target.checked)}
              />
              <span>
                I confirm that the patient has consented to the recording and
                processing of their clinical information for consultation
                purposes.
              </span>
            </label>
            {errors.consent && <span className="npc-error">{errors.consent}</span>}
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="npc-title">Current Complaint</h2>
            <div className="npc-grid">
              <Field id="complaint" label="What is the main problem?" error={errors.complaint} full>
                <textarea
                  id="complaint"
                  rows="4"
                  value={data.complaint}
                  onChange={(e) => set("complaint", e.target.value)}
                  placeholder="Describe the patient's main complaint..."
                />
              </Field>

              <Field id="duration" label="How long has it been happening?" error={errors.duration}>
                <select
                  id="duration"
                  value={data.duration}
                  onChange={(e) => set("duration", e.target.value)}
                >
                  <option value="">Select duration</option>
                  <option>Today</option>
                  <option>1–3 days</option>
                  <option>4–7 days</option>
                  <option>1–4 weeks</option>
                  <option>More than a month</option>
                </select>
              </Field>

              <div className="npc-field">
                <label id="severity-label">How severe is it?</label>
                <div className="npc-pills" role="radiogroup" aria-labelledby="severity-label">
                  {["Mild", "Moderate", "Severe"].map((level) => (
                    <button
                      key={level}
                      type="button"
                      role="radio"
                      aria-checked={data.severity === level}
                      className={`npc-pill ${data.severity === level ? "selected" : ""}`}
                      onClick={() => set("severity", level)}
                    >
                      {level}
                    </button>
                  ))}
                </div>
                {errors.severity && <span className="npc-error">{errors.severity}</span>}
              </div>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="npc-title">Medical History</h2>
            <div className="npc-grid">
              <div className="npc-field full">
                <label>Existing conditions</label>
                <div className="npc-checks">
                  {CONDITIONS.map((name) => (
                    <label
                      key={name}
                      className={`npc-check ${data.conditions.includes(name) ? "selected" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={data.conditions.includes(name)}
                        onChange={() => toggleCondition(name)}
                      />
                      {name}
                    </label>
                  ))}
                </div>
                {errors.conditions && <span className="npc-error">{errors.conditions}</span>}
              </div>

              <Field id="allergies" label="Known allergies" full>
                <input
                  id="allergies"
                  value={data.allergies}
                  onChange={(e) => set("allergies", e.target.value)}
                  placeholder="Medicines, food or other (leave blank if none)"
                />
              </Field>

              <Field id="medications" label="Current medicines" full>
                <textarea
                  id="medications"
                  rows="3"
                  value={data.medications}
                  onChange={(e) => set("medications", e.target.value)}
                  placeholder="Names and doses if known"
                />
              </Field>

              <Field id="smoking" label="Smoking / tobacco">
                <select
                  id="smoking"
                  value={data.smoking}
                  onChange={(e) => set("smoking", e.target.value)}
                >
                  <option value="">Not specified</option>
                  <option>Never</option>
                  <option>Former</option>
                  <option>Current</option>
                </select>
              </Field>

              <Field id="notes" label="Other notes">
                <input
                  id="notes"
                  value={data.notes}
                  onChange={(e) => set("notes", e.target.value)}
                  placeholder="Anything else the doctor should know"
                />
              </Field>
            </div>
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="npc-title">Review &amp; Create Case</h2>

            {flagged && (
              <div className="npc-flag">
                <AlertTriangle size={18} />
                <span>
                  Flagged for priority clinician review (severe symptoms or
                  urgent keywords). This is an automated keyword check, not a
                  diagnosis.
                </span>
              </div>
            )}

            <ReviewSection title="Patient" onEdit={() => setStep(1)}>
              <Row k="Name" v={data.fullName} />
              <Row k="Age / Gender" v={`${data.age} yrs · ${data.gender}`} />
              <Row k="Phone" v={`${data.phone} (${OWNER_LABEL[data.phoneOwner]})`} />
              <Row k="Language" v={data.language} />
              <Row k="Consent" v="Confirmed" />
            </ReviewSection>

            <ReviewSection title="Complaint" onEdit={() => setStep(2)}>
              <Row k="Problem" v={data.complaint} />
              <Row k="Duration" v={data.duration} />
              <Row k="Severity" v={data.severity} />
            </ReviewSection>

            <ReviewSection title="History" onEdit={() => setStep(3)}>
              <Row k="Conditions" v={data.conditions.join(", ")} />
              <Row k="Allergies" v={data.allergies || "None reported"} />
              <Row k="Medicines" v={data.medications || "None reported"} />
              <Row k="Smoking" v={data.smoking || "Not specified"} />
              {data.notes && <Row k="Notes" v={data.notes} />}
            </ReviewSection>

            {submitError && (
              <div className="npc-flag" role="alert">
                <AlertTriangle size={18} />
                <span>{submitError}</span>
              </div>
            )}

            {duplicates && (
              <div className="npc-duplicate">
                <strong>
                  {duplicates.some((m) => m.sameName)
                    ? "This person may already be registered"
                    : "This phone number is already used by:"}
                </strong>

                {duplicates.map((m) => (
                  <div className="npc-duplicate-row" key={m.id}>
                    <span>
                      {m.fullName} · {m.age} yrs · {m.gender} · ID {m.code}
                      {m.sameName && <em className="npc-same"> · same name</em>}
                    </span>
                    <button
                      type="button"
                      className="npc-secondary"
                      disabled={saving}
                      onClick={() => submit({ patientId: m.id })}
                    >
                      Same person. Add visit
                    </button>
                  </div>
                ))}

                <div className="npc-duplicate-new">
                  <button
                    type="button"
                    className={
                      duplicates.some((m) => m.sameName) ? "npc-edit" : "primary-button"
                    }
                    disabled={saving}
                    onClick={() => submit({ forceNew: true })}
                  >
                    {duplicates.some((m) => m.sameName)
                      ? "This is a different person. Register as a new patient."
                      : `Register ${data.fullName} as a new family member`}
                  </button>
                </div>
              </div>
            )}
          </>
        )}

        <div className="npc-nav">
          {step > 1 ? (
            <button type="button" className="npc-secondary" onClick={back} disabled={saving}>
              <ChevronLeft size={17} />
              Back
            </button>
          ) : (
            <span />
          )}

          {step < 4 ? (
            <button type="button" className="primary-button" onClick={next}>
              Continue
              <ChevronRight size={17} />
            </button>
          ) : (
            <button
              type="button"
              className="primary-button"
              onClick={() => submit()}
              disabled={saving}
            >
              <Check size={17} />
              {saving ? "Saving..." : "Create Case"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ReviewSection({ title, onEdit, children }) {
  return (
    <div className="npc-review">
      <div className="npc-review-head">
        <strong>{title}</strong>
        <button type="button" className="npc-edit" onClick={onEdit}>
          Edit
        </button>
      </div>
      <dl>{children}</dl>
    </div>
  );
}

function Row({ k, v }) {
  return (
    <div className="npc-row">
      <dt>{k}</dt>
      <dd>{v}</dd>
    </div>
  );
}
