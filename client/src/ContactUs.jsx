
import React, { useState } from "react";
import { Menu, X, ArrowUpRight, Calculator, MapPin } from "lucide-react";
import Brand from "./Brand.jsx";
import "./ContactUs.css";

function ContactUs() {
  const [menuOpen, setMenuOpen] = useState(false);
  const closeMenu = () => setMenuOpen(false);

  return (
    <div className="aven-page smf-theme contact-page">
      <div className="aven-announcement">
        <span>SUPERMONEY FINANCE</span>
        <span>
          Personal installment loans with clear terms and a straightforward process
        </span>
        <a href="/#personal-loans">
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
            <a href="/#personal-loans" onClick={closeMenu}>
              Our approach
            </a>

            <a href="/#journey" onClick={closeMenu}>
              How it works
            </a>

            <a href="/#calculator" className="aven-nav-calculator" onClick={closeMenu}>
              <Calculator size={15} />
              Calculator
            </a>

            <a href="/contact-us" className="aven-nav-contact" onClick={closeMenu}>
              Contact us
            </a>

            <a href="/#questions" onClick={closeMenu}>
              FAQs
            </a>

            <a href="/login?next=%2Fapply" className="aven-nav-apply" onClick={closeMenu}>
              Apply Now <ArrowUpRight size={15} />
            </a>
          </nav>
        </div>
      </header>

      <main className="contact-container">
        <div className="contact-intro">
          <span className="contact-label">SUPERMONEY FINANCE</span>
          <h1>Contact Us</h1>
          <p>
            Find our company office at the address below.
          </p>
        </div>

        <section className="contact-address-section">
          <div className="contact-address-icon">
            <MapPin size={25} />
          </div>

          <span className="contact-small-label">OUR COMPANY ADDRESS</span>
          <h2>Visit Our Office</h2>

          <address>
            1551 N Tustin Ave, Suite 760,
            <br />
            Santa Ana, CA 92705,
            <br />
            United States
          </address>
        </section>

        <footer className="contact-footer">
          <p>&#169; {new Date().getFullYear()} Supermoney Finance. All rights reserved.</p>
        </footer>
      </main>
    </div>
  );
}

export default ContactUs;
