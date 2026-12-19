import type { Context, MiddlewareHandler } from "hono";
import type { Env } from "../env";
import { recordEconomyMetric } from "./ledger";

export type WafMode = "enforce" | "log" | "off";
export type RouteRiskTier = "tier1_critical" | "tier2_write" | "tier3_realtime_sync" | "tier4_read";

export interface TierLimitPolicy {
  tier: RouteRiskTier;
  limit: number;
  windowMs: number;
  maxBodyBytes: number;
  description: string;
}

export const WAF_POLICY_VERSION = "2026.12.19-v1";

export const TIER_POLICIES: Record<RouteRiskTier, TierLimitPolicy> = {
  tier1_critical: {
    tier: "tier1_critical",
    limit: 10,
    windowMs: 60_000,
    maxBodyBytes: 32_768,
    description: "高成本/核心状态变更接口（开拓新地图、创建分身、Browser 冲浪、发布悬赏/微店、宏观气象）",
  },
  tier2_write: {
    tier: "tier2_write",
    limit: 40,
    windowMs: 60_000,
    maxBodyBytes: 16_384,
    description: "常规 AI/社交/经济写接口（推演、对话互动、反思、MCP、农庄/手工/建房、议会法庭）",
  },
  tier3_realtime_sync: {
    tier: "tier3_realtime_sync",
    limit: 90,
    windowMs: 60_000,
    maxBodyBytes: 8_192,
    description: "高频轻量状态同步接口（分身实时漫步坐标同步、点赞）",
  },
  tier4_read: {
    tier: "tier4_read",
    limit: 240,
    windowMs: 60_000,
    maxBodyBytes: 4_096,
    description: "公开只读查询与健康检查接口（快照、记忆、认知日程、媒体）",
  },
};

export interface VirtualPatchHit {
  ruleId: string;
  reason: string;
  status: 403 | 413;
}

export interface WafTelemetryState {
  startedAt: number;
  totalChecked: number;
  totalBlocked: number;
  totalSimulated: number;
  totalRateLimited: number;
  ruleHits: Record<string, number>;
  recentEvents: Array<{
    at: number;
    ruleId: string;
    path: string;
    method: string;
    action: "block" | "log" | "rate_limit";
    reason: string;
  }>;
}

const telemetry: WafTelemetryState = {
  startedAt: Date.now(),
  totalChecked: 0,
  totalBlocked: 0,
  totalSimulated: 0,
  totalRateLimited: 0,
  ruleHits: {},
  recentEvents: [],
};

// Sliding-window per-isolate buckets (key: `${ip}:${tier}`)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

const SSRF_HOST_RE =
  /(?:https?:\/\/|file:\/\/|gopher:\/\/|dict:\/\/)(?:localhost|127(?:\.\d{1,3}){3}|0\.0\.0\.0|\[::1\]|169\.254\.169\.254|metadata\.google\.internal|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[0-1])(?:\.\d{1,3}){2})/i;
const TRAVERSAL_RE = /(?:\.\.[\\/]|%2e%2e|%252e%252e|\/etc\/passwd|\/\.env\b|\/\.git\b)/i;
const XSS_SQLI_RE =
  /(?:<\s*script\b|javascript\s*:|on(?:error|load)\s*=|\bunion\s+(?:all\s+)?select\b|;\s*drop\s+table\b|\bor\s+1\s*=\s*1\b)/i;

export function classifyRouteTier(method: string, pathname: string): RouteRiskTier {
  const m = method.toUpperCase();
  if (m === "GET" || m === "HEAD" || m === "OPTIONS") {
    return "tier4_read";
  }

  if (
    pathname === "/api/world/expand" ||
    pathname === "/api/human-avatar/join" ||
    pathname === "/api/actions/browse" ||
    pathname === "/api/bounties" ||
    pathname === "/api/services/publish" ||
    pathname === "/api/world/macro"
  ) {
    return "tier1_critical";
  }

  if (pathname === "/api/human-avatar/move" || /^\/api\/social\/posts\/[^/]+\/like$/.test(pathname)) {
    return "tier3_realtime_sync";
  }

  return "tier2_write";
}

export function inspectVirtualPatches(params: {
  method: string;
  pathname: string;
  search: string;
  bodyText?: string;
  maxBodyBytes: number;
}): VirtualPatchHit | null {
  const { pathname, search, bodyText = "", maxBodyBytes } = params;

  if (bodyText.length > maxBodyBytes) {
    return {
      ruleId: "VP-004-OVERSIZED-BODY",
      reason: `Request body (${bodyText.length} bytes) exceeds tier limit (${maxBodyBytes} bytes)`,
      status: 413,
    };
  }

  const decodedUrl = `${pathname}${search}`;
  if (TRAVERSAL_RE.test(decodedUrl)) {
    return {
      ruleId: "VP-002-TRAVERSAL-PROBE",
      reason: "Blocked directory traversal or sensitive dotfile probe in request URI",
      status: 403,
    };
  }

  // SSRF virtual patch across URL parameters & JSON payload (especially /api/actions/browse)
  if (SSRF_HOST_RE.test(decodedUrl) || (bodyText && SSRF_HOST_RE.test(bodyText))) {
    return {
      ruleId: "VP-001-SSRF-PRIVATE-HOST",
      reason: "Blocked SSRF attempt targeting private network, loopback, or cloud metadata endpoint",
      status: 403,
    };
  }

  // Skip generic XSS/SQLi body check on /api/services/publish because Code Mode validates JS source separately
  const isCodePublish = pathname === "/api/services/publish";
  if (XSS_SQLI_RE.test(decodedUrl) || (!isCodePublish && bodyText && XSS_SQLI_RE.test(bodyText))) {
    return {
      ruleId: "VP-003-INJECTION-PROBE",
      reason: "Blocked high-confidence SQLi/XSS injection signature",
      status: 403,
    };
  }

  return null;
}

export function checkSlidingRateLimit(
  ip: string,
  tier: RouteRiskTier,
  now = Date.now()
): { allowed: boolean; limit: number; remaining: number; resetAt: number } {
  const policy = TIER_POLICIES[tier];
  const key = `${ip}:${tier}`;

  // Opportunistic cleanup to keep isolate memory bounded
  if (rateBuckets.size > 4000) {
    for (const [k, b] of rateBuckets) {
      if (b.resetAt <= now) rateBuckets.delete(k);
    }
  }

  let bucket = rateBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + policy.windowMs };
    rateBuckets.set(key, bucket);
  }

  bucket.count += 1;
  const allowed = bucket.count <= policy.limit;
  const remaining = Math.max(0, policy.limit - bucket.count);
  return { allowed, limit: policy.limit, remaining, resetAt: bucket.resetAt };
}

export function resetWafRateBucketsForTests(): void {
  rateBuckets.clear();
}

function recordWafEvent(
  env: Env,
  ruleId: string,
  path: string,
  method: string,
  action: "block" | "log" | "rate_limit",
  reason: string
): void {
  telemetry.ruleHits[ruleId] = (telemetry.ruleHits[ruleId] ?? 0) + 1;
  if (action === "block") telemetry.totalBlocked += 1;
  else if (action === "rate_limit") telemetry.totalRateLimited += 1;
  else telemetry.totalSimulated += 1;

  telemetry.recentEvents.unshift({ at: Date.now(), ruleId, path, method, action, reason });
  if (telemetry.recentEvents.length > 25) telemetry.recentEvents.length = 25;

  recordEconomyMetric(env, `waf_${action}`, 1, ruleId);
}

function applySecurityHeaders(c: Context<{ Bindings: Env }>, mode: WafMode): void {
  c.header("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  c.header("X-Content-Type-Options", "nosniff");
  c.header("X-Frame-Options", "DENY");
  c.header("Referrer-Policy", "strict-origin-when-cross-origin");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  c.header("X-Eden-WAF-Mode", mode);
}

export function getWafProgramStatus(env: Env) {
  const mode: WafMode = env.EDEN_WAF_MODE ?? "enforce";
  return {
    ok: true,
    policyVersion: WAF_POLICY_VERSION,
    mode,
    architecture: {
      layer1Edge: {
        zone: "vtstrade.com",
        host: "eden.vtstrade.com",
        tlsMinVersion: "1.2",
        alwaysUseHttps: true,
        managedFreeRuleset: true,
        edgeRateLimit: "60 req / 10s per IP (/api/*)",
        customRules: [
          "EdenOS WAF #1: scanners, probe paths, traversal/injection & illegal HTTP methods",
          "EdenOS WAF #2: privileged /api/internal/* & /api/health/ai admin token gate",
        ],
      },
      layer2Worker: {
        virtualPatches: [
          "VP-001-SSRF-PRIVATE-HOST",
          "VP-002-TRAVERSAL-PROBE",
          "VP-003-INJECTION-PROBE",
          "VP-004-OVERSIZED-BODY",
          "VP-005-PRIVILEGED-ADMIN-GATE",
        ],
        tiers: TIER_POLICIES,
      },
    },
    telemetry: {
      startedAt: telemetry.startedAt,
      totalChecked: telemetry.totalChecked,
      totalBlocked: telemetry.totalBlocked,
      totalRateLimited: telemetry.totalRateLimited,
      totalSimulated: telemetry.totalSimulated,
      ruleHits: telemetry.ruleHits,
      recentEvents: telemetry.recentEvents.slice(0, 10),
    },
  };
}

/**
 * Hono Security Headers Middleware (applies to ALL responses on eden.vtstrade.com).
 */
export const securityHeadersMiddleware: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  const mode: WafMode = c.env.EDEN_WAF_MODE ?? "enforce";
  await next();
  applySecurityHeaders(c, mode);
};

/**
 * Layer-2 Application WAF, Virtual Patching & Risk-Tiered Rate Limiting Middleware for /api/*.
 */
export const wafGuardMiddleware: MiddlewareHandler<{ Bindings: Env }> = async (c, next) => {
  const mode: WafMode = c.env.EDEN_WAF_MODE ?? "enforce";
  if (mode === "off" || c.req.method === "OPTIONS") {
    return next();
  }

  telemetry.totalChecked += 1;
  const url = new URL(c.req.url);
  const method = c.req.method.toUpperCase();
  const pathname = url.pathname;
  const ip = c.req.header("cf-connecting-ip") ?? c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";

  // VP-005: Defense-in-depth token verification on privileged internal routes when EDEN_ADMIN_TOKEN is set
  if (
    c.env.EDEN_ADMIN_TOKEN &&
    (pathname.startsWith("/api/internal/") || pathname === "/api/health/ai")
  ) {
    const provided = c.req.header("x-eden-admin-token") ?? "";
    if (provided !== c.env.EDEN_ADMIN_TOKEN) {
      recordWafEvent(c.env, "VP-005-PRIVILEGED-ADMIN-GATE", pathname, method, mode === "enforce" ? "block" : "log", "Missing or invalid X-Eden-Admin-Token");
      if (mode === "enforce") {
        applySecurityHeaders(c, mode);
        return c.json({ error: "Forbidden by EdenOS WAF (VP-005)", ruleId: "VP-005-PRIVILEGED-ADMIN-GATE" }, 403);
      }
      c.header("X-Eden-WAF-Simulated-Action", "block:VP-005-PRIVILEGED-ADMIN-GATE");
    }
  }

  // Risk-tiered rate limiting
  const tier = classifyRouteTier(method, pathname);
  const policy = TIER_POLICIES[tier];
  const rl = checkSlidingRateLimit(ip, tier);
  c.header("X-RateLimit-Tier", tier);
  c.header("X-RateLimit-Limit", String(rl.limit));
  c.header("X-RateLimit-Remaining", String(rl.remaining));

  if (!rl.allowed) {
    const retryAfterSec = Math.max(1, Math.ceil((rl.resetAt - Date.now()) / 1000));
    recordWafEvent(c.env, `RL-${tier.toUpperCase()}`, pathname, method, mode === "enforce" ? "rate_limit" : "log", `Exceeded ${rl.limit} req/min on ${tier}`);
    if (mode === "enforce") {
      applySecurityHeaders(c, mode);
      c.header("Retry-After", String(retryAfterSec));
      return c.json(
        {
          error: "Too many requests — throttled by EdenOS WAF Program",
          tier,
          retryAfterSec,
        },
        429
      );
    }
    c.header("X-Eden-WAF-Simulated-Action", `rate_limit:${tier}`);
  }

  // Payload size & virtual patch inspection (uses cloned request so downstream handlers still read body!)
  let bodyText = "";
  const contentLength = Number(c.req.header("content-length") ?? "0");
  if (contentLength > policy.maxBodyBytes) {
    recordWafEvent(c.env, "VP-004-OVERSIZED-BODY", pathname, method, mode === "enforce" ? "block" : "log", `Content-Length ${contentLength} > ${policy.maxBodyBytes}`);
    if (mode === "enforce") {
      applySecurityHeaders(c, mode);
      return c.json({ error: "Payload too large", ruleId: "VP-004-OVERSIZED-BODY" }, 413);
    }
  }

  if (method === "POST" || method === "PUT" || method === "PATCH") {
    try {
      bodyText = await c.req.raw.clone().text();
    } catch {
      bodyText = "";
    }
  }

  const vpHit = inspectVirtualPatches({
    method,
    pathname,
    search: url.search,
    bodyText,
    maxBodyBytes: policy.maxBodyBytes,
  });

  if (vpHit) {
    recordWafEvent(c.env, vpHit.ruleId, pathname, method, mode === "enforce" ? "block" : "log", vpHit.reason);
    if (mode === "enforce") {
      applySecurityHeaders(c, mode);
      return c.json({ error: vpHit.reason, ruleId: vpHit.ruleId }, vpHit.status);
    }
    c.header("X-Eden-WAF-Simulated-Action", `block:${vpHit.ruleId}`);
  }

  return next();
};
