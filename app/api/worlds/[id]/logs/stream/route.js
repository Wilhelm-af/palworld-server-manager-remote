const sup = require("@/lib/supervisor");
const dbm = require("@/lib/db");
const agent = require("@/lib/agentclient");

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const SSE_HEADERS = {
  "Content-Type": "text/event-stream",
  "Cache-Control": "no-cache, no-transform",
  Connection: "keep-alive",
};

export async function GET(_req, { params }) {
  const worldId = params.id;
  const encoder = new TextEncoder();

  // Agent-backed: pipe the agent's SSE log stream straight through to the client.
  const w = dbm.getWorld(worldId);
  if (w && agent.isAgentBacked(w)) {
    let upstream;
    try {
      upstream = await agent.worldStream(w, "/logs/stream");
    } catch (e) {
      const msg = `data: ${JSON.stringify(`[agent unreachable: ${e.message}]`)}\n\n`;
      return new Response(msg, { headers: SSE_HEADERS });
    }
    const stream = new ReadableStream({
      start(controller) {
        upstream.on("data", (chunk) => { try { controller.enqueue(chunk); } catch {} });
        upstream.on("end", () => { try { controller.close(); } catch {} });
        upstream.on("error", () => { try { controller.close(); } catch {} });
      },
      cancel() { try { upstream.destroy(); } catch {} },
    });
    return new Response(stream, { headers: SSE_HEADERS });
  }
  let unsub = null;
  const stream = new ReadableStream({
    start(controller) {
      // send backlog first
      for (const line of sup.getLogs(worldId).slice(-100)) {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(line)}\n\n`));
      }
      unsub = sup.subscribe(worldId, (line) => {
        try { controller.enqueue(encoder.encode(`data: ${JSON.stringify(line)}\n\n`)); } catch {}
      });
    },
    cancel() { if (unsub) unsub(); },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
    },
  });
}
