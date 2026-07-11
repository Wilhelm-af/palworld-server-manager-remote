# Running a PSM Agent (manage a server on another machine)

Phase 1 lets the desktop app talk to a Palworld server's **REST API** on another
machine — players, kick/ban, announce, save, shutdown. It can't start the process,
show console logs, or take backups, because those need access to the server's own
machine.

The **PSM Agent** closes that gap. It's the same manager server the desktop app
embeds — supervisor, SteamCMD, backups, logs, mods — but headless, bound to the
network, and protected by a token. You run it on the box that hosts your Palworld
servers; a remote copy of the desktop app connects to it and drives everything.

```
 Desktop app  ──HTTP + bearer token──▶  PSM Agent  ──spawns/manages──▶  PalServer
 (your PC)                               (the VPS)                       (the VPS)
```

## 1. Install on the server

Copy this repository to the server (or a release build) and install dependencies:

```bash
npm ci
npm run agent:build      # next build + assemble the standalone server
```

Node.js 22.5+ is required (same as the desktop app).

## 2. Start the agent

```bash
npm run agent
```

On first run it generates an access token, prints it, and persists it to
`<data-dir>/agent-token.txt`. You'll see:

```
 Listening on   http://0.0.0.0:4317
 Data dir       /home/you/.config/palworld-server-manager-agent
 Access token   V3ry-l0ng-r4nd0m-t0ken…
```

Configure it with environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `PSM_AGENT_TOKEN` | auto-generated | Shared secret clients must present. |
| `PSM_AGENT_HOST` | `0.0.0.0` | Bind address. |
| `PSM_AGENT_PORT` | `4317` | Listen port. |
| `PALWORLD_MANAGER_DATA_DIR` | OS config dir | Registry, logs, backups. |

## 3. Connect from the desktop app

In the desktop app: **Your worlds → New world → Connect via PSM agent**. Enter the
agent's address (`http://<server-ip>:4317`) and the token, then pick which of the
agent's worlds to manage. Each imported world behaves like a local one — Start /
Stop / Restart, live console, backups, players — but runs on the agent's machine.

Worlds are created and provisioned **on the agent** (using its SteamCMD and disk).
Manage the agent's worlds the same way you'd manage local ones once connected.

## 4. Secure it

The token is the only thing guarding the agent, and it travels over plain HTTP by
default. Do **not** expose the port directly to the internet. Instead:

- Keep it on a **LAN or VPN** (WireGuard/Tailscale), or
- Put it behind an **HTTPS reverse proxy** (Caddy/nginx/Cloudflare Tunnel) and
  connect using the `https://…` URL.

Run it under a process manager so it survives reboots, e.g. systemd:

```ini
# /etc/systemd/system/psm-agent.service
[Unit]
Description=Palworld Server Manager Agent
After=network-online.target

[Service]
WorkingDirectory=/opt/palworld-server-manager
ExecStart=/usr/bin/npm run agent
Environment=PSM_AGENT_PORT=4317
Restart=on-failure
User=palworld

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl enable --now psm-agent
```
