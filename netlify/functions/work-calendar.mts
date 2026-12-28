// Receives upcoming work events from the script in the owner's Google account. Write only: the clock reads /api/state.
import { keyMatches } from "../lib/limits.mts";
import { readEvents, saveEvents } from "../lib/work.mts";

export default async (req: Request) => {
  if (!keyMatches(req.headers.get("authorization"), process.env.WORK_CALENDAR_KEY_SHA256)) return new Response("Wrong key", { status: 401 });
  const list = readEvents(await req.json().catch(() => null), Date.now());
  if (!list) return new Response("Unexpected data", { status: 400 });
  await saveEvents(list);
  return new Response(null, { status: 204 });
};

export const config = { path: "/api/work-calendar", method: "POST" };
