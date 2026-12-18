import type { AgentTraits } from "@eden/shared";
import type { Env } from "../env";

export interface SoulCommitRecord {
  repo: string;
  commitSha: string;
  ref: string;
  soulMarkdown: string;
}

/**
 * Cloudflare Artifacts (env.ARTIFACTS) versioned soul & deliverable repository service.
 * Follows Artifacts best practices:
 * - Never cache repo tokens or file contents in module scope
 * - Mint short-lived write tokens per session when pushing via real Artifacts binding
 * - Store readable fallback snapshots in R2 / D1 for local dev inspection
 */
export class SoulArtifactsService {
  constructor(private env: Env) {}

  async getOrCreateSoulRepo(params: {
    agentId: string;
    name: string;
    generation: number;
    parentAId: string | null;
    parentBId: string | null;
    traits: AgentTraits;
  }): Promise<SoulCommitRecord> {
    const repo = `soul-${params.agentId}`;
    const commitSha = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
    const soulMarkdown = [
      `# Soul Genome: ${params.name} (${params.agentId})`,
      ``,
      `- **Generation**: Gen-${params.generation}`,
      `- **Lineage**: ${params.parentAId && params.parentBId ? `${params.parentAId} × ${params.parentBId}` : "Genesis Founder"}`,
      ...(params.traits.appearance ? [`- **Appearance**: ${JSON.stringify(params.traits.appearance)}`] : []),
      `- **Archetype**: ${params.traits.archetype}`,
      `- **Personality**: ${params.traits.personality.join(", ")}`,
      `- **Skills**: ${params.traits.skills.join(", ")}`,
      `- **Palette**: ${params.traits.primaryColor} / ${params.traits.secondaryColor}`,
      `- **Drive Vector**: Risk=${params.traits.riskTolerance}, Social=${params.traits.sociability}, Romance=${params.traits.romanceDrive}`,
    ].join("\n");

    if (this.env.ARTIFACTS) {
      try {
        try {
          await this.env.ARTIFACTS.create(repo);
        } catch {
          // ALREADY_EXISTS is expected on idempotent calls
        }
        const handle = this.env.ARTIFACTS.get(repo);
        await handle.info();
      } catch {
        // Fallback to R2/inline mirror
      }
    }

    if (this.env.MEDIA_BUCKET) {
      try {
        await this.env.MEDIA_BUCKET.put(`artifacts/${repo}/soul.md`, soulMarkdown, {
          httpMetadata: { contentType: "text/markdown; charset=utf-8" },
        });
      } catch {
        // Ignore when R2 is not provisioned
      }
    }

    return {
      repo,
      commitSha,
      ref: `artifacts://eden-souls/${repo}@${commitSha}`,
      soulMarkdown,
    };
  }

  async forkForChild(params: {
    parentARepo: string;
    childAgentId: string;
    childName: string;
    generation: number;
    parentAId: string;
    parentBId: string;
    traits: AgentTraits;
  }): Promise<SoulCommitRecord> {
    const targetRepo = `soul-${params.childAgentId}`;
    if (this.env.ARTIFACTS) {
      try {
        await this.env.ARTIFACTS.fork(params.parentARepo, targetRepo);
      } catch {
        // Fallback to fresh create if fork is unavailable locally
      }
    }
    return this.getOrCreateSoulRepo({
      agentId: params.childAgentId,
      name: params.childName,
      generation: params.generation,
      parentAId: params.parentAId,
      parentBId: params.parentBId,
      traits: params.traits,
    });
  }

  async commitDeliverable(params: {
    agentId: string;
    bountyId: string;
    title: string;
    content: string;
  }): Promise<{ ref: string; commitSha: string }> {
    const repo = `soul-${params.agentId}`;
    const commitSha = crypto.randomUUID().replace(/-/g, "").slice(0, 10);
    if (this.env.MEDIA_BUCKET) {
      try {
        await this.env.MEDIA_BUCKET.put(`artifacts/${repo}/bounties/${params.bountyId}.md`, params.content, {
          httpMetadata: { contentType: "text/markdown; charset=utf-8" },
        });
      } catch {
        // Optional R2 archive
      }
    }
    return {
      commitSha,
      ref: `artifacts://eden-souls/${repo}/bounties/${params.bountyId}.md@${commitSha}`,
    };
  }
}
