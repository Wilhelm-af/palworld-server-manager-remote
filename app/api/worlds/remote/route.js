import { NextResponse } from "next/server";
const crypto = require("crypto");
const dbm = require("@/lib/db");

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Register a remote (REST-managed) world: a Palworld server running on another
// machine that this manager administers purely over the official REST API. It owns
// no local files or process, so lifecycle/log/backup features are gated off in the UI.
export async function POST(req) {
  const body = (await req.json()) || {};
  const display_name = (body.display_name || "").trim() || "Remote World";
  const admin_password = (body.admin_password || "").trim();
  const base = (body.rest_api_base || "").trim();
  const host = (body.rest_api_host || "").trim();
  const port = Number(body.rest_api_port) || 0;
  const tls = body.rest_api_tls ? 1 : 0;
  const game_port = Number(body.game_port) || 0;

  if (!admin_password) {
    return NextResponse.json({ ok: false, error: "The server's admin password is required for REST authentication." }, { status: 400 });
  }
  if (base) {
    try { new URL(base); } catch {
      return NextResponse.json({ ok: false, error: "Base URL is not a valid URL (e.g. https://pal.example.com)." }, { status: 400 });
    }
  } else if (!host || !port) {
    return NextResponse.json({ ok: false, error: "Provide a host and REST API port, or a full base URL." }, { status: 400 });
  }

  const now = Date.now();
  const row = {
    world_id: crypto.randomUUID(),
    display_name,
    install_dir: "",              // remote: no local install
    game_port,
    query_port: 0,
    rest_api_port: port,
    rcon_port: 0,
    admin_password,
    rest_api_enabled: 1,
    status: "stopped",
    autostart: 0,
    crash_guard: 0,               // nothing local to guard
    build_id: null,
    extra_args: "",
    created_at: now,
  };
  dbm.insertWorld(row);
  // Flip on the remote flag + connection details (defaulted columns not set by insert).
  const world = dbm.updateWorld(row.world_id, {
    remote: 1,
    rest_api_host: host || "127.0.0.1",
    rest_api_tls: tls,
    rest_api_base: base || null,
  });
  dbm.logEvent(world.world_id, "settings", `Registered remote server ${display_name}`);
  return NextResponse.json({ ok: true, world });
}
