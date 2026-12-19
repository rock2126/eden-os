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
 * Responsive two-tier header prevents title/subtitle vertical squashing on narrow mobile viewports.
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
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="hud-glass-strong animate-in modal-dialog"
        style={{
          width,
          borderColor: `${accent}44`,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-drag-handle" onClick={onClose} />
        {/* Top Accent Rail */}
        <div
          style={{
            height: 2,
            width: "100%",
            background: `linear-gradient(90deg, ${accent}, rgba(99, 102, 241, 0.55), transparent)`,
            flexShrink: 0,
          }}
        />

        {/* Modal Header: Top row always gives title full width + anchored close button; headerRight wraps cleanly on mobile */}
        <div className="modal-header">
          <div className="modal-header-row">
            <div className="modal-header-title-wrap">
              {icon && (
                <div
                  className="modal-header-icon"
                  style={{
                    background: `${accent}1f`,
                    border: `1px solid ${accent}48`,
                    color: accent,
                  }}
                >
                  {icon}
                </div>
              )}
              <div className="modal-header-text">
                <h2 className="modal-header-title">{title}</h2>
                {subtitle && <div className="modal-header-subtitle">{subtitle}</div>}
              </div>
            </div>

            <div className="modal-header-controls">
              {headerRight && <div className="modal-header-extra modal-header-extra-desktop">{headerRight}</div>}
              <button
                onClick={onClose}
                title="关闭 (Esc)"
                aria-label="关闭弹窗"
                className="modal-close-btn"
              >
                <span className="kbd-hint">ESC</span>
                <X size={15} />
              </button>
            </div>
          </div>

          {headerRight && <div className="modal-header-extra modal-header-extra-mobile">{headerRight}</div>}
        </div>

        {/* Scrollable Content */}
        <div className="hud-scroll modal-body">{children}</div>
      </div>
    </div>
  );
}
