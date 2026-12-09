import React from "react";
import superMoneyLogo from "./assets/Supermoney logo.png";

export default function Brand({ compact = false }) {
  return (
    <a
      className={`brand ${compact ? "brand-compact" : ""}`}
      href="/"
      aria-label="Super Money Funds home"
    >
      <img
        src={superMoneyLogo}
        alt="Super Money Funds"
        className="brand-logo"
      />
    </a>
  );
}
