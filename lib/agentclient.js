// lib/agentclient.js
// Talks to a PSM Agent (a headless manager running on the server's own machine).
// Used to proxy machine-level operations for agent-backed remote worlds:
// start/stop, console logs, backups, players — things the Palworld REST API alone
// can't do from another host.
const http = require("http");
const https = require("https");

// Perform a request against an agent. Returns { status, json, text } for buffered
// calls. Never throws on non-2xx — the caller inspects status — but rejects on a
// transport/timeout error so routes can surface "agent unreachable".
function agentRequest(agentUrl, token, method, apiPath, body, { timeout = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(agentUrl); } catch { return reject(new Error("Invalid agent URL")); }
    const transport = u.protocol === "https:" ? https : http;
    const payload = body != null ? JSON.stringify(body) : null;
    const prefix = u.pathname.replace(/\/+$/, "");
    const options = {
      host: u.hostname,
      port: u.port ? Number(u.port) : (u.protocol === "https:" ? 443 : 80),
      path: `${prefix}${apiPath}`,
      method,
      timeout,
      headers: {
        Accept: "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
      },
    };
    const r = transport.request(options, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        let json = null;
        try { json = data ? JSON.parse(data) : null; } catch {}
        resolve({ status: res.statusCode, json, text: data });
      });
    });
    r.on("timeout", () => r.destroy(new Error("Agent request timed out")));
    r.on("error", reject);
    if (payload) r.write(payload);
    r.end();
  });
}

// Open a streaming (SSE) request to an agent and hand back the raw Node response so
// a route can pipe it straight through. Rejects on connect error.
function agentStream(agentUrl, token, apiPath, { timeout = 0 } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try { u = new URL(agentUrl); } catch { return reject(new Error("Invalid agent URL")); }
    const transport = u.protocol === "https:" ? https : http;
    const prefix = u.pathname.replace(/\/+$/, "");
    const req = transport.request({
      host: u.hostname,
      port: u.port ? Number(u.port) : (u.protocol === "https:" ? 443 : 80),
      path: `${prefix}${apiPath}`,
      method: "GET",
      timeout,
      headers: { Accept: "text/event-stream", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    }, (res) => resolve(res));
    req.on("error", reject);
    req.end();
  });
}

// ---- convenience wrappers keyed off a world row ----

// Call the agent world this PSM world maps to, at <world subpath> (e.g. "/action").
function worldRequest(world, method, subpath = "", body, opts) {
  return agentRequest(world.agent_url, world.agent_token, method, `/api/worlds/${world.agent_world_id}${subpath}`, body, opts);
}
function worldStream(world, subpath, opts) {
  return agentStream(world.agent_url, world.agent_token, `/api/worlds/${world.agent_world_id}${subpath}`, opts);
}

// List every world an agent manages (for the attach picker).
function listWorlds(agentUrl, token, opts) {
  return agentRequest(agentUrl, token, "GET", "/api/worlds", null, opts);
}
// Credential-free liveness probe.
function ping(agentUrl, opts) {
  return agentRequest(agentUrl, null, "GET", "/api/agent/ping", null, { timeout: 8000, ...(opts || {}) });
}

function isAgentBacked(world) {
  return !!(world && world.agent_url && world.agent_world_id);
}

module.exports = { agentRequest, agentStream, worldRequest, worldStream, listWorlds, ping, isAgentBacked };
