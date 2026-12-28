import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { readICloud, getEvent } from "../netlify/lib/icloud.mts";

const NOW = Date.UTC(2026, 11, 28, 9), login = { email: "me@example.com", password: "test" }, real = fetch;
const multi = (...r) => new Response(`<?xml version="1.0"?><multistatus xmlns="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav">${r.join("")}</multistatus>`, { status: 207 });
const row = (href, prop) => `<response><href>${href}</href><propstat><prop>${prop}</prop><status>HTTP/1.1 200 OK</status></propstat></response>`;
const comp = (n) => `<resourcetype><collection/><C:calendar/></resourcetype><C:supported-calendar-component-set><C:comp name="${n}"/></C:supported-calendar-component-set>`;
const ics = "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:1\r\nDTSTART:20261228T130000Z\r\nSUMMARY:Q &amp; A\r\nEND:VEVENT\r\nEND:VCALENDAR";
function server(home, body = `<![CDATA[${ics.replace("&amp;", "&")}]]>`) {
  const asked = [];
  globalThis.fetch = async (u, o) => {
    asked.push(o.method + " " + u.href);
    if (o.method === "REPORT") return multi(row("/1/cal/home/1.ics", `<C:calendar-data>${body}</C:calendar-data>`));
    if (u.pathname === "/") return multi(row("/", "<current-user-principal><href>/1/principal/</href></current-user-principal>"));
    if (u.pathname === "/1/principal/") return multi(row("/1/principal/", `<C:calendar-home-set><href>${home}</href></C:calendar-home-set>`));
    return multi(row("/1/cal/", "<resourcetype><collection/></resourcetype>"), row("/1/cal/home/", comp("VEVENT")), row("/1/cal/todo/", comp("VTODO")));
  };
  return asked;
}
afterEach(() => { globalThis.fetch = real; delete process.env.ICLOUD_EMAIL; delete process.env.ICLOUD_APP_PASSWORD; });

test("finds the calendars and reads the next event, without reminder lists", async () => {
  const asked = server("https://p01-caldav.icloud.com:443/1/cal/");
  assert.deepEqual(await readICloud(login, NOW), { title: "Q & A", start: NOW + 4 * 3600e3, reminders: [] });
  assert.deepEqual(asked.filter((a) => a.startsWith("REPORT")), ["REPORT https://p01-caldav.icloud.com/1/cal/home/"]);
});
test("line ends written as XML codes are read too", async () => {
  server("/1/cal/", ics.replace(/\r/g, "&#13;"));
  assert.equal((await readICloud(login, NOW)).title, "Q & A");
});
test("the password is never sent outside icloud.com", async () => {
  for (const bad of ["https://icloud.com.example.com/", "https://evilicloud.com/", "http://p01-caldav.icloud.com/"]) {
    const asked = server(bad);
    await assert.rejects(readICloud(login, NOW), /another site/);
    assert.equal(asked.length, 2);
  }
});
test("not set up: no request. Refused: no event, and no retry on every request", async (t) => {
  let n = 0; globalThis.fetch = async () => { n++; return new Response("", { status: 401 }); };
  t.mock.method(console, "error", () => {});
  assert.equal(await getEvent(), null); assert.equal(n, 0);
  process.env.ICLOUD_EMAIL = "me@example.com"; process.env.ICLOUD_APP_PASSWORD = "test";
  assert.equal(await getEvent(), null); assert.equal(await getEvent(), null); assert.equal(n, 1);
});
