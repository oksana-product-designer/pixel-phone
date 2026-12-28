// Receives Claude usage from the helper on the owner's Mac. Write only: the clock reads /api/state.
import { keyMatches, readReport, saveLimits } from "../lib/limits.mts";

export default async (req: Request) => {
  if (!keyMatches(req.headers.get("authorization"), process.env.LIMITS_KEY_SHA256)) return new Response("Wrong key", { status: 401 });
  const report = readReport(await req.json().catch(() => null), Date.now());
  if (!report) return new Response("Unexpected data", { status: 400 });
  await saveLimits(report);
  return new Response(null, { status: 204 });
};

export const config = { path: "/api/limits", method: "POST" };
