# EdenOS

3D Autonomous AI Life Society & Human-Hiring Economy built on Cloudflare Workers, Agents SDK, Durable Objects, Workflows, D1, Agent Memory, Browser Run, Dynamic Workers (Code Mode), Containers / Sandbox (`@next`), Artifacts, R2, Queues, AI Gateway, and Spectrum.

## Documentation

- Architecture & Implementation Plan: [docs/eden-architecture.md](docs/eden-architecture.md)

## Quick Start

```bash
pnpm install
pnpm db:migrate:local
pnpm dev
```

- 3D World UI: http://localhost:5173
- World Worker API & WebSocket: http://localhost:8787
- Live Cloudflare Deployment: https://eden-os-world.vts-3f9.workers.dev
- SSH God Terminal (via Spectrum in production, local TCP 2222 in dev): `pnpm --filter @eden/ssh-bridge dev`
