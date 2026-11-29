import { z } from "zod";
import {
  CRITIQUE_RESPONSE_JSON_SCHEMA,
  CritiqueOutputSchema,
  CritiqueRequestSchema,
  EXTRACT_RESPONSE_JSON_SCHEMA,
  ExtractOutputSchema,
  ExtractRequestSchema,
} from "./schemas";
import { buildCritiquePrompt, buildExtractPrompt } from "./prompts";

interface Env {
  ASSETS: Fetcher;
  GEMINI_API_KEY?: string;
  ALLOWED_ORIGINS?: string;
  TURNSTILE_SECRET_KEY?: string;
}

interface QuotaBucket {
  dayKey: string;
  dailyCount: number;
  minuteTimestamps: number[];
}

const ipBuckets = new Map<string, QuotaBucket>();
const RPM_LIMIT = 5;
const RPD_LIMIT = 20;

function checkQuotaShield(ip: string): boolean {
  const today = new Date().toISOString().slice(0, 10);
  const now = Date.now();
  const cutoff = now - 60_000;
  const existing = ipBuckets.get(ip);

  if (!existing || existing.dayKey !== today) {
    ipBuckets.set(ip, {
      dayKey: today,
      dailyCount: 1,
      minuteTimestamps: [now],
    });
    return true;
  }

  existing.minuteTimestamps = existing.minuteTimestamps.filter((t) => t > cutoff);
  if (
    existing.minuteTimestamps.length >= RPM_LIMIT ||
    existing.dailyCount >= RPD_LIMIT
  ) {
    return false;
  }
  existing.minuteTimestamps.push(now);
  existing.dailyCount += 1;
  return true;
}

function getCorsHeaders(request: Request, env: Env): Record<string, string> {
  const origin = request.headers.get("Origin") ?? "";
  const allowed = (env.ALLOWED_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const allowOrigin =
    origin && (allowed.includes(origin) || allowed.includes("*"))
      ? origin
      : allowed[0] ?? "*";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, CF-Turnstile-Response",
    Vary: "Origin",
  };
}

async function verifyTurnstile(
  request: Request,
  env: Env
): Promise<boolean> {
  if (!env.TURNSTILE_SECRET_KEY) return true;
  const token = request.headers.get("CF-Turnstile-Response");
  if (!token) return false;
  const res = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        secret: env.TURNSTILE_SECRET_KEY,
        response: token,
      }),
    }
  );
  const data = (await res.json()) as { success?: boolean };
  return Boolean(data.success);
}

async function callGeminiStructured<T>(
  apiKey: string,
  prompt: string,
  responseJsonSchema: Record<string, unknown>,
  schema: z.ZodType<T>
): Promise<T | null> {
  const url =
    "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseJsonSchema,
          temperature: 0.2,
        },
      }),
    });

    if (res.status === 429 || res.status === 503) {
      const jitter = Math.floor(Math.random() * 250);
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1) + jitter));
      continue;
    }

    if (!res.ok) return null;

    const payload = (await res.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    try {
      const parsedJson = JSON.parse(rawText) as unknown;
      const validated = schema.safeParse(parsedJson);
      return validated.success ? validated.data : null;
    } catch {
      return null;
    }
  }
  return null;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) {
      return env.ASSETS.fetch(request);
    }

    const cors = getCorsHeaders(request, env);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method !== "POST") {
      return Response.json(
        { error: "METHOD_NOT_ALLOWED" },
        { status: 405, headers: cors }
      );
    }

    const clientIp =
      request.headers.get("CF-Connecting-IP") ?? "127.0.0.1";
    if (!checkQuotaShield(clientIp)) {
      return Response.json(
        { error: "QUOTA_SHIELD_ACTIVE", fallbackRecommended: true },
        { status: 429, headers: cors }
      );
    }

    const turnstileOk = await verifyTurnstile(request, env);
    if (!turnstileOk) {
      return Response.json(
        { error: "TURNSTILE_VERIFICATION_FAILED" },
        { status: 403, headers: cors }
      );
    }

    if (!env.GEMINI_API_KEY) {
      return Response.json(
        { mode: "DEMO_FALLBACK", reason: "NO_API_KEY" },
        { status: 200, headers: cors }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "INVALID_JSON" },
        { status: 400, headers: cors }
      );
    }

    if (url.pathname === "/api/extract") {
      const reqParsed = ExtractRequestSchema.safeParse(body);
      if (!reqParsed.success) {
        return Response.json(
          { error: "INVALID_PAYLOAD" },
          { status: 400, headers: cors }
        );
      }
      const result = await callGeminiStructured(
        env.GEMINI_API_KEY,
        buildExtractPrompt(reqParsed.data.documentText),
        EXTRACT_RESPONSE_JSON_SCHEMA,
        ExtractOutputSchema
      );
      if (!result) {
        return Response.json(
          { mode: "DEMO_FALLBACK", reason: "UPSTREAM_UNAVAILABLE" },
          { status: 200, headers: cors }
        );
      }
      return Response.json(
        { mode: "LIVE_GEMINI", data: result },
        { status: 200, headers: cors }
      );
    }

    if (url.pathname === "/api/adversarial-critique") {
      const reqParsed = CritiqueRequestSchema.safeParse(body);
      if (!reqParsed.success) {
        return Response.json(
          { error: "INVALID_PAYLOAD" },
          { status: 400, headers: cors }
        );
      }
      const result = await callGeminiStructured(
        env.GEMINI_API_KEY,
        buildCritiquePrompt(JSON.stringify(reqParsed.data)),
        CRITIQUE_RESPONSE_JSON_SCHEMA,
        CritiqueOutputSchema
      );
      if (!result) {
        return Response.json(
          { mode: "DEMO_FALLBACK", reason: "UPSTREAM_UNAVAILABLE" },
          { status: 200, headers: cors }
        );
      }
      return Response.json(
        { mode: "LIVE_GEMINI", data: result },
        { status: 200, headers: cors }
      );
    }

    return Response.json({ error: "NOT_FOUND" }, { status: 404, headers: cors });
  },
};
