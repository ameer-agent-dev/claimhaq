# ClaimHaq

**Stop leaving lakhs on the surveyor's table.**

An independent, $0-cost, policyholder-side Pakistani motor insurance and Takaful claim-audit agent built for the **GDG Live Pakistan DevFest 2026 Buildathon**.

---

## 1. The Real Problem

When a Pakistani car owner files a motor insurance or Takaful claim, the workshop gives a repair estimate, and the insurer's surveyor sends back a lower "approved" figure. Most policyholders lose PKR 50,000 to PKR 250,000+ because they cannot easily separate lawful age-based depreciation from policy-inconsistent cuts on labor, plastic/metal parts, or isolated statutory taxes—and they often sign an unconditional *Satisfaction Note* waiving their right to dispute. Generic chatbots fail here because they hallucinate depreciation percentages and mix up conventional insurance terms with Takaful Participant Membership Document (PMD) rules.

---

## 2. 2-Minute Judge Walkthrough (Works Offline & Without an API Key)

1. Open the app (live or offline). You will see the dismissible **2-Minute Judge Walkthrough** banner at the top.
2. Click **2022 Suzuki Swift Takaful Claim** (`swift-2022-takaful`).
3. Watch the **3-Stage Agent Pipeline** bar execute:
   - **Stage 1 (Extract):** Masks Pakistani PII (`[NAME_1]`, `[PHONE_1]`, `[POLICY_1]`) locally and highlights the blurry `Left Headlight Assembly` with a `LOW CONFIDENCE — VERIFY` pill.
   - **Stage 2 (Policy Audit):** Applies Pak-Qatar PMD 30% depreciation (30-month car), 0% on labor, and isolates PKR 12,000 statutory tax, revealing **PKR 118,500** in recoverable policy-inconsistent deductions (`Surveyor Offer: PKR 222,000` vs `Policy Entitlement: PKR 340,500`).
   - **Stage 3 (Surveyor Sim):** Predicts the top 2 surveyor excuses and drafts bilingual WhatsApp + formal GRO/SDRC/SECP-XS/FIO escalation text.
4. Inspect the **Surveyor Cut Waterfall** chart and toggle **Zero-Depreciation Rider** or edit any figure to see `approvalStatus` automatically reset to `PENDING_REVIEW`.
5. Check the verification box in the **Human Approval Gate**, click **Approve & Unlock Export / Print**, and click **Print Bilingual A4 Packet** (or **Copy WhatsApp Pushback**).

---

## 3. How the 3-Stage Agent Works

```mermaid
flowchart LR
  A["Raw Estimate / Surveyor Sheet"] --> B["Local PII Redactor + SHA-256 Hash"]
  B --> C["Stage 1: Multimodal Extractor (/api/extract)"]
  C --> D["Stage 2: Deterministic Policy Auditor (insuranceRules.ts)"]
  D --> E["Stage 3: Surveyor Simulator & Rebuttal (/api/adversarial-critique)"]
  E --> F["Mandatory Human Approval Gate (USER_APPROVED)"]
  F --> G["WhatsApp Pushback & Bilingual A4 Urdu/English Print"]
```

---

## 4. Illustrative Demo Case Studies (Sample Scenarios)

> **Note:** The scenarios below are **Illustrative Demo Case Studies** backed by the deterministic fixtures in `src/fixtures/claimFixtures.ts`.

| Sample Scenario | The Input | What ClaimHaq Caught | Exact PKR / Decision Outcome |
| :--- | :--- | :--- | :--- |
| **Case 1: 2022 Suzuki Swift Takaful Claim (30 months)** | Workshop `PKR 480,000` + `PKR 12,000` tax; Surveyor offered `PKR 222,000` with Satisfaction Note waiver. | Applied 50%–60% depreciation vs. 30% PMD cap, cut 20% on 0%-depreciation labor, and flagged `SATISFACTION_NOTE_WAIVER`. | **PKR 118,500** recoverable (`Entitlement: PKR 340,500` vs `Offer: PKR 222,000`). |
| **Case 2: 2024 Honda City Zero-Dep + Sec 118 (18 months)** | IGI Zero-Dep policy, Sum Insured `PKR 4.0M` vs Market `PKR 5.0M`, lump-sum offer after 95+ days. | Applied Average Clause (`0.8` ratio), flagged `LUMP_SUM_NO_BREAKDOWN`, and triggered Insurance Ordinance Section 118 (>90 days). | Routed to **FIO Helpline 1082** with itemized Zero-Dep reconciliation. |
| **Case 3: 2023 Toyota Yaris Clean Settlement (24 months)** | EFU Motor claim with 20% on grille (`50,000 -> 40,000`) and 0% on labor (`20,000 -> 20,000`). | Verified all line items match the 24-month 20% slab and 0% labor rule. | **PKR 0** disputed overcut — clean settlement confirmed (`GRO`). |

---

## 5. Verified Automated Test & Eval Results

All checks below were executed directly in this repository:

| Verification Gate | Command | Observed Result |
| :--- | :--- | :--- |
| **TypeScript Check** | `npm run typecheck` | **0 errors** (`tsc --noEmit`) |
| **Production Build + PWA** | `npm run build` | **Passed** (`dist/` + `dist/sw.js` generated) |
| **Adversarial & Unit Evals** | `npm run test:evals` | **22 / 22 passed** (`tests/evals/adversarial.test.ts`) |
| **Playwright E2E + Offline** | `npm run test:e2e` | **1 / 1 passed** (360px mobile, ApprovalGate, `setOffline(true)`, 0 console/page errors) |
| **Lighthouse Audit** | `npx lighthouse http://127.0.0.1:4173` | **Performance: 99 · Accessibility: 96 · Best Practices: 100** |
| **Secret & Hygiene Scan** | Repo regex scan (`AIza`, `GEMINI_API_KEY=`, CNICs) | **0 matches**; `.dev.vars` & `.env*` ignored in `.gitignore` |

---

## 6. $0 Tech Stack & 5-Step Local / Cloudflare Deploy Guide

- **Frontend:** Vite + React 19 + TypeScript (`strict: true`) + Tailwind CSS v4 + `vite-plugin-pwa` + IndexedDB (`idb`)
- **Edge & AI:** Cloudflare Workers Static Assets + Gemini 2.5 Flash REST (`responseJsonSchema` + Zod) + 5 RPM / 20 RPD Quota Shield + Offline-Safe Demo Fallback

```bash
npm install
npx wrangler secret put GEMINI_API_KEY   # Optional: app runs in Demo Mode without a key
npm run dev
npm run verify:all
npx wrangler deploy
```

---

## 7. Privacy & Disclaimer

- **Privacy:** CNICs, Pakistani mobile numbers, policy numbers, and names are masked locally in the browser (`src/lib/piiRedactor.ts`) before any API call and restored only inside your local preview/print view. Evidence files are hashed with Web Crypto `SHA-256`.
- **Disclaimer:** *Independent policyholder audit tool — not formal legal advice.*
