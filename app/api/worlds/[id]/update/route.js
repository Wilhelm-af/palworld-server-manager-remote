import { NextResponse } from "next/server";
const { startUpdateJob } = require("@/lib/scheduler");
const dbm = require("@/lib/db");
const agent = require("@/lib/agentclient");
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export async function POST(_req, { params }) {
  const w = dbm.getWorld(params.id);
  // Agent-backed: the install lives on the agent — run the update there.
  if (w && agent.isAgentBacked(w)) {
    try {
      const res = await agent.worldRequest(w, "POST", "/update");
      if (res.status === 401) return NextResponse.json({ ok: false, error: "The agent rejected the token (401)." }, { status: 502 });
      return NextResponse.json(res.json || { ok: res.status < 300 }, { status: res.status });
    } catch (e) {
      return NextResponse.json({ ok: false, error: `Agent unreachable: ${e.message}` }, { status: 502 });
    }
  }
  const jobId = startUpdateJob(params.id);
  if (!jobId) return NextResponse.json({ ok: false, error: "World not found" }, { status: 404 });
  return NextResponse.json({ ok: true, jobId });
}
