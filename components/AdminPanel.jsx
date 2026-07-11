"use client";
import { useState } from "react";
import { api, Icon, toast } from "@/components/ui";

export default function AdminPanel({ world, running, onChange }) {
  const [announce, setAnnounce] = useState("");
  const [name, setName] = useState(world.display_name);
  const [password, setPassword] = useState(world.admin_password);
  const [extraArgs, setExtraArgs] = useState(world.extra_args || "");
  const [autostart, setAutostart] = useState(!!world.autostart);
  const [crashGuard, setCrashGuard] = useState(!!world.crash_guard);
  const [community, setCommunity] = useState(!!world.community_server);
  const [saving, setSaving] = useState(false);
  const [installDir, setInstallDir] = useState(world.install_dir || "");
  const [movingDir, setMovingDir] = useState(false);
  const isElectron = typeof window !== "undefined" && window.desktop?.isElectron;

  // Remote (REST-managed) worlds edit their connection instead of a local install.
  const remote = !!world.remote;
  const agentBacked = !!world.agent_url;
  const [agentUrl, setAgentUrl] = useState(world.agent_url || "");
  const [agentToken, setAgentToken] = useState(world.agent_token || "");
  const [savingAgent, setSavingAgent] = useState(false);
  const saveAgent = async () => {
    setSavingAgent(true);
    try {
      await api(`/api/worlds/${world.world_id}`, { method: "PATCH", body: { agent_url: agentUrl.trim(), agent_token: agentToken.trim() } });
      toast("Agent connection saved", "success");
      onChange();
    } catch (e) { toast(e.message, "error"); }
    finally { setSavingAgent(false); }
  };
  const [conn, setConn] = useState(world.rest_api_base ? "url" : "hostport");
  const [rhost, setRhost] = useState(world.rest_api_host || "");
  const [rport, setRport] = useState(world.rest_api_port || 0);
  const [rtls, setRtls] = useState(!!world.rest_api_tls);
  const [rbase, setRbase] = useState(world.rest_api_base || "");
  const [savingConn, setSavingConn] = useState(false);

  const saveConnection = async () => {
    setSavingConn(true);
    try {
      const body = conn === "url"
        ? { rest_api_base: rbase.trim(), admin_password: password }
        : { rest_api_base: "", rest_api_host: rhost.trim(), rest_api_port: rport, rest_api_tls: rtls ? 1 : 0, admin_password: password };
      await api(`/api/worlds/${world.world_id}`, { method: "PATCH", body });
      toast("Connection saved", "success");
      onChange();
    } catch (e) { toast(e.message, "error"); }
    finally { setSavingConn(false); }
  };

  const pickDir = async () => {
    if (isElectron) { const p = await window.desktop.pickDirectory(); if (p) setInstallDir(p); }
    else toast("Type the full server folder path (native picker is in the desktop app).");
  };

  const changeInstallDir = async () => {
    const target = installDir.trim();
    if (!target || target === world.install_dir) return;
    if (running) return toast("Stop the world before changing its install folder.", "error");
    setMovingDir(true);
    try {
      await api(`/api/worlds/${world.world_id}`, { method: "PATCH", body: { install_dir: target } });
      toast("Install folder updated", "success");
      onChange();
    } catch (e) { toast(e.message, "error"); }
    finally { setMovingDir(false); }
  };

  const broadcast = async () => {
    if (!announce.trim()) return;
    try {
      await api(`/api/worlds/${world.world_id}/rest`, { method: "POST", body: { command: "announce", message: announce.trim() } });
      toast("Broadcast sent", "success");
      setAnnounce("");
    } catch (e) { toast(e.message, "error"); }
  };

  const saveProfile = async () => {
    setSaving(true);
    try {
      // Remote worlds have no local launch flags — only the display name (and admin
      // password, which doubles as the REST credential) are meaningful here.
      const body = agentBacked
        ? { display_name: name }
        : remote
          ? { display_name: name, admin_password: password }
          : { display_name: name, admin_password: password, extra_args: extraArgs, autostart: autostart ? 1 : 0, crash_guard: crashGuard ? 1 : 0, community_server: community ? 1 : 0 };
      await api(`/api/worlds/${world.world_id}`, { method: "PATCH", body });
      toast("Profile saved", "success");
      onChange();
    } catch (e) { toast(e.message, "error"); }
    finally { setSaving(false); }
  };

  return (
    <div style={{ display: "grid", gap: "1.6rem" }}>
      <section>
        <h3 className="heading" style={{ fontSize: "1rem", marginTop: 0 }}>Broadcast to players</h3>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <input className="input" placeholder="Announcement message…" value={announce} onChange={(e) => setAnnounce(e.target.value)} disabled={!running} />
          <button className="btn btn-primary" onClick={broadcast} disabled={!running}><Icon name="bell" /> Send</button>
        </div>
        {!running && <p className="subtle" style={{ fontWeight: 700, fontSize: "0.74rem", marginTop: 4 }}>Start the world to broadcast.</p>}
      </section>

      <section>
        <h3 className="heading" style={{ fontSize: "1rem" }}>World profile</h3>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.8rem" }}>
          <div>
            <label className="label">Display name</label>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          {!agentBacked && (
          <div>
            <label className="label">Admin password (REST API)</label>
            <input className="input" value={password} onChange={(e) => setPassword(e.target.value)} />
          </div>
          )}
          {!remote && (
          <div style={{ gridColumn: "1 / -1" }}>
            <label className="label">Extra launch arguments</label>
            <input className="input" value={extraArgs} onChange={(e) => setExtraArgs(e.target.value)} placeholder="-e.g. -NoAsyncLoadingThread" />
          </div>
          )}
        </div>
        {!remote && (
        <div style={{ display: "flex", gap: "0.8rem", marginTop: "0.9rem", flexWrap: "wrap" }}>
          <Toggle label="Autostart on app launch" on={autostart} onClick={() => setAutostart((v) => !v)} />
          <Toggle label="Crash guardian (auto-restart)" on={crashGuard} onClick={() => setCrashGuard((v) => !v)} />
        </div>
        )}

        {!remote && (
        <div className="panel-inset" style={{ padding: "0.9rem 1.1rem", marginTop: "0.9rem", borderLeft: `3px solid ${community ? "var(--green-bright)" : "var(--line-strong)"}` }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "1rem", flexWrap: "wrap" }}>
            <div style={{ minWidth: 240, flex: 1 }}>
              <div className="heading" style={{ fontSize: "0.92rem" }}>Community server (public listing)</div>
              <div className="subtle" style={{ fontWeight: 600, fontSize: "0.78rem", marginTop: 2 }}>
                Lists this world in Palworld's in-game <b>public server browser</b> so anyone can find and join it.
                Off means private — friends join by IP only. Adds the <code>-publiclobby</code> launch flag.
              </div>
            </div>
            <Toggle label={community ? "Public" : "Private"} on={community} onClick={() => setCommunity((v) => !v)} />
          </div>
          <div className="subtle" style={{ fontWeight: 600, fontSize: "0.72rem", marginTop: 8 }}>
            Note: to actually appear in the list, the server must be reachable from the internet (port-forwarded or tunneled).
            {" "}Restart the world after changing this.
          </div>
        </div>
        )}
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "1rem" }}>
          <button className="btn btn-primary" onClick={saveProfile} disabled={saving}><Icon name="download" /> {saving ? "Saving…" : "Save profile"}</button>
        </div>
        {world.crash_count > 0 && (
          <p className="subtle" style={{ fontWeight: 700, fontSize: "0.76rem", marginTop: "0.6rem" }}>
            Crash guardian has restarted this world {world.crash_count} time{world.crash_count === 1 ? "" : "s"}.
          </p>
        )}
      </section>

      {!remote && (
      <section>
        <h3 className="heading" style={{ fontSize: "1rem" }}>Install folder</h3>
        <p className="subtle" style={{ fontWeight: 600, fontSize: "0.8rem", marginTop: 0, marginBottom: "0.6rem" }}>
          Where this world&apos;s server files live. The Mods, saves, and settings are all read from here,
          so point this at the correct <code>PalServer</code> folder (on any drive). The world must be stopped to change it.
        </p>
        <div style={{ display: "flex", gap: "0.5rem" }}>
          <input className="input" value={installDir} onChange={(e) => setInstallDir(e.target.value)}
            disabled={running || movingDir}
            placeholder={isElectron ? "Click Browse to choose the folder" : "e.g. D:\\SteamLibrary\\steamapps\\common\\PalServer"} />
          <button className="btn btn-ghost" onClick={pickDir} disabled={running || movingDir}><Icon name="folder" /> Browse</button>
          <button className="btn btn-primary" onClick={changeInstallDir}
            disabled={running || movingDir || !installDir.trim() || installDir.trim() === world.install_dir}>
            {movingDir ? "Checking…" : "Change"}
          </button>
        </div>
        {running && <p className="subtle" style={{ fontWeight: 700, fontSize: "0.74rem", marginTop: 4 }}>Stop the world to change its folder.</p>}
      </section>
      )}

      {agentBacked ? (
      <section>
        <h3 className="heading" style={{ fontSize: "1rem" }}>Agent connection</h3>
        <p className="subtle" style={{ fontWeight: 600, fontSize: "0.8rem", marginTop: 0, marginBottom: "0.6rem" }}>
          This world is managed through a PSM agent on its own machine. Start/stop, console,
          backups and players are all proxied to the agent. Update the address or rotate the token here.
        </p>
        <div style={{ display: "grid", gap: "0.7rem" }}>
          <div>
            <label className="label">Agent URL</label>
            <input className="input" value={agentUrl} onChange={(e) => setAgentUrl(e.target.value)} placeholder="http://192.168.1.50:4317" />
          </div>
          <div>
            <label className="label">Access token</label>
            <input className="input" type="password" value={agentToken} onChange={(e) => setAgentToken(e.target.value)} />
          </div>
        </div>
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "0.9rem" }}>
          <button className="btn btn-primary" onClick={saveAgent} disabled={savingAgent}><Icon name="download" /> {savingAgent ? "Saving…" : "Save agent connection"}</button>
        </div>
        <p className="subtle" style={{ fontWeight: 700, fontSize: "0.74rem", marginTop: "0.5rem" }}>
          Deleting this world here only disconnects it — the server and its files on the agent are untouched.
        </p>
      </section>
      ) : remote ? (
      <section>
        <h3 className="heading" style={{ fontSize: "1rem" }}>Remote connection</h3>
        <p className="subtle" style={{ fontWeight: 600, fontSize: "0.8rem", marginTop: 0, marginBottom: "0.6rem" }}>
          How the manager reaches this server&apos;s REST API. Changes take effect immediately.
        </p>
        <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.7rem" }}>
          <button className={`btn ${conn === "hostport" ? "btn-primary" : "btn-ghost"}`} onClick={() => setConn("hostport")}>Host &amp; port</button>
          <button className={`btn ${conn === "url" ? "btn-primary" : "btn-ghost"}`} onClick={() => setConn("url")}>Full URL</button>
        </div>
        {conn === "hostport" ? (
          <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: "0.7rem" }}>
            <div>
              <label className="label">Host / IP</label>
              <input className="input" value={rhost} onChange={(e) => setRhost(e.target.value)} placeholder="e.g. 203.0.113.10" />
            </div>
            <div>
              <label className="label">REST API port</label>
              <input className="input" type="number" value={rport} onChange={(e) => setRport(parseInt(e.target.value || "0", 10))} />
            </div>
            <label style={{ gridColumn: "1 / -1", display: "flex", alignItems: "center", gap: "0.5rem", fontWeight: 600, fontSize: "0.86rem", cursor: "pointer" }}>
              <input type="checkbox" checked={rtls} onChange={(e) => setRtls(e.target.checked)} /> Use HTTPS
            </label>
          </div>
        ) : (
          <div>
            <label className="label">Base URL</label>
            <input className="input" value={rbase} onChange={(e) => setRbase(e.target.value)} placeholder="https://pal.example.com" />
            <p className="subtle" style={{ fontSize: "0.72rem", fontWeight: 600, marginTop: 4 }}>The manager appends <code>/v1/api/…</code> itself.</p>
          </div>
        )}
        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "0.9rem" }}>
          <button className="btn btn-primary" onClick={saveConnection} disabled={savingConn}><Icon name="download" /> {savingConn ? "Saving…" : "Save connection"}</button>
        </div>
        <p className="subtle" style={{ fontWeight: 700, fontSize: "0.74rem", marginTop: "0.5rem" }}>
          The admin password above is used for REST authentication. Only the REST API needs to be reachable from this machine — keep it firewalled to trusted networks or a tunnel.
        </p>
      </section>
      ) : (
      <section>
        <h3 className="heading" style={{ fontSize: "1rem" }}>Connection</h3>
        <div className="panel-inset" style={{ padding: "0.8rem 1rem", display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(140px,1fr))", gap: "0.6rem", fontSize: "0.82rem", fontWeight: 700 }}>
          <div><span className="subtle">Game port</span><br />{world.game_port}</div>
          <div><span className="subtle">Query port</span><br />{world.query_port}</div>
          <div><span className="subtle">REST API port</span><br />{world.rest_api_port}</div>
          <div><span className="subtle">RCON port (legacy)</span><br />{world.rcon_enabled ? world.rcon_port : "off"}</div>
        </div>
        <p className="subtle" style={{ fontWeight: 700, fontSize: "0.74rem", marginTop: "0.5rem" }}>
          Only the game UDP port needs to be reachable by players. Keep the REST API port LAN-only. RCON is deprecated by Pocketpair and disabled by default — this manager uses the REST API for all administration.
        </p>
      </section>
      )}
    </div>
  );
}

function Toggle({ label, on, onClick }) {
  return (
    <button className={`btn ${on ? "btn-primary" : "btn-ghost"}`} onClick={onClick}>
      <span className="statdot" style={{ background: on ? "var(--accent-ink)" : "var(--ink-soft)" }} /> {label}
    </button>
  );
}
