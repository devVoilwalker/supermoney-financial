
import React, { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Menu,
  X,
  ShieldCheck,
  Clock3,
  FileText,
  CheckCircle2,
  ChevronDown,
  MoveUpRight,
  Wallet,
  Calculator,
} from "lucide-react";

import Brand from "./Brand.jsx";
import LoanCalculator from "./LoanCalculator.jsx";
import LoanApplication from "./LoanApplication.jsx";
import Admin from "./Admin.jsx";
import PrivacyPolicy from "./PrivacyPolicy.jsx";
import TermsAndConditions from "./TermsAndConditions.jsx";
import { CustomerAuth, CustomerAccount } from "./CustomerPortal.jsx";

const API = import.meta.env.VITE_API_URL || "http://localhost:5001/api";

const faqs = [
  {
    q: "What type of loans does Supermoney Finance offer?",
    a: "Supermoney Finance provides an application process for personal installment loan requests. Product availability, amounts and terms are subject to applicable state authorization and underwriting.",
  },
  {
    q: "How much can I request?",
    a: "The proposed website range is $1,000 to $100,000. Actual available amounts may be lower and vary based on applicable law and underwriting.",
  },
  {
    q: "How long can repayment take?",
    a: "The proposed repayment range is 3 to 60 months. Actual terms depend on the product, state requirements and underwriting.",
  },
  {
    q: "Does submitting an application mean I am approved?",
    a: "No. Submitting an application is not an approval, loan offer or commitment to lend. Any offer would be subject to review and applicable disclosures.",
  },
  {
    q: "Is Supermoney Finance available in every state?",
    a: "Availability depends on licensing and other legal authorisations. Do not assume a loan product is available in your state unless Supermoney Finance confirms it.",
  },
];

function Home({ customer, onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(-1);
  const [navActionsVisible, setNavActionsVisible] = useState(false);

  useEffect(() => {
    const opening = document.querySelector(".aven-opening");
    const introduction = document.querySelector(".aven-loan-intro");
    const header = document.querySelector(".aven-header");

    if (!opening || !introduction || !header) return;

    let ticking = false;

    const updateOpening = () => {
      const rect = opening.getBoundingClientRect();
      const travel = opening.offsetHeight - window.innerHeight;

      const progress =
        travel > 0
          ? Math.min(1, Math.max(0, -rect.top / travel))
          : 0;

      opening.style.setProperty("--exit-progress", progress.toFixed(3));

      const introRect = introduction.getBoundingClientRect();
      const headerRect = header.getBoundingClientRect();

      setNavActionsVisible(introRect.top <= headerRect.bottom);

      ticking = false;
    };

    const onScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(updateOpening);
        ticking = true;
      }
    };

    updateOpening();

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", updateOpening);

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", updateOpening);
    };
  }, []);

  const closeMenu = () => setMenuOpen(false);
  const applyLink = customer ? "/apply" : "/login?next=%2Fapply";

  return (
    <div className="aven-page smf-theme" id="top">

      <div className="aven-announcement">
        <span>SUPERMONEY FINANCE</span>
        <span>
          Personal installment loans with clear terms and a straightforward process
        </span>
        <a href="#personal-loans">
          EXPLORE PERSONAL LOANS <ArrowUpRight size={13} />
        </a>
      </div>

      <header className="aven-header">
        <div className="aven-header-inner">
          <Brand />

          <button
            className="aven-menu-toggle"
            type="button"
            aria-label="Toggle navigation"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X /> : <Menu />}
          </button>

          <nav className={`aven-nav ${menuOpen ? "aven-nav-open" : ""}`}>
            <a href="#personal-loans" onClick={closeMenu}>
              Our approach
            </a>

            <a href="#journey" onClick={closeMenu}>
              How it works
            </a>

            <a href="#calculator" className="aven-nav-calculator" onClick={closeMenu}>
              Calculator
            </a>

            <a href="#questions" onClick={closeMenu}>
              FAQs
            </a>

            {customer ? (
              <a href="/account" className="aven-nav-account" onClick={closeMenu}>
                My Account <ArrowUpRight size={16} />
              </a>
            ) : (
              <>
                {navActionsVisible && (
                  <>
                    <a href="/login?next=%2Faccount" className="aven-nav-login" onClick={closeMenu}>
                      <MoveUpRight size={17} />
                      Log In
                    </a>

                    <a href="/signup?next=%2Faccount" className="aven-nav-signup" onClick={closeMenu}>
                      <FileText size={17} />
                      Sign Up
                    </a>
                  </>
                )}

                <a href="/login?next=%2Fapply" className="aven-nav-apply" onClick={closeMenu}>
                  Apply Now <ArrowUpRight size={15} />
                </a>
              </>
            )}
          </nav>
        </div>
      </header>

      <main>
        <section className="aven-opening">
          <div className="aven-opening-card">
            <div className="aven-opening-top">
              <span>SUPERMONEY FINANCE</span>
              <span className="aven-opening-edition">
                PERSONAL INSTALLMENT LOANS · APPLICATION INFORMATION
              </span>
            </div>

            <div className="aven-opening-content">
              <div className="aven-opening-copy">
                <div className="aven-overline">
                  <span />
                  PERSONAL INSTALLMENT LOANS
                </div>

                <h1>
                  Personal loans.
                  <br />
                  Clear steps.
                  <br />
                  <em>Informed choices.</em>
                </h1>

                <p>
                  Explore personal installment loan options for eligible
                  expenses, review illustrative repayment figures, and
                  understand the application process before you decide
                  whether to apply.
                </p>

                <div className="aven-opening-actions">
                  {!customer && (
                    <>
                      <a href="/login?next=%2Faccount" className="aven-opening-login">
                        <span className="aven-action-icon">
                          <MoveUpRight size={19} />
                        </span>
                        <span className="aven-action-copy">
                          <small>01</small>
                          <strong>Log In</strong>
                        </span>
                        <ArrowUpRight className="aven-action-arrow" size={17} />
                      </a>

                      <a href="/signup?next=%2Faccount" className="aven-opening-signup">
                        <span className="aven-action-icon">
                          <FileText size={19} />
                        </span>
                        <span className="aven-action-copy">
                          <small>02</small>
                          <strong>Sign Up</strong>
                        </span>
                        <ArrowUpRight className="aven-action-arrow" size={17} />
                      </a>
                    </>
                  )}

                  <a href={applyLink} className="aven-opening-apply">
                    <span className="aven-action-icon">
                      <CheckCircle2 size={19} />
                    </span>
                    <span className="aven-action-copy">
                      <small>{customer ? "01" : "03"}</small>
                      <strong>Apply Now</strong>
                    </span>
                    <ArrowUpRight className="aven-action-arrow" size={17} />
                  </a>
                </div>

                <div className="aven-opening-trust">
                  <ShieldCheck size={17} />
                  <span>
                    Review available information before submitting an application.
                  </span>
                </div>
              </div>

              <div className="aven-opening-art aven-opening-art-brand">
                <div className="aven-art-topline">
                  <span>THE SUPERMONEY PERSPECTIVE</span>
                  <span>01 / 03</span>
                </div>

                <div className="aven-art-main">
                  <div className="aven-preview-card aven-interest-card">
                    <div className="aven-preview-card-heading">
                      <span>THE SUPERMONEY FINANCE APPROACH</span>
                      <span className="aven-preview-status">FEATURE</span>
                    </div>

                    <div className="aven-preview-brand">
                      <img
                        src="/images/supermoney-logo.png"
                        alt="Supermoney Finance logo"
                        className="smf-feature-logo"
                      />
                      <Brand />
                    </div>

                    <div className="aven-interest-feature">
                      <span>ILLUSTRATIVE CALCULATOR FEATURE</span>
                      <strong>10<small>%</small></strong>
                      <h3>Flat interest</h3>
                      <p>
                        An illustrative flat-interest assumption used
                        in the loan calculator.
                      </p>
                    </div>

                    <div className="aven-preview-total">
                      <span>Explore estimated repayments</span>
                      <a href="#calculator">
                        Open calculator <ArrowUpRight size={15} />
                      </a>
                    </div>

                    <p>
                      Illustration only. Not an APR, loan offer or
                      guaranteed rate. Actual terms may differ.
                    </p>
                  </div>
                </div>

                <div className="aven-art-bottom">
                  <span>CLARITY · CONSIDERATION · PERSPECTIVE</span>
                  <ArrowUpRight size={20} />
                </div>
              </div>
            </div>

            <div className="aven-opening-bottom">
              <span>PERSONAL INSTALLMENT LOANS</span>
              <span>CLEAR APPLICATION INFORMATION</span>
              <span>
                SCROLL TO EXPLORE <ChevronDown size={14} />
              </span>
            </div>

            <div className="aven-opening-index">01 — SUPERMONEY</div>
          </div>
        </section>

        <section className="aven-loan-intro" id="personal-loans">
          <div className="aven-loan-container">
            <div className="aven-loan-heading">
              <div className="aven-overline">
                <span /> PERSONAL LOAN SERVICES
              </div>

              <h2>
                Financing information.
                <br />
                <em>Without the guesswork.</em>
              </h2>

              <p>
                Understand the personal installment loan process, explore
                illustrative payment estimates, and review the information
                that matters before you submit an application.
              </p>
            </div>

            <div className="aven-loan-grid">
              <article className="aven-loan-card aven-loan-card-featured aven-loan-card-options">
                <div className="aven-loan-card-top">
                  <span>01 / LOAN OPTIONS</span>
                  <span>PERSONAL FINANCING</span>
                </div>
                <div className="aven-loan-card-symbol"><Wallet size={25} /></div>
                <h3>Personal installment loans</h3>
                <p>
                  Explore a personal loan request for eligible expenses.
                  Available amounts, eligibility, rates and repayment terms
                  depend on applicable law and underwriting.
                </p>
                <a href="#calculator">Estimate a payment <ArrowUpRight size={16} /></a>
              </article>

              <article className="aven-loan-card aven-loan-card-repayment">
                <div className="aven-loan-card-top">
                  <span>02 / REPAYMENT</span>
                  <span>PLAN AHEAD</span>
                </div>
                <div className="aven-loan-card-symbol"><Calculator size={25} /></div>
                <h3>Understand repayment</h3>
                <p>
                  Use the illustrative calculator to explore how a requested
                  amount and repayment period affect an estimated payment.
                </p>
                <a href="#calculator">Open loan calculator <ArrowUpRight size={16} /></a>
              </article>

              <article className="aven-loan-card aven-loan-card-application">
                <div className="aven-loan-card-top">
                  <span>03 / APPLICATION</span>
                  <span>GUIDED PROCESS</span>
                </div>
                <div className="aven-loan-card-symbol"><FileText size={25} /></div>
                <h3>Know what to expect</h3>
                <p>
                  Review the application steps, provide requested details,
                  and check your information before submitting it for review.
                </p>
                <a href="#journey">View application steps <ArrowUpRight size={16} /></a>
              </article>

              <div className="aven-loan-note">
                <ShieldCheck size={21} />
                <div>
                  <strong>Clear information before you decide.</strong>
                  <p>
                    Submitting an application does not guarantee approval or an offer of credit.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="aven-statement">
          <div className="aven-statement-mark">“</div>
          <p>
            The right next step begins with
            <em> knowing where you stand.</em>
          </p>
          <span>THE SUPERMONEY PRINCIPLE</span>
        </section>

        <section className="aven-journey" id="journey">
          <div className="aven-journey-heading">
            <div>
              <div className="aven-overline">
                <span /> THE APPLICATION PROCESS
              </div>
              <h2>
                Know what to expect.
                <br />
                <em>From application to review.</em>
              </h2>
            </div>
            <p>
              A straightforward overview of the steps involved
              in submitting an application.
            </p>
          </div>

          <div className="aven-journey-list">
            {[
              ["01", "Explore", "Review the available information and use the calculator to explore illustrative figures.", "BEGIN WITH INFORMATION"],
              ["02", "Apply", "Complete the guided application and provide the requested personal and financial details.", "SHARE YOUR DETAILS"],
              ["03", "Review", "Review your information before submitting your application for consideration.", "CHECK BEFORE SUBMITTING"],
              ["04", "Await a decision", "The submitted information is reviewed. An application does not guarantee approval.", "APPLICATION REVIEW"],
            ].map(([number, title, description, label], index) => (
              <article className="aven-journey-item" key={number}>
                <span className="aven-journey-number">{number}</span>
                <div className="aven-journey-icon">
                  {index === 0 ? <FileText /> : index === 1 ? <ShieldCheck /> : index === 2 ? <CheckCircle2 /> : <Clock3 />}
                </div>
                <div className="aven-journey-copy">
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
                <span className="aven-journey-end">{label}</span>
              </article>
            ))}
          </div>
        </section>

        <div className="aven-calculator-shell" id="calculator">
          <div className="aven-calculator-wrap">
            <LoanCalculator />
          </div>
          <p className="aven-calculator-disclaimer">
            Calculator figures are illustrative only and are not an offer
            of credit, a loan approval or a guarantee of available terms.
            Actual terms depend on underwriting and applicable law.
          </p>
        </div>

        <section className="aven-values">
          <div className="aven-values-left">
            <div className="aven-overline aven-overline-light">
              <span /> A CLEARER APPLICATION EXPERIENCE
            </div>
            <h2>
              Less uncertainty.
              <br />
              <em>More understanding.</em>
            </h2>
            <p>
              Every part of the experience is intended to help
              you understand what comes next.
            </p>
            <a href={applyLink} className="aven-button-light">
              Begin your application <ArrowUpRight size={17} />
            </a>
          </div>

          <div className="aven-values-right">
            {[
              ["01", "Loan information first", "Review product information, eligibility requirements and applicable disclosures."],
              ["02", "A guided application", "Complete each section with clear prompts and organised fields."],
              ["03", "Review before submitting", "Check your personal and financial details before submission."],
              ["04", "Application review", "Submitted applications are reviewed by Supermoney Finance, subject to applicable requirements."],
            ].map(([number, title, description]) => (
              <div className="aven-value" key={number}>
                <span>{number}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="aven-faq" id="questions">
          <div className="aven-faq-heading">
            <div className="aven-section-index">
              <span>03</span>
              <span>PERSONAL LOAN FAQs</span>
            </div>
            <h2>
              A little more
              <br />
              <em>clarity.</em>
            </h2>
            <p>
              A few things you may want to know before
              exploring an application.
            </p>
          </div>

          <div className="aven-faq-list">
            {faqs.map((faq, index) => (
              <article
                className={`aven-faq-item ${openFaq === index ? "is-open" : ""}`}
                key={faq.q}
              >
                <button
                  type="button"
                  onClick={() => setOpenFaq(openFaq === index ? -1 : index)}
                  aria-expanded={openFaq === index}
                >
                  <span className="aven-faq-number">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="aven-faq-question">{faq.q}</span>
                  <span className="aven-faq-toggle">
                    {openFaq === index ? "−" : "+"}
                  </span>
                </button>
                {openFaq === index && (
                  <p className="aven-faq-answer">{faq.a}</p>
                )}
              </article>
            ))}
          </div>
        </section>

        <section className="aven-final-cta">
          <div className="aven-final-decoration">S</div>
          <div className="aven-final-content">
            <span>PERSONAL LOAN APPLICATION</span>
            <h2>
              Take the next step
              <br />
              <em>when you're ready.</em>
            </h2>
            <p>
              Explore the process and review the information
              before deciding whether to apply.
            </p>
            <a href={applyLink} className="aven-button-primary">
              Start an application <ArrowUpRight size={18} />
            </a>
          </div>
        </section>
      </main>

      <footer className="aven-footer">
        <div className="aven-footer-main">
          <div className="aven-footer-brand">
            <Brand />
            <p>
              Personal installment loans with clear terms and a straightforward process.
              Built around clarity at every step.
            </p>
          </div>

          <div className="aven-footer-column">
            <span>EXPLORE</span>
            <a href="#personal-loans">Our approach</a>
            <a href="#journey">The process</a>
            <a href="#calculator">Loan calculator</a>
            <a href={applyLink}>Apply now</a>
          </div>

          <div className="aven-footer-column">
            <span>YOUR ACCOUNT</span>
            {customer ? (
              <>
                <a href="/account">My account</a>
                <button type="button" onClick={onLogout}>Log out</button>
              </>
            ) : (
              <>
                <a href="/login?next=%2Faccount">Log in</a>
                <a href="/signup?next=%2Faccount">Create account</a>
              </>
            )}
          </div>

          <div className="aven-footer-column">
            <span>INFORMATION</span>
            <a href="#questions">FAQs</a>
            <a href="/privacy-policy">Privacy policy</a>
            <a href="/terms-and-conditions">Terms &amp; conditions</a>
          </div>
        </div>

        <div className="aven-footer-badges">
          <div className="aven-footer-badges-heading">
            <span>OUR COMMITMENT</span>
            <p>Building confidence through clarity and responsible service.</p>
          </div>
          <div className="aven-footer-badges-row">
            <img src="/images/direct-lender.png" alt="Direct Lender badge" />
            <img src="/images/ola-alliance.png" alt="OLA Alliance badge" />
            <img src="/images/great-place-to-work.png" alt="Great Place to Work badge" />
            <img src="/images/bbb-a-plus.png" alt="BBB A+ badge" />
            <img src="/images/official-sponsor.png" alt="Official Sponsor badge" />
          </div>
        </div>

        <div className="aven-footer-disclosure">
          Supermoney Finance is a developing lending platform. All loan amounts,
          repayment periods and calculator examples are illustrative
          and subject to applicable law, licensing, underwriting and
          final disclosures. Applying does not guarantee approval.
          Do not submit an application unless the product is legally
          available in your state.
        </div>

        <div className="aven-footer-bottom">
          <span>
            © {new Date().getFullYear()} Supermoney Finance. All rights reserved.
          </span>
          <span>PERSONAL LOANS · REPAYMENT · APPLICATIONS</span>
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
          >
            BACK TO TOP <MoveUpRight size={13} />
          </a>
        </div>
      </footer>
    </div>
  );
}

/* APP ROUTES AND CUSTOMER SESSION */

export default function App() {
  const [customer, setCustomer] = useState(null);

  useEffect(() => {
    let active = true;

    async function checkCustomerSession() {
      try {
        const response = await fetch(`${API}/customer/session`, {
          method: "GET",
          credentials: "include",
        });

        const data = await response.json();

        if (active && response.ok && data.authenticated) {
          setCustomer(data.customer);
        } else if (active) {
          setCustomer(null);
        }
      } catch (error) {
        console.error("Customer session check failed:", error);

        if (active) {
          setCustomer(null);
        }
      }
    }

    checkCustomerSession();

    return () => {
      active = false;
    };
  }, []);

  async function handleLogout() {
    try {
      const response = await fetch(`${API}/customer/logout`, {
        method: "POST",
        credentials: "include",
      });

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        alert(data.message || "Unable to log out. Please try again.");
        return;
      }

      setCustomer(null);
      window.location.href = "/";
    } catch (error) {
      console.error("Customer logout failed:", error);
      alert("Unable to log out. Please try again.");
    }
  }

  const path =
    window.location.pathname.toLowerCase().replace(/\/+$/, "") || "/";

  // ADMIN LOGIN / DASHBOARD ROUTE
  if (path === "/supermoney-control") {
    return <Admin />;
  }

  if (path === "/apply") return <LoanApplication />;

  if (
    ["/login", "/signup", "/forgot-password", "/reset-password"].includes(path)
  ) {
    return <CustomerAuth />;
  }

  if (path === "/account") return <CustomerAccount />;
  if (path === "/privacy-policy") return <PrivacyPolicy />;
  if (path === "/terms-and-conditions") return <TermsAndConditions />;

  return <Home customer={customer} onLogout={handleLogout} />;
}
