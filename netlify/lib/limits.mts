// Remaining Claude limits. A helper on the owner's Mac (mac/limits.mjs) sends used percentages; the last report is kept in Netlify Blobs.
import { createHash, timingSafeEqual } from "node:crypto";
import { getStore } from "@netlify/blobs";

type Window = { used: number; resetAt: number | null };
type Saved = { five: Window | null; week: Window | null; checkedAt: number };
export type Limits = { five: number | null; week: number | null; reset: number | null; checkedAt: number };

const store = () => getStore("limits");

// Only a hash of the key is stored in Netlify; the key itself never leaves the Mac except in the helper's requests
export function keyMatches(header: string | null, hash: string | undefined): boolean {
  if (!header || !hash) return false;
  const got = createHash("sha256").update(header.replace(/^Bearer /, "")).digest(), want = Buffer.from(hash, "hex");
  return got.length === want.length && timingSafeEqual(got, want);
}

// Returns null for anything unexpected, and drops unknown fields
export function readReport(body: any, now: number): Saved | null {
  const out: Saved = { five: null, week: null, checkedAt: now };
  if (!body || typeof body !== "object") return null;
  for (const k of ["five", "week"] as const) {
    const w = body[k];
    if (w === null || w === undefined) continue;
    if (!Number.isFinite(w.used) || w.used < 0 || w.used > 100) return null;
    if (w.resetAt !== null && !Number.isFinite(w.resetAt)) return null;
    out[k] = { used: w.used, resetAt: w.resetAt };
  }
  return out.five || out.week ? out : null;
}

export function limitsView(saved: Saved | null, now: number): Limits | null {
  if (!saved) return null;
  // After a reset the last known number is wrong and the new one is not known yet
  const live = (w: Window | null) => (w && (w.resetAt === null || w.resetAt > now) ? w : null);
  const left = (w: Window | null) => (w ? Math.ceil(100 - w.used) : null); // rounded up: 0 means really used up
  const five = live(saved.five), week = live(saved.week);
  if (!five && !week) return null;
  return { five: left(five), week: left(week), reset: five ? five.resetAt : null, checkedAt: saved.checkedAt };
}

export const saveLimits = (s: Saved) => store().setJSON("latest", s);

export async function getLimits(): Promise<Limits | null> {
  try {
    return limitsView(await store().get("latest", { type: "json" }), Date.now());
  } catch (e) {
    console.error("limits", e);
    return null;
  }
}
