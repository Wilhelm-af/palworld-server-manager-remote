"use client";
import { useEffect, useRef, useState } from "react";
import { api, Icon, toast } from "@/components/ui";

export default function CreateWorldModal({ onClose, onDone }) {
  const [mode, setMode] = useState("choose"); // choose | new | existing
  return (
    <Overlay onClose={onClose}>
      <div className="panel" style={{ width: 640, maxWidth: "94vw", maxHeight: "90vh", overflow: "auto", padding: "1.5rem" }}>
        {mode === "choose" && <ChooseMode onPick={setMode} onClose={onClose} />}
        {mode === "new" && <NewInstall onBack={() => setMode("choose")} onClose={onClose} onDone={onDone} />}
        {mode === "existing" && <ExistingInstall onBack={() => setMode("choose")} onClose={onClose} onDone={onDone} />}
        {mode === "remote" && <RemoteConnect onBack={() => setMode("choose")} onClose={onClose} onDone={onDone} />}
        {mode === "agent" && <AgentConnect onBack={() => setMode("choose")} onClose={onClose} onDone={onDone} />}
      </div>
    </Overlay>
  );
}

function ChooseMode({ onPick, onClose }) {
  return (
    <div>
      <Header title="Add a world" onClose={onClose} />
      <p className="subtle" style={{ fontWeight: 600, marginTop: 0, marginBottom: "1.2rem" }}>
        Install a fresh Palworld dedicated server, register one you already have on disk, or connect
        to a server running on another machine over its REST API.
      </p>
      <div style={{ display: "grid", gap: "0.7rem" }}>
        <ModeCard icon="download" title="Install new server"
          desc="Download the dedicated server with SteamCMD into a folder you choose."
          onClick={() => onPick("new")} />
        <ModeCard icon="folder" title="Use existing install"
          desc="Point to a PalServer folder you already downloaded. No re-download."
          onClick={() => onPick("existing")} />
        <ModeCard icon="globe" title="Connect to remote server"
          desc="Manage a server on another machine or VPS over the Palworld REST API — players, kick/ban, announce, save & shutdown."
          onClick={() => onPick("remote")} />
        <ModeCard icon="terminal" title="Connect via PSM agent"
          desc="Full control of a server on another machine running a PSM agent — start/stop, live console, backups and players."
          onClick={() => onPick("agent")} />
      </div>
    </div>
  );
}

function ModeCard({ icon, title, desc, onClick }) {
  return (
    <button onClick={onClick} className="panel-inset"
      style={{ textAlign: "left", padding: "1rem", display: "flex", gap: "0.9rem", alignItems: "center", cursor: "pointer", border: "1px solid var(--line)" }}
      onMouseEnter={(e) => (e.currentTarget.style.borderColor = "var(--accent)")}
      onMouseLeave={(e) => (e.currentTarget.style.borderColor = "var(--line)")}>
      <div style={{ width: 42, height: 42, borderRadius: 8, background: "var(--accent)", color: "#fff", display: "grid", placeItems: "center", flexShrink: 0 }}>
        <Icon name={icon} size={22} />
      </div>
      <div>
        <div className="heading" style={{ fontSize: "1rem" }}>{title}</div>
        <div className="subtle" style={{ fontSize: "0.82rem", fontWeight: 600 }}>{desc}</div>
      </div>
    </button>
  );
}

function usePorts() {
  const [ports, setPorts] = useState(null);
  useEffect(() => { api("/api/ports").then((r) => setPorts(r.ports)).catch(() => {}); }, []);
  return [ports, setPorts];
}

function PortGrid({ ports, setPorts }) {
  if (!ports) return null;
  return (
    <div className="panel-inset" style={{ padding: "0.8rem", display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: "0.6rem" }}>
      <PortField label="Game (UDP)" v={ports.game_port} onChange={(v) => setPorts({ ...ports, game_port: v, query_port: v + 1 })} />
      <PortField label="Query" v={ports.query_port} onChange={(v) => setPorts({ ...ports, query_port: v })} />
      <PortField label="REST (TCP)" v={ports.rest_api_port} onChange={(v) => setPorts({ ...ports, rest_api_port: v })} />
      <PortField label="RCON (legacy)" v={ports.rcon_port} onChange={(v) => setPorts({ ...ports, rcon_port: v })} />
    </div>
  );
}

/* ---------- Install new (SteamCMD) ---------- */
function NewInstall({ onBack, onClose, onDone }) {
  const [name, setName] = useState("My Palworld World");
  const [dir, setDir] = useState("");
  const [ports, setPorts] = usePorts();
  const [password, setPassword] = useState("");
  const [starting, setStarting] = useState(false);
  const isElectron = typeof window !== "undefined" && window.desktop?.isElectron;

  const pickDir = async () => {
    if (isElectron) { const p = await window.desktop.pickDirectory(); if (p) setDir(p); }
    else toast("Type the full server folder path (native picker is in the desktop app).");
  };

  // Start the install, then hand off to the global downloads tray so progress
  // is visible everywhere (and the modal is never a trap).
  const start = async () => {
    if (!dir.trim()) return toast("Choose an install folder first", "error");
    setStarting(true);
    try {
      await api("/api/provision", { method: "POST", body: { display_name: name, install_dir: dir.trim(), ports, admin_password: password || undefined } });
      try { window.__palJobsPing?.(); } catch {}
      toast("Install started — track progress in the downloads tray", "success");
      onDone();
    } catch (e) { toast(e.message, "error"); setStarting(false); }
  };

  return (
    <div>
      <Header title="Install new server" onClose={onClose} onBack={onBack} />
      <div style={{ display: "grid", gap: "0.9rem" }}>
        <Field label="World name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="Install folder" hint="SteamCMD installs the dedicated server (app 2394010) here. Each world needs its own folder.">
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <input className="input" value={dir} onChange={(e) => setDir(e.target.value)} placeholder={isElectron ? "Click Browse to choose a folder" : "e.g. C:\\PalworldServers\\world1"} />
            <button className="btn btn-ghost" onClick={pickDir}><Icon name="folder" /> Browse</button>
          </div>
        </Field>
        <PortGrid ports={ports} setPorts={setPorts} />
        <Field label="Admin password" hint="Leave blank to auto-generate. Used for REST API + RCON auth.">
          <input className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Actions>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" onClick={start} disabled={starting}><Icon name="download" /> {starting ? "Starting…" : "Install server"}</button>
        </Actions>
      </div>
    </div>
  );
}

/* ---------- Use existing install ---------- */
function ExistingInstall({ onBack, onClose, onDone }) {
  const [dir, setDir] = useState("");
  const [info, setInfo] = useState(null);
  const [checking, setChecking] = useState(false);
  const [name, setName] = useState("");
  const [ports, setPorts] = usePorts();
  const [keepPw, setKeepPw] = useState(true);
  const [saving, setSaving] = useState(false);
  const isElectron = typeof window !== "undefined" && window.desktop?.isElectron;

  const pick = async () => {
    if (isElectron) { const p = await window.desktop.pickDirectory(); if (p) { setDir(p); detect(p); } }
    else toast("Type the full server folder path (native picker is in the desktop app).");
  };

  const detect = async (p) => {
    const target = (p || dir).trim();
    if (!target) return toast("Enter a folder path first", "error");
    setChecking(true); setInfo(null);
    try {
      const { info } = await api(`/api/detect?path=${encodeURIComponent(target)}`);
      setInfo(info);
      if (info.valid) setName(info.serverName || "Existing World");
    } catch (e) { toast(e.message, "error"); }
    finally { setChecking(false); }
  };

  const adopt = async () => {
    setSaving(true);
    try {
      await api("/api/adopt", { method: "POST", body: { display_name: name, install_dir: info.installDir, ports, keepExistingPassword: keepPw } });
      toast("Existing server registered", "success");
      onDone();
    } catch (e) { toast(e.message, "error"); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <Header title="Use existing install" onClose={onClose} onBack={onBack} />
      <Field label="Server folder or PalServer path" hint="Point to the folder containing PalServer.exe (Windows) or PalServer.sh (Linux).">
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <input className="input" value={dir} onChange={(e) => setDir(e.target.value)}
            placeholder={isElectron ? "Click Browse to choose the folder" : "e.g. C:\\SteamLibrary\\steamapps\\common\\PalServer"}
            onKeyDown={(e) => e.key === "Enter" && detect()} />
          <button className="btn btn-ghost" onClick={pick}><Icon name="folder" /> Browse</button>
          <button className="btn btn-subtle" onClick={() => detect()} disabled={checking}>{checking ? "Checking…" : "Detect"}</button>
        </div>
      </Field>

      {info && !info.valid && (
        <div className="panel-inset" style={{ padding: "0.7rem 0.9rem", borderLeft: "3px solid var(--red)", marginBottom: "1rem", fontWeight: 600, fontSize: "0.86rem" }}>
          {info.reason}
        </div>
      )}

      {info && info.valid && (
        <div style={{ display: "grid", gap: "0.9rem" }}>
          <div className="panel-inset" style={{ padding: "0.8rem 0.9rem", borderLeft: "3px solid var(--green-bright)" }}>
            <div style={{ fontWeight: 700, fontSize: "0.88rem", marginBottom: 4 }}>✓ Palworld server detected</div>
            <div className="subtle" style={{ fontSize: "0.8rem", fontWeight: 600, display: "grid", gap: 2 }}>
              <span>Binary: {info.binaryOs === "win32" ? "PalServer.exe" : "PalServer.sh"}</span>
              <span>Build id: {info.buildId || "unknown (no Steam manifest)"}</span>
              <span>Existing save: {info.hasExistingSave ? "yes" : "none"}</span>
              {!info.matchesHostOs && <span style={{ color: "var(--yellow)" }}>⚠ This build targets a different OS than this machine.</span>}
            </div>
          </div>
          <Field label="World name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <PortGrid ports={ports} setPorts={setPorts} />
          <label style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 600, fontSize: "0.86rem", cursor: "pointer" }}>
            <input type="checkbox" checked={keepPw} onChange={(e) => setKeepPw(e.target.checked)} />
            Keep the server&apos;s existing admin password (from its settings file)
          </label>
          <Actions>
            <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
            <button className="btn btn-primary" onClick={adopt} disabled={saving}><Icon name="plus" /> {saving ? "Adding…" : "Add this server"}</button>
          </Actions>
        </div>
      )}
    </div>
  );
}

/* ---------- Connect to remote server (REST-managed) ---------- */
function RemoteConnect({ onBack, onClose, onDone }) {
  const [name, setName] = useState("Remote World");
  const [conn, setConn] = useState("hostport"); // hostport | url
  const [host, setHost] = useState("");
  const [port, setPort] = useState(8212);
  const [tls, setTls] = useState(false);
  const [baseUrl, setBaseUrl] = useState("");
  const [gamePort, setGamePort] = useState(8211);
  const [password, setPassword] = useState("");
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState(null); // { ok, ... }
  const [saving, setSaving] = useState(false);

  function payload() {
    if (conn === "url") {
      return { display_name: name, rest_api_base: baseUrl.trim(), admin_password: password, game_port: gamePort || 0 };
    }
    return { display_name: name, rest_api_host: host.trim(), rest_api_port: port, rest_api_tls: tls, admin_password: password, game_port: gamePort || 0 };
  }

  const runTest = async () => {
    setTesting(true); setTest(null);
    try {
      const r = await api("/api/worlds/remote/test", { method: "POST", body: payload() });
      setTest(r);
      if (!r.ok) toast(r.error || "Could not reach the server", "error");
    } catch (e) { setTest({ ok: false, error: e.message }); toast(e.message, "error"); }
    finally { setTesting(false); }
  };

  const add = async () => {
    setSaving(true);
    try {
      await api("/api/worlds/remote", { method: "POST", body: payload() });
      toast("Remote server connected", "success");
      onDone();
    } catch (e) { toast(e.message, "error"); }
    finally { setSaving(false); }
  };

  return (
    <div>
      <Header title="Connect to remote server" onClose={onClose} onBack={onBack} />
      <p className="subtle" style={{ fontWeight: 600, marginTop: 0, marginBottom: "1rem", fontSize: "0.84rem" }}>
        The manager talks to a server on another machine over Palworld&apos;s official REST API. You get
        live status, players, kick/ban, announce, save and remote shutdown. Starting, console logs,
        backups and mods aren&apos;t available remotely — those need access to the server&apos;s own machine.
      </p>
      <div style={{ display: "grid", gap: "0.9rem" }}>
        <Field label="World name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>

        <div>
          <label className="label">Connection</label>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button className={`btn ${conn === "hostport" ? "btn-primary" : "btn-ghost"}`} onClick={() => setConn("hostport")}>Host &amp; port</button>
            <button className={`btn ${conn === "url" ? "btn-primary" : "btn-ghost"}`} onClick={() => setConn("url")}>Full URL (tunnel/proxy)</button>
          </div>
        </div>

        {conn === "hostport" ? (
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "0.6rem" }}>
            <Field label="Host / IP" hint="The REST API port must be reachable from this machine (LAN or port-forward).">
              <input className="input" value={host} onChange={(e) => setHost(e.target.value)} placeholder="e.g. 203.0.113.10 or pal.example.com" />
            </Field>
            <Field label="REST API port">
              <input className="input" type="number" value={port} onChange={(e) => setPort(parseInt(e.target.value || "0", 10))} />
            </Field>
            <label style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 600, fontSize: "0.86rem", cursor: "pointer" }}>
              <input type="checkbox" checked={tls} onChange={(e) => setTls(e.target.checked)} />
              Use HTTPS (only if the port is served over TLS)
            </label>
          </div>
        ) : (
          <Field label="Base URL" hint="Full URL where the REST API is reachable, e.g. through a tunnel or reverse proxy. The manager appends /v1/api/… itself.">
            <input className="input" value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://pal.example.com" />
          </Field>
        )}

        <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "0.6rem" }}>
          <Field label="Admin password" hint="The server's AdminPassword — used for REST Basic auth.">
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </Field>
          <Field label="Game port" hint="For the players' Connect box. Optional.">
            <input className="input" type="number" value={gamePort} onChange={(e) => setGamePort(parseInt(e.target.value || "0", 10))} />
          </Field>
        </div>

        {test && test.ok && (
          <div className="panel-inset" style={{ padding: "0.8rem 0.9rem", borderLeft: "3px solid var(--green-bright)" }}>
            <div style={{ fontWeight: 700, fontSize: "0.88rem", marginBottom: 4 }}>✓ Connected to the server</div>
            <div className="subtle" style={{ fontSize: "0.8rem", fontWeight: 600, display: "grid", gap: 2 }}>
              <span>Name: {test.info?.servername || "—"}</span>
              <span>Version: {test.info?.version || "—"}</span>
              {test.players != null && <span>Players online: {test.players}</span>}
            </div>
          </div>
        )}
        {test && !test.ok && (
          <div className="panel-inset" style={{ padding: "0.7rem 0.9rem", borderLeft: "3px solid var(--red)", fontWeight: 600, fontSize: "0.86rem" }}>
            {test.error}
          </div>
        )}

        <Actions>
          <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
          <button className="btn btn-subtle" onClick={runTest} disabled={testing || !password}>{testing ? "Testing…" : "Test connection"}</button>
          <button className="btn btn-primary" onClick={add} disabled={saving || !password}><Icon name="plus" /> {saving ? "Adding…" : "Add server"}</button>
        </Actions>
      </div>
    </div>
  );
}

/* ---------- Connect via PSM agent (full remote control) ---------- */
function AgentConnect({ onBack, onClose, onDone }) {
  const [url, setUrl] = useState("");
  const [token, setToken] = useState("");
  const [loading, setLoading] = useState(false);
  const [worlds, setWorlds] = useState(null); // null = not fetched yet
  const [attaching, setAttaching] = useState(null);

  const connect = async () => {
    setLoading(true); setWorlds(null);
    try {
      const r = await api("/api/agent/worlds", { method: "POST", body: { agent_url: url.trim(), agent_token: token.trim() } });
      if (!r.ok) { toast(r.error || "Couldn't reach the agent", "error"); setWorlds(null); }
      else setWorlds(r.worlds || []);
    } catch (e) { toast(e.message, "error"); }
    finally { setLoading(false); }
  };

  const attach = async (w) => {
    setAttaching(w.world_id);
    try {
      await api("/api/agent/attach", { method: "POST", body: { agent_url: url.trim(), agent_token: token.trim(), agent_world_id: w.world_id, display_name: w.display_name } });
      toast(`Connected to ${w.display_name}`, "success");
      onDone();
    } catch (e) { toast(e.message, "error"); setAttaching(null); }
  };

  return (
    <div>
      <Header title="Connect via PSM agent" onClose={onClose} onBack={onBack} />
      <p className="subtle" style={{ fontWeight: 600, marginTop: 0, marginBottom: "1rem", fontSize: "0.84rem" }}>
        Run the <b>PSM agent</b> on the machine that hosts your servers (<code>npm run agent</code>),
        then paste its address and access token here to manage its worlds with full control —
        start/stop, live console, backups and players.
      </p>
      <div style={{ display: "grid", gap: "0.9rem" }}>
        <Field label="Agent URL" hint="Where the agent is reachable from this machine (LAN, VPN, or an HTTPS proxy).">
          <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="http://192.168.1.50:4317" />
        </Field>
        <Field label="Access token" hint="Printed by the agent on startup (and saved to its agent-token.txt).">
          <input className="input" type="password" value={token} onChange={(e) => setToken(e.target.value)} />
        </Field>
        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button className="btn btn-subtle" onClick={connect} disabled={loading || !url.trim()}>{loading ? "Connecting…" : "Connect"}</button>
        </div>

        {worlds && worlds.length === 0 && (
          <div className="panel-inset" style={{ padding: "0.8rem 0.9rem", fontWeight: 600, fontSize: "0.86rem" }}>
            The agent is reachable but has no worlds yet. Create one on the agent machine first.
          </div>
        )}
        {worlds && worlds.length > 0 && (
          <div>
            <label className="label">Worlds on this agent</label>
            <div style={{ display: "grid", gap: "0.5rem" }}>
              {worlds.map((w) => (
                <div key={w.world_id} className="panel-inset" style={{ display: "flex", alignItems: "center", gap: "0.8rem", padding: "0.7rem 0.9rem" }}>
                  <span className={`statdot bg-${w.running ? "running" : "stopped"}`} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700 }}>{w.display_name}</div>
                    <div className="subtle" style={{ fontSize: "0.74rem", fontWeight: 600 }}>{w.running ? "Running" : "Stopped"} · game port {w.game_port}</div>
                  </div>
                  {w.already_attached
                    ? <span className="chip" style={{ background: "var(--card-2)", border: "1px solid var(--line)" }}>Connected</span>
                    : <button className="btn btn-primary" style={{ padding: "0.35rem 0.8rem" }} disabled={attaching === w.world_id} onClick={() => attach(w)}>{attaching === w.world_id ? "Adding…" : "Add"}</button>}
                </div>
              ))}
            </div>
          </div>
        )}

        <Actions>
          <button className="btn btn-ghost" onClick={onClose}>Close</button>
        </Actions>
      </div>
    </div>
  );
}

/* ---------- small shared bits ---------- */
function Header({ title, onClose, onBack }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "0.7rem", marginBottom: "1.1rem" }}>
      {onBack && <button className="btn btn-subtle" style={{ padding: "0.4rem 0.6rem" }} onClick={onBack}><Icon name="back" size={16} /></button>}
      <h2 className="heading" style={{ fontSize: "1.25rem", margin: 0, flex: 1 }}>{title}</h2>
    </div>
  );
}
function Field({ label, hint, children }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {hint && <p className="subtle" style={{ fontSize: "0.74rem", fontWeight: 600, marginTop: 4, marginBottom: 0 }}>{hint}</p>}
    </div>
  );
}
function Actions({ children }) {
  return <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem", marginTop: "0.4rem" }}>{children}</div>;
}
function PortField({ label, v, onChange }) {
  return (
    <div>
      <label className="label" style={{ fontSize: "0.62rem" }}>{label}</label>
      <input className="input" type="number" value={v} onChange={(e) => onChange(parseInt(e.target.value || "0", 10))} style={{ padding: "0.35rem 0.5rem" }} />
    </div>
  );
}
export function Overlay({ children, onClose }) {
  // Only treat it as a backdrop "click" (to close) when the press *started* on the
  // backdrop itself. Otherwise a text-selection drag that begins inside the modal and
  // releases outside it would close the modal — see the mousedown target guard below.
  const downOnBackdrop = useRef(false);
  return (
    <div
      onMouseDown={(e) => { downOnBackdrop.current = e.target === e.currentTarget; }}
      onClick={(e) => { if (onClose && e.target === e.currentTarget && downOnBackdrop.current) onClose(); }}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.6)", display: "grid", placeItems: "center", zIndex: 40, padding: "1rem" }}>
      <div>{children}</div>
    </div>
  );
}
