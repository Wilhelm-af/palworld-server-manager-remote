import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Credential-free liveness probe used by the "Connect via PSM agent" form to check
// that a URL points at a real agent before asking for a token. Reveals nothing
// beyond "yes, a PSM agent lives here" and its version.
export async function GET() {
  return NextResponse.json({
    ok: true,
    agent: true,
    version: process.env.PALWORLD_APP_VERSION || "dev",
  });
}
