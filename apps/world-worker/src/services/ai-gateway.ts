import type { ModelTier } from "@eden/shared";
import type { Env } from "../env";

export interface ReasoningResult {
  text: string;
  provider: "ai-gateway-gemini" | "ai-gateway-workers-ai" | "local-simulator";
  model: string;
  estimatedTokens: number;
  computeTaxCredits: number;
  gatewayLogId?: string | null;
}

const WORKERS_AI_TIER_MODELS: Record<ModelTier, string> = {
  premium: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  standard: "@cf/meta/llama-3.1-8b-instruct-fast",
  economy: "@cf/meta/llama-3.2-3b-instruct",
};

/**
 * Tiered Cloudflare AI Gateway Router (`eden-os-gateway`):
 * 1. Uses native Worker binding `env.AI.gateway(gatewayId).run(...)` (inherits gateway auth securely).
 * 2. For `premium` & `standard`, routes first to Google AI Studio Gemini (`gemini-2.5-flash` / `gemini-2.0-flash-lite`)
 *    via AI Gateway Unified Billing / BYOK / `GEMINI_API_KEY`, with automatic fallback to Workers AI via the same gateway.
 * 3. For `economy` (<400 credits), routes directly through AI Gateway to a fast compact Workers AI model (3B).
 * 4. During local Miniflare dev (where remote AI binding is unavailable), falls back gracefully to deterministic simulation.
 */
export class AIGatewayRouter {
  constructor(private env: Env) {}

  async generate(params: {
    tier: ModelTier;
    systemPrompt: string;
    userPrompt: string;
    fallbackText: string;
  }): Promise<ReasoningResult> {
    const gatewayId = this.env.AI_GATEWAY_ID ?? "eden-os-gateway";
    const geminiModel =
      params.tier === "premium"
        ? this.env.DEFAULT_GEMINI_MODEL ?? "gemini-2.5-flash"
        : "gemini-2.0-flash-lite";
    const workersAiModel = WORKERS_AI_TIER_MODELS[params.tier];

    // Production path: route every LLM call through Cloudflare AI Gateway native Worker binding
    if (this.env.AI && this.env.EDEN_ENV === "production") {
      // A. Premium / Standard: try Gemini via AI Gateway (Unified Billing / BYOK / GEMINI_API_KEY)
      if (params.tier === "premium" || params.tier === "standard") {
        try {
          const gw = this.env.AI.gateway(gatewayId);
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (this.env.GEMINI_API_KEY) {
            headers["x-goog-api-key"] = this.env.GEMINI_API_KEY;
          }

          const resp = await gw.run({
            provider: "google-ai-studio",
            endpoint: `v1beta/models/${geminiModel}:generateContent`,
            headers,
            query: {
              systemInstruction: { parts: [{ text: params.systemPrompt }] },
              contents: [{ role: "user", parts: [{ text: params.userPrompt }] }],
              generationConfig: {
                temperature: 0.8,
                maxOutputTokens: params.tier === "premium" ? 280 : 160,
              },
            },
          });

          if (resp.ok) {
            const data = (await resp.json()) as {
              candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
              usageMetadata?: { totalTokenCount?: number };
            };
            const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
            if (text) {
              const tokens = data.usageMetadata?.totalTokenCount ?? Math.max(80, Math.round(text.length * 1.5));
              const tax = params.tier === "premium" ? Math.max(12, Math.ceil(tokens / 45)) : Math.max(6, Math.ceil(tokens / 80));
              return {
                text,
                provider: "ai-gateway-gemini",
                model: geminiModel,
                estimatedTokens: tokens,
                computeTaxCredits: tax,
                gatewayLogId: resp.headers.get("cf-aig-log-id"),
              };
            }
          }
        } catch {
          // Fall through cleanly to Workers AI routed via AI Gateway
        }
      }

      // B. Workers AI routed through AI Gateway (serves economy tier directly & acts as seamless fallback)
      for (const useGateway of [true, false]) {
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
            useGateway ? { gateway: { id: gatewayId } } : undefined
          )) as { response?: string };

          if (out?.response) {
            const clean = out.response.trim();
            const tokens = Math.max(45, Math.round(clean.length * 1.35));
            return {
              text: clean,
              provider: "ai-gateway-workers-ai",
              model: workersAiModel,
              estimatedTokens: tokens,
              computeTaxCredits: params.tier === "premium" ? 12 : params.tier === "standard" ? 6 : 3,
              gatewayLogId: useGateway ? (this.env.AI.aiGatewayLogId ?? null) : null,
            };
          }
        } catch {
          // Try direct Workers AI free-tier binding if AI Gateway returns 402
        }
      }
    }

    // Direct Gemini HTTP fallback when GEMINI_API_KEY is supplied in local dev
    if ((params.tier === "premium" || params.tier === "standard") && this.env.GEMINI_API_KEY) {
      try {
        const resp = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${encodeURIComponent(this.env.GEMINI_API_KEY)}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: params.systemPrompt }] },
              contents: [{ role: "user", parts: [{ text: params.userPrompt }] }],
              generationConfig: { temperature: 0.8, maxOutputTokens: 240 },
            }),
          }
        );
        if (resp.ok) {
          const data = (await resp.json()) as {
            candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
            usageMetadata?: { totalTokenCount?: number };
          };
          const text = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
          if (text) {
            const tokens = data.usageMetadata?.totalTokenCount ?? Math.max(80, Math.round(text.length * 1.5));
            return {
              text,
              provider: "ai-gateway-gemini",
              model: geminiModel,
              estimatedTokens: tokens,
              computeTaxCredits: params.tier === "premium" ? 14 : 7,
            };
          }
        }
      } catch {
        // Fall through to local simulator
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
