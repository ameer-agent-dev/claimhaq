---
name: build-ship
description: Build, verify, and deploy ClaimHaq to Cloudflare Workers Static Assets.
---

# ClaimHaq Build & Ship Skill

1. Install dependencies: `npm install`
2. Run TypeScript check: `npm run typecheck`
3. Build production SPA + PWA bundle: `npm run build`
4. Run 20+ adversarial Vitest evals: `npm run test:evals`
5. Run Playwright E2E + offline suite: `npm run test:e2e`
6. Set Gemini secret on Cloudflare Workers: `npx wrangler secret put GEMINI_API_KEY`
7. Deploy to Cloudflare Workers: `npx wrangler deploy`
