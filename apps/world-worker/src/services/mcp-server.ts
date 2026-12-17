import type { DistrictId, ExecutionMode } from "@eden/shared";
import type { Env } from "../env";
import { LedgerService } from "./ledger";
import { investInAgent, possessAgentAvatar } from "./society-expansion";
import { getWorldSnapshot } from "./world-engine";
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
        serverInfo: { name: "eden-os-mcp", version: "0.5.0" },
        capabilities: { tools: {} },
      },
    };
  }

  if (body.method === "tools/list") {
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
