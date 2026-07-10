// lib/restclient.js  (spec §14 official REST API surface)
// HTTP Basic Auth as admin / world's AdminPassword. For local worlds this targets
// 127.0.0.1:<rest_api_port>; for remote (REST-managed) worlds it targets the
// world's configured host/port/TLS — or a full base URL when the server is reached
// through a tunnel or reverse proxy.
const http = require("http");
const https = require("https");

// Resolve where this world's REST API lives. Returns the transport module plus the
// pieces of the request. Precedence: explicit base URL > remote host+port+tls >
// local 127.0.0.1.
function endpoint(world) {
  const base = (world.rest_api_base || "").trim();
  if (base) {
    let u = null;
    try { u = new URL(base); } catch {}
    if (u) {
      const tls = u.protocol === "https:";
      // Strip trailing slashes so we can append /v1/api/... cleanly.
      const prefix = u.pathname.replace(/\/+$/, "");
      return { transport: tls ? https : http, host: u.hostname, port: u.port ? Number(u.port) : (tls ? 443 : 80), prefix };
    }
  }
  const remote = !!world.remote;
  const tls = remote && !!world.rest_api_tls;
  return {
    transport: tls ? https : http,
    host: remote ? (world.rest_api_host || "127.0.0.1") : "127.0.0.1",
    port: world.rest_api_port,
    prefix: "",
  };
}

function req(world, method, apiPath, body) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const auth = Buffer.from(`admin:${world.admin_password || ""}`).toString("base64");
    const ep = endpoint(world);
    // Remote calls traverse the network (and possibly a tunnel), so allow more time
    // than a same-machine loopback call.
    const isRemote = !!world.remote || !!(world.rest_api_base || "").trim();
    const options = {
      host: ep.host,
      port: ep.port,
      path: `${ep.prefix}/v1/api/${apiPath}`,
      method,
      timeout: isRemote ? 8000 : 4000,
      headers: {
        Authorization: `Basic ${auth}`,
        Accept: "application/json",
        ...(payload ? { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) } : {}),
      },
    };
    const r = ep.transport.request(options, (res) => {
      let data = "";
      res.on("data", (c) => (data += c));
      res.on("end", () => {
        if (res.statusCode >= 200 && res.statusCode < 300) {
          try { resolve(data ? JSON.parse(data) : {}); }
          catch { resolve({ raw: data }); }
        } else {
          reject(new Error(`REST ${res.statusCode}: ${data || res.statusMessage}`));
        }
      });
    });
    r.on("timeout", () => { r.destroy(new Error("REST timeout")); });
    r.on("error", reject);
    if (payload) r.write(payload);
    r.end();
  });
}

const rest = {
  info: (w) => req(w, "GET", "info"),
  players: (w) => req(w, "GET", "players"),
  settings: (w) => req(w, "GET", "settings"),
  metrics: (w) => req(w, "GET", "metrics"),
  announce: (w, message) => req(w, "POST", "announce", { message }),
  kick: (w, userid, message = "You have been kicked.") => req(w, "POST", "kick", { userid, message }),
  ban: (w, userid, message = "You have been banned.") => req(w, "POST", "ban", { userid, message }),
  unban: (w, userid) => req(w, "POST", "unban", { userid }),
  save: (w) => req(w, "POST", "save"),
  shutdown: (w, waittime = 30, message = "Server is shutting down.") =>
    req(w, "POST", "shutdown", { waittime, message }),
  stop: (w) => req(w, "POST", "stop"),
  // Liveness: does the REST API answer?
  async healthy(w) {
    try { await req(w, "GET", "info"); return true; } catch { return false; }
  },
};

module.exports = rest;
