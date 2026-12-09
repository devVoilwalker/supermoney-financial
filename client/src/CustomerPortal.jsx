
import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  LockKeyhole,
  LogOut,
  FileText,
  UserRound,
  ShieldCheck,
  Eye,
  EyeOff,
  Mail,
  Phone,
  ArrowLeft
} from "lucide-react";
import Brand from "./Brand.jsx";

const API = import.meta.env.VITE_API_URL || "http://localhost:5001/api";

async function request(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    credentials: "include",
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });

  const body = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(body.message || "Request failed.");
  }

  return body;
}

function nextPath() {
  const next = new URLSearchParams(window.location.search).get("next");

  return next && next.startsWith("/") && !next.startsWith("//")
    ? next
    : "/account";
}

function money(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(Number(value) || 0);
}

function date(value) {
  return value
    ? new Date(value).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric"
      })
    : "—";
}

export function CustomerAuth() {
  const route = window.location.pathname;
  const isSignup = route === "/signup";
  const isLogin = !isSignup;

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isLogin) {
      request("/customer/session")
        .then(() => {
          window.location.replace(nextPath());
        })
        .catch(() => {});
    }
  }, []);

  const submit = async (event) => {
    event.preventDefault();

    setError("");

    if (isSignup && password !== confirmPassword) {
      setError("Your passwords do not match.");
      return;
    }

    if (isSignup && password.length < 12) {
      setError("Your password must contain at least 12 characters.");
      return;
    }

    setLoading(true);

    try {
      await request(
        isSignup ? "/customer/signup" : "/customer/login",
        {
          method: "POST",
          body: JSON.stringify(
            isSignup
              ? {
                  fullName: fullName.trim(),
                  email: email.trim(),
                  phone,
                  password
                }
              : {
                  email: email.trim(),
                  password
                }
          )
        }
      );

      window.location.replace(nextPath());
        } catch (err) {
          if (!isSignup) {
            setError(
              "We couldn't sign you in. Please check your email and password, or create an account if you haven't registered yet."
            );
          } else {
            setError(err.message);
          }
        } finally {
      setLoading(false);
    }
  };

  const title = isSignup
    ? "Create your account"
    : "Welcome back";

  const description = isSignup
    ? "Create an Supermoney Financial account to manage your personal loan application."
    : "Sign in to your account to continue where you left off.";

  const loginUrl = `/login?next=${encodeURIComponent(nextPath())}`;
  const signupUrl = `/signup?next=${encodeURIComponent(nextPath())}`;

  return (
    <div className="customer-auth-page">
      <header className="customer-auth-header">
        <Brand />

        <a href="/" className="customer-back-link">
          <ArrowLeft size={16} />
          Back to website
        </a>
      </header>

      <main className="customer-auth-main">
        <section className="customer-auth-card">

          <div className="customer-auth-icon">
            {isSignup ? (
              <UserRound size={25} />
            ) : (
              <ShieldCheck size={25} />
            )}
          </div>

          <span className="eyebrow">
            Supermoney FINANCIAL CUSTOMER ACCOUNT
          </span>

          <h1>{title}</h1>

          <p>{description}</p>

          <div className="customer-auth-tabs">
            <a
              href={loginUrl}
              className={isLogin ? "active" : ""}
            >
              Log In
            </a>

            <a
              href={signupUrl}
              className={isSignup ? "active" : ""}
            >
              Sign Up
            </a>
          </div>

          <form onSubmit={submit}>

            {isSignup && (
              <>
                <label className="form-field">
                  <span>Full name</span>

                  <div className="customer-input-wrap">
                    <UserRound size={17} />

                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      autoComplete="name"
                      required
                      maxLength={120}
                      placeholder="Enter your full name"
                    />
                  </div>
                </label>

                <label className="form-field">
                  <span>Phone number</span>

                  <div className="customer-input-wrap">
                    <Phone size={17} />

                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) =>
                        setPhone(
                          e.target.value.replace(/\D/g, "").slice(0, 10)
                        )
                      }
                      autoComplete="tel"
                      inputMode="numeric"
                      required
                      minLength={10}
                      maxLength={10}
                      placeholder="10-digit US phone number"
                    />
                  </div>
                </label>
              </>
            )}

            <label className="form-field">
              <span>Email address</span>

              <div className="customer-input-wrap">
                <Mail size={17} />

                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                  maxLength={180}
                  placeholder="you@example.com"
                />
              </div>
            </label>

            <label className="form-field">
              <span>Password</span>

              <div className="customer-input-wrap">
                <LockKeyhole size={17} />

                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={isSignup ? "new-password" : "current-password"}
                  required
                  minLength={isSignup ? 12 : 1}
                  maxLength={128}
                  placeholder={
                    isSignup
                      ? "At least 12 characters"
                      : "Enter your password"
                  }
                />

                <button
                  type="button"
                  className="customer-password-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>
            </label>

            {isSignup && (
              <label className="form-field">
                <span>Confirm password</span>

                <div className="customer-input-wrap">
                  <LockKeyhole size={17} />

                  <input
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                    onChange={(e) =>
                      setConfirmPassword(e.target.value)
                    }
                    autoComplete="new-password"
                    required
                    minLength={12}
                    maxLength={128}
                    placeholder="Enter your password again"
                  />

                  <button
                    type="button"
                    className="customer-password-toggle"
                    onClick={() =>
                      setShowConfirmPassword(!showConfirmPassword)
                    }
                    aria-label={
                      showConfirmPassword
                        ? "Hide confirm password"
                        : "Show confirm password"
                    }
                  >
                    {showConfirmPassword ? (
                      <EyeOff size={18} />
                    ) : (
                      <Eye size={18} />
                    )}
                  </button>
                </div>
              </label>
            )}

            {error && (
              <div className="form-error-banner" role="alert">
                {error}
              </div>
            )}

            <button
              type="submit"
              className="button button-dark button-full customer-auth-submit"
              disabled={loading}
            >
              {loading
                ? "Please wait..."
                : isSignup
                ? "Create My Account"
                : "Log In To My Account"}

              {!loading && <ArrowRight size={17} />}
            </button>
          </form>

          <div className="customer-auth-switch">
            {isSignup ? (
              <>
                Already have an account?{" "}
                <a href={loginUrl}>Log In</a>
              </>
            ) : (
              <>
                Need an Supermoney Financial account?{" "}
                <a href={signupUrl}>Create an account</a>
              </>
            )}
          </div>

          {isSignup && (
            <small className="customer-password-note">
              Use at least 12 characters. Your password is securely hashed
              and is never included in Excel exports.
            </small>
          )}

        </section>

        <div className="customer-auth-trust">
          <ShieldCheck size={17} />

          <span>
            Your account is protected by secure session authentication.
          </span>
        </div>

        <div className="customer-auth-footer">
          © {new Date().getFullYear()} Supermoney Financial. All rights reserved.
        </div>
      </main>
    </div>
  );
}

export function CustomerAccount() {
  const [customer, setCustomer] = useState(null);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      request("/customer/session"),
      request("/customer/applications")
    ])
      .then(([session, result]) => {
        setCustomer(session.customer);
        setApplications(result.applications || []);
      })
      .catch(() => {
        window.location.replace("/login?next=%2Faccount");
      })
      .finally(() => setLoading(false));
  }, []);

  const logout = async () => {
    try {
      await request("/customer/logout", {
        method: "POST",
        body: "{}"
      });
    } finally {
      window.location.replace("/");
    }
  };

  if (loading) {
    return <div className="admin-loading">Loading your account…</div>;
  }

  if (!customer) return null;

  return (
    <div className="customer-account-page">
      <header className="customer-account-header">
        <Brand />

        <div className="customer-account-header-actions">
          <a href="/">Home</a>

          <button
            className="button button-outline"
            onClick={logout}
          >
            <LogOut size={16} />
            Sign out
          </button>
        </div>
      </header>

      <main className="customer-account-main">

        <div className="customer-account-welcome">
          <div>
            <span className="eyebrow">MY Supermoney FINANCIAL ACCOUNT</span>

            <h1>
              Hello, {customer.fullName.split(" ")[0]}.
            </h1>

            <p>
              Manage your account and keep track of your loan applications.
            </p>
          </div>

          <a className="button button-dark" href="/apply">
            Start an application <ArrowRight size={17} />
          </a>
        </div>

        <section className="customer-profile-card">
          <div className="customer-section-heading">
            <UserRound size={19} />
            <h2>Account information</h2>
          </div>

          <div className="customer-profile-grid">
            <div>
              <span>Full name</span>
              <b>{customer.fullName}</b>
            </div>

            <div>
              <span>Email address</span>
              <b>{customer.email}</b>
            </div>

            <div>
              <span>Phone number</span>
              <b>{customer.phone}</b>
            </div>

            <div>
              <span>Member since</span>
              <b>{date(customer.createdAt)}</b>
            </div>
          </div>
        </section>

        <section className="customer-applications-card">
          <div className="customer-section-heading">
            <FileText size={19} />

            <div>
              <h2>Your applications</h2>
              <p>{applications.length} application(s)</p>
            </div>
          </div>

          {applications.length ? (
            <div className="customer-applications-list">
              {applications.map((application) => (
                <article
                  className="customer-application-row"
                  key={application.id}
                >
                  <div>
                    <span className="customer-application-ref">
                      {application.referenceNumber}
                    </span>

                    <b>{money(application.amount)}</b>

                    <small>
                      Submitted {date(application.submittedAt)}
                    </small>
                  </div>

                  <span
                    className={`status-pill status-${(
                      application.status || "New"
                    )
                      .toLowerCase()
                      .replaceAll(" ", "-")}`}
                  >
                    {application.status}
                  </span>
                </article>
              ))}
            </div>
          ) : (
            <div className="customer-empty-state">
              <FileText size={28} />

              <b>No applications yet</b>

              <p>
                Your submitted loan applications will appear here.
              </p>

              <a className="button button-dark" href="/apply">
                Start an application
              </a>
            </div>
          )}
        </section>

      </main>
    </div>
  );
}
