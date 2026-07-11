import { NextResponse } from "next/server";
const fs = require("fs");
const dbm = require("@/lib/db");
const sup = require("@/lib/supervisor");
const rest = require("@/lib/restclient");
const ini = require("@/lib/ini");
const steam = require("@/lib/steamcmd");
const agent = require("@/lib/agentclient");

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_req, { params }) {
  let w = dbm.getWorld(params.id);
  if (!w) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
  // Agent-backed world: the real state lives on the agent. Proxy its detail and
  // overlay our own presentation fields (name/icon/colors) plus schedules/backups
  // rows the agent already returns.
  if (agent.isAgentBacked(w)) {
    try {
      const res = await agent.worldRequest(w, "GET", "");
      if (res.status === 401) return NextResponse.json({ ok: false, error: "The agent rejected the token (401)." }, { status: 502 });
      const d = res.json || {};
      const aw = d.world || {};
      return NextResponse.json({
        ok: true,
        world: { ...w, running: !!aw.running, status: aw.status || (aw.running ? "running" : "stopped") },
        live: d.live || { info: null, players: null, metrics: null, settings: null },
        events: d.events || [],
        sessions: d.sessions || [],
        schedules: d.schedules || [],
        backups: d.backups || [],
      });
    } catch (e) {
      // Agent unreachable — return the local shell so the UI still renders with a
      // "stopped/offline" status rather than erroring out.
      return NextResponse.json({
        ok: true,
        world: { ...w, running: false, status: "stopped", agentError: e.message },
        live: { info: null, players: null, metrics: null, settings: null },
        events: dbm.listEvents(w.world_id, 40), sessions: [], schedules: [], backups: [],
      });
    }
  }
  // Remote worlds own no local install, so there's no Steam manifest to read.
  if (!w.remote && !w.build_id) {
    try {
      const bid = steam.readInstalledBuildId(w.install_dir);
      if (bid) w = dbm.updateWorld(params.id, { build_id: bid });
    } catch {}
  }
  // For remote worlds "running" means the REST API answers; for local worlds it
  // means we own a live process. Poll the API when either is (or may be) up.
  let running = w.remote ? false : (sup.isRunning(w.world_id) || sup.pidAlive(w.process_id));
  let info = null, players = null, metrics = null, settings = null;
  if ((running || w.remote) && w.rest_api_enabled) {
    [info, players, metrics, settings] = await Promise.all([
      rest.info(w).catch(() => null),
      rest.players(w).catch(() => null),
      rest.metrics(w).catch(() => null),
      rest.settings(w).catch(() => null),
    ]);
    if (w.remote) running = !!(info || players || metrics);
    // session diff (join/leave) — persist events
    try { diffSessions(w.world_id, players?.players || []); } catch {}
  }
  const events = dbm.listEvents(w.world_id, 40);
  const sessions = dbm.listSessions(w.world_id, 30);
  const schedules = dbm.listSchedules(w.world_id);
  const backups = dbm.listBackups(w.world_id);
  // Remote worlds have no persistent status column to trust — derive it from liveness.
  const status = w.remote ? (running ? "running" : "stopped") : w.status;
  return NextResponse.json({
    ok: true,
    world: { ...w, running, status },
    live: { info, players, metrics, settings },
    events, sessions, schedules, backups,
  });
}

export async function PATCH(req, { params }) {
  const w = dbm.getWorld(params.id);
  if (!w) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
  const patch = await req.json();

  // Changing the install folder is special: validate it points at a real Palworld
  // server, refuse while running, and rebase this world's build id onto the new path.
  if ("install_dir" in patch && String(patch.install_dir).trim() !== w.install_dir) {
    if (sup.isRunning(w.world_id) || sup.pidAlive(w.process_id)) {
      return NextResponse.json({ ok: false, error: "Stop the world before changing its install folder." }, { status: 409 });
    }
    const detect = require("@/lib/detect");
    const info = detect.inspect(String(patch.install_dir).trim());
    if (!info.valid) {
      return NextResponse.json({ ok: false, error: info.reason || "Not a valid Palworld server install." }, { status: 400 });
    }
    const rebased = dbm.updateWorld(params.id, {
      install_dir: info.installDir,
      build_id: info.buildId || null,
    });
    // re-apply this world's ports/password into the newly pointed install
    try { ini.applyWorldNetworkSettings(info.installDir, rebased); } catch {}
    dbm.logEvent(params.id, "settings", `Install folder changed to ${info.installDir}`);
  }

  const allowed = ["display_name", "admin_password", "autostart", "crash_guard", "rest_api_enabled", "extra_args", "game_port", "query_port", "rest_api_port", "rcon_port", "community_server", "mods_enabled", "discord_webhook", "notify_events", "discord_relay_chat", "rest_api_host", "rest_api_tls", "rest_api_base", "agent_url", "agent_token"];
  const clean = {};
  for (const k of allowed) if (k in patch) clean[k] = patch[k];
  // notify_events is stored as a JSON string column; accept an object from the client.
  if (clean.notify_events && typeof clean.notify_events === "object") {
    clean.notify_events = JSON.stringify(clean.notify_events);
  }
  if ("discord_relay_chat" in clean) clean.discord_relay_chat = clean.discord_relay_chat ? 1 : 0;
  if ("rest_api_tls" in clean) clean.rest_api_tls = clean.rest_api_tls ? 1 : 0;
  if ("rest_api_base" in clean) clean.rest_api_base = (clean.rest_api_base || "").trim() || null;
  const updated = dbm.updateWorld(params.id, clean);
  // if network fields changed and a LOCAL install exists, re-apply ini. Remote
  // worlds have no on-disk install to write settings into.
  if (!updated.remote && updated.install_dir && fs.existsSync(updated.install_dir)) {
    try { ini.applyWorldNetworkSettings(updated.install_dir, updated); } catch {}
  }
  return NextResponse.json({ ok: true, world: updated });
}

export async function DELETE(req, { params }) {
  const w = dbm.getWorld(params.id);
  if (!w) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
  const deleteFiles = new URL(req.url).searchParams.get("files") === "1";
  if (sup.isRunning(w.world_id)) await sup.stopWorld(w.world_id, { graceful: false });
  if (deleteFiles && fs.existsSync(w.install_dir)) {
    try { fs.rmSync(w.install_dir, { recursive: true, force: true }); } catch {}
  }
  dbm.deleteWorld(params.id);
  return NextResponse.json({ ok: true });
}

// diff consecutive player polls to record join/leave (spec §5)
const g = globalThis;
if (!g.__PAL_LASTPLAYERS) g.__PAL_LASTPLAYERS = new Map();
function diffSessions(worldId, players) {
  const now = new Map(players.map((p) => [p.userId || p.playerId || p.name, p.name]));
  const prev = g.__PAL_LASTPLAYERS.get(worldId) || new Map();
  for (const [uid, name] of now) if (!prev.has(uid)) dbm.logSession(worldId, uid, name, "join");
  for (const [uid, name] of prev) if (!now.has(uid)) dbm.logSession(worldId, uid, name, "leave");
  g.__PAL_LASTPLAYERS.set(worldId, now);
}
