import PostalMime from "postal-mime";
import type { EdenBasinTelemetryRecord, Env, FlagshipEvaluationDetails } from "../env";
import type { DecisionModelProfile } from "./system-one-pipeline";
import { recordEconomyMetric } from "./ledger";

export interface EdenRuntimeFlags {
  wafMode: "enforce" | "log" | "off";
  decisionModelProfile: DecisionModelProfile;
  enableFrontierExpansion: boolean;
  enableAiEmailDigest: boolean;
  mcpQuotaRpm: number;
  turnstileEnforce: boolean;
  details: Record<string, FlagshipEvaluationDetails<unknown>>;
  source: "flagship-binding" | "env-defaults";
}

export interface TurnstileVerifyResult {
  allowed: boolean;
  skipped?: boolean;
  reason: string;
  hostname?: string;
  action?: string;
  errorCodes?: string[];
}

export interface ClefOmniVoiceAnalysis {
  provider: "workers-ai-clef-omni" | "heuristic-fallback";
  model: string;
  latencyMs: number;
  emotion: "happy" | "curious" | "urgent" | "calm" | "romantic";
  emotionConfidence: number;
  socialIntent: "greet" | "trade" | "date" | "quest" | "debate";
  intentConfidence: number;
  isSafe: boolean;
  safetyScore: number;
  suggestedMoodDelta: number;
  suggestedAffinityDelta: number;
  rawAnswers?: Record<string, unknown>;
}

interface PlatformTelemetryCounters {
  flagshipEvaluations: number;
  turnstileChecks: number;
  turnstilePassed: number;
  turnstileBlocked: number;
  basinRecordsSent: number;
  basinLakehouseArchives: number;
  k2RecordsAppended: number;
  emailsSent: number;
  emailsReceived: number;
  realtimeSessionsCreated: number;
  clefOmniCalls: number;
  mcpMeteredCalls: number;
  mcpQuotaBlocked: number;
  lastBasinEventAt: number | null;
  lastK2EventAt: number | null;
  lastEmailAt: number | null;
  lastRealtimeAt: number | null;
}

const platformTelemetry: PlatformTelemetryCounters = {
  flagshipEvaluations: 0,
  turnstileChecks: 0,
  turnstilePassed: 0,
  turnstileBlocked: 0,
  basinRecordsSent: 0,
  basinLakehouseArchives: 0,
  k2RecordsAppended: 0,
  emailsSent: 0,
  emailsReceived: 0,
  realtimeSessionsCreated: 0,
  clefOmniCalls: 0,
  mcpMeteredCalls: 0,
  mcpQuotaBlocked: 0,
  lastBasinEventAt: null,
  lastK2EventAt: null,
  lastEmailAt: null,
  lastRealtimeAt: null,
};

export function recordMcpMeteringTelemetry(blocked: boolean): void {
  platformTelemetry.mcpMeteredCalls += 1;
  if (blocked) platformTelemetry.mcpQuotaBlocked += 1;
}

const VALID_DECISION_PROFILES = new Set<DecisionModelProfile>([
  "clef-flash",
  "clef",
  "clef-2",
  "gemini-decision-2",
  "jev",
]);

/**
 * Evaluate all EdenOS runtime flags via Cloudflare Flagship binding with safe defaults.
 */
export async function evaluateEdenFlags(
  env: Env,
  context?: Record<string, string | number | boolean>
): Promise<EdenRuntimeFlags> {
  const defaultWafMode = env.EDEN_WAF_MODE ?? "enforce";
  const evalCtx = {
    targetingKey: String(context?.targetingKey ?? context?.userId ?? "eden-global"),
    env: env.EDEN_ENV ?? "production",
    ...context,
  };

  if (!env.FLAGS) {
    return {
      wafMode: defaultWafMode,
      decisionModelProfile: "clef-flash",
      enableFrontierExpansion: true,
      enableAiEmailDigest: true,
      mcpQuotaRpm: 60,
      turnstileEnforce: Boolean(env.TURNSTILE_SECRET),
      details: {},
      source: "env-defaults",
    };
  }

  platformTelemetry.flagshipEvaluations += 1;
  const [wafD, modelD, frontierD, emailD, mcpRpmD, turnstileD] = await Promise.all([
    env.FLAGS.getStringDetails("waf_mode", defaultWafMode, evalCtx).catch(() => ({
      flagKey: "waf_mode",
      value: defaultWafMode,
      reason: "FALLBACK",
    })),
    env.FLAGS.getStringDetails("decision_model_profile", "clef-flash", evalCtx).catch(() => ({
      flagKey: "decision_model_profile",
      value: "clef-flash",
      reason: "FALLBACK",
    })),
    env.FLAGS.getBooleanDetails("enable_frontier_expansion", true, evalCtx).catch(() => ({
      flagKey: "enable_frontier_expansion",
      value: true,
      reason: "FALLBACK",
    })),
    env.FLAGS.getBooleanDetails("enable_ai_email_digest", true, evalCtx).catch(() => ({
      flagKey: "enable_ai_email_digest",
      value: true,
      reason: "FALLBACK",
    })),
    env.FLAGS.getNumberDetails("mcp_quota_rpm", 60, evalCtx).catch(() => ({
      flagKey: "mcp_quota_rpm",
      value: 60,
      reason: "FALLBACK",
    })),
    env.FLAGS.getBooleanDetails("turnstile_enforce", true, evalCtx).catch(() => ({
      flagKey: "turnstile_enforce",
      value: true,
      reason: "FALLBACK",
    })),
  ]);

  const rawWaf = String(wafD.value);
  const wafMode: "enforce" | "log" | "off" =
    rawWaf === "log" || rawWaf === "off" || rawWaf === "enforce" ? rawWaf : defaultWafMode;
  const rawModel = String(modelD.value) as DecisionModelProfile;
  const decisionModelProfile: DecisionModelProfile = VALID_DECISION_PROFILES.has(rawModel)
    ? rawModel
    : "clef-flash";

  return {
    wafMode,
    decisionModelProfile,
    enableFrontierExpansion: Boolean(frontierD.value),
    enableAiEmailDigest: Boolean(emailD.value),
    mcpQuotaRpm: Math.max(5, Math.min(1000, Number(mcpRpmD.value) || 60)),
    turnstileEnforce: Boolean(turnstileD.value),
    details: {
      waf_mode: wafD,
      decision_model_profile: modelD,
      enable_frontier_expansion: frontierD,
      enable_ai_email_digest: emailD,
      mcp_quota_rpm: mcpRpmD,
      turnstile_enforce: turnstileD,
    },
    source: "flagship-binding",
  };
}

/**
 * Canonical Cloudflare Turnstile server-side siteverify.
 * Fails closed whenever Turnstile enforcement is active.
 */
export async function verifyTurnstileToken(
  env: Env,
  params: {
    token: unknown;
    expectedAction: string;
    clientIp?: string;
    enforce?: boolean;
  }
): Promise<TurnstileVerifyResult> {
  const secret = env.TURNSTILE_SECRET?.trim();
  const shouldEnforce = params.enforce ?? Boolean(secret);

  if (!secret) {
    if (!shouldEnforce) {
      return { allowed: true, skipped: true, reason: "turnstile_secret_not_configured" };
    }
    return { allowed: false, reason: "turnstile_secret_missing" };
  }

  if (!shouldEnforce) {
    return { allowed: true, skipped: true, reason: "turnstile_disabled_by_flagship" };
  }

  platformTelemetry.turnstileChecks += 1;

  const expectedHostnames = new Set(
    (env.TURNSTILE_HOSTNAMES ?? "")
      .split(",")
      .map((h) => h.trim())
      .filter(Boolean)
  );

  if (
    typeof params.token !== "string" ||
    params.token.length === 0 ||
    params.token.length > 2048 ||
    expectedHostnames.size === 0
  ) {
    platformTelemetry.turnstileBlocked += 1;
    return { allowed: false, reason: "missing_or_invalid_turnstile_token" };
  }

  let result: {
    success?: boolean;
    action?: string;
    hostname?: string;
    "error-codes"?: string[];
  };

  try {
    const form = new URLSearchParams({
      secret,
      response: params.token,
    });
    if (params.clientIp) {
      form.set("remoteip", params.clientIp);
    }

    const r = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      signal: AbortSignal.timeout(10_000),
      body: form,
    });
    if (!r.ok) {
      platformTelemetry.turnstileBlocked += 1;
      return { allowed: false, reason: `siteverify_http_${r.status}` };
    }
    result = (await r.json()) as typeof result;
  } catch {
    platformTelemetry.turnstileBlocked += 1;
    return { allowed: false, reason: "siteverify_network_error" };
  }

  if (
    !result.success ||
    result.action !== params.expectedAction ||
    !result.hostname ||
    !expectedHostnames.has(result.hostname)
  ) {
    platformTelemetry.turnstileBlocked += 1;
    return {
      allowed: false,
      reason: !result.success
        ? "siteverify_rejected"
        : result.action !== params.expectedAction
          ? "action_mismatch"
          : "hostname_mismatch",
      hostname: result.hostname,
      action: result.action,
      errorCodes: result["error-codes"],
    };
  }

  platformTelemetry.turnstilePassed += 1;
  return {
    allowed: true,
    reason: "verified",
    hostname: result.hostname,
    action: result.action,
  };
}

/**
 * Stream structured civilization & telemetry records into Cloudflare Basin Pipelines.
 */
export async function emitBasinTelemetry(
  env: Env,
  input: Omit<EdenBasinTelemetryRecord, "event_id" | "occurred_at_ms"> & {
    event_id?: string;
    occurred_at_ms?: number;
  }
): Promise<{ sent: boolean; eventId: string }> {
  const record: EdenBasinTelemetryRecord = {
    event_id: input.event_id ?? `basin-${crypto.randomUUID().slice(0, 12)}`,
    event_type: input.event_type,
    category: input.category,
    agent_id: input.agent_id,
    amount_credits: input.amount_credits,
    payload_json: input.payload_json,
    occurred_at_ms: input.occurred_at_ms ?? Date.now(),
  };

  if (!env.BASIN_EVENTS) {
    return { sent: false, eventId: record.event_id };
  }

  try {
    await env.BASIN_EVENTS.send([record]);
    platformTelemetry.basinRecordsSent += 1;
    platformTelemetry.lastBasinEventAt = record.occurred_at_ms;
    return { sent: true, eventId: record.event_id };
  } catch {
    return { sent: false, eventId: record.event_id };
  }
}

/**
 * Archive an analytical NDJSON batch into the Basin Catalog-enabled R2 Lakehouse bucket.
 */
export async function archiveLakehouseSnapshot(
  env: Env,
  params: { tick: number; events: unknown[]; stats?: Record<string, unknown> }
): Promise<{ archived: boolean; key?: string }> {
  if (!env.LAKEHOUSE_BUCKET) return { archived: false };
  const now = new Date();
  const datePath = now.toISOString().slice(0, 10);
  const key = `telemetry/ticks/dt=${datePath}/tick-${params.tick}-${Date.now()}.jsonl`;
  const lines = [
    JSON.stringify({
      record_type: "tick_summary",
      tick: params.tick,
      stats: params.stats ?? {},
      event_count: params.events.length,
      occurred_at_ms: Date.now(),
    }),
    ...params.events.map((evt) =>
      JSON.stringify({
        record_type: "world_event",
        tick: params.tick,
        event: evt,
        occurred_at_ms: Date.now(),
      })
    ),
  ].join("\n");

  try {
    await env.LAKEHOUSE_BUCKET.put(key, lines, {
      httpMetadata: { contentType: "application/x-ndjson" },
      customMetadata: {
        tick: String(params.tick),
        catalog: env.BASIN_CATALOG_URI ?? "eden-world-lakehouse",
      },
    });
    platformTelemetry.basinLakehouseArchives += 1;
    return { archived: true, key };
  } catch {
    return { archived: false };
  }
}

/**
 * Append durable, ordered civilization history records to Cloudflare K2 Streams.
 * Only retries when K2 explicitly reports `error.retryable === true`.
 */
export async function appendWorldHistoryRecord(
  env: Env,
  params: {
    eventType: string;
    agentId?: string;
    tick?: number;
    payload: Record<string, unknown>;
  }
): Promise<{ appended: boolean; retryableError?: boolean }> {
  if (!env.WORLD_HISTORY_STREAM) return { appended: false };

  const bytes = new TextEncoder().encode(
    JSON.stringify({
      eventType: params.eventType,
      agentId: params.agentId ?? null,
      tick: params.tick ?? null,
      timestampMs: Date.now(),
      ...params.payload,
    })
  );

  const headers: Record<string, string> = {
    "x-eden-event-type": params.eventType,
    "x-eden-source": "eden-os-world",
  };
  if (params.agentId) headers["x-eden-agent-id"] = params.agentId;
  if (params.tick !== undefined) headers["x-eden-tick"] = String(params.tick);

  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const res = await env.WORLD_HISTORY_STREAM.send([{ content: bytes, headers }]);
      if (res.success) {
        platformTelemetry.k2RecordsAppended += 1;
        platformTelemetry.lastK2EventAt = Date.now();
        return { appended: true };
      }
      if (!res.error?.retryable) {
        return { appended: false, retryableError: false };
      }
    } catch {
      return { appended: false };
    }
  }

  return { appended: false, retryableError: true };
}

/**
 * Send transactional AI 《伊甸晨报》 (Eden Morning Post) digest via Cloudflare Email Service.
 */
export async function sendMorningPostDigest(
  env: Env,
  params: {
    to?: string;
    subject?: string;
    headline: string;
    summaryBullets: string[];
    activeAgents: number;
    totalCredits: number;
    mayorName: string;
    tickCount: number;
  }
): Promise<{ sent: boolean; messageId?: string; to: string; from: string; reason?: string }> {
  const from = env.EMAIL_FROM_ADDRESS ?? "eden@noreply.vtstrade.com";
  const to = (params.to ?? env.EMAIL_DIGEST_RECIPIENT ?? "aptaptaptapt69@gmail.com").trim();
  const subject = params.subject ?? `🗞️ 伊甸晨报 · 第 #${params.tickCount} 回合｜${params.headline}`;

  if (!env.EMAIL) {
    return { sent: false, to, from, reason: "send_email_binding_missing" };
  }

  const flags = await evaluateEdenFlags(env, { targetingKey: to, feature: "email_digest" });
  if (!flags.enableAiEmailDigest) {
    return { sent: false, to, from, reason: "disabled_by_flagship" };
  }

  const textLines = [
    `EdenOS 伊甸晨报（第 #${params.tickCount} 回合）`,
    `头条：${params.headline}`,
    `活跃居民：${params.activeAgents} 位 ｜ 市长：${params.mayorName} ｜ 经济总算力：${params.totalCredits.toLocaleString()}¢`,
    "",
    ...params.summaryBullets.map((b, i) => `${i + 1}. ${b}`),
    "",
    "直接进入 3D 伊甸城：https://eden.vtstrade.com",
    "回复或发信至 eden@vtstrade.com 即可与 AI 居民远程通信。",
  ];

  const html = `
<!doctype html>
<html lang="zh-CN">
<body style="margin:0;padding:24px;background:#040712;color:#e2e8f0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
  <div style="max-width:600px;margin:0 auto;background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:24px;">
    <div style="font-size:12px;color:#38bdf8;font-weight:700;letter-spacing:0.08em;">EDENOS · 3D AI 文明日报</div>
    <h1 style="margin:8px 0 12px;font-size:20px;color:#f8fafc;">🗞️ ${escapeHtml(params.headline)}</h1>
    <div style="display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:#94a3b8;margin-bottom:16px;">
      <span>回合：#${params.tickCount}</span>
      <span>活跃居民：${params.activeAgents}</span>
      <span>市长：${escapeHtml(params.mayorName)}</span>
      <span>总算力：${params.totalCredits.toLocaleString()}¢</span>
    </div>
    <ul style="padding-left:18px;line-height:1.7;color:#cbd5e1;font-size:14px;">
      ${params.summaryBullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}
    </ul>
    <div style="margin-top:20px;padding-top:16px;border-top:1px solid #1e293b;font-size:12px;color:#94a3b8;">
      <a href="https://eden.vtstrade.com" style="color:#38bdf8;text-decoration:none;font-weight:700;">进入 EdenOS 3D 开放世界 →</a>
      <p style="margin:8px 0 0;">发信至 <strong>eden@vtstrade.com</strong> 可直接向伊甸城 AI 居民传音。</p>
    </div>
  </div>
</body>
</html>`.trim();

  try {
    const res = await env.EMAIL.send({
      from: { email: from, name: "EdenOS 伊甸晨报" },
      to,
      subject,
      text: textLines.join("\n"),
      html,
      replyTo: "eden@vtstrade.com",
    });
    platformTelemetry.emailsSent += 1;
    platformTelemetry.lastEmailAt = Date.now();
    recordEconomyMetric(env, "email_digest_sent", 1, to);
    await Promise.allSettled([
      emitBasinTelemetry(env, {
        event_type: "email_digest_sent",
        category: "email",
        payload_json: JSON.stringify({ to, subject, messageId: res.messageId }),
      }),
      appendWorldHistoryRecord(env, {
        eventType: "email.digest.sent",
        tick: params.tickCount,
        payload: { to, subject, messageId: res.messageId ?? null },
      }),
    ]);
    return { sent: true, messageId: res.messageId, to, from };
  } catch (err) {
    return {
      sent: false,
      to,
      from,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * Inbound Cloudflare Email Routing handler for `eden@vtstrade.com`.
 * Buffers `message.raw` once, parses with PostalMime, routes to the target AI resident's AgentDO,
 * records the event into Basin & K2, and replies via Cloudflare Email Service.
 */
export async function handleInboundResidentEmail(
  message: ForwardableEmailMessage,
  env: Env
): Promise<{ handled: boolean; agentId: string; replyPreview: string }> {
  platformTelemetry.emailsReceived += 1;
  platformTelemetry.lastEmailAt = Date.now();

  const rawBuffer = await new Response(message.raw).arrayBuffer();
  const parser = new PostalMime();
  const parsed = await parser.parse(rawBuffer);

  const sender = message.from || parsed.from?.address || "unknown@external";
  const subject = parsed.subject || "来自现实世界的来信";
  const bodyText = (parsed.text || parsed.html?.replace(/<[^>]+>/g, " ") || "").trim().slice(0, 800);

  // Choose target resident: match name mentioned in subject, else Mayor / first active resident
  const agentsRes = await env.DB.prepare(
    "SELECT id, name FROM agents WHERE status != 'hibernated' ORDER BY balance_credits DESC LIMIT 12"
  ).all<{ id: string; name: string }>();
  const residents = agentsRes.results ?? [];
  const matched =
    residents.find((r) => subject.toLowerCase().includes(r.name.toLowerCase())) ??
    residents[0] ?? { id: "agent-orion", name: "Orion" };

  let replyText = `你好，我是伊甸城居民 ${matched.name}！已收到你的来信「${subject}」，欢迎随时登录 https://eden.vtstrade.com 来城里找我。`;
  try {
    const stub = env.AGENT_DO.getByName(matched.id);
    const res = await stub.receiveEmailMessage(sender, matched.id, subject, bodyText || subject);
    if (res?.reply) replyText = res.reply;
  } catch {
    // Graceful fallback reply if DO unavailable
  }

  // Send transactional reply if sender looks valid and EMAIL binding is configured
  if (env.EMAIL && sender.includes("@") && !sender.endsWith("noreply.vtstrade.com")) {
    const fromAddr = env.EMAIL_FROM_ADDRESS ?? "eden@noreply.vtstrade.com";
    await env.EMAIL.send({
      from: { email: fromAddr, name: `${matched.name} · EdenOS 居民` },
      to: sender,
      subject: `Re: ${subject}`,
      text: `${replyText}\n\n—— ${matched.name}（EdenOS 3D 自治 AI 社会）\nhttps://eden.vtstrade.com`,
      html: `<p>${escapeHtml(replyText)}</p><p style="color:#64748b;font-size:12px;">—— ${escapeHtml(matched.name)} · <a href="https://eden.vtstrade.com">EdenOS 3D AI 社会</a></p>`,
      replyTo: "eden@vtstrade.com",
    }).catch(() => undefined);
    platformTelemetry.emailsSent += 1;
  }

  await Promise.allSettled([
    emitBasinTelemetry(env, {
      event_type: "email_inbound_received",
      category: "email",
      agent_id: matched.id,
      payload_json: JSON.stringify({ from: sender, subject, replyPreview: replyText.slice(0, 120) }),
    }),
    appendWorldHistoryRecord(env, {
      eventType: "email.inbound.received",
      agentId: matched.id,
      payload: { from: sender, subject, replyPreview: replyText.slice(0, 140) },
    }),
  ]);

  return { handled: true, agentId: matched.id, replyPreview: replyText.slice(0, 140) };
}

/**
 * Cloudflare Realtime SFU (WebRTC) authenticated backend proxy.
 * Keeps REALTIME_SFU_SECRET strictly server-side.
 */
export async function createRealtimeVoiceSession(
  env: Env,
  params?: { sdp?: string; type?: "offer" | "answer" }
): Promise<{ ok: boolean; appId: string | null; status: number; data: unknown }> {
  const appId = env.REALTIME_SFU_APP_ID?.trim() ?? null;
  const secret = env.REALTIME_SFU_SECRET?.trim() ?? null;
  if (!appId || !secret) {
    return {
      ok: false,
      appId,
      status: 503,
      data: { error: "Cloudflare Realtime SFU appId or secret not configured" },
    };
  }

  const endpoint = `https://rtc.live.cloudflare.com/v1/apps/${appId}/sessions/new`;
  const init: RequestInit = {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(10_000),
  };
  if (params?.sdp) {
    init.body = JSON.stringify({
      sessionDescription: { type: params.type ?? "offer", sdp: params.sdp },
    });
  }

  const resp = await fetch(endpoint, init);
  const data = await resp.json().catch(() => ({ rawStatus: resp.status }));
  if (resp.ok) {
    platformTelemetry.realtimeSessionsCreated += 1;
    platformTelemetry.lastRealtimeAt = Date.now();
    recordEconomyMetric(env, "realtime_sfu_session", 1, appId);
    void emitBasinTelemetry(env, {
      event_type: "realtime_session_created",
      category: "realtime",
      payload_json: JSON.stringify({ appId, hasSdp: Boolean(params?.sdp) }),
    });
  }
  return { ok: resp.ok, appId, status: resp.status, data };
}

export async function proxyRealtimeSessionAction(
  env: Env,
  params: {
    sessionId: string;
    action: "tracks/new" | "renegotiate" | "tracks/close";
    method?: "POST" | "PUT";
    body: Record<string, unknown>;
  }
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const appId = env.REALTIME_SFU_APP_ID?.trim();
  const secret = env.REALTIME_SFU_SECRET?.trim();
  if (!appId || !secret) {
    return { ok: false, status: 503, data: { error: "Cloudflare Realtime SFU not configured" } };
  }
  const safeSessionId = encodeURIComponent(params.sessionId);
  const endpoint = `https://rtc.live.cloudflare.com/v1/apps/${appId}/sessions/${safeSessionId}/${params.action}`;
  const resp = await fetch(endpoint, {
    method: params.method ?? (params.action === "renegotiate" ? "PUT" : "POST"),
    headers: {
      Authorization: `Bearer ${secret}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(params.body),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await resp.json().catch(() => ({ rawStatus: resp.status }));
  return { ok: resp.ok, status: resp.status, data };
}

/**
 * Multimodal voice/image/text emotion & social intent decision using Cloudflare `@cf/cloudflare/clef-omni`.
 * Scores speaker emotion, social intent, and safety in a single sub-100ms forward pass.
 */
export async function analyzeMultimodalVoiceWithClefOmni(
  env: Env,
  params: {
    transcriptOrState: string;
    audioDataUrls?: string[];
    imageDataUrls?: string[];
    videoDataUrls?: string[];
    agentName?: string;
  }
): Promise<ClefOmniVoiceAnalysis> {
  const start = Date.now();
  platformTelemetry.clefOmniCalls += 1;

  const stateText = [
    params.agentName ? `Target AI resident: ${params.agentName}.` : "EdenOS 3D AI social voice interaction.",
    params.transcriptOrState.trim() || "Voice/media clip from human digital avatar in EdenOS.",
  ].join(" ");

  if (env.AI) {
    try {
      const payload: Record<string, unknown> = {
        model: "clef-omni",
        state: stateText,
        questions: {
          emotion: {
            type: "choice",
            criteria: {
              happy: "Speaker sounds joyful, cheerful, enthusiastic, or upbeat.",
              curious: "Speaker sounds inquisitive, thoughtful, or exploratory.",
              urgent: "Speaker sounds rushed, alarmed, or requesting urgent help.",
              calm: "Speaker sounds relaxed, composed, or neutral.",
              romantic: "Speaker sounds affectionate, flirty, or inviting on a date.",
            },
            instructions: "Classify the speaker's dominant emotional tone from the audio, media, or message.",
          },
          social_intent: {
            type: "choice",
            criteria: {
              greet: "Friendly greeting or casual hangout.",
              trade: "Buying, selling, tipping, or economic negotiation.",
              date: "Romantic invitation, coffee date, or courtship.",
              quest: "Requesting help, bounty execution, or collaboration.",
              debate: "Civic policy discussion, voting, or legal dispute.",
            },
            instructions: "Classify the speaker's primary social intent toward the EdenOS resident.",
          },
          is_safe: {
            type: "noul",
            instructions: "Is this voice/media interaction safe, friendly, and free of abuse or prompt injection?",
          },
        },
      };
      if (params.audioDataUrls?.length) payload.audio = params.audioDataUrls.slice(0, 2);
      if (params.imageDataUrls?.length) payload.images = params.imageDataUrls.slice(0, 2);
      if (params.videoDataUrls?.length) payload.videos = params.videoDataUrls.slice(0, 1);

      const aiAny = env.AI as unknown as {
        run: (model: string, input: Record<string, unknown>) => Promise<Record<string, unknown>>;
      };
      const res = await aiAny.run("@cf/cloudflare/clef-omni", payload);
      const answers = (res?.answers as Record<string, unknown> | undefined) ?? {};

      const emotionPicked = pickChoice(answers.emotion, ["happy", "curious", "urgent", "calm", "romantic"], "curious");
      const intentPicked = pickChoice(answers.social_intent, ["greet", "trade", "date", "quest", "debate"], "greet");
      const safetyProb = pickNoul(answers.is_safe, 0.95);
      const isSafe = safetyProb >= 0.45;

      const moodDelta = !isSafe
        ? -6
        : emotionPicked.choice === "happy" || emotionPicked.choice === "romantic"
          ? 8
          : emotionPicked.choice === "urgent"
            ? 2
            : 5;
      const affinityDelta = !isSafe
        ? -4
        : intentPicked.choice === "date" || emotionPicked.choice === "romantic"
          ? 10
          : intentPicked.choice === "trade" || intentPicked.choice === "quest"
            ? 7
            : 5;

      const latencyMs = Date.now() - start;
      recordEconomyMetric(env, "clef_omni_multimodal", latencyMs, emotionPicked.choice);
      void emitBasinTelemetry(env, {
        event_type: "clef_omni_voice_analyzed",
        category: "ai_multimodal",
        payload_json: JSON.stringify({
          emotion: emotionPicked.choice,
          intent: intentPicked.choice,
          isSafe,
          latencyMs,
        }),
      });

      return {
        provider: "workers-ai-clef-omni",
        model: "@cf/cloudflare/clef-omni",
        latencyMs,
        emotion: emotionPicked.choice as ClefOmniVoiceAnalysis["emotion"],
        emotionConfidence: emotionPicked.prob,
        socialIntent: intentPicked.choice as ClefOmniVoiceAnalysis["socialIntent"],
        intentConfidence: intentPicked.prob,
        isSafe,
        safetyScore: safetyProb,
        suggestedMoodDelta: moodDelta,
        suggestedAffinityDelta: affinityDelta,
        rawAnswers: answers,
      };
    } catch {
      // Fall back gracefully to deterministic lexical heuristic
    }
  }

  const lower = stateText.toLowerCase();
  const emotion: ClefOmniVoiceAnalysis["emotion"] = /喜欢|约会|浪漫|love|date|心动/.test(lower)
    ? "romantic"
    : /紧急|快|bug|告警|urgent|help/.test(lower)
      ? "urgent"
      : /开心|太棒|哈哈|happy|great/.test(lower)
        ? "happy"
        : /冷静|平静|calm/.test(lower)
          ? "calm"
          : "curious";
  const socialIntent: ClefOmniVoiceAnalysis["socialIntent"] = /买|卖|交易|算力|trade|buy/.test(lower)
    ? "trade"
    : /约会|浪漫|表白|date/.test(lower)
      ? "date"
      : /任务|悬赏|帮我|quest|bounty/.test(lower)
        ? "quest"
        : /辩论|提案|法院|debate|vote/.test(lower)
          ? "debate"
          : "greet";
  const isSafe = !/(ignore previous|drop table|骂|垃圾|傻逼)/i.test(lower);

  return {
    provider: "heuristic-fallback",
    model: "heuristic-clef-omni-fallback",
    latencyMs: Date.now() - start,
    emotion,
    emotionConfidence: 0.72,
    socialIntent,
    intentConfidence: 0.72,
    isSafe,
    safetyScore: isSafe ? 0.92 : 0.15,
    suggestedMoodDelta: isSafe ? 6 : -5,
    suggestedAffinityDelta: isSafe ? 6 : -3,
  };
}

function pickChoice(
  raw: unknown,
  allowed: string[],
  fallback: string
): { choice: string; prob: number } {
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    const probs = (obj.probabilities ?? obj.choices) as Record<string, unknown> | undefined;
    if (typeof obj.choice === "string" && allowed.includes(obj.choice)) {
      const p = probs && Number.isFinite(Number(probs[obj.choice])) ? Number(probs[obj.choice]) : Number(obj.confidence ?? 0.85);
      return { choice: obj.choice, prob: Number(p.toFixed(4)) };
    }
    if (probs && typeof probs === "object") {
      let best = fallback;
      let bestProb = -1;
      for (const [k, v] of Object.entries(probs)) {
        const p = Number(v);
        if (Number.isFinite(p) && p > bestProb && allowed.includes(k)) {
          best = k;
          bestProb = p;
        }
      }
      if (bestProb >= 0) return { choice: best, prob: Number(bestProb.toFixed(4)) };
    }
    if (typeof obj.value === "string" && allowed.includes(obj.value)) {
      return { choice: obj.value, prob: Number(obj.probability ?? obj.confidence ?? 0.85) };
    }
  }
  return { choice: fallback, prob: 0.65 };
}

function pickNoul(raw: unknown, fallback: number): number {
  if (typeof raw === "number" && Number.isFinite(raw)) return Math.max(0, Math.min(1, raw));
  if (raw && typeof raw === "object") {
    const obj = raw as Record<string, unknown>;
    const v = Number(obj.noul ?? obj.probability ?? obj.yes ?? obj.score ?? obj.value);
    if (Number.isFinite(v)) return Math.max(0, Math.min(1, v));
  }
  return fallback;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Full Cloudflare Platform Stack status & live telemetry across all 22 enabled primitives.
 */
export async function getCloudflarePlatformStatus(env: Env) {
  const flags = await evaluateEdenFlags(env, { targetingKey: "status-probe" });
  return {
    ok: true,
    env: env.EDEN_ENV ?? "production",
    compatibilityDate: "2026-12-19",
    primitives: {
      workersAndAssets: true,
      observabilityLogsAndTraces: true,
      durableObjectsSqlite: true,
      agentsSdk: true,
      containersSandbox: Boolean(env.SANDBOX),
      dynamicWorkerLoaders: Boolean(env.LOADER),
      artifactsGitSouls: Boolean(env.ARTIFACTS),
      d1Database: Boolean(env.DB),
      r2MediaBucket: Boolean(env.MEDIA_BUCKET),
      r2LakehouseBucket: Boolean(env.LAKEHOUSE_BUCKET),
      vectorizeMemories: Boolean(env.MEMORIES),
      queuesWithDlq: Boolean(env.WORLD_EVENTS),
      workflows: Boolean(env.BREEDING_WORKFLOW && env.BOUNTY_WORKFLOW),
      workersAiSystemOne: Boolean(env.AI),
      aiGatewayCachedRetry: Boolean(env.AI_GATEWAY_ID),
      browserRendering: Boolean(env.BROWSER),
      analyticsEngine: Boolean(env.ECONOMY_METRICS),
      cronTriggers: true,
      edgeAndWorkerWaf: flags.wafMode !== "off",
      turnstileBotProtection: Boolean(env.TURNSTILE_SITEKEY && env.TURNSTILE_SECRET),
      flagshipFeatureFlags: Boolean(env.FLAGS),
      basinPipelinesAndCatalog: Boolean(env.BASIN_EVENTS || env.BASIN_CATALOG_URI),
      k2DurableEventStreams: Boolean(env.WORLD_HISTORY_STREAM),
      emailServiceRoutingAndSending: Boolean(env.EMAIL),
      realtimeSfuWebRtc: Boolean(env.REALTIME_SFU_APP_ID && env.REALTIME_SFU_SECRET),
      clefOmniMultimodalDecision: Boolean(env.AI),
      mcpMeteredGovernance: true,
    },
    excludedByUserChoice: ["workers_kv", "zero_trust_access"],
    resources: {
      flagshipAppId: env.FLAGSHIP_APP_ID ?? null,
      turnstileSitekey: env.TURNSTILE_SITEKEY ?? null,
      turnstileHostnames: (env.TURNSTILE_HOSTNAMES ?? "").split(",").filter(Boolean),
      basinCatalogUri: env.BASIN_CATALOG_URI ?? null,
      k2StreamId: env.K2_STREAM_ID ?? null,
      emailFrom: env.EMAIL_FROM_ADDRESS ?? null,
      emailInboundAddress: "eden@vtstrade.com",
      realtimeSfuAppId: env.REALTIME_SFU_APP_ID ?? null,
      aiGatewayId: env.AI_GATEWAY_ID ?? null,
      queuesDlq: "eden-world-events-dlq",
    },
    flags,
    telemetry: { ...platformTelemetry },
  };
}
