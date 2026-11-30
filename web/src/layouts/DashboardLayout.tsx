import React, { useState, useEffect, useRef } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Sidebar } from "../components/Sidebar";
import { Header } from "../components/Header";
import { api } from "../lib/api";
import { useAuth } from "../context/AuthContext";

export const DashboardLayout: React.FC = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [pendingCount, setPendingCount] = useState<number>(0);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);

  // Poll pending vehicle approvals count
  useEffect(() => {
    if (!user) return;
    const fetchPendingCount = async () => {
      try {
        const res = await api.getPendingVehicles();
        setPendingCount(res.data?.length || 0);
      } catch {
        // ignore background poll errors
      }
    };

    fetchPendingCount();
    const interval = setInterval(fetchPendingCount, 15000);
    return () => clearInterval(interval);
  }, [user]);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileNavOpen) return;

    document.querySelector<HTMLElement>(".dashboard-sidebar a")?.focus();
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileNavOpen(false);
        menuButtonRef.current?.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [mobileNavOpen]);

  const getHeaderProps = () => {
    switch (location.pathname) {
      case "/gate-feed":
        return {
          title: "Live Gate Activity Stream",
          subtitle: "Real-time ANPR camera reads and QR code verifications at barrier",
        };
      case "/approvals":
        return {
          title: "Vehicle Registration Approvals",
          subtitle: "Review applications and authorize encrypted digital passes",
        };
      case "/blacklist":
        return {
          title: "Security Blacklist Registry",
          subtitle: "Barred plates and restricted campus entry alerts",
        };
      case "/reports":
        return {
          title: "Access Reports & Security Analytics",
          subtitle: "Peak-hour distributions, channel audits, unauthorized attempt analysis, and data exports",
        };
      case "/":
      case "/overview":
      default:
        return {
          title: "Main Gate Telemetry & Analytics",
          subtitle: "Live surveillance, access metrics, and security overview",
        };
    }
  };

  const headerProps = getHeaderProps();

  return (
    <div className="dashboard-shell" style={{ display: "flex", minHeight: "100vh", background: "var(--bg-primary)" }}>
      {/* Sidebar Navigation */}
      {mobileNavOpen && (
        <button
          type="button"
          className="dashboard-nav-backdrop"
          aria-label="Dismiss navigation overlay"
          onClick={() => {
            setMobileNavOpen(false);
            menuButtonRef.current?.focus();
          }}
        />
      )}
      <Sidebar
        pendingApprovalsCount={pendingCount}
        mobileOpen={mobileNavOpen}
        onNavigate={() => {
          setMobileNavOpen(false);
          menuButtonRef.current?.focus();
        }}
      />

      {/* Main Content Area */}
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <Header
          title={headerProps.title}
          subtitle={headerProps.subtitle}
          onMenuClick={() => setMobileNavOpen((open) => !open)}
          menuExpanded={mobileNavOpen}
          menuButtonRef={menuButtonRef}
        />

        <main style={{ flex: 1 }}>
          <Outlet />
        </main>
      </div>
    </div>
  );
};
