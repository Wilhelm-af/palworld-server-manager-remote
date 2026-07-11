// middleware.js
// Agent-mode authentication. The desktop app runs this same server bound to
// 127.0.0.1 with no token, so the API stays open locally (unchanged behaviour).
// When the server is started as a PSM Agent (PSM_AGENT_TOKEN set) it is reachable
// over the network, so every /api/* call must carry `Authorization: Bearer <token>`.
// The only exception is /api/agent/ping, a credential-free liveness probe.

const PUBLIC_PATHS = new Set(["/api/agent/ping"]);

// Constant-time-ish string compare so a wrong token can't be guessed by timing.
function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function middleware(request) {
  // Read at request time so a self-hosted `next start` picks up the runtime value.
  const token = process.env.PSM_AGENT_TOKEN;
  // No token configured → desktop mode → don't guard anything.
  if (!token) return;

  const { pathname } = request.nextUrl;
  if (!pathname.startsWith("/api/")) return;
  if (PUBLIC_PATHS.has(pathname)) return;

  const header = request.headers.get("authorization") || "";
  const presented = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (safeEqual(presented, token)) return;

  return new Response(JSON.stringify({ ok: false, error: "Unauthorized (agent token required)" }), {
    status: 401,
    headers: { "Content-Type": "application/json", "WWW-Authenticate": "Bearer" },
  });
}

export const config = {
  matcher: ["/api/:path*"],
};
