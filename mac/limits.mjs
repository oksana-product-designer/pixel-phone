#!/usr/bin/env node
// Sends the remaining Claude limits to the clock from the owner's Mac.
//   node limits.mjs check               show what would be sent, send nothing
//   node limits.mjs install <address>   run every 10 minutes in the background
//   node limits.mjs uninstall           stop and remove everything
// It asks the installed, signed-in Claude Code for its own /usage report. It never reads the sign-in itself,
// and /usage does not call a model, so it uses none of the limits.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { accessSync, constants, copyFileSync, mkdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const NAME = "pixel-clock-limits", EVERY = 600; // seconds
const DIR = join(homedir(), "Library/Application Support", NAME), CONFIG = join(DIR, "config.json");
const PLIST = join(homedir(), "Library/LaunchAgents", NAME + ".plist");

// Finds usage_report in Claude Code's stream-json output. Its shape is marked experimental in the docs, so anything unknown is skipped.
export function usageFrom(output) {
  for (const line of output.split("\n")) {
    let m; try { m = JSON.parse(line); } catch { continue; }
    const rows = m?.usage_report?.rate_limits?.limits;
    if (!Array.isArray(rows)) continue;
    const pick = (kind) => {
      const r = rows.find((x) => x.kind === kind);
      return r && Number.isFinite(r.percent) ? { used: Math.min(100, Math.max(0, r.percent)), resetAt: r.resets_at ? Date.parse(r.resets_at) : null } : null;
    };
    const five = pick("session"), week = pick("weekly_all");
    if (five || week) return { five, week };
  }
  return null;
}

function find(name, extra = []) {
  for (const d of [...(process.env.PATH || "").split(":"), ...extra]) {
    const p = join(d, name);
    try { accessSync(p, constants.X_OK); return p; } catch {}
  }
  return null;
}
const findClaude = () => find("claude", [join(homedir(), ".local/bin"), join(homedir(), ".claude/local"), "/opt/homebrew/bin", "/usr/local/bin"]);

function ask(claude) {
  const env = { ...process.env };
  for (const k of ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "CLAUDE_CODE_OAUTH_TOKEN"]) delete env[k]; // use the normal sign-in
  // Safe mode skips plugins, hooks and connectors, which a background check does not need
  const args = ["-p", "/usage", "--safe-mode", "--tools", "", "--no-session-persistence", "--output-format", "stream-json", "--verbose"];
  return usageFrom(execFileSync(claude, args, { cwd: homedir(), env, encoding: "utf8", timeout: 90e3, stdio: ["ignore", "pipe", "pipe"] }));
}

async function send({ url, key, claude }) {
  const usage = ask(claude);
  if (!usage) throw new Error("Claude Code returned no plan limits");
  const r = await fetch(new URL("/api/limits", url), { method: "POST", headers: { authorization: "Bearer " + key, "content-type": "application/json" }, body: JSON.stringify(usage), signal: AbortSignal.timeout(20e3) });
  if (!r.ok) throw new Error("The clock answered " + r.status);
}

const quiet = (cmd, args) => { try { execFileSync(cmd, args, { stdio: "ignore" }); } catch {} };
const xml = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");

function check() {
  const claude = findClaude();
  if (!claude) throw new Error("Claude Code is not installed for Terminal on this Mac");
  const usage = ask(claude);
  if (!usage) throw new Error("Claude Code returned no plan limits. Run claude, then /login, and sign in with your Claude account");
  for (const [k, label] of [["five", "5 hours"], ["week", "7 days"]]) console.log(label + ": " + (usage[k] ? Math.ceil(100 - usage[k].used) + "% left" : "no data"));
  return claude;
}

function install(address) {
  if (!/^https:\/\//.test(address || "")) throw new Error("Add the clock's address, starting with https://");
  const claude = check(), node = find("node") || process.execPath;
  mkdirSync(DIR, { recursive: true });
  let key; try { key = JSON.parse(readFileSync(CONFIG, "utf8")).key; } catch {}
  key = key || randomBytes(32).toString("hex");
  writeFileSync(CONFIG, JSON.stringify({ url: address, key, claude }), { mode: 0o600 });
  const script = join(DIR, "limits.mjs"), self = fileURLToPath(import.meta.url);
  if (self !== script) copyFileSync(self, script);
  mkdirSync(join(homedir(), "Library/LaunchAgents"), { recursive: true });
  const s = (v) => `<string>${xml(v)}</string>`;
  writeFileSync(PLIST, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>Label</key>${s(NAME)}
<key>ProgramArguments</key><array>${[node, script, "send"].map(s).join("")}</array>
<key>EnvironmentVariables</key><dict><key>PATH</key>${s(process.env.PATH || "/usr/bin:/bin")}</dict>
<key>StartInterval</key><integer>${EVERY}</integer>
<key>RunAtLoad</key><true/>
<key>StandardErrorPath</key>${s(join(DIR, "error.log"))}
</dict></plist>
`);
  const domain = "gui/" + process.getuid();
  quiet("launchctl", ["bootout", domain + "/" + NAME]);
  execFileSync("launchctl", ["bootstrap", domain, PLIST]);
  console.log("\nInstalled. Code for the clock (safe to share, it is not the key):\n" + createHash("sha256").update(key).digest("hex"));
}

function uninstall() {
  quiet("launchctl", ["bootout", "gui/" + process.getuid() + "/" + NAME]);
  rmSync(PLIST, { force: true }); rmSync(DIR, { recursive: true, force: true });
  console.log("Removed.");
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, arg] = process.argv.slice(2);
  try {
    if (cmd === "check") check();
    else if (cmd === "install") install(arg);
    else if (cmd === "uninstall") uninstall();
    else if (cmd === "send") await send(JSON.parse(readFileSync(CONFIG, "utf8")));
    else throw new Error("Use: check, install <address> or uninstall");
  } catch (e) {
    console.error(new Date().toISOString(), e.message);
    process.exitCode = 1;
  }
}
