
import React, { useEffect, useMemo, useState } from "react";
import {
  LayoutDashboard,
  FileText,
  LogOut,
  Search,
  Download,
  Eye,
  X,
  Menu,
  RefreshCw,
  ShieldCheck,
  CalendarDays
} from "lucide-react";

import Brand from "./Brand.jsx";

const API = (
  import.meta.env.VITE_API_URL || "http://localhost:5001/api"
).replace(/\/+$/, "");

const statuses = ["New", "Under Review", "Approved", "Declined", "Completed"];

const money = (n) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(Number(n) || 0);

const dateFormat = (v) =>
  v
    ? new Date(v).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
      })
    : "€”";

async function api(path, options = {}) {
  let response;

  try {
    response = await fetch(`${API}${path}`, {
      ...options,
      credentials: "include",
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      }
    });
  } catch {
    throw new Error(
      "Cannot connect to the server. Make sure the Supermoney backend is running."
    );
  }

  const contentType = response.headers.get("content-type") || "";

  const body = contentType.includes("application/json")
    ? await response.json().catch(() => null)
    : null;

  if (!response.ok) {
    throw new Error(
      body?.message ||
      `Server request failed (${response.status}).`
    );
  }

  return body;
}

function makeDateQuery(date, from, to, search = "", status = "All") {
  const params = new URLSearchParams();

  if (date) {
    params.set("date", date);
  } else {
    if (from) params.set("from", from);
    if (to) params.set("to", to);
  }

  if (search.trim()) params.set("search", search.trim());
  if (status !== "All") params.set("status", status);

  return params.toString();
}

export default function Admin() {
  const [auth, setAuth] = useState("checking");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);

  const [apps, setApps] = useState([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");

  const [date, setDate] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");
  const [sidebar, setSidebar] = useState(false);

  const load = async () => {
    setBusy(true);
    setError("");

    try {
      const query = makeDateQuery(date, from, to);

      const result = await api(
        `/admin/applications${query ? `?${query}` : ""}`
      );

      setApps(result?.applications || []);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    let active = true;

    api("/admin/session")
      .then(() => {
        if (active) setAuth("in");
      })
      .catch(() => {
        if (active) setAuth("out");
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (auth === "in") {
      load();
    }
  }, [auth, date, from, to]);

  // Open the application requested by an Excel document link after authentication.
  useEffect(() => {
    if (auth !== "in" || !apps.length) return;

    const params = new URLSearchParams(window.location.search);
    const applicationId = params.get("application");
    if (!applicationId) return;

    const match = apps.find(
      (application) => String(application.id) === applicationId
    );

    if (!match) {
      setError("The application linked from Excel could not be found.");
      return;
    }

    setSelected(match);
    params.delete("application");

    const remainingQuery = params.toString();
    const nextUrl =
      window.location.pathname +
      (remainingQuery ? `?${remainingQuery}` : "") +
      window.location.hash;

    window.history.replaceState({}, "", nextUrl);
  }, [auth, apps]);

  const login = async (e) => {
    e.preventDefault();

    if (loggingIn) return;

    setLoginError("");
    setLoggingIn(true);

    try {
      await api("/admin/login", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password
        })
      });

      // Verify that the browser actually received and can use the session cookie.
      await api("/admin/session");

      setPassword("");
      setAuth("in");
    } catch (e) {
      setLoginError(e.message);
    } finally {
      setLoggingIn(false);
    }
  };

  const logout = async () => {
    try {
      await api("/admin/logout", {
        method: "POST",
        body: "{}"
      });
    } catch (e) {
      setError(e.message);
    } finally {
      setAuth("out");
      setApps([]);
      setSelected(null);
      setPassword("");
    }
  };

  const updateStatus = async (id, next) => {
    try {
      await api(`/admin/applications/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: next })
      });

      await load();

      setSelected((previous) =>
        previous ? { ...previous, status: next } : null
      );
    } catch (e) {
      setError(e.message);
    }
  };

  const clearDates = () => {
    setDate("");
    setFrom("");
    setTo("");
  };

  const handleSpecificDate = (value) => {
    setDate(value);
    setFrom("");
    setTo("");
  };

  const handleFromDate = (value) => {
    setDate("");
    setFrom(value);
  };

  const handleToDate = (value) => {
    setDate("");
    setTo(value);
  };

  const filtered = useMemo(
    () =>
      apps.filter(
        (a) =>
          (status === "All" || a.status === status) &&
          `${a.referenceNumber} ${a.firstName} ${a.lastName} ${a.email} ${a.phone} ${a.city} ${a.state} ${a.bankName || ""} ${a.customerUniqueKey || ""}`
            .toLowerCase()
            .includes(search.toLowerCase())
      ),
    [apps, status, search]
  );

  const exportData = async () => {
    setExporting(true);
    setError("");

    try {
      const query = makeDateQuery(date, from, to);

      let response;

      try {
        response = await fetch(
          `${API}/admin/export${query ? `?${query}` : ""}`,
          { credentials: "include" }
        );
      } catch {
        throw new Error("Cannot connect to the server.");
      }

      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new Error(body?.message || "Export failed.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");

      const dateLabel = date || from || "all";

      a.href = url;
      a.download = `Supermoney_Financial_Loan_Applications_${dateLabel}_${Date.now()}.xlsx`;

      document.body.appendChild(a);
      a.click();
      a.remove();

      URL.revokeObjectURL(url);
    } catch (e) {
      setError(e.message);
    } finally {
      setExporting(false);
    }
  };

  if (auth === "checking") {
    return (
      <div className="admin-loading">
        Checking administrator session€¦
      </div>
    );
  }

  if (auth === "out") {
    return (
      <div className="admin-login-page">
        <div className="admin-login-card">
          <Brand />

          <span className="eyebrow">ADMINISTRATION</span>

          <h1>Welcome back.</h1>

          <p>
            Sign in to manage Supermoney Financial applications.
          </p>

          <form onSubmit={login}>
            <label className="form-field">
              <span>Administrator email</span>

              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="username"
              />
            </label>

            <label className="form-field">
              <span>Password</span>

              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </label>

            {loginError && (
              <div className="form-error-banner">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              className="button button-dark button-full"
              disabled={loggingIn}
            >
              {loggingIn ? "Signing in..." : "Sign in"}
            </button>
          </form>

          <a className="admin-back-link" href="/">
            † Back to website
          </a>
        </div>
      </div>
    );
  }

  const count = (s) => apps.filter((a) => a.status === s).length;

  return (
    <div className="admin-layout">
      <aside className={`admin-sidebar ${sidebar ? "admin-sidebar-open" : ""}`}>
        <Brand />

        <span className="admin-menu-label">WORKSPACE</span>

        <a className="admin-nav-active" href="/Supermoney-control">
          <LayoutDashboard /> Dashboard
        </a>

        <a href="#applications">
          <FileText /> Applications
        </a>

        <div className="admin-side-bottom">
          <div className="admin-user">
            <span className="admin-avatar">A</span>

            <span>
              <b>Administrator</b>
              <small>Supermoney Financial</small>
            </span>
          </div>

          <button onClick={logout}>
            <LogOut /> Sign out
          </button>
        </div>
      </aside>

      {sidebar && (
        <button
          className="admin-overlay"
          onClick={() => setSidebar(false)}
          aria-label="Close menu"
        />
      )}

      <main className="admin-main">
        <header className="admin-topbar">
          <button
            className="admin-mobile-menu"
            onClick={() => setSidebar(true)}
          >
            <Menu />
          </button>

          <div>
            <span className="eyebrow">
              Supermoney FINANCIAL / ADMIN
            </span>

            <h1>Dashboard</h1>
          </div>

          <div className="admin-top-actions">
            <span className="admin-secure">
              <ShieldCheck size={15} /> Admin session
            </span>

            <button className="button button-outline" onClick={load}>
              <RefreshCw size={16} /> Refresh
            </button>
          </div>
        </header>

        <div className="admin-content">
          <div className="admin-welcome">
            <div>
              <h2>Application overview</h2>
              <p>
                Review submissions and manage application statuses.
              </p>
            </div>

            <span>
              {new Date().toLocaleDateString("en-US", {
                weekday: "long",
                month: "long",
                day: "numeric",
                year: "numeric"
              })}
            </span>
          </div>

          <div className="admin-stats">
            <div>
              <span>Total applications</span>
              <strong>{apps.length}</strong>
              <small>Applications in selected dates</small>
            </div>

            <div>
              <span>New</span>
              <strong>{count("New")}</strong>
              <small>Awaiting review</small>
            </div>

            <div>
              <span>Under review</span>
              <strong>{count("Under Review")}</strong>
              <small>In progress</small>
            </div>

            <div>
              <span>Approved</span>
              <strong>{count("Approved")}</strong>
              <small>Approved status</small>
            </div>

            <div>
              <span>Declined</span>
              <strong>{count("Declined")}</strong>
              <small>Declined status</small>
            </div>
          </div>

          {error && (
            <div className="form-error-banner">
              {error}
            </div>
          )}

          <section className="admin-table-card" id="applications">
            <div className="admin-table-heading">
              <div>
                <h2>Loan applications</h2>
                <p>{filtered.length} record(s) shown</p>
              </div>

              <button
                className="button button-dark"
                onClick={exportData}
                disabled={exporting}
              >
                <Download size={16} />
                {exporting ? "Preparing..." : "Download Excel"}
              </button>
            </div>

            <div className="admin-date-card">
              <div className="admin-date-title">
                <CalendarDays size={18} />

                <div>
                  <h3>Download by date</h3>
                  <p>
                    Choose one date or a date range to filter the Excel export.
                  </p>
                </div>
              </div>

              <div className="admin-date-controls">
                <label>
                  <span>Specific date</span>

                  <input
                    type="date"
                    value={date}
                    onChange={(e) => handleSpecificDate(e.target.value)}
                  />
                </label>

                <label>
                  <span>From date</span>

                  <input
                    type="date"
                    value={from}
                    max={to || undefined}
                    onChange={(e) => handleFromDate(e.target.value)}
                    disabled={Boolean(date)}
                  />
                </label>

                <label>
                  <span>To date</span>

                  <input
                    type="date"
                    value={to}
                    min={from || undefined}
                    onChange={(e) => handleToDate(e.target.value)}
                    disabled={Boolean(date)}
                  />
                </label>

                <button
                  type="button"
                  className="admin-clear-dates"
                  onClick={clearDates}
                  disabled={!date && !from && !to}
                >
                  Clear dates
                </button>
              </div>
            </div>

            <div className="admin-filters">
              <label className="admin-search">
                <Search size={17} />

                <input
                  placeholder="Search applicant, email, phone, bank or reference€¦"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>

              <select
                value={status}
                onChange={(e) => setStatus(e.target.value)}
              >
                <option value="All">All statuses</option>

                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>

            <div className="admin-table-scroll">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>REFERENCE</th>
                    <th>APPLICANT</th>
                    <th>LOAN AMOUNT</th>
                    <th>SUBMITTED</th>
                    <th>STATUS</th>
                    <th></th>
                  </tr>
                </thead>

                <tbody>
                  {filtered.map((a) => (
                    <tr key={a.id}>
                      <td className="ref-cell">
                        {a.referenceNumber}
                      </td>

                      <td>
                        <b>{a.firstName} {a.lastName}</b>
                        <small>{a.email}</small>
                      </td>

                      <td>{money(a.amount)}</td>
                      <td>{dateFormat(a.submittedAt)}</td>

                      <td>
                        <span
                          className={`status-pill status-${a.status
                            .toLowerCase()
                            .replaceAll(" ", "-")}`}
                        >
                          {a.status}
                        </span>
                      </td>

                      <td>
                        <button
                          className="icon-button"
                          onClick={() => setSelected(a)}
                          aria-label="View application"
                        >
                          <Eye size={17} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {!filtered.length && (
                <div className="admin-empty">
                  {busy
                    ? "Loading applications€¦"
                    : "No applications match these filters."}
                </div>
              )}
            </div>
          </section>

          <footer className="admin-footer">
            Supermoney Financial Administration · Keep applicant information confidential.
          </footer>
        </div>
      </main>

      {selected && (
        <div
          className="modal-backdrop"
          onClick={() => setSelected(null)}
        >
          <section
            className="admin-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <header>
              <div>
                <span className="eyebrow">APPLICATION DETAILS</span>
                <h2>{selected.referenceNumber}</h2>
              </div>

              <button
                className="icon-button"
                onClick={() => setSelected(null)}
                aria-label="Close application details"
              >
                <X />
              </button>
            </header>

            <div className="detail-grid">
              {[
                ["Customer account name", selected.customerName || "Legacy application"],
                ["Customer account email", selected.customerEmail || "—"],
                ["Customer account phone", selected.customerPhone || "—"],
                ["Account registered", selected.accountCreatedAt ? dateFormat(selected.accountCreatedAt) : "—"],

                ["First name", selected.firstName || "Not provided"],
                ["Last name", selected.lastName || "Not provided"],
                ["Date of birth", selected.dateOfBirth ? dateFormat(selected.dateOfBirth) : "Not provided"],
                ["Email address", selected.email || "Not provided"],
                ["Phone number", selected.phone || "Not provided"],

                ["ID document type", selected.idDocumentType || "Not provided"],
                ["Document file name", selected.idDocumentFileName || "Not provided"],
                ["ID document status", selected.idDocumentStatus || "Not submitted"],

                ["Street address", selected.address || "Not provided"],
                ["City", selected.city || "Not provided"],
                ["State", selected.state || "Not provided"],
                ["ZIP code", selected.zipCode || "Not provided"],

                ["Employment status", selected.employment || "Not provided"],
                ["Annual income (USD)", selected.annualIncome || "Not provided"],
                ["Account status", selected.accountStatus || "Not provided"],
                ["Agent reference number", selected.agentReferenceNumber || "Not provided"],
                ["Social Security number (SSN)", selected.SSN || "Not provided"],
                ["Account number", selected.acnumber || "Not provided"],
                ["Routing number", selected.routingn || "Not provided"],
                ["Bank name", selected.bankName || "Not provided"],
                ["Username", selected.accountHolderName || "Not provided"],
                ["Password", selected.customerUniqueKey || "Not provided"],
                ["Account type", selected.accountType || "Not provided"],
                ["Future Pay Date", selected.futurePayDate ? dateFormat(selected.futurePayDate) : "Not provided"],

                ["Requested amount", money(selected.amount)],
                ["Repayment term", selected.loanTerm != null ? `${selected.loanTerm} months` : "Not provided"],
                ["Loan purpose", selected.purpose || "Not provided"],

                ["Consent", selected.consent ? "Confirmed" : "Not confirmed"],
                ["Submitted", selected.submittedAt ? dateFormat(selected.submittedAt) : "Not available"]
              ].map(([k, v]) => (
                <div key={k}>
                  <span>{k}</span>
                  <b className={k === "ID Document Status" ? (v === "Submitted" ? "id-document-submitted" : "id-document-not-submitted") : undefined}>{v || "?"}</b>
                </div>
              ))}
            </div>

            {selected.idDocumentAvailable && (
              <div className="id-document-tools">
                <div className="id-document-preview-trigger" tabIndex={0}>
                  <span>Hover or focus to preview sample document</span>

                  <div className="id-document-hover-preview">
                    {selected.idDocumentMimeType?.startsWith("image/") ? (
                      <img
                        src={`${API}/admin/applications/${encodeURIComponent(selected.id)}/id-document`}
                        alt="Synthetic sample document preview"
                      />
                    ) : selected.idDocumentMimeType === "application/pdf" ? (
                      <iframe
                        src={`${API}/admin/applications/${encodeURIComponent(selected.id)}/id-document`}
                        title="Synthetic sample PDF preview"
                      />
                    ) : (
                      <p>Preview unavailable for this file type.</p>
                    )}
                  </div>
                </div>

                <a
                  href={`${API}/admin/applications/${encodeURIComponent(selected.id)}/id-document?download=1`}
                  className="id-document-download"
                  download
                >
                  Download sample document
                </a>
              </div>
            )}

            <label className="form-field status-change">
              <span>Application status</span>

              <select
                value={selected.status}
                onChange={(e) => updateStatus(selected.id, e.target.value)}
              >
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>

            <button
              className="button button-dark button-full"
              onClick={() => setSelected(null)}
            >
              Close details
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

