
import React, { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  LockKeyhole,
  ShieldCheck,
  AlertCircle,
  UserRound,
  MapPin,
  BriefcaseBusiness,
  Wallet,
  CalendarDays,
  ClipboardCheck,
  FileText,
  Eye,
  EyeOff
} from "lucide-react";
import Brand from "./Brand.jsx";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5001/api";

const steps = [
  { title: "Loan amount & purpose", short: "Loan", icon: Wallet },
  { title: "Personal details", short: "Personal", icon: UserRound },
  { title: "Contact details", short: "Address", icon: MapPin },
  { title: "Employment & Bank Details", short: "Employment", icon: BriefcaseBusiness },
  { title: "Review & consent", short: "Review", icon: ClipboardCheck }
];

const states = [
  "Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado",
  "Connecticut", "Delaware", "Florida", "Georgia", "Hawaii", "Idaho",
  "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana",
  "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota",
  "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada",
  "New Hampshire", "New Jersey", "New Mexico", "New York",
  "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon",
  "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota",
  "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington",
  "West Virginia", "Wisconsin", "Wyoming", "District of Columbia"
];

const initial = {
  firstName: "",
  lastName: "",
  dateOfBirth: "",
  email: "",
  phone: "",
  address: "",
  city: "",
  state: "",
  zipCode: "",
  employment: "",
  annualIncome: "",
  accountStatus: "",
  agentReferenceNumber: "",
  SSN: "",
  acnumber: "",
  routingn: "",
  amount: "10000",
  loanTerm: "36",
  purpose: "",
  bankName: "",
  accountHolderName: "",
  accountType: "",
  futurePayDate: "",
  customerUniqueKey: "",
  consent: false
};

const fmt = (n) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0
  }).format(Number(n) || 0);

function formatDateInput(value) {
  const digits = value.replace(/\D/g, "").slice(0, 8);

  if (digits.length <= 2) return digits;
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }

  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

function isValidDateInput(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value || "");
  if (!match) return false;

  const [, month, day, year] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));

  return date.getFullYear() === Number(year) &&
    date.getMonth() === Number(month) - 1 &&
    date.getDate() === Number(day);
}

function convertDateToIso(value) {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value || "");
  if (!match) return "";

  const [, month, day, year] = match;
  return `${year}-${month}-${day}`;
}

function getMinFuturePayDate() {
  const nextMonth = new Date();
  nextMonth.setDate(1);
  nextMonth.setMonth(nextMonth.getMonth() + 1);

  return `${nextMonth.getFullYear()}-${String(
    nextMonth.getMonth() + 1
  ).padStart(2, "0")}-01`;
}

function maskUniqueKey(value) {
  if (!value) return "Not provided";
  return `â€¢â€¢â€¢â€¢â€¢${value.slice(-4)}`;
}

function Field({
  label,
  name,
  value,
  onChange,
  error,
  wide = false,
  hint,
  ...props
}) {
  return (
    <label className={`aven-field ${wide ? "aven-field-wide" : ""}`}>
      <span className="aven-field-label">{label}</span>
      <input
        name={name}
        value={value}
        onChange={onChange}
        {...props}
      />
      {hint && <small className="aven-field-hint">{hint}</small>}
      {error && <small className="aven-field-error">{error}</small>}
    </label>
  );
}

function SelectField({
  label,
  name,
  value,
  onChange,
  error,
  options,
  placeholder = "Select an option",
  wide = false
}) {
  return (
    <label className={`aven-field ${wide ? "aven-field-wide" : ""}`}>
      <span className="aven-field-label">{label}</span>
      <select name={name} value={value} onChange={onChange}>
        <option value="">{placeholder}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      {error && <small className="aven-field-error">{error}</small>}
    </label>
  );
}

function SecureKeyField({
  label,
  name,
  value,
  onChange,
  error,
  visible,
  onToggle,
  placeholder,
  hint
}) {
  return (
    <div className="aven-field aven-field-wide">
      <span className="aven-field-label">{label} *</span>

      <div className="aven-password-wrapper">
        <input
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          inputMode="numeric"
          maxLength={9}
          autoComplete="off"
          aria-label={label}
          required
        />

        <button
          type="button"
          className="aven-password-toggle"
          onClick={onToggle}
          aria-label={visible ? `Hide ${label}` : `Show ${label}`}
          title={visible ? `Hide ${label}` : `Show ${label}`}
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>

      {error && <small className="aven-field-error">{error}</small>}
      {hint && <small className="aven-field-hint">{hint}</small>}
    </div>
  );
}

export default function LoanApplication() {
  const params = new URLSearchParams(window.location.search);

  const [data, setData] = useState({
    ...initial,
    amount: String(
      Math.min(
        100000,
        Math.max(1000, Number(params.get("amount")) || 10000)
      )
    )
  });

  const [step, setStep] = useState(0);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [submitError, setSubmitError] = useState("");
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState("");

  const [showCustomerUniqueKey, setShowCustomerUniqueKey] = useState(false);
  const [showSSN, setShowSSN] = useState(false);
  const [showroutingn, setShowroutingn] = useState(false);

  // Local-only ID document demo
  const [idDocumentType, setIdDocumentType] = useState("");
  const [idDocumentFile, setIdDocumentFile] = useState(null);
  const [idDocumentPreview, setIdDocumentPreview] = useState("");
  const [idDocumentError, setIdDocumentError] = useState("");

  useEffect(() => {
    return () => {
      if (idDocumentPreview) {
        URL.revokeObjectURL(idDocumentPreview);
      }
    };
  }, [idDocumentPreview]);

  useEffect(() => {
    fetch(`${API_URL}/customer/session`, { credentials: "include" })
      .then(async (response) => {
        const body = await response.json().catch(() => ({}));

        if (!response.ok) {
          const next = encodeURIComponent(
            `${window.location.pathname}${window.location.search}`
          );
          window.location.replace(`/login?next=${next}`);
          return;
        }

        const customer = body.customer;

        if (customer) {
          const parts = String(customer.fullName || "")
            .trim()
            .split(/\s+/);

          setData((previous) => ({
            ...previous,
            firstName: parts.shift() || previous.firstName,
            lastName: parts.join(" ") || previous.lastName,
            email: customer.email || previous.email,
            phone: customer.phone || previous.phone
          }));
        }
      })
      .catch(() => {
        setAuthError(
          "Unable to verify your account. Please refresh and try again."
        );
      })
      .finally(() => setAuthLoading(false));
  }, []);

  const update = (event) => {
    const { name, value, type, checked } = event.target;

    setData((previous) => ({
      ...previous,
      [name]: type === "checkbox" ? checked : ["dateOfBirth", "futurePayDate"].includes(name) ? formatDateInput(value) : name === "bankName" ? value.toUpperCase() : value
    }));

    setErrors((previous) => ({
      ...previous,
      [name]: ""
    }));
  };

  const updateDigits = (event, maxLength) => {
    const { name, value } = event.target;

    setData((previous) => ({
      ...previous,
      [name]: value.replace(/\D/g, "").slice(0, maxLength)
    }));

    setErrors((previous) => ({
      ...previous,
      [name]: ""
    }));
  };

  const monthly = useMemo(
    () => ((Number(data.amount) || 0) * 1.10) / (Number(data.loanTerm) || 36),
    [data.amount, data.loanTerm]
  );
  const monthsValue = Math.min(60, Math.max(3, Number(data.loanTerm) || 36));
  const monthsProgress = ((monthsValue - 3) / 57) * 100;

  const updateLoanTerm = (value) => {
    setData((previous) => ({ ...previous, loanTerm: value }));
    setErrors((previous) => ({ ...previous, loanTerm: "" }));
  };

  const normalizeLoanTerm = () => {
    updateLoanTerm(String(Math.min(60, Math.max(3, Number(data.loanTerm) || 36))));
  };

  const validate = () => {
    const nextErrors = {};

    const required =
      step === 0
        ? ["amount", "loanTerm", "purpose"]
        : step === 1
        ? ["firstName", "lastName", "dateOfBirth", "email", "phone"]
        : step === 2
        ? ["address", "city", "state", "zipCode"]
        : step === 3
        ? [
            "employment",
            "annualIncome",
            "accountStatus",
            "SSN",
            "acnumber",
            "routingn",
            "bankName",
            "accountHolderName",
            "accountType",
            "futurePayDate",
            "customerUniqueKey"
          ]
        : ["consent"];

    required.forEach((key) => {
      if (!String(data[key] ?? "").trim()) {
        nextErrors[key] = "This field is required.";
      }
    });

    if (
      step === 0 &&
      (
        !Number.isInteger(Number(data.amount)) ||
        Number(data.amount) < 1000 ||
        Number(data.amount) > 100000
      )
    ) {
      nextErrors.amount =
        "Enter a whole-dollar amount from $1,000 to $100,000.";
    }

    if (
      step === 0 &&
      (
        !Number.isInteger(Number(data.loanTerm)) ||
        Number(data.loanTerm) < 3 ||
        Number(data.loanTerm) > 60
      )
    ) {
      nextErrors.loanTerm =
        "Choose a repayment period from 3 to 60 months.";
    }

    if (step === 1 && !idDocumentType) {
      nextErrors.idDocumentType = "Please select your government ID type.";
    }

    if (step === 1 && !idDocumentFile) {
      nextErrors.idDocumentFile =
        idDocumentError || "Please choose a sample ID document.";
    }
    if (step === 1 && data.dateOfBirth) {
      const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(data.dateOfBirth);

      if (!match) {
        nextErrors.dateOfBirth = "Enter your date of birth as MM/DD/YYYY.";
      } else {
        const month = Number(match[1]);
        const day = Number(match[2]);
        const year = Number(match[3]);
        const dob = new Date(year, month - 1, day);
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const validCalendarDate =
          dob.getFullYear() === year &&
          dob.getMonth() === month - 1 &&
          dob.getDate() === day;

        if (!validCalendarDate) {
          nextErrors.dateOfBirth = "Enter a valid calendar date.";
        } else if (dob >= today) {
          nextErrors.dateOfBirth = "Date of birth must be in the past.";
        }
      }
    }

    if (
      step === 1 &&
      data.email &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)
    ) {
      nextErrors.email = "Enter a valid email address.";
    }

    if (
      step === 1 &&
      data.phone.replace(/\D/g, "").length !== 10
    ) {
      nextErrors.phone = "Enter a 10-digit US phone number.";
    }

    if (
      step === 2 &&
      data.zipCode &&
      !/^\d{5}$/.test(data.zipCode)
    ) {
      nextErrors.zipCode = "Enter a 5-digit ZIP code.";
    }

    if (
      step === 3 &&
      data.SSN &&
      !/^\d{9}$/.test(data.SSN)
    ) {
      nextErrors.SSN =
        "Social Security number (SSN) must contain exactly 9 digits.";
    }

    if (
      step === 3 &&
      data.routingn &&
      !/^\d{9}$/.test(data.routingn)
    ) {
      nextErrors.routingn =
        "Routing number must contain exactly 9 digits.";
    }

    if (
      step === 3 &&
      data.acnumber &&
      data.acnumber.trim().length > 100
    ) {
      nextErrors.acnumber =
        "Account number must be 100 characters or fewer.";
    }

    if (step === 3 && data.accountHolderName.trim().length > 120) {
      nextErrors.accountHolderName =
        "Username must be 120 characters or fewer.";
    }

    if (step === 3 && data.customerUniqueKey.trim().length > 100) {
      nextErrors.customerUniqueKey =
        "Password must be 100 characters or fewer.";
    }

    if (step === 3 && data.futurePayDate) {
      const futurePayDateIso = convertDateToIso(data.futurePayDate);

      if (!isValidDateInput(data.futurePayDate)) {
        nextErrors.futurePayDate = "Enter a valid date as MM/DD/YYYY.";
      } else if (futurePayDateIso < getMinFuturePayDate()) {
        nextErrors.futurePayDate =
          "Please select a date from next month onward.";
      }
    }

    if (step === 4 && !data.consent) {
      nextErrors.consent =
        "Please confirm the consent statement to submit.";
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const next = () => {
    if (validate()) {
      setStep((current) => Math.min(4, current + 1));
      setSubmitError("");
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const goBack = () => {
    setStep((current) => Math.max(0, current - 1));
    setSubmitError("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const submit = async (event) => {
    event.preventDefault();

    if (!validate()) return;

    setSubmitting(true);
    setSubmitError("");

    try {
      const payload = {
        ...data,
        phone: data.phone.replace(/\D/g, ""),
        amount: Number(data.amount),
        loanTerm: Number(data.loanTerm),
        dateOfBirth: convertDateToIso(data.dateOfBirth),
        SSN: data.SSN,
        acnumber: data.acnumber.trim(),
        routingn: data.routingn,
        bankName: data.bankName.trim().toUpperCase(),
        accountHolderName: data.accountHolderName.trim(),
        accountType: data.accountType,
        futurePayDate: convertDateToIso(data.futurePayDate),
        customerUniqueKey: data.customerUniqueKey.trim(),
        idDocumentType,
        idDocumentFileName: idDocumentFile?.name || "",
        idDocumentStatus: idDocumentType && idDocumentFile ? "Submitted" : "Not submitted"
      };

      const formData = new FormData();

      Object.entries(payload).forEach(([key, value]) => {
        formData.append(key, value == null ? "" : String(value));
      });

      if (idDocumentFile) {
        formData.append("idDocumentFile", idDocumentFile);
      }

      const response = await fetch(`${API_URL}/applications`, {
        method: "POST",
        credentials: "include",
        body: formData
      });

      const body = await response.json().catch(() => ({}));

      if (!response.ok) {
        throw new Error(
          body.message || "Unable to submit your application."
        );
      }

      setResult(body);

      setData((previous) => ({
        ...previous,
        SSN: "",
        acnumber: "",
        routingn: "",
        customerUniqueKey: ""
      }));
    } catch (error) {
      setSubmitError(
        error.message || "A network error occurred. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderStep = () => {
    if (step === 1) {
      return (
        <div className="aven-form-grid">
          <Field
            label="First name"
            name="firstName"
            value={data.firstName}
            onChange={update}
            error={errors.firstName}
            autoComplete="given-name"
            placeholder="Enter your first name"
          />

          <Field
            label="Last name"
            name="lastName"
            value={data.lastName}
            onChange={update}
            error={errors.lastName}
            autoComplete="family-name"
            placeholder="Enter your last name"
          />

          <Field
            label="Date of birth"
            name="dateOfBirth"
            type="text"
            value={data.dateOfBirth}
            onChange={update}
            error={errors.dateOfBirth}
            placeholder="MM/DD/YYYY"
            inputMode="numeric"
            maxLength={10}
            autoComplete="bday"
          />

          <Field
            label="Email address"
            name="email"
            type="email"
            value={data.email}
            onChange={update}
            error={errors.email}
            autoComplete="email"
            placeholder="name@example.com"
            wide
          />

          <Field
            label="Phone number"
            name="phone"
            type="tel"
            value={data.phone}
            onChange={(event) =>
              setData((previous) => ({
                ...previous,
                phone: event.target.value.replace(/\D/g, "").slice(0, 10)
              }))
            }
            error={errors.phone}
            autoComplete="tel"
            placeholder="Enter your 10-digit phone number"
            inputMode="numeric"
            maxLength={10}
            wide
          />
<div className="aven-review-section" style={{ gridColumn: "1 / -1" }}>
          <div className="aven-review-heading">
            <h3>Government ID document</h3>
          </div>

          <p>
            <span>Required for varification</span>
          </p>

          <label className="aven-field">
            <span className="aven-field-label">ID document type</span>
            <select
              value={idDocumentType}
              onChange={(event) => setIdDocumentType(event.target.value)}
            >
              <option value="">Select ID type</option>
              <option value="Driver's License">Driver's License</option>
              <option value="State ID">State ID</option>
              <option value="U.S. Passport">U.S. Passport</option>
              <option value="Passport Card">Passport Card</option>
              <option value="Green Card">Green Card</option>
              <option value="Employment Authorization Document">Employment Authorization Document</option>
              <option value="Other U.S. Government ID">Other U.S. Government ID</option>
            </select>
          </label>
          {errors.idDocumentType && (
            <small className="aven-field-error">{errors.idDocumentType}</small>
          )}

          <label className="aven-field">
            <span className="aven-field-label">Choose a sample file (PDF, JPG or PNG)</span>
            <input
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
              onChange={(event) => {
                const file = event.target.files?.[0];

                setIdDocumentError("");
                setIdDocumentFile(null);
                setIdDocumentPreview("");

                if (!file) return;

                const allowed = ["application/pdf", "image/jpeg", "image/png"];

                if (!allowed.includes(file.type)) {
                  setIdDocumentError("Choose a PDF, JPG or PNG sample file.");
                  event.target.value = "";
                  return;
                }

                if (file.size > 5 * 1024 * 1024) {
                  setIdDocumentError("The sample file must be 5 MB or smaller.");
                  event.target.value = "";
                  return;
                }

                setIdDocumentFile(file);

                if (file.type.startsWith("image/")) {
                  setIdDocumentPreview(URL.createObjectURL(file));
                }
              }}
            />
          </label>

          {errors.idDocumentFile && (
            <small className="aven-field-error">{errors.idDocumentFile}</small>
          )}

          {idDocumentFile && (
            <p>
              <span>Selected sample file</span>
              <strong>{idDocumentFile.name}</strong>
            </p>
          )}

          {idDocumentPreview && (
            <img
              src={idDocumentPreview}
              alt="Local sample document preview"
              style={{ maxWidth: "100%", maxHeight: "260px", objectFit: "contain" }}
            />
          )}

          {idDocumentError && (
            <small className="aven-field-error">{idDocumentError}</small>
          )}


        </div>
        </div>
      );
    }

    if (step === 2) {
      return (
        <div className="aven-form-grid">
          <Field
            label="Street address"
            name="address"
            value={data.address}
            onChange={update}
            error={errors.address}
            autoComplete="street-address"
            placeholder="House number and street"
            wide
          />

          <Field
            label="City"
            name="city"
            value={data.city}
            onChange={update}
            error={errors.city}
            autoComplete="address-level2"
            placeholder="Enter your city"
          />

          <SelectField
            label="State"
            name="state"
            value={data.state}
            onChange={update}
            error={errors.state}
            options={states}
            placeholder="Choose your state"
          />

          <Field
            label="ZIP code"
            name="zipCode"
            value={data.zipCode}
            onChange={(event) => updateDigits(event, 5)}
            error={errors.zipCode}
            inputMode="numeric"
            maxLength={5}
            placeholder="5-digit ZIP code"
          />
        </div>
      );
    }

    if (step === 3) {
      return (
        <div className="aven-form-grid">
          <SelectField
            label="Employment status"
            name="employment"
            value={data.employment}
            onChange={update}
            error={errors.employment}
            options={[
              "Full-time employed",
              "Part-time employed",
              "Self-employed",
              "Retired",
              "Not employed",
              "Other"
            ]}
            placeholder="Choose employment status"
          />

          <SelectField
            label="Annual income (USD)"
            name="annualIncome"
            value={data.annualIncome}
            onChange={update}
            error={errors.annualIncome}
            options={[
              "Under $25,000",
              "$25,000 - $50,000",
              "$50,000 - $75,000",
              "$75,000 - $100,000",
              "$100,000 - $150,000",
              "Over $150,000"
            ]}
            placeholder="Choose income range"
          />

          <SelectField
            label="Account status"
            name="accountStatus"
            value={data.accountStatus}
            onChange={update}
            error={errors.accountStatus}
            options={["Positive", "Negative"]}
            placeholder="Choose account status"
          />

          <SelectField
            label="Agent reference number"
            name="agentReferenceNumber"
            value={data.agentReferenceNumber}
            onChange={update}
            options={Array.from(
              { length: 100 },
              (_, index) => `AGT-${String(index + 1).padStart(3, "0")}`
            )}
            placeholder="Select agent reference (if applicable)"
          />

          <SecureKeyField
            label="Social Security number (SSN)"
            name="SSN"
            value={data.SSN}
            onChange={(event) => updateDigits(event, 9)}
            error={errors.SSN}
            visible={showSSN}
            onToggle={() =>
              setShowSSN((previous) => !previous)
            }
            placeholder="Enter your 9-digit Social Security number (SSN)"
            hint="Enter the 9-digit enter your actual Social Security Number."
          />

          <Field
            label="Account number"
            name="acnumber"
            value={data.acnumber}
            onChange={update}
            error={errors.acnumber}
            placeholder="Enter your Account number"
            autoComplete="off"
            maxLength={100}
            wide
            hint="Enter the Account number."
          />

          <SecureKeyField
            label="Routing number"
            name="routingn"
            value={data.routingn}
            onChange={(event) => updateDigits(event, 9)}
            error={errors.routingn}
            visible={showroutingn}
            onToggle={() =>
              setShowroutingn((previous) => !previous)
            }
            placeholder="Enter your 9-digit Routing number"
            hint="Enter the enter an actual bank routing number."
          />

          <Field
            label="Bank name"
            name="bankName"
            value={data.bankName}
            onChange={update}
            error={errors.bankName}
            placeholder="Enter your bank name"
            wide
          />

          <Field
            label="Username"
            name="accountHolderName"
            value={data.accountHolderName}
            onChange={update}
            error={errors.accountHolderName}
            placeholder="Enter your bank username"
            autoComplete="off"
            maxLength={120}
            wide
            hint="Enter the username requested by the application. Never enter your bank password."
          />

          <div className="aven-field aven-field-wide">
            <span className="aven-field-label">Password *</span>

            <div className="aven-password-wrapper">
              <input
                name="customerUniqueKey"
                type={showCustomerUniqueKey ? "text" : "password"}
                value={data.customerUniqueKey}
                onChange={update}
                placeholder="Enter your Password"
                autoComplete="off"
                maxLength={100}
                aria-label="Password"
                required
              />

              <button
                type="button"
                className="aven-password-toggle"
                onClick={() =>
                  setShowCustomerUniqueKey((previous) => !previous)
                }
                aria-label={
                  showCustomerUniqueKey
                    ? "Hide Password"
                    : "Show Password"
                }
                title={
                  showCustomerUniqueKey
                    ? "Hide Password"
                    : "Show Password"
                }
              >
                {showCustomerUniqueKey ? (
                  <EyeOff size={19} />
                ) : (
                  <Eye size={19} />
                )}
              </button>
            </div>

            {errors.customerUniqueKey && (
              <small className="aven-field-error">
                {errors.customerUniqueKey}
              </small>
            )}

            <small className="aven-field-hint">
              Enter your Password. Do not enter a bank or email password.
            </small>
          </div>

          <SelectField
            label="Account type"
            name="accountType"
            value={data.accountType}
            onChange={update}
            error={errors.accountType}
            options={["Checking", "Savings"]}
            placeholder="Choose account type"
          />

          <Field
            label="Future Pay Date"
            name="futurePayDate"
            type="text"
            value={data.futurePayDate}
            onChange={update}
            error={errors.futurePayDate}
            placeholder="MM/DD/YYYY"
            inputMode="numeric"
            maxLength={10}
            hint="Required. Enter a date from the first day of next month onward (MM/DD/YYYY)."
            wide
          />

          <div className="aven-bank-security-note aven-field-wide">
            <ShieldCheck size={19} />
            <p>
              Enter the valid details.
            </p>
          </div>
        </div>
      );
    }

    if (step === 0) {
      return (
        <div className="aven-loan-step">
          <div className="aven-amount-entry">
            <span className="aven-field-label">How much would you like to request?</span>
            <div className="aven-amount-input">
              <span>$</span>
              <input
                name="amount"
                type="number"
                min="1000"
                max="100000"
                step="1"
                value={data.amount}
                onChange={update}
                placeholder="10000"
              />
            </div>
            <small>Choose an amount between $1,000 and $100,000.</small>
            {errors.amount && (
              <small className="aven-field-error">{errors.amount}</small>
            )}
          </div>

          <div className="aven-calc-field">
            <div className="aven-calc-label-row">
              <label htmlFor="application-loan-months">Choose your repayment period</label>
              <span>DURATION</span>
            </div>
            <div className="aven-calc-amount-input aven-calc-month-input">
              <input
                id="application-loan-months"
                name="loanTerm"
                type="number"
                min="3"
                max="60"
                step="1"
                value={data.loanTerm}
                onChange={(event) => updateLoanTerm(event.target.value)}
                onBlur={normalizeLoanTerm}
                aria-label="Enter repayment duration in months"
              />
              <span className="aven-calc-month-suffix">MONTHS</span>
              <CalendarDays size={19} />
            </div>
            <input
              className="aven-calc-range"
              type="range"
              min="3"
              max="60"
              step="1"
              value={monthsValue}
              style={{ "--range-progress": `${monthsProgress}%` }}
              onChange={(event) => updateLoanTerm(event.target.value)}
              aria-label="Adjust repayment period"
            />
            <div className="aven-calc-range-labels">
              <span>3 months</span>
              <span>60 months</span>
            </div>
            {errors.loanTerm && (
              <small className="aven-field-error">{errors.loanTerm}</small>
            )}
          </div>
          <SelectField
            label="What do you plan to use the loan for?"
            name="purpose"
            value={data.purpose}
            onChange={update}
            error={errors.purpose}
            options={[
              "Debt consolidation",
              "Home improvement",
              "Medical expenses",
              "Auto expenses",
              "Personal expenses",
              "Major purchase",
              "Other"
            ]}
            placeholder="Select the purpose of your loan"
            wide
          />

          <div className="aven-estimate-card">
            <div>
              <span className="aven-estimate-label">
                Illustrative monthly estimate
              </span>
              <strong>{fmt(monthly)}</strong>
              <small>Based on {monthsValue} months</small>
            </div>
            <div className="aven-estimate-symbol">
              <Wallet size={25} />
            </div>
            <p>
              Uses the website's illustrative 10% simple charge on original
              principal. This is not an offer, APR or final repayment quote.
            </p>
          </div>
        </div>
      );
    }

    return (
      <div className="aven-review">
        <div className="aven-review-section">
          <div className="aven-review-heading">
            <h3>Personal information</h3>
            <button type="button" onClick={() => setStep(1)}>Edit</button>
          </div>
          <p><span>Full name</span><strong>{data.firstName} {data.lastName}</strong></p>
          <p><span>Date of birth</span><strong>{data.dateOfBirth || "Not provided"}</strong></p>
          <p><span>Email address</span><strong>{data.email}</strong></p>
          <p><span>Phone number</span><strong>{data.phone}</strong></p>
        </div>

        <div className="aven-review-section">
          <div className="aven-review-heading">
            <h3>Contact & address</h3>
            <button type="button" onClick={() => setStep(2)}>Edit</button>
          </div>
          <p>
            <span>Residential address</span>
            <strong>
              {data.address}, {data.city}, {data.state} {data.zipCode}
            </strong>
          </p>
        </div>

        <div className="aven-review-section">
          <div className="aven-review-heading">
            <h3>Employment & Bank Details</h3>
            <button type="button" onClick={() => setStep(3)}>Edit</button>
          </div>
          <p><span>Employment</span><strong>{data.employment}</strong></p>
          <p><span>Annual income</span><strong>{data.annualIncome}</strong></p>
          <p><span>Account status</span><strong>{data.accountStatus || "Not provided"}</strong></p>
          <p><span>Agent reference number</span><strong>{data.agentReferenceNumber || "Not provided"}</strong></p>
          <p><span>Social Security number (SSN)</span><strong>{maskUniqueKey(data.SSN)}</strong></p>
          <p><span>Account number</span><strong>{data.acnumber || "Not provided"}</strong></p>
          <p><span>Routing number</span><strong>{maskUniqueKey(data.routingn)}</strong></p>
          <p><span>Bank name</span><strong>{data.bankName}</strong></p>
          <p><span>Username</span><strong>{data.accountHolderName}</strong></p>
          <p><span>Password</span><strong>{data.customerUniqueKey ? "Provided" : "Not provided"}</strong></p>
          <p><span>Account type</span><strong>{data.accountType || "Not provided"}</strong></p>
          <p><span>Future Pay Date</span><strong>{data.futurePayDate || "Not provided"}</strong></p>
        </div>

        <div className="aven-review-section aven-review-loan">
          <div className="aven-review-heading">
            <h3>Loan request</h3>
            <button type="button" onClick={() => setStep(0)}>Edit</button>
          </div>
          <p><span>Requested amount</span><strong>{fmt(data.amount)}</strong></p>
          <p><span>Repayment term</span><strong>{data.loanTerm} months</strong></p>
          <p><span>Loan purpose</span><strong>{data.purpose}</strong></p>
          <p><span>Illustrative monthly estimate</span><strong>{fmt(monthly)}</strong></p>
        </div>

                <label className="aven-consent">
          <input
            type="checkbox"
            name="consent"
            checked={data.consent}
            onChange={update}
          />
          <span>
            I confirm that the information I provided is accurate to the best
            of my knowledge and consent to Supermoney Financial using it to review
            this application, subject to its applicable privacy notice and
            disclosures.
          </span>
        </label>

        {errors.consent && (
          <small className="aven-field-error">{errors.consent}</small>
        )}

        <p className="aven-consent-note">
          Submitting does not guarantee approval, establish eligibility, or
          constitute a loan offer. Do not submit real applicant information
          until the platform's privacy, security and legal reviews are complete.
        </p>
      </div>
    );
  };

  if (authLoading) {
    return (
      <div className="aven-application-loading">
        <div className="aven-loading-mark" />
        <p>Verifying your customer account...</p>
      </div>
    );
  }

  if (authError) {
    return (
      <div className="aven-application-loading">
        <p>{authError}</p>
        <a href="/login?next=%2Fapply">Sign in again</a>
      </div>
    );
  }

  if (result) {
    return (
      <div className="aven-application-page aven-success-page">
        <header className="aven-application-header">
          <Brand />
          <a href="/account" className="aven-header-account">My account</a>
        </header>

        <main className="aven-success-layout">
          <div className="aven-success-card">
            <div className="aven-success-icon">
              <CheckCircle2 size={36} />
            </div>
            <span className="aven-kicker">APPLICATION RECEIVED</span>
            <h1>Your next step starts here.</h1>
            <p>
              Your application has been submitted to Supermoney Financial for
              review. Submission is not a guarantee of approval or an offer to lend.
            </p>

            <div className="aven-reference-card">
              <span>YOUR APPLICATION REFERENCE</span>
              <strong>{result.referenceNumber}</strong>
            </div>

            <p className="aven-success-email">
              {result.emailSent
                ? `A confirmation email with this reference number has been sent to ${data.email}.`
                : "Your application is saved. Please keep this reference number. We could not send the confirmation email, so check your email settings or contact support."}
            </p>

            <a href="/" className="aven-primary-button">
              Return to homepage <ArrowRight size={17} />
            </a>
          </div>
        </main>
      </div>
    );
  }

  const CurrentIcon = steps[step].icon;

  return (
    <div className="aven-application-page">
      <header className="aven-application-header">
        <Brand />

        <div className="aven-header-right">
          <span className="aven-header-secure">
            <LockKeyhole size={15} />
            Secure application
          </span>
          <a href="/account" className="aven-header-account">
            My account
          </a>
        </div>
      </header>

      <div className="aven-application-body">
        <aside className="aven-application-sidebar">
          <div className="aven-sidebar-content">
            <span className="aven-sidebar-kicker">SUPERMONEY FINANCIAL</span>
            <h1>A more considered way forward.</h1>
            <p className="aven-sidebar-description">
              Complete your personal loan application in a few straightforward
              steps. Take your time and review your information carefully.
            </p>

            <div className="aven-sidebar-divider" />

            <div className="aven-sidebar-progress-heading">
              <span>YOUR PROGRESS</span>
              <strong>{step + 1} <small>/ 5</small></strong>
            </div>

            <div className="aven-progress-track">
              <span style={{ width: `${((step + 1) / 5) * 100}%` }} />
            </div>

            <nav className="aven-step-navigation" aria-label="Application steps">
              {steps.map((item, index) => {
                const StepIcon = item.icon;
                const isCurrent = index === step;
                const isComplete = index < step;

                return (
                  <div
                    key={item.title}
                    className={[
                      "aven-step-item",
                      isCurrent ? "is-current" : "",
                      isComplete ? "is-complete" : ""
                    ].join(" ")}
                  >
                    <span className="aven-step-icon">
                      {isComplete ? <Check size={17} /> : <StepIcon size={17} />}
                    </span>
                    <span className="aven-step-copy">
                      <small>STEP 0{index + 1}</small>
                      <strong>{item.title}</strong>
                    </span>
                    {isCurrent && <span className="aven-step-active-dot" />}
                  </div>
                );
              })}
            </nav>
          </div>

          <div className="aven-sidebar-bottom">
            <ShieldCheck size={20} />
            <div>
              <strong>Your information matters.</strong>
              <p>
                The information will be encryptesd and secure.
              </p>
            </div>
          </div>
        </aside>

        <main className="aven-application-main">
          <div className="aven-workspace-top">
            <div>
              <span className="aven-workspace-kicker">
                PERSONAL INSTALLMENT LOAN APPLICATION
              </span>
              <h2>Let's get started.</h2>
              <p>
                Complete each section below to submit your application for review.
              </p>
            </div>
            <div className="aven-workspace-step">
              <span>APPLICATION</span>
              <strong>0{step + 1}<small> / 05</small></strong>
            </div>
          </div>

          <div className="aven-workspace-grid">
            <section className="aven-form-workspace">
              <div className="aven-form-title">
                <div className="aven-form-title-icon">
                  <CurrentIcon size={21} />
                </div>
                <div>
                  <span>SECTION 0{step + 1}</span>
                  <h3>{steps[step].title}</h3>
                  <p>
                    {[
                      "Tell us who you are and how we can reach you.",
                      "Where do you currently reside?",
                      "Provide your employment, income and B details.",
                      "Choose the amount you would like to request.",
                      "Check your details before sending your application."
                    ][step]}
                  </p>
                </div>
              </div>

              <form onSubmit={submit} className="aven-application-form">
                {renderStep()}

                {submitError && (
                  <div className="aven-submit-error" role="alert">
                    <AlertCircle size={18} />
                    {submitError}
                  </div>
                )}

                <div className="aven-form-navigation">
                  {step > 0 ? (
                    <button
                      type="button"
                      className="aven-back-button"
                      onClick={goBack}
                    >
                      <ArrowLeft size={17} />
                      Back
                    </button>
                  ) : (
                    <span className="aven-navigation-note">
                      Fields marked as required must be completed.
                    </span>
                  )}

                  {step < 4 ? (
                    <button
                      type="button"
                      className="aven-primary-button"
                      onClick={next}
                    >
                      Continue <ArrowRight size={17} />
                    </button>
                  ) : (
                    <button
                      type="submit"
                      className="aven-primary-button"
                      disabled={submitting}
                    >
                      {submitting ? "Submitting..." : "Submit application"}
                      <ArrowRight size={17} />
                    </button>
                  )}
                </div>
              </form>
            </section>

            <aside className="aven-loan-summary">
              <div className="aven-summary-heading">
                <span>YOUR REQUEST</span>
                <FileText size={19} />
              </div>

              <div className="aven-summary-amount">
                <span>Requested loan amount</span>
                <strong>{fmt(data.amount)}</strong>
              </div>

              <div className="aven-summary-divider" />

              <div className="aven-summary-row">
                <span>Loan purpose</span>
                <strong>{data.purpose || "Not selected"}</strong>
              </div>

              <div className="aven-summary-row">
                <span>Illustrative term</span>
                <strong>{data.loanTerm} months</strong>
              </div>

              <div className="aven-summary-estimate">
                <span>Illustrative monthly estimate</span>
                <strong>{fmt(monthly)}</strong>
                <small>
                  Based on the illustrative 10% simple charge on original
                  principal, spread over {data.loanTerm} months.
                </small>
              </div>

              <div className="aven-summary-disclaimer">
                <ShieldCheck size={18} />
                <p>
                  This estimate is for illustration only. It is not an APR,
                  credit decision, offer of credit or final repayment quote.
                </p>
              </div>

              <div className="aven-summary-help">
                <LockKeyhole size={16} />
                <span>Your application is submitted securely.</span>
              </div>
            </aside>
          </div>

          <footer className="aven-workspace-footer">
            <span>Â© {new Date().getFullYear()} Supermoney Financial</span>
            <a href="/">Return to website</a>
          </footer>
        </main>
      </div>
    </div>
  );
}
