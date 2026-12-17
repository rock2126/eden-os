import { DurableObject } from "cloudflare:workers";
import type { WorldSnapshot } from "@eden/shared";
import type { Env } from "../env";
import { getWorldSnapshot, runWorldTick } from "../services/world-engine";

/**
 * Spatial District Coordinator Durable Object with WebSocket Hibernation & Alarm-driven World Clock.
 * Pushes real-time 3D world snapshots & particle effect events to all connected 3D web viewers & SSH bridges.
 */
export class DistrictDO extends DurableObject<Env> {
  private readonly TICK_INTERVAL_MS = 6500;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (request.headers.get("Upgrade")?.toLowerCase() === "websocket") {
      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);
      this.ctx.acceptWebSocket(server);

      // Ensure world clock alarm is running whenever at least one human viewer is watching
      const currentAlarm = await this.ctx.storage.getAlarm();
      if (!currentAlarm) {
        await this.ctx.storage.setAlarm(Date.now() + this.TICK_INTERVAL_MS);
      }

      // Send immediate snapshot to the newly connected 3D viewer
      const snapshot = await getWorldSnapshot(this.env);
      server.send(JSON.stringify({ type: "snapshot", payload: snapshot }));

      return new Response(null, { status: 101, webSocket: client });
    }

    if (url.pathname === "/broadcast") {
      await this.broadcastLatest();
      return Response.json({ ok: true, clients: this.ctx.getWebSockets().length });
    }

    return new Response("DistrictDO ready", { status: 200 });
  }

  async broadcastLatest(snapshot?: WorldSnapshot): Promise<void> {
    const sockets = this.ctx.getWebSockets();
    if (sockets.length === 0) return;

    const data = snapshot ?? (await getWorldSnapshot(this.env));
    const frame = JSON.stringify({ type: "snapshot", payload: data });
    for (const ws of sockets) {
      try {
        ws.send(frame);
      } catch {
        // Stale socket cleaned up by runtime
      }
    }
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    if (typeof message !== "string") return;
    try {
      const parsed = JSON.parse(message) as { type?: string };
      if (parsed.type === "ping") {
        ws.send(JSON.stringify({ type: "pong", ts: Date.now() }));
      } else if (parsed.type === "request_tick") {
        await runWorldTick(this.env);
        await this.broadcastLatest();
      }
    } catch {
      // Ignore malformed client frames
    }
  }

  async webSocketClose(): Promise<void> {
    // Hibernation handles cleanup automatically
  }

  async alarm(): Promise<void> {
    const sockets = this.ctx.getWebSockets();
    if (sockets.length === 0) {
      // Energy-saving mode: pause fast 6.5s ticks when no human observers are connected
      return;
    }

    try {
      await runWorldTick(this.env);
      await this.broadcastLatest();
    } finally {
      await this.ctx.storage.setAlarm(Date.now() + this.TICK_INTERVAL_MS);
    }
  }
}
