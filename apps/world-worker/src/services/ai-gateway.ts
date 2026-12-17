import type { ModelTier } from "@eden/shared";
import type { Env } from "../env";

export interface ReasoningResult {
  text: string;
  provider: "gemini-gateway" | "workers-ai" | "local-simulator";
  model: string;
  estimatedTokens: number;
  computeTaxCredits: number;
}

/**
 * Tiered AI Gateway router:
 * - premium  (>= 1500 credits) -> Gemini via Cloudflare AI Gateway (highest quality, higher compute tax)
 * - standard (400..1499)       -> Gemini Flash / Workers AI mid-tier
 * - economy  (< 400)           -> Workers AI fast open model (short, frugal speech)
 */
export class AIGatewayRouter {
  constructor(private env: Env) {}

  async generate(params: {
    tier: ModelTier;
    systemPrompt: string;
    userPrompt: string;
    fallbackText: string;
  }): Promise<ReasoningResult> {
    // 1. Premium / Standard: route to Gemini through AI Gateway if GEMINI_API_KEY is configured
    if ((params.tier === "premium" || params.tier === "standard") && this.env.GEMINI_API_KEY) {
      const model =
        params.tier === "premium"
          ? this.env.DEFAULT_GEMINI_MODEL ?? "gemini-2.5-flash"
          : "gemini-2.0-flash-lite";

      const endpoint =
        this.env.CF_ACCOUNT_ID && this.env.AI_GATEWAY_ID
          ? `https://gateway.ai.cloudflare.com/v1/${this.env.CF_ACCOUNT_ID}/${this.env.AI_GATEWAY_ID}/google-ai-studio/v1beta/models/${model}:generateContent`
          : `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

      try {
        const resp = await fetch(`${endpoint}?key=${encodeURIComponent(this.env.GEMINI_API_KEY)}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: params.systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: params.userPrompt }] }],
            generationConfig: {
              temperature: 0.8,
              maxOutputTokens: params.tier === "premium" ? 320 : 180,
            },
          }),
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
              provider: "gemini-gateway",
              model,
              estimatedTokens: tokens,
              computeTaxCredits: tax,
            };
          }
        }
      } catch {
        // Fall through to Workers AI or deterministic local simulator
      }
    }

    // 2. Economy or fallback: Cloudflare Workers AI (when remote AI binding is live)
    if (this.env.AI && this.env.EDEN_ENV === "production") {
      try {
        const model = "@cf/meta/llama-3.1-8b-instruct-fast";
        const out = (await this.env.AI.run(model as keyof AiModels, {
          messages: [
            { role: "system", content: params.systemPrompt },
            { role: "user", content: params.userPrompt },
          ],
          max_tokens: params.tier === "economy" ? 90 : 180,
        } as never)) as { response?: string };

        if (out?.response) {
          const tokens = Math.max(40, Math.round(out.response.length * 1.3));
          return {
            text: out.response.trim(),
            provider: "workers-ai",
            model,
            estimatedTokens: tokens,
            computeTaxCredits: params.tier === "economy" ? 3 : 6,
          };
        }
      } catch {
        // Fall through to local simulator
      }
    }

    // 3. Zero-key local deterministic simulator (differentiates style by tier)
    const text =
      params.tier === "economy"
        ? `[省电模式] ${params.fallbackText.slice(0, 42)}…（算力吃紧，精简发言）`
        : params.fallbackText;
    const tax = params.tier === "premium" ? 15 : params.tier === "standard" ? 8 : 3;

    return {
      text,
      provider: "local-simulator",
      model: params.tier === "premium" ? "gemini-sim-pro" : params.tier === "standard" ? "gemini-sim-flash" : "workers-ai-sim-8b",
      estimatedTokens: Math.round(text.length * 1.4),
      computeTaxCredits: tax,
    };
  }
}
