// One shared token bucket for every request to Mojang/Microsoft game services.
// Capacity = requests per minute (clamped to the ceiling). Requests wait for a
// token instead of being dropped. After a 429 the bucket pauses.
import { RATE_CEILING } from "../../src/lib/shared/types";

let perMinute = 20;
let tokens = perMinute;
let last = Date.now();
let pausedUntil = 0;

export function setRate(rpm: number) {
  perMinute = Math.max(1, Math.min(RATE_CEILING.requestsPerMinute, Math.floor(rpm)));
  tokens = Math.min(tokens, perMinute);
}
export function backoff(ms: number) { pausedUntil = Math.max(pausedUntil, Date.now() + ms); }

export async function take(priority = false): Promise<void> {
  for (;;) {
    const now = Date.now();
    tokens = Math.min(perMinute, tokens + ((now - last) / 60000) * perMinute);
    last = now;
    // Claims may use the last token; background work leaves one in reserve.
    const need = priority ? 1 : Math.min(perMinute, 2);
    if (now >= pausedUntil && tokens >= need) { tokens -= 1; return; }
    const wait = Math.max(pausedUntil - now, ((need - tokens) / perMinute) * 60000, 50);
    await new Promise((r) => setTimeout(r, Math.min(wait, 5000)));
  }
}
