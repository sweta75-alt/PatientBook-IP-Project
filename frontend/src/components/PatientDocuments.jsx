import { useState, useRef } from "react";
import { FileText, Upload, Download, CheckCircle, AlertCircle, FileSpreadsheet, Image } from "lucide-react";
import { uploadPatientDocument, downloadDocument } from "../utils/api";
import { formatDateTime } from "../utils/format";
import "./PatientDocuments.css";

const DOC_TYPES = [
  "Lab Report",
  "Blood Test / CBC",
  "Prescription",
  "Discharge Summary",
  "X-Ray / Scan Report",
  "Other Medical Document",
];

function formatFileSize(bytes) {
  if (!bytes) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileIcon(mimeType) {
  if (mimeType?.includes("pdf")) return <FileText size={20} className="pdoc-icon-pdf" />;
  if (mimeType?.startsWith("image/")) return <Image size={20} className="pdoc-icon-img" />;
  return <FileSpreadsheet size={20} className="pdoc-icon-generic" />;
}

export default function PatientDocuments({ patientId, initialDocuments = [] }) {
  const [documents, setDocuments] = useState(initialDocuments);
  const [file, setFile] = useState(null);
  const [documentType, setDocumentType] = useState("Lab Report");
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState(null);
  const [message, setMessage] = useState(null);
  const fileInputRef = useRef(null);

  function handleFileChange(e) {
    const selected = e.target.files?.[0];
    if (!selected) return;

    const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(selected.type)) {
      setMessage({ type: "error", text: "Please select a valid PDF, JPG, PNG or WEBP file." });
      setFile(null);
      return;
    }

    setFile(selected);
    setMessage(null);
  }

  async function handleUpload(e) {
    e.preventDefault();
    if (!file) {
      setMessage({ type: "error", text: "Please choose a file to upload." });
      return;
    }

    setUploading(true);
    setMessage(null);

    try {
      const res = await uploadPatientDocument(patientId, file, documentType);
      if (res.success && res.document) {
        setDocuments((prev) => [res.document, ...prev]);
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
        setMessage({
          type: "success",
          text: `"${res.document.originalName}" saved to this patient's profile.`,
        });
      } else {
        setMessage({ type: "error", text: res.message || "Failed to upload document." });
      }
    } catch (err) {
      setMessage({ type: "error", text: err.message || "Upload failed." });
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(doc) {
    setDownloadingId(doc.id);
    try {
      await downloadDocument(doc.id, doc.originalName);
    } catch (err) {
      setMessage({ type: "error", text: err.message || "Could not open document." });
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <section className="panel pdoc-panel" style={{ marginBottom: 20 }}>
      <div className="panel-header">
        <div>
          <h2>Medical Documents & Lab Reports</h2>
          <p>
            Upload lab results, diagnostic scans and prescriptions. Records are permanently
            saved in the database and linked to this patient.
          </p>
        </div>
        <span className="pdoc-badge">
          {documents.length} document{documents.length !== 1 ? "s" : ""}
        </span>
      </div>

      {/* Upload Form */}
      <form className="pdoc-upload-box no-print" onSubmit={handleUpload}>
        <div className="pdoc-upload-grid">
          <div className="pdoc-field">
            <label htmlFor="pdoc-type">Document type</label>
            <select
              id="pdoc-type"
              value={documentType}
              onChange={(e) => setDocumentType(e.target.value)}
              disabled={uploading}
            >
              {DOC_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div className="pdoc-field">
            <label htmlFor="pdoc-file">Select file (PDF, JPG, PNG)</label>
            <input
              ref={fileInputRef}
              id="pdoc-file"
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
              onChange={handleFileChange}
              disabled={uploading}
            />
          </div>

          <div className="pdoc-action">
            <button
              type="submit"
              className="primary-button pdoc-upload-btn"
              disabled={!file || uploading}
            >
              <Upload size={16} />
              {uploading ? "Saving..." : "Upload & Save"}
            </button>
          </div>
        </div>

        {file && (
          <p className="pdoc-file-hint">
            Ready to upload: <strong>{file.name}</strong> ({formatFileSize(file.size)})
          </p>
        )}

        {message && (
          <div
            className={`pdoc-message ${
              message.type === "success" ? "pdoc-msg-success" : "pdoc-msg-error"
            }`}
          >
            {message.type === "success" ? <CheckCircle size={16} /> : <AlertCircle size={16} />}
            <span>{message.text}</span>
          </div>
        )}
      </form>

      {/* Documents List */}
      <div className="pdoc-list">
        {documents.length === 0 ? (
          <p className="rec-empty">No medical documents uploaded yet for this patient.</p>
        ) : (
          documents.map((doc) => (
            <div key={doc.id} className="pdoc-item">
              <div className="pdoc-item-left">
                <div className="pdoc-item-icon">{getFileIcon(doc.mimeType)}</div>
                <div className="pdoc-item-info">
                  <div className="pdoc-item-name-row">
                    <strong className="pdoc-item-name">{doc.originalName}</strong>
                    <span className="pdoc-tag">{doc.documentType}</span>
                  </div>
                  <div className="pdoc-item-meta">
                    <span>Uploaded {formatDateTime(doc.createdAt)}</span>
                    <span>·</span>
                    <span>{formatFileSize(doc.fileSize)}</span>
                    {doc.uploadedByName && (
                      <>
                        <span>·</span>
                        <span>By {doc.uploadedByName}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="pdoc-item-right no-print">
                <button
                  type="button"
                  className="npc-secondary pdoc-download-btn"
                  onClick={() => handleDownload(doc)}
                  disabled={downloadingId === doc.id}
                  title="View or download document"
                >
                  <Download size={15} />
                  {downloadingId === doc.id ? "Loading..." : "View / Download"}
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
