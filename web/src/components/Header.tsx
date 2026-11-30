import React, { useState, useEffect } from "react";
import { Clock, Menu, QrCode, Video, X } from "lucide-react";

interface HeaderProps {
  title: string;
  subtitle?: string;
  onMenuClick: () => void;
  menuExpanded: boolean;
  menuButtonRef: React.RefObject<HTMLButtonElement | null>;
}

export const Header: React.FC<HeaderProps> = ({
  title,
  subtitle,
  onMenuClick,
  menuExpanded,
  menuButtonRef,
}) => {
  const [time, setTime] = useState(new Date().toLocaleTimeString());

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(new Date().toLocaleTimeString());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <header
      className="dashboard-header"
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "20px 32px",
        borderBottom: "1px solid var(--border-subtle)",
        background: "rgba(0, 26, 56, 0.85)",
        backdropFilter: "blur(12px)",
        position: "sticky",
        top: 0,
        zIndex: 10,
      }}
    >
      <button
        ref={menuButtonRef}
        type="button"
        className="dashboard-menu-button"
        onClick={onMenuClick}
        aria-label={menuExpanded ? "Close navigation" : "Open navigation"}
        aria-expanded={menuExpanded}
        aria-controls="dashboard-navigation"
      >
        {menuExpanded ? (
          <X size={20} aria-hidden="true" />
        ) : (
          <Menu size={20} aria-hidden="true" />
        )}
      </button>
      <div className="dashboard-header-title">
        <h1 style={{ fontSize: "1.5rem", fontWeight: 700, margin: 0 }}>
          {title}
        </h1>
        {subtitle && (
          <p
            style={{
              fontSize: "0.85rem",
              color: "var(--text-muted)",
              marginTop: "3px",
            }}
          >
            {subtitle}
          </p>
        )}
      </div>

      <div className="dashboard-header-tools">
        <div
          className="dashboard-system-status"
          role="group"
          aria-label="System status"
        >
          <div className="dashboard-system-status-item">
            <Video size={14} color="#10b981" aria-hidden="true" />
            <span>Main Gate ANPR</span>
            <strong className="status-online">ONLINE</strong>
          </div>
          <span className="dashboard-status-divider" aria-hidden="true" />
          <div className="dashboard-system-status-item">
            <QrCode size={14} color="var(--primary)" aria-hidden="true" />
            <span>QR Engine</span>
            <strong className="status-ready">READY</strong>
          </div>
        </div>
        <time
          className="dashboard-clock"
          style={{
            display: "flex",
            alignItems: "center",
            gap: "8px",
            background: "var(--bg-elevated)",
            border: "1px solid var(--border-subtle)",
            padding: "8px 14px",
            borderRadius: "8px",
            fontFamily: "var(--font-mono)",
            fontSize: "0.85rem",
            fontWeight: 600,
            color: "var(--text-main)",
          }}
        >
          <Clock size={15} color="var(--primary)" aria-hidden="true" />
          <span>{time}</span>
        </time>
      </div>
    </header>
  );
};
