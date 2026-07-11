import { NextResponse } from "next/server";
const { restoreBackup } = require("@/lib/backups");
const dbm = require("@/lib/db");
const agent = require("@/lib/agentclient");

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req, { params }) {
  const body = await req.json();
  const { backupId } = body;
  const w = dbm.getWorld(params.id);
  if (w && agent.isAgentBacked(w)) {
    try {
      const res = await agent.worldRequest(w, "POST", "/backups/restore", { backupId }, { timeout: 180000 });
      if (res.status === 401) return NextResponse.json({ ok: false, error: "The agent rejected the token (401)." }, { status: 502 });
      return NextResponse.json(res.json || { ok: res.status < 300 }, { status: res.status });
    } catch (e) {
      return NextResponse.json({ ok: false, error: `Agent unreachable: ${e.message}` }, { status: 502 });
    }
  }
  try {
    const r = await restoreBackup(params.id, backupId);
    return NextResponse.json({ ok: true, result: r });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
