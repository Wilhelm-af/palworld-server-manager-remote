#!/usr/bin/env node
// agent/start.js
// Launches the Palworld Server Manager as a headless **agent** on the machine that
// actually runs the Palworld servers (a VPS, home box, etc.). It's the same server
// the desktop app embeds — supervisor, backups, logs, mods, SteamCMD — but with no
// Electron window, bound to the network, and protected by a bearer token.
//
// A remote copy of the desktop app connects to this agent (Add world → Connect via
// PSM agent) and drives it: start/stop servers, stream console logs, take backups,
// manage players — all on this machine.
//
// Env:
//   PSM_AGENT_TOKEN            shared secret clients must present. Auto-generated and
//                              persisted to <data>/agent-token.txt on first run.
//   PSM_AGENT_HOST (HOSTNAME)  bind address. Default 0.0.0.0 (all interfaces).
//   PSM_AGENT_PORT (PORT)      listen port. Default 4317.
//   PALWORLD_MANAGER_DATA_DIR  where the registry/logs/backups live. Default
//                              <os data dir>/palworld-server-manager-agent.
const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn } = require("child_process");

function defaultDataDir() {
  const home = os.homedir();
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA || path.join(home, "AppData", "Roaming"), "palworld-server-manager-agent");
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(home, ".config"), "palworld-server-manager-agent");
}

function ensureToken(dataDir) {
  if (process.env.PSM_AGENT_TOKEN) return process.env.PSM_AGENT_TOKEN.trim();
  const file = path.join(dataDir, "agent-token.txt");
  try {
    const existing = fs.readFileSync(file, "utf8").trim();
    if (existing) return existing;
  } catch {}
  const token = crypto.randomBytes(24).toString("base64url");
  fs.writeFileSync(file, token + "\n", { mode: 0o600 });
  return token;
}

// Find the runnable server entrypoint: prefer the assembled standalone build, then
// the raw Next standalone output, then fall back to `next start`.
function resolveServer(root) {
  const candidates = [
    path.join(root, "dist-standalone", "server.js"),
    path.join(root, ".next", "standalone", "server.js"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return { kind: "standalone", entry: c, cwd: path.dirname(c) };
  }
  if (fs.existsSync(path.join(root, ".next"))) {
    return { kind: "next-start", entry: null, cwd: root };
  }
  return null;
}

function main() {
  const root = path.resolve(__dirname, "..");
  const dataDir = process.env.PALWORLD_MANAGER_DATA_DIR || defaultDataDir();
  fs.mkdirSync(dataDir, { recursive: true });

  const token = ensureToken(dataDir);
  const host = process.env.PSM_AGENT_HOST || process.env.HOSTNAME || "0.0.0.0";
  const port = String(process.env.PSM_AGENT_PORT || process.env.PORT || 4317);

  const server = resolveServer(root);
  if (!server) {
    console.error("No built server found. Run `npm run build:next` (and optionally `npm run prepare:standalone`) first.");
    process.exit(1);
  }

  const env = {
    ...process.env,
    PSM_AGENT_TOKEN: token,
    HOSTNAME: host,
    PORT: port,
    NODE_ENV: "production",
    PALWORLD_MANAGER_DATA_DIR: dataDir,
    PALWORLD_SQLITE_BACKEND: process.env.PALWORLD_SQLITE_BACKEND || "wasm",
    NODE_OPTIONS: `${process.env.NODE_OPTIONS || ""} --no-warnings`.trim(),
  };

  console.log("──────────────────────────────────────────────");
  console.log(" Palworld Server Manager — Agent");
  console.log("──────────────────────────────────────────────");
  console.log(` Listening on   http://${host}:${port}`);
  console.log(` Data dir       ${dataDir}`);
  console.log(` Access token   ${token}`);
  console.log("");
  console.log(" In the desktop app: Add world → Connect via PSM agent, then paste");
  console.log(` this machine's address (http://<host-or-ip>:${port}) and the token above.`);
  console.log(" Keep the token secret and put the agent behind a firewall/VPN or an");
  console.log(" HTTPS reverse proxy — the token is the only thing guarding it.");
  console.log("──────────────────────────────────────────────");

  let child;
  if (server.kind === "standalone") {
    child = spawn(process.execPath, [server.entry], { env, cwd: server.cwd, stdio: "inherit" });
  } else {
    const nextBin = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "next.cmd" : "next");
    child = spawn(nextBin, ["start", "-H", host, "-p", port], { env, cwd: server.cwd, stdio: "inherit" });
  }
  child.on("exit", (code) => process.exit(code ?? 0));
  for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => { try { child.kill(sig); } catch {} });
  }
}

main();
