# Agent Org Chart

![Agent Org Chart](docs/assets/card.jpg)

A live org chart of your Hermes agents, for Hermes Desktop and the web dashboard.
The main agent sits at the top, every other profile sits below it, and a light turns on
for whoever is working right now: a running Kanban card or a turn in progress in a
session (Desktop, Telegram, a scheduled routine). It is built to be used together with
the Hermes Kanban.

It works with zero configuration. Teams, an owner on top and the board to watch are
optional settings.

| Zero configuration | With teams |
|---|---|
| ![Every profile under the main agent](docs/screenshots/default-dark.png) | ![Profiles grouped into teams](docs/screenshots/teams-dark.png) |

## What you see

- **The tree.** The main agent (the `default` profile unless you choose another one) at the
  root and every other Hermes profile under it. With teams configured, each team is a branch
  and profiles you did not list go to **Other agents**. An optional owner (a person, for
  example you) can sit above the main agent.
- **Who is working.** A node lights up (filled bulb, accent border and a soft pulse) when the
  agent has a card in `running` on the board, or a turn in progress in one of its sessions.
  Hover a node to see the card title, or the channel and the session title. Message content is
  never read or shown.
- **Queue and blocked.** Small badges show how many cards wait in `ready`/`todo` and how many
  are `blocked` for each agent.
- **Who asked whom.** Click an agent to open its panel: what it is doing, its queue, and who
  it asked for work (and who asked it) on the board in the last 30 days. Dashed arrows draw
  those hand-offs on top of the tree for the agent you hover or select, or for everyone with
  **Show all interactions**.
- **Board picker.** Switch between your boards, or **All boards**, from the header.

![Detail panel](docs/screenshots/panel-light.png)

## How it works with the Kanban

| Signal | Where it comes from |
|---|---|
| Lit: running card | `tasks` with `status = 'running'` on the selected board (`assignee`) |
| Lit: turn in progress | `session_turn_leases` in each profile's `state.db`. Hermes writes the lease when a turn starts, renews it while the agent works (300 s TTL) and deletes it at the end. A lease that has not expired is a turn in progress, not a time window. Kanban turns are not counted twice (the running card already lights the agent) and subagent turns are skipped (they run inside the parent's turn and their title is the delegated request). |
| Queue / blocked | `tasks` in `ready` or `todo` / in `blocked`, per `assignee` |
| Interactions | `created_by` to `assignee` on cards created in the last 30 days |

A card's `created_by` can carry the profile id, a profile's display first name (for example
`atlas` for a main agent called "Atlas") or `user` (a card created from the CLI, drawn from the
owner when you set one). The page refreshes every 10 seconds while it is visible.

## Install

Requires Hermes 1.0 or newer.

### Hermes Desktop

1. **Hermes Market** (or Capabilities), **Plugins**, search for **Agent Org Chart**, **Install**.
   Before the catalog listing, use **Install from Git** with `raribeiro/hermes-agent-org-chart`
   and keep the **Desktop** target checked.
2. Switch the plugin on. The page appears in the sidebar with the organization icon.

When the Desktop app is connected to a remote Hermes server, install the plugin on the server
too (next section): the page reads its data from the server.

### Server or terminal

```bash
hermes plugins install agent-org-chart        # from the catalog
# or straight from GitHub
hermes plugins install raribeiro/hermes-agent-org-chart
hermes plugins enable agent-org-chart
```

Restart the dashboard or gateway once so it mounts the plugin API
(`/api/plugins/agent-org-chart/org`). In the web dashboard the page is the **Org Chart** tab,
after Kanban.

**Private fork.** Installing from a private GitHub repository works the same way when the
machine can clone it: run `gh auth login` (or set up an SSH key or a credential helper) for
the user that runs Hermes, then `hermes plugins install owner/repo`. Pin a reviewed commit with
`--ref <40-character sha>`.

### Update and remove

```bash
hermes plugins update agent-org-chart
hermes plugins remove agent-org-chart
```

## Configure

Everything is optional. The settings live in Hermes's own plugin settings
(`plugins.entries.agent-org-chart.settings` in `config.yaml`) and are edited by Hermes, not by
the plugin:

- **Hermes Desktop:** Capabilities, Plugins, Agent Org Chart, **Settings**.
- **Terminal:** `hermes plugins config agent-org-chart`.

The page shows the active configuration under **⚙ Settings**, with any problem it found.

![Active configuration on the page](docs/screenshots/settings-dark.png)

| Setting | Default | What it does |
|---|---|---|
| `owner_name` | empty | A person shown above the main agent. Empty = the chart starts at the main agent. |
| `owner_role` | empty | Role shown under the owner name. |
| `main_agent` | `default` | Profile at the root. Every other profile reports to it. |
| `board` | empty | Board slug to watch. Empty = the active board (`hermes kanban boards switch`). `all` = every board. |
| `teams` | `[]` | Optional grouping (below). Empty = everyone directly under the main agent. |
| `language` | `en` | `en`, `pt-BR`, or `auto` (follows the browser or app language). |

### Teams

`teams` is a list. Each team has a `name` and the profile ids in `members`, in the order you
want them shown; `icon` and `note` are optional.

```yaml
plugins:
  entries:
    agent-org-chart:
      settings:
        owner_name: Sam
        owner_role: Founder
        main_agent: default
        board: research
        teams:
          - name: Research
            icon: "🔬"
            note: read-only
            members: [ada, grace, katherine]
          - name: Engineering
            icon: "🛠️"
            members: [linus, margaret, dennis]
```

In the Desktop settings form the same list is a JSON field:

```json
[
  {"name": "Research", "icon": "🔬", "note": "read-only", "members": ["ada", "grace", "katherine"]},
  {"name": "Engineering", "icon": "🛠️", "members": ["linus", "margaret", "dennis"]}
]
```

Rules: a profile listed in two teams stays in the first one; an id without a profile, a main
agent that does not exist or a malformed entry is ignored and reported on the page; the main
agent is never listed inside a team.

### Names and roles

Names come from each profile's **display name** (`display_name` in its `profile.yaml`, set in
Desktop under the agent's settings). `Ada · Data engineer` shows as name `Ada` and role
`Data engineer`; without a display name the profile id is shown.

## What it reads and what it never writes

Reads, all on the machine that runs Hermes:

- the list of profiles (`<hermes root>/profiles/*`) and the `display_name` line of each
  `profile.yaml`;
- the plugin's own settings, through Hermes's config loader;
- the Kanban databases (`kanban.db` of the selected boards), opened read-only (`mode=ro`): card
  id, title, assignee, status, creator and timestamps;
- each profile's `state.db`, opened read-only: only the `session_turn_leases` rows that have not
  expired and the source and title of those sessions.

Never:

- writes any file or database (the settings are saved by Hermes when you edit them);
- reads message content, tool output, memories, `.env`, `auth.json` or any credential;
- makes network calls, runs shell commands, starts background processes or sends telemetry;
- registers tools, hooks or middleware in the agent.

The API answers only on your Hermes server, behind the dashboard or gateway authentication, and
error messages never include server paths.

## Privacy

Card titles and session titles are shown to whoever can open your dashboard or Desktop app,
exactly like the Kanban page itself. Nothing leaves your machine.

## Limitations

- Shows profiles of one Hermes root (the one serving the dashboard or the Desktop backend).
- If a Hermes process dies in the middle of a turn, its agent may stay lit until the lease
  expires (up to 5 minutes).
- The interaction arrows only count cards on the selected board(s) and only the last 30 days.
- Very large teams (more than 12 agents) are shown in two columns; on narrow screens the tree
  becomes a single column.
- Hermes versions without `session_turn_leases` light agents only through Kanban cards.

## Troubleshooting

| Symptom | Fix |
|---|---|
| The Desktop page is missing | Capabilities, Plugins: make sure Agent Org Chart is switched on. On a remote server, install it there too. |
| "Could not read the org chart API" | The dashboard or gateway was started before the plugin was enabled. Restart it once. |
| "Board: board not found: x" | The `board` setting names a board that does not exist. Pick one in the header or fix the setting. |
| Nobody ever lights up | Check that the cards run on the board you are watching (or choose **All boards**). |
| A profile is in the wrong place | Open **⚙ Settings** on the page: unknown or duplicate team members are listed there. |

## Development

The view is one file, `web/org-chart-view.js` (no JSX, no dependencies). `build.py` generates
from it the two files Hermes loads: `dashboard/dist/index.js` (web dashboard) and
`desktop/plugin.js` (Desktop). Do not edit the generated files.

```bash
python3 -m venv .venv && .venv/bin/pip install pytest ruff fastapi httpx
.venv/bin/python build.py              # regenerate the dashboard and Desktop files
.venv/bin/python -m pytest -q          # core and API
node --test tests/*.test.mjs           # view functions
.venv/bin/ruff check .
hermes plugins validate .              # the same check the plugin catalog runs
```

CI runs all of this on every pull request and fails if a generated file is out of date.

## License

MIT. See [LICENSE](LICENSE).
