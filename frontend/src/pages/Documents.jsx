import { useState, useRef } from "react";
import "./Documents.css";
import { processDocument, getPatients, uploadPatientDocument } from "../utils/api.js";

const RANGE_HINTS = {
  hemoglobin: { low: 12.0, high: 17.5 },
  wbc:        { low: 4000, high: 11000 },
  platelets:  { low: 150000, high: 410000 },
  glucose:    { low: 70, high: 140 },
};

function getRangeStatus(key, rawValue) {
  const hint = RANGE_HINTS[key];
  if (!hint) return "normal";
  const num = parseFloat(String(rawValue).replace(/,/g, ""));
  if (isNaN(num)) return "normal";
  if (num < hint.low) return "low";
  if (num > hint.high) return "high";
  return "normal";
}

function ValueBadge({ status }) {
  if (status === "low")    return <span className="doc-badge doc-badge-low">LOW ↓</span>;
  if (status === "high")   return <span className="doc-badge doc-badge-high">HIGH ↑</span>;
  return <span className="doc-badge doc-badge-normal">Normal ✓</span>;
}

export default function Documents() {
  const [file, setFile]                   = useState(null);
  const [documentType, setDocumentType]   = useState("Lab Report");
  const [patientQuery, setPatientQuery]   = useState("");
  const [patientSuggestions, setPatientSuggestions] = useState([]);
  const [selectedPatient, setSelectedPatient]       = useState(null);
  const [processing, setProcessing]       = useState(false);
  const [savingToProfile, setSavingToProfile] = useState(false);
  const [result, setResult]               = useState(null);
  const [message, setMessage]             = useState("");
  const [verified, setVerified]           = useState({});
  const [sessionLog, setSessionLog]       = useState([]);
  const [dragOver, setDragOver]           = useState(false);
  const searchTimeout = useRef(null);
  const fileInputRef  = useRef(null);

  function validateAndSetFile(selectedFile) {
    const allowedTypes = ["application/pdf","image/jpeg","image/png","image/webp"];
    if (!allowedTypes.includes(selectedFile.type)) {
      setMessage("Please select a PDF, JPG, PNG or WEBP file.");
      setFile(null);
      return;
    }
    setFile(selectedFile);
    setMessage("");
    setResult(null);
    setVerified({});
  }

  function handleFileChange(e) {
    const f = e.target.files?.[0];
    if (f) validateAndSetFile(f);
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) validateAndSetFile(dropped);
  }

  function handleReset() {
    setFile(null);
    setMessage("");
    setResult(null);
    setVerified({});
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function handlePatientSearch(e) {
    const q = e.target.value;
    setPatientQuery(q);
    setSelectedPatient(null);
    clearTimeout(searchTimeout.current);
    if (q.trim().length < 2) { setPatientSuggestions([]); return; }
    searchTimeout.current = setTimeout(async () => {
      try {
        const data = await getPatients(q);
        setPatientSuggestions((data.patients || []).slice(0, 5));
      } catch { setPatientSuggestions([]); }
    }, 300);
  }

  function selectPatient(p) {
    setSelectedPatient(p);
    setPatientQuery(`${p.fullName} · ${p.code}`);
    setPatientSuggestions([]);
  }

  async function handleSaveToProfile() {
    if (!selectedPatient || !file) return;
    setSavingToProfile(true);
    setMessage("");
    try {
      const res = await uploadPatientDocument(selectedPatient.id, file, documentType);
      if (res.success) {
        setMessage(`✓ "${file.name}" saved to ${selectedPatient.fullName}'s profile in the database!`);
      } else {
        setMessage(res.message || "Failed to save to profile");
      }
    } catch (err) {
      setMessage(err.message || "Failed to save document to patient profile");
    } finally {
      setSavingToProfile(false);
    }
  }

  async function handleProcess() {
    setProcessing(true);
    setMessage("");
    setResult(null);
    setVerified({});
    try {
      const data = await processDocument(file, documentType);
      setResult(data);
      setMessage(
        data.success
          ? "Document analysed. Review the extracted values and tick to verify before saving."
          : "The document could not be processed."
      );
    } catch (error) {
      setMessage(error.message || "Document processing failed. Is the backend running?");
    } finally {
      setProcessing(false);
    }
  }

  function handleVerifyToggle(key) {
    setVerified(prev => ({ ...prev, [key]: !prev[key] }));
  }

  function handleSaveToLog() {
    if (!result) return;
    const allValues     = result.results?.flatMap(r => r.values || []) || [];
    const verifiedValues = allValues.filter(v => verified[v.key]);
    const entry = {
      id:      Date.now(),
      time:    new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
      patient: selectedPatient
        ? `${selectedPatient.fullName} (${selectedPatient.code})`
        : "Unlinked",
      docType:  documentType,
      fileName: file?.name || "Unknown",
      count:    verifiedValues.length,
      values:   verifiedValues,
    };
    setSessionLog(prev => [entry, ...prev]);
    setMessage(`✓ ${verifiedValues.length} verified value(s) saved to session log.`);
  }

  const allExtractedValues = result?.results?.flatMap(r => r.values || []) || [];
  const verifiedCount      = Object.values(verified).filter(Boolean).length;

  return (
    <main className="documents-page">

      {/* Header */}
      <header className="documents-header">
        <div>
          <p className="documents-eyebrow">PATIENT RECORDS</p>
          <h1>Documents</h1>
          <p className="documents-subtitle">
            Upload medical reports for intelligent value extraction and clinician review.
          </p>
        </div>
        <div className="documents-header-icon" aria-hidden="true">
          <span>▤</span>
        </div>
      </header>

      {/* Notice */}
      <section className="documents-notice">
        <span className="documents-notice-icon">i</span>
        <div>
          <strong>Clinical document workspace</strong>
          <p>
            Select or link a patient, choose a document type, and upload reports directly to the patient's database record.
          </p>
        </div>
      </section>

      {/* Upload card */}
      <section className="documents-card">
        <div className="documents-card-heading">
          <div>
            <h2>Upload medical document</h2>
            <p>PDF, JPG, PNG or WEBP · Max 10 MB</p>
          </div>
          <span className="documents-file-icon">↑</span>
        </div>

        {/* Patient search */}
        <label className="documents-label" htmlFor="patient-search">
          Link to patient&nbsp;<span className="documents-optional">(select patient to save directly to database)</span>
        </label>
        <div className="documents-patient-wrap">
          <input
            id="patient-search"
            className="documents-patient-input"
            type="search"
            autoComplete="off"
            placeholder="Search by name, phone or patient ID…"
            value={patientQuery}
            onChange={handlePatientSearch}
          />
          {patientSuggestions.length > 0 && (
            <ul className="documents-suggestions">
              {patientSuggestions.map(p => (
                <li key={p.id} onClick={() => selectPatient(p)}>
                  <span className="doc-sug-name">{p.fullName}</span>
                  <span className="doc-sug-meta">{p.code} · {p.age}y · {p.gender}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        {selectedPatient && (
          <div className="doc-patient-pill">
            <span>👤</span>
            <span>
              {selectedPatient.fullName} · {selectedPatient.code} · {selectedPatient.age}y {selectedPatient.gender}
            </span>
            <button onClick={() => { setSelectedPatient(null); setPatientQuery(""); }}>✕</button>
          </div>
        )}

        {/* Document type */}
        <label className="documents-label" htmlFor="document-type" style={{ marginTop: "18px" }}>
          Document type
        </label>
        <select
          id="document-type"
          className="documents-select"
          value={documentType}
          onChange={(e) => setDocumentType(e.target.value)}
        >
          <option>Lab Report</option>
          <option>Blood Test / CBC</option>
          <option>Prescription</option>
          <option>Discharge Summary</option>
          <option>X-Ray / Scan Report</option>
          <option>Other Medical Document</option>
        </select>

        {/* Drop zone */}
        <div
          className={`documents-upload-area${dragOver ? " drag-over" : ""}${file ? " has-file" : ""}`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          <span className="documents-upload-icon">{file ? "✓" : "↑"}</span>
          <strong>{file ? file.name : "Drop a file here or click to browse"}</strong>
          <span>
            {file
              ? `${(file.size / 1024).toFixed(1)} KB · ${documentType} · Ready`
              : "PDF, JPG, PNG, WEBP accepted"}
          </span>
          {!file && <span className="documents-browse">Browse files</span>}
        </div>

        <input
          ref={fileInputRef}
          id="medical-report"
          className="documents-file-input"
          type="file"
          accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
          onChange={handleFileChange}
        />

        {message && (
          <p
            className={`documents-msg${
              message.startsWith("✓") || (result?.success && !message.includes("not"))
                ? " documents-msg-ok"
                : " documents-error"
            }`}
            role="alert"
          >
            {message}
          </p>
        )}

        <div className="documents-actions">
          <button type="button" className="documents-secondary-button" onClick={handleReset}>
            Clear
          </button>

          {selectedPatient && (
            <button
              type="button"
              className="documents-primary-button"
              style={{ background: "#059669" }}
              disabled={!file || savingToProfile}
              onClick={handleSaveToProfile}
            >
              {savingToProfile ? "Saving to database..." : `Save to ${selectedPatient.fullName}'s profile`}
            </button>
          )}

          <button
            type="button"
            className="documents-primary-button"
            disabled={!file || processing}
            onClick={handleProcess}
          >
            {processing
              ? <><span className="doc-spinner" /> Analysing…</>
              : "Analyse document →"}
          </button>
        </div>
      </section>

      {/* Results */}
      {result && (
        <section className="documents-card doc-results-card">
          <div className="doc-results-header">
            <div>
              <h2>Extracted values</h2>
              <p>Tick each value you have verified against the original report</p>
            </div>
            <span className="doc-results-badge">
              {allExtractedValues.length} value{allExtractedValues.length !== 1 ? "s" : ""} found
            </span>
          </div>

          {result.results?.map((item, idx) => (
            <div key={idx} className="doc-file-block">
              <div className="doc-file-meta">
                <span className="doc-file-name">📄 {item.originalName}</span>
                <span className="doc-method-badge">{item.method || "Unknown method"}</span>
              </div>

              {item.warning && (
                <div className="doc-warn-banner"><span>⚠</span> {item.warning}</div>
              )}
              {item.error && (
                <div className="doc-error-banner"><span>✕</span> {item.error}</div>
              )}

              {item.values?.length > 0 ? (
                <div className="doc-values-grid">
                  {item.values.map((v) => {
                    const status = getRangeStatus(v.key, v.value);
                    return (
                      <label
                        key={v.key}
                        className={`doc-value-card doc-value-${status}${verified[v.key] ? " doc-value-checked" : ""}`}
                      >
                        <input
                          type="checkbox"
                          className="doc-verify-check"
                          checked={!!verified[v.key]}
                          onChange={() => handleVerifyToggle(v.key)}
                        />
                        <div className="doc-value-body">
                          <span className="doc-value-label">{v.label}</span>
                          <span className="doc-value-num">
                            {v.value} <span className="doc-value-unit">{v.unit}</span>
                          </span>
                          <ValueBadge status={status} />
                          {status !== "normal" && RANGE_HINTS[v.key] && (
                            <span className="doc-value-hint">
                              Ref: {RANGE_HINTS[v.key].low}–{RANGE_HINTS[v.key].high} {v.unit}
                            </span>
                          )}
                        </div>
                        {verified[v.key] && <span className="doc-tick">✓ Verified</span>}
                      </label>
                    );
                  })}
                </div>
              ) : (
                !item.error && (
                  <div className="doc-no-values">
                    <span>🔍</span>
                    <p>
                      No standard medical values detected (Hb, WBC, Platelets, Glucose, BP).<br />
                      If this is a scanned document, try uploading it as a JPG or PNG for OCR.
                    </p>
                  </div>
                )
              )}
            </div>
          ))}

          {allExtractedValues.length > 0 && (
            <div className="doc-save-bar">
              <span className="doc-verified-count">
                {verifiedCount} of {allExtractedValues.length} value{allExtractedValues.length !== 1 ? "s" : ""} verified by clinician
              </span>
              <button
                className="documents-primary-button"
                disabled={verifiedCount === 0}
                onClick={handleSaveToLog}
              >
                Save verified values to session log →
              </button>
            </div>
          )}
        </section>
      )}

      {/* Session log */}
      {sessionLog.length > 0 && (
        <section className="documents-card">
          <div className="documents-card-heading">
            <div>
              <h2>Session log</h2>
              <p>Documents reviewed in this session (cleared on page reload)</p>
            </div>
            <span className="doc-log-count">{sessionLog.length}</span>
          </div>
          <div className="doc-log-list">
            {sessionLog.map(entry => (
              <div key={entry.id} className="doc-log-entry">
                <div className="doc-log-left">
                  <span className="doc-log-icon">📋</span>
                  <div>
                    <span className="doc-log-file">{entry.fileName}</span>
                    <span className="doc-log-patient">{entry.patient} · {entry.docType}</span>
                  </div>
                </div>
                <div className="doc-log-right">
                  <span className="doc-log-vals">
                    {entry.count} verified value{entry.count !== 1 ? "s" : ""}
                  </span>
                  <span className="doc-log-time">{entry.time}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Empty state – only before first upload */}
      {!result && sessionLog.length === 0 && (
        <section className="documents-card documents-empty-state">
          <span className="documents-empty-icon">▤</span>
          <h2>Document intelligence</h2>
          <p>
            Upload a CBC, blood glucose or blood pressure report. PatientBook extracts key
            values and flags any that fall outside standard reference ranges for clinician review.
          </p>
          <div className="doc-capabilities">
            {["Haemoglobin","WBC Count","Platelets","Blood Glucose","Blood Pressure"].map(cap => (
              <span key={cap} className="doc-cap-tag">{cap}</span>
            ))}
          </div>
          <span className="documents-status">Document analysis ready</span>
        </section>
      )}

      <p className="documents-disclaimer">
        For demonstration with synthetic data only. All extracted information must be verified
        by a qualified clinician. PatientBook does not provide medical diagnosis.
      </p>
    </main>
  );
}
