import { useEffect } from "react";
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from "lucide-react";
import { useEdenStore, type ToastTone } from "../store";

const TONE_STYLE: Record<ToastTone, { border: string; accent: string; icon: React.ReactNode }> = {
  success: {
    border: "rgba(52, 211, 153, 0.5)",
    accent: "#34d399",
    icon: <CheckCircle2 size={14} color="#34d399" />,
  },
  error: {
    border: "rgba(251, 113, 133, 0.55)",
    accent: "#fb7185",
    icon: <XCircle size={14} color="#fb7185" />,
  },
  warn: {
    border: "rgba(250, 204, 21, 0.5)",
    accent: "#facc15",
    icon: <AlertTriangle size={14} color="#facc15" />,
  },
  info: {
    border: "rgba(56, 189, 248, 0.45)",
    accent: "#38bdf8",
    icon: <Info size={14} color="#38bdf8" />,
  },
};

export function ToastStack() {
  const toasts = useEdenStore((s) => s.toasts);
  const dismissToast = useEdenStore((s) => s.dismissToast);

  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = window.setInterval(() => {
      const now = Date.now();
      for (const t of useEdenStore.getState().toasts) {
        if (now - t.createdAt >= 4800) {
          dismissToast(t.id);
        }
      }
    }, 600);
    return () => window.clearInterval(timer);
  }, [toasts.length, dismissToast]);

  if (toasts.length === 0) return null;

  return (
    <div
      style={{
        position: "fixed",
        bottom: 84,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 65,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 7,
        pointerEvents: "none",
        maxWidth: "min(620px, 90vw)",
      }}
    >
      {toasts.map((item) => {
        const meta = TONE_STYLE[item.tone];
        return (
          <div
            key={item.id}
            className="hud-glass-strong animate-in"
            style={{
              pointerEvents: "auto",
              display: "flex",
              alignItems: "center",
              gap: 9,
              padding: "8px 12px 8px 13px",
              borderRadius: 12,
              borderColor: meta.border,
              fontSize: 12,
              fontWeight: 600,
              color: "#f8fafc",
              lineHeight: 1.4,
            }}
          >
            <span style={{ flexShrink: 0, display: "grid", placeItems: "center" }}>{meta.icon}</span>
            <span>{item.message}</span>
            <button
              onClick={() => dismissToast(item.id)}
              style={{
                background: "transparent",
                color: "#64748b",
                padding: 2,
                display: "grid",
                placeItems: "center",
                flexShrink: 0,
              }}
            >
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
