import { NextResponse } from "next/server";
const sup = require("@/lib/supervisor");
const dbm = require("@/lib/db");
const agent = require("@/lib/agentclient");
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function GET(_req, { params }) {
  const w = dbm.getWorld(params.id);
  if (w && agent.isAgentBacked(w)) {
    try {
      const res = await agent.worldRequest(w, "GET", "/logs");
      return NextResponse.json(res.json || { ok: false, lines: [] }, { status: res.status });
    } catch (e) {
      return NextResponse.json({ ok: false, error: e.message, lines: [] }, { status: 502 });
    }
  }
  return NextResponse.json({ ok: true, lines: sup.getLogs(params.id) });
}
