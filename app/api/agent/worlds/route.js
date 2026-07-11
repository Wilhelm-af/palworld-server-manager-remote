import { NextResponse } from "next/server";
const agent = require("@/lib/agentclient");
const dbm = require("@/lib/db");

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// List the worlds a PSM agent manages, so the "Connect via PSM agent" picker can
// show them. Validates the URL points at an agent and that the token is accepted.
export async function POST(req) {
  const body = (await req.json()) || {};
  const agent_url = (body.agent_url || "").trim().replace(/\/+$/, "");
  const agent_token = (body.agent_token || "").trim();
  if (!agent_url) return NextResponse.json({ ok: false, error: "Agent URL is required." }, { status: 400 });

  // Confirm it's actually an agent (credential-free) for a clearer error.
  try {
    const p = await agent.ping(agent_url);
    if (!(p.json && p.json.agent)) {
      return NextResponse.json({ ok: false, error: "That URL doesn't look like a PSM agent." }, { status: 200 });
    }
  } catch (e) {
    return NextResponse.json({ ok: false, error: `Couldn't reach the agent: ${e.message}` }, { status: 200 });
  }

  let res;
  try {
    res = await agent.listWorlds(agent_url, agent_token);
  } catch (e) {
    return NextResponse.json({ ok: false, error: `Couldn't reach the agent: ${e.message}` }, { status: 200 });
  }
  if (res.status === 401) {
    return NextResponse.json({ ok: false, error: "The agent rejected the token (401)." }, { status: 200 });
  }
  if (res.status < 200 || res.status >= 300 || !res.json) {
    return NextResponse.json({ ok: false, error: `Agent returned ${res.status}.` }, { status: 200 });
  }

  // Which of the agent's worlds are already attached here, so the UI can mark them.
  const attached = new Set(
    dbm.listWorlds().filter((w) => w.agent_url === agent_url).map((w) => w.agent_world_id)
  );
  const worlds = (res.json.worlds || []).map((w) => ({
    world_id: w.world_id,
    display_name: w.display_name,
    running: !!w.running,
    game_port: w.game_port,
    rest_api_port: w.rest_api_port,
    already_attached: attached.has(w.world_id),
  }));
  return NextResponse.json({ ok: true, version: null, worlds, agent: { agent_url } });
}
