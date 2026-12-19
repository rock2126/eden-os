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
  recall(
    query: string,
    options?: { limit?: number }
  ): Promise<Array<{ id: string; content: string; score?: number }> | { memories?: Array<{ id: string; content: string }> }>;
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
 * Cloudflare Flagship native Worker binding interface.
 */
export interface FlagshipEvaluationDetails<T> {
  flagKey: string;
  value: T;
  variant?: string;
  reason?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface FlagshipBinding {
  getBooleanValue(flagKey: string, defaultValue: boolean, context?: Record<string, unknown>): Promise<boolean>;
  getStringValue(flagKey: string, defaultValue: string, context?: Record<string, unknown>): Promise<string>;
  getNumberValue(flagKey: string, defaultValue: number, context?: Record<string, unknown>): Promise<number>;
  getBooleanDetails(
    flagKey: string,
    defaultValue: boolean,
    context?: Record<string, unknown>
  ): Promise<FlagshipEvaluationDetails<boolean>>;
  getStringDetails(
    flagKey: string,
    defaultValue: string,
    context?: Record<string, unknown>
  ): Promise<FlagshipEvaluationDetails<string>>;
  getNumberDetails(
    flagKey: string,
    defaultValue: number,
    context?: Record<string, unknown>
  ): Promise<FlagshipEvaluationDetails<number>>;
}

/**
 * Cloudflare Basin Pipelines stream record & binding interface.
 */
export interface EdenBasinTelemetryRecord {
  event_id: string;
  event_type: string;
  category: string;
  agent_id?: string;
  amount_credits?: number;
  payload_json?: string;
  occurred_at_ms: number;
}

export interface BasinPipelineBinding {
  send(records: EdenBasinTelemetryRecord[]): Promise<void>;
}

/**
 * Cloudflare K2 Streams durable log binding interface.
 */
export interface K2StreamBinding {
  send(
    records: Array<{
      content: ArrayBuffer | Uint8Array;
      headers?: Record<string, string>;
    }>
  ): Promise<
    | { success: true }
    | { success: false; error: { code: number; message: string; retryable: boolean } }
  >;
}

/**
 * Cloudflare Email Service (`send_email`) binding interface.
 */
export interface SendEmailBinding {
  send(builder: {
    from: string | { email: string; name?: string };
    to: string | string[];
    subject: string;
    text?: string;
    html?: string;
    replyTo?: string | { email: string; name?: string };
    headers?: Record<string, string>;
  }): Promise<{ messageId?: string }>;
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

  // Storage & Lakehouse & Memory
  DB: D1Database;
  MEDIA_BUCKET?: R2Bucket;
  LAKEHOUSE_BUCKET?: R2Bucket;
  MEMORIES?: VectorizeIndex;
  MEMORY?: AgentMemoryBinding;
  ARTIFACTS?: ArtifactsBinding;

  // Compute & Automation
  AI?: Ai;
  BROWSER?: Fetcher;
  LOADER?: WorkerLoaderBinding;

  // Orchestration, Feature Flags, Event Streaming & Email
  WORLD_EVENTS?: Queue;
  FLAGS?: FlagshipBinding;
  BASIN_EVENTS?: BasinPipelineBinding;
  WORLD_HISTORY_STREAM?: K2StreamBinding;
  EMAIL?: SendEmailBinding;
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

  // Turnstile, Email, Realtime SFU, Basin, K2, Flagship config
  TURNSTILE_SITEKEY?: string;
  TURNSTILE_HOSTNAMES?: string;
  TURNSTILE_SECRET?: string;
  EMAIL_FROM_ADDRESS?: string;
  EMAIL_DIGEST_RECIPIENT?: string;
  REALTIME_SFU_APP_ID?: string;
  REALTIME_SFU_SECRET?: string;
  BASIN_CATALOG_URI?: string;
  K2_STREAM_ID?: string;
  FLAGSHIP_APP_ID?: string;
}
