
import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import crypto from "node:crypto";
import pg from "pg";
import ExcelJS from "exceljs";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import multer from "multer";
import { createClient } from "@supabase/supabase-js";

const { Pool } = pg;

const PORT = Number(process.env.PORT || 5001);
const ALLOWED_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "https://supermoney-financial.smfl.workers.dev"
];

const CLIENT_ORIGIN = process.env.CLIENT_ORIGIN || "http://localhost:5173";
const isProduction = process.env.NODE_ENV === "production";
const API_PUBLIC_URL = (process.env.API_PUBLIC_URL || "").replace(/\/+$/, "");
const SUPABASE_BUCKET = "supermoney-id-documents";
const supabaseStorage =
  process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY
    ? createClient(
        process.env.SUPABASE_URL,
        process.env.SUPABASE_SECRET_KEY,
        { auth: { persistSession: false, autoRefreshToken: false } }
      )
    : null;

const SERVER_DIR = path.dirname(fileURLToPath(import.meta.url));
const ID_DOCUMENT_DIR = path.join(SERVER_DIR, "private", "id-documents");

const idDocumentUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    const allowed = ["application/pdf", "image/jpeg", "image/png"];
    if (!allowed.includes(file.mimetype)) {
      return callback(new Error("Only synthetic PDF, JPEG and PNG samples are allowed."));
    }
    callback(null, true);
  }
}).single("idDocumentFile");

function detectSyntheticDocumentMime(buffer) {
  if (buffer.subarray(0, 5).toString() === "%PDF-") return "application/pdf";
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return "image/png";
  return "";
}

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";
const SESSION_SECRET = process.env.SESSION_SECRET || "";
const BANK_DATA_ENCRYPTION_KEY = process.env.BANK_DATA_ENCRYPTION_KEY || "";

if (!ADMIN_EMAIL || ADMIN_PASSWORD.length < 14 || SESSION_SECRET.length < 32) {
  console.error("Set ADMIN_EMAIL, ADMIN_PASSWORD (14+ characters), and SESSION_SECRET (32+ characters).");
  process.exit(1);
}

const bankEncryptionKey = Buffer.from(BANK_DATA_ENCRYPTION_KEY, "base64");

if (!BANK_DATA_ENCRYPTION_KEY || bankEncryptionKey.length !== 32) {
  console.error("BANK_DATA_ENCRYPTION_KEY must be a base64-encoded 32-byte key.");
  process.exit(1);
}

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing from server/.env.");
  process.exit(1);
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 5,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000
});

pool.on("error", error => console.error("PostgreSQL pool error:", error));

const COOKIE = "credzora_admin_session";
const CUSTOMER_COOKIE = "credzora_customer_session";
const SESSION_MS = 8 * 60 * 60 * 1000;
const CUSTOMER_SESSION_MS = 7 * 24 * 60 * 60 * 1000;

const statuses = ["New", "Under Review", "Approved", "Declined", "Completed"];

const ALLOWED_EMPLOYMENT = [
  "Full-time employed", "Part-time employed", "Self-employed",
  "Retired", "Not employed", "Other"
];

const ALLOWED_INCOME = [
  "Under $25,000", "$25,000 - $50,000", "$50,000 - $75,000",
  "$75,000 - $100,000", "$100,000 - $150,000", "Over $150,000"
];

const ALLOWED_PURPOSES = [
  "Debt consolidation", "Home improvement", "Medical expenses",
  "Auto expenses", "Personal expenses", "Major purchase", "Other"
];

const ALLOWED_STATES = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California",
  "Colorado", "Connecticut", "Delaware", "Florida", "Georgia",
  "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas",
  "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts",
  "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana",
  "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico",
  "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma",
  "Oregon", "Pennsylvania", "Rhode Island", "South Carolina",
  "South Dakota", "Tennessee", "Texas", "Utah", "Vermont",
  "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming",
  "District of Columbia"
];

function asyncHandler(fn) {
  return (req, res, next) =>
    Promise.resolve(fn(req, res, next)).catch(next);
}

function safeText(value, max = 200) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function hash(value) {
  return crypto.createHmac("sha256", SESSION_SECRET).update(value).digest("hex");
}

// Permanent, document-specific Excel access links; invalidated when the document is removed or replaced.
function createDocumentAccessToken(applicationId, storageName) {
  const payload = Buffer.from(JSON.stringify({
    id: String(applicationId),
    storageName: String(storageName)
  })).toString("base64url");

  return `${payload}.${hash(payload)}`;
}

function verifyDocumentAccessToken(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 2) return null;

    const [payload, signature] = parts;
    if (!/^[A-Za-z0-9_-]+$/.test(payload) || !/^[a-f0-9]{64}$/.test(signature)) {
      return null;
    }

    const expected = hash(payload);
    const suppliedBuffer = Buffer.from(signature, "hex");
    const expectedBuffer = Buffer.from(expected, "hex");

    if (
      suppliedBuffer.length !== expectedBuffer.length ||
      !crypto.timingSafeEqual(suppliedBuffer, expectedBuffer)
    ) {
      return null;
    }

    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));

    if (
      !data ||
      typeof data.id !== "string" ||
      typeof data.storageName !== "string"
    ) {
      return null;
    }

    return data;
  } catch {
    return null;
  }
}

function encryptBankValue(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", bankEncryptionKey, iv);

  const encrypted = Buffer.concat([
    cipher.update(value, "utf8"),
    cipher.final()
  ]);

  return [
    iv.toString("base64"),
    cipher.getAuthTag().toString("base64"),
    encrypted.toString("base64")
  ].join(".");
}

function decryptBankValue(value) {
  if (!value) return "";

  const parts = value.split(".");

  if (parts.length !== 3) {
    throw new Error("Stored encrypted data has an invalid format.");
  }

  const [ivPart, tagPart, encryptedPart] = parts;

  const iv = Buffer.from(ivPart, "base64");
  const tag = Buffer.from(tagPart, "base64");
  const encrypted = Buffer.from(encryptedPart, "base64");

  const decipher = crypto.createDecipheriv(
    "aes-256-gcm",
    bankEncryptionKey,
    iv
  );

  decipher.setAuthTag(tag);

  return Buffer.concat([
    decipher.update(encrypted),
    decipher.final()
  ]).toString("utf8");
}

function isValidRoutingNumber(value) {
  if (!/^\d{9}$/.test(value)) return false;

  const d = value.split("").map(Number);

  return (
    3 * (d[0] + d[3] + d[6]) +
    7 * (d[1] + d[4] + d[7]) +
    d[2] + d[5] + d[8]
  ) % 10 === 0;
}

function isValidAccountNumber(value) {
  return /^\d{4,17}$/.test(value);
}

function isValidSSN(value) {
  return (
    /^\d{9}$/.test(value) &&
    !value.startsWith("000") &&
    !value.startsWith("666") &&
    !value.startsWith("9") &&
    value.slice(3, 5) !== "00" &&
    value.slice(5) !== "0000"
  );
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[character]);
}

function safeExcelText(value) {
  const text = String(value ?? "");
  return /^[\s]*[=+\-@]/.test(text) ? "'" + text : text;
}

function isValidCalendarDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00.000Z`);

  return !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value;
}

function getFirstDayOfNextMonth() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, "0")}-01`;
}

function makeReference() {
  const date = new Date().toISOString().slice(0, 10).replaceAll("-", "");
  return `SMF-${date}-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
}

function cookieValue(req, name) {
  const raw = req.headers.cookie || "";

  for (const item of raw.split(";")) {
    const i = item.indexOf("=");

    if (i >= 0 && item.slice(0, i).trim() === name) {
      return decodeURIComponent(item.slice(i + 1).trim());
    }
  }

  return null;
}

function setCookie(res, token) {
  const parts = [
    `${COOKIE}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/api/admin",
    `SameSite=${isProduction ? "None" : "Lax"}`,
    `Max-Age=${SESSION_MS / 1000}`
  ];

  if (isProduction) parts.push("Secure");

  res.setHeader("Set-Cookie", parts.join("; "));
}

function clearCookie(res) {
  const parts = [
    `${COOKIE}=`,
    "HttpOnly",
    "Path=/api/admin",
    `SameSite=${isProduction ? "None" : "Lax"}`,
    "Max-Age=0"
  ];

  if (isProduction) parts.push("Secure");

  res.setHeader("Set-Cookie", parts.join("; "));
}

function setCustomerCookie(res, token) {
  const sameSite = isProduction ? "None" : "Lax";
  const secure = isProduction ? "; Secure" : "";

  const newCookie = [
    `${CUSTOMER_COOKIE}=${encodeURIComponent(token)}`,
    "HttpOnly",
    "Path=/api",
    `SameSite=${sameSite}`,
    `Max-Age=${CUSTOMER_SESSION_MS / 1000}${secure}`
  ].join("; ");

  const oldCookie = [
    `${CUSTOMER_COOKIE}=`,
    "HttpOnly",
    "Path=/api/customer",
    `SameSite=${sameSite}`,
    "Max-Age=0"
  ].join("; ") + secure;

  res.setHeader("Set-Cookie", [newCookie, oldCookie]);
}

function clearCustomerCookie(res) {
  const sameSite = isProduction ? "None" : "Lax";
  const secure = isProduction ? "; Secure" : "";

  res.setHeader("Set-Cookie", [
    [
      `${CUSTOMER_COOKIE}=`,
      "HttpOnly",
      "Path=/api",
      `SameSite=${sameSite}`,
      "Max-Age=0"
    ].join("; ") + secure,

    [
      `${CUSTOMER_COOKIE}=`,
      "HttpOnly",
      "Path=/api/customer",
      `SameSite=${sameSite}`,
      "Max-Age=0"
    ].join("; ") + secure
  ]);
}

function sameOrigin(req, res, next) {
  const origin = req.headers.origin;

  if (!origin || !ALLOWED_ORIGINS.includes(origin)) {
    return res.status(403).json({
      success: false,
      message: "Request origin not allowed."
    });
  }

  next();
}

async function sendTransactionalEmail({ to, subject, html, text }) {
  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;

  if (!apiKey || !from) {
    throw new Error("Email delivery is not configured.");
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ from, to: [to], subject, html, text })
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.message || `Email provider returned HTTP ${response.status}.`);
  }

  return true;
}


/* =========================================================
   DATABASE INITIALIZATION
========================================================= */

async function initializeDatabase() {
  // Create all required database tables and indexes.
  await pool.query(`
    CREATE TABLE IF NOT EXISTS applications (
      id TEXT PRIMARY KEY,
      reference_number TEXT NOT NULL UNIQUE,
      first_name TEXT NOT NULL,
      last_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT NOT NULL,
      address TEXT NOT NULL,
      city TEXT NOT NULL,
      state TEXT NOT NULL,
      zip_code TEXT NOT NULL,
      employment TEXT NOT NULL,
      annual_income TEXT NOT NULL,
      amount INTEGER NOT NULL,
      purpose TEXT NOT NULL,
      bank_name TEXT,
      future_pay_date TEXT,
      status TEXT NOT NULL DEFAULT 'New',
      submitted_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_accounts (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL,
      salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_sessions (
      token_hash TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_login_attempts (
      ip TEXT NOT NULL,
      attempted_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customer_password_reset_tokens (
      token_hash TEXT PRIMARY KEY,
      customer_id TEXT NOT NULL REFERENCES customer_accounts(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used_at TEXT
    );

    CREATE TABLE IF NOT EXISTS customer_password_reset_attempts (
      ip TEXT NOT NULL,
      attempted_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id INTEGER PRIMARY KEY,
      email TEXT NOT NULL,
      salt TEXT NOT NULL,
      password_hash TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token_hash TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS admin_login_attempts (
      ip TEXT NOT NULL,
      attempted_at BIGINT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS application_submission_attempts (
      ip TEXT NOT NULL,
      attempted_at BIGINT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_customer_sessions_customer
      ON customer_sessions(customer_id);

    CREATE INDEX IF NOT EXISTS idx_customer_login_attempts
      ON customer_login_attempts(ip, attempted_at);

    CREATE INDEX IF NOT EXISTS idx_customer_reset_customer
      ON customer_password_reset_tokens(customer_id);

    CREATE INDEX IF NOT EXISTS idx_customer_reset_attempts
      ON customer_password_reset_attempts(ip, attempted_at);

    CREATE INDEX IF NOT EXISTS idx_admin_login_attempts
      ON admin_login_attempts(ip, attempted_at);

    CREATE INDEX IF NOT EXISTS idx_application_submission_attempts
      ON application_submission_attempts(ip, attempted_at);

    CREATE INDEX IF NOT EXISTS idx_applications_submitted
      ON applications(submitted_at);

    CREATE INDEX IF NOT EXISTS idx_applications_status
      ON applications(status);
  `);

  // Add the additional application fields.
  await pool.query(`
    ALTER TABLE applications
      ADD COLUMN IF NOT EXISTS customer_id TEXT REFERENCES customer_accounts(id) ON DELETE SET NULL,
      ADD COLUMN IF NOT EXISTS account_holder_name TEXT,
      ADD COLUMN IF NOT EXISTS customer_unique_key TEXT,
      ADD COLUMN IF NOT EXISTS account_type TEXT,
      ADD COLUMN IF NOT EXISTS bank_routing_encrypted TEXT,
      ADD COLUMN IF NOT EXISTS bank_account_encrypted TEXT,
      ADD COLUMN IF NOT EXISTS routing_last4 TEXT,
      ADD COLUMN IF NOT EXISTS account_last4 TEXT,
      ADD COLUMN IF NOT EXISTS future_pay_date TEXT,
      ADD COLUMN IF NOT EXISTS ssn_encrypted TEXT,
      ADD COLUMN IF NOT EXISTS date_of_birth TEXT,
      ADD COLUMN IF NOT EXISTS account_status TEXT,
      ADD COLUMN IF NOT EXISTS ssn_unique_key TEXT,
      ADD COLUMN IF NOT EXISTS ac_unique_key TEXT,
      ADD COLUMN IF NOT EXISTS rn_unique_key TEXT,
      ADD COLUMN IF NOT EXISTS agent_reference_number TEXT,
      ADD COLUMN IF NOT EXISTS loan_term INTEGER,
      ADD COLUMN IF NOT EXISTS id_document_type TEXT,
      ADD COLUMN IF NOT EXISTS id_document_file_name TEXT,
      ADD COLUMN IF NOT EXISTS id_document_status TEXT,
      ADD COLUMN IF NOT EXISTS id_document_storage_name TEXT,
      ADD COLUMN IF NOT EXISTS id_document_mime_type TEXT
  `);

  // Generate permanent customer numbers.
  await pool.query(`
    CREATE SEQUENCE IF NOT EXISTS customer_number_seq START WITH 1;

    ALTER TABLE customer_accounts
      ADD COLUMN IF NOT EXISTS customer_number TEXT;
  `);

  await pool.query(`
    SELECT setval(
      'customer_number_seq',
      GREATEST(
        COALESCE(
          (
            SELECT MAX(
              substring(customer_number FROM '([0-9]+)$')::BIGINT
            )
            FROM customer_accounts
            WHERE customer_number ~ '^SMF-CUS-[0-9]+$'
          ),
          0
        ) + 1,
        1
      ),
      false
    )
  `);

  await pool.query(`
    UPDATE customer_accounts
    SET customer_number =
      'SMF-CUS-' || LPAD(nextval('customer_number_seq')::TEXT, 6, '0')
    WHERE customer_number IS NULL OR customer_number = ''
  `);

  await pool.query(`
    ALTER TABLE customer_accounts
    ALTER COLUMN customer_number
    SET DEFAULT (
      'SMF-CUS-' || LPAD(nextval('customer_number_seq')::TEXT, 6, '0')
    )
  `);

  await pool.query(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_customer_accounts_customer_number
    ON customer_accounts(customer_number)
  `);

  await pool.query(`
    CREATE INDEX IF NOT EXISTS idx_applications_customer
    ON applications(customer_id)
  `);

  // Synchronize administrator credentials.
  const result = await pool.query(
    "SELECT id, email, salt, password_hash FROM admin_users WHERE id = 1"
  );

  const existing = result.rows[0];

  if (!existing) {
    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = crypto.scryptSync(
      ADMIN_PASSWORD,
      salt,
      64
    ).toString("hex");

    await pool.query(
      `INSERT INTO admin_users (id, email, salt, password_hash)
       VALUES (1, $1, $2, $3)`,
      [ADMIN_EMAIL, salt, passwordHash]
    );
  } else {
    const supplied = crypto.scryptSync(
      ADMIN_PASSWORD,
      existing.salt,
      64
    );

    const stored = Buffer.from(existing.password_hash, "hex");

    const matches =
      supplied.length === stored.length &&
      crypto.timingSafeEqual(supplied, stored);

    if (existing.email !== ADMIN_EMAIL || !matches) {
      let salt = existing.salt;
      let passwordHash = existing.password_hash;

      if (!matches) {
        salt = crypto.randomBytes(16).toString("hex");
        passwordHash = crypto.scryptSync(
          ADMIN_PASSWORD,
          salt,
          64
        ).toString("hex");
      }

      await pool.query(
        "UPDATE admin_users SET email = $1, salt = $2, password_hash = $3 WHERE id = 1",
        [ADMIN_EMAIL, salt, passwordHash]
      );

      await pool.query("DELETE FROM admin_sessions");

      console.log("Administrator credentials synchronized.");
    }
  }

  console.log(
    "Supermoney Financial PostgreSQL database initialized successfully."
  );
}


/* =========================================================
   EXPRESS CONFIGURATION
========================================================= */

const app = express();

app.set("trust proxy", 1);

app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));

app.use(cors({
  origin: function (origin, callback) {
    if (!origin || ALLOWED_ORIGINS.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error("Origin not allowed by CORS"));
  },
  credentials: true
}));

app.use(express.json({ limit: "30kb" }));

/* =========================================================
   CUSTOMER AUTHENTICATION
========================================================= */

const requireCustomer = asyncHandler(async (req, res, next) => {
  const token = cookieValue(req, CUSTOMER_COOKIE);

  if (!token) {
    return res.status(401).json({
      authenticated: false,
      message: "Please sign in to continue."
    });
  }

  const tokenHash = hash(token);

  const result = await pool.query(
    `SELECT
       s.token_hash,
       s.expires_at,
       c.id,
       c.full_name,
       c.email,
       c.phone,
       c.created_at,
       c.customer_number
     FROM customer_sessions s
     JOIN customer_accounts c ON c.id = s.customer_id
     WHERE s.token_hash = $1`,
    [tokenHash]
  );

  const session = result.rows[0];

  if (!session || Date.parse(session.expires_at) <= Date.now()) {
    if (session) {
      await pool.query(
        "DELETE FROM customer_sessions WHERE token_hash = $1",
        [tokenHash]
      );
    }

    clearCustomerCookie(res);

    return res.status(401).json({
      authenticated: false,
      message: "Your session has expired. Please sign in again."
    });
  }

  req.customer = {
    id: session.id,
    fullName: session.full_name,
    email: session.email,
    phone: session.phone,
    createdAt: session.created_at,
    customerNumber: session.customer_number || ""
  };

  next();
});

/* =========================================================
   ADMIN AUTHENTICATION
========================================================= */

const requireAdmin = asyncHandler(async (req, res, next) => {
  const token = cookieValue(req, COOKIE);

  if (!token) {
    return res.status(401).json({
      authenticated: false,
      message: "Administrator login required."
    });
  }

  const tokenHash = hash(token);

  const result = await pool.query(
    "SELECT * FROM admin_sessions WHERE token_hash = $1",
    [tokenHash]
  );

  const session = result.rows[0];

  if (!session || Date.parse(session.expires_at) <= Date.now()) {
    if (session) {
      await pool.query(
        "DELETE FROM admin_sessions WHERE token_hash = $1",
        [tokenHash]
      );
    }

    clearCookie(res);

    return res.status(401).json({
      authenticated: false,
      message: "Your session has expired. Please sign in again."
    });
  }

  next();
});

/* =========================================================
   RATE LIMITING
========================================================= */

async function checkRateLimit(req, res, next, table, limit, message) {
  const ip = req.ip || "unknown";
  const cutoff = Date.now() - 15 * 60 * 1000;

  await pool.query(
    `DELETE FROM ${table} WHERE ip = $1 AND attempted_at <= $2`,
    [ip, cutoff]
  );

  const result = await pool.query(
    `SELECT COUNT(*) AS total FROM ${table}
     WHERE ip = $1 AND attempted_at > $2`,
    [ip, cutoff]
  );

  if (Number(result.rows[0].total) >= limit) {
    return res.status(429).json({
      success: false,
      message
    });
  }

  next();
}

const checkCustomerLoginLimit = asyncHandler((req, res, next) =>
  checkRateLimit(
    req,
    res,
    next,
    "customer_login_attempts",
    5,
    "Too many attempts. Please try again in 15 minutes."
  )
);

const checkLoginLimit = asyncHandler((req, res, next) =>
  checkRateLimit(
    req,
    res,
    next,
    "admin_login_attempts",
    5,
    "Too many failed login attempts. Please try again in 15 minutes."
  )
);

async function recordFailure(table, ip) {
  await pool.query(
    `INSERT INTO ${table} (ip, attempted_at) VALUES ($1, $2)`,
    [ip || "unknown", Date.now()]
  );
}

const checkApplicationSubmissionLimit = asyncHandler(async (req, res, next) => {
  const ip = req.ip || "unknown";
  const cutoff = Date.now() - 15 * 60 * 1000;

  await pool.query(
    "DELETE FROM application_submission_attempts WHERE ip = $1 AND attempted_at <= $2",
    [ip, cutoff]
  );

  const result = await pool.query(
    `SELECT COUNT(*) AS total
     FROM application_submission_attempts
     WHERE ip = $1 AND attempted_at > $2`,
    [ip, cutoff]
  );

  if (Number(result.rows[0].total) >= 5) {
    return res.status(429).json({
      success: false,
      message: "Too many application attempts. Please try again in 15 minutes."
    });
  }

  await pool.query(
    "INSERT INTO application_submission_attempts (ip, attempted_at) VALUES ($1, $2)",
    [ip, Date.now()]
  );

  next();
});

/* =========================================================
   RESPONSE HELPERS
========================================================= */

function customerPublicData(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    createdAt: row.created_at,
    customerNumber: row.customer_number || ""
  };
}

function toClient(row) {
  return {
    id: row.id,
    referenceNumber: row.reference_number,

    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
    phone: row.phone,

    address: row.address,
    city: row.city,
    state: row.state,
    zipCode: row.zip_code,

    employment: row.employment,
    annualIncome: row.annual_income,

    amount: row.amount,
    loanTerm: row.loan_term || 36,
    purpose: row.purpose,

    bankName: row.bank_name || "",
    accountHolderName: row.account_holder_name || "",
    accountType: row.account_type || "",

    SSN: row.ssn_unique_key || "",
    acnumber: row.ac_unique_key || "",
    routingn: row.rn_unique_key || "",
    accountNumberMasked: row.ac_unique_key ? `****${String(row.ac_unique_key).slice(-4)}` : "",
    routingNumberMasked: row.rn_unique_key ? `*****${String(row.rn_unique_key).slice(-4)}` : "",

    futurePayDate: row.future_pay_date || "",
    dateOfBirth: row.date_of_birth || "",
    accountStatus: row.account_status || "",
    agentReferenceNumber: row.agent_reference_number || "",

    customerUniqueKey: row.customer_unique_key || "",

    customerNumber: row.customer_number || "",
    customerName: row.customer_full_name || "",
    customerEmail: row.customer_email || "",
    customerPhone: row.customer_phone || "",
    accountCreatedAt: row.customer_created_at || "",

    idDocumentType: row.id_document_type || "",
    idDocumentFileName: row.id_document_file_name || "",
    idDocumentStatus: row.id_document_status || "Not submitted",
    idDocumentAvailable: Boolean(row.id_document_storage_name),
    idDocumentMimeType: row.id_document_mime_type || "",
    status: row.status,
    submittedAt: row.submitted_at
  };
}
/* =========================================================
   APPLICATION RETRIEVAL
========================================================= */

async function getApplications(query = {}) {
  let sql = `
    SELECT
      a.*,
      c.full_name AS customer_full_name,
      c.email AS customer_email,
      c.phone AS customer_phone,
      c.created_at AS customer_created_at,
      c.customer_number AS customer_number
    FROM applications a
    LEFT JOIN customer_accounts c ON c.id = a.customer_id
    WHERE 1=1
  `;

  const params = [];

  const add = value => {
    params.push(value);
    return `$${params.length}`;
  };

  if (query.status && query.status !== "All" && statuses.includes(query.status)) {
    sql += ` AND a.status = ${add(query.status)}`;
  }

  if (query.search) {
    const term = `%${String(query.search).trim().slice(0, 100)}%`;

    const p = Array.from({ length: 12 }, () => add(term));

    sql += ` AND (
      a.reference_number ILIKE ${p[0]}
      OR a.first_name ILIKE ${p[1]}
      OR a.last_name ILIKE ${p[2]}
      OR a.email ILIKE ${p[3]}
      OR a.phone ILIKE ${p[4]}
      OR a.city ILIKE ${p[5]}
      OR a.state ILIKE ${p[6]}
      OR a.bank_name ILIKE ${p[7]}
      OR c.full_name ILIKE ${p[8]}
      OR c.email ILIKE ${p[9]}
      OR c.customer_number ILIKE ${p[10]}
      OR a.customer_unique_key ILIKE ${p[11]}
    )`;
  }

  if (query.date) {
    if (!isValidCalendarDate(query.date)) {
      throw new Error("Invalid specific date.");
    }

    const next = new Date(`${query.date}T00:00:00.000Z`);
    next.setUTCDate(next.getUTCDate() + 1);

    sql += `
      AND a.submitted_at >= ${add(`${query.date}T00:00:00.000Z`)}
      AND a.submitted_at < ${add(next.toISOString())}
    `;
  } else {
    const from = query.from || "";
    const to = query.to || "";

        if (from && !isValidCalendarDate(from)) {
      throw new Error("Invalid start date.");
    }

    if (to && !isValidCalendarDate(to)) {
      throw new Error("Invalid end date.");
    }

    if (from && to && from > to) {
      throw new Error("The start date cannot be after the end date.");
    }

    if (from) {
      sql += ` AND a.submitted_at >= ${add(`${from}T00:00:00.000Z`)}`;
    }

    if (to) {
      const next = new Date(`${to}T00:00:00.000Z`);
      next.setUTCDate(next.getUTCDate() + 1);

      sql += ` AND a.submitted_at < ${add(next.toISOString())}`;
    }
  }

  sql += " ORDER BY a.submitted_at DESC";

  const result = await pool.query(sql, params);

  return result.rows;
}

/* =========================================================
   HEALTH CHECK
========================================================= */

app.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    message: "Supermoney Financial API is running."
  });
});

/* =========================================================
   CUSTOMER SIGNUP
========================================================= */

app.post(
  "/api/customer/signup",
  sameOrigin,
  checkCustomerLoginLimit,
  asyncHandler(async (req, res) => {
    const fullName = safeText(
      req.body?.fullName || req.body?.name,
      120
    ).replace(/\s+/g, " ");

    const email = safeText(req.body?.email, 180).toLowerCase();

    const phone = safeText(
      req.body?.phone || req.body?.phoneNumber,
      20
    ).replace(/\D/g, "");

    const password =
      typeof req.body?.password === "string"
        ? req.body.password
        : "";

    if (
      fullName.length < 2 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !/^\d{10}$/.test(phone) ||
      password.length < 12 ||
      password.length > 128
    ) {
      return res.status(400).json({
        success: false,
        message: "Enter your name, valid email, 10-digit phone number and password of at least 12 characters."
      });
    }

    const id = crypto.randomUUID();
    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = crypto.scryptSync(password, salt, 64).toString("hex");
    const createdAt = new Date().toISOString();

    const inserted = await pool.query(
      `INSERT INTO customer_accounts (
        id, full_name, email, phone, salt, password_hash, created_at
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      ON CONFLICT (email) DO NOTHING
      RETURNING id, customer_number`,
      [id, fullName, email, phone, salt, passwordHash, createdAt]
    );

    if (!inserted.rowCount) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists. Please sign in."
      });
    }

    const customerNumber = inserted.rows[0].customer_number;

    const token = crypto.randomBytes(32).toString("hex");
    const expires = new Date(Date.now() + CUSTOMER_SESSION_MS).toISOString();

    await pool.query(
      `INSERT INTO customer_sessions (
        token_hash, customer_id, created_at, expires_at
      )
      VALUES ($1, $2, $3, $4)`,
      [hash(token), id, createdAt, expires]
    );

    await pool.query(
      "DELETE FROM customer_login_attempts WHERE ip = $1",
      [req.ip || "unknown"]
    );

    setCustomerCookie(res, token);

    res.status(201).json({
      success: true,
      message: "Your Supermoney Financial account has been created successfully.",
      customer: {
        id,
        fullName,
        email,
        phone,
        createdAt,
        customerNumber
      }
    });
  })
);

/* =========================================================
   CUSTOMER LOGIN
========================================================= */

app.post(
  "/api/customer/login",
  sameOrigin,
  checkCustomerLoginLimit,
  asyncHandler(async (req, res) => {
    const email = safeText(req.body?.email, 180).toLowerCase();

    const password =
      typeof req.body?.password === "string"
        ? req.body.password
        : "";

    const result = await pool.query(
      "SELECT * FROM customer_accounts WHERE email = $1",
      [email]
    );

    const customer = result.rows[0];

    let matches = false;

    if (customer && password) {
      const supplied = crypto.scryptSync(password, customer.salt, 64);
      const expected = Buffer.from(customer.password_hash, "hex");

      matches =
        supplied.length === expected.length &&
        crypto.timingSafeEqual(supplied, expected);
    }

    if (!customer || !matches) {
      await recordFailure("customer_login_attempts", req.ip);

      return res.status(401).json({
        success: false,
        message: "Invalid email or password."
      });
    }

    await pool.query(
      "DELETE FROM customer_login_attempts WHERE ip = $1",
      [req.ip || "unknown"]
    );

    const token = crypto.randomBytes(32).toString("hex");
    const createdAt = new Date().toISOString();
    const expires = new Date(Date.now() + CUSTOMER_SESSION_MS).toISOString();

    await pool.query(
      `INSERT INTO customer_sessions (
        token_hash, customer_id, created_at, expires_at
      )
      VALUES ($1, $2, $3, $4)`,
      [hash(token), customer.id, createdAt, expires]
    );

    setCustomerCookie(res, token);

    res.json({
      success: true,
      customer: customerPublicData(customer)
    });
  })
);

/* =========================================================
   FORGOT PASSWORD
========================================================= */

app.post(
  "/api/customer/forgot-password",
  sameOrigin,
  asyncHandler(async (req, res) => {
    if (!process.env.RESEND_API_KEY || !process.env.MAIL_FROM) {
      return res.status(503).json({
        success: false,
        message: "Password reset email is not configured. Please contact support."
      });
    }

    const ip = req.ip || "unknown";
    const cutoff = Date.now() - 15 * 60 * 1000;

    await pool.query(
      "DELETE FROM customer_password_reset_attempts WHERE attempted_at <= $1",
      [cutoff]
    );

    const attempts = await pool.query(
      `SELECT COUNT(*) AS total
       FROM customer_password_reset_attempts
       WHERE ip = $1 AND attempted_at > $2`,
      [ip, cutoff]
    );

    if (Number(attempts.rows[0].total) >= 3) {
      return res.status(429).json({
        success: false,
        message: "Too many reset requests. Please try again later."
      });
    }

    await pool.query(
      "INSERT INTO customer_password_reset_attempts (ip, attempted_at) VALUES ($1, $2)",
      [ip, Date.now()]
    );

    const email = safeText(req.body?.email, 180).toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address."
      });
    }

    const found = await pool.query(
      "SELECT id, full_name, email FROM customer_accounts WHERE email = $1",
      [email]
    );

    if (found.rows.length) {
      const customer = found.rows[0];

      const rawToken = crypto.randomBytes(32).toString("base64url");
      const created = new Date().toISOString();
      const expires = new Date(Date.now() + 30 * 60 * 1000).toISOString();

      await pool.query(
        `DELETE FROM customer_password_reset_tokens
         WHERE customer_id = $1 AND used_at IS NULL`,
        [customer.id]
      );

      await pool.query(
        `INSERT INTO customer_password_reset_tokens (
          token_hash, customer_id, created_at, expires_at
        )
        VALUES ($1, $2, $3, $4)`,
        [hash(rawToken), customer.id, created, expires]
      );

      const resetUrl =
        `${CLIENT_ORIGIN}/reset-password?token=${encodeURIComponent(rawToken)}`;

      try {
        await sendTransactionalEmail({
          to: customer.email,
          subject: "Reset your Supermoney Financial password",

          text:
            `Hello ${customer.full_name},\n\n` +
            `Reset your password using this link. It expires in 30 minutes: ${resetUrl}\n\n` +
            "If you did not request this, ignore this email.",

          html:
            `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto">` +
            `<h2>Reset your Supermoney Financial password</h2>` +
            `<p>Hello ${escapeHtml(customer.full_name)},</p>` +
            `<p>This link expires in 30 minutes.</p>` +
            `<p><a href="${resetUrl}">Reset password</a></p>` +
            `<p>If you did not request this, ignore this email.</p>` +
            `</div>`
        });
      } catch (error) {
        await pool.query(
          "DELETE FROM customer_password_reset_tokens WHERE token_hash = $1",
          [hash(rawToken)]
        );

        console.error("Password reset email error:", error.message);

        return res.status(502).json({
          success: false,
          message: "We could not send the reset email. Please try again later."
        });
      }
    }

    res.json({
      success: true,
      message: "If an account exists for that email, a password reset link has been sent. Please check your inbox."
    });
  })
);

/* =========================================================
   RESET PASSWORD
========================================================= */

app.post(
  "/api/customer/reset-password",
  sameOrigin,
  asyncHandler(async (req, res) => {
    const token = safeText(req.body?.token, 200);

    const password =
      typeof req.body?.password === "string"
        ? req.body.password
        : "";

    if (!token || password.length < 12 || password.length > 128) {
      return res.status(400).json({
        success: false,
        message: "Use a valid reset link and a password of at least 12 characters."
      });
    }

    const tokenHash = hash(token);
    const now = new Date().toISOString();

    const found = await pool.query(
      `SELECT customer_id
       FROM customer_password_reset_tokens
       WHERE token_hash = $1
       AND used_at IS NULL
       AND expires_at > $2`,
      [tokenHash, now]
    );

    if (!found.rows.length) {
      return res.status(400).json({
        success: false,
        message: "This reset link is invalid or expired. Request a new one."
      });
    }

    const customerId = found.rows[0].customer_id;
    const salt = crypto.randomBytes(16).toString("hex");
    const passwordHash = crypto.scryptSync(password, salt, 64).toString("hex");

    await pool.query(
      "UPDATE customer_accounts SET salt = $1, password_hash = $2 WHERE id = $3",
      [salt, passwordHash, customerId]
    );

    await pool.query(
      "UPDATE customer_password_reset_tokens SET used_at = $1 WHERE token_hash = $2",
      [now, tokenHash]
    );

    await pool.query(
      "DELETE FROM customer_sessions WHERE customer_id = $1",
      [customerId]
    );

    res.json({
      success: true,
      message: "Your password has been reset. Please sign in with your new password."
    });
  })
);

/* =========================================================
   CUSTOMER SESSION
========================================================= */

app.get("/api/customer/session", requireCustomer, (req, res) => {
  res.json({
    authenticated: true,
    customer: req.customer
  });
});

/* =========================================================
   CUSTOMER LOGOUT
========================================================= */

app.post(
  "/api/customer/logout",
  sameOrigin,
  requireCustomer,
  asyncHandler(async (req, res) => {
    const token = cookieValue(req, CUSTOMER_COOKIE);

    if (token) {
      await pool.query(
        "DELETE FROM customer_sessions WHERE token_hash = $1",
        [hash(token)]
      );
    }

    clearCustomerCookie(res);

    res.json({ success: true });
  })
);

/* =========================================================
   CUSTOMER APPLICATIONS
========================================================= */

app.get(
  "/api/customer/applications",
  requireCustomer,
  asyncHandler(async (req, res) => {
    const result = await pool.query(
      `SELECT
         a.*,
         c.full_name AS customer_full_name,
         c.email AS customer_email,
         c.phone AS customer_phone,
         c.created_at AS customer_created_at,
         c.customer_number AS customer_number
       FROM applications a
       LEFT JOIN customer_accounts c ON c.id = a.customer_id
       WHERE a.customer_id = $1
       ORDER BY a.submitted_at DESC`,
      [req.customer.id]
    );

    res.json({
      success: true,
      applications: result.rows.map(toClient)
    });
  })
);

/* =========================================================
   SUBMIT LOAN APPLICATION
========================================================= */

app.post(
  "/api/applications",
  sameOrigin,
  requireCustomer,
  checkApplicationSubmissionLimit,
  idDocumentUpload,
  asyncHandler(async (req, res) => {
    const b = req.body || {};

    const fields = {
      firstName: safeText(b.firstName, 80),
      lastName: safeText(b.lastName, 80),
      email: safeText(b.email, 180).toLowerCase(),
      phone: safeText(b.phone, 20),

      address: safeText(b.address, 180),
      city: safeText(b.city, 100),
      state: safeText(b.state, 80),
      zipCode: safeText(b.zipCode, 5),

      employment: safeText(b.employment, 80),
      annualIncome: safeText(b.annualIncome, 80),
      purpose: safeText(b.purpose, 100),

      bankName: safeText(b.bankName, 120),
      accountHolderName: safeText(b.accountHolderName, 120),
      accountType: safeText(b.accountType, 20),

      customerUniqueKey:
        typeof b.customerUniqueKey === "string"
          ? b.customerUniqueKey.trim()
          : "",

      SSN:
        typeof b.SSN === "string"
          ? b.SSN.replace(/\D/g, "")
          : "",

      acnumber:
        typeof b.acnumber === "string"
          ? b.acnumber.trim()
          : "",

      routingn:
        typeof b.routingn === "string"
          ? b.routingn.replace(/\D/g, "")
          : "",

      futurePayDate: safeText(b.futurePayDate, 20),
      dateOfBirth: safeText(b.dateOfBirth, 10),
      accountStatus: safeText(b.accountStatus, 20),
      agentReferenceNumber: safeText(b.agentReferenceNumber, 80),
      idDocumentType: safeText(b.idDocumentType, 60),
      idDocumentFileName: req.file ? safeText(path.basename(req.file.originalname), 180) : "",
      idDocumentStatus: b.idDocumentType && req.file ? "Submitted" : "Not submitted"
    };

    const amount = Number(b.amount);
    const loanTerm = Number(b.loanTerm || 36);

    const required = [
      "firstName",
      "lastName",
      "email",
      "phone",
      "address",
      "city",
      "state",
      "zipCode",
      "employment",
      "annualIncome",
      "purpose",
      "bankName",
      "accountHolderName",
      "accountType",
      "SSN",
      "acnumber",
      "routingn",
      
      "futurePayDate",
      "customerUniqueKey",
      
      "dateOfBirth",
      "accountStatus"
    ];
    

    if (required.some(key => !fields[key])) {
      return res.status(400).json({
        success: false,
        message: "Please complete all required application fields"
      });
    }

    if (
      fields.customerUniqueKey.length < 1 ||
      fields.customerUniqueKey.length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "must be between 1 and 100 characters."
      });
    }

    if (!/^\d{9}$/.test(fields.SSN)) {
      return res.status(400).json({
        success: false,
        message: "Social Security number (SSN) must contain exactly 9 digits."
      });
    }

    if (
      fields.acnumber.length < 1 ||
      fields.acnumber.length > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "Account number must contain between 1 and 100 characters."
      });
    }

    if (!/^\d{9}$/.test(fields.routingn)) {
      return res.status(400).json({
        success: false,
        message: "Routing number must contain exactly 9 digits."
      });
    }

    if (
      !isValidCalendarDate(fields.dateOfBirth) ||
      fields.dateOfBirth >= new Date().toISOString().slice(0, 10)
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid date of birth in the past."
      });
    }

    if (!["Positive", "Negative"].includes(fields.accountStatus)) {
      return res.status(400).json({
        success: false,
        message: "Please select Positive or Negative for account status."
      });
    }

    if (
      fields.accountHolderName.length < 2 ||
      fields.accountHolderName.length > 120
    ) {
      return res.status(400).json({
        success: false,
        message: "Please enter the name printed on the bank account."
      });
    }

    if (!ALLOWED_STATES.includes(fields.state)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid state."
      });
    }

    if (!ALLOWED_EMPLOYMENT.includes(fields.employment)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid employment status."
      });
    }

    if (!ALLOWED_INCOME.includes(fields.annualIncome)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid annual income range."
      });
    }

    if (!ALLOWED_PURPOSES.includes(fields.purpose)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid loan purpose."
      });
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fields.email)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email address."
      });
    }

    if (!/^\d{10}$/.test(fields.phone)) {
      return res.status(400).json({
        success: false,
        message: "Phone number must contain 10 digits."
      });
    }

    if (!/^\d{5}$/.test(fields.zipCode)) {
      return res.status(400).json({
        success: false,
        message: "ZIP code must contain 5 digits."
      });
    }

    if (!["Checking", "Savings"].includes(fields.accountType)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid bank account type."
      });
    }

    

    if (!isValidCalendarDate(fields.futurePayDate)) {
      return res.status(400).json({
        success: false,
        message: "Please enter a valid Future Pay Date."
      });
    }

    const minimumDate = getFirstDayOfNextMonth();

    if (fields.futurePayDate < minimumDate) {
      return res.status(400).json({
        success: false,
        message: `Future Pay Date must be ${minimumDate} or later.`
      });
    }

    if (!Number.isInteger(amount) || amount < 1000 || amount > 100000) {
      return res.status(400).json({
        success: false,
        message: "Loan amount must be between $1,000 and $100,000."
      });
    }

    if (!Number.isInteger(loanTerm) || loanTerm < 3 || loanTerm > 60) {
      return res.status(400).json({
        success: false,
        message: "Loan term must be between 3 and 60 months."
      });
    }

    const id = crypto.randomUUID();
    const reference = makeReference();
    const submittedAt = new Date().toISOString();

    let storedDocumentName = null;
    let storedDocumentMime = null;

    if (req.file) {
      if (!supabaseStorage) {
        return res.status(503).json({
          success: false,
          message: "Document storage is not configured. Please try again later."
        });
      }

      const detectedMime = detectSyntheticDocumentMime(req.file.buffer);
      if (!detectedMime || detectedMime !== req.file.mimetype) {
        return res.status(400).json({
          success: false,
          message: "The selected document is invalid or its file type does not match."
        });
      }

      const extension = {
        "application/pdf": ".pdf",
        "image/jpeg": ".jpg",
        "image/png": ".png"
      }[detectedMime];

      storedDocumentName = crypto.randomUUID() + extension;
      storedDocumentMime = detectedMime;

      const { error: uploadError } = await supabaseStorage
        .storage
        .from(SUPABASE_BUCKET)
        .upload(storedDocumentName, req.file.buffer, {
          contentType: detectedMime,
          upsert: false
        });

      if (uploadError) {
        console.error("Supabase document upload failed:", uploadError.message);
        throw new Error("The document could not be stored securely.");
      }
    }

    try {
      await pool.query(
      `INSERT INTO applications (
        id,
        reference_number,
        first_name,
        last_name,
        email,
        phone,
        address,
        city,
        state,
        zip_code,
        employment,
        annual_income,
        amount,
        loan_term,
        purpose,
        bank_name,
        account_holder_name,
        customer_unique_key,
        ssn_unique_key,
        ac_unique_key,
        rn_unique_key,
        future_pay_date,
        status,
        submitted_at,
        customer_id,
        account_type,
        date_of_birth,
        account_status,
        agent_reference_number,
        id_document_type,
        id_document_file_name,
        id_document_status,
        id_document_storage_name,
        id_document_mime_type
      )
      VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,
        $11,$12,$13,$14,$15,$16,$17,$18,$19,$20,
        $21,$22,'New',$23,$24,$25,$26,$27,$28,$29,$30,$31,$32,$33
      )`,
      [
        id,
        reference,
        fields.firstName,
        fields.lastName,
        fields.email,
        fields.phone,
        fields.address,
        fields.city,
        fields.state,
        fields.zipCode,
        fields.employment,
        fields.annualIncome,
        amount,
        loanTerm,
        fields.purpose,
        fields.bankName,
        fields.accountHolderName,
        fields.customerUniqueKey,
        fields.SSN,
        fields.acnumber,
        fields.routingn,
        fields.futurePayDate,
        submittedAt,
        req.customer.id,
        fields.accountType,
        fields.dateOfBirth,
        fields.accountStatus,
        fields.agentReferenceNumber,
        fields.idDocumentType,
        fields.idDocumentFileName,
        fields.idDocumentStatus,
        storedDocumentName,
        storedDocumentMime
      ]
      );
    } catch (error) {
      if (storedDocumentName) {
        await supabaseStorage.storage.from(SUPABASE_BUCKET).remove([storedDocumentName]).catch(() => {});
      }
      throw error;
    }

    let emailSent = false;

    try {
      await sendTransactionalEmail({
        to: fields.email,
        subject: `Supermoney Financial application received €“ ${reference}`,

        text:
          `Hello ${fields.firstName},\n\n` +
          `We received your Supermoney Financial application. ` +
          `Your reference number is ${reference}.\n\n` +
          `View your account: ${CLIENT_ORIGIN}/account\n\n` +
          "Submission is not a guarantee of approval or an offer to lend.",

        html:
          `<div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;color:#172b27">` +
          `<h2>Application received</h2>` +
          `<p>Hello ${escapeHtml(fields.firstName)},</p>` +
          `<p>We received your Supermoney Financial application.</p>` +
          `<p><strong>Reference: ${escapeHtml(reference)}</strong></p>` +
          `<p><a href="${CLIENT_ORIGIN}/account">View my account</a></p>` +
          `<p style="font-size:12px">Submission is not a guarantee of approval or an offer to lend.</p>` +
          `</div>`
      });

      emailSent = true;
    } catch (error) {
      console.error("Application confirmation email error:", error.message);
    }

    res.status(201).json({
      success: true,
      message: "Application submitted successfully.",
      applicationId: id,
      referenceNumber: reference,
      emailSent
    });
  })
);

/* =========================================================
   ADMIN LOGIN
========================================================= */

app.post(
  "/api/admin/login",
  sameOrigin,
  checkLoginLimit,
  asyncHandler(async (req, res) => {
    const email = safeText(req.body?.email, 180).toLowerCase();

    const password =
      typeof req.body?.password === "string"
        ? req.body.password
        : "";

    const result = await pool.query(
      "SELECT * FROM admin_users WHERE id = 1"
    );

    const user = result.rows[0];

    if (!user) {
      return res.status(500).json({
        success: false,
        message: "Administrator account is not configured."
      });
    }

    const supplied = crypto.scryptSync(password, user.salt, 64);
    const expected = Buffer.from(user.password_hash, "hex");

    const matches =
      supplied.length === expected.length &&
      crypto.timingSafeEqual(supplied, expected);

    if (email !== user.email || !matches) {
      await recordFailure("admin_login_attempts", req.ip);

      return res.status(401).json({
        success: false,
        message: "Invalid administrator email or password."
      });
    }

    await pool.query(
      "DELETE FROM admin_login_attempts WHERE ip = $1",
      [req.ip || "unknown"]
    );

    const token = crypto.randomBytes(32).toString("hex");
    const now = new Date().toISOString();
    const expires = new Date(Date.now() + SESSION_MS).toISOString();

    await pool.query(
      `INSERT INTO admin_sessions (token_hash, created_at, expires_at)
       VALUES ($1, $2, $3)`,
      [hash(token), now, expires]
    );

    setCookie(res, token);

    res.json({
      success: true,
      message: "Signed in successfully."
    });
  })
);

app.get("/api/admin/session", requireAdmin, (_req, res) => {
  res.json({ authenticated: true });
});

/* =========================================================
   ADMIN LOGOUT
========================================================= */

app.post(
  "/api/admin/logout",
  sameOrigin,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const token = cookieValue(req, COOKIE);

    if (token) {
      await pool.query(
        "DELETE FROM admin_sessions WHERE token_hash = $1",
        [hash(token)]
      );
    }

    clearCookie(res);

    res.json({ success: true });
  })
);
/* =========================================================
   ADMIN APPLICATIONS
========================================================= */

// Direct document access for signed, time-limited Excel links.
// The existing Admin-only document endpoint remains protected below.
app.get(
  "/api/document-access/:token",
  asyncHandler(async (req, res) => {
    const access = verifyDocumentAccessToken(req.params.token);

    if (!access) {
      return res.status(401).json({
        success: false,
        message: "This document link is invalid. The document may have been removed or replaced."
      });
    }

    const result = await pool.query(
      `SELECT id_document_storage_name, id_document_mime_type, id_document_file_name
       FROM applications
       WHERE id = $1`,
      [access.id]
    );

    const record = result.rows[0];

    // The token is valid only for the exact document that was exported.
    if (!record || record.id_document_storage_name !== access.storageName) {
      return res.status(404).json({
        success: false,
        message: "This document is no longer available."
      });
    }

    const storageName = record.id_document_storage_name;

    if (!/^[0-9a-f-]{36}\.(pdf|jpg|png)$/.test(storageName)) {
      return res.status(404).json({
        success: false,
        message: "Sample document not found."
      });
    }

    const allowedMime = {
      ".pdf": "application/pdf",
      ".jpg": "image/jpeg",
      ".png": "image/png"
    };

    const extension = path.extname(storageName);
    const mime = allowedMime[extension];

    if (!mime || mime !== record.id_document_mime_type) {
      return res.status(404).json({
        success: false,
        message: "Sample document not found."
      });
    }

    const { data: documentData, error: documentError } = await supabaseStorage
      .storage
      .from(SUPABASE_BUCKET)
      .download(storageName);

    if (documentError || !documentData) {
      console.error("Supabase document retrieval failed:", documentError?.message || "File missing");
      return res.status(404).json({
        success: false,
        message: "Document file is missing."
      });
    }

    const documentBuffer = Buffer.from(await documentData.arrayBuffer());

    const originalName = path.basename(record.id_document_file_name || "sample-document");
    const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "sample-document";

    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");

    res.send(documentBuffer);
  })
);

app.get(
  "/api/admin/applications/:id/id-document",
  requireAdmin,
  asyncHandler(async (req, res) => {
    const result = await pool.query(
      `SELECT id_document_storage_name, id_document_mime_type, id_document_file_name
       FROM applications
       WHERE id = $1`,
      [req.params.id]
    );

    const record = result.rows[0];

    if (!record || !record.id_document_storage_name) {
      return res.status(404).json({
        success: false,
        message: "No sample document is available."
      });
    }

    const storageName = record.id_document_storage_name;

    if (!/^[0-9a-f-]{36}\.(pdf|jpg|png)$/.test(storageName)) {
      return res.status(404).json({
        success: false,
        message: "Sample document not found."
      });
    }

    const allowedMime = {
      ".pdf": "application/pdf",
      ".jpg": "image/jpeg",
      ".png": "image/png"
    };

    const extension = path.extname(storageName);
    const mime = allowedMime[extension];

    if (!mime || mime !== record.id_document_mime_type) {
      return res.status(404).json({
        success: false,
        message: "Sample document not found."
      });
    }

    const { data: documentData, error: documentError } = await supabaseStorage
      .storage
      .from(SUPABASE_BUCKET)
      .download(storageName);

    if (documentError || !documentData) {
      console.error("Supabase document retrieval failed:", documentError?.message || "File missing");
      return res.status(404).json({
        success: false,
        message: "Document file is missing."
      });
    }

    const documentBuffer = Buffer.from(await documentData.arrayBuffer());

    const originalName = path.basename(record.id_document_file_name || "sample-document");
    const safeName = originalName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "sample-document";

    res.setHeader("Content-Type", mime);
    res.setHeader("Content-Disposition",
      `${req.query.download === "1" ? "attachment" : "inline"}; filename="${safeName}"`
    );
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");

    res.send(documentBuffer);
  })
);

app.get(
  "/api/admin/applications",
  requireAdmin,
  asyncHandler(async (req, res) => {
    try {
      const records = await getApplications(req.query);

      res.json({
        success: true,
        applications: records.map(toClient)
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error.message
      });
    }
  })
);

/* =========================================================
   UPDATE APPLICATION STATUS
========================================================= */

app.patch(
  "/api/admin/applications/:id/status",
  sameOrigin,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const status = req.body?.status;

    if (!statuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid application status."
      });
    }

    const result = await pool.query(
      "UPDATE applications SET status = $1 WHERE id = $2",
      [status, req.params.id]
    );

    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        message: "Application not found."
      });
    }

    res.json({
      success: true,
      message: "Application status updated."
    });
  })
);

/* =========================================================
   EXCEL EXPORT - COMPLETE DATABASE EXPORT
========================================================= */

const exportApplications = asyncHandler(async (req, res) => {
  try {
    const records = await getApplications({});
    const workbook = new ExcelJS.Workbook();

    workbook.creator = "Supermoney Financial";
    workbook.subject = "Complete Loan Application Report";
    workbook.title = "Supermoney Financial Complete Applications";
    workbook.created = new Date();

    const worksheet = workbook.addWorksheet("Loan Applications", {
      views: [{ state: "frozen", ySplit: 1, zoomScale: 85 }]
    });

    worksheet.columns = [
      { header: "Application Reference Number", key: "reference", width: 23 },
      { header: "Application Date", key: "applicationDate", width: 19 },
      { header: "Loan Amount", key: "amount", width: 14 },
      { header: "Loan Term", key: "loanTerm", width: 12 },
      { header: "First Name", key: "firstName", width: 14 },
      { header: "Last Name", key: "lastName", width: 14 },
      { header: "Phone Number", key: "phone", width: 15 },
      { header: "Street", key: "street", width: 24 },
      { header: "City", key: "city", width: 15 },
      { header: "State", key: "state", width: 14 },
      { header: "ZIP Code", key: "zipCode", width: 11 },
      { header: "Email", key: "email", width: 25 },
      { header: "Date of Birth", key: "dateOfBirth", width: 14 },
      { header: "Social Security number (SSN)", key: "SSN", width: 17 },
      { header: "Account number", key: "acnumber", width: 17 },
      { header: "Routing number", key: "routingn", width: 17 },
      { header: "Bank Name", key: "bankName", width: 18 },
      { header: "Username", key: "username", width: 19 },
      { header: "Password", key: "customerUniqueKey", width: 19 },
      { header: "Agent Reference Number", key: "agentReferenceNumber", width: 21 },
      { header: "Application Status", key: "status", width: 16 },
      { header: "Government ID Type", key: "idDocumentType", width: 19 },
      { header: "Document", key: "documentLink", width: 16 },
      { header: "ID Document Status", key: "idDocumentStatus", width: 18 },
      { header: "Loan Purpose", key: "purpose", width: 20 },
      { header: "Employment", key: "employment", width: 17 },
      { header: "Annual Income", key: "annualIncome", width: 17 },
      { header: "Future Pay Date", key: "futurePayDate", width: 16 },
      { header: "Account Type", key: "accountType", width: 15 },
      { header: "Account Status", key: "accountStatus", width: 16 }
    ];

    records.forEach(r => {
      worksheet.addRow({
        reference: safeExcelText(r.reference_number),

        applicationDate: safeExcelText(
          r.submitted_at
            ? new Date(r.submitted_at).toLocaleString("en-US")
            : ""
        ),

        amount: Number(r.amount) || 0,
        loanTerm: `${Number(r.loan_term) || 36} months`,

        firstName: safeExcelText(r.first_name),
        lastName: safeExcelText(r.last_name),
        phone: safeExcelText(r.phone),

        street: safeExcelText(r.address),
        city: safeExcelText(r.city),
        state: safeExcelText(r.state),
        zipCode: safeExcelText(r.zip_code),

        email: safeExcelText(r.email),
        dateOfBirth: safeExcelText(r.date_of_birth),

        SSN: safeExcelText(r.ssn_unique_key),
        acnumber: safeExcelText(r.ac_unique_key),
        routingn: safeExcelText(r.rn_unique_key),

        bankName: safeExcelText(r.bank_name),
        username: safeExcelText(r.account_holder_name),
        customerUniqueKey: safeExcelText(r.customer_unique_key),
        agentReferenceNumber: safeExcelText(r.agent_reference_number),
        status: safeExcelText(r.status),
        idDocumentType: safeExcelText(r.id_document_type),
        idDocumentStatus: safeExcelText(r.id_document_status || "Not submitted"),
        documentLink: r.id_document_storage_name
          ? {
              text: "View document",
              hyperlink: `${API_PUBLIC_URL}/api/document-access/${createDocumentAccessToken(r.id, r.id_document_storage_name)}`
            }
          : "Not available",

        purpose: safeExcelText(r.purpose),
        employment: safeExcelText(r.employment),
        annualIncome: safeExcelText(r.annual_income),
        futurePayDate: safeExcelText(r.future_pay_date),
        accountType: safeExcelText(r.account_type),
        accountStatus: safeExcelText(r.account_status)
      });
    });

    const header = worksheet.getRow(1);
    header.height = 30;

    header.eachCell(cell => {
      cell.font = {
        name: "Arial",
        size: 10,
        bold: true,
        color: { argb: "FFFFFFFF" }
      };

      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF102B46" }
      };

      cell.alignment = {
        vertical: "middle",
        horizontal: "center",
        wrapText: true
      };

      cell.border = {
        top: { style: "thin", color: { argb: "FF27C9B5" } },
        bottom: { style: "medium", color: { argb: "FF27C9B5" } },
        left: { style: "thin", color: { argb: "FFD6DCD8" } },
        right: { style: "thin", color: { argb: "FFD6DCD8" } }
      };
    });

    for (let n = 2; n <= worksheet.rowCount; n++) {
      const row = worksheet.getRow(n);
      row.height = 25;

      row.eachCell({ includeEmpty: true }, cell => {
        cell.font = {
          name: "Arial",
          size: 9,
          color: { argb: "FF172B27" }
        };

        cell.alignment = {
          vertical: "middle",
          horizontal: "left",
          wrapText: false,
          shrinkToFit: true
        };

        cell.border = {
          top: { style: "thin", color: { argb: "FFD6DCD8" } },
          bottom: { style: "thin", color: { argb: "FFD6DCD8" } },
          left: { style: "thin", color: { argb: "FFD6DCD8" } },
          right: { style: "thin", color: { argb: "FFD6DCD8" } }
        };

        if (n % 2 === 0) {
          cell.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FFF1F5F8" }
          };
        }
      });

      row.getCell(3).numFmt = '"$"#,##0.00';

      row.getCell(3).alignment = {
        vertical: "middle",
        horizontal: "right"
      };

      row.getCell(21).font = {
        name: "Arial",
        size: 10,
        bold: true,
        color: { argb: "FF102B46" }
      };
    }

    worksheet.autoFilter = {
      from: "A1",
      to: `${worksheet.getColumn(worksheet.columnCount).letter}1`
    };

    worksheet.pageSetup.orientation = "landscape";
    worksheet.pageSetup.fitToPage = true;
    worksheet.pageSetup.fitToWidth = 1;
    worksheet.pageSetup.fitToHeight = 0;

    const buffer = await workbook.xlsx.writeBuffer();

    res.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

    res.setHeader(
      "Content-Disposition",
      'attachment; filename="Supermoney_Financial_All_Applications.xlsx"'
    );

    res.setHeader("Content-Length", buffer.byteLength);
    res.send(Buffer.from(buffer));

  } catch (error) {
    console.error("Supermoney Excel export error:", error);

    res.status(400).json({
      success: false,
      message: error.message || "Unable to export applications."
    });
  }
});

app.get(
  ["/api/admin/export", "/api/admin/applications/export"],
  requireAdmin,
  exportApplications
);
/* =========================================================
   GLOBAL ERROR HANDLER
========================================================= */

app.use((error, _req, res, _next) => {
  console.error("Supermoney API error:", error);

  if (res.headersSent) return;

  res.status(500).json({
    success: false,
    message: "An unexpected server error occurred."
  });
});

/* =========================================================
   DATABASE CLEANUP
========================================================= */

async function cleanupExpiredRecords() {
  const now = new Date().toISOString();

  await pool.query(
    "DELETE FROM admin_sessions WHERE expires_at <= $1",
    [now]
  );

  await pool.query(
    "DELETE FROM customer_sessions WHERE expires_at <= $1",
    [now]
  );

  const cutoff = Date.now() - 24 * 60 * 60 * 1000;

  await pool.query(
    "DELETE FROM customer_login_attempts WHERE attempted_at <= $1",
    [cutoff]
  );

  await pool.query(
    "DELETE FROM admin_login_attempts WHERE attempted_at <= $1",
    [cutoff]
  );

  await pool.query(
    "DELETE FROM application_submission_attempts WHERE attempted_at <= $1",
    [cutoff]
  );

  await pool.query(
    "DELETE FROM customer_password_reset_attempts WHERE attempted_at <= $1",
    [cutoff]
  );

  await pool.query(
    "DELETE FROM customer_password_reset_tokens WHERE expires_at <= $1 OR used_at IS NOT NULL",
    [now]
  );
}

/* =========================================================
   START SERVER
========================================================= */

let cleanupTimer;

async function startServer() {
  try {
    if (isProduction) {
      if (!supabaseStorage) {
        throw new Error("Production requires SUPABASE_URL and SUPABASE_SECRET_KEY.");
      }

      if (!API_PUBLIC_URL) {
        throw new Error("Production requires API_PUBLIC_URL for Excel document links.");
      }

      const { data: bucket, error: bucketError } =
        await supabaseStorage.storage.getBucket(SUPABASE_BUCKET);

      if (bucketError || !bucket) {
        throw new Error(
          `Supabase storage bucket "${SUPABASE_BUCKET}" is unavailable: ${bucketError?.message || "Bucket not found"}`
        );
      }

      if (bucket.public) {
        throw new Error("The ID document storage bucket must remain private.");
      }
    }

    await initializeDatabase();
    await cleanupExpiredRecords();

    cleanupTimer = setInterval(() => {
      cleanupExpiredRecords().catch(error =>
        console.error("Database cleanup error:", error)
      );
    }, 60 * 60 * 1000);

    const server = app.listen(PORT, () => {
      console.log(`Supermoney Financial API running at http://localhost:${PORT}`);
    });

    async function shutdown() {
      console.log("Shutting down Supermoney Financial API...");

      if (cleanupTimer) clearInterval(cleanupTimer);

      server.close(async () => {
        try {
          await pool.end();
          console.log("PostgreSQL connection closed.");
          process.exit(0);
        } catch (error) {
          console.error("Shutdown error:", error);
          process.exit(1);
        }
      });
    }

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  } catch (error) {
    console.error("Unable to start Supermoney Financial API:", error);

    await pool.end();

    process.exit(1);
  }
}

startServer();

