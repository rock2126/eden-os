import { Sandbox } from "@cloudflare/sandbox";
import { routeAgentRequest } from "agents";
import { Hono } from "hono";
import { cors } from "hono/cors";
import {
  BuyPropertySchema,
  CallServiceSchema,
  CreateBountySchema,
  InvestAgentSchema,
  PossessAgentSchema,
  PublishServiceSchema,
  ReviveAgentSchema,
  ReviewBountySchema,
  TipRequestSchema,
  TriggerRomanceSchema,
  WhisperSchema,
} from "@eden/shared";
import type { Env } from "./env";
import { AgentDO } from "./durable-objects/agent-do";
import { DistrictDO } from "./durable-objects/district-do";
import { EdenMemoryService } from "./services/agent-memory";
import { BrowserRunService } from "./services/browser-run";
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
} from "./services/society-expansion";
import { SoulArtifactsService } from "./services/soul-artifacts";
import { appendEvent, ensureWorldSeeded, getWorldSnapshot, runWorldTick } from "./services/world-engine";
import { BountySettlementWorkflow, executeBountyWork, settleBountyReview } from "./workflows/bounty-settlement-workflow";
import { BreedingWorkflow, executeBreedingPipeline } from "./workflows/breeding-workflow";

export { AgentDO, DistrictDO, Sandbox, BreedingWorkflow, BountySettlementWorkflow };

const app = new Hono<{ Bindings: Env }>();

app.use("/api/*", cors());

app.onError((err, c) => {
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
      d1Ledger: true,
      agentMemory: Boolean(c.env.MEMORY),
      browserRun: Boolean(c.env.BROWSER),
      dynamicWorkersCodeMode: Boolean(c.env.LOADER),
      sandboxNext: Boolean(c.env.SANDBOX),
      artifacts: Boolean(c.env.ARTIFACTS),
      workflows: Boolean(c.env.BREEDING_WORKFLOW),
      aiGateway: Boolean(c.env.AI_GATEWAY_ID),
    },
  })
);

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
  await broadcastWorld(c.env);
  return c.json({ ok: true, tick: result.tick, newEvents: result.events, snapshot });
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
      `SELECT id FROM agents WHERE status != 'hibernated' ORDER BY reputation_score DESC, balance_credits DESC LIMIT 1`
    ).first<{ id: string }>();
    targetAgentId = candidate?.id ?? "agent-nova";
  }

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
  const row = await c.env.DB.prepare("SELECT id, name, pos_x, pos_z FROM agents WHERE id = ?")
    .bind(agentId)
    .first<{ id: string; name: string; pos_x: number; pos_z: number }>();
  if (!row) return c.json({ error: "Agent not found" }, 404);

  const browser = new BrowserRunService(c.env);
  const res = await browser.runWebResearch({
    agentName: row.name,
    topic: body.topic ?? "Cloudflare AI 边缘计算前沿",
    targetUrl: body.targetUrl ?? "https://developers.cloudflare.com/",
  });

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
  const parsed = PossessAgentSchema.safeParse(await c.req.json());
  if (!parsed.success) return c.json({ error: parsed.error.flatten() }, 400);
  await ensureWorldSeeded(c.env);
  try {
    const out = await possessAgentAvatar(c.env, {
      controllerId: parsed.data.controllerId,
      agentId: parsed.data.agentId,
      districtId: parsed.data.districtId,
      thought: parsed.data.thought,
      actionLabel: parsed.data.actionLabel,
    });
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

// 16. Standard MCP JSON-RPC 2.0 endpoint for external Claude Code / Codex / OpenCode agents (v0.5)
app.post("/api/mcp", async (c) => {
  const body = await c.req.json();
  await ensureWorldSeeded(c.env);
  const response = await handleMcpJsonRpc(c.env, body);
  if (body?.method === "tools/call") {
    await broadcastWorld(c.env);
  }
  return c.json(response);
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
    ctx.waitUntil(
      (async () => {
        await runWorldTick(env);
        await broadcastWorld(env);
      })()
    );
  },

  async queue(batch: MessageBatch<unknown>, env: Env): Promise<void> {
    for (const msg of batch.messages) {
      const evt = msg.body as { type?: string; fromAgentId?: string } | undefined;
      if (evt?.type) {
        recordEconomyMetric(env, `queue_${evt.type}`, 1, evt.fromAgentId ?? "world");
      }
      msg.ack();
    }
    await broadcastWorld(env);
  },
};

const c = {
  text: (body: string, status = 200) => new Response(body, { status }),
};
