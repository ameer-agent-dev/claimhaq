import { z } from "zod";

const RPM_LIMIT = 5;
const RPD_LIMIT = 20;
const STORAGE_KEY = "claimhaq_quota_shield_v1";

interface QuotaState {
  dayKey: string;
  dailyCount: number;
  minuteTimestamps: number[];
}

function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function readQuotaState(): QuotaState {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { dayKey: today, dailyCount: 0, minuteTimestamps: [] };
    const parsed = JSON.parse(raw) as QuotaState;
    if (parsed.dayKey !== today) {
      return { dayKey: today, dailyCount: 0, minuteTimestamps: [] };
    }
    const cutoff = Date.now() - 60_000;
    return {
      dayKey: today,
      dailyCount: parsed.dailyCount ?? 0,
      minuteTimestamps: (parsed.minuteTimestamps ?? []).filter((t) => t > cutoff),
    };
  } catch {
    return { dayKey: today, dailyCount: 0, minuteTimestamps: [] };
  }
}

function recordQuotaHit(): void {
  try {
    const state = readQuotaState();
    state.dailyCount += 1;
    state.minuteTimestamps.push(Date.now());
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function getQuotaRemaining(): { rpmRemaining: number; rpdRemaining: number } {
  const state = readQuotaState();
  return {
    rpmRemaining: Math.max(0, RPM_LIMIT - state.minuteTimestamps.length),
    rpdRemaining: Math.max(0, RPD_LIMIT - state.dailyCount),
  };
}

export interface ApiCallResult<T> {
  data: T;
  usedFallback: boolean;
  reason?: string;
}

export async function callWorkerWithShield<T>(
  endpoint: string,
  payload: unknown,
  schema: z.ZodType<T>,
  offlineFallback: () => T
): Promise<ApiCallResult<T>> {
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return {
      data: offlineFallback(),
      usedFallback: true,
      reason: "Offline — deterministic local audit active",
    };
  }

  const quota = getQuotaRemaining();
  if (quota.rpmRemaining <= 0 || quota.rpdRemaining <= 0) {
    return {
      data: offlineFallback(),
      usedFallback: true,
      reason: "Quota Shield active (5 RPM / 20 RPD) — Demo Mode",
    };
  }

  const maxAttempts = 2;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    try {
      recordQuotaHit();
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (response.status === 429 || response.status === 503) {
        if (attempt < maxAttempts - 1) {
          const jitter = Math.floor(Math.random() * 200);
          await new Promise((r) => setTimeout(r, 300 * (attempt + 1) + jitter));
          continue;
        }
        return {
          data: offlineFallback(),
          usedFallback: true,
          reason: "Rate limit reached — Demo Mode (Offline-Safe)",
        };
      }

      if (!response.ok) {
        return {
          data: offlineFallback(),
          usedFallback: true,
          reason: "Demo Mode (Offline-Safe)",
        };
      }

      const json = (await response.json()) as {
        mode?: string;
        data?: unknown;
      };
      if (json.mode === "DEMO_FALLBACK" || !json.data) {
        return {
          data: offlineFallback(),
          usedFallback: true,
          reason: "Demo Mode (Offline-Safe)",
        };
      }

      const parsed = schema.safeParse(json.data);
      if (!parsed.success) {
        return {
          data: offlineFallback(),
          usedFallback: true,
          reason: "Schema fallback — Demo Mode (Offline-Safe)",
        };
      }

      return { data: parsed.data, usedFallback: false };
    } catch {
      if (attempt < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 250));
        continue;
      }
      return {
        data: offlineFallback(),
        usedFallback: true,
        reason: "Demo Mode (Offline-Safe)",
      };
    }
  }

  return {
    data: offlineFallback(),
    usedFallback: true,
    reason: "Demo Mode (Offline-Safe)",
  };
}
