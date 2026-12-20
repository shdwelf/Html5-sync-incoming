# Hybrid Cloud Router Agent

A cloud-first AI router dashboard. Fireworks is the primary inference provider. No local model downloads or GPU are required.

## Deploy
- Node.js 20+
- Start command: `npm start`
- Set server-side secrets `FIREWORKS_API_KEY` and `ROUTER_ACCESS_TOKEN` in Railway.
- Optional: `FIREWORKS_MODEL`, `FIREWORKS_BASE_URL`, `RATE_LIMIT_PER_MINUTE`.

Never put provider keys in browser code or commit them. The gateway token is a separate secret. The included shared-token gate and IP rate limiter are an initial prototype, not full user authentication or billing enforcement.

## Scope
The dashboard demonstrates prompt complexity heuristics and live Fireworks inference. It is not a trained routing model. Data collection, evaluation labels, model training, persistent telemetry, per-user quotas, and production-grade authentication are future work.

## Run locally
`npm start` (set environment variables first). The app serves on Railway's `PORT` or 8787.
