import { NextResponse } from "next/server";
const dbm = require("@/lib/db");
const rest = require("@/lib/restclient");
const sup = require("@/lib/supervisor");
const steam = require("@/lib/steamcmd");
const agent = require("@/lib/agentclient");
const { boot } = require("@/lib/bootstrap");

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Back-fill a missing build id from the on-disk Steam manifest so worlds that
// were adopted (or missed capture at install time) still show their build.
function ensureBuildId(w) {
  if (w.remote || w.build_id) return w; // remote worlds have no local install/manifest
  try {
    const bid = steam.readInstalledBuildId(w.install_dir);
    if (bid) {
      dbm.updateWorld(w.world_id, { build_id: bid });
      return { ...w, build_id: bid };
    }
  } catch {}
  return w;
}

// One status snapshot per distinct agent: call its /api/worlds once and index by
// the agent's world id, so N agent-backed worlds don't each hit the network.
async function agentSnapshots(worlds) {
  const byAgent = new Map(); // `${url}\n${token}` -> { url, token }
  for (const w of worlds) {
    if (agent.isAgentBacked(w)) byAgent.set(`${w.agent_url}\n${w.agent_token || ""}`, { url: w.agent_url, token: w.agent_token });
  }
  const snap = new Map(); // `${url}\n${agent_world_id}` -> summary
  await Promise.all([...byAgent.values()].map(async ({ url, token }) => {
    try {
      const res = await agent.listWorlds(url, token, { timeout: 8000 });
      for (const aw of res.json?.worlds || []) snap.set(`${url}\n${aw.world_id}`, aw);
    } catch {}
  }));
  return snap;
}

export async function GET() {
  boot();
  const worlds = dbm.listWorlds().map(ensureBuildId);
  const aSnap = await agentSnapshots(worlds);
  const enriched = await Promise.all(
    worlds.map(async (w) => {
      // Agent-backed: take running/live from the agent's own status snapshot.
      if (agent.isAgentBacked(w)) {
        const aw = aSnap.get(`${w.agent_url}\n${w.agent_world_id}`);
        const running = !!aw?.running;
        return { ...w, running, status: running ? "running" : "stopped", apiUp: running, live: aw?.live || null, updateAvailable: !!aw?.updateAvailable };
      }
      // Remote worlds are "running" when their REST API answers; local worlds when
      // we own a live process.
      let running = w.remote ? false : (sup.isRunning(w.world_id) || sup.pidAlive(w.process_id));
      let live = null, apiUp = false;
      if ((running || w.remote) && w.rest_api_enabled) {
        try {
          const [metrics, players] = await Promise.all([
            rest.metrics(w).catch(() => null),
            rest.players(w).catch(() => null),
          ]);
          apiUp = !!(metrics || players);
          if (w.remote) running = apiUp;
          live = {
            uptime: metrics?.uptime ?? null,
            fps: metrics?.serverfps ?? metrics?.fps ?? null,
            days: metrics?.days ?? null,
            currentPlayers: players?.players?.length ?? metrics?.currentplayernum ?? 0,
            maxPlayers: metrics?.maxplayernum ?? null,
          };
        } catch {}
      }
      const updateAvailable = !!(w.build_id && w.latest_known_build_id && w.build_id !== w.latest_known_build_id);
      const status = w.remote ? (running ? "running" : "stopped") : w.status;
      return { ...w, running, status, apiUp, live, updateAvailable };
    })
  );
  return NextResponse.json({ ok: true, worlds: enriched });
}
