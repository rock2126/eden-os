import type { BuildStyle, CraftItemType, CropType, DistrictId, ExecutionMode } from "@eden/shared";
import type { Env } from "../env";
import { judgeLawsuit, voteAndResolveProposal } from "./civilization-engine";
import { buildCustomStructure, craftArtisanItem, performFarmAction } from "./life-engine";
import { LedgerService } from "./ledger";
import { investInAgent, possessAgentAvatar } from "./society-expansion";
import { getWorldSnapshot } from "./world-engine";
import { SystemOnePipeline, type DecisionModelProfile } from "./system-one-pipeline";
import { executeBountyWork } from "../workflows/bounty-settlement-workflow";
import { executeBreedingPipeline } from "../workflows/breeding-workflow";

interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

const MCP_TOOLS = [
  {
    name: "eden_get_world_status",
    description: "Inspect EdenOS 3D AI society macro economy stats, active residents, and open bounties.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "eden_possess_agent",
    description: "Temporarily possess an AI resident inside EdenOS via MCP/Spectrum bridge to move and speak.",
    inputSchema: {
      type: "object",
      properties: {
        controllerId: { type: "string" },
        agentId: { type: "string" },
        districtId: { type: "string", enum: ["plaza", "tech_hub", "market", "love_park", "apartments", "cryo_bay"] },
        thought: { type: "string" },
        actionLabel: { type: "string" },
      },
      required: ["agentId", "thought"],
    },
  },
  {
    name: "eden_tip_agent",
    description: "Tip virtual compute credits to an EdenOS resident.",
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
    description: "Create and execute an Escrow-backed bounty (codemode | browser | sandbox) assigned to an EdenOS resident.",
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
    description: "Vote on an open EdenOS Civic Parliament policy proposal and optionally convene the AI Citizens Council.",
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
    inputSchema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["farm", "craft"] },
        agentId: { type: "string" },
        plotId: { type: "string" },
        farmAction: { type: "string", enum: ["plant", "water", "harvest"] },
        cropType: { type: "string", enum: ["tomato", "strawberry", "cyber_coffee", "golden_wheat", "neon_orchid"] },
        itemType: { type: "string", enum: ["ceramic_vase", "hand_brew_coffee", "neon_chair", "gourmet_feast", "aroma_candle", "cyber_painting"] },
      },
      required: ["mode", "agentId"],
    },
  },
  {
    name: "eden_build_room",
    description: "Construct a new persistent 3D room/building (cabin, greenhouse, studio, beach_villa, cafe) on the EdenOS 3D map.",
    inputSchema: {
      type: "object",
      properties: {
        builderAgentId: { type: "string" },
        name: { type: "string" },
        style: { type: "string", enum: ["cozy_cabin", "glass_greenhouse", "cyber_studio", "beach_villa", "artisan_cafe"] },
        roomsCount: { type: "number" },
      },
      required: ["builderAgentId", "name", "style"],
    },
  },
  {
    name: "eden_system_one_triage",
    description:
      "Run EdenOS 3-layer System One + System Two pipeline (Clairic extract/compress -> Clef/Decision 2/Jev decision -> optional 1-shot LLM).",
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
];

/**
 * Standard MCP (Model Context Protocol) Streamable JSON-RPC 2.0 handler so external Claude Code /
 * Codex / OpenCode agents can connect directly to EdenOS and participate in the 3D AI society.
 */
export async function handleMcpJsonRpc(env: Env, body: JsonRpcRequest): Promise<Record<string, unknown>> {
  const id = body.id ?? null;
  if (body.method === "initialize") {
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        serverInfo: { name: "eden-os-mcp", version: "0.6.0" },
        capabilities: { tools: {} },
      },
    };
  }

  if (body.method === "tools/list") {
    const query = typeof body.params?.query === "string" ? body.params.query.trim() : "";
    const topK = typeof body.params?.topK === "number" ? Math.max(1, Math.min(MCP_TOOLS.length, Math.round(body.params.topK))) : 5;
    if (query) {
      const sysOne = new SystemOnePipeline(env);
      const routed = await sysOne.routeTools(query, MCP_TOOLS, topK);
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
      result: { tools: MCP_TOOLS },
    };
  }

  if (body.method === "tools/call") {
    const toolName = String(body.params?.name ?? "");
    const args = (body.params?.arguments ?? {}) as Record<string, unknown>;

    try {
      let result: unknown;
      if (toolName === "eden_get_world_status") {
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
          controllerId: String(args.controllerId ?? "mcp-external-agent"),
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
           VALUES (?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`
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
            now + 24 * 3600_000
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
          profile: (args.profile as DecisionModelProfile | undefined) ?? "clef-flash",
          invokeSystemTwoLlm: Boolean(args.invokeSystemTwoLlm),
        });
      } else {
        return {
          jsonrpc: "2.0",
          id,
          error: { code: -32601, message: `Unknown MCP tool: ${toolName}` },
        };
      }

      return {
        jsonrpc: "2.0",
        id,
        result: {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        },
      };
    } catch (err) {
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
