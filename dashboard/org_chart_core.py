"""Agent Org Chart core: builds the chart from Hermes profiles and plugin settings, and reads the
Kanban boards and session turn leases. Standard library only, read-only everywhere.

Used by the dashboard API (``dashboard/plugin_api.py``) and by the tests.

Chart: optional owner (a person) -> main agent -> teams -> agents. Without teams in the settings,
every other profile sits directly under the main agent.
"""
from __future__ import annotations

import copy
import re
import sqlite3
import time
import unicodedata
from pathlib import Path
from typing import Any

OWNER_ID = "@owner"
DEFAULT_MAIN = "default"
SLUG_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,63}$")
ALL_BOARDS = "all"
LANGUAGES = ("en", "pt-BR", "auto")
MAX_TEAMS = 50
MAX_TEXT = 120


# -- settings -------------------------------------------------------------------------------------
def _text(value: Any, limit: int = MAX_TEXT) -> str:
    return value.strip()[:limit] if isinstance(value, str) else ""


def normalize_settings(raw: Any) -> dict[str, Any]:
    """Effective settings from ``plugins.entries.<id>.settings`` (any shape) plus what was ignored.

    Never raises: a wrong type falls back to the default and is reported in ``problems``, each one
    a ``{"code": ..., <params>}`` dict that the page translates (no English text from the server).
    """
    raw = raw if isinstance(raw, dict) else {}
    problems: list[dict[str, Any]] = []
    main = _text(raw.get("main_agent")) or DEFAULT_MAIN
    if not SLUG_RE.match(main):
        problems.append({"code": "main_agent_invalid", "value": main, "fallback": DEFAULT_MAIN})
        main = DEFAULT_MAIN
    board = _text(raw.get("board")).lower()
    if board and board != ALL_BOARDS and not SLUG_RE.match(board):
        problems.append({"code": "board_invalid", "value": board})
        board = ""
    language = _text(raw.get("language")) or "en"
    if language not in LANGUAGES:
        problems.append({"code": "language_invalid", "value": language, "allowed": list(LANGUAGES)})
        language = "en"
    teams: list[dict[str, Any]] = []
    raw_teams = raw.get("teams")
    if raw_teams not in (None, "", []):
        if not isinstance(raw_teams, list):
            problems.append({"code": "teams_not_list"})
        else:
            for i, item in enumerate(raw_teams[:MAX_TEAMS]):
                name = _text(item.get("name")) if isinstance(item, dict) else ""
                members = item.get("members") if isinstance(item, dict) else None
                if not name or not isinstance(members, list):
                    problems.append({"code": "team_invalid", "index": i})
                    continue
                ids = [m.strip() for m in members if isinstance(m, str) and SLUG_RE.match(m.strip())]
                if len(ids) != len(members):
                    problems.append({"code": "team_bad_members", "index": i, "team": name})
                teams.append({"name": name, "note": _text(item.get("note")), "icon": _text(item.get("icon"), 8),
                              "members": ids})
            if len(raw_teams) > MAX_TEAMS:
                problems.append({"code": "teams_truncated", "max": MAX_TEAMS})
    return {
        "owner_name": _text(raw.get("owner_name")),
        "owner_role": _text(raw.get("owner_role")),
        "main_agent": main,
        "board": board,
        "language": language,
        "teams": teams,
        "problems": problems,
    }


# -- profiles -------------------------------------------------------------------------------------
_RE_DISPLAY = re.compile(r'^display_name:\s*(?P<q>["\']?)(?P<v>.*?)(?P=q)\s*$', re.M)


def _display_name(profile_dir: Path) -> str:
    """``display_name`` from ``profile.yaml`` (one scalar line, the only key read)."""
    path = profile_dir / "profile.yaml"
    try:
        text = path.read_text(encoding="utf-8-sig") if path.is_file() else ""
    except (OSError, UnicodeDecodeError):
        return ""
    m = _RE_DISPLAY.search(text)
    return m.group("v").strip() if m else ""


def _split_display(pid: str, display: str) -> tuple[str, str]:
    """``"Ada · Data engineer"`` -> (``Ada``, ``Data engineer``); empty -> (profile id, "")."""
    if not display:
        return pid, ""
    for sep in (" · ", " - ", " | "):
        if sep in display:
            name, role = display.split(sep, 1)
            return name.strip() or pid, role.strip()
    return display, ""


def read_profiles(root: Path) -> list[dict[str, str]]:
    """Every Hermes profile: ``default`` (the Hermes root) first, then ``profiles/<id>/`` by name."""
    root = Path(root)
    dirs = [(DEFAULT_MAIN, root)]
    folder = root / "profiles"
    if folder.is_dir():
        dirs += [(p.name, p) for p in sorted(folder.iterdir())
                 if p.is_dir() and SLUG_RE.match(p.name) and p.name != DEFAULT_MAIN]
    profiles = []
    for pid, path in dirs:
        name, role = _split_display(pid, _display_name(path))
        profiles.append({"id": pid, "name": name, "role": role})
    return profiles


# -- chart ----------------------------------------------------------------------------------------
def _slug(text: str) -> str:
    plain = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", plain.lower()).strip("-")


def build_chart(profiles: list[dict[str, str]], settings: dict[str, Any]) -> dict[str, Any]:
    """Owner (optional) -> main agent -> teams. Unlisted profiles go to an ``other`` group."""
    by_id = {p["id"]: p for p in profiles}
    warnings: dict[str, Any] = {"main_missing": None, "unknown_members": [], "duplicates": [],
                                "settings": list(settings.get("problems") or [])}
    main_id = settings.get("main_agent") or DEFAULT_MAIN
    if main_id not in by_id:
        warnings["main_missing"] = main_id
        main_id = DEFAULT_MAIN if DEFAULT_MAIN in by_id else (profiles[0]["id"] if profiles else DEFAULT_MAIN)
    main = dict(by_id.get(main_id) or {"id": main_id, "name": main_id, "role": ""})
    owner = None
    if settings.get("owner_name"):
        owner = {"id": OWNER_ID, "name": settings["owner_name"], "role": settings.get("owner_role") or ""}

    placed = {main_id}
    teams: list[dict[str, Any]] = []
    used_ids: set[str] = set()
    for team in settings.get("teams") or []:
        agents = []
        for pid in team["members"]:
            if pid == main_id:
                continue
            if pid not in by_id:
                if pid not in warnings["unknown_members"]:
                    warnings["unknown_members"].append(pid)
                continue
            if pid in placed:
                if pid not in warnings["duplicates"]:
                    warnings["duplicates"].append(pid)
                continue
            placed.add(pid)
            agents.append(dict(by_id[pid]))
        tid = _slug(team["name"]) or "team"
        while tid in used_ids or tid in ("all", "other"):
            tid += "-x"
        used_ids.add(tid)
        teams.append({"id": tid, "name": team["name"], "note": team["note"], "icon": team["icon"],
                      "kind": "team", "agents": agents})
    rest = [dict(p) for p in profiles if p["id"] not in placed]
    if not teams:
        teams = [{"id": "all", "name": "", "note": "", "icon": "", "kind": "all", "agents": rest}]
    elif rest:
        teams.append({"id": "other", "name": "", "note": "", "icon": "", "kind": "other", "agents": rest})
    return {"owner": owner, "main": main, "teams": teams, "warnings": warnings}


def build_aliases(profiles: list[dict[str, str]], has_owner: bool) -> dict[str, str]:
    """Names a card may carry in ``created_by``/``assignee`` mapped to a node id.

    The profile id maps to itself; a unique display first name (``Ada`` -> ``ada``) maps to its
    profile; ``user`` (a card created from the CLI) maps to the owner when there is one.
    """
    aliases: dict[str, str] = {p["id"]: p["id"] for p in profiles}
    seen: dict[str, list[str]] = {}
    for p in profiles:
        key = _slug(p["name"].split()[0]) if p["name"].split() else ""
        if key:
            seen.setdefault(key, []).append(p["id"])
    for key, ids in seen.items():
        if len(ids) == 1 and key not in aliases:
            aliases[key] = ids[0]
    if has_owner:
        aliases.setdefault("user", OWNER_ID)
    return aliases


# -- Kanban boards (read-only) --------------------------------------------------------------------
def open_read_only(db: Path) -> sqlite3.Connection:
    con = sqlite3.connect(f"file:{db}?mode=ro", uri=True, timeout=2)
    con.row_factory = sqlite3.Row
    return con


def board_path(kanban_root: Path, slug: str) -> Path:
    if slug == "default":
        return Path(kanban_root) / "kanban.db"
    return Path(kanban_root) / "kanban" / "boards" / slug / "kanban.db"


def list_boards(kanban_root: Path) -> list[str]:
    """Every board that has a database: ``default`` first, then the board folders by name.

    With no board at all yet, ``["default"]`` (the board Hermes creates on first use)."""
    boards = ["default"] if board_path(kanban_root, "default").is_file() else []
    folder = Path(kanban_root) / "kanban" / "boards"
    if folder.is_dir():
        boards += [p.name for p in sorted(folder.iterdir())
                   if p.is_dir() and SLUG_RE.match(p.name) and p.name != "default" and (p / "kanban.db").is_file()]
    return boards or ["default"]


def active_board(kanban_root: Path) -> str:
    """Same rule as ``hermes kanban boards``: the slug in ``kanban/current``, else ``default``."""
    path = Path(kanban_root) / "kanban" / "current"
    try:
        slug = path.read_text(encoding="utf-8-sig").strip() if path.is_file() else ""
    except (OSError, UnicodeDecodeError):
        slug = ""
    return slug if SLUG_RE.match(slug) else "default"


def _empty_board() -> dict[str, Any]:
    return {"working": {}, "queued": {}, "blocked": {}, "interactions": [], "errors": []}


def read_board(db: Path, slug: str, aliases: dict[str, str], now: float, window_days: int = 30) -> dict[str, Any]:
    """Running cards per agent, queue and blocked counts, and who asked whom inside the window."""
    out = _empty_board()
    if not Path(db).is_file():
        # Hermes creates the default board on first use: before that there is simply nothing running.
        if slug != "default":
            out["errors"].append({"code": "board_not_found", "board": slug})  # never the server path
        return out

    def who(name: str | None) -> str | None:
        return aliases.get(name) if name else None

    try:
        con = open_read_only(Path(db))
    except sqlite3.Error:
        out["errors"].append({"code": "board_unreadable", "board": slug})
        return out
    try:
        for r in con.execute("SELECT id, title, assignee, started_at FROM tasks WHERE status = 'running' "
                             "ORDER BY started_at IS NULL, started_at, id"):
            if (node := who(r["assignee"])):
                out["working"].setdefault(node, []).append(
                    {"id": r["id"], "title": r["title"], "since": r["started_at"], "board": slug})
        for key, states in (("queued", ("ready", "todo")), ("blocked", ("blocked",))):
            marks = ",".join("?" * len(states))
            for r in con.execute(f"SELECT assignee, COUNT(*) AS n FROM tasks WHERE status IN ({marks}) "
                                 "GROUP BY assignee", states):
                if (node := who(r["assignee"])):
                    out[key][node] = out[key].get(node, 0) + r["n"]
        pairs: dict[tuple[str, str], int] = {}
        for r in con.execute("SELECT created_by, assignee FROM tasks WHERE created_at >= ?",
                             (now - window_days * 86400,)):
            a, b = who(r["created_by"]), who(r["assignee"])
            if a and b and a != b:
                pairs[(a, b)] = pairs.get((a, b), 0) + 1
        out["interactions"] = [{"from": a, "to": b, "n": n} for (a, b), n in pairs.items()]
    except sqlite3.Error:
        out = _empty_board()
        out["errors"].append({"code": "board_unreadable", "board": slug})
    finally:
        con.close()
    return out


def read_boards(kanban_root: Path, slugs: list[str], aliases: dict[str, str], now: float) -> dict[str, Any]:
    """``read_board`` over one or more boards, merged."""
    total = _empty_board()
    pairs: dict[tuple[str, str], int] = {}
    for slug in slugs:
        one = read_board(board_path(kanban_root, slug), slug, aliases, now)
        for node, cards in one["working"].items():
            total["working"].setdefault(node, []).extend(cards)
        for key in ("queued", "blocked"):
            for node, n in one[key].items():
                total[key][node] = total[key].get(node, 0) + n
        for item in one["interactions"]:
            pairs[(item["from"], item["to"])] = pairs.get((item["from"], item["to"]), 0) + item["n"]
        total["errors"].extend(one["errors"])
    for cards in total["working"].values():
        cards.sort(key=lambda c: (c["since"] is None, c["since"] or 0, c["id"]))
    total["interactions"] = [{"from": a, "to": b, "n": n}
                             for (a, b), n in sorted(pairs.items(), key=lambda kv: (-kv[1], kv[0]))]
    return total


# -- turns in progress in sessions (each profile's state.db, read-only) ---------------------------
# Hermes writes a lease into ``session_turn_leases`` when a turn starts (Desktop, Telegram, cron, ...),
# renews it while the agent works (300 s TTL) and deletes it when the turn ends. A lease whose
# ``expires_at`` is in the future is a turn in progress, not a time window.
_RE_PLATFORM = re.compile(r"(?:^|:)platform=([a-z0-9_-]+)")
# Kanban turns already light up through the running card; a subagent runs inside its parent's turn
# and its title is the delegated request, which is content and is never shown.
SKIPPED_SOURCES = {"kanban", "subagent"}


def read_turns(root: Path, profile_ids: list[str], now: float | None = None) -> dict[str, Any]:
    """``{sessions: {profile: [{channel, title, since}]}, error}`` (``error`` is ``None`` or
    ``{code: "sessions_unreadable", profiles}``). Reads only the lease and the
    session title; message content is never queried."""
    now = time.time() if now is None else now
    root = Path(root)
    sessions: dict[str, list[dict[str, Any]]] = {}
    unreadable: list[str] = []
    for pid in profile_ids:
        if not SLUG_RE.match(pid):
            continue
        db = root / "state.db" if pid == DEFAULT_MAIN else root / "profiles" / pid / "state.db"
        if not db.is_file():
            continue
        try:
            con = open_read_only(db)
        except sqlite3.Error:
            unreadable.append(pid)
            continue
        try:
            rows = con.execute(
                "SELECT l.holder, l.acquired_at, s.source, s.title FROM session_turn_leases l "
                "LEFT JOIN sessions s ON s.id = l.conversation_id WHERE l.expires_at > ? ORDER BY l.acquired_at",
                (now,),
            ).fetchall()
        except sqlite3.OperationalError as exc:
            if "no such table" not in str(exc):  # an older profile without the tables has no turns
                unreadable.append(pid)
            continue
        except sqlite3.Error:
            unreadable.append(pid)
            continue
        finally:
            con.close()
        for r in rows:
            m = _RE_PLATFORM.search(r["holder"] or "")
            platform = m.group(1) if m else (r["source"] or "")
            if platform in SKIPPED_SOURCES or (r["source"] or "") in SKIPPED_SOURCES:
                continue
            sessions.setdefault(pid, []).append({
                "channel": platform or "session",
                "title": r["title"] or None,
                "since": int(r["acquired_at"]) if r["acquired_at"] is not None else None,
            })
    error = {"code": "sessions_unreadable", "profiles": unreadable} if unreadable else None
    return {"sessions": sessions, "error": error}


def public_settings(settings: dict[str, Any]) -> dict[str, Any]:
    """Settings echoed to the page (a copy: callers must not share the cached config)."""
    return copy.deepcopy({k: v for k, v in settings.items() if k != "problems"})
