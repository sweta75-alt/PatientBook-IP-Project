import express from "express";
import cors from "cors";
import multer from "multer";
import { createWorker } from "tesseract.js";
import pdfParse from "pdf-parse/lib/pdf-parse.js";
import { clerkMiddleware } from "@clerk/express";
import { attachUser, requireRole } from "./auth.js";
import { initDb } from "./db.js";

import casesRouter from "./routes/cases.js";
import dashboardRouter from "./routes/dashboard.js";
import portalRouter from "./routes/portal.js";
import documentsRouter from "./routes/documents.js";
import settingsRouter from "./routes/settings.js";

const app = express();
const PORT = process.env.PORT || 5000;

app.disable("x-powered-by");
app.use(cors({
  origin: true,
  credentials: true
}));


app.use(express.json({ limit: "100kb" }));

// Clerk reads the sign-in token the browser sends in the Authorization header
app.use(clerkMiddleware());

// Everything under /api needs a signed-in user. Each route then checks the role.
app.use("/api", attachUser);
app.use("/api", portalRouter);
app.use("/api", casesRouter);
app.use("/api", dashboardRouter);
app.use("/api", documentsRouter);
app.use("/api", settingsRouter);

// ---------- Documents (OCR) ----------
// Files are kept in memory only and never written to disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 5 },
  fileFilter: (req, file, cb) => {
    const ok =
      file.mimetype === "application/pdf" ||
      /^image\/(jpeg|png|webp)$/.test(file.mimetype);
    cb(ok ? null : new Error("Only PDF, JPG, PNG or WEBP files are allowed"), ok);
  },
});

const num = "(\\d[\\d,]*(?:\\.\\d+)?)";

const PATTERNS = [
  {
    key: "hemoglobin",
    label: "Hemoglobin",
    unit: "g/dL",
    re: new RegExp(`\\b(?:h[a]?emoglobin|hb|hgb)\\b[^\\d\\n]{0,20}${num}`, "i"),
  },
  {
    key: "wbc",
    label: "WBC Count",
    unit: "/µL",
    re: new RegExp(
      `\\b(?:total\\s*)?(?:wbc|leu[ck]ocyte)(?:\\s*count)?\\b[^\\d\\n]{0,25}${num}`,
      "i"
    ),
  },
  {
    key: "platelets",
    label: "Platelets",
    unit: "/µL",
    re: new RegExp(`\\bplatelet(?:s)?(?:\\s*count)?\\b[^\\d\\n]{0,25}${num}`, "i"),
  },
  {
    key: "glucose",
    label: "Blood Glucose",
    unit: "mg/dL",
    re: new RegExp(`\\b(?:blood\\s*)?(?:glucose|sugar)\\b[^\\d\\n]{0,30}${num}`, "i"),
  },
  {
    key: "bp",
    label: "Blood Pressure",
    unit: "mmHg",
    re: /\b(?:blood\s*pressure|bp)\b[^\d\n]{0,10}(\d{2,3})\s*\/\s*(\d{2,3})/i,
  },
];

function extractValues(text) {
  const values = [];
  for (const p of PATTERNS) {
    const m = text.match(p.re);
    if (!m) continue;
    const value = p.key === "bp" ? `${m[1]}/${m[2]}` : m[1].replace(/,/g, "");
    values.push({ key: p.key, label: p.label, value, unit: p.unit });
  }
  return values;
}

app.get("/", (req, res) => {
  res.json({ message: "PatientBook backend is running" });
});

app.post("/api/documents/process", requireRole("doctor"), upload.array("documents", 5), async (req, res) => {
  if (!req.files || req.files.length === 0) {
    return res.status(400).json({ success: false, message: "No documents uploaded" });
  }

  let worker = null;
  const results = [];

  try {
    for (const file of req.files) {
      const result = {
        originalName: file.originalname,
        size: file.size,
        method: null,
        values: [],
        warning: null,
        error: null,
      };

      try {
        let text = "";

        if (file.mimetype === "application/pdf") {
          result.method = "PDF text";
          const parsed = await pdfParse(file.buffer);
          text = parsed.text || "";
          if (text.trim().length < 20) {
            result.warning =
              "This PDF looks scanned (no text layer). Upload it as an image (JPG/PNG) for OCR.";
          }
        } else {
          result.method = "OCR";
          if (!worker) worker = await createWorker("eng");
          const { data } = await worker.recognize(file.buffer);
          text = data.text || "";
        }

        result.values = extractValues(text);

        if (!result.warning && result.values.length === 0) {
          result.warning = "No known medical values were detected in this document.";
        }
      } catch (err) {
        console.error(`Failed to process ${file.originalname}:`, err.message);
        result.error = "Could not read this document.";
      }

      results.push(result);
    }

    res.json({ success: true, results });
  } finally {
    if (worker) await worker.terminate();
  }
});

// ---------- Error handling ----------
app.use("/api", (req, res) => {
  res.status(404).json({ success: false, message: "Not found" });
});

app.use((err, req, res, next) => {
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ success: false, message: "Each file must be 10 MB or smaller" });
  }
  if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") {
    return res.status(400).json({ success: false, message: "You can upload up to 5 documents at a time" });
  }
  if (err.type === "entity.parse.failed") {
    return res.status(400).json({ success: false, message: "Invalid request data" });
  }
  if (err.message?.startsWith("Only PDF")) {
    return res.status(400).json({ success: false, message: err.message });
  }

  // Unknown errors are logged in full but never shown to the browser
  console.error(err);
  res.status(500).json({ success: false, message: "Something went wrong on the server" });
});

initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`PatientBook backend running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error("Failed to initialize Turso database:", err);
    process.exit(1);
  });

