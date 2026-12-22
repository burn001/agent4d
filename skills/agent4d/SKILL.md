---
name: agent4d
description: Open Agent4D, a local read-only viewer that shows your Claude Code agents (main agent, subagents, workflows, nested claude -p runs, background shells) live in 3D space and lets you replay past sessions. Finds the Agent4D install (or explains how to get it), checks for a newer release, starts the local server if it is not running, and prints the viewer link. Use when the user says "open agent4d", "agent4d", "Agent4D", "show my agents in 3D", "visualize my Claude Code session", "show subagents", "replay my session", "stop agent4d", "update agent4d", "agent4d 열어줘", "agent4d 업데이트", "에이전트 3D로 보여줘". Also controls the open viewer by voice-style requests ("switch to light theme", "change the view to voxel", "go 2D", "only show project X", "mute the sound", "pause the screen", "화면 조작", "테마 바꿔", "라이트 테마로", "표현 바꿔", "복셀로 바꿔", "2D 로", "~만 보여줘", "소리 꺼", "소리 켜").
allowed-tools: Bash
---

# Agent4D — your coding agents in 3D space + time

Agent4D is a local, read-only viewer for Claude Code sessions. It reads transcripts under `~/.claude/projects`, never writes to them, and serves a browser view on `127.0.0.1` only. Project: https://github.com/burn001/agent4d

## 1. Find the install

Check in this order and use the first one that works:

1. Environment variable `AGENT4D_HOME` — a clone folder that contains `bin/agent4d.mjs`.
2. `~/agent4d` — a clone in the home folder.
3. `agent4d` on `PATH` (the `bin/` wrappers) — run `agent4d <command>` directly instead of `node bin/agent4d.mjs <command>`.

```bash
if [ -n "$AGENT4D_HOME" ] && [ -f "$AGENT4D_HOME/bin/agent4d.mjs" ]; then A4D="node $AGENT4D_HOME/bin/agent4d.mjs"
elif [ -f "$HOME/agent4d/bin/agent4d.mjs" ]; then A4D="node $HOME/agent4d/bin/agent4d.mjs"
elif command -v agent4d >/dev/null 2>&1; then A4D="agent4d"
else echo "Agent4D not found"; fi
```

If none is found, do not install anything on your own. Tell the user how to get it (Node.js 22.18 or newer, no `npm install` needed) and ask before cloning:

```bash
git clone https://github.com/burn001/agent4d.git ~/agent4d
```

(Optional background music: `gh release download --pattern "*.mp3" --dir web/assets` inside the clone.) If the user keeps the clone somewhere else, suggest setting `AGENT4D_HOME` to that folder.

## 2. Check for updates

Right after finding the install, run:

```bash
$A4D update --check --json
```

It is fast (the result is cached for a day) and never fails the task: on errors it prints `{"error": ...}` and exits 0. Older installs without the `update` command print the help text instead; skip this step then.

- `"newer": true` — tell the user the new version (`latest`, you have `current`) and the one-line `notes`, then **ask** whether to update now. Only if they agree, run `$A4D update --yes`.
- If the environment variable `AGENT4D_AUTO_UPDATE=1` is set, the user has already agreed: run `$A4D update --yes` without asking and tell them afterwards what changed.
- `update` stops on its own (and explains why) when the clone has local changes, is not on `main`, cannot fast-forward, or is not this project's repository. Pass its message on as it is.
- If the check or the update fails, report the error as it is and carry on with what the user asked for (usually opening the viewer).
- `"disabled": true` means the user turned the check off (`updateCheck: false` or `AGENT4D_NO_UPDATE_CHECK=1`); say nothing about updates.

When the user asks to update ("update agent4d", "agent4d 업데이트"), run `$A4D update --check --json`, show the result, and run `$A4D update --yes` once they confirm (the request itself counts as confirmation if they clearly asked to update now).

## 3. Start and get the link

```bash
$A4D status     # is the server running?
$A4D start      # only if it is not running; local-only (127.0.0.1:7788) by default
$A4D url        # print the viewer link (contains the view token)
```

Show the link from `url` (or from `start`) to the user and suggest opening it in a desktop browser. The first run creates a config file with random tokens; that is expected.

## 4. Other things the user may ask for

- **Stop:** `$A4D stop` stops everything `start` launched.
- **Update:** `$A4D update` (see step 2). `update` restarts a running server with the same options.
- **All commands and options:** `$A4D help`.
- **2D mode** for slow machines or browsers without WebGL (Flow and Planet only; the voxel views are 3D only): the 3D/2D button in the top bar, or add `&dim=2d` to the link.
- **Views:** Flow (default), Planet, Voxel Office, Voxel Lab and Poly Studio, chosen from the view menu in the top bar (or `&view=planet`, `&view=voxel`, `&view=lab`, `&view=studio`).
- **Replay:** pick a past or running session in the viewer and play it from the start at 0.5×–32×, with a scrubbable timeline.
- **Try without real data:** `npm run demo` inside the clone shows a synthetic session tree.

## 5. Control the open viewer by talking

When the user asks to change what the open viewer shows, run `$A4D ctl <command>` and pass on its short result (how many viewers applied it, and why any did not). Every open viewer changes exactly as if the user had picked it in the menus, and the choice is saved (add `--temp` to change it for this visit only).

| The user says (examples) | Run |
|---|---|
| "switch to light theme" / "dark mode" / "라이트 테마로" | `$A4D ctl theme light` / `$A4D ctl theme dark` |
| "change to voxel" / "Planet view" / "flow view" / "복셀로 바꿔" | `$A4D ctl view voxel` / `$A4D ctl view planet` / `$A4D ctl view flow` |
| "go 2D" / "back to 3D" / "2D 로" | `$A4D ctl dim 2d` / `$A4D ctl dim 3d` |
| "only show atlas" / "show everything" / "atlas 만 보여줘" | `$A4D ctl scope project:atlas` / `$A4D ctl scope all` |
| "hide beta" / "keep only atlas visible" / "show all again" | `$A4D ctl visible hide project:beta` / `$A4D ctl visible only project:atlas` / `$A4D ctl visible all` |
| "mute" / "sound on" / "소리 꺼" | `$A4D ctl sound off` / `$A4D ctl sound on` |
| "music quieter" / "effects volume 0" | `$A4D ctl music 30` / `$A4D ctl sfx 0` |
| "music off" / "no sound effects" (sound stays on) | `$A4D ctl music off` / `$A4D ctl sfx off` (also `on`, `toggle`) |
| "pause the screen" / "back to live" | `$A4D ctl pause` / `$A4D ctl resume` |
| "replay this session at 8x" / "go live" | `$A4D ctl replay current --speed 8` / `$A4D ctl live` |
| "Korean UI" / "English UI" | `$A4D ctl lang ko` / `$A4D ctl lang en` |
| "close the popups" / "reload the viewer" / "show 'meeting starts' on screen" | `$A4D ctl close` / `$A4D ctl reload` / `$A4D ctl toast "meeting starts"` |
| "show me the main agent's view" / "first-person as the lead" / "팀장 시점으로" (Voxel Office 3D) / "stop the POV" | `$A4D ctl camera pov` / `$A4D ctl camera pov <main name, session id or project>` (add `--switch` if the viewer is not in Voxel 3D) / `$A4D ctl camera auto` |

More: camera (`auto|manual|fit|follow|pov`), `focus <node or session>`, `bgm auto|shuffle|loop|mood <m>|time|next|prev|<track>`, `artifacts on|off`, `plans on|off` (loop board), `weather auto|off|fog|rain|snow`, `grid on|off`, `panel open|close|left|right` (also `?panel=left` in the URL for one visit), `timeline show|hide`, `done on|off`. Full list: `$A4D ctl help`.

- If more than one viewer is open and the user means only one ("just the meeting-room TV"), run `$A4D ctl clients` first and add `--client <id prefix or part of its name>`. Viewers can be named in their ⚙ menu.
- If a project or session name matches several, the command prints the candidates and changes nothing. **Ask the user which one** instead of guessing, then send it again with the exact name or id.
- If no viewer is open, say so and offer the link from `$A4D url`.
- After `sound on`, the output may say the page needs one click before it can play (browser autoplay rules). Pass that on; do not try to work around it.
- Commands can only be sent from the PC running the server; viewers opened through the fixed link only receive them, and a viewer can switch "Remote control" to "Ignore" in its ⚙ menu. If the server is not on port 7788, add `--port N`.

## Rules

- The link contains a view token and anyone with it can see session content (prompts, file paths, commands). Show it to the user in this conversation only. Do not write it to files, commits, issues, logs or other tools, and do not send it anywhere.
- Keep the server local. Use `start --tunnel` (a public Cloudflare tunnel) only when the user explicitly asks for access from another device, and remind them that the link then works from the internet. `--no-tunnel` always forces local-only.
- Never install or update without the user's approval. Approval means: the user asked for it in this conversation, agreed when you asked, or set `AGENT4D_AUTO_UPDATE=1` (updates only; a first install always needs a question).
- Agent4D only reads transcripts. Do not edit files under `~/.claude/projects` or the Agent4D config to make it work; report errors from `status` or `start` to the user instead.
