import { NextResponse } from "next/server";
const rest = require("@/lib/restclient");

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Probe a remote server's REST API without persisting anything. Builds a transient
// world object from the submitted connection details and calls /info + /players so
// the "Connect to remote server" form can confirm reachability and credentials.
export async function POST(req) {
  const body = (await req.json()) || {};
  const world = {
    remote: 1,
    admin_password: (body.admin_password || "").trim(),
    rest_api_host: (body.rest_api_host || "").trim() || "127.0.0.1",
    rest_api_port: Number(body.rest_api_port) || 0,
    rest_api_tls: body.rest_api_tls ? 1 : 0,
    rest_api_base: (body.rest_api_base || "").trim() || null,
    rest_api_enabled: 1,
  };
  try {
    const [info, players] = await Promise.all([
      rest.info(world),
      rest.players(world).catch(() => null),
    ]);
    return NextResponse.json({
      ok: true,
      info,
      players: players?.players?.length ?? null,
    });
  } catch (e) {
    // Surface a friendlier hint for the common auth failure.
    const msg = /REST 401/.test(e.message)
      ? "Connected, but the admin password was rejected (401). Check the password."
      : e.message;
    return NextResponse.json({ ok: false, error: msg }, { status: 200 });
  }
}
