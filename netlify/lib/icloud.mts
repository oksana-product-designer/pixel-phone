// Personal calendar from iCloud over CalDAV. Needs ICLOUD_EMAIL and ICLOUD_APP_PASSWORD (an app-specific password) in Netlify.
import { XMLParser } from "fast-xml-parser";
import { nextEvent, range, type Event, type Tally } from "./events.mts";

const FRESH = 5 * 60e3, KEEP = 30 * 60e3; // ask again after 5 minutes; hide data older than 30
const xml = new XMLParser({ removeNSPrefix: true, ignoreAttributes: false, attributeNamePrefix: "@", parseTagValue: false, htmlEntities: true, isArray: (n) => ["response", "propstat", "comp"].includes(n) });
const head = '<?xml version="1.0" encoding="utf-8"?>', NS = 'xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav"';
const text = (v: any): string => (v && typeof v === "object" ? v["#text"] ?? "" : v ?? "");

type Login = { email: string; password: string };

async function ask(url: string, method: string, depth: string, body: string, login: Login) {
  for (let hop = 0; hop < 4; hop++) {
    const u = new URL(url);
    // The password goes to Apple only, whatever address a reply contains
    if (u.protocol !== "https:" || !(u.hostname === "icloud.com" || u.hostname.endsWith(".icloud.com"))) throw new Error("iCloud pointed to another site");
    const r = await fetch(u, {
      method, body: head + body, redirect: "manual", signal: AbortSignal.timeout(8000),
      headers: { Authorization: "Basic " + Buffer.from(login.email + ":" + login.password).toString("base64"), "Content-Type": "application/xml; charset=utf-8", Depth: depth },
    });
    const to = r.status >= 300 && r.status < 400 && r.headers.get("location");
    if (to) { url = new URL(to, u).href; continue; }
    if (r.status !== 207) throw new Error("iCloud answered " + r.status);
    const rows = xml.parse(await r.text())?.multistatus?.response || [];
    return rows.map((x: any) => ({
      href: new URL(text(x.href), u).href,
      prop: Object.assign({}, ...(x.propstat || []).filter((p: any) => / 200 /.test(text(p.status) + " ")).map((p: any) => p.prop)),
    }));
  }
  throw new Error("iCloud redirected too many times");
}

async function calendars(login: Login): Promise<string[]> {
  const start = "https://caldav.icloud.com/";
  const [me] = await ask(start, "PROPFIND", "0", `<d:propfind ${NS}><d:prop><d:current-user-principal/></d:prop></d:propfind>`, login);
  const principal = new URL(text(me.prop["current-user-principal"].href), me.href).href;
  const [home] = await ask(principal, "PROPFIND", "0", `<d:propfind ${NS}><d:prop><c:calendar-home-set/></d:prop></d:propfind>`, login);
  const list = await ask(new URL(text(home.prop["calendar-home-set"].href), home.href).href, "PROPFIND", "1",
    `<d:propfind ${NS}><d:prop><d:resourcetype/><c:supported-calendar-component-set/></d:prop></d:propfind>`, login);
  return list.filter(({ prop }: any) => {
    const kinds = prop["supported-calendar-component-set"]?.comp;
    return prop.resourcetype && typeof prop.resourcetype === "object" && "calendar" in prop.resourcetype && (!kinds || kinds.some((k: any) => k["@name"] === "VEVENT")); // not reminder lists
  }).map((x: any) => x.href);
}

export async function readICloud(login: Login, now: number): Promise<Event | null> {
  const [from, to] = range(now).map((t) => new Date(t).toISOString().replace(/[-:]|\.\d+/g, ""));
  const query = `<c:calendar-query ${NS}><d:prop><c:calendar-data/></d:prop><c:filter><c:comp-filter name="VCALENDAR"><c:comp-filter name="VEVENT">` +
    `<c:time-range start="${from}" end="${to}"/></c:comp-filter></c:comp-filter></c:filter></c:calendar-query>`;
  const urls = await calendars(login);
  const found = await Promise.all(urls.map((url) => ask(url, "REPORT", "1", query, login)));
  const tally: Tally = {};
  const event = nextEvent(found.flat().map((x: any) => text(x.prop["calendar-data"])).filter(Boolean), now, login.email, tally);
  console.log(`icloud: ${urls.length} calendars, entries in each ${found.map((x) => x.length)}, ${JSON.stringify(tally)}`); // counts only, never titles
  return event;
}

let cache: { at: number; value: Event | null } | null = null, tried = 0;
export async function getEvent(): Promise<Event | null> {
  const email = process.env.ICLOUD_EMAIL?.trim(), password = process.env.ICLOUD_APP_PASSWORD?.trim();
  if (!email || !password) return null;
  const now = Date.now();
  if (now - tried >= FRESH) {
    tried = now; // also after a failure, so a wrong password is not repeated on every request
    try {
      cache = { at: now, value: await readICloud({ email, password }, now) };
    } catch (e) {
      console.error("icloud:", (e as Error).message);
    }
  }
  return cache && now - cache.at < KEEP ? cache.value : null;
}
