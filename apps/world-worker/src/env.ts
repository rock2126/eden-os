import type { AgentDO } from "./durable-objects/agent-do";
import type { DistrictDO } from "./durable-objects/district-do";

/**
 * Cloudflare Agent Memory binding interface (when enabled on account).
 */
export interface AgentMemoryProfile {
  ingest(
    messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
    options?: { sessionId?: string }
  ): Promise<unknown>;
  remember(memory: { content: string; sessionId?: string }): Promise<{ id?: string } | unknown>;
  recall(query: string, options?: { limit?: number }): Promise<Array<{ id: string; content: string; score?: number }> | { memories?: Array<{ id: string; content: string }> }>;
  delete(memoryId: string): Promise<void>;
  deleteSession(sessionId: string): Promise<void>;
}

export interface AgentMemoryBinding {
  getProfile(profileName: string): Promise<AgentMemoryProfile>;
  deleteProfile(profileName: string): Promise<void>;
}

/**
 * Cloudflare Dynamic Worker Loader binding interface (for Code Mode & AI Micro-Services).
 */
export interface WorkerLoaderBinding {
  get(
    id: string,
    factory: () => {
      compatibilityDate: string;
      mainModule: string;
      modules: Record<string, string>;
      globalOutbound?: Fetcher | null;
    }
  ): {
    getEntrypoint(): Fetcher;
  };
}

/**
 * Cloudflare Artifacts Git-compatible versioned storage binding interface.
 */
export interface ArtifactsBinding {
  get(repoName: string): {
    info(): Promise<{ remoteUrl?: string; defaultBranch?: string }>;
    createToken(scope: "read" | "write", ttlSeconds: number): Promise<{ plaintext: string }>;
  };
  create(repoName: string): Promise<{ remoteUrl?: string }>;
  fork(sourceRepo: string, targetRepo: string): Promise<{ remoteUrl?: string }>;
}

/**
 * Cloudflare Sandbox (@cloudflare/sandbox@next) Durable Object namespace placeholder.
 */
export interface SandboxHandle {
  exec(argv: string[], options?: { cwd?: string; env?: Record<string, string>; timeout?: number }): Promise<{
    output(opts?: { encoding?: "utf8" }): Promise<{ stdout: string; stderr: string; exitCode: number }>;
    logs(): AsyncIterable<string>;
    waitForExit(): Promise<{ exitCode: number }>;
    kill(signal?: string): Promise<void>;
  }>;
}

export interface Env {
  // Core Durable Objects
  AGENT_DO: DurableObjectNamespace<AgentDO>;
  DISTRICT_DO: DurableObjectNamespace<DistrictDO>;
  SANDBOX?: DurableObjectNamespace;

  // Storage & Memory
  DB: D1Database;
  MEDIA_BUCKET?: R2Bucket;
  MEMORIES?: VectorizeIndex;
  MEMORY?: AgentMemoryBinding;
  ARTIFACTS?: ArtifactsBinding;

  // Compute & Automation
  AI?: Ai;
  BROWSER?: Fetcher;
  LOADER?: WorkerLoaderBinding;

  // Orchestration & Telemetry
  WORLD_EVENTS?: Queue;
  BREEDING_WORKFLOW?: Workflow;
  BOUNTY_WORKFLOW?: Workflow;
  ECONOMY_METRICS?: AnalyticsEngineDataset;
  ASSETS?: Fetcher;

  // Runtime vars & optional secrets
  EDEN_ENV?: string;
  EDEN_WAF_MODE?: "enforce" | "log" | "off";
  EDEN_ADMIN_TOKEN?: string;
  AI_GATEWAY_ID?: string;
  CF_ACCOUNT_ID?: string;
  DEFAULT_GEMINI_MODEL?: string;
  GEMINI_API_KEY?: string;
  SSH_BRIDGE_SECRET?: string;
}
