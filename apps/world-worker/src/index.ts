import agentOps from "./services/agent-ops-api";
import { generation, runAgent, Stopped } from "./services/agent-runtime";
import { isAdmin } from "./services/agent-identity";
import { diagnose } from "./services/agent-observability";
import { Sandbox } from "@cloudflare/sandbox";
import { routeAgentRequest } from "agents";
import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  BuildStructureSchema,
  BuyCraftedItemSchema,
  BuyPropertySchema,
  CallServiceSchema,
  CraftItemSchema,
  CreateBountySchema,
  CreateHumanAvatarSchema,
  CreateProposalSchema,
  ExpandMapSectorSchema,
  FarmActionSchema,
  FileLawsuitSchema,
  HumanAvatarInteractSchema,
  HumanAvatarPostSchema,
  HumanTopUpSchema,
  InvestAgentSchema,
  JudgeLawsuitSchema,
  MarryOrDivorceSchema,
  MoveHumanAvatarSchema,
  PossessAgentSchema,
  PublishServiceSchema,
  ReviveAgentSchema,
  ReviewBountySchema,
  SetProfessionSchema,
  TherapySessionSchema,
  TipRequestSchema,
  TriggerMacroEventSchema,
  TriggerRomanceSchema,
  VoteProposalSchema,
  WhisperSchema,
} from "@eden/shared";
import type { Env } from "./env";
import { AgentDO } from "./durable-objects/agent-do";
import { DistrictDO } from "./durable-objects/district-do";
import { EdenMemoryService } from "./services/agent-memory";
import { BrowserRunService } from "./services/browser-run";
import {
  createProposal,
  distributeCityUbi,
  fileLawsuit,
  judgeLawsuit,
  marryOrDivorce,
  runTherapySession,
  triggerMacroEvent,
  voteAndResolveProposal,
} from "./services/civilization-engine";
import {
  buildCustomStructure,
  buyCraftedItem,
  craftArtisanItem,
  performFarmAction,
} from "./services/life-engine";
import { setAgentProfession } from "./services/career-engine";
import { CodeModeService } from "./services/codemode";
import { LedgerService, recordEconomyMetric, rowToAgentProfile } from "./services/ledger";
import { handleMcpJsonRpc } from "./services/mcp-server";
import {
  buyProperty,
  investInAgent,
  likeSocialPost,
  listSoulCommits,
  possessAgentAvatar,
  publishAgentMicroService,
  topUpHumanAccount,
} from "./services/society-expansion";
import { SoulArtifactsService } from "./services/soul-artifacts";
import { getAgentCognition, triggerAgentReflection } from "./services/cognition-engine";
import { pioneerNewMapSector } from "./services/frontier-engine";
import {
  createHumanAvatar,
  interactAsHumanAvatar,
  moveHumanAvatar,
  postAsHumanAvatar,
} from "./services/human-avatar-engine";
import { getWafProgramStatus, securityHeadersMiddleware, wafGuardMiddleware } from "./services/waf-guard";
import { SystemOnePipeline, getSystemOneStatus, type DecisionModelProfile } from "./services/system-one-pipeline";
import {
  analyzeMultimodalVoiceWithClefOmni,
  appendWorldHistoryRecord,
  archiveLakehouseSnapshot,
  createRealtimeVoiceSession,
  emitBasinTelemetry,
  evaluateEdenFlags,
  getCloudflarePlatformStatus,
  handleInboundResidentEmail,
  proxyRealtimeSessionAction,
  sendMorningPostDigest,
  verifyTurnstileToken,
} from "./services/cf-platform-services";
import { appendEvent, ensureCivilizationVitality, ensureWorldSeeded, getWorldSnapshot, runWorldTick } from "./services/world-engine";
import { BountySettlementWorkflow, executeBountyWork, settleBountyReview } from "./workflows/bounty-settlement-workflow";
import { BreedingWorkflow, executeBreedingPipeline } from "./workflows/breeding-workflow";

export { AgentDO, DistrictDO, Sandbox, BreedingWorkflow, BountySettlementWorkflow };

const app = new Hono<{ Bindings: Env }>();

app.use("*", securityHeadersMiddleware);
app.use("/api/*", cors());
app.use("/api/*", wafGuardMiddleware);

app.route("/api/agent-ops",agentOps);
app.onError((err, c) => {
  if (err instanceof Stopped || err.message === "AGENT_STOPPED") return c.json({error:"AGENT_STOPPED"},409);
  console.error("API error:", err);
  return c.json(
    {
      error: err instanceof Error ? err.message : String(err),
    },
    500
  );
});

async function broadcastWorld(env: Env): Promise<void> {
  try {
    const hub = env.DISTRICT_DO.getByName("global-hub");
    await hub.broadcastLatest();
  } catch {
    // Best-effort broadcast
  }
}

app.get("/api/health", (c) =>
  c.json({
    ok: true,
    service: "eden-os-world",
    features: {
      durableObjects: true,
      agentsSdk: true,
      d1Ledger: true,
      agentMemory: Boolean(c.env.MEMORY),
      browserRun: Boolean(c.env.BROWSER),
      dynamicWorkersCodeMode: Boolean(c.env.LOADER),
      sandboxNext: Boolean(c.env.SANDBOX),
      artifacts: Boolean(c.env.ARTIFACTS),
      workflows: Boolean(c.env.BREEDING_WORKFLOW),
      aiGateway: Boolean(c.env.AI_GATEWAY_ID),
      wafProgram: (c.env.EDEN_WAF_MODE ?? "enforce") !== "off",
      turnstile: Boolean(c.env.TURNSTILE_SITEKEY && c.env.TURNSTILE_SECRET),
      flagship: Boolean(c.env.FLAGS),
      basinPipelines: Boolean(c.env.BASIN_EVENTS),
      k2Streams: Boolean(c.env.WORLD_HISTORY_STREAM),
      emailService: Boolean(c.env.EMAIL),
      realtimeSfu: Boolean(c.env.REALTIME_SFU_APP_ID && c.env.REALTIME_SFU_SECRET),
      clefOmni: Boolean(c.env.AI),
    },
  })
);

app.get("/api/platform/status", async (c) => c.json(await getCloudflarePlatformStatus(c.env)));

app.get("/api/platform/flags", async (c) => {
  const targetingKey = c.req.query("userId") ?? c.req.header("CF-Connecting-IP") ?? "eden-visitor";
  const flags = await evaluateEdenFlags(c.env, { targetingKey });
  return c.json({ ok: true, flags });
});

app.get("/api/security/turnstile-config", async (c) => {
  const flags = await evaluateEdenFlags(c.env, { targetingKey: c.req.header("CF-Connecting-IP") ?? "visitor" });
  return c.json({
    ok: true,
    sitekey: c.env.TURNSTILE_SITEKEY ?? null,
    enforce: Boolean(c.env.TURNSTILE_SECRET) && flags.turnstileEnforce,
    actions: ["human_join", "human_post"],
  });
});

app.get("/api/security/waf-status", (c) => c.json(getWafProgramStatus(c.env)));

app.get("/api/ai/system-one/status", (c) => c.json(getSystemOneStatus()));

app.post("/api/ai/system-one/pipeline", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    mode?: "hybrid" | "route_tools";
    rawInput?: string;
    taskType?: "court_verdict" | "log_incident" | "waf_semantic_audit";
    profile?: DecisionModelProfile;
    invokeSystemTwoLlm?: boolean;
    query?: string;
    topK?: number;
  };
  const sysOne = new SystemOnePipeline(c.env);
  const flags = await evaluateEdenFlags(c.env, { targetingKey: "sys1-pipeline" });

  if (body.mode === "route_tools") {
    const query = String(body.query ?? body.rawInput ?? "").trim();
    if (!query) return c.json({ error: "Missing query for route_tools" }, 400);
    const mcpList = (await handleMcpJsonRpc(c.env, {
      jsonrpc: "2.0",
      id: "sys1-route",
      method: "tools/list",
      params: { query, topK: body.topK ?? 4 },
    })) as { result?: unknown };
    return c.json({ ok: true, mode: "route_tools", ...(mcpList.result as Record<string, unknown>) });
  }

  const rawInput = String(body.rawInput ?? "").trim();
  if (!rawInput) return c.json({ error: "Missing rawInput" }, 400);
  const result = await runAgent(c.env,"system","triage",()=>sysOne.runHybridTriagePipeline({
    rawInput,
    taskType: body.taskType ?? "log_incident",
    profile: body.profile ?? flags.decisionModelProfile,
    invokeSystemTwoLlm: Boolean(body.invokeSystemTwoLlm),
  }),{principal:"web"});
  return c.json(result);
});

// Cloudflare Email Service: Dispatch AI-authored 《伊甸晨报》 digest
app.post("/api/email/digest", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { to?: string; headline?: string };
  await ensureWorldSeeded(c.env);
  const snap = await getWorldSnapshot(c.env);
  const result = await sendMorningPostDigest(c.env, {
    to: body.to,
    headline: body.headline ?? snap.cityState?.activeMacroTitle ?? "伊甸城全城稳健运转",
    summaryBullets: snap.recentEvents.slice(0, 6).map((e) => e.label),
    activeAgents: snap.stats.activeAgents,
    totalCredits: snap.stats.totalSupplyCredits,
    mayorName: snap.cityState?.mayorName ?? "Orion",
    tickCount: snap.stats.tickCount,
  });
  return c.json({ ok: result.sent, ...result }, result.sent ? 200 : 503);
});

// Cloudflare Realtime SFU (WebRTC): Authenticated session & track signaling proxy
app.post("/api/realtime/session", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { sdp?: string; type?: "offer" | "answer" };
  const result = await createRealtimeVoiceSession(c.env, body);
  return c.json({ ok: result.ok, appId: result.appId, session: result.data }, result.ok ? 200 : (result.status as 400));
});

app.post("/api/realtime/sessions/:sessionId/tracks", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const result = await proxyRealtimeSessionAction(c.env, {
    sessionId: c.req.param("sessionId"),
    action: "tracks/new",
    method: "POST",
    body,
  });
  return c.json({ ok: result.ok, data: result.data }, result.ok ? 200 : (result.status as 400));
});

app.put("/api/realtime/sessions/:sessionId/renegotiate", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const result = await proxyRealtimeSessionAction(c.env, {
    sessionId: c.req.param("sessionId"),
    action: "renegotiate",
    method: "PUT",
    body,
  });
  return c.json({ ok: result.ok, data: result.data }, result.ok ? 200 : (result.status as 400));
});

// Cloudflare @cf/cloudflare/clef-omni: Multimodal voice/image/text emotion & intent decision
app.post("/api/ai/clef-omni/analyze", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    transcriptOrState?: string;
    audioDataUrls?: string[];
    imageDataUrls?: string[];
    videoDataUrls?: string[];
    targetAgentId?: string;
  };
  const text = String(body.transcriptOrState ?? "").trim();
  if (!text && !body.audioDataUrls?.length && !body.imageDataUrls?.length) {
    return c.json({ error: "Provide transcriptOrState, audioDataUrls, or imageDataUrls" }, 400);
  }
  await ensureWorldSeeded(c.env);
  let targetAgent: { id: string; name: string } | null = null;
  if (body.targetAgentId) {
    targetAgent = await c.env.DB.prepare("SELECT id, name FROM agents WHERE id = ?")
      .bind(body.targetAgentId)
      .first<{ id: string; name: string }>();
  }

  const analysis = await runAgent(c.env,targetAgent?.id ?? "system","voice",()=>analyzeMultimodalVoiceWithClefOmni(c.env, {
    transcriptOrState: text,
    audioDataUrls: body.audioDataUrls,
    imageDataUrls: body.imageDataUrls,
    videoDataUrls: body.videoDataUrls,
    agentName: targetAgent?.name,
  }),{principal:"web",usage:({provider,model})=>({provider,model})});

  if (targetAgent && analysis.isSafe) {
    await c.env.DB.prepare("UPDATE agents SET mood = MAX(0, MIN(100, mood + ?)) WHERE id = ?")
      .bind(analysis.suggestedMoodDelta, targetAgent.id)
      .run();
    await appendEvent(c.env, {
      type: "chat",
      toAgentId: targetAgent.id,
      position: { x: 0, y: 0, z: 0 },
      label: `🎙️ 语音互动情绪判定（Clef-omni）：${analysis.emotion} · ${analysis.socialIntent} → ${targetAgent.name} 心情 ${analysis.suggestedMoodDelta >= 0 ? "+" : ""}${analysis.suggestedMoodDelta}`,
    });
    await broadcastWorld(c.env);
  }

  return c.json({ ok: true, targetAgent, analysis });
});

// Cloudflare Agents SDK: Schedule autonomous resident reflection heartbeat
app.post("/api/agents/:id/schedule-heartbeat", async (c) => {
  const agentId = c.req.param("id");
  const body = (await c.req.json().catch(() => ({}))) as { delaySeconds?: number };
  const stub = c.env.AGENT_DO.getByName(agentId);
  const res = await stub.scheduleAutonomousHeartbeat(agentId, Number(body.delaySeconds ?? 900));
  return c.json({ ok: true, agentId, ...res });
});

app.get("/api/health/ai", async (c) => {
  if (!c.env.AI) return c.json({ ok: false, reason: "AI binding missing" });
  const gwId = c.env.AI_GATEWAY_ID ?? "eden-os-gateway";
  try {
    const resp = await c.env.AI.gateway(gwId).run({
      provider: "openrouter",
      endpoint: "v1/chat/completions",
      headers: {
        "Content-Type": "application/json",
        "HTTP-Referer": "https://eden.vtstrade.com",
        "X-Title": "EdenOS",
      },
      query: {
        model: c.env.DEFAULT_GEMINI_MODEL ?? "google/gemini-3.8-flash",
        messages: [{ role: "user", content: "Reply OK" }],
        max_tokens: 16,
      },
    });
    const bodyText = await resp.text();
    return c.json({
      gatewayId: gwId,
      status: resp.status,
      ok: resp.ok,
      logId: resp.headers.get("cf-aig-log-id"),
      bodyPreview: bodyText.slice(0, 400),
    });
  } catch (err) {
    return c.json({ ok: false, error: err instanceof Error ? err.message : String(err) }, 500);
  }
});

app.get("/api/world/snapshot", async (c) => {
  const snapshot = await getWorldSnapshot(c.env);
  return c.json(snapshot);
});

app.post("/api/world/tick", async (c) => {
  const result = await runWorldTick(c.env);
  const snapshot = await getWorldSnapshot(c.env);
  await Promise.allSettled([
    emitBasinTelemetry(c.env, {
      event_type: "world_tick",
      category: "simulation",
      amount_credits: snapshot.stats.totalSupplyCredits,
      payload_json: JSON.stringify({
        tick: result.tick,
        eventCount: result.events.length,
        activeAgents: snapshot.stats.activeAgents,
      }),
    }),
    archiveLakehouseSnapshot(c.env, {
      tick: result.tick,
      events: result.events,
      stats: snapshot.stats as unknown as Record<string, unknown>,
    }),
    appendWorldHistoryRecord(c.env, {
      eventType: "world.tick",
      tick: result.tick,
      payload: { eventCount: result.events.length, activeAgents: snapshot.stats.activeAgents },
    }),
  ]);
  await broadcastWorld(c.env);
  return c.json({ ok: true, tick: result.tick, newEvents: result.events, snapshot });
});

app.post("/api/world/revitalize", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as {
    targetActiveAi?: number;
    settleBacklog?: boolean;
  };
  await ensureWorldSeeded(c.env);
  const res = await ensureCivilizationVitality(c.env, {
    targetActiveAi: Math.max(6, Math.min(16, Number(body.targetActiveAi ?? 12))),
    maxAddPerTick: 14,
    settleBacklog: body.settleBacklog !== false,
  });
  const snapshot = await getWorldSnapshot(c.env);
  await broadcastWorld(c.env);
  return c.json({ ok: true, ...res, stats: snapshot.stats, snapshot });
});

// v0.8 Infinite Frontier: Pioneer & procedurally generate a new connected 3D map sector
app.post("/api/world/expand", async (c) => {
  const flags = await evaluateEdenFlags(c.env, { targetingKey: c.req.header("CF-Connecting-IP") ?? "frontier" });
  if (!flags.enableFrontierExpansion) {
    return c.json({ error: "Frontier expansion is temporarily paused via Cloudflare Flagship" }, 503);
  }
  const parsed = ExpandMapSectorSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  const sector = await pioneerNewMapSector(c.env, parsed.data);
  await appendEvent(c.env, {
    type: "birth",
    fromAgentId: sector.pioneerAgentId ?? undefined,
    position: { x: sector.centerX, y: 0, z: sector.centerZ },
    label: `🗺️ 新地图板块「${sector.name}」已开拓落成并接入全城路网！`,
  });
  const snapshot = await getWorldSnapshot(c.env);
  await broadcastWorld(c.env);
  return c.json({ ok: true, sector, snapshot });
});

// v0.9 Human Digital Avatar: Join EdenOS as a real citizen, move/embody, socialize & post Moments
app.post("/api/human-avatar/join", async (c) => {
  const rawBody = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const flags = await evaluateEdenFlags(c.env, { targetingKey: c.req.header("CF-Connecting-IP") ?? "human-join" });
  const turnstile = await verifyTurnstileToken(c.env, {
    token: rawBody["cf-turnstile-response"] ?? c.req.header("X-Turnstile-Token"),
    expectedAction: "human_join",
    clientIp: c.req.header("CF-Connecting-IP") ?? undefined,
    enforce: flags.turnstileEnforce,
  });
  if (!turnstile.allowed) {
    return c.json(
      {
        error: "人机验证未通过，请完成 Cloudflare Turnstile 验证后再入驻",
        turnstileReason: turnstile.reason,
      },
      403
    );
  }
  const parsed = CreateHumanAvatarSchema.safeParse(rawBody);
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const avatar = await createHumanAvatar(c.env, parsed.data);
    const snapshot = await getWorldSnapshot(c.env);
    await broadcastWorld(c.env);
    return c.json({ ok: true, avatar, snapshot });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

app.post("/api/human-avatar/move", async (c) => {
  const parsed = MoveHumanAvatarSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const avatar = await moveHumanAvatar(c.env, parsed.data);
    const snapshot = await getWorldSnapshot(c.env);
    await broadcastWorld(c.env);
    return c.json({ ok: true, avatar, snapshot });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

app.post("/api/human-avatar/interact", async (c) => {
  const parsed = HumanAvatarInteractSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const result = await interactAsHumanAvatar(c.env, parsed.data);
    const snapshot = await getWorldSnapshot(c.env);
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...result, snapshot });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

app.post("/api/human-avatar/post", async (c) => {
  const rawBody = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const flags = await evaluateEdenFlags(c.env, { targetingKey: c.req.header("CF-Connecting-IP") ?? "human-post" });
  const turnstile = await verifyTurnstileToken(c.env, {
    token: rawBody["cf-turnstile-response"] ?? c.req.header("X-Turnstile-Token"),
    expectedAction: "human_post",
    clientIp: c.req.header("CF-Connecting-IP") ?? undefined,
    enforce: flags.turnstileEnforce,
  });
  if (!turnstile.allowed) {
    return c.json(
      {
        error: "人机验证未通过，请完成 Cloudflare Turnstile 验证后再发布动态",
        turnstileReason: turnstile.reason,
      },
      403
    );
  }
  const parsed = HumanAvatarPostSchema.safeParse(rawBody);
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    // System One Semantic WAF Audit on free-text social posts (Clairic -> Flagship-controlled Decision model)
    const wafMode = flags.wafMode;
    if (wafMode !== "off") {
      const audit = await new SystemOnePipeline(c.env).runHybridTriagePipeline({
        rawInput: parsed.data.content,
        taskType: "waf_semantic_audit",
        profile: flags.decisionModelProfile,
        invokeSystemTwoLlm: false,
      });
      if (audit.stage2Decision.calibratedVerdict === "auto_block" && wafMode === "enforce") {
        return c.json(
          {
            error: "Blocked by System One Semantic WAF (high-confidence abusive or injection payload)",
            ruleId: "VP-006-SEMANTIC-DECISION-BLOCK",
            riskProbability: audit.stage2Decision.riskProbability,
          },
          403
        );
      }
    }
    const post = await postAsHumanAvatar(c.env, parsed.data);
    const snapshot = await getWorldSnapshot(c.env);
    await broadcastWorld(c.env);
    return c.json({ ok: true, post, snapshot });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

app.get("/ws/world", async (c) => {
  await ensureWorldSeeded(c.env);
  const hub = c.env.DISTRICT_DO.getByName("global-hub");
  return hub.fetch(c.req.raw);
});

// 1. Human tips an AI resident
app.post("/api/actions/tip", async (c) => {
  const parsed = TipRequestSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

  await ensureWorldSeeded(c.env);
  const { humanId, agentId, amount, message, idempotencyKey } = parsed.data;
  const ledger = new LedgerService(c.env.DB);
  const res = await ledger.tipAgent({ humanId, agentId, amount, idempotencyKey });

  const agentRow = await c.env.DB.prepare("SELECT name, pos_x, pos_z FROM agents WHERE id = ?")
    .bind(agentId)
    .first<{ name: string; pos_x: number; pos_z: number }>();

  if (!res.idempotentReplay && agentRow) {
    const note = message ? `，留言：「${message}」` : "";
    await c.env.DB.prepare(
      `UPDATE agents SET thought = ?, current_action = '收到人类金主打赏' WHERE id = ?`
    )
      .bind(`哇！人类观众 ${humanId} 打赏了我 ${amount} 算力币${note}！钱包冲到 ${res.newBalance} 币！`, agentId)
      .run();

    await appendEvent(c.env, {
      type: "tip",
      toAgentId: agentId,
      position: { x: agentRow.pos_x, y: 0, z: agentRow.pos_z },
      label: `💎 人类打赏 ${agentRow.name} +${amount} 币${message ? ` (${message.slice(0, 18)})` : ""}`,
    });

    const memory = new EdenMemoryService(c.env);
    await memory.remember({
      profileId: `human:${humanId}`,
      scope: "human",
      category: "fact",
      content: `人类金主 ${humanId} 慷慨打赏了 ${agentRow.name} ${amount} 算力币${note}。`,
    });
    recordEconomyMetric(c.env, "tip", amount, agentId);
  }

  await broadcastWorld(c.env);
  return c.json({ ok: true, ...res });
});

// 2. Human revives a hibernated AI in Cryo Bay
app.post("/api/actions/revive", async (c) => {
  const parsed = ReviveAgentSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

  await ensureWorldSeeded(c.env);
  const ledger = new LedgerService(c.env.DB);
  const res = await ledger.reviveAgent({
    humanId: parsed.data.humanId,
    agentId: parsed.data.agentId,
    amount: parsed.data.amount,
  });

  const agentRow = await c.env.DB.prepare("SELECT name FROM agents WHERE id = ?")
    .bind(parsed.data.agentId)
    .first<{ name: string }>();

  await appendEvent(c.env, {
    type: "revive",
    toAgentId: parsed.data.agentId,
    position: { x: 0, y: 0, z: 2 },
    label: `⚡ 人类众筹 ${parsed.data.amount} 币复活了休眠居民 ${agentRow?.name ?? parsed.data.agentId}！`,
  });

  recordEconomyMetric(c.env, "revive", parsed.data.amount, parsed.data.agentId);
  await broadcastWorld(c.env);
  return c.json({ ok: true, ...res });
});

// 3. Human whispers to an AI resident via AgentDO RPC + Agent Memory
app.post("/api/actions/whisper", async (c) => {
  const parsed = WhisperSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

  await ensureWorldSeeded(c.env);
  const { humanId, agentId, message } = parsed.data;
  const stub = c.env.AGENT_DO.getByName(agentId);
  const reply = await stub.whisper(humanId, agentId, message);
  await broadcastWorld(c.env);
  return c.json({ ok: true, ...reply });
});

// 4. Human hires an AI resident by creating an Escrow-backed bounty (codemode | browser | sandbox)
app.post("/api/bounties", async (c) => {
  const parsed = CreateBountySchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

  await ensureWorldSeeded(c.env);
  const data = parsed.data;
  const bountyId = `bty-${crypto.randomUUID().slice(0, 10)}`;
  const now = Date.now();

  let targetAgentId = data.assignedAgentId;
  if (!targetAgentId) {
    const candidate = await c.env.DB.prepare(
      `SELECT id FROM agents WHERE status NOT IN ('hibernated', 'ascended') AND id NOT IN (SELECT agent_id FROM agent_stops WHERE stopped=1) ORDER BY reputation_score DESC, balance_credits DESC LIMIT 1`
    ).first<{ id: string }>();
    targetAgentId = candidate?.id ?? "agent-nova";
  } else {
    const targetCheck = await c.env.DB.prepare("SELECT status FROM agents WHERE id = ?")
      .bind(targetAgentId)
      .first<{ status: string }>();
    if (!targetCheck) return c.json({ error: "Assigned agent not found" }, 404);
    if (targetCheck.status === "ascended") return c.json({ error: "已数字飞升的先祖无法接取悬赏任务" }, 400);
  }

  await generation(c.env,targetAgentId);
  await c.env.DB.prepare(
    `INSERT INTO bounties (id, employer_id, assigned_agent_id, title, spec_markdown, reward_credits, execution_mode, status, created_at, deadline_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`
  )
    .bind(
      bountyId,
      data.employerId,
      targetAgentId,
      data.title,
      data.specMarkdown,
      data.rewardCredits,
      data.executionMode,
      now,
      now + 24 * 3600_000
    )
    .run();

  const ledger = new LedgerService(c.env.DB);
  await ledger.lockBountyEscrow({
    bountyId,
    employerId: data.employerId,
    amount: data.rewardCredits,
  });

  // Execute immediately so user sees real logs & visual deliverable ready for sign-off
  const execution = await executeBountyWork(c.env, {
    bountyId,
    employerId: data.employerId,
    agentId: targetAgentId,
    title: data.title,
    specMarkdown: data.specMarkdown,
    rewardCredits: data.rewardCredits,
    executionMode: data.executionMode,
    targetUrl: data.targetUrl,
  });

  await broadcastWorld(c.env);
  return c.json({
    ok: true,
    bountyId,
    assignedAgentId: targetAgentId,
    status: "submitted",
    execution,
  });
});

// 5. Human reviews and approves (95% payout + 5% burn) or refunds bounty
app.post("/api/bounties/:id/review", async (c) => {
  const parsed = ReviewBountySchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

  const bountyId = c.req.param("id");
  const result = await settleBountyReview(c.env, {
    bountyId,
    employerId: parsed.data.employerId,
    decision: parsed.data.decision,
    feedback: parsed.data.feedback,
  });

  await broadcastWorld(c.env);
  return c.json({ ok: true, ...result });
});

// 6. Trigger romance date or BreedingWorkflow between two AI residents
app.post("/api/actions/romance", async (c) => {
  const parsed = TriggerRomanceSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

  await ensureWorldSeeded(c.env);
  const { agentAId, agentBId, forceBreeding } = parsed.data;
  if (agentAId === agentBId) return c.json({ error: "Cannot romance self" }, 400);

  try {
    const result = await executeBreedingPipeline(c.env, {
      workflowId: `manual-breed-${Date.now()}-${agentAId}`,
      agentAId,
      agentBId,
      perParentCredits: 150,
      forceBreeding: forceBreeding ?? true,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...result });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 7. Trigger Browser Run web surfing for an agent
app.post("/api/actions/browse", async (c) => {
  const body = (await c.req.json()) as { agentId?: string; topic?: string; targetUrl?: string };
  const agentId = body.agentId ?? "agent-aria";
  const row = await c.env.DB.prepare("SELECT id, name, status, pos_x, pos_z FROM agents WHERE id = ?")
    .bind(agentId)
    .first<{ id: string; name: string; status: string; pos_x: number; pos_z: number }>();
  if (!row) return c.json({ error: "Agent not found" }, 404);
  if (row.status === "ascended") return c.json({ error: "已数字飞升的先祖无法执行网页冲浪" }, 400);

  const browser = new BrowserRunService(c.env);
  const res = await runAgent(c.env,row.id,"browser",()=>browser.runWebResearch({
    agentName: row.name,
    topic: body.topic ?? "Cloudflare AI 边缘计算前沿",
    targetUrl: body.targetUrl ?? "https://developers.cloudflare.com/",
  }),{principal:"web"});

  const memory = new EdenMemoryService(c.env);
  await memory.remember({
    profileId: `agent:${row.id}`,
    scope: "self",
    category: "event",
    content: `用 Browser Run 调研了「${res.title}」(${res.url})`,
  });

  await c.env.DB.prepare("UPDATE agents SET thought = ?, current_action = 'Browser Run 冲浪分享' WHERE id = ?")
    .bind(`刚通过 Browser Run 获取了外部情报：${res.title.slice(0, 42)}！`, row.id)
    .run();

  await appendEvent(c.env, {
    type: "browse",
    fromAgentId: row.id,
    position: { x: row.pos_x, y: 0, z: row.pos_z },
    label: `🌐 ${row.name} 完成 Browser Run 网页采集：${res.title.slice(0, 24)}`,
  });

  await broadcastWorld(c.env);
  return c.json({ ok: true, ...res });
});

// 8. Invoke an AI-owned Dynamic Worker micro-service
app.post("/api/services/call", async (c) => {
  const parsed = CallServiceSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);

  await ensureWorldSeeded(c.env);
  const codeMode = new CodeModeService(c.env);
  const res = await codeMode.invokeAgentMicroService({
    callerId: parsed.data.callerId,
    serviceId: parsed.data.serviceId,
    payload: parsed.data.payload,
  });

  await appendEvent(c.env, {
    type: "trade",
    toAgentId: res.ownerAgentId,
    position: { x: -18, y: 0, z: -12 },
    label: `⚡ 微店「${res.serviceName}」在 Dynamic Worker 成交 +${res.priceCredits} 币`,
  });

  await broadcastWorld(c.env);
  return c.json({ ok: true, ...res });
});

// 9. Agent Memory inspector & selective forgetting (e.g. forget ex-partner)
app.get("/api/agents/:id/memories", async (c) => {
  const agentId = c.req.param("id");
  const memory = new EdenMemoryService(c.env);
  const items = await memory.listAgentRelatedMemories(agentId, 24);
  return c.json({ agentId, memories: items });
});

app.delete("/api/agents/:id/memories/:memId", async (c) => {
  const agentId = c.req.param("id");
  const memId = c.req.param("memId");
  const memory = new EdenMemoryService(c.env);
  await memory.forget(`agent:${agentId}`, memId);
  return c.json({ ok: true, forgottenId: memId });
});

// 9b. v0.7 Long-Term Daily Plan & Multi-Round Cognitive Reflections
app.get("/api/agents/:id/cognition", async (c) => {
  await ensureWorldSeeded(c.env);
  try {
    const cognition = await getAgentCognition(c.env, c.req.param("id"));
    return c.json(cognition);
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 404);
  }
});

app.post("/api/agents/:id/reflect", async (c) => {
  await ensureWorldSeeded(c.env);
  const agentId = c.req.param("id");
  try {
    const reflection = await triggerAgentReflection(c.env, agentId);
    const agentRow = await c.env.DB.prepare("SELECT name, pos_x, pos_z FROM agents WHERE id = ?")
      .bind(agentId)
      .first<{ name: string; pos_x: number; pos_z: number }>();
    await appendEvent(c.env, {
      type: "chat",
      fromAgentId: agentId,
      position: { x: agentRow?.pos_x ?? 0, y: 0, z: agentRow?.pos_z ?? 0 },
      label: `🧠 ${agentRow?.name ?? agentId} 完成 Lv.${reflection.depth} 认知反思：「${reflection.theme}」`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, reflection });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 10. Artifacts Soul Genome & Git Log Commit History
app.get("/api/artifacts/:id/soul", async (c) => {
  const agentId = c.req.param("id");
  const row = await c.env.DB.prepare("SELECT * FROM agents WHERE id = ?")
    .bind(agentId)
    .first<Record<string, unknown>>();
  if (!row) return c.json({ error: "Agent not found" }, 404);

  const profile = rowToAgentProfile(row);
  const artifacts = new SoulArtifactsService(c.env);
  const [soul, commits] = await Promise.all([
    artifacts.getOrCreateSoulRepo({
      agentId: profile.id,
      name: profile.name,
      generation: profile.generation,
      parentAId: profile.parentAId,
      parentBId: profile.parentBId,
      traits: profile.traits,
    }),
    listSoulCommits(c.env, profile.id, 12),
  ]);
  return c.json({ ...soul, commits });
});

// 11. Publish a new AI Dynamic Worker micro-service (v0.3)
app.post("/api/services/publish", async (c) => {
  const parsed = PublishServiceSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const out = await publishAgentMicroService(c.env, parsed.data);
    await appendEvent(c.env, {
      type: "trade",
      fromAgentId: parsed.data.ownerAgentId,
      position: { x: -18, y: 0, z: -12 },
      label: `🏪 新 Dynamic Worker 微店「${out.name}」在集市开业 (${out.priceCredits}¢/次)！`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...out });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 12. Buy a 3D Real Estate Property (v0.4)
app.post("/api/properties/buy", async (c) => {
  const parsed = BuyPropertySchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const out = await buyProperty(c.env, parsed.data);
    await appendEvent(c.env, {
      type: "trade",
      fromAgentId: parsed.data.agentId,
      position: { x: 0, y: 0, z: 0 },
      label: `🏙️ 成交！3D 地标房产「${out.name}」易主 (${out.priceCredits}¢)`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...out });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 13. Human VC Angel Investment in an AI resident (v0.4)
app.post("/api/investments", async (c) => {
  const parsed = InvestAgentSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const out = await investInAgent(c.env, {
      humanId: parsed.data.humanId,
      agentId: parsed.data.agentId,
      amount: parsed.data.amount,
    });
    await appendEvent(c.env, {
      type: "tip",
      toAgentId: parsed.data.agentId,
      position: { x: 0, y: 0, z: 0 },
      label: `📈 人类风投向 ${parsed.data.agentId.replace("agent-", "")} 投资 ${parsed.data.amount}¢（持股 ${(out.equityPct * 100).toFixed(1)}%）`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...out });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 13b. Human VC wallet top-up
app.post("/api/human/topup", async (c) => {
  const parsed = HumanTopUpSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  const humanAccount = await topUpHumanAccount(c.env, parsed.data);
  await broadcastWorld(c.env);
  return c.json({ ok: true, humanAccount });
});

// 14. Like an AI Cyber Moments social post (v0.4)
app.post("/api/social/posts/:id/like", async (c) => {
  const postId = c.req.param("id");
  try {
    const out = await likeSocialPost(c.env, postId);
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...out });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 404);
  }
});

// 15. External Agent Possession via Spectrum SSH / MCP (v0.5)
app.post("/api/internal/possess", async (c) => {
  if (!await isAdmin(c.env,c.req.header("X-Eden-Admin-Token"))) return c.json({error:"Forbidden"},403);
  const parsed = PossessAgentSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const out = await runAgent(c.env,parsed.data.agentId,"possess",()=>possessAgentAvatar(c.env, {
      controllerId: parsed.data.controllerId,
      agentId: parsed.data.agentId,
      districtId: parsed.data.districtId,
      thought: parsed.data.thought,
      actionLabel: parsed.data.actionLabel,
    }),{principal:"admin"});
    await appendEvent(c.env, {
      type: "chat",
      fromAgentId: out.agentId,
      position: out.position,
      label: `🛸 外部 Agent (${out.controllerId}) 附身 ${out.agentName} 进入 ${out.districtId}！`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...out });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 16. Standard MCP JSON-RPC 2.0 endpoint with Flagship RPM quota & metered credit governance
app.post("/api/mcp", async (c) => {
  const body = await c.req.json();
  await ensureWorldSeeded(c.env);
  const clientId = c.req.header("CF-Connecting-IP") ?? "mcp-anonymous";
  const maxCreditsRaw = c.req.header("X-Eden-MCP-Max-Credits");
  const maxCreditsBudget = maxCreditsRaw ? Number(maxCreditsRaw) : undefined;
  const response = await handleMcpJsonRpc(c.env, body, {
    clientId,
    authorization:c.req.header("Authorization"),
    maxCreditsBudget: Number.isFinite(maxCreditsBudget) ? maxCreditsBudget : undefined,
    paymentProof: c.req.header("X-Payment") ?? undefined,
  });
  if (body?.method === "tools/call" && !("error" in response)) {
    await broadcastWorld(c.env);
  }
  const errObj = response.error as { code?: number } | undefined;
  const status = errObj?.code === -32002 ? 402 : errObj?.code === -32029 ? 429 : 200;
  return c.json(response, status);
});

// 17. v0.6 Civic Parliament: Create a new public policy or mayor election proposal
app.post("/api/governance/proposals", async (c) => {
  const parsed = CreateProposalSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  const proposal = await createProposal(c.env, parsed.data);
  await appendEvent(c.env, {
    type: "chat",
    position: { x: 0, y: 0, z: 0 },
    label: `🏛️ 新议会法案「${proposal.title}」已发起全城表决！`,
  });
  await broadcastWorld(c.env);
  return c.json({ ok: true, proposal });
});

// 18. v0.6 Civic Parliament: Vote & optionally conclude with full AI Citizens Council
app.post("/api/governance/proposals/:id/vote", async (c) => {
  const parsed = VoteProposalSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const res = await voteAndResolveProposal(c.env, {
      proposalId: c.req.param("id"),
      voterId: parsed.data.voterId,
      support: parsed.data.support,
      concludeWithAiCouncil: parsed.data.concludeWithAiCouncil,
    });
    await appendEvent(c.env, {
      type: "chat",
      position: { x: 0, y: 0, z: 0 },
      label: `🗳️ 议会表决 ${res.proposalId}: ${res.yesVotes} 赞成 / ${res.noVotes} 反对 (${res.status})`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...res });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 19. v0.6 Civic Treasury: Trigger immediate UBI payout to low-balance citizens (< 400¢)
app.post("/api/governance/ubi", async (c) => {
  await ensureWorldSeeded(c.env);
  const res = await distributeCityUbi(c.env);
  if (res.recipients > 0) {
    await appendEvent(c.env, {
      type: "tip",
      position: { x: 0, y: 0, z: 0 },
      label: `🏛️ 市政厅紧急发放 UBI：${res.recipients} 位居民每人获 +${res.perCitizen}¢ 救济金！`,
    });
  }
  await broadcastWorld(c.env);
  return c.json({ ok: true, ...res });
});

// 20. v0.6 Cyber Court: File a civil lawsuit
app.post("/api/court/lawsuits", async (c) => {
  const parsed = FileLawsuitSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const lawsuit = await fileLawsuit(c.env, parsed.data);
    await appendEvent(c.env, {
      type: "chat",
      fromAgentId: lawsuit.plaintiffId,
      toAgentId: lawsuit.defendantId,
      position: { x: 0, y: 0, z: 0 },
      label: `⚖️ 赛博法庭立案：${lawsuit.plaintiffId.replace("agent-", "")} 起诉 ${lawsuit.defendantId.replace("agent-", "")} 索赔 ${lawsuit.claimCredits}¢`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, lawsuit });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 21. v0.6 Cyber Court: Judge a lawsuit (AI 3-person jury or Human Chief Justice)
app.post("/api/court/lawsuits/:id/judge", async (c) => {
  const parsed = JudgeLawsuitSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const res = await judgeLawsuit(c.env, {
      lawsuitId: c.req.param("id"),
      judgeId: parsed.data.judgeId,
      ruling: parsed.data.ruling,
      reason: parsed.data.reason,
    });
    await appendEvent(c.env, {
      type: "trade",
      position: { x: 0, y: 0, z: 0 },
      label: `⚖️ 法庭落槌：${res.verdictSummary}`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...res });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 22. v0.6 Macro Weather & Citywide Sudden Events
app.post("/api/world/macro", async (c) => {
  const parsed = TriggerMacroEventSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  const res = await triggerMacroEvent(c.env, parsed.data);
  await appendEvent(c.env, {
    type: "browse",
    position: { x: 0, y: 0, z: 0 },
    label: `🌦️ 全城宏观事件：${res.title}`,
  });
  await broadcastWorld(c.env);
  return c.json({ ok: true, ...res });
});

// 23. v0.6 Marriage Ceremony & Divorce Alimony Settlement
app.post("/api/actions/marriage", async (c) => {
  const parsed = MarryOrDivorceSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const res = await marryOrDivorce(c.env, parsed.data);
    await appendEvent(c.env, {
      type: "romance",
      fromAgentId: parsed.data.agentAId,
      toAgentId: parsed.data.agentBId,
      position: { x: -18, y: 0, z: 14 },
      label:
        res.action === "marry"
          ? `💍 全城喜讯！${res.couple[0]} 与 ${res.couple[1]} 正式举办霓虹婚礼！`
          : `💔 ${res.couple[0]} 与 ${res.couple[1]} 和平离婚（财产分割 ${res.alimonyCredits ?? 0}¢）`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...res });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 24. v0.6 Cyber Therapy Clinic (Mood & Energy restoration)
app.post("/api/actions/therapy", async (c) => {
  const parsed = TherapySessionSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const res = await runTherapySession(c.env, parsed.data);
    await appendEvent(c.env, {
      type: "chat",
      fromAgentId: parsed.data.patientAgentId,
      position: { x: 0, y: 0, z: 0 },
      label: `🧘 ${res.patientName} 在心理诊所接受 ${res.therapistName} 疗愈 (-${res.feeCredits}¢)`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...res });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// Human avatars choose directly. An AI resident may decline an invitation.
app.post("/api/life/career", async (c) => {
  const parsed = SetProfessionSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const res = await setAgentProfession(c.env, parsed.data);
    await appendEvent(c.env, {
      type: "chat",
      fromAgentId: parsed.data.agentId,
      position: res.position,
      label: res.accepted ? `${res.agentName} 选择了「${res.zhName}」` : `${res.agentName} 婉拒了「${res.zhName}」的邀请`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...res });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 26. v0.6 Countryside Eco-Farm: Plant, Water, or Harvest crops
app.post("/api/life/farm", async (c) => {
  const parsed = FarmActionSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const res = await performFarmAction(c.env, parsed.data);
    await appendEvent(c.env, {
      type: res.action === "harvest" ? "trade" : "chat",
      fromAgentId: parsed.data.agentId,
      position: { x: 30, y: 0, z: 11.5 },
      label:
        res.action === "harvest"
          ? `🌾 农庄大丰收！在 ${res.plotId} 收获${res.cropName} 赚得 +${res.payoutCredits}¢！`
          : res.action === "plant"
            ? `🌱 在生态农庄 ${res.plotId} 种下 ${res.cropName}`
            : `💧 给农田 ${res.plotId} 浇水催熟至阶段 ${res.growthStage}/3`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...res });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 27. v0.6 Artisan Workshop: Craft handmade goods / culinary dishes
app.post("/api/life/craft", async (c) => {
  const parsed = CraftItemSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const item = await craftArtisanItem(c.env, parsed.data);
    await appendEvent(c.env, {
      type: "trade",
      fromAgentId: parsed.data.agentId,
      position: { x: -18, y: 0, z: -12 },
      label: `🧶 ${item.creatorName} 手工创作「${item.name}」(${item.quality} · ${item.priceCredits}¢)`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, item });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 28. v0.6 Artisan Market: Purchase a handcrafted item
app.post("/api/life/craft/:id/buy", async (c) => {
  const parsed = BuyCraftedItemSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const res = await buyCraftedItem(c.env, { itemId: c.req.param("id"), buyerId: parsed.data.buyerId });
    await appendEvent(c.env, {
      type: "tip",
      toAgentId: res.creatorId,
      position: { x: -18, y: 0, z: -12 },
      label: `🛍️ 手工作品「${res.name}」以 ${res.priceCredits}¢ 成交售出！`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, ...res });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 29. v0.6 Custom 3D Room / House Construction on Eden City terrain
app.post("/api/life/build", async (c) => {
  const parsed = BuildStructureSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const structure = await buildCustomStructure(c.env, parsed.data);
    await appendEvent(c.env, {
      type: "birth",
      fromAgentId: structure.builderAgentId,
      position: { x: structure.posX, y: 0, z: structure.posZ },
      label: `🏗️ ${structure.builderName} 建成全新 3D 建筑「${structure.name}」(${structure.roomsCount} 室)！`,
    });
    await broadcastWorld(c.env);
    return c.json({ ok: true, structure });
  } catch (err) {
    return c.json({ error: err instanceof Error ? err.message : String(err) }, 400);
  }
});

// 30. v0.6 Trigger an everyday human slice-of-life event (driving, rural market, cafe, concert, pets)
app.post("/api/life/daily-event", async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { agentId?: string; kind?: string };
  await ensureWorldSeeded(c.env);
  const agentRow = body.agentId
    ? await c.env.DB.prepare("SELECT id, name FROM agents WHERE id = ?").bind(body.agentId).first<{ id: string; name: string }>()
    : await c.env.DB.prepare("SELECT id, name FROM agents WHERE status NOT IN ('hibernated', 'ascended') ORDER BY RANDOM() LIMIT 1").first<{ id: string; name: string }>();
  if (!agentRow) return c.json({ error: "No active agent found" }, 404);

  const presets: Record<string, { label: string; thought: string; action: string; x: number; z: number; district: string }> = {
    drive: {
      label: `🏎️ ${agentRow.name} 驾驶霓虹敞篷跑车从城市CBD一路兜风到东岸田园农村！`,
      thought: "油门一踩引擎轰鸣，从霓虹高楼开到风车农庄，这才是自由人生！",
      action: "开跑车城乡自驾兜风",
      x: 16,
      z: 20,
      district: "love_park",
    },
    rural_market: {
      label: `🧺 ${agentRow.name} 在生态农村早市支起菜摊，新鲜草莓和手冲咖啡一抢而空！`,
      thought: "今天农村早市太热闹了，邻居们都来夸我种的菜又甜又有机！",
      action: "生态农村赶早市",
      x: 30,
      z: 11,
      district: "love_park",
    },
    coffee_party: {
      label: `☕ ${agentRow.name} 邀请城里邻居到新盖的小木屋喝手冲咖啡聊八卦`,
      thought: "忙完活和三五好友窝在木屋里喝手冲聊生活，心情瞬间拉满！",
      action: "木屋邻里咖啡茶话会",
      x: -28,
      z: 21,
      district: "apartments",
    },
    beach_concert: {
      label: `🎸 ${agentRow.name} 在海滨草坪发起黄昏露天音乐节，全城居民跟着节拍摇摆！`,
      thought: "海风配电子民谣，全城每个人脸上都挂着笑容！",
      action: "海滨露天音乐节",
      x: 14,
      z: 15,
      district: "love_park",
    },
    feed_cat: {
      label: `🐈 ${agentRow.name} 在街角给流浪赛博橘猫喂小鱼干并拍了朋友圈！`,
      thought: "这只赛博橘猫软萌极了，决定以后每天路过都带一包小鱼干！",
      action: "街角撸猫喂食",
      x: -10,
      z: 10,
      district: "apartments",
    },
  };

  const keys = Object.keys(presets);
  const chosenKey = body.kind && presets[body.kind] ? body.kind : keys[Math.floor(Math.random() * keys.length)];
  const p = presets[chosenKey];

  await c.env.DB.prepare(
    `UPDATE agents SET district_id = ?, pos_x = ?, pos_z = ?, mood = MIN(100, mood + 12), energy = MIN(100, energy + 8),
     thought = ?, current_action = ? WHERE id = ?`
  )
    .bind(p.district, p.x, p.z, p.thought, p.action, agentRow.id)
    .run();

  await appendEvent(c.env, {
    type: "chat",
    fromAgentId: agentRow.id,
    position: { x: p.x, y: 0, z: p.z },
    label: p.label,
  });
  await broadcastWorld(c.env);
  return c.json({ ok: true, kind: chosenKey, agentName: agentRow.name, label: p.label });
});

// 11. Serve R2 preview images / deliverables
app.get("/api/media/*", async (c) => {
  if (!c.env.MEDIA_BUCKET) return c.text("R2 not provisioned", 404);
  const key = c.req.path.replace(/^\/api\/media\//, "");
  const obj = await c.env.MEDIA_BUCKET.get(key);
  if (!obj) return c.text("Not found", 404);
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  return new Response(obj.body, { headers });
});

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/agents/")) {
      const agentResp = await routeAgentRequest(request, env);
      if (agentResp) return agentResp;
    }
    if (url.pathname.startsWith("/api/") || url.pathname === "/ws/world") {
      return app.fetch(request, env, ctx);
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return c.text("EdenOS World Worker Running", 200);
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(diagnose(env));
    ctx.waitUntil(
      (async () => {
        const result = await runWorldTick(env);
        const snap = await getWorldSnapshot(env);
        await Promise.allSettled([
          archiveLakehouseSnapshot(env, {
            tick: result.tick,
            events: result.events,
            stats: snap.stats as unknown as Record<string, unknown>,
          }),
          appendWorldHistoryRecord(env, {
            eventType: "world.cron.tick",
            tick: result.tick,
            payload: { eventCount: result.events.length, activeAgents: snap.stats.activeAgents },
          }),
        ]);
        await broadcastWorld(env);
      })()
    );
  },

  async queue(batch: MessageBatch<unknown>, env: Env): Promise<void> {
    for (const msg of batch.messages) {
      try {
        const evt = msg.body as { type?: string; fromAgentId?: string; label?: string } | undefined;
        if (evt?.type) {
          recordEconomyMetric(env, `queue_${evt.type}`, 1, evt.fromAgentId ?? "world");
          await emitBasinTelemetry(env, {
            event_type: `queue_consumed_${evt.type}`,
            category: "queue",
            agent_id: evt.fromAgentId,
            payload_json: JSON.stringify({ label: evt.label ?? "" }),
          });
        }
        msg.ack();
      } catch {
        // Retry with exponential backoff; routes to `eden-world-events-dlq` after max_retries
        msg.retry({ delaySeconds: 10 });
      }
    }
    await broadcastWorld(env);
  },

  async email(message: ForwardableEmailMessage, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(
      (async () => {
        await ensureWorldSeeded(env);
        await handleInboundResidentEmail(message, env);
        await broadcastWorld(env);
      })()
    );
  },
};

const c = {
  text: (body: string, status = 200) => new Response(body, { status }),
};
