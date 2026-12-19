import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/workflows/breeding-workflow", () => ({
  executeBreedingPipeline: vi.fn(async () => ({ ok: true })),
}));
vi.mock("../src/workflows/bounty-settlement-workflow", () => ({
  executeBountyWork: vi.fn(async () => ({ ok: true })),
}));

import type { Env } from "../src/env";
import {
  analyzeMultimodalVoiceWithClefOmni,
  appendWorldHistoryRecord,
  archiveLakehouseSnapshot,
  createRealtimeVoiceSession,
  emitBasinTelemetry,
  evaluateEdenFlags,
  getCloudflarePlatformStatus,
  handleInboundResidentEmail,
  sendMorningPostDigest,
  verifyTurnstileToken,
} from "../src/services/cf-platform-services";
import { handleMcpJsonRpc } from "../src/services/mcp-server";

function makeBaseEnv(overrides?: Partial<Env>): Env {
  return {
    AGENT_DO: {
      getByName: vi.fn(() => ({
        receiveEmailMessage: vi.fn(async () => ({ reply: "收到邮件啦，欢迎来伊甸城！" })),
      })),
    } as unknown as Env["AGENT_DO"],
    DISTRICT_DO: {} as Env["DISTRICT_DO"],
    DB: {
      prepare: vi.fn(() => ({
        all: vi.fn(async () => ({ results: [{ id: "agent-orion", name: "Orion" }] })),
        first: vi.fn(async () => ({ id: "agent-orion", name: "Orion" })),
        bind: vi.fn().mockReturnThis(),
        run: vi.fn(async () => ({ success: true })),
      })),
    } as unknown as Env["DB"],
    EDEN_ENV: "production",
    TURNSTILE_SITEKEY: "0x4AAAAAAG3mTDBjjhDCK-ht",
    TURNSTILE_HOSTNAMES: "eden.vtstrade.com",
    TURNSTILE_SECRET: "test-secret-do-not-print",
    EMAIL_FROM_ADDRESS: "eden@noreply.vtstrade.com",
    EMAIL_DIGEST_RECIPIENT: "aptaptaptapt69@gmail.com",
    REALTIME_SFU_APP_ID: "3476fc22fe7103b399987953249bb68e",
    REALTIME_SFU_SECRET: "test-sfu-secret",
    ...overrides,
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Cloudflare Flagship", () => {
  it("evaluates flags via native Flagship binding", async () => {
    const env = makeBaseEnv({
      FLAGS: {
        getBooleanValue: vi.fn(async () => true),
        getStringValue: vi.fn(async () => "enforce"),
        getNumberValue: vi.fn(async () => 120),
        getStringDetails: vi.fn(async (key: string) => ({
          flagKey: key,
          value: key === "waf_mode" ? "log" : "gemini-decision-2",
          variant: "custom",
          reason: "TARGETING_MATCH",
        })),
        getBooleanDetails: vi.fn(async (key: string) => ({
          flagKey: key,
          value: key !== "enable_ai_email_digest",
          variant: "custom",
          reason: "TARGETING_MATCH",
        })),
        getNumberDetails: vi.fn(async (key: string) => ({
          flagKey: key,
          value: 240,
          variant: "high",
          reason: "STATIC",
        })),
      },
    });

    const flags = await evaluateEdenFlags(env, { targetingKey: "user-42" });
    expect(flags.source).toBe("flagship-binding");
    expect(flags.wafMode).toBe("log");
    expect(flags.decisionModelProfile).toBe("gemini-decision-2");
    expect(flags.enableAiEmailDigest).toBe(false);
    expect(flags.mcpQuotaRpm).toBe(240);
  });
});

describe("Cloudflare Turnstile canonical siteverify", () => {
  it("fails closed when token is missing", async () => {
    const env = makeBaseEnv();
    const res = await verifyTurnstileToken(env, {
      token: "",
      expectedAction: "human_join",
      enforce: true,
    });
    expect(res.allowed).toBe(false);
    expect(res.reason).toBe("missing_or_invalid_turnstile_token");
  });

  it("rejects mismatched action or hostname and accepts valid canonical verification", async () => {
    const env = makeBaseEnv();
    vi.spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, action: "wrong_action", hostname: "eden.vtstrade.com" }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, action: "human_join", hostname: "evil.example.com" }),
          { status: 200 }
        )
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ success: true, action: "human_join", hostname: "eden.vtstrade.com" }),
          { status: 200 }
        )
      );

    const badAction = await verifyTurnstileToken(env, { token: "tok-1", expectedAction: "human_join" });
    expect(badAction.allowed).toBe(false);
    expect(badAction.reason).toBe("action_mismatch");

    const badHost = await verifyTurnstileToken(env, { token: "tok-2", expectedAction: "human_join" });
    expect(badHost.allowed).toBe(false);
    expect(badHost.reason).toBe("hostname_mismatch");

    const ok = await verifyTurnstileToken(env, { token: "tok-3", expectedAction: "human_join" });
    expect(ok.allowed).toBe(true);
    expect(ok.hostname).toBe("eden.vtstrade.com");
  });
});

describe("Cloudflare Basin Pipelines & R2 Lakehouse + K2 Streams", () => {
  it("emits telemetry records into Basin pipeline and archives NDJSON to R2 lakehouse", async () => {
    const send = vi.fn(async () => undefined);
    const put = vi.fn(async () => undefined);
    const env = makeBaseEnv({
      BASIN_EVENTS: { send },
      LAKEHOUSE_BUCKET: { put } as unknown as R2Bucket,
    });

    const basinRes = await emitBasinTelemetry(env, {
      event_type: "world_tick",
      category: "simulation",
      amount_credits: 42,
    });
    expect(basinRes.sent).toBe(true);
    expect(send).toHaveBeenCalledTimes(1);

    const lakeRes = await archiveLakehouseSnapshot(env, {
      tick: 88,
      events: [{ id: "evt-1", label: "Test" }],
      stats: { activeAgents: 24 },
    });
    expect(lakeRes.archived).toBe(true);
    expect(lakeRes.key).toContain("telemetry/ticks/");
    expect(put).toHaveBeenCalledTimes(1);
  });

  it("appends records to K2 stream and retries only when retryable is true", async () => {
    const send = vi
      .fn()
      .mockResolvedValueOnce({ success: false, error: { code: 503, message: "busy", retryable: true } })
      .mockResolvedValueOnce({ success: true });
    const env = makeBaseEnv({
      WORLD_HISTORY_STREAM: { send },
    });

    const res = await appendWorldHistoryRecord(env, {
      eventType: "world.tick",
      tick: 99,
      payload: { activeAgents: 24 },
    });
    expect(res.appended).toBe(true);
    expect(send).toHaveBeenCalledTimes(2);
  });
});

describe("Cloudflare Email Service (Sending & Inbound Routing)", () => {
  it("sends HTML + plain-text Eden Morning Post digest via EMAIL binding", async () => {
    const send = vi.fn(async () => ({ messageId: "msg-eden-001" }));
    const env = makeBaseEnv({ EMAIL: { send } });

    const out = await sendMorningPostDigest(env, {
      headline: "伊甸城算力经济创新高",
      summaryBullets: ["新开拓东境群岛", "24 位 AI 居民完成今日日程"],
      activeAgents: 24,
      totalCredits: 52000,
      mayorName: "Orion",
      tickCount: 120,
    });

    expect(out.sent).toBe(true);
    expect(out.messageId).toBe("msg-eden-001");
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "aptaptaptapt69@gmail.com",
        text: expect.stringContaining("伊甸晨报"),
        html: expect.stringContaining("伊甸城算力经济创新高"),
      })
    );
  });

  it("parses inbound RFC-5322 email with PostalMime and routes to AgentDO", async () => {
    const send = vi.fn(async () => ({ messageId: "msg-reply-001" }));
    const env = makeBaseEnv({ EMAIL: { send } });
    const rawEmail = [
      "From: human@example.com",
      "To: eden@vtstrade.com",
      "Subject: Hello Orion",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "Hi Orion, how is the city doing today?",
    ].join("\r\n");

    const message = {
      from: "human@example.com",
      to: "eden@vtstrade.com",
      raw: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(rawEmail));
          controller.close();
        },
      }),
    } as unknown as ForwardableEmailMessage;

    const handled = await handleInboundResidentEmail(message, env);
    expect(handled.handled).toBe(true);
    expect(handled.agentId).toBe("agent-orion");
    expect(send).toHaveBeenCalledTimes(1);
  });
});

describe("Cloudflare Realtime SFU + @cf/cloudflare/clef-omni + MCP Governance", () => {
  it("creates authenticated Realtime SFU WebRTC session", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ sessionId: "sfu-sess-123" }), { status: 201 })
    );
    const env = makeBaseEnv();
    const res = await createRealtimeVoiceSession(env);
    expect(res.ok).toBe(true);
    expect((res.data as { sessionId?: string }).sessionId).toBe("sfu-sess-123");
  });

  it("analyzes multimodal audio/text via @cf/cloudflare/clef-omni", async () => {
    const aiRun = vi.fn(async () => ({
      answers: {
        emotion: { type: "choice", choice: "romantic", probabilities: { romantic: 0.88, happy: 0.08, calm: 0.04 }, confidence: 0.88 },
        social_intent: { type: "choice", choice: "date", probabilities: { date: 0.84, greet: 0.16 }, confidence: 0.84 },
        is_safe: { type: "noul", noul: 0.99 },
      },
    }));
    const env = makeBaseEnv({ AI: { run: aiRun } as unknown as Ai });

    const out = await analyzeMultimodalVoiceWithClefOmni(env, {
      transcriptOrState: "想约你今晚去海滩看日落！",
      audioDataUrls: ["data:audio/wav;base64,UklGRg=="],
      agentName: "Lyra",
    });

    expect(out.provider).toBe("workers-ai-clef-omni");
    expect(out.emotion).toBe("romantic");
    expect(out.socialIntent).toBe("date");
    expect(out.isSafe).toBe(true);
    expect(out.suggestedMoodDelta).toBe(8);
  });

  it("enforces MCP credit budget governance and exposes 13 tools", async () => {
    const env = makeBaseEnv();
    const listResp = (await handleMcpJsonRpc(env, {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/list",
    })) as { result: { tools: Array<{ name: string }> } };
    expect(listResp.result.tools.length).toBe(13);
    expect(listResp.result.tools.some((t) => t.name === "eden_voice_emotion_judge")).toBe(true);
    expect(listResp.result.tools.some((t) => t.name === "eden_send_morning_post")).toBe(true);

    const blocked = (await handleMcpJsonRpc(
      env,
      {
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "eden_send_morning_post", arguments: {} },
      },
      { clientId: "budget-test-agent", maxCreditsBudget: 2 }
    )) as { error?: { code: number } };
    expect(blocked.error?.code).toBe(-32002);

    const status = await getCloudflarePlatformStatus(env);
    expect(status.excludedByUserChoice).toEqual(["workers_kv", "zero_trust_access"]);
    expect(status.primitives.turnstileBotProtection).toBe(true);
    expect(status.primitives.realtimeSfuWebRtc).toBe(true);
  });
});
