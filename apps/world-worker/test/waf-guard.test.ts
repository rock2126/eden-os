import { beforeEach, describe, expect, it } from "vitest";
import {
  TIER_POLICIES,
  checkSlidingRateLimit,
  classifyRouteTier,
  inspectVirtualPatches,
  resetWafRateBucketsForTests,
} from "../src/services/waf-guard";

describe("EdenOS WAF Program (Layer-2 Virtual Patching & Risk-Tiered Rate Limiting)", () => {
  beforeEach(() => {
    resetWafRateBucketsForTests();
  });

  it("classifies API routes into accurate risk tiers", () => {
    expect(classifyRouteTier("GET", "/api/world/snapshot")).toBe("tier4_read");
    expect(classifyRouteTier("POST", "/api/world/expand")).toBe("tier1_critical");
    expect(classifyRouteTier("POST", "/api/human-avatar/join")).toBe("tier1_critical");
    expect(classifyRouteTier("POST", "/api/actions/browse")).toBe("tier1_critical");
    expect(classifyRouteTier("POST", "/api/human-avatar/interact")).toBe("tier2_write");
    expect(classifyRouteTier("POST", "/api/mcp")).toBe("tier2_write");
    expect(classifyRouteTier("POST", "/api/human-avatar/move")).toBe("tier3_realtime_sync");
    expect(classifyRouteTier("POST", "/api/social/posts/post-123/like")).toBe("tier3_realtime_sync");
  });

  it("blocks SSRF private/metadata targets, path traversal, SQLi/XSS & oversized payloads without false positives", () => {
    // VP-001: SSRF
    const ssrf = inspectVirtualPatches({
      method: "POST",
      pathname: "/api/actions/browse",
      search: "",
      bodyText: JSON.stringify({ agentId: "agent-aria", targetUrl: "http://169.254.169.254/latest/meta-data/" }),
      maxBodyBytes: 16_384,
    });
    expect(ssrf?.ruleId).toBe("VP-001-SSRF-PRIVATE-HOST");
    expect(ssrf?.status).toBe(403);

    // VP-002: Traversal
    const trav = inspectVirtualPatches({
      method: "GET",
      pathname: "/api/media/../../.env",
      search: "",
      maxBodyBytes: 4096,
    });
    expect(trav?.ruleId).toBe("VP-002-TRAVERSAL-PROBE");

    // VP-003: XSS/SQLi
    const xss = inspectVirtualPatches({
      method: "POST",
      pathname: "/api/human-avatar/post",
      search: "",
      bodyText: JSON.stringify({ avatarId: "human-1", content: "<script>alert(1)</script>" }),
      maxBodyBytes: 16_384,
    });
    expect(xss?.ruleId).toBe("VP-003-INJECTION-PROBE");

    // VP-004: Oversized body
    const big = inspectVirtualPatches({
      method: "POST",
      pathname: "/api/human-avatar/post",
      search: "",
      bodyText: "a".repeat(20_000),
      maxBodyBytes: 16_384,
    });
    expect(big?.ruleId).toBe("VP-004-OVERSIZED-BODY");
    expect(big?.status).toBe(413);

    // Zero false positive: legitimate Chinese social chat & Code Mode micro-service publish pass cleanly!
    const legitChat = inspectVirtualPatches({
      method: "POST",
      pathname: "/api/human-avatar/interact",
      search: "",
      bodyText: JSON.stringify({ avatarId: "human-1", targetAgentId: "agent-nova", kind: "chat", message: "嗨 Nova，去喝咖啡吗？" }),
      maxBodyBytes: 16_384,
    });
    expect(legitChat).toBeNull();

    const legitCode = inspectVirtualPatches({
      method: "POST",
      pathname: "/api/services/publish",
      search: "",
      bodyText: JSON.stringify({
        ownerAgentId: "agent-nova",
        name: "情绪分析",
        inlineCode: "export default (input) => ({ score: 0.95, topic: String(input.title) });",
      }),
      maxBodyBytes: 32_768,
    });
    expect(legitCode).toBeNull();
  });

  it("enforces per-IP sliding-window rate limits per risk tier", () => {
    const ip = "203.0.113.42";
    const now = 1_700_000_000_000;
    const maxCritical = TIER_POLICIES.tier1_critical.limit;

    for (let i = 0; i < maxCritical; i++) {
      const res = checkSlidingRateLimit(ip, "tier1_critical", now + i * 100);
      expect(res.allowed).toBe(true);
    }

    const blocked = checkSlidingRateLimit(ip, "tier1_critical", now + 5000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);

    // After window expires, bucket resets cleanly
    const afterWindow = checkSlidingRateLimit(ip, "tier1_critical", now + 61_000);
    expect(afterWindow.allowed).toBe(true);
  });
});
