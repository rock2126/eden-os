import type { ReactNode } from "react";
import { X } from "lucide-react";

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: ReactNode;
  icon?: ReactNode;
  accent?: string;
  headerRight?: ReactNode;
  width?: string;
  children: ReactNode;
}

/**
 * Unified industrial-grade modal chrome used across all civilization panels.
 * Ensures consistent typography, glass elevation, borders, keyboard ESC hint, and scroll ergonomics.
 */
export function ModalShell({
  open,
  onClose,
  title,
  subtitle,
  icon,
  accent = "#38bdf8",
  headerRight,
  width = "min(1020px, 94vw)",
  children,
}: ModalShellProps) {
  if (!open) return null;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 55,
        background: "rgba(2, 6, 23, 0.72)",
        backdropFilter: "blur(10px)",
        WebkitBackdropFilter: "blur(10px)",
        display: "grid",
        placeItems: "center",
        padding: 18,
      }}
      onClick={onClose}
    >
      <div
        className="hud-glass-strong animate-in"
        style={{
          width,
          maxHeight: "88vh",
          borderRadius: 18,
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
          borderColor: `${accent}44`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Accent Rail */}
        <div
          style={{
            height: 2,
            width: "100%",
            background: `linear-gradient(90deg, ${accent}, rgba(99, 102, 241, 0.55), transparent)`,
            flexShrink: 0,
          }}
        />

        {/* Modal Header */}
        <div
          style={{
            padding: "14px 18px",
            borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
            background: "rgba(15, 23, 42, 0.45)",
            flexShrink: 0,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 11, minWidth: 0 }}>
            {icon && (
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: `${accent}1f`,
                  border: `1px solid ${accent}48`,
                  display: "grid",
                  placeItems: "center",
                  color: accent,
                  flexShrink: 0,
                }}
              >
                {icon}
              </div>
            )}
            <div style={{ minWidth: 0 }}>
              <h2 style={{ fontSize: 16, fontWeight: 800, color: "#f8fafc", letterSpacing: "-0.01em" }}>{title}</h2>
              {subtitle && <div style={{ fontSize: 11, color: "#94a3b8", marginTop: 2 }}>{subtitle}</div>}
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {headerRight}
            <button
              onClick={onClose}
              title="关闭 (Esc)"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                background: "rgba(255, 255, 255, 0.06)",
                color: "#cbd5e1",
                borderRadius: 9,
                padding: "6px 9px",
                border: "1px solid rgba(255, 255, 255, 0.1)",
                fontSize: 11,
              }}
            >
              <span className="kbd-hint">ESC</span>
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div
          className="hud-scroll"
          style={{
            padding: 18,
            display: "flex",
            flexDirection: "column",
            gap: 14,
            flex: 1,
          }}
        >
          {children}
        </div>
      </div>
    </div>
  );
}
