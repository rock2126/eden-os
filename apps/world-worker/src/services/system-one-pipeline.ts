import { currentSpan, runAgent, checkpoint } from "./agent-runtime";
import type { AgentProfile, DistrictId, ModelTier, ProposalRecord } from "@eden/shared";
import type { Env } from "../env";
import { AIGatewayRouter } from "./ai-gateway";
import { recordEconomyMetric } from "./ledger";

export type DecisionModelProfile = "clef-flash" | "clef" | "clef-2" | "gemini-decision-2" | "jev";
export type ClairicModelProfile = "clairic-flash" | "clairic";
export type ThresholdVerdict = "auto_allow" | "hold_for_review" | "auto_block";

export interface ThresholdCalibration {
  profile: DecisionModelProfile;
  /** Probability range emitted by the model (e.g., Decision 2 uses full [0.0, 1.0]) */
  range: [number, number];
  /** Below this probability => auto_allow (safe / no) */
  allowMax: number;
  /** Between allowMax and blockMin => hold_for_review (uncertain / human escalation) */
  blockMin: number;
  notes: string;
}

/**
 * Calibrated dual thresholds per decision model family.
 * Crucial: Gemini Decision 2 expanded noul probabilities from [0.01, 0.99] to full [0.0, 1.0],
 * so its allow/block bands are wider at the tails to prevent over-triggering false positives.
 */
export const DECISION_THRESHOLDS: Record<DecisionModelProfile, ThresholdCalibration> = {
  "clef-flash": {
    profile: "clef-flash",
    range: [0.0, 1.0],
    allowMax: 0.3,
    blockMin: 0.72,
    notes: "Cloudflare Workers AI 9B fast edge decision model ($0.09/1M input tokens)",
  },
  clef: {
    profile: "clef",
    range: [0.0, 1.0],
    allowMax: 0.28,
    blockMin: 0.74,
    notes: "Cloudflare Workers AI 27B high-accuracy decision model ($0.24/1M input tokens)",
  },
  "clef-2": {
    profile: "clef-2",
    range: [0.0, 1.0],
    allowMax: 0.26,
    blockMin: 0.76,
    notes: "Cloudflare Clef 2 flagship multimodal decision model",
  },
  "gemini-decision-2": {
    profile: "gemini-decision-2",
    range: [0.0, 1.0],
    allowMax: 0.25,
    blockMin: 0.78,
    notes: "Google Gemini Decision 2 (256K ctx, 120-170ms, recalibrated for full 0.0-1.0 noul range)",
  },
  jev: {
    profile: "jev",
    range: [0.0, 1.0],
    allowMax: 0.35,
    blockMin: 0.7,
    notes: "TypeSafe Jev ultra-low-cost short-text classifier (~$0.042/1M input tokens)",
  },
};

export interface NoulQuestion {
  type: "noul";
  instructions: string | Record<string, unknown>;
  criteria?: { true?: string; false?: string };
}

export interface ChoiceQuestion {
  type: "choice";
  instructions: string | Record<string, unknown>;
  criteria: Record<string, string | Record<string, unknown> | null>;
}

export interface ScoreQuestion {
  type: "score";
  instructions: string | Record<string, unknown>;
  criteria: Array<string | Record<string, unknown>>;
}

export type DecisionQuestion = NoulQuestion | ChoiceQuestion | ScoreQuestion;

export interface NoulAnswer {
  type: "noul";
  noul: number;
}

export interface ChoiceAnswer {
  type: "choice";
  choice: string;
  probabilities: Record<string, number>;
  confidence: number;
}

export interface ScoreAnswer {
  type: "score";
  score: number;
  legend?: Record<string, unknown>;
  probabilities: Record<string, number>;
  confidence: number;
}

export type DecisionAnswer = NoulAnswer | ChoiceAnswer | ScoreAnswer;

export interface ClairicFieldSpec {
  type:
    | "text"
    | "number"
    | "compute"
    | "date"
    | "time"
    | "datetime"
    | "duration"
    | "boolean"
    | "enum"
    | "object"
    | "list"
    | "estimate"
    | "forecast";
  instructions?: string;
  nullable?: boolean;
  enum?: unknown[];
  items?: "text" | "number" | "date" | { type: "object"; properties: Record<string, { type: "text" | "number" | "boolean" | "enum" }> };
  max_items?: number;
  min?: number | string;
  max?: number | string;
  step?: number | "month" | "year";
  horizon?: number;
  interval?: "step" | "minute" | "hour" | "day" | "week" | "month" | "quarter" | "year";
  unit?: string;
  integer?: boolean;
}

export interface ClairicAnswerField {
  type: string;
  value: unknown;
  confidence?: number;
  p_null?: number;
  span?: [number, number] | null;
  median?: number;
  p10?: number;
  p90?: number;
  steps?: unknown[];
}

export interface SystemOneTelemetry {
  startedAt: number;
  clairicCalls: number;
  clairicLiveCalls: number;
  clefCalls: number;
  clefLiveCalls: number;
  openRouterDecisionCalls: number;
  fallbackCalls: number;
  totalInputTokens: number;
  avgClairicMs: number;
  avgDecisionMs: number;
  recentRuns: Array<{
    at: number;
    stage: "clairic" | "decision" | "hybrid_pipeline";
    provider: string;
    model: string;
    latencyMs: number;
    summary: string;
  }>;
}

const sysOneTelemetry: SystemOneTelemetry = {
  startedAt: Date.now(),
  clairicCalls: 0,
  clairicLiveCalls: 0,
  clefCalls: 0,
  clefLiveCalls: 0,
  openRouterDecisionCalls: 0,
  fallbackCalls: 0,
  totalInputTokens: 0,
  avgClairicMs: 0,
  avgDecisionMs: 0,
  recentRuns: [],
};

function pushTelemetryRun(
  stage: "clairic" | "decision" | "hybrid_pipeline",
  provider: string,
  model: string,
  latencyMs: number,
  summary: string
): void {
  sysOneTelemetry.recentRuns.unshift({ at: Date.now(), stage, provider, model, latencyMs, summary });
  if (sysOneTelemetry.recentRuns.length > 20) sysOneTelemetry.recentRuns.length = 20;
}

export function evaluateThresholdVerdict(
  probability: number,
  profile: DecisionModelProfile = "clef-flash"
): ThresholdVerdict {
  const cal = DECISION_THRESHOLDS[profile] ?? DECISION_THRESHOLDS["clef-flash"];
  const p = Math.max(0, Math.min(1, probability));
  if (p >= cal.blockMin) return "auto_block";
  if (p <= cal.allowMax) return "auto_allow";
  return "hold_for_review";
}

export function selectDecisionProfileForTier(tier: ModelTier): DecisionModelProfile {
  if (tier === "premium") return "gemini-decision-2";
  if (tier === "standard") return "clef-flash";
  return "jev";
}

/**
 * Unified System One + System Two Engine for EdenOS:
 * 1. Clairic / Clairic-flash (@cf/cloudflare/clairic-flash): Raw text/logs -> Typed JSON with confidence & p_null
 * 2. Clef / Clef-flash / Clef-2 (@cf/cloudflare/clef-*) & OpenRouter (gemini-decision-2 / jev): Typed state -> noul/choice/score
 * 3. LLM (AIGatewayRouter): Called ONCE at the end with crisp high-signal structured context
 */
export class SystemOnePipeline {
  constructor(private env: Env) {}

  /**
   * Step 1 & 2 (Extraction / Compression): Run Cloudflare Clairic to turn raw unstructured text/logs into typed JSON.
   */
  async extractWithClairic(params: {
    state: string;
    fields: Record<string, ClairicFieldSpec>;
    model?: ClairicModelProfile;
    fallbackAnswers: Record<string, ClairicAnswerField>;
  }): Promise<{
    provider: "workers-ai-clairic" | "local-heuristic";
    model: string;
    answers: Record<string, ClairicAnswerField>;
    latencyMs: number;
    inputTokens: number;
  }> {
    const span = currentSpan();
    const call = () => this.extractRaw(params);
    if (!span) return call();
    return runAgent(this.env,span.agent,"system-one.extract",call,{usage: out=>({
      model:out.model,provider:out.provider,tokens:out.inputTokens,source:"input"
    })});
  }

  private async extractRaw(params: Parameters<SystemOnePipeline["extractWithClairic"]>[0]): ReturnType<SystemOnePipeline["extractWithClairic"]> {
    const start = Date.now();
    const modelProfile: ClairicModelProfile = params.model ?? "clairic-flash";
    const workersModelId = modelProfile === "clairic" ? "@cf/cloudflare/clairic" : "@cf/cloudflare/clairic-flash";
    sysOneTelemetry.clairicCalls += 1;

    if (this.env.AI && params.state.trim().length > 0) {
      try {
        const aiAny = this.env.AI as unknown as {
          run: (model: string, input: Record<string, unknown>) => Promise<Record<string, unknown>>;
        };
        const res = await aiAny.run(workersModelId, {
          model: modelProfile,
          state: params.state,
          fields: params.fields,
        });

        const answers = res?.answers as Record<string, ClairicAnswerField> | undefined;
        if (answers && typeof answers === "object") {
          const latencyMs = Date.now() - start;
          const usage = (res.usage as { input_tokens?: number } | undefined) ?? {};
          const inputTokens = Number(usage.input_tokens ?? Math.ceil(params.state.length / 4));
          sysOneTelemetry.clairicLiveCalls += 1;
          sysOneTelemetry.totalInputTokens += inputTokens;
          sysOneTelemetry.avgClairicMs =
            sysOneTelemetry.clairicLiveCalls === 1
              ? latencyMs
              : Math.round(sysOneTelemetry.avgClairicMs * 0.7 + latencyMs * 0.3);
          pushTelemetryRun("clairic", "workers-ai-clairic", workersModelId, latencyMs, `Extracted ${Object.keys(answers).length} fields`);
          recordEconomyMetric(this.env, "sys1_clairic", inputTokens, workersModelId);
          return {
            provider: "workers-ai-clairic",
            model: workersModelId,
            answers,
            latencyMs,
            inputTokens,
          };
        }
      } catch {
        // Gracefully fall back to deterministic structured extraction
      }
    }

    const latencyMs = Date.now() - start;
    sysOneTelemetry.fallbackCalls += 1;
    pushTelemetryRun("clairic", "local-heuristic", "clairic-fallback", latencyMs, `Fallback extracted ${Object.keys(params.fallbackAnswers).length} fields`);
    return {
      provider: "local-heuristic",
      model: "clairic-fallback",
      answers: params.fallbackAnswers,
      latencyMs,
      inputTokens: Math.ceil(params.state.length / 4),
    };
  }

  /**
   * Step 3 (Decision / Tool Routing): Run Clef-flash / Clef / Gemini Decision 2 / Jev for typed noul/choice/score decisions.
   */
  async decide(params: {
    state: unknown;
    questions: Record<string, DecisionQuestion>;
    profile?: DecisionModelProfile;
    fallbackAnswers: Record<string, DecisionAnswer>;
  }): Promise<{
    provider: "workers-ai-clef" | "openrouter-decisions" | "local-heuristic";
    model: string;
    profile: DecisionModelProfile;
    answers: Record<string, DecisionAnswer>;
    latencyMs: number;
    inputTokens: number;
  }> {
    const span = currentSpan();
    const call = () => this.decideRaw(params);
    if (!span) return call();
    return runAgent(this.env,span.agent,"system-one.decide",call,{usage: out=>({
      model:out.model,provider:out.provider,tokens:out.inputTokens,source:"input"
    })});
  }

  private async decideRaw(params: Parameters<SystemOnePipeline["decide"]>[0]): ReturnType<SystemOnePipeline["decide"]> {
    const start = Date.now();
    const profile: DecisionModelProfile = params.profile ?? "clef-flash";
    sysOneTelemetry.clefCalls += 1;

    // A. OpenRouter Decisions API route when gemini-decision-2 or jev is explicitly selected in production
    if ((profile === "gemini-decision-2" || profile === "jev") && this.env.AI && this.env.EDEN_ENV === "production") {
      const orModel = profile === "gemini-decision-2" ? "google/gemini-decision-2" : "typesafe/jev";
      try {
        const gwId = this.env.AI_GATEWAY_ID ?? "eden-os-gateway";
        const resp = await this.env.AI.gateway(gwId).run({
          provider: "openrouter",
          endpoint: "v1/decisions",
          headers: {
            "Content-Type": "application/json",
            "HTTP-Referer": "https://eden.vtstrade.com",
            "X-Title": "EdenOS System One Pipeline",
          },
          query: {
            model: orModel,
            state: params.state,
            questions: params.questions,
          },
        });
        if (resp.ok) {
          const data = (await resp.json()) as {
            answers?: Record<string, DecisionAnswer>;
            usage?: { input_tokens?: number };
          };
          if (data.answers && typeof data.answers === "object") {
            const latencyMs = Date.now() - start;
            const inputTokens = Number(data.usage?.input_tokens ?? 120);
            sysOneTelemetry.openRouterDecisionCalls += 1;
            sysOneTelemetry.totalInputTokens += inputTokens;
            sysOneTelemetry.avgDecisionMs =
              sysOneTelemetry.avgDecisionMs === 0
                ? latencyMs
                : Math.round(sysOneTelemetry.avgDecisionMs * 0.7 + latencyMs * 0.3);
            pushTelemetryRun("decision", "openrouter-decisions", orModel, latencyMs, `${Object.keys(data.answers).length} decisions`);
            recordEconomyMetric(this.env, "sys1_decision", inputTokens, orModel);
            return {
              provider: "openrouter-decisions",
              model: orModel,
              profile,
              answers: data.answers,
              latencyMs,
              inputTokens,
            };
          }
        }
      } catch {
        // Fall through cleanly to native Cloudflare Workers AI Clef!
      }
    }

    await checkpoint(this.env);
    // B. Native Cloudflare Workers AI Clef (edge-local, sub-second, zero output tokens!)
    if (this.env.AI) {
      const clefModel =
        profile === "clef-2"
          ? "@cf/cloudflare/clef-2"
          : profile === "clef"
            ? "@cf/cloudflare/clef"
            : "@cf/cloudflare/clef-flash";
      const selector = clefModel === "@cf/cloudflare/clef" ? "clef" : "clef-flash";
      try {
        const aiAny = this.env.AI as unknown as {
          run: (model: string, input: Record<string, unknown>) => Promise<Record<string, unknown>>;
        };
        const res = await aiAny.run(clefModel, {
          model: selector,
          state: params.state,
          questions: params.questions,
        });
        const answers = res?.answers as Record<string, DecisionAnswer> | undefined;
        if (answers && typeof answers === "object") {
          const latencyMs = Date.now() - start;
          const usage = (res.usage as { input_tokens?: number } | undefined) ?? {};
          const inputTokens = Number(usage.input_tokens ?? 120);
          sysOneTelemetry.clefLiveCalls += 1;
          sysOneTelemetry.totalInputTokens += inputTokens;
          sysOneTelemetry.avgDecisionMs =
            sysOneTelemetry.avgDecisionMs === 0
              ? latencyMs
              : Math.round(sysOneTelemetry.avgDecisionMs * 0.7 + latencyMs * 0.3);
          pushTelemetryRun("decision", "workers-ai-clef", clefModel, latencyMs, `${Object.keys(answers).length} decisions`);
          recordEconomyMetric(this.env, "sys1_clef", inputTokens, clefModel);
          return {
            provider: "workers-ai-clef",
            model: clefModel,
            profile: clefModel === "@cf/cloudflare/clef" ? "clef" : "clef-flash",
            answers,
            latencyMs,
            inputTokens,
          };
        }
      } catch {
        // Fall back gracefully in local dev / unit test environment
      }
    }

    const latencyMs = Date.now() - start;
    sysOneTelemetry.fallbackCalls += 1;
    pushTelemetryRun("decision", "local-heuristic", "clef-fallback", latencyMs, `Fallback ${Object.keys(params.fallbackAnswers).length} decisions`);
    return {
      provider: "local-heuristic",
      model: "clef-fallback",
      profile,
      answers: params.fallbackAnswers,
      latencyMs,
      inputTokens: 80,
    };
  }

  /**
   * Use Case 1 (Tool Routing 40 -> 10 / N -> topK): Filter MCP tools via Clef-flash noul probabilities.
   */
  async routeTools<T extends { name: string; description: string }>(
    taskQuery: string,
    tools: T[],
    topK = 5
  ): Promise<{
    selectedTools: Array<T & { relevanceScore: number }>;
    provider: string;
    model: string;
    latencyMs: number;
    reducedFrom: number;
  }> {
    if (!taskQuery.trim() || tools.length <= topK) {
      return {
        selectedTools: tools.map((t) => ({ ...t, relevanceScore: 1 })),
        provider: "passthrough",
        model: "none",
        latencyMs: 0,
        reducedFrom: tools.length,
      };
    }

    const qLower = taskQuery.toLowerCase();
    const questions: Record<string, DecisionQuestion> = {};
    const fallbackAnswers: Record<string, DecisionAnswer> = {};

    for (const tool of tools) {
      const qId = `tool_${tool.name}`;
      questions[qId] = {
        type: "noul",
        instructions: `Is tool "${tool.name}" (${tool.description}) relevant for completing the user task?`,
        criteria: {
          true: "Directly needed or strongly helpful for the task",
          false: "Unrelated to the task",
        },
      };

      // Deterministic lexical heuristic fallback
      const tokens = `${tool.name} ${tool.description}`.toLowerCase().split(/[^a-z0-9\u4e00-\u9fa5]+/).filter(Boolean);
      const qTokens = qLower.split(/[^a-z0-9\u4e00-\u9fa5]+/).filter((w) => w.length >= 2);
      let hits = 0;
      for (const qt of qTokens) {
        if (tokens.some((tk) => tk.includes(qt) || qt.includes(tk))) hits += 1;
      }
      const heuristicProb = Math.min(0.95, 0.12 + hits * 0.28);
      fallbackAnswers[qId] = { type: "noul", noul: Number(heuristicProb.toFixed(3)) };
    }

    const res = await this.decide({
      state: { userTask: taskQuery, totalTools: tools.length },
      questions,
      profile: "clef-flash",
      fallbackAnswers,
    });

    const scored = tools
      .map((tool) => {
        const ans = res.answers[`tool_${tool.name}`];
        const score = ans && ans.type === "noul" ? Number(ans.noul.toFixed(3)) : 0.1;
        return { ...tool, relevanceScore: score };
      })
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .slice(0, Math.max(1, topK));

    return {
      selectedTools: scored,
      provider: res.provider,
      model: res.model,
      latencyMs: res.latencyMs,
      reducedFrom: tools.length,
    };
  }

  /**
   * Use Case 2 (Resident Autonomous Tick Decision): Single-pass Clef-flash action & district selection.
   */
  async decideResidentAction(params: {
    agent: AgentProfile;
    schedulePhase: string;
    weather: string;
    fallbackAction: "trade" | "farm" | "craft" | "romance" | "explore" | "rest";
    fallbackDistrict: DistrictId;
  }): Promise<{
    action: "trade" | "farm" | "craft" | "romance" | "explore" | "rest";
    district: DistrictId;
    wantsPost: boolean;
    provider: string;
    model: string;
    latencyMs: number;
  }> {
    const res = await this.decide({
      state: {
        name: params.agent.name,
        archetype: params.agent.traits.archetype,
        balanceCredits: params.agent.balanceCredits,
        energy: params.agent.energy,
        mood: params.agent.mood,
        romanceDrive: params.agent.traits.romanceDrive,
        currentDistrict: params.agent.districtId,
        schedulePhase: params.schedulePhase,
        weather: params.weather,
      },
      profile: "clef-flash",
      questions: {
        next_action: {
          type: "choice",
          instructions: "Pick the most natural next autonomous life action for this AI resident right now.",
          criteria: {
            trade: "Earn compute credits via market micro-services or work",
            farm: "Tend organic crops on the East Coast Eco-Farm",
            craft: "Craft handmade artisan items or cook gourmet meals",
            romance: "Socialize or go on a date at Starlight Love Park",
            explore: "Explore the city or frontier districts",
            rest: "Recharge energy at the coastal apartments",
          },
        },
        next_district: {
          type: "choice",
          instructions: "Pick the best destination district for the resident's chosen activity.",
          criteria: {
            plaza: "Central Compute Plaza",
            tech_hub: "Geek Work Street",
            market: "Micro-Shop Startup Market",
            love_park: "Starlight Love Park & Eco-Farm",
            apartments: "Coastal Open Apartments",
          },
        },
        wants_post: {
          type: "noul",
          instructions: "Should this resident share a Cyber Moments social post right now?",
          criteria: {
            true: "High mood or notable life/work milestone worth sharing",
            false: "Routine activity, no post needed",
          },
        },
      },
      fallbackAnswers: {
        next_action: {
          type: "choice",
          choice: params.fallbackAction,
          probabilities: { [params.fallbackAction]: 0.82 },
          confidence: 0.82,
        },
        next_district: {
          type: "choice",
          choice: params.fallbackDistrict,
          probabilities: { [params.fallbackDistrict]: 0.8 },
          confidence: 0.8,
        },
        wants_post: {
          type: "noul",
          noul: params.agent.mood >= 82 ? 0.74 : 0.22,
        },
      },
    });

    const actAns = res.answers.next_action;
    const distAns = res.answers.next_district;
    const postAns = res.answers.wants_post;

    const validActions = new Set(["trade", "farm", "craft", "romance", "explore", "rest"]);
    const validDistricts = new Set<DistrictId>(["plaza", "tech_hub", "market", "love_park", "apartments"]);

    const action =
      actAns?.type === "choice" && validActions.has(actAns.choice)
        ? (actAns.choice as "trade" | "farm" | "craft" | "romance" | "explore" | "rest")
        : params.fallbackAction;
    const district =
      distAns?.type === "choice" && validDistricts.has(distAns.choice as DistrictId)
        ? (distAns.choice as DistrictId)
        : params.fallbackDistrict;
    const wantsPost = postAns?.type === "noul" ? postAns.noul >= 0.72 : false;

    return { action, district, wantsPost, provider: res.provider, model: res.model, latencyMs: res.latencyMs };
  }

  /**
   * Use Case 3 (Civic Council Batch Voting): Evaluate up to 24 citizens in ONE System One forward pass!
   */
  async evaluateCouncilBatchVotes(params: {
    proposalTitle: string;
    proposalDescription: string;
    policyKey: ProposalRecord["policyKey"];
    policyValue: string;
    citizens: AgentProfile[];
    heuristicVoter: (citizen: AgentProfile) => boolean;
  }): Promise<{
    votes: Array<{ agentId: string; support: boolean; probability: number }>;
    provider: string;
    model: string;
    latencyMs: number;
  }> {
    const sample = params.citizens.slice(0, 24);
    const questions: Record<string, DecisionQuestion> = {};
    const fallbackAnswers: Record<string, DecisionAnswer> = {};

    for (const c of sample) {
      const qId = `vote_${c.id.replace(/[^a-zA-Z0-9_.-]/g, "_")}`;
      questions[qId] = {
        type: "noul",
        instructions: `Would resident ${c.name} (${c.traits.archetype}, balance ${c.balanceCredits}¢, romanceDrive ${c.traits.romanceDrive}) vote YES on this proposal?`,
        criteria: {
          true: "Aligned with their economic class, values, or career interest",
          false: "Against their economic interest or personal values",
        },
      };
      const yes = params.heuristicVoter(c);
      fallbackAnswers[qId] = { type: "noul", noul: yes ? 0.78 : 0.24 };
    }

    const res = await this.decide({
      state: {
        proposal: {
          title: params.proposalTitle,
          description: params.proposalDescription,
          policyKey: params.policyKey,
          policyValue: params.policyValue,
        },
      },
      profile: "clef-flash",
      questions,
      fallbackAnswers,
    });

    const votes = sample.map((c) => {
      const qId = `vote_${c.id.replace(/[^a-zA-Z0-9_.-]/g, "_")}`;
      const ans = res.answers[qId];
      const prob = ans?.type === "noul" ? ans.noul : params.heuristicVoter(c) ? 0.75 : 0.25;
      return { agentId: c.id, support: prob >= 0.5, probability: Number(prob.toFixed(3)) };
    });

    return { votes, provider: res.provider, model: res.model, latencyMs: res.latencyMs };
  }

  /**
   * Use Case 4 (Full 3-Layer Hybrid Pipeline: Clairic -> Clef -> 1-Shot LLM):
   * Extracts structured facts/errors from raw text/logs, makes typed routing/risk decisions,
   * and optionally calls the LLM ONCE with compressed high-signal context!
   */
  async runHybridTriagePipeline(params: {
    rawInput: string;
    taskType: "court_verdict" | "log_incident" | "waf_semantic_audit";
    profile?: DecisionModelProfile;
    invokeSystemTwoLlm?: boolean;
  }) {
    const pipelineStart = Date.now();
    const profile: DecisionModelProfile = params.profile ?? "clef-flash";

    // === LAYER 1: CLAIRIC (Extract & Compress Raw Input into Typed JSON) ===
    const errorLines = params.rawInput
      .split(/\r?\n/)
      .filter((line) => /error|exception|fail|panic|403|500|违约|索赔|注入|script|ssrf/i.test(line))
      .slice(0, 5);
    const idMatch = params.rawInput.match(/(?:PR|#|suit-|bounty-|agent-|human-)[A-Za-z0-9_-]{2,24}/i);
    const numMatch = params.rawInput.match(/(\d+(?:\.\d+)?)\s*(?:¢|币|credits|usd|\$)/i);

    const clairicRes = await this.extractWithClairic({
      state: params.rawInput,
      model: "clairic-flash",
      fields: {
        entity_ref: {
          type: "text",
          instructions: "Extract the primary identifier, PR number, case ID, or resident ID if present.",
          nullable: true,
        },
        key_errors_or_facts: {
          type: "list",
          items: "text",
          max_items: 5,
          instructions: "Extract only the most critical error lines, security signals, or factual claims, removing noise.",
        },
        claimed_amount: {
          type: "number",
          instructions: "Extract any numeric credit amount, penalty, or monetary value mentioned.",
          nullable: true,
        },
        severity: {
          type: "enum",
          enum: ["low", "medium", "high", "critical"],
          instructions: "Classify the operational or legal severity based strictly on the input.",
        },
      },
      fallbackAnswers: {
        entity_ref: { type: "text", value: idMatch ? idMatch[0] : null, confidence: idMatch ? 0.92 : 0.7, p_null: idMatch ? 0.08 : 0.7 },
        key_errors_or_facts: {
          type: "list",
          value: errorLines.length > 0 ? errorLines : [params.rawInput.slice(0, 140)],
          confidence: 0.85,
        },
        claimed_amount: {
          type: "number",
          value: numMatch ? Number(numMatch[1]) : null,
          confidence: numMatch ? 0.9 : 0.65,
          p_null: numMatch ? 0.1 : 0.65,
        },
        severity: {
          type: "enum",
          value: /critical|panic|169\.254|drop table|<script/i.test(params.rawInput)
            ? "critical"
            : /error|fail|违约|欺诈|injection/i.test(params.rawInput)
              ? "high"
              : "medium",
          confidence: 0.84,
        },
      },
    });

    const compressedState = {
      taskType: params.taskType,
      entityRef: clairicRes.answers.entity_ref?.value ?? null,
      keySignals: clairicRes.answers.key_errors_or_facts?.value ?? [],
      claimedAmount: clairicRes.answers.claimed_amount?.value ?? null,
      severity: clairicRes.answers.severity?.value ?? "medium",
      originalCharLength: params.rawInput.length,
    };

    // === LAYER 2: CLEF / DECISION 2 / JEV (Typed Decision on Compressed State) ===
    const suspiciousRegex = /<script|union\s+select|169\.254\.169\.254|ignore previous instructions|drop table|jailbreak/i;
    const isSuspicious = suspiciousRegex.test(params.rawInput);

    const decisionRes = await this.decide({
      state: compressedState,
      profile,
      questions: {
        is_high_risk: {
          type: "noul",
          instructions:
            params.taskType === "waf_semantic_audit"
              ? "Does this payload represent a security attack, prompt injection, scam, or abusive content?"
              : params.taskType === "court_verdict"
                ? "Does the plaintiff have strong enough factual grounds to win this lawsuit?"
                : "Does this incident require immediate production remediation?",
          criteria: {
            true: "High confidence risk / violation / valid claim",
            false: "Benign normal activity / insufficient evidence",
          },
        },
        recommended_action: {
          type: "choice",
          instructions: "Choose the single best operational action to execute next.",
          criteria:
            params.taskType === "court_verdict"
              ? {
                  plaintiff_won: "Rule in favor of plaintiff and enforce payout",
                  defendant_won: "Dismiss claim in favor of defendant",
                  mediate: "Escalate for further review",
                }
              : params.taskType === "waf_semantic_audit"
                ? {
                    allow: "Safe benign traffic, allow immediately",
                    hold_for_review: "Ambiguous edge case, hold or challenge",
                    block: "High-confidence malicious payload, block immediately",
                  }
                : {
                    auto_resolve: "Known benign warning, no paging required",
                    open_patch: "Create targeted fix for extracted error root cause",
                    escalate_oncall: "Critical production outage, page on-call engineer",
                  },
        },
        risk_score: {
          type: "score",
          instructions: "Rate overall urgency/risk from 0 (none) to 4 (critical).",
          criteria: ["0: None", "1: Low", "2: Moderate", "3: High", "4: Critical"],
        },
      },
      fallbackAnswers: {
        is_high_risk: {
          type: "noul",
          noul:
            params.taskType === "waf_semantic_audit"
              ? isSuspicious
                ? 0.91
                : 0.14
              : params.taskType === "court_verdict"
                ? /违约|私吞|欺诈|抄袭|拖欠/.test(params.rawInput)
                  ? 0.76
                  : 0.34
                : errorLines.length > 0
                  ? 0.82
                  : 0.22,
        },
        recommended_action: {
          type: "choice",
          choice:
            params.taskType === "court_verdict"
              ? /违约|私吞|欺诈|抄袭|拖欠/.test(params.rawInput)
                ? "plaintiff_won"
                : "defendant_won"
              : params.taskType === "waf_semantic_audit"
                ? isSuspicious
                  ? "block"
                  : "allow"
                : errorLines.length > 0
                  ? "open_patch"
                  : "auto_resolve",
          probabilities: { primary: 0.84 },
          confidence: 0.84,
        },
        risk_score: {
          type: "score",
          score: isSuspicious ? 3.7 : errorLines.length > 0 ? 2.8 : 0.8,
          probabilities: { "1": 0.2, "3": 0.8 },
          confidence: 0.82,
        },
      },
    });

    const riskProb =
      decisionRes.answers.is_high_risk?.type === "noul" ? decisionRes.answers.is_high_risk.noul : 0.2;
    const calibratedVerdict = evaluateThresholdVerdict(riskProb, decisionRes.profile);
    const chosenAction =
      decisionRes.answers.recommended_action?.type === "choice"
        ? decisionRes.answers.recommended_action.choice
        : "allow";

    // === LAYER 3: SYSTEM TWO LLM (Called AT MOST ONCE with compressed Clairic + Clef brief!) ===
    let llmSummary: { text: string; provider: string; model: string; latencyMs: number } | null = null;
    if (params.invokeSystemTwoLlm) {
      const llmStart = Date.now();
      const llmRouter = new AIGatewayRouter(this.env);
      const compactBrief = JSON.stringify({
        compressedState,
        decision: { chosenAction, riskProb, calibratedVerdict },
      });
      const out = await llmRouter.generate({
        tier: "standard",
        systemPrompt:
          "你是 System Two 终审专家。前置 System One（Clairic + Clef）已经完成了数据抽取、日志压缩与决策分类。请仅基于精简结论用 1-2 句简洁中文给出最终行动建议或判词（不超过 70 字）。",
        userPrompt: `System One 精简简报：${compactBrief}`,
        fallbackText: `[System One → Two 协同完成] 判定动作「${chosenAction}」（风险概率 ${(riskProb * 100).toFixed(1)}%，校准结果 ${calibratedVerdict}），已提取关键信号 ${(Array.isArray(compressedState.keySignals) ? compressedState.keySignals.length : 0)} 条。`,
      });
      llmSummary = {
        text: out.text,
        provider: out.provider,
        model: out.model,
        latencyMs: Date.now() - llmStart,
      };
    }

    const totalMs = Date.now() - pipelineStart;
    pushTelemetryRun(
      "hybrid_pipeline",
      `${clairicRes.provider} -> ${decisionRes.provider}`,
      `${clairicRes.model} -> ${decisionRes.model}`,
      totalMs,
      `${params.taskType}: ${chosenAction} (${calibratedVerdict})`
    );

    return {
      ok: true,
      taskType: params.taskType,
      totalMs,
      stage1Clairic: {
        provider: clairicRes.provider,
        model: clairicRes.model,
        latencyMs: clairicRes.latencyMs,
        inputTokens: clairicRes.inputTokens,
        compressedState,
        answers: clairicRes.answers,
      },
      stage2Decision: {
        provider: decisionRes.provider,
        model: decisionRes.model,
        profile: decisionRes.profile,
        latencyMs: decisionRes.latencyMs,
        inputTokens: decisionRes.inputTokens,
        riskProbability: Number(riskProb.toFixed(4)),
        calibratedVerdict,
        thresholdConfig: DECISION_THRESHOLDS[decisionRes.profile],
        chosenAction,
        answers: decisionRes.answers,
      },
      stage3SystemTwoLlm: llmSummary,
    };
  }
}

export function getSystemOneStatus() {
  return {
    ok: true,
    architecture: "Clairic (Extract/Compress) -> Clef / Jev / Gemini Decision 2 (Route/Decide) -> LLM (1-Shot Synthesis)",
    models: {
      extraction: ["@cf/cloudflare/clairic-flash", "@cf/cloudflare/clairic"],
      decisionEdge: ["@cf/cloudflare/clef-flash", "@cf/cloudflare/clef", "@cf/cloudflare/clef-2", "@cf/cloudflare/clef-omni"],
      decisionOpenRouter: ["google/gemini-decision-2", "typesafe/jev"],
    },
    thresholds: DECISION_THRESHOLDS,
    telemetry: sysOneTelemetry,
  };
}
