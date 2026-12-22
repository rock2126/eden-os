import { describe, it, expect, vi } from "vitest";
import { fixture, sqlite } from "./life-fixture.mjs";
import {
  runAgent,
  currentSpan,
  Stopped,
  setStopped,
  generation,
  cancelTrace,
  checkpoint,
  controlledFetch,
} from "../src/services/agent-runtime";
import { selectSpans, diagnose, InvalidQuery } from "../src/services/agent-observability";
import { handleMcpJsonRpc } from "../src/services/mcp-server";
import api from "../src/services/agent-ops-api";
import { executeBountyWork } from "../src/workflows/bounty-settlement-workflow";
import { BountyRunnerService } from "../src/services/sandbox-runner";
import { AIGatewayRouter } from "../src/services/ai-gateway";
vi.mock("cloudflare:workers", () => ({ WorkflowEntrypoint: class {} }));
vi.mock("@cloudflare/sandbox", () => ({ getSandbox: vi.fn() }));

function setup(t) {
  const f = fixture(t);
  const key = crypto.randomUUID();
  f.env.EDEN_ADMIN_TOKEN = key;
  const request = (path, body, admin = key) =>
    api.request(
      "https://local/" + path,
      {
        method: body ? "POST" : "GET",
        headers: { "X-Eden-Admin-Token": admin, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
      f.env,
    );
  const call = (token, name, args = {}) =>
    handleMcpJsonRpc(
      f.env,
      {
        jsonrpc: "2.0",
        id: 1,
        method: "tools/call",
        params: { name, arguments: args },
      },
      { authorization: token ? "Bearer " + token : undefined, clientId: "forged" },
    );
  return { ...f, request, call };
}
describe.skipIf(!sqlite)("agent operations", () => {
  it("fails closed even in log mode and when the admin secret is missing", async (t) => {
    const { request, env } = setup(t);
    env.EDEN_WAF_MODE = "log";
    expect((await request("", undefined, "wrong")).status).toBe(403);
    delete env.EDEN_ADMIN_TOKEN;
    expect((await request("stop", { agent: "a", stopped: true })).status).toBe(403);
  });
  it("binds a scoped, expiring identity, hides the token and enforces revocation", async (t) => {
    const { request, call, query, db } = setup(t);
    const cred = await (
      await request("credentials", { agent: "a", tools: ["eden_system_one_triage", "eden_query_spans"] })
    ).json();
    expect(cred.token).toBeTruthy();
    expect(JSON.stringify(query("SELECT * FROM agent_credentials"))).not.toContain(cred.token);
    expect((await request("")).headers.get("cache-control")).toBe("no-store");
    expect(await (await request("")).text()).not.toContain(cred.token);
    const triage = "eden_system_one_triage";
    for (const req of [
      call(null, triage),
      call(cred.token, triage, { agentId: "b" }),
      call(cred.token, "eden_tip_agent"),
    ])
      expect((await req).error.code).toBe(-32003);
    const res = await call(cred.token, triage, { rawInput: "private prompt", invokeSystemTwoLlm: true });
    expect(res.result?.traceId).toBeTruthy();
    const rows = db.prepare("SELECT * FROM agent_spans").all();
    expect(rows).toHaveLength(4);
    expect(
      rows.every((r) => r.agent_id === "a" && r.principal === cred.principal && r.trace_id === res.result.traceId),
    ).toBe(true);
    expect(rows.filter((r) => r.parent_id === res.result.traceId && r.tokens > 0)).toHaveLength(3);
    expect(JSON.stringify(rows)).not.toContain("private prompt");
    const other = await (await request("credentials", { agent: "a", tools: ["eden_query_spans"] })).json();
    const scoped = await call(other.token, "eden_query_spans", { sql: "SELECT principal FROM agent_spans" });
    expect(JSON.parse(scoped.result.content[0].text)).toEqual([{ principal: other.principal }]);
    await request("revoke", { principal: cred.principal });
    expect((await call(cred.token, triage)).error.code).toBe(-32003);
    db.exec("UPDATE agent_credentials SET expires_at=0");
    expect((await call(other.token, "eden_query_spans")).error.code).toBe(-32003);
  });
  it("stops a whole chain across residents, never resurrects old heartbeats and isolates concurrent work", async (t) => {
    const { env, db, request } = setup(t);
    const epoch = await generation(env, "a");
    const job = vi.fn();
    const a = runAgent(env, "b", "parent", () =>
      runAgent(env, "a", "child", async () => {
        await request("stop", { agent: "a", stopped: true });
        await expect(runAgent(env, "a", "new", job)).rejects.toThrow(Stopped);
        await request("stop", { agent: "a", stopped: false });
        await runAgent(env, "b", "late", job);
      }),
    );
    const b = runAgent(env, "b", "independent", async () => {
      await Promise.resolve();
      return currentSpan().agent;
    });
    await expect(a).rejects.toThrow(Stopped);
    expect(await b).toBe("b");
    expect(db.prepare("SELECT * FROM agent_spans WHERE status='cancelled'").all()).toHaveLength(2);
    await expect(runAgent(env, "a", "heartbeat", job, { generation: epoch })).rejects.toThrow(Stopped);
    expect(job).not.toHaveBeenCalled();
    await runAgent(env, "a", "fresh", job);
    expect(job).toHaveBeenCalledTimes(1);
  });
  it("interrupts fetch on trace cancellation", async (t) => {
    const { env } = setup(t);
    const fetch = vi
      .spyOn(globalThis, "fetch")
      .mockImplementation(
        (_, init) =>
          new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(new Error("aborted")))),
      );
    t.onTestFinished(() => fetch.mockRestore());
    await expect(
      runAgent(env, "a", "browser", async () => {
        const pending = controlledFetch(env, "https://example.org", {});
        await cancelTrace(env, currentSpan().trace);
        return pending;
      }),
    ).rejects.toThrow(Stopped);
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
    await runAgent(env, "a", "fresh", () => checkpoint(env));
  });
  it("does not fall back to another provider after stop; records measured tokens", async (t) => {
    const { env, query } = setup(t);
    const run = vi.fn(async () => ({ response: "ok", usage: { total_tokens: 77 } }));
    Object.assign(env, { EDEN_ENV: "production", AI: { run } });
    const ask = () =>
      new AIGatewayRouter(env).generate({ tier: "economy", systemPrompt: "", userPrompt: "", fallbackText: "" });
    await runAgent(env, "a", "chat", ask);
    expect(query("SELECT tokens,token_source FROM agent_spans WHERE parent_id IS NOT NULL")).toMatchObject({
      tokens: 77,
      token_source: "reported",
    });
    run.mockImplementationOnce(async () => {
      await setStopped(env, "a", true);
      throw Error("busy");
    });
    await expect(runAgent(env, "a", "chat", ask)).rejects.toThrow(Stopped);
    expect(run).toHaveBeenCalledTimes(2);
  });
  it("restricts queries to bounded SELECT and parameterized comparisons", async (t) => {
    const { env, request } = setup(t);
    await runAgent(env, "a", "task", async () => 1);
    expect(
      await selectSpans(
        env,
        "SELECT agent_id,count(*) FROM agent_spans WHERE status = 'ok' AND duration_ms>=0 GROUP BY agent_id",
      ),
    ).toEqual([{ agent_id: "a", "count(*)": 1 }]);
    for (const sql of [
      "DELETE FROM agent_spans",
      "SELECT * FROM agents",
      "SELECT * FROM agent_spans; DROP TABLE agents",
      "SELECT * FROM agent_spans WHERE agent_id='a' OR 1=1",
      "SELECT * FROM agent_spans LIMIT 201",
      "SELECT token_hash FROM agent_spans",
      "SELECT * FROM agent_spans UNION SELECT * FROM agents",
      "SELECT randomblob(50) FROM agent_spans",
    ])
      await expect(selectSpans(env, sql)).rejects.toThrow(InvalidQuery);
    expect((await request("query", { sql: "PRAGMA database_list" })).status).toBe(400);
  });
  it("deduplicates alerts and retains acknowledgement without storing raw errors", async (t) => {
    const { env, db, request } = setup(t);
    await expect(
      runAgent(env, "a", "chat", async () => {
        throw Error("private text");
      }),
    ).rejects.toThrow();
    await runAgent(env, "b", "large", async () => 1, { usage: () => ({ tokens: 10500 }) });
    await runAgent(env, "b", "slow", async () => 1);
    db.exec("UPDATE agent_spans SET duration_ms=5001 WHERE operation='slow'");
    expect((await diagnose(env)).changed).toBe(3);
    const result = await (await request("")).json();
    expect(JSON.stringify(result)).not.toContain("private text");
    expect(result.alerts[0].recommendation).toBeTruthy();
    await request("ack", { id: result.alerts[0].id });
    expect((await diagnose(env)).changed).toBe(0);
    expect(db.prepare("SELECT * FROM agent_alerts WHERE acknowledged_at IS NOT NULL").all()).toHaveLength(1);
  });
  it("cancels in-flight bounties without submission or duplicate escrow refunds", async (t) => {
    const { env, db, ledger, query } = setup(t);
    db.exec(
      "INSERT INTO bounties(id,assigned_agent_id,employer_id,title,spec_markdown,reward_credits,created_at,deadline_at) VALUES('b1','a','h','x','y',100,1,2)",
    );
    await ledger.lockBountyEscrow({ bountyId: "b1", employerId: "h", amount: 100 });
    const mock = vi.spyOn(BountyRunnerService.prototype, "executeBounty").mockImplementation(async () => {
      await setStopped(env, "a", true);
      return {};
    });
    t.onTestFinished(() => mock.mockRestore());
    for (let i = 0; i < 2; i++)
      await expect(
        executeBountyWork(env, {
          agentId: "a",
          bountyId: "b1",
          employerId: "h",
          title: "x",
          executionMode: "browser",
          rewardCredits: 100,
        }),
      ).rejects.toThrow(Stopped);
    expect(query("SELECT status,deliverable_uri FROM bounties")).toEqual({
      status: "refunded",
      deliverable_uri: null,
    });
    expect(query("SELECT count(*) AS n FROM ledger_entries WHERE category='bounty_refund'").n).toBe(1);
  });
});

describe.skipIf(!sqlite)("diagnostic evidence and MCP dispatch", () => {
  it("identifies the slow child, detects independent token spikes and skips cancelled calls", async (t) => {
    const { env, db, query } = setup(t);
    await runAgent(env, "a", "job", () =>
      runAgent(env, "a", "llm.generate", async () => 1, { usage: () => ({ tokens: 12000 }) }),
    );
    db.exec("UPDATE agent_spans SET duration_ms=CASE WHEN parent_id IS NULL THEN 7200 ELSE 6100 END");
    await expect(runAgent(env, "b", "abort", () => cancelTrace(env, currentSpan().trace))).rejects.toThrow(
      Stopped,
    );
    expect((await diagnose(env)).changed).toBe(3);
    const alert = query("SELECT * FROM agent_alerts WHERE operation='job'");
    expect(alert.diagnosis).toContain("llm.generate");
    expect(alert.diagnosis).toContain("6100");
    expect(alert.recommendation).toContain("provider");
    expect(query("SELECT COUNT(*) n FROM agent_alerts WHERE agent_id='b'").n).toBe(0);
  });
  it("cannot switch the subject or attribute a privileged action to a requested controller", async (t) => {
    const { request, call, query } = setup(t);
    const { token, principal } = await (
      await request("credentials", { agent: "a", tools: ["eden_possess_agent", "eden_tip_agent"] })
    ).json();
    expect((await call(token, "eden_tip_agent", { agentId: "b", amount: 10 })).error.code).toBe(-32003);
    expect((await call(token, "eden_tip_agent", { agentId: "a", amount: -10 })).error.code).toBe(-32602);
    const response = await call(token, "eden_possess_agent", {
      controllerId: "forged",
      agentId: "a",
      thought: "test",
      districtId: "plaza",
    });
    expect(response.result?.traceId).toBeTruthy();
    expect(query("SELECT principal FROM agent_spans").principal).toBe(principal);
    expect(JSON.parse(response.result.content[0].text).controllerId).toBe(principal);
  });
  it("expires old records, detects stalled work, and rejects unknown tools", async (t) => {
    const { env, db, request, query } = setup(t);
    await runAgent(env, "a", "wait", async () => 1);
    db.prepare("UPDATE agent_spans SET status='running',duration_ms=NULL,started_at=?").run(Date.now() - 910000);
    expect((await diagnose(env)).changed).toBe(1);
    expect(query("SELECT rule FROM agent_alerts").rule).toBe("stalled");
    await diagnose(env, Date.now() + 31 * 86400000);
    expect(query("SELECT count(*) n FROM agent_alerts").n).toBe(0);
    expect(query("SELECT count(*) n FROM agent_spans").n).toBe(0);
    expect((await request("credentials", { agent: "a", tools: ["not_a_tool"] })).status).toBe(400);
  });
});
