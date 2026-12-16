// Empty means "same address as the website". In development Vite forwards /api
// to the backend (see vite.config.js). When you deploy, set VITE_API_URL.
const API_URL = import.meta.env.VITE_API_URL || "";

// Set once Clerk is ready (see AuthBridge in App.jsx)
let tokenProvider = null;
export const setTokenProvider = (fn) => {
  tokenProvider = fn;
};

async function request(path, options = {}) {
  const token = tokenProvider ? await tokenProvider() : null;

  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new Error("Could not reach the PatientBook server. Is the backend running?");
  }

  const body = await res.json().catch(() => ({}));

  // 409 carries duplicate-patient info that the form handles itself
  if (!res.ok && res.status !== 409) {
    throw new Error(body.message || "Request failed");
  }
  return body;
}

export const createCase = (payload) =>
  request("/api/cases", { method: "POST", body: JSON.stringify(payload) });

export const getPatients = (q = "") =>
  request(`/api/patients?q=${encodeURIComponent(q)}`);

export const getPatient = (id) => request(`/api/patients/${encodeURIComponent(id)}`);

export const getVisits = ({ q = "", flagged = false } = {}) =>
  request(`/api/visits?q=${encodeURIComponent(q)}${flagged ? "&flagged=1" : ""}`);

export const getDashboard = () => request("/api/dashboard");

export const getMyPatients = () => request("/api/me/patients");

export const linkPortal = (patientId, email) =>
  request(`/api/patients/${patientId}/portal-link`, {
    method: "POST",
    body: JSON.stringify({ email }),
  });

export const unlinkPortal = (patientId) =>
  request(`/api/patients/${patientId}/portal-link`, { method: "DELETE" });

export const getSettings = () => request("/api/settings");

export const updateSettings = (settings) =>
  request("/api/settings", {
    method: "POST",
    body: JSON.stringify(settings),
  });

// Upload a document directly attached to a patient ID
export const uploadPatientDocument = async (patientId, file, documentType = "Lab Report") => {
  const token = tokenProvider ? await tokenProvider() : null;
  const formData = new FormData();
  formData.append("document", file);
  formData.append("documentType", documentType);

  let res;
  try {
    res = await fetch(`${API_URL}/api/patients/${patientId}/documents`, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });
  } catch {
    throw new Error("Could not reach the PatientBook server. Is the backend running?");
  }

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(body.message || "Document upload failed");
  }

  return body;
};

// Fetch documents list for a specific patient
export const getPatientDocuments = (patientId) =>
  request(`/api/patients/${patientId}/documents`);

// Download/View a document securely using the auth token
export const downloadDocument = async (docId, fileName) => {
  const token = tokenProvider ? await tokenProvider() : null;
  const res = await fetch(`${API_URL}/api/documents/${docId}/file`, {
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || "Could not access document");
  }

  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName || "medical-report";
  a.target = "_blank";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => window.URL.revokeObjectURL(url), 2000);
};

export const processDocument = async (file, documentType = "Lab Report") => {
  const token = tokenProvider ? await tokenProvider() : null;
  const formData = new FormData();

  // Backend expects the field name "documents"
  formData.append("documents", file);
  formData.append("documentType", documentType);

  let res;

  try {
    res = await fetch(`${API_URL}/api/documents/process`, {
      method: "POST",
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: formData,
    });
  } catch {
    throw new Error(
      "Could not reach the PatientBook server. Is the backend running?"
    );
  }

  const body = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(body.message || "Document processing failed");
  }

  return body;
};
