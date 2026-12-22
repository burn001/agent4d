# Agent4D

[![Agent4D demo: Flow, Planet, Voxel Office, Voxel Lab, Poly Studio, a prompt close-up and the light theme (click for the 30-second intro video)](docs/media/demo.gif)](https://github.com/burn001/agent4d/releases/download/v0.7.12/agent4d-intro-v0.7.12.mp4)

**Agent4D — your coding agents in 3D space + time**

*Visual Companion for Lonely Vibecoders*

[![GitHub stars](https://img.shields.io/github/stars/burn001/agent4d?style=social)](https://github.com/burn001/agent4d/stargazers) [![version](https://img.shields.io/github/v/release/burn001/agent4d?label=version)](CHANGELOG.md) [![license](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

**English** (canonical) · [한국어](README.ko.md)

See what your Claude Code agents are doing, live, in 3D — and play it back later. Agent4D is a local, read-only viewer that turns the main agent, its subagents, workflow agents, nested `claude -p` runs, background shells and monitors into one live tree in your browser: three dimensions of space, plus time through live streaming and replay. The command-line tool is `agent4d` (`ccviz` still works).

▶ **[Watch the 30-second intro video (MP4)](https://github.com/burn001/agent4d/releases/download/v0.7.12/agent4d-intro-v0.7.12.mp4)**

## Quick start

You need **Node.js 22.18 or newer** on a PC where you use Claude Code (it reads the session files under `~/.claude/projects/`). Nothing to `npm install`.

```bash
git clone https://github.com/burn001/agent4d
node agent4d/bin/agent4d.mjs start    # prints a local link: http://127.0.0.1:7788/?t=<token>
```

Open the printed link in your browser. To let Claude Code open it for you ("open agent4d"), install the bundled skill: [Use with Claude Code (skill)](#use-with-claude-code-skill). No Claude Code history yet? Try `npm run demo` inside the clone ([Run](#run)).

## Why

- **See what every agent is doing right now** — the main agent, subagents, workflow agents and nested `claude -p` runs in one live tree, with the current tool next to each one.
- **Replay** past or running sessions at 0.5×–32×, with idle gaps compressed.
- **Local and read-only.** It only reads the transcripts Claude Code already writes; nothing is uploaded unless you turn on the optional remote link.
- **Almost no dependencies.** The server and CLI use only Node built-in modules.
- **Five views** — Flow, Planet, Voxel Office, Voxel Lab and Poly Studio — in 3D; Flow and Planet also have a lighter 2D mode for slow machines.

> **Unofficial project.** Agent4D is an independent tool. Anthropic did not make it, does not endorse it and does not support it. "Claude" and "Claude Code" are trademarks of Anthropic, PBC, used here only to say what this tool works with.

## Views

### Flow

The default view: hexagon nodes, tapered curved beams and packets moving along them.

| Live | Dark | Light |
|---|---|---|
| ![Flow view, live loop: edits and a push on the work-target layer](docs/media/flow.gif) | ![All projects, Flow, dark](docs/screenshots/flow-dark.png) | ![One session, Flow, light, with the work-target layer](docs/screenshots/flow-light.png) |

### Planet

The main agent is a gyro tourbillon — a steel cage with chamfered bridges turning over a fixed gold fourth wheel, its escape pinion rolling on the wheel and ticking on each beat, a balance wheel swinging inside a tilted inner cage. Subagents are planets with a simpler cage. Each project is a round orbital system.

| Live | Dark | Light |
|---|---|---|
| ![Planet view, live loop: the camera moves to the main agent, work scenes follow](docs/media/planet.gif) | ![One session, Planet, dark — the main agent as a tourbillon](docs/screenshots/planet-dark.png) | ![All projects, Planet, light — round orbital islands](docs/screenshots/planet-light.png) |

### Voxel Office

Agents as office workers at desks, shelves and terminals.

| Live | Dark | Light |
|---|---|---|
| ![Voxel Office, live loop: the team lead and staff at work](docs/media/voxel.gif) | ![All projects, Voxel Office, dark](docs/screenshots/voxel-dark.png) | ![One session, Voxel Office, light](docs/screenshots/voxel-light.png) |

### Voxel Lab

A round lab building: the files being worked on sit on a central platform, background jobs run as lab rigs on the ring around it, subagents work at horseshoe desks facing the platform and the main agent watches from a raised bridge. In the all-projects view each project is its own lab, domed over while idle.

| Live | Dark | Light |
|---|---|---|
| ![Voxel Lab, live loop: edits and a new file printed on the central platform](docs/media/lab.gif) | ![One session, Voxel Lab, dark — rigs on the ring, the main agent on the bridge](docs/screenshots/lab-dark.png) | ![All projects, Voxel Lab, light — one lab per project, idle ones domed](docs/screenshots/lab-light.png) |

### Poly Studio

The Voxel Office with a different crew: every agent is an animal villager, one of 25 species with its own build, gait, outfit and habits. They walk to the bookshelf to read, bring papers to the lead when they finish, chat while idle and pat a coworker who just hit an error. Prefer people? Pick ⚙ → Poly Studio → `Staff: people` (or add `&cast=people`). In the dark theme each occupied desk has its own lamp. Open it from the view menu or with `&view=studio`.

| Animals, dark | People, light |
|---|---|
| ![One session, Poly Studio, dark — animal villagers at lamp-lit desks](docs/screenshots/studio-dark.png) | ![One session, Poly Studio, light — people staff](docs/screenshots/studio-light.png) |

| You, as a console next to the main agent | Work targets under the Planet view | 2D mode for slow machines |
|---|---|---|
| ![The user console and its detail card: a question waiting for you, recent messages, the last final answer](docs/screenshots/user-console-dark.png) | ![Edits, a new file and a push on the work-target floor](docs/screenshots/work-targets-planet-dark.png) | ![Flow view in 2D](docs/screenshots/flow-2d-dark.png) |

_All screenshots and loops use the built-in mock data (`?mock=1&lang=en`). Project names and labels are made up._

## Contents

- [Quick start](#quick-start)
- [Why](#why)
- [Views](#views)
- [Features](#features)
- [Supported harnesses](#supported-harnesses)
- [Requirements](#requirements)
- [Install](#install)
- [Run](#run)
- [Use with Claude Code (skill)](#use-with-claude-code-skill)
- [Updating](#updating)
- [Background music](#background-music)
- [Remote access (optional)](#remote-access-optional)
- [Usage-limit gauge (opt-in)](#usage-limit-gauge-opt-in)
- [Interactive panel (opt-in, off by default)](#interactive-panel-opt-in-off-by-default)
- [Security and privacy](#security-and-privacy)
- [Configuration](#configuration)
- [FAQ and troubleshooting](#faq-and-troubleshooting)
- [Development](#development)
- [Credits](#credits)
- [License](#license)

## Features

The server tails the transcripts that Claude Code already writes under `~/.claude/projects/` (and background task output files) and streams a summarized event feed to the browser over Server-Sent Events. It never writes to those files.

- **Five views.** **Flow** (default: hexagon nodes, curved beams, packets moving along them), **Planet** (the main agent as a mechanical planet, subagents as eight kinds of worlds such as gas giants, lava, ice, ringed, binary and comet planets, every node circled by its own orbits and moons that speed up while it works, tool holograms projected from the orbit ring, and each project drawn as a round orbital system), **Voxel Office** (agents as office workers at desks, shelves and terminals; you can also look through the main agent's eyes), **Voxel Lab** (a round lab building: the work targets on a central platform, background jobs as lab rigs on the ring around it, subagents at horseshoe desks facing the platform and the main agent on a raised bridge) and **Poly Studio** (the same office staffed by animal villagers of 25 species, or by little office people). Every view is in **3D**; Flow and Planet also have a lighter **2D** mode for slow machines, which is picked automatically when WebGL is missing.
- **All projects, or just one.** The start screen shows every active Claude Code session on this machine, one island (or building) per project, with an automatic camera tour. Narrow it to one project or one session from the side panel.
- **You, in the scene.** Each main agent has a small **user console** (Flow: a terminal above the island; Planet: a ground station; Voxel Office: the client screen on the office wall). It always shows the first words of your last message and where things stand ("Main working · 2m", "Answered 5m ago", "Question for you · 3 options"). A gold beam carries each message to the main agent and the answer flies back. Hover it for a summary, click it for a card with your recent messages, a pending question and the last final answer. When you send a prompt, the camera moves to the main agent that receives it (⚙ **Follow my prompts**, on by default; skipped while you steer the camera).
- **Live tool activity.** Panels next to each node show the current tool (shell, read, edit, search, web, agent, skill…) and a one-line summary. A collapsible side panel shows a live text feed.
- **Replay.** Play past or running sessions from the start at 0.5×–32×, with idle gaps compressed, a scrubbable timeline, highlight markers and continuous playback. Hold Alt to see the keyboard shortcuts next to the controls. An optional read-only **archive** folder keeps transcripts around for replay after the originals are gone (`agent4d archive add`).
- **Gauges.** A per-session **context usage** gauge — and every agent (main, subagent, `claude -p`) visibly heats up as its own context window fills (warming at 30%, overheating at 70%, critical at 90%; cools down after a compact) — and an opt-in **usage-limit** gauge for the 5-hour and 7-day windows.
- **Sound** (off until you turn it on). 65 background tracks synthesized from code, plus sound effects synthesized live in the browser. The ♪ panel is a playlist (per view or all tracks) with selection rules: by work status (default), shuffle, loop, a fixed mood or mood by time of day.
- **Languages.** The web UI and the CLI are in English by default and switch to Korean on a Korean locale. Both can be forced (see [FAQ](#faq-and-troubleshooting)).
- **Remote access** (optional). A Cloudflare quick tunnel plus a small Cloudflare Worker give you a stable, token-protected link that survives restarts.

## Supported harnesses

Agent4D reads **Claude Code** today. Adapters for other agent harnesses are welcome as community pull requests — see [docs/ADAPTERS.md](docs/ADAPTERS.md) for how the reader works and what an adapter has to provide.

| Harness | Status | Session files (to verify) | Tracking issue |
|---|---|---|---|
| Claude Code | ✅ Supported | `~/.claude/projects/<project>/<session>.jsonl` | — |
| Codex CLI | Help wanted — PRs welcome | `~/.codex/sessions/**/*.jsonl` (unverified) | [#1](https://github.com/burn001/agent4d/issues/1) |
| Gemini CLI | Help wanted — PRs welcome | `~/.gemini/tmp/<project-hash>/` chats and checkpoints (unverified) | [#2](https://github.com/burn001/agent4d/issues/2) |
| OpenClaw | Help wanted — PRs welcome | session JSONL files (unverified) | [#3](https://github.com/burn001/agent4d/issues/3) |
| Hermes | Help wanted — PRs welcome | unknown | [#4](https://github.com/burn001/agent4d/issues/4) |

## Requirements

- **Node.js 22.18 or newer.** The server and CLI use only Node built-in modules, so there is nothing to `npm install` for local use.
- A desktop browser. 3D needs WebGL; 2D works without it.
- **Tested on Windows only.** The code has POSIX branches (process handling, the `bin/agent4d` shell wrapper), but macOS and Linux have not been tested yet. `autostart` is Windows-only (Task Scheduler).
- For remote access only: [`cloudflared`](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/), and for the stable link a Cloudflare account with the `cf` CLI.
- To regenerate the music only: Python 3 with `numpy` and `lameenc` (`music/requirements.txt`).

## Install

```bash
git clone https://github.com/burn001/agent4d.git
cd agent4d
# optional: background music (see below)
gh release download --pattern "*.mp3" --dir web/assets
```

[Quick start](#quick-start) is enough to run it; the music download is optional. `bin/agent4d` (sh) and `bin/agent4d.cmd` (Windows) are thin wrappers around `node bin/agent4d.mjs`; put `bin/` on your `PATH` if you want to type `agent4d`. The old name still works: `ccviz` (`bin/ccviz`, `bin/ccviz.cmd`, `bin/ccviz.mjs`) is an alias.

## Run

```bash
node bin/agent4d.mjs start      # start the server on 127.0.0.1:7788 and print the local link
node bin/agent4d.mjs url        # print the link again (it contains your view token)
node bin/agent4d.mjs status     # server / tunnel / Worker status
node bin/agent4d.mjs stop       # stop everything `start` launched
node bin/agent4d.mjs help       # all commands and options
```

The first run creates a config file with random tokens (see [Configuration](#configuration)). The link from `url` ends in `?t=<token>`. After the first visit the browser keeps a cookie and the token is removed from the address bar.

`start` stays local unless you ask otherwise. It opens a public Cloudflare tunnel only with `--tunnel`, or when the config has `"remote": true` or a deployed `workerUrl`. `--no-tunnel` always forces local-only. Add `--watch` to keep a small watchdog that restarts the server if it dies.

**Long jobs started outside Claude Code** (a detached measurement run, a batch script) can be shown next to their project: `node bin/agent4d.mjs job add --log run.log [--pid N] [--pattern RE] [--end done.flag] [--expect 2h]`. The server tails the log and draws the job with its progress, rate and time left (live only). Manage them with `job list`, `job find`, `job rm` and `job prune`.

**Try it without your own data:**

```bash
npm run demo        # synthetic session tree: reads no transcripts, makes no network calls
```

Then open `http://127.0.0.1:7788/?t=<viewToken>` (the token is `viewToken` in the config file). On a running server you can also add `&mock=1` (one session) or `&mock=1&scope=all` (all projects) to the link to drive the UI from built-in mock data, and `&view=planet`, `&view=voxel` or `&view=lab` to pick a view.

## Use with Claude Code (skill)

The repository ships a Claude Code skill in `skills/agent4d/`. Put it in your personal skills folder and you can ask Claude Code things like "open agent4d", "show my agents in 3D", "update agent4d" or "stop agent4d". The skill finds your install (`AGENT4D_HOME`, then `~/agent4d`, then `agent4d` on `PATH`), starts the local server if needed and shows you the link. It never starts a public tunnel unless you ask for one.

Link the folder rather than copying it, so the skill always matches your clone:

```bash
# macOS / Linux (clone at ~/agent4d)
mkdir -p ~/.claude/skills && ln -s ~/agent4d/skills/agent4d ~/.claude/skills/agent4d
```

```bat
:: Windows (cmd), clone at %USERPROFILE%\agent4d — a junction needs no admin rights
mkdir "%USERPROFILE%\.claude\skills" 2>nul
mklink /J "%USERPROFILE%\.claude\skills\agent4d" "%USERPROFILE%\agent4d\skills\agent4d"
```

A plain copy (`cp -r skills/agent4d ~/.claude/skills/`, or `Copy-Item -Recurse` in PowerShell) works too: `agent4d update` refreshes a copied skill when it differs from the clone, keeping the old files as `*.bak`.

If your clone is not at `~/agent4d`, set `AGENT4D_HOME` to its folder. Start a new Claude Code session after installing so the skill is picked up.

## Updating

```bash
node bin/agent4d.mjs update --check   # is there a newer release? (cached for 24 hours)
node bin/agent4d.mjs update           # show the plan, ask, then update
node bin/agent4d.mjs update --yes     # update without asking
```

`update` works on a git clone. It stops and explains why if the clone has local changes, is not on `main`, or cannot fast-forward to `origin/main`. Otherwise it runs `git pull --ff-only` (with tags), refreshes a copied skill (a linked skill needs nothing), and restarts the server with the same options if it was running. An install that is not a git clone only gets a pointer to the Releases page. Clones whose `origin` is not this repository (forks, development clones) are left alone.

The server checks for a new release when it starts and then once a day (the result is cached in `update-check.json`). When one is out, the ⚙ menu shows a small dot and "vX.Y.Z available" next to the version, linking to the release. With the skill installed, Claude Code also mentions a new version when you open Agent4D and asks before updating (set `AGENT4D_AUTO_UPDATE=1` to let it update without asking).

To turn the check off, set `"updateCheck": false` in `config.json` or the environment variable `AGENT4D_NO_UPDATE_CHECK=1`. Then no network request is made.

## Background music

The 65 tracks (`bgm-aurora.mp3`, `bgm-bossa.mp3`, `bgm-caper.mp3`, `bgm-centrifuge.mp3`, `bgm-chillhop.mp3`, `bgm-circuit.mp3`, `bgm-city.mp3`, `bgm-cleanroom.mp3`, `bgm-collider.mp3`, `bgm-comet.mp3`, `bgm-coolant.mp3`, `bgm-copier.mp3`, `bgm-cursor.mp3`, `bgm-datalog.mp3`, `bgm-dawn.mp3`, `bgm-deadline.mp3`, `bgm-deepfield.mp3`, `bgm-deephouse.mp3`, `bgm-drive.mp3`, `bgm-dubroom.mp3`, `bgm-espresso.mp3`, `bgm-filingwaltz.mp3`, `bgm-fivetubes.mp3`, `bgm-funk.mp3`, `bgm-gelrun.mp3`, `bgm-glacier.mp3`, `bgm-gravity.mp3`, `bgm-hotfix.mp3`, `bgm-hyperspace.mp3`, `bgm-ionstorm.mp3`, `bgm-jazz.mp3`, `bgm-liquid.mp3`, `bgm-lofi.mp3`, `bgm-mambo.mp3`, `bgm-meeting.mp3`, `bgm-microscope.mp3`, `bgm-nebula.mp3`, `bgm-orbit.mp3`, `bgm-oscillo.mp3`, `bgm-overclock.mp3`, `bgm-pantry.mp3`, `bgm-parkbench.mp3`, `bgm-pentameter.mp3`, `bgm-petri.mp3`, `bgm-pulsar.mp3`, `bgm-pulse.mp3`, `bgm-queue.mp3`, `bgm-rainwindow.mp3`, `bgm-reactor.mp3`, `bgm-refactor.mp3`, `bgm-satellite.mp3`, `bgm-spectro.mp3`, `bgm-sprint.mp3`, `bgm-stack.mp3`, `bgm-stardust.mp3`, `bgm-sunlitdesk.mp3`, `bgm-supernova.mp3`, `bgm-swing.mp3`, `bgm-teatime.mp3`, `bgm-tidelock.mp3`, `bgm-titration.mp3`, `bgm-typewriter.mp3`, `bgm-uplift.mp3`, `bgm-warp.mp3`, `bgm.mp3`; about 4.6 MB each) are attached to the [latest release](https://github.com/burn001/agent4d/releases/latest) rather than stored in the repository. Put them in `web/assets/`. Without them the viewer works fine, just without music (sound effects still play).

```bash
# with the GitHub CLI, inside the clone (latest release)
gh release download --pattern "*.mp3" --dir web/assets

# or with curl, one file at a time
curl -L -o web/assets/bgm-lofi.mp3 https://github.com/burn001/agent4d/releases/latest/download/bgm-lofi.mp3
```

You can also generate them yourself. Output is deterministic; each track takes about 2–4 minutes and up to 1.5 GB of RAM.

```bash
python -m pip install -r music/requirements.txt
python music/compose.py                                   # web/assets/bgm.mp3
python music/compose_lofi.py --out <tmp>/bgm-lofi.mp3     # likewise jazz, city, chillhop, dawn, …
python music/tracks.py copy lofi --from <tmp>             # copy mp3 + json into web/assets/
```

`music/README.md` (in Korean) has the details.

## Remote access (optional)

Everything here runs on **your own Cloudflare account**. Nothing in this repository points at a shared deployment.

```
browser ─▶ https://cc-agent-viz.<your-subdomain>.workers.dev/?t=<token>   (stable link)
             Worker: check token → cookie → look up the current origin in KV → proxy (SSE streaming)
               ─▶ https://<random>.trycloudflare.com                     (quick tunnel, changes on restart)
                    ─▶ relay :7789 ─▶ server :7788 (127.0.0.1)
```

1. Install `cloudflared`. On Windows the default path is `C:/Program Files (x86)/cloudflared/cloudflared.exe`; elsewhere it is looked up on `PATH`. You can set `cloudflaredPath` in the config.
2. Install the Cloudflare `cf` CLI and sign in (`cf auth login`). The Worker is configured in `cloudflare/cloudflare.config.ts`; no Wrangler file is used.
3. `node bin/agent4d.mjs deploy` creates or reuses a KV namespace, deploys the Worker (named `cc-agent-viz` unless you change `workerName`), sets the `VIEW_TOKEN` and `ADMIN_SECRET` secrets, and saves your `workers.dev` URL in the config. The KV namespace ID is passed at deploy time and never written to the repository.
4. `node bin/agent4d.mjs start --tunnel --watch` starts the server, relay and tunnel, registers the tunnel address with the Worker, and keeps a watchdog that restarts and re-registers on failure. Once `deploy` has saved a `workerUrl`, a plain `start` also goes remote; set `"remote": false` in the config (or pass `--no-tunnel`) to stay local.
5. `node bin/agent4d.mjs rotate-token` issues a new view token and updates the Worker secret. Old links stop working.

Useful options: `start --project <encoded-project-dir>` limits what the link can see to one project; `start --session <id>` pins the link to one session.

### Scoped shared links

To show someone else how the agents work on one project for a limited time, issue a separate shared link instead of handing out the view token. It needs the remote setup above (a deployed Worker and a running tunnel); the link stops working when the PC or the server is off.

```bash
node bin/agent4d.mjs share create --alias demo-week --project /path/to/project --days 7   # also --hours, --minutes, --expires <time>, --name, --embed <origins>
node bin/agent4d.mjs share list                 # alias, scope, issue/expiry time, lock, status
node bin/agent4d.mjs share url <alias|id>       # print a valid link again
node bin/agent4d.mjs share revoke <alias|id>    # refused at once by the server and removed from the Worker
node bin/agent4d.mjs share set <alias|id> --replay <session>@<time> [--until <time>] [--speed 4] [--loop]   # open on a replay (--replay off = live)
node bin/agent4d.mjs share set <alias|id> --redact details   # or full (default)
node bin/agent4d.mjs share set <alias|id> --embed https://you.github.io,file:   # allow these sites to embed it (--embed off = none)
```

- Each link has its own token and expiry, checked by both the Worker and the local server; open streams are cut when it expires or is revoked.
- The link sees only that project's sessions. The server strips content before anything leaves it: with the default `full` lock there are no paths, commands, tool input or output, prompts, replies, titles or panel text, only the motion (nodes, status, timing, tool kinds). The `details` lock also shows project and session titles, subagent descriptions, skill names and a generic line per tool call, with paths, commands, code, commit hashes, names and emails in them replaced by placeholders.
- The live feed, Interactive, usage limits, memory gauge, archive and remote control are refused for shared links.
- `--replay` makes the link play a chosen part of a session (optionally looping); viewers can still switch to live.
- `--expires <time>` sets an exact expiry (ISO; without an offset it is read as KST) instead of `--days`/`--hours`/`--minutes`.
- `--embed <origins>` lets the listed sites show the link in an `<iframe>` (for example a slide deck): the Worker and the server send `Content-Security-Policy: frame-ancestors` for that link (a bare `*` is refused), and inside a cross-site iframe the token is kept in a partitioned cookie. Links without it still cannot be framed. Run `agent4d deploy` once after upgrading so the Worker knows the option. Add `&theme=dark`, `light` or `auto` to the URL to pick the theme for that visit only (the iframe's storage is separate from your browser's).

## Usage-limit gauge (opt-in)

The 5-hour / 7-day gauge is filled by a small collector that reads the Claude Code OAuth access token from `~/.claude/.credentials.json` and calls `https://api.anthropic.com/api/oauth/usage`. **This endpoint is undocumented and unofficial** and may change or stop working at any time.

- The collector polls every 180 s (60 s above 80 % usage), caches results for 60 s and never refreshes tokens.
- Only percentages and reset times reach the browser. The token is never logged or forwarded.
- It identifies itself with the User-Agent `agent4d/<version>`.

It is **off by default**. To turn it on, run `node bin/agent4d.mjs start --limits` once; this saves `"limits": { "source": "oauth" }` in the config (restart a running server with `stop`, then `start`). `start --no-limits` turns it off again. `node bin/agent4d.mjs limits --once` queries it once from the command line. Use it at your own discretion.

## Interactive panel (opt-in, off by default)

The side panel can switch from **Live** to **Interactive**: pick a running Claude Code session (it follows the node you select), type a message, and the whole conversation of that session (prompts from the terminal or the Claude app, messages from other sessions, replies) appears below it. Agent4D does not start any model itself; it hands the message to the session that is already running, through Claude Code's local cross-session inbox. When a session waits for you, a "Needs input" badge in the panel header takes you to its card.

> **Warning.** Anyone who can use an approved device can type into your sessions, and those sessions may run tools on your machine. Approve only devices you own, and revoke them when you are done.

- **Off by default.** Turn it on with `node bin/agent4d.mjs interact on` (and `off`). While it is off, nothing is registered or sent.
- **Approved devices only.** The first time a browser opens Interactive it creates a device key (the private key never leaves the browser) and shows up as *pending* with a generated alias such as `blue-sky-cat`. Approve it on the PC with `interact allow <alias>`; `interact list`, `revoke` and `remove` manage the list. Every request is signed by the device key and needs the view token as well; approval works only from the PC itself, never through the tunnel.
- **Audit log.** Registrations, approvals and every message (time, device, target session, first 80 characters) are written to `~/.cc-agent-viz/interact/audit.jsonl` (`interact audit`).
- **Answering question boxes, plan approvals and permission prompts.** If the session is connected with Remote Control (claude.ai/code), an approved device can answer its question box (AskUserQuestion, including "Other" and multiple choice), approve or reject a plan, and allow or deny one tool call from the Interactive panel. The answer goes through that session's Remote Control link, the same way the Claude app answers, so the box in the terminal closes with it; whichever answer arrives first wins. Agent4D uses this PC's Claude sign-in for it (`~/.claude/.credentials.json`; the token is never refreshed, logged or sent anywhere but Anthropic's API). "Always allow" rules are never saved, and risky commands (deletes, force push, `reset --hard`, piping a download into a shell, …) need a second press, checked again by the server. Each answer is written to the audit log. This relies on an unpublished Claude Code interface and may stop working with a later release; every waiting card also links to the session in the Claude app. Sessions without Remote Control can only receive a message, which arrives after the box is answered in the terminal.
- **Unofficial protocol.** The inbox format is internal to Claude Code (tested with 2.1.318) and may change; Agent4D refuses to send when the format does not match. A session that runs with permission checks bypassed holds each message until someone approves it in that session's terminal, unless its `crossSessionInbound` setting says otherwise.

## Security and privacy

Read this before you share any link.

- **The viewer shows your session content.** Prompts, assistant messages, file paths, shell commands and their output appear on screen. They are summarized and truncated, but they are real. Anyone with a valid link can see them.
- **The token is the only lock.** Every request needs the view token (query `t`, cookie, or `X-CCVIZ-Token` header). There is no localhost exemption. Treat a link with `?t=` like a password: keep it out of chats, tickets and screenshots. If it leaks, run `rotate-token`.
- **Shared links show less.** A [scoped shared link](#scoped-shared-links) sees one project, expires on its own and has its content stripped on the server, so use it rather than the view token for other people.
- **All projects are visible by default.** Unless `project` is set (or `start --project`), a token holder can browse every Claude Code session on the machine. Limit it to one project before giving a link to anyone else.
- **Local only by default.** The server binds to `127.0.0.1`. It is reachable from the internet only through the optional tunnel and Worker, which you turn on yourself (`--tunnel`, `"remote": true`, or a deployed Worker).
- **Read-only, unless you turn on Interactive.** The server only reads transcripts and task output. The optional [Interactive panel](#interactive-panel-opt-in-off-by-default) is the one exception: when you turn it on, approved devices can send messages into running sessions and, for sessions connected with Remote Control, answer their question boxes, plan approvals and permission prompts (see above). The archive feature writes only to the archive folder you choose, and only when you run `agent4d archive add`.
- **Redaction is best-effort.** All text passes through `server/redact.mjs`, which masks API keys, bearer tokens, JWTs, PEM blocks, credentials in URLs, `password=`-style pairs, emails, phone and ID numbers, and long opaque strings. Thinking content and full tool inputs are never sent. `"privacy": "minimal"` sends even less. Redaction cannot catch everything, so don't rely on it for sensitive work.
- **Tokens stay out of log files.** The CLI prints the tokenized link to the console only.
- **Update check.** The server and `agent4d update --check` make one unauthenticated request to the GitHub API (`api.github.com/repos/burn001/agent4d/releases/latest`) at most once a day. Nothing else is sent: no session data, paths, tokens or identifiers beyond the usual HTTP headers (`User-Agent: agent4d/<version>`). Turn it off with `"updateCheck": false` or `AGENT4D_NO_UPDATE_CHECK=1`.

## Configuration

State and secrets live outside the repository, in `~/.cc-agent-viz/` (the folder keeps the project's earlier name for now). If you used an earlier version and `~/.cc-session-viz/` exists, that folder keeps being used. Set `CCVIZ_HOME` to use any other folder. Files are created with owner-only permissions where the OS allows it.

| File | Contents |
|---|---|
| `config.json` | `viewToken`, `adminSecret`, `port` (7788), `privacy` (`summary` / `minimal`), `project`, `linkSession`, `remote` (`true` / `false`; unset = remote only if `workerUrl` is set), `cloudflaredPath`, `tunnelProtocol` (`http2`), `workerName` (`cc-agent-viz`), `workerUrl`, `kvNamespaceId`, `limits { source: off (default) / oauth / auto / statusline, … }`, `overviewMaxRoots`, `archiveDir`, `serviceScripts`, `updateCheck` (`true` by default; `false` = no update check) |
| `usage-cache.json` | last usage-limit values (percentages and reset times only) |
| `update-check.json` | last update check: time, installed and latest version, release link, one-line notes |
| `state.json` | process IDs of the server, relay, tunnel and watchdog; current tunnel URL |
| `logs/` | `server.log`, `relay.log`, `cloudflared.log`, `watch.log` |

Claude Code data is read from `~/.claude` (or `CLAUDE_CONFIG_DIR`). The archive folder is set with `archiveDir`, `CCVIZ_ARCHIVE` or `--dir`; there is no default.

`serviceScripts` lets the "work targets" layer label your own helper scripts as external services, for example `[{ "pattern": "my-mail-cli\\.mjs", "name": "Mail" }]` (a case-insensitive regex matched against the arguments of `node`, `python` or `bash`). Well-known CLIs (`gws`, `aws`, `gcloud`, `cf`, `docker`, …) are recognized without it.

## FAQ and troubleshooting

**The page is empty or says it is waiting for sessions.**
The viewer only shows sessions that Claude Code has written to `~/.claude/projects/`. Start or continue a Claude Code session and it appears within a few seconds. If your Claude Code data lives elsewhere, set `CLAUDE_CONFIG_DIR` before `start`.

**I get "401" or "unauthorized".**
The link needs the view token. Run `node bin/agent4d.mjs url` and open that link once; the browser then keeps a cookie. After `rotate-token`, old links and cookies stop working.

**Port 7788 is already in use.**
Use `start --port 7790` (or set `port` in the config). `status` shows what `agent4d` itself is running; `stop` stops it.

**3D is blank, black or very slow.**
Switch to 2D with the 3D/2D button in the top bar (or add `&dim=2d` to the link). 2D is available for Flow and Planet; Voxel Office, Voxel Lab and Poly Studio are 3D only. three.js is loaded from the jsDelivr CDN; on networks that block it, only 2D works.

**No music.**
The MP3 files are not in the repository; see [Background music](#background-music). Browsers also block audio until you interact with the page, so click once after turning sound on.

**The usage-limit gauge shows nothing.**
It is off by default. Turn it on with `start --limits`, and make sure you are signed in to Claude Code with a subscription account (the collector reads `~/.claude/.credentials.json`). The endpoint is unofficial and may stop working.

**How do I change the language?**
Web UI: the language row in the ⚙ settings menu, or `?lang=en` / `?lang=ko` in the link. CLI: `--lang en|ko` or the `CCVIZ_LANG` environment variable; otherwise `LC_ALL`, `LC_MESSAGES`, `LANG` and then the system locale decide, with English as the fallback.

**Does it send my data anywhere?**
Not in the default local mode. Only the optional remote mode sends the viewer stream through your own Cloudflare tunnel and Worker, and only the opt-in usage-limit collector talks to Anthropic's API (to read your own usage).

**Is it safe to run next to Claude Code?**
Yes. It only reads files that Claude Code writes, never modifies them, and does not talk to the Claude Code process.

## Development

```bash
npm test            # node --test for server/ and web/
agent4d --version   # also shown by `agent4d status` and at the bottom of the ⚙ menu
```

Releases follow [Semantic Versioning](https://semver.org/) (0.x until 1.0); see [CHANGELOG.md](CHANGELOG.md). Contributions: [CONTRIBUTING.md](CONTRIBUTING.md).

Most code comments are in Korean. Bug reports and pull requests are welcome; please include your OS, Node version and browser, and never paste a link that contains `?t=`.

## Credits

- The **Flow** view's visual language (deep navy space, hexagon nodes, tapered curved beams, comet-like packets, speech bubbles) is inspired by [patoles/agent-flow](https://github.com/patoles/agent-flow) (Apache-2.0). This project is not affiliated with it.
- [three.js](https://threejs.org/) r170 (MIT), loaded at runtime from the jsDelivr CDN with Subresource Integrity hashes. The 2D mode does not load it.
- Background music is generated by the scripts in `music/` with [numpy](https://numpy.org/) and encoded with [lameenc](https://github.com/chrisstaite/lameenc). Three tracks (lofi, jazz, city) are arrangements derived from the author's earlier project; the rest are original.
- Poly Studio's people staff are [Mini Characters 1](https://kenney.nl/assets/mini-characters-1) by [Kenney](https://www.kenney.nl) (CC0), in `web/assets/people/`.
- Remote access uses [Cloudflare Tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/) (`cloudflared`) and [Cloudflare Workers](https://workers.cloudflare.com/) with KV.

## License

[Apache License 2.0](LICENSE) © 2026 burn001 (Dr. Cho, Sangkyu). See [NOTICE](NOTICE). Uses [three.js](https://threejs.org) (MIT).
