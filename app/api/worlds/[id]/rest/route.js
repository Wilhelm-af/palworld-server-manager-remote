import { NextResponse } from "next/server";
const rest = require("@/lib/restclient");
const dbm = require("@/lib/db");
const agent = require("@/lib/agentclient");

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req, { params }) {
  const w = dbm.getWorld(params.id);
  if (!w) return NextResponse.json({ ok: false, error: "not found" }, { status: 404 });
  const payload = await req.json();
  // Agent-backed: the agent holds the REST credentials and talks to the server on
  // its own loopback — forward the command verbatim.
  if (agent.isAgentBacked(w)) {
    try {
      const res = await agent.worldRequest(w, "POST", "/rest", payload);
      if (res.status === 401) return NextResponse.json({ ok: false, error: "The agent rejected the token (401)." }, { status: 502 });
      return NextResponse.json(res.json || { ok: res.status < 300 }, { status: res.status });
    } catch (e) {
      return NextResponse.json({ ok: false, error: `Agent unreachable: ${e.message}` }, { status: 502 });
    }
  }
  const { command, message, userid, waittime } = payload;
  try {
    let out;
    switch (command) {
      case "announce": out = await rest.announce(w, message); break;
      case "kick": out = await rest.kick(w, userid, message); break;
      case "ban": out = await rest.ban(w, userid, message); break;
      case "unban": out = await rest.unban(w, userid); break;
      case "save": out = await rest.save(w); break;
      case "shutdown": out = await rest.shutdown(w, waittime ?? 30, message); break;
      default: return NextResponse.json({ ok: false, error: "unknown command" }, { status: 400 });
    }
    dbm.logEvent(w.world_id, "admin", `REST ${command}${userid ? " " + userid : ""}`);
    return NextResponse.json({ ok: true, result: out });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
