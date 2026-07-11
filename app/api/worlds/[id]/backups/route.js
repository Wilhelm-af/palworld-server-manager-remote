import { NextResponse } from "next/server";
const dbm = require("@/lib/db");
const { createBackup } = require("@/lib/backups");
const agent = require("@/lib/agentclient");

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(_req, { params }) {
  const w = dbm.getWorld(params.id);
  if (w && agent.isAgentBacked(w)) {
    try {
      const res = await agent.worldRequest(w, "GET", "/backups");
      return NextResponse.json(res.json || { ok: false, backups: [] }, { status: res.status });
    } catch (e) {
      return NextResponse.json({ ok: false, error: e.message, backups: [] }, { status: 502 });
    }
  }
  return NextResponse.json({ ok: true, backups: dbm.listBackups(params.id) });
}

export async function POST(_req, { params }) {
  const w = dbm.getWorld(params.id);
  if (w && agent.isAgentBacked(w)) {
    try {
      // Zipping a large save can take a while.
      const res = await agent.worldRequest(w, "POST", "/backups", null, { timeout: 180000 });
      return NextResponse.json(res.json || { ok: res.status < 300 }, { status: res.status });
    } catch (e) {
      return NextResponse.json({ ok: false, error: `Agent unreachable: ${e.message}` }, { status: 502 });
    }
  }
  try {
    const r = await createBackup(params.id, "manual");
    return NextResponse.json({ ok: true, backup: r });
  } catch (e) {
    return NextResponse.json({ ok: false, error: e.message }, { status: 500 });
  }
}
