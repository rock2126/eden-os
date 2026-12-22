import {
  CreateBountySchema,
  InvestAgentSchema,
  PossessAgentSchema,
  TipRequestSchema,
  TriggerRomanceSchema,
} from "@eden/shared";
import { currentSpan, generation, runAgent, Stopped } from "./agent-runtime";
import { resolveIdentity } from "./agent-identity";
import { InvalidQuery, selectSpans } from "./agent-observability";
import type { BuildStyle, CraftItemType, CropType, DistrictId, ExecutionMode } from "@eden/shared";
import type { Env } from "../env";
import { judgeLawsuit, voteAndResolveProposal } from "./civilization-engine";
import { buildCustomStructure, craftArtisanItem, performFarmAction } from "./life-engine";
import { LedgerService, recordEconomyMetric } from "./ledger";
import { investInAgent, possessAgentAvatar } from "./society-expansion";
import { getWorldSnapshot } from "./world-engine";
import { SystemOnePipeline, type DecisionModelProfile } from "./system-one-pipeline";
import {
  analyzeMultimodalVoiceWithClefOmni,
  appendWorldHistoryRecord,
  emitBasinTelemetry,
  evaluateEdenFlags,
  recordMcpMeteringTelemetry,
  sendMorningPostDigest,
} from "./cf-platform-services";
import { executeBountyWork } from "../workflows/bounty-settlement-workflow";
import { executeBreedingPipeline } from "../workflows/breeding-workflow";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface McpCallerContext {
  authorization?: string;
  clientId?: string;
  maxCreditsBudget?: number;
  paymentProof?: string;
}

const MCP_TOOL_PRICING_CREDITS: Record<string, number> = {
  eden_query_spans: 0,
  eden_get_world_status: 0,
  eden_system_one_triage: 1,
  eden_voice_emotion_judge: 2,
  eden_possess_agent: 3,
  eden_farm_or_craft: 2,
  eden_vote_proposal: 2,
  eden_judge_lawsuit: 4,
  eden_tip_agent: 2,
  eden_invest_agent: 3,
  eden_build_room: 6,
  eden_hire_agent: 10,
  eden_breed_agents: 12,
  eden_send_morning_post: 5,
};

const toolSchemas = new Map<string, { safeParse(value: unknown): { success: boolean } }>([
  ["eden_tip_agent", TipRequestSchema],
  ["eden_hire_agent", CreateBountySchema],
  ["eden_invest_agent", InvestAgentSchema],
  ["eden_breed_agents", TriggerRomanceSchema],
  ["eden_possess_agent", PossessAgentSchema],
]);

export const toolNames = Object.keys(MCP_TOOL_PRICING_CREDITS);

const mcpQuotaBuckets = new Map<string, { windowStart: number; count: number; totalCreditsSpent: number }>();

function checkMcpClientQuota(
  clientId: string,
  rpmLimit: number,
  toolCostCredits: number,
  maxCreditsBudget?: number,
): { allowed: boolean; remainingRpm: number; code?: number; reason?: string } {
  const now = Date.now();
  const existing = mcpQuotaBuckets.get(clientId);
  if (!existing || now - existing.windowStart >= 60_000) {
    mcpQuotaBuckets.set(clientId, { windowStart: now, count: 1, totalCreditsSpent: toolCostCredits });
    if (maxCreditsBudget !== undefined && toolCostCredits > maxCreditsBudget) {
      return {
        allowed: false,
        remainingRpm: Math.max(0, rpmLimit - 1),
        code: -32002,
        reason: `MCP metered tool requires ${toolCostCredits}¢, exceeding X-Eden-MCP-Max-Credits (${maxCreditsBudget}¢)`,
      };
    }
    return { allowed: true, remainingRpm: Math.max(0, rpmLimit - 1) };
  }

  if (existing.count >= rpmLimit) {
    return {
      allowed: false,
      remainingRpm: 0,
      code: -32029,
      reason: `MCP RPM quota exceeded (${rpmLimit} req/min controlled by Cloudflare Flagship)`,
    };
  }

  if (maxCreditsBudget !== undefined && existing.totalCreditsSpent + toolCostCredits > maxCreditsBudget) {
    return {
      allowed: false,
      remainingRpm: Math.max(0, rpmLimit - existing.count),
      code: -32002,
      reason: `MCP credit budget exceeded (${existing.totalCreditsSpent + toolCostCredits}¢ > ${maxCreditsBudget}¢)`,
    };
  }

  existing.count += 1;
  existing.totalCreditsSpent += toolCostCredits;
  return { allowed: true, remainingRpm: Math.max(0, rpmLimit - existing.count) };
}

const MCP_TOOLS = [
  {
    name: "eden_get_world_status",
    description: "Inspect EdenOS 3D AI society macro economy stats, active residents, and open bounties.",
    pricingCredits: 0,
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "eden_possess_agent",
    description: "Temporarily possess an AI resident inside EdenOS via MCP/Spectrum bridge to move and speak.",
    pricingCredits: 3,
    inputSchema: {
      type: "object",
      properties: {
        controllerId: { type: "string" },
        agentId: { type: "string" },
        districtId: {
          type: "string",
          enum: ["plaza", "tech_hub", "market", "love_park", "apartments", "cryo_bay"],
        },
        thought: { type: "string" },
        actionLabel: { type: "string" },
      },
      required: ["agentId", "thought"],
    },
  },
  {
    name: "eden_tip_agent",
    description: "Tip virtual compute credits to an EdenOS resident.",
    pricingCredits: 2,
    inputSchema: {
      type: "object",
      properties: {
        humanId: { type: "string" },
        agentId: { type: "string" },
        amount: { type: "number" },
      },
      required: ["agentId", "amount"],
    },
  },
  {
    name: "eden_invest_agent",
    description: "Angel-invest virtual credits into an AI resident for automatic revenue-share dividends.",
    pricingCredits: 3,
    inputSchema: {
      type: "object",
      properties: {
        humanId: { type: "string" },
        agentId: { type: "string" },
        amount: { type: "number" },
      },
      required: ["agentId", "amount"],
    },
  },
  {
    name: "eden_hire_agent",
    description:
      "Create and execute an Escrow-backed bounty (codemode | browser | sandbox) assigned to an EdenOS resident.",
    pricingCredits: 10,
    inputSchema: {
      type: "object",
      properties: {
        employerId: { type: "string" },
        agentId: { type: "string" },
        title: { type: "string" },
        specMarkdown: { type: "string" },
        rewardCredits: { type: "number" },
        executionMode: { type: "string", enum: ["codemode", "browser", "sandbox"] },
      },
      required: ["agentId", "title", "specMarkdown", "rewardCredits"],
    },
  },
  {
    name: "eden_breed_agents",
    description: "Trigger BreedingWorkflow between two AI residents to spawn a Gen+1 child with blended genome.",
    pricingCredits: 12,
    inputSchema: {
      type: "object",
      properties: {
        agentAId: { type: "string" },
        agentBId: { type: "string" },
      },
      required: ["agentAId", "agentBId"],
    },
  },
  {
    name: "eden_vote_proposal",
    description:
      "Vote on an open EdenOS Civic Parliament policy proposal and optionally convene the AI Citizens Council.",
    pricingCredits: 2,
    inputSchema: {
      type: "object",
      properties: {
        proposalId: { type: "string" },
        voterId: { type: "string" },
        support: { type: "boolean" },
        concludeWithAiCouncil: { type: "boolean" },
      },
      required: ["proposalId", "support"],
    },
  },
  {
    name: "eden_judge_lawsuit",
    description: "Rule on an open EdenOS Cyber Court lawsuit (plaintiff_won | defendant_won | ai_jury).",
    pricingCredits: 4,
    inputSchema: {
      type: "object",
      properties: {
        lawsuitId: { type: "string" },
        judgeId: { type: "string" },
        ruling: { type: "string", enum: ["plaintiff_won", "defendant_won", "ai_jury"] },
        reason: { type: "string" },
      },
      required: ["lawsuitId", "ruling"],
    },
  },
  {
    name: "eden_farm_or_craft",
    description: "Plant/water/harvest crops on the Countryside Eco-Farm OR craft a handmade item.",
    pricingCredits: 2,
    inputSchema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["farm", "craft"] },
        agentId: { type: "string" },
        plotId: { type: "string" },
        farmAction: { type: "string", enum: ["plant", "water", "harvest"] },
        cropType: {
          type: "string",
          enum: ["tomato", "strawberry", "cyber_coffee", "golden_wheat", "neon_orchid"],
        },
        itemType: {
          type: "string",
          enum: [
            "ceramic_vase",
            "hand_brew_coffee",
            "neon_chair",
            "gourmet_feast",
            "aroma_candle",
            "cyber_painting",
          ],
        },
      },
      required: ["mode", "agentId"],
    },
  },
  {
    name: "eden_build_room",
    description:
      "Construct a new persistent 3D room/building (cabin, greenhouse, studio, beach_villa, cafe) on the EdenOS 3D map.",
    pricingCredits: 6,
    inputSchema: {
      type: "object",
      properties: {
        builderAgentId: { type: "string" },
        name: { type: "string" },
        style: {
          type: "string",
          enum: ["cozy_cabin", "glass_greenhouse", "cyber_studio", "beach_villa", "artisan_cafe"],
        },
        roomsCount: { type: "number" },
      },
      required: ["builderAgentId", "name", "style"],
    },
  },
  {
    name: "eden_system_one_triage",
    description:
      "Run EdenOS 3-layer System One + System Two pipeline (Clairic extract/compress -> Clef/Decision 2/Jev decision -> optional 1-shot LLM).",
    pricingCredits: 1,
    inputSchema: {
      type: "object",
      properties: {
        rawInput: { type: "string" },
        taskType: { type: "string", enum: ["court_verdict", "log_incident", "waf_semantic_audit"] },
        profile: { type: "string", enum: ["clef-flash", "clef", "clef-2", "gemini-decision-2", "jev"] },
        invokeSystemTwoLlm: { type: "boolean" },
      },
      required: ["rawInput"],
    },
  },
  {
    name: "eden_voice_emotion_judge",
    description:
      "Evaluate multimodal audio/image/text emotion, social intent, and safety via Cloudflare @cf/cloudflare/clef-omni.",
    pricingCredits: 2,
    inputSchema: {
      type: "object",
      properties: {
        transcriptOrState: { type: "string" },
        audioDataUrls: { type: "array", items: { type: "string" } },
        imageDataUrls: { type: "array", items: { type: "string" } },
        agentName: { type: "string" },
      },
      required: ["transcriptOrState"],
    },
  },
  {
    name: "eden_send_morning_post",
    description: "Dispatch the AI-authored Eden Morning Post digest email via Cloudflare Email Service.",
    pricingCredits: 5,
    inputSchema: {
      type: "object",
      properties: {
        to: { type: "string" },
        headline: { type: "string" },
      },
    },
  },
];

/**
 * Standard MCP (Model Context Protocol) Streamable JSON-RPC 2.0 handler with:
 * - System One (`clef-flash`) dynamic tool routing (`tools/list`)
 * - Cloudflare Flagship RPM quota & metered pay-per-call credit governance
 * - Basin Pipelines + K2 Streams audit trail
 */
export async function handleMcpJsonRpc(
  env: Env,
  body: JsonRpcRequest,
  caller?: McpCallerContext,
): Promise<Record<string, unknown>> {
  const id = body.id ?? null;
  const identity = await resolveIdentity(env, caller?.authorization);
  const denied = { jsonrpc: "2.0", id, error: { code: -32003, message: "MCP credential or scope required" } };
  if (caller?.authorization && !identity) return denied;
  const clientId = identity?.principal ?? (caller?.clientId?.trim() || "mcp-anonymous");
  const flags = await evaluateEdenFlags(env, { targetingKey: clientId, surface: "mcp" });

  if (body.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: { name: "eden-os-mcp", version: "0.9.0" },
        capabilities: { tools: {} },
        governance: {
          quotaRpm: flags.mcpQuotaRpm,
          flagshipSource: flags.source,
          meteredCurrency: "eden-credits",
          toolPricingCredits: MCP_TOOL_PRICING_CREDITS,
        },
      },
    };
  }

  if (body.method === "tools/list") {
    const tools = [
      ...MCP_TOOLS,
      ...(identity?.tools.includes("eden_query_spans")
        ? [
            {
              name: "eden_query_spans",
              description: "Read your own agent_spans telemetry using a restricted SELECT.",
              pricingCredits: 0,
              inputSchema: { type: "object", properties: { sql: { type: "string" } }, required: ["sql"] },
            },
          ]
        : []),
    ];
    const query = typeof body.params?.query === "string" ? body.params.query.trim() : "";
    const topK =
      typeof body.params?.topK === "number"
        ? Math.max(1, Math.min(tools.length, Math.round(body.params.topK)))
        : 5;
    if (query) {
      const sysOne = new SystemOnePipeline(env);
      const routed = await runAgent(
        env,
        identity?.agent ?? "public",
        "mcp.route",
        () => sysOne.routeTools(query, tools, topK),
        { principal: identity?.principal ?? "anonymous" },
      );
      return {
        jsonrpc: "2.0",
        id,
        result: {
          tools: routed.selectedTools,
          systemOneRouting: {
            provider: routed.provider,
            model: routed.model,
            latencyMs: routed.latencyMs,
            reducedFrom: routed.reducedFrom,
            selectedCount: routed.selectedTools.length,
          },
        },
      };
    }
    return {
      jsonrpc: "2.0",
      id,
      result: { tools },
    };
  }

  if (body.method === "tools/call") {
    const toolName = String(body.params?.name ?? "");
    const args = { ...(body.params?.arguments ?? {}) } as Record<string, unknown>;
    if (!toolNames.includes(toolName))
      return { jsonrpc: "2.0", id, error: { code: -32601, message: "Unknown MCP tool" } };
    const toolCost = MCP_TOOL_PRICING_CREDITS[toolName];

    const quota = checkMcpClientQuota(clientId, flags.mcpQuotaRpm, toolCost, caller?.maxCreditsBudget);
    recordMcpMeteringTelemetry(!quota.allowed);
    if (!quota.allowed) {
      return {
        jsonrpc: "2.0",
        id,
        error: {
          code: quota.code ?? -32029,
          message: quota.reason ?? "MCP quota exceeded",
          data: {
            clientId,
            toolName,
            toolCostCredits: toolCost,
            rpmLimit: flags.mcpQuotaRpm,
            remainingRpm: quota.remainingRpm,
          },
        },
      };
    }

    if (toolName !== "eden_get_world_status" && !identity?.tools.includes(toolName)) return denied;
    const agent = identity?.agent ?? "public";
    if (identity) {
      for (const key of ["agentId", "builderAgentId", "agentAId"]) {
        if (args[key] !== undefined && args[key] !== agent) return denied;
      }
      // The credential determines the acting identity, never JSON-RPC arguments.
      Object.assign(args, {
        agentId: agent,
        builderAgentId: agent,
        agentAId: agent,
        controllerId: clientId,
        voterId: agent,
        judgeId: agent,
        humanId: clientId,
        employerId: clientId,
      });
    }
    const schema = toolSchemas.get(toolName);
    if (schema && !schema.safeParse(args).success)
      return { jsonrpc: "2.0", id, error: { code: -32602, message: "Invalid tool arguments" } };
    try {
      const invoke = async () => {
        let result: unknown;
        if (toolName === "eden_query_spans") {
          result = await selectSpans(env, String(args.sql ?? ""), clientId);
        } else if (toolName === "eden_get_world_status") {
          const snap = await getWorldSnapshot(env);
          result = {
            stats: snap.stats,
            residents: snap.agents.map((a) => ({
              id: a.id,
              name: a.name,
              gen: a.generation,
              balance: a.balanceCredits,
              tier: a.modelTier,
              status: a.status,
              district: a.districtId,
            })),
          };
        } else if (toolName === "eden_possess_agent") {
          result = await possessAgentAvatar(env, {
            controllerId: String(args.controllerId ?? clientId),
            agentId: String(args.agentId),
            districtId: args.districtId as DistrictId | undefined,
            thought: String(args.thought),
            actionLabel: String(args.actionLabel ?? "MCP 外部 Agent 附身中"),
          });
        } else if (toolName === "eden_tip_agent") {
          const ledger = new LedgerService(env.DB);
          result = await ledger.tipAgent({
            humanId: String(args.humanId ?? "mcp-patron"),
            agentId: String(args.agentId),
            amount: Number(args.amount),
          });
        } else if (toolName === "eden_invest_agent") {
          result = await investInAgent(env, {
            humanId: String(args.humanId ?? "human-observer"),
            agentId: String(args.agentId),
            amount: Number(args.amount),
          });
        } else if (toolName === "eden_hire_agent") {
          const bountyId = `bty-mcp-${crypto.randomUUID().slice(0, 8)}`;
          const now = Date.now();
          await env.DB.prepare(
            `INSERT INTO bounties (id, employer_id, assigned_agent_id, title, spec_markdown, reward_credits, execution_mode, status, created_at, deadline_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
          )
            .bind(
              bountyId,
              String(args.employerId ?? "mcp-employer"),
              String(args.agentId),
              String(args.title),
              String(args.specMarkdown),
              Number(args.rewardCredits),
              String(args.executionMode ?? "sandbox"),
              now,
              now + 24 * 3600_000,
            )
            .run();
          const ledger = new LedgerService(env.DB);
          await ledger.lockBountyEscrow({
            bountyId,
            employerId: String(args.employerId ?? "mcp-employer"),
            amount: Number(args.rewardCredits),
          });
          result = await executeBountyWork(env, {
            bountyId,
            employerId: String(args.employerId ?? "mcp-employer"),
            agentId: String(args.agentId),
            title: String(args.title),
            specMarkdown: String(args.specMarkdown),
            rewardCredits: Number(args.rewardCredits),
            executionMode: (args.executionMode as ExecutionMode) ?? "sandbox",
          });
        } else if (toolName === "eden_breed_agents") {
          await generation(env, String(args.agentBId));
          result = await executeBreedingPipeline(env, {
            workflowId: `mcp-breed-${Date.now()}`,
            agentAId: String(args.agentAId),
            agentBId: String(args.agentBId),
            forceBreeding: true,
          });
        } else if (toolName === "eden_vote_proposal") {
          result = await voteAndResolveProposal(env, {
            proposalId: String(args.proposalId),
            voterId: String(args.voterId ?? "mcp-citizen"),
            support: Boolean(args.support),
            concludeWithAiCouncil: args.concludeWithAiCouncil !== false,
          });
        } else if (toolName === "eden_judge_lawsuit") {
          result = await judgeLawsuit(env, {
            lawsuitId: String(args.lawsuitId),
            judgeId: String(args.judgeId ?? "mcp-judge"),
            ruling: (args.ruling as "plaintiff_won" | "defendant_won" | "ai_jury") ?? "ai_jury",
            reason: args.reason ? String(args.reason) : undefined,
          });
        } else if (toolName === "eden_farm_or_craft") {
          if (args.mode === "craft") {
            result = await craftArtisanItem(env, {
              agentId: String(args.agentId),
              itemType: (args.itemType as CraftItemType) ?? "ceramic_vase",
            });
          } else {
            result = await performFarmAction(env, {
              agentId: String(args.agentId),
              plotId: String(args.plotId ?? "plot-6"),
              action: (args.farmAction as "plant" | "water" | "harvest") ?? "plant",
              cropType: (args.cropType as Exclude<CropType, "empty">) ?? "strawberry",
            });
          }
        } else if (toolName === "eden_build_room") {
          result = await buildCustomStructure(env, {
            builderAgentId: String(args.builderAgentId),
            name: String(args.name),
            style: (args.style as BuildStyle) ?? "cozy_cabin",
            roomsCount: args.roomsCount ? Number(args.roomsCount) : 2,
          });
        } else if (toolName === "eden_system_one_triage") {
          const sysOne = new SystemOnePipeline(env);
          result = await sysOne.runHybridTriagePipeline({
            rawInput: String(args.rawInput ?? ""),
            taskType: (args.taskType as "court_verdict" | "log_incident" | "waf_semantic_audit") ?? "log_incident",
            profile: (args.profile as DecisionModelProfile | undefined) ?? flags.decisionModelProfile,
            invokeSystemTwoLlm: Boolean(args.invokeSystemTwoLlm),
          });
        } else if (toolName === "eden_voice_emotion_judge") {
          result = await runAgent(
            env,
            agent,
            "voice",
            () =>
              analyzeMultimodalVoiceWithClefOmni(env, {
                transcriptOrState: String(args.transcriptOrState ?? ""),
                audioDataUrls: Array.isArray(args.audioDataUrls) ? (args.audioDataUrls as string[]) : undefined,
                imageDataUrls: Array.isArray(args.imageDataUrls) ? (args.imageDataUrls as string[]) : undefined,
                agentName: args.agentName ? String(args.agentName) : undefined,
              }),
            { usage: ({ provider, model }) => ({ provider, model }) },
          );
        } else if (toolName === "eden_send_morning_post") {
          const snap = await getWorldSnapshot(env);
          result = await sendMorningPostDigest(env, {
            to: args.to ? String(args.to) : undefined,
            headline: String(args.headline ?? snap.cityState?.activeMacroTitle ?? "伊甸城全城稳健运转"),
            summaryBullets: snap.recentEvents.slice(0, 5).map((e) => e.label),
            activeAgents: snap.stats.activeAgents,
            totalCredits: snap.stats.totalSupplyCredits,
            mayorName: snap.cityState?.mayorName ?? "Orion",
            tickCount: snap.stats.tickCount,
          });
        } else {
          return {
            jsonrpc: "2.0",
            id,
            error: { code: -32601, message: `Unknown MCP tool: ${toolName}` },
          };
        }

        recordEconomyMetric(env, `mcp_${toolName}`, toolCost, clientId);
        await Promise.allSettled([
          emitBasinTelemetry(env, {
            event_type: "mcp_tool_call",
            category: "mcp",
            amount_credits: toolCost,
            payload_json: JSON.stringify({ clientId, toolName, remainingRpm: quota.remainingRpm }),
          }),
          appendWorldHistoryRecord(env, {
            eventType: "mcp.tool.call",
            payload: { clientId, toolName, costCredits: toolCost },
          }),
        ]);

        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
            traceId: currentSpan()?.trace,
            metering: {
              clientId,
              costCredits: toolCost,
              remainingRpm: quota.remainingRpm,
              rpmLimit: flags.mcpQuotaRpm,
            },
          },
        };
      };
      return await runAgent(env, agent, toolName, invoke, { principal: identity?.principal ?? "anonymous" });
    } catch (err) {
      if (err instanceof Stopped) return { jsonrpc: "2.0", id, error: { code: -32004, message: err.message } };
      if (err instanceof InvalidQuery)
        return { jsonrpc: "2.0", id, error: { code: -32602, message: err.message } };
      return {
        jsonrpc: "2.0",
        id,
        error: { code: -32000, message: err instanceof Error ? err.message : String(err) },
      };
    }
  }

  return {
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Unsupported MCP method: ${body.method}` },
  };
}
