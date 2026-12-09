
import React, { useMemo, useState } from "react";
import {
  ArrowUpRight,
  Calculator,
  Check,
  Pencil,
  Wallet,
  CalendarDays,
  Sparkles,
  ShieldCheck,
} from "lucide-react";

const money = (n, decimals = 0) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(n);

const clamp = (value, min, max, fallback) => {
  const number = Number(value);

  if (!Number.isFinite(number)) return fallback;

  return Math.min(max, Math.max(min, number));
};

export default function LoanCalculator() {
  const [amount, setAmount] = useState("12000");
  const [months, setMonths] = useState("36");

  const amountValue = clamp(amount, 1000, 100000, 12000);
  const monthsValue = clamp(months, 3, 60, 36);

  const estimate = useMemo(() => {
    const interest = amountValue * 0.10;
    const total = amountValue + interest;

    return {
      interest,
      total,
      monthly: total / monthsValue,
    };
  }, [amountValue, monthsValue]);

  const amountProgress = ((amountValue - 1000) / 99000) * 100;
  const monthsProgress = ((monthsValue - 3) / 57) * 100;

  const handleAmountBlur = () => {
    setAmount(String(clamp(amount, 1000, 100000, 12000)));
  };

  const handleMonthsBlur = () => {
    setMonths(String(clamp(months, 3, 60, 36)));
  };

  return (
    <section className="section aven-calculator-section">
      <div className="aven-calculator-inner">

        <div className="aven-calculator-heading">
          <span className="aven-calculator-eyebrow">
            <Calculator size={16} />
            PERSONAL LOAN CALCULATOR
          </span>

          <h2>
            Make your next step
            <br />
            <em>easier to plan.</em>
          </h2>

          <p>
            Explore an illustrative repayment estimate by adjusting
            the amount and repayment period below.
          </p>
        </div>

        <div className="aven-calculator-card">

          {/* LEFT: CALCULATOR CONTROLS */}
          <div className="aven-calculator-editor">

            <div className="aven-calc-topline">
              <div>
                <span className="aven-calc-step">01 / LOAN DETAILS</span>
                <h3>Build your estimate</h3>
                <p>Adjust the figures to explore a potential repayment.</p>
              </div>

              <div className="aven-calc-icon">
                <Wallet size={25} strokeWidth={1.7} />
              </div>
            </div>

            {/* LOAN AMOUNT */}
            <div className="aven-calc-field">
              <div className="aven-calc-label-row">
                <label htmlFor="loan-amount">How much would you like?</label>
                <span>USD</span>
              </div>

              <div className="aven-calc-amount-input">
                <span className="aven-calc-currency">$</span>

                <input
                  id="loan-amount"
                  type="number"
                  min="1000"
                  max="100000"
                  step="100"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  onBlur={handleAmountBlur}
                  aria-label="Enter loan amount in dollars"
                />

                <Pencil size={17} />
              </div>

              <input
                className="aven-calc-range"
                type="range"
                min="1000"
                max="100000"
                step="500"
                value={amountValue}
                style={{
                  "--range-progress": `${amountProgress}%`,
                }}
                onChange={(e) => setAmount(e.target.value)}
                aria-label="Adjust loan amount"
              />

              <div className="aven-calc-range-labels">
                <span>$1,000</span>
                <span>$100,000</span>
              </div>
            </div>

            <div className="aven-calc-divider" />

            {/* REPAYMENT PERIOD */}
            <div className="aven-calc-field">
              <div className="aven-calc-label-row">
                <label htmlFor="loan-months">Choose your repayment period</label>
                <span>DURATION</span>
              </div>

              <div className="aven-calc-amount-input aven-calc-month-input">
                <input
                  id="loan-months"
                  type="number"
                  min="3"
                  max="60"
                  step="1"
                  value={months}
                  onChange={(e) => setMonths(e.target.value)}
                  onBlur={handleMonthsBlur}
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
                style={{
                  "--range-progress": `${monthsProgress}%`,
                }}
                onChange={(e) => setMonths(e.target.value)}
                aria-label="Adjust repayment period"
              />

              <div className="aven-calc-range-labels">
                <span>3 months</span>
                <span>60 months</span>
              </div>
            </div>

            <div className="aven-calc-helper">
              <Check size={16} />
              <span>
                Enter a figure directly or use the sliders to adjust it.
              </span>
            </div>

          </div>

          {/* RIGHT: ESTIMATE SUMMARY */}
          <div className="aven-calculator-summary">

            <div className="aven-summary-top">
              <div>
                <span className="aven-summary-kicker">
                  <Sparkles size={16} />
                  YOUR ESTIMATE
                </span>
                <h3>Repayment overview</h3>
              </div>

              <span className="aven-summary-tag">ILLUSTRATIVE</span>
            </div>

            <div className="aven-summary-main">
              <span className="aven-summary-label">
                Estimated payment per month
              </span>

              <strong>{money(estimate.monthly, 2)}</strong>

              <span className="aven-summary-duration">
                Based on {monthsValue} monthly payments
              </span>
            </div>

            <div className="aven-summary-details">
              <div>
                <span>Requested amount</span>
                <strong>{money(amountValue)}</strong>
              </div>

              <div>
                <span>Illustrative interest (10%)</span>
                <strong>{money(estimate.interest)}</strong>
              </div>

              <div className="aven-summary-total">
                <span>Illustrative total repayment</span>
                <strong>{money(estimate.total)}</strong>
              </div>
            </div>

            <a
              className="aven-summary-apply"
              href={`/apply?amount=${amountValue}`}
            >
              <span>Continue to application</span>
              <ArrowUpRight size={20} />
            </a>

            <div className="aven-summary-assurance">
              <ShieldCheck size={17} />
              <span>
                Explore the estimate before deciding whether to apply.
              </span>
            </div>

            <p className="aven-summary-disclaimer">
              This calculator provides an illustration only, not an offer
              or commitment to lend. It applies a simple 10% charge to the
              original principal and is not an APR calculation. Actual APR,
              fees, repayment terms, eligibility and availability may differ
              and depend on applicable state law and underwriting.
            </p>

          </div>
        </div>

        <div className="aven-calculator-bottom">
          <span>Supermoney FINANCIAL</span> 
        </div>

      </div>
    </section>
  );
}
