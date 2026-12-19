import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../store";

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          action?: string;
          theme?: "dark" | "light" | "auto";
          size?: "normal" | "compact" | "flexible";
          callback?: (token: string) => void;
          "expired-callback"?: () => void;
          "error-callback"?: () => void;
        }
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId?: string) => void;
    };
  }
}

let turnstileScriptPromise: Promise<void> | null = null;
let cachedConfigPromise: Promise<{ sitekey: string | null; enforce: boolean }> | null = null;

function loadTurnstileScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.turnstile) return Promise.resolve();
  if (!turnstileScriptPromise) {
    turnstileScriptPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[src^="https://challenges.cloudflare.com/turnstile/v0/api.js"]'
      );
      if (existing) {
        existing.addEventListener("load", () => resolve(), { once: true });
        existing.addEventListener("error", () => reject(new Error("Turnstile script failed")), { once: true });
        return;
      }
      const script = document.createElement("script");
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Turnstile script failed"));
      document.head.appendChild(script);
    });
  }
  return turnstileScriptPromise;
}

function getTurnstileConfig(): Promise<{ sitekey: string | null; enforce: boolean }> {
  if (!cachedConfigPromise) {
    cachedConfigPromise = apiRequest<{ sitekey?: string | null; enforce?: boolean }>("/api/security/turnstile-config")
      .then((res) => ({ sitekey: res.sitekey ?? null, enforce: Boolean(res.enforce) }))
      .catch(() => ({ sitekey: null, enforce: false }));
  }
  return cachedConfigPromise;
}

export function TurnstileWidget({
  action,
  resetKey,
  onTokenChange,
}: {
  action: string;
  resetKey: number;
  onTokenChange: (token: string) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetIdRef = useRef<string | null>(null);
  const onTokenRef = useRef(onTokenChange);
  onTokenRef.current = onTokenChange;

  const [sitekey, setSitekey] = useState<string | null>(null);
  const [enforce, setEnforce] = useState(false);

  useEffect(() => {
    let active = true;
    getTurnstileConfig().then((cfg) => {
      if (!active) return;
      setSitekey(cfg.sitekey);
      setEnforce(cfg.enforce);
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!sitekey || !enforce || !containerRef.current) return;
    let cancelled = false;

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return;
        if (widgetIdRef.current) {
          window.turnstile.remove(widgetIdRef.current);
          widgetIdRef.current = null;
        }
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey,
          action,
          theme: "dark",
          size: "flexible",
          callback: (token) => onTokenRef.current(token),
          "expired-callback": () => onTokenRef.current(""),
          "error-callback": () => onTokenRef.current(""),
        });
      })
      .catch(() => {
        onTokenRef.current("");
      });

    return () => {
      cancelled = true;
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current);
        } catch {
          // Ignore teardown errors
        }
        widgetIdRef.current = null;
      }
    };
  }, [sitekey, enforce, action]);

  // Reset single-use Turnstile token after each submission attempt
  useEffect(() => {
    if (resetKey === 0) return;
    onTokenRef.current("");
    if (widgetIdRef.current && window.turnstile) {
      try {
        window.turnstile.reset(widgetIdRef.current);
      } catch {
        // Ignore reset errors
      }
    }
  }, [resetKey]);

  if (!sitekey || !enforce) return null;

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 4,
        padding: "6px 0",
      }}
    >
      <div style={{ fontSize: 10, color: "#94a3b8" }}>🛡️ Cloudflare Turnstile 无感人机保护</div>
      <div ref={containerRef} />
    </div>
  );
}
