"""Agent Org Chart API, mounted by Hermes at ``/api/plugins/agent-org-chart/``. Read-only.

    GET /org?board=<slug|all>  -> the chart (Hermes profiles + plugin settings) and who is working
                                  right now (running Kanban cards and turns in progress in each
                                  profile's sessions), queue, blocked counts and who asked whom (30 days)

Hermes imports this file on its own (spec_from_file_location), so the core is loaded by path.
Nothing here writes: boards and state.db files open with ``mode=ro``; settings are read through
Hermes's config loader and edited only by Hermes (Desktop plugin settings or ``hermes plugins config``).
"""
from __future__ import annotations

import importlib.util
import os
import time
from pathlib import Path
from typing import Any

from fastapi import APIRouter, HTTPException, Query

PLUGIN_ID = "agent-org-chart"
router = APIRouter()
_HERE = Path(__file__).resolve().parent


def _load_core():
    spec = importlib.util.spec_from_file_location("agent_org_chart_core", _HERE / "org_chart_core.py")
    if spec is None or spec.loader is None:
        raise ImportError("org_chart_core.py not found")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


core = _load_core()


def _hermes_root() -> Path:
    """Hermes root (the ``default`` profile); other profiles live in ``profiles/<id>/``."""
    try:
        from hermes_constants import get_default_hermes_root

        return Path(get_default_hermes_root())
    except Exception:  # outside Hermes (tests): HERMES_HOME or ~/.hermes
        return Path(os.environ.get("HERMES_HOME", "~/.hermes")).expanduser()


def _kanban_root() -> Path:
    """Same rule as Hermes (kanban_home): HERMES_KANBAN_HOME, else the Hermes root."""
    pin = os.environ.get("HERMES_KANBAN_HOME", "").strip()
    return Path(pin).expanduser() if pin else _hermes_root()


def _raw_settings() -> Any:
    """``plugins.entries.agent-org-chart.settings`` from the active config.yaml (read-only)."""
    try:
        from hermes_cli.config import load_config_readonly

        config = load_config_readonly() or {}
    except Exception:  # outside Hermes (tests) or an unreadable config: defaults
        return {}
    entry = ((config.get("plugins") or {}).get("entries") or {}).get(PLUGIN_ID) or {}
    return entry.get("settings") if isinstance(entry, dict) else {}


@router.get("/org")
def org(board: str = Query("")) -> dict[str, Any]:
    board = board.strip().lower()
    if board and board != core.ALL_BOARDS and not core.SLUG_RE.match(board):
        raise HTTPException(status_code=422, detail="invalid board")
    now = time.time()
    settings = core.normalize_settings(_raw_settings())
    root, kroot = _hermes_root(), _kanban_root()
    profiles = core.read_profiles(root)
    chart = core.build_chart(profiles, settings)
    available = core.list_boards(kroot)
    chosen = board or settings["board"] or core.active_board(kroot)
    slugs = available if chosen == core.ALL_BOARDS else [chosen]
    aliases = core.build_aliases(profiles, chart["owner"] is not None)
    state = core.read_boards(kroot, slugs, aliases, now)
    turns = core.read_turns(root, [p["id"] for p in profiles], now=now)
    return {
        "chart": chart,
        "settings": core.public_settings(settings),
        "board": chosen,
        "boards": available,
        "now": int(now),
        "working": state["working"],
        "queued": state["queued"],
        "blocked": state["blocked"],
        "interactions": state["interactions"],
        "error": "; ".join(state["errors"]) or None,
        "sessions": turns["sessions"],
        "sessions_error": turns["error"],
    }
