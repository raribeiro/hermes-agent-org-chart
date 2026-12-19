"""The /org route answers with the chart and the board state, and refuses odd board names."""
from __future__ import annotations

import importlib.util
import sys
import types
from pathlib import Path

from conftest import make_board, make_state
from fastapi import FastAPI
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
PREFIX = "/api/plugins/agent-org-chart"


def _api(monkeypatch, home, settings=None):
    spec = importlib.util.spec_from_file_location("agent_org_chart_api_test", ROOT / "dashboard" / "plugin_api.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    monkeypatch.setattr(mod, "_hermes_root", lambda: home)
    monkeypatch.setattr(mod, "_raw_settings", lambda: settings or {})
    monkeypatch.delenv("HERMES_KANBAN_HOME", raising=False)
    app = FastAPI()
    app.include_router(mod.router, prefix=PREFIX)
    return TestClient(app)


def test_zero_config(monkeypatch, home, now):
    make_board(home / "kanban.db", [("t_1", "Write docs", "ada", "running", "atlas", now, now)])
    make_state(home / "state.db", [("s1", "pid=1:platform=telegram", now, now + 300)], [("s1", "telegram", "Inbox")])
    body = _api(monkeypatch, home).get(PREFIX + "/org").json()
    assert body["board"] == "default"
    assert body["boards"] == ["default"]
    assert body["chart"]["owner"] is None
    assert body["chart"]["main"]["name"] == "Atlas"
    assert [t["kind"] for t in body["chart"]["teams"]] == ["all"]
    assert len(body["chart"]["teams"][0]["agents"]) == 5
    assert body["working"]["ada"][0]["title"] == "Write docs"
    assert body["sessions"]["default"][0] == {"channel": "telegram", "title": "Inbox", "since": int(now)}
    assert body["interactions"] == [{"from": "default", "to": "ada", "n": 1}]
    assert body["errors"] == [] and body["sessions_error"] is None
    assert body["settings"]["language"] == "en"


def test_settings_board_and_teams(monkeypatch, home, now):
    make_board(home / "kanban" / "boards" / "lab" / "kanban.db", [("t_9", "Fly", "margaret", "running", "user", now, now)])
    settings = {"owner_name": "Sam", "board": "lab", "language": "pt-BR",
                "teams": [{"name": "Space", "members": ["margaret"]}]}
    body = _api(monkeypatch, home, settings).get(PREFIX + "/org").json()
    assert body["board"] == "lab"
    assert body["chart"]["owner"]["name"] == "Sam"
    assert [t["name"] or t["kind"] for t in body["chart"]["teams"]] == ["Space", "other"]
    assert body["interactions"] == [{"from": "@owner", "to": "margaret", "n": 1}]
    assert body["settings"]["language"] == "pt-BR"


def test_query_overrides_board_and_all_merges(monkeypatch, home, now):
    make_board(home / "kanban.db", [("t_1", "A", "ada", "running", "grace", now, now)])
    make_board(home / "kanban" / "boards" / "lab" / "kanban.db", [("t_2", "B", "linus", "running", "grace", now, now)])
    client = _api(monkeypatch, home, {"board": "lab"})
    assert set(client.get(PREFIX + "/org").json()["working"]) == {"linus"}
    body = client.get(PREFIX + "/org", params={"board": "all"}).json()
    assert body["board"] == "all"
    assert set(body["working"]) == {"ada", "linus"}


def test_active_board_is_the_default(monkeypatch, home, now):
    make_board(home / "kanban" / "boards" / "lab" / "kanban.db", [])
    (home / "kanban" / "current").write_text("lab", encoding="utf-8")
    assert _api(monkeypatch, home).get(PREFIX + "/org").json()["board"] == "lab"


def test_invalid_board(monkeypatch, home):
    r = _api(monkeypatch, home).get(PREFIX + "/org", params={"board": "../etc"})
    assert r.status_code == 422


def test_missing_board_is_a_readable_error(monkeypatch, home):
    body = _api(monkeypatch, home).get(PREFIX + "/org", params={"board": "nope"}).json()
    assert body["errors"] == [{"code": "board_not_found", "board": "nope"}]


def _plain_api():
    spec = importlib.util.spec_from_file_location("agent_org_chart_api_cfg", ROOT / "dashboard" / "plugin_api.py")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def test_settings_come_from_the_plugin_entry_in_hermes_config(monkeypatch):
    config = {"plugins": {"entries": {"agent-org-chart": {"settings": {"owner_name": "Sam"}},
                                      "other-plugin": {"settings": {"owner_name": "No"}}}}}
    fake = types.ModuleType("hermes_cli.config")
    fake.load_config_readonly = lambda: config
    package = types.ModuleType("hermes_cli")
    package.config = fake
    monkeypatch.setitem(sys.modules, "hermes_cli", package)
    monkeypatch.setitem(sys.modules, "hermes_cli.config", fake)
    assert _plain_api()._raw_settings() == {"owner_name": "Sam"}


def test_settings_default_when_hermes_config_is_unavailable(monkeypatch):
    monkeypatch.setitem(sys.modules, "hermes_cli", None)
    assert _plain_api()._raw_settings() == {}
