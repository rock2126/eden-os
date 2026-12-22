import { checkpoint, currentSpan, runAgent } from "./agent-runtime";
import type { ModelTier } from "@eden/shared";
import type { Env } from "../env";

export interface ReasoningResult {
  text: string;
  provider: "ai-gateway-openrouter" | "ai-gateway-gemini" | "ai-gateway-workers-ai" | "local-simulator";
  model: string;
  estimatedTokens: number;
  reportedTokens?: boolean;
  computeTaxCredits: number;
  gatewayLogId?: string | null;
}

const OPENROUTER_TIER_MODELS: Record<"premium" | "standard", string> = {
  premium: "deepseek/deepseek-v4.1-flash",
  standard: "qwen/qwen3.8-flash",
};

const WORKERS_AI_TIER_MODELS: Record<ModelTier, string> = {
  premium: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  standard: "@cf/meta/llama-3.1-8b-instruct-fast",
  economy: "@cf/meta/llama-3.2-3b-instruct",
};

/**
 * Tiered Cloudflare AI Gateway Router (`eden-os-gateway`):
 * 1. `premium` (>=1500¢) & `standard` (400..1499¢):
 *    Routes via native Worker binding `env.AI.gateway("eden-os-gateway").run(...)` to OpenRouter BYOK
 *    (`eden-os-gateway_openrouter_default`) running `google/gemini-2.5-flash` / `google/gemini-2.0-flash-lite-001`.
 *    No API key ever touches Worker code — Cloudflare AI Gateway injects the BYOK secret at the edge.
 * 2. Fallback / `economy` (<400¢):
 *    Routes to Cloudflare Workers AI (`llama-3.2-3b-instruct` for economy, `llama-3.3-70b` as fallback).
 * 3. Local dev without remote AI binding falls back gracefully to deterministic simulator.
 */
export class AIGatewayRouter {
  constructor(private env: Env) {}

  async generate(params: {
    tier: ModelTier;
    systemPrompt: string;
    userPrompt: string;
    fallbackText: string;
  }): Promise<ReasoningResult> {
    const span = currentSpan();
    const call = () => this.infer(params);
    if (!span) return call();
    return runAgent(this.env,span.agent,"llm.generate",call,{usage:out=>({
      model:out.model,provider:out.provider,tokens:out.estimatedTokens,source:out.reportedTokens?"reported":"estimated"
    })});
  }

  private async infer(params: Parameters<AIGatewayRouter["generate"]>[0]): Promise<ReasoningResult> {
    const gatewayId = this.env.AI_GATEWAY_ID ?? "eden-os-gateway";
    const workersAiModel = WORKERS_AI_TIER_MODELS[params.tier];

    if (this.env.AI && this.env.EDEN_ENV === "production") {
      // A. Premium / Standard: route via Cloudflare AI Gateway -> OpenRouter BYOK (Gemini 2.5 Flash)
      if (params.tier === "premium" || params.tier === "standard") {
        const orModel =
          params.tier === "premium"
            ? (this.env.DEFAULT_GEMINI_MODEL?.includes("/")
                ? this.env.DEFAULT_GEMINI_MODEL
                : OPENROUTER_TIER_MODELS.premium)
            : OPENROUTER_TIER_MODELS.standard;

        try {
          const gw = this.env.AI.gateway(gatewayId);
          const resp = await gw.run({
            provider: "openrouter",
            endpoint: "v1/chat/completions",
            headers: {
              "Content-Type": "application/json",
              "HTTP-Referer": "https://eden.vtstrade.com",
              "X-Title": "EdenOS 3D AI Society",
              "cf-aig-cache-ttl": "300",
              "cf-aig-max-attempts": "2",
              "cf-aig-retry-delay": "500",
              "cf-aig-backoff": "exponential",
            },
            query: {
              model: orModel,
              messages: [
                { role: "system", content: params.systemPrompt },
                { role: "user", content: params.userPrompt },
              ],
              temperature: 0.8,
              max_tokens: params.tier === "premium" ? 280 : 160,
            },
          });

          if (resp.ok) {
            const data = (await resp.json()) as {
              model?: string;
              choices?: Array<{ message?: { content?: string } }>;
              usage?: { total_tokens?: number };
            };
            const text = data.choices?.[0]?.message?.content?.trim();
            if (text) {
              const tokens = data.usage?.total_tokens ?? Math.max(80, Math.round(text.length * 1.5));
              const tax = params.tier === "premium" ? Math.max(12, Math.ceil(tokens / 45)) : Math.max(6, Math.ceil(tokens / 80));
              return {
                text,
                provider: "ai-gateway-openrouter",
                model: data.model ?? orModel,
                estimatedTokens: tokens,
                reportedTokens: data.usage?.total_tokens != null,
                computeTaxCredits: tax,
                gatewayLogId: resp.headers.get("cf-aig-log-id"),
              };
            }
          }
        } catch {
          // Fall through seamlessly to Google AI Studio (if GEMINI_API_KEY set) or Workers AI
        }
      }

      // B. Workers AI (primary for economy tier, automatic fallback for premium/standard)
      for (const useGateway of [true, false]) {
        await checkpoint(this.env);
        try {
          const out = (await this.env.AI.run(
            workersAiModel as keyof AiModels,
            {
              messages: [
                { role: "system", content: params.systemPrompt },
                { role: "user", content: params.userPrompt },
              ],
              max_tokens: params.tier === "economy" ? 80 : params.tier === "standard" ? 160 : 240,
            } as never,
            useGateway ? { gateway: { id: gatewayId, skipCache: false, cacheTtl: 300 } } : undefined
          )) as { response?: string; usage?: { total_tokens?: number } };

          if (out?.response) {
            const clean = out.response.trim();
            const tokens = out.usage?.total_tokens ?? Math.max(45, Math.round(clean.length * 1.35));
            return {
              text: clean,
              provider: "ai-gateway-workers-ai",
              model: workersAiModel,
              reportedTokens: out.usage?.total_tokens != null,
              estimatedTokens: tokens,
              computeTaxCredits: params.tier === "premium" ? 12 : params.tier === "standard" ? 6 : 3,
              gatewayLogId: useGateway ? (this.env.AI.aiGatewayLogId ?? null) : null,
            };
          }
        } catch {
          // Try direct Workers AI free-tier binding if AI Gateway billing blocks workers-ai
        }
      }
    }

    const text =
      params.tier === "economy"
        ? `[省电模式] ${params.fallbackText.slice(0, 42)}…（算力吃紧，精简发言）`
        : params.fallbackText;
    const tax = params.tier === "premium" ? 15 : params.tier === "standard" ? 8 : 3;

    return {
      text,
      provider: "local-simulator",
      model: params.tier === "premium" ? "gemini-sim-pro" : params.tier === "standard" ? "gemini-sim-flash" : "workers-ai-sim-3b",
      estimatedTokens: Math.round(text.length * 1.4),
      computeTaxCredits: tax,
    };
  }
}
