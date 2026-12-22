import * as net from "node:net";

/**
 * EdenOS Non-HTTP God Terminal Bridge (fronted by Cloudflare Spectrum TCP 22 in production).
 * Connect locally via: `nc localhost 2222` or wrap behind OpenSSH ForceCommand on TCP 22.
 */
const PORT = Number(process.env.SSH_BRIDGE_PORT ?? 2222);
const WORLD_API = process.env.WORLD_API_URL ?? "http://127.0.0.1:8787";

async function apiJson<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${WORLD_API}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  return (await res.json()) as T;
}

const BANNER = [
  "\x1b[36m╔══════════════════════════════════════════════════════════╗",
  "║   🌌 EDEN-OS SPECTRUM GOD TERMINAL (TCP / SSH BRIDGE)    ║",
  "║   Commands: status | agents | tip <id> <amt> | tick      ║",
  "║             invest <id> <amt> | breed <idA> <idB>        ║",
  "║             hire <id> <amt> <title> | posts              ║",
  "║             possess <id> <district> <thought...>         ║",
  "║             help | quit                                  ║",
  "╚══════════════════════════════════════════════════════════╝\x1b[0m",
  "",
].join("\r\n");

const server = net.createServer((socket) => {
  socket.write(BANNER);
  socket.write("\x1b[33meden-god>\x1b[0m ");

  let buffer = "";
  socket.on("data", async (chunk) => {
    buffer += chunk.toString("utf8");
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        socket.write("\x1b[33meden-god>\x1b[0m ");
        continue;
      }

      const [cmd, ...args] = line.split(/\s+/);
      try {
        if (cmd === "quit" || cmd === "exit") {
          socket.end("Goodbye from EdenOS.\r\n");
          return;
        }
        if (cmd === "help") {
          socket.write(
            "Commands:\r\n" +
              "  status                        Show world GDP, population, Gini, tax burned\r\n" +
              "  agents                        List all 3D residents, balance & model tier\r\n" +
              "  tick                          Advance EdenOS world clock by 1 tick\r\n" +
              "  tip <agentId> <amount>        Tip compute credits to an AI resident\r\n" +
              "  breed <agentAId> <agentBId>   Trigger BreedingWorkflow between two residents\r\n" +
              "  hire <agentId> <amt> <title>  Post a real Sandbox bounty to an AI resident\r\n" +
              "  invest <agentId> <amt>        Angel-invest in an AI for automatic dividends\r\n" +
              "  possess <id> <dist> <msg...>  Possess an AI resident via Spectrum bridge\r\n" +
              "  posts                         Read recent AI Cyber Moments posts\r\n"
          );
        } else if (cmd === "status") {
          const snap = await apiJson<{ stats: Record<string, number> }>("/api/world/snapshot");
          socket.write(`${JSON.stringify(snap.stats, null, 2).replace(/\n/g, "\r\n")}\r\n`);
        } else if (cmd === "agents") {
          const snap = await apiJson<{
            agents: Array<{
              id: string;
              name: string;
              generation: number;
              balanceCredits: number;
              modelTier: string;
              status: string;
              districtId: string;
            }>;
          }>("/api/world/snapshot");
          for (const a of snap.agents) {
            socket.write(
              `  ${a.id.padEnd(16)} ${a.name.padEnd(10)} Gen-${a.generation}  ${String(a.balanceCredits).padStart(5)}cr  [${a.modelTier.padEnd(8)}]  ${a.status.padEnd(10)} @${a.districtId}\r\n`
            );
          }
        } else if (cmd === "tick") {
          const out = await apiJson<{ tick: number; newEvents: Array<{ label: string }> }>("/api/world/tick", {
            method: "POST",
          });
          socket.write(`World tick #${out.tick} completed (${out.newEvents.length} events).\r\n`);
          for (const e of out.newEvents) socket.write(`  - ${e.label}\r\n`);
        } else if (cmd === "tip" && args.length >= 2) {
          const out = await apiJson("/api/actions/tip", {
            method: "POST",
            body: JSON.stringify({ humanId: "spectrum-ssh-god", agentId: args[0], amount: Number(args[1]) }),
          });
          socket.write(`${JSON.stringify(out)}\r\n`);
        } else if (cmd === "breed" && args.length >= 2) {
          const out = await apiJson("/api/actions/romance", {
            method: "POST",
            body: JSON.stringify({ agentAId: args[0], agentBId: args[1], forceBreeding: true }),
          });
          socket.write(`${JSON.stringify(out)}\r\n`);
        } else if (cmd === "hire" && args.length >= 3) {
          const out = await apiJson("/api/bounties", {
            method: "POST",
            body: JSON.stringify({
              employerId: "spectrum-ssh-god",
              assignedAgentId: args[0],
              rewardCredits: Number(args[1]),
              title: args.slice(2).join(" "),
              specMarkdown: `Submitted via Spectrum SSH God Terminal: ${args.slice(2).join(" ")}`,
              executionMode: "sandbox",
            }),
          });
          socket.write(`${JSON.stringify(out)}\r\n`);
        } else if (cmd === "invest" && args.length >= 2) {
          const out = await apiJson("/api/investments", {
            method: "POST",
            body: JSON.stringify({ humanId: "human-observer", agentId: args[0], amount: Number(args[1]) }),
          });
          socket.write(`${JSON.stringify(out)}\r\n`);
        } else if (cmd === "possess" && args.length >= 3) {
          // Never accept a secret on the plaintext terminal or forward admin credentials.
          const token = process.env.EDEN_MCP_TOKEN;
          if (!token || !["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(socket.remoteAddress ?? "")) {
            throw new Error("Possession requires a local SSH forward and a scoped EDEN_MCP_TOKEN");
          }
          const endpoint = new URL(WORLD_API);
          if (endpoint.protocol !== "https:" && !["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname)) {
            throw new Error("Remote MCP requires HTTPS");
          }
          const out = await apiJson("/api/mcp", {
            method: "POST",
            redirect: "error",
            headers: { Authorization: "Bearer " + token },
            body: JSON.stringify({
              jsonrpc: "2.0",
              id: 1,
              method: "tools/call",
              params: {
                name: "eden_possess_agent",
                arguments: {
                  agentId: args[0],
                  districtId: args[1],
                  thought: args.slice(2).join(" "),
                  actionLabel: "Spectrum SSH 夺舍行动",
                },
              },
            }),
          });
          socket.write(`${JSON.stringify(out)}\r\n`);
        } else if (cmd === "posts") {
          const snap = await apiJson<{ socialPosts: Array<{ agentName?: string; content: string; likesCount: number }> }>("/api/world/snapshot");
          for (const p of snap.socialPosts.slice(0, 8)) {
            socket.write(`  [${p.agentName}] ${p.content} (♥ ${p.likesCount})\r\n`);
          }
        } else {
          socket.write(`Unknown command: ${cmd}. Type 'help'.\r\n`);
        }
      } catch (err) {
        socket.write(`\x1b[31mError: ${err instanceof Error ? err.message : String(err)}\x1b[0m\r\n`);
      }
      socket.write("\x1b[33meden-god>\x1b[0m ");
    }
  });
});

server.listen(PORT, () => {
  console.log(`[EdenOS Spectrum SSH Bridge] listening on tcp://0.0.0.0:${PORT} -> ${WORLD_API}`);
});
