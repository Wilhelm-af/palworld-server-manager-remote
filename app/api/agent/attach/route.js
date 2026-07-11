import { NextResponse } from "next/server";
const crypto = require("crypto");
const agent = require("@/lib/agentclient");
const dbm = require("@/lib/db");

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Attach one of an agent's worlds as an agent-backed remote world. The world's
// machine-level operations (start/stop, logs, backups, players) are then proxied to
// the agent; PSM stores only the mapping plus local presentation (name/icon).
export async function POST(req) {
  const body = (await req.json()) || {};
  const agent_url = (body.agent_url || "").trim().replace(/\/+$/, "");
  const agent_token = (body.agent_token || "").trim();
  const agent_world_id = (body.agent_world_id || "").trim();
  const display_name = (body.display_name || "").trim() || "Remote World";
  if (!agent_url || !agent_world_id) {
    return NextResponse.json({ ok: false, error: "Agent URL and world are required." }, { status: 400 });
  }

  // Don't attach the same agent world twice.
  const dup = dbm.listWorlds().find((w) => w.agent_url === agent_url && w.agent_world_id === agent_world_id);
  if (dup) return NextResponse.json({ ok: false, error: "That server is already connected." }, { status: 409 });

  // Pull the world's ports from the agent so the Connect box and overview look right.
  let src = null;
  try {
    const res = await agent.worldRequest(
      { agent_url, agent_token, agent_world_id }, "GET", ""
    );
    if (res.status === 401) return NextResponse.json({ ok: false, error: "The agent rejected the token (401)." }, { status: 200 });
    src = res.json && res.json.world ? res.json.world : null;
  } catch (e) {
    return NextResponse.json({ ok: false, error: `Couldn't reach the agent: ${e.message}` }, { status: 200 });
  }

  const now = Date.now();
  const row = {
    world_id: crypto.randomUUID(),
    display_name,
    install_dir: "",
    game_port: src?.game_port || 0,
    query_port: src?.query_port || 0,
    rest_api_port: src?.rest_api_port || 0,
    rcon_port: 0,
    admin_password: "",           // player admin is proxied to the agent, no local creds
    rest_api_enabled: 1,
    status: "stopped",
    autostart: 0,
    crash_guard: 0,
    build_id: null,
    extra_args: "",
    created_at: now,
  };
  dbm.insertWorld(row);
  const world = dbm.updateWorld(row.world_id, {
    remote: 1,
    agent_url,
    agent_token,
    agent_world_id,
  });
  dbm.logEvent(world.world_id, "settings", `Connected to agent world ${display_name}`);
  return NextResponse.json({ ok: true, world });
}
