"""Core: profiles, settings, chart building, boards and session leases."""
from __future__ import annotations

import os
import sqlite3
from pathlib import Path

import org_chart_core as core
import pytest
from conftest import make_board, make_state

ROOT = Path(__file__).resolve().parent.parent


# -- profiles -------------------------------------------------------------------------------------
def test_profiles_default_first_then_by_name(home):
    profiles = core.read_profiles(home)
    assert [p["id"] for p in profiles] == ["default", "ada", "alan", "grace", "linus", "margaret"]
    by_id = {p["id"]: p for p in profiles}
    assert by_id["default"] == {"id": "default", "name": "Atlas", "role": ""}
    assert by_id["ada"] == {"id": "ada", "name": "Ada", "role": "Data engineer"}
    assert by_id["linus"]["role"] == ""
    assert by_id["alan"]["name"] == "alan"  # no profile.yaml: the id is the name


def test_profiles_on_empty_root(tmp_path):
    assert core.read_profiles(tmp_path) == [{"id": "default", "name": "default", "role": ""}]


# -- settings -------------------------------------------------------------------------------------
def test_settings_defaults():
    s = core.normalize_settings(None)
    assert s == {"owner_name": "", "owner_role": "", "main_agent": "default", "board": "", "language": "en",
                 "teams": [], "problems": []}


@pytest.mark.parametrize("raw, problem", [
    ({"main_agent": "../x"}, {"code": "main_agent_invalid", "value": "../x", "fallback": "default"}),
    ({"board": "a/b"}, {"code": "board_invalid", "value": "a/b"}),
    ({"language": "fr"}, {"code": "language_invalid", "value": "fr", "allowed": ["en", "pt-BR", "auto"]}),
    ({"teams": "Research"}, {"code": "teams_not_list"}),
    ({"teams": [{"name": "R"}]}, {"code": "team_invalid", "index": 0}),
    ({"teams": [{"name": "R", "members": ["ada", "../etc", 3]}]}, {"code": "team_bad_members", "index": 0, "team": "R"}),
    ({"teams": [{"name": f"T{i}", "members": []} for i in range(51)]}, {"code": "teams_truncated", "max": 50}),
])
def test_bad_settings_fall_back_and_are_reported_as_codes(raw, problem):
    """Problems carry a code and parameters, never English text: the page translates them."""
    s = core.normalize_settings(raw)
    assert s["problems"] == [problem]
    assert s["main_agent"] == "default"


def test_settings_teams_kept_in_order():
    s = core.normalize_settings({"teams": [{"name": " Research ", "members": ["ada", "grace"], "icon": "R", "note": "n"},
                                           {"name": "Ops", "members": []}], "board": "ALL"})
    assert s["board"] == "all"
    assert s["teams"] == [{"name": "Research", "note": "n", "icon": "R", "members": ["ada", "grace"]},
                          {"name": "Ops", "note": "", "icon": "", "members": []}]


# -- chart ----------------------------------------------------------------------------------------
def test_zero_config_puts_everyone_under_the_main_agent(home):
    chart = core.build_chart(core.read_profiles(home), core.normalize_settings({}))
    assert chart["owner"] is None
    assert chart["main"]["id"] == "default"
    assert len(chart["teams"]) == 1 and chart["teams"][0]["kind"] == "all"
    assert [a["id"] for a in chart["teams"][0]["agents"]] == ["ada", "alan", "grace", "linus", "margaret"]


def test_teams_owner_and_other_group(home):
    settings = core.normalize_settings({
        "owner_name": "Sam", "owner_role": "Founder", "main_agent": "grace",
        "teams": [{"name": "Data", "members": ["ada", "ghost", "grace"]},
                  {"name": "Space", "members": ["margaret", "ada"]}],
    })
    chart = core.build_chart(core.read_profiles(home), settings)
    assert chart["owner"] == {"id": core.OWNER_ID, "name": "Sam", "role": "Founder"}
    assert chart["main"]["id"] == "grace"
    assert [(t["id"], t["kind"], [a["id"] for a in t["agents"]]) for t in chart["teams"]] == [
        ("data", "team", ["ada"]),
        ("space", "team", ["margaret"]),
        ("other", "other", ["default", "alan", "linus"]),
    ]
    assert chart["warnings"]["unknown_members"] == ["ghost"]
    assert chart["warnings"]["duplicates"] == ["ada"]


def test_missing_main_agent_falls_back_to_default(home):
    chart = core.build_chart(core.read_profiles(home), core.normalize_settings({"main_agent": "nobody"}))
    assert chart["main"]["id"] == "default"
    assert chart["warnings"]["main_missing"] == "nobody"


def test_team_ids_are_unique(home):
    s = core.normalize_settings({"teams": [{"name": "A", "members": []}, {"name": "a", "members": []},
                                           {"name": "Other", "members": []}]})
    ids = [t["id"] for t in core.build_chart(core.read_profiles(home), s)["teams"]]
    assert len(ids) == len(set(ids))


def test_aliases(home):
    aliases = core.build_aliases(core.read_profiles(home), has_owner=True)
    assert aliases["ada"] == "ada"
    assert aliases["atlas"] == "default"  # cards created as the main agent's display name
    assert aliases["user"] == core.OWNER_ID
    assert "user" not in core.build_aliases(core.read_profiles(home), has_owner=False)


# -- boards ---------------------------------------------------------------------------------------
def test_read_board(home, now):
    db = home / "kanban" / "boards" / "lab" / "kanban.db"
    make_board(db, [
        ("t_1", "Build X", "ada", "running", "atlas", now, now - 120),
        ("t_2", "Queue", "ada", "ready", "user", now, None),
        ("t_3", "Wait", "grace", "blocked", "ada", now, None),
        ("t_4", "Old", "grace", "done", "ada", now - 40 * 86400, None),
        ("t_5", "Ghost", "nobody", "running", "user", now, now),
    ])
    aliases = core.build_aliases(core.read_profiles(home), has_owner=True)
    out = core.read_board(db, "lab", aliases, now)
    assert out["working"] == {"ada": [{"id": "t_1", "title": "Build X", "since": now - 120, "board": "lab"}]}
    assert out["queued"] == {"ada": 1}
    assert out["blocked"] == {"grace": 1}
    assert sorted((i["from"], i["to"]) for i in out["interactions"]) == [
        ("@owner", "ada"), ("ada", "grace"), ("default", "ada")]
    assert out["errors"] == []


def test_missing_board_never_leaks_the_path(home, now):
    out = core.read_board(home / "nope" / "kanban.db", "nope", {}, now)
    assert out["errors"] == [{"code": "board_not_found", "board": "nope"}]
    assert str(home) not in str(out["errors"])


def test_unreadable_board_is_a_code_without_sqlite_text(home, now):
    bad = home / "kanban.db"
    bad.write_bytes(b"not a database at all, just bytes" * 10)
    out = core.read_board(bad, "default", {}, now)
    assert out["errors"] == [{"code": "board_unreadable", "board": "default"}]


def test_default_board_not_created_yet_is_not_an_error(home, now):
    out = core.read_board(home / "kanban.db", "default", {}, now)
    assert out["errors"] == [] and out["working"] == {}


def test_board_is_opened_read_only(home, now):
    db = home / "kanban.db"
    make_board(db, [])
    con = core.open_read_only(db)
    with pytest.raises(sqlite3.OperationalError):
        con.execute("INSERT INTO tasks VALUES ('x','x','x','x','x',1,1)")
    con.close()


def test_list_and_merge_boards(home, now):
    assert core.list_boards(home) == ["default"]
    make_board(home / "kanban.db", [("t_1", "A", "ada", "running", "grace", now, now)])
    make_board(home / "kanban" / "boards" / "lab" / "kanban.db", [("t_2", "B", "ada", "running", "grace", now, now - 5)])
    (home / "kanban" / "boards" / "empty").mkdir()
    assert core.list_boards(home) == ["default", "lab"]
    aliases = core.build_aliases(core.read_profiles(home), has_owner=False)
    out = core.read_boards(home, ["default", "lab"], aliases, now)
    assert [c["id"] for c in out["working"]["ada"]] == ["t_2", "t_1"]
    assert out["interactions"] == [{"from": "grace", "to": "ada", "n": 2}]


def test_active_board(home):
    assert core.active_board(home) == "default"
    (home / "kanban").mkdir()
    (home / "kanban" / "current").write_text("lab\n", encoding="utf-8")
    assert core.active_board(home) == "lab"
    (home / "kanban" / "current").write_text("../x", encoding="utf-8")
    assert core.active_board(home) == "default"


# -- session leases -------------------------------------------------------------------------------
def test_turns(home, now):
    make_state(home / "state.db",
               [("s1", "pid=1:platform=desktop", now - 60, now + 240),
                ("s2", "pid=1:platform=kanban", now, now + 300),
                ("s3", "pid=1:platform=telegram", now - 900, now - 600),
                ("s4", "pid=1", now, now + 300)],
               [("s1", "desktop", "Plan the week"), ("s2", "kanban", "t_1"), ("s4", "subagent", "Subagent: secret goal")])
    make_state(home / "profiles" / "ada" / "state.db", [("a1", "x:platform=cron", now, now + 300)], [("a1", "cron", None)])
    (home / "profiles" / "grace" / "state.db").write_bytes(b"")  # no tables: no turns, no error
    out = core.read_turns(home, ["default", "ada", "grace", "linus"], now=now)
    assert out == {"sessions": {"default": [{"channel": "desktop", "title": "Plan the week", "since": int(now - 60)}],
                                "ada": [{"channel": "cron", "title": None, "since": int(now)}]},
                   "error": None}


def test_unreadable_state_is_reported_by_profile_only(home, now):
    bad = home / "profiles" / "ada" / "state.db"
    bad.write_bytes(b"not a database at all, just bytes" * 10)
    out = core.read_turns(home, ["ada"], now=now)
    assert out["sessions"] == {}
    assert out["error"] == {"code": "sessions_unreadable", "profiles": ["ada"]}


def test_public_settings_is_a_copy():
    s = core.normalize_settings({"teams": [{"name": "A", "members": ["ada"]}]})
    pub = core.public_settings(s)
    pub["teams"][0]["members"].append("x")
    assert s["teams"][0]["members"] == ["ada"]
    assert "problems" not in pub


# -- repository hygiene ---------------------------------------------------------------------------
def _files():
    for path in ROOT.rglob("*"):
        if path.is_file() and not any(part in {".git", ".venv", "__pycache__", ".pytest_cache", ".ruff_cache",
                                                "node_modules"} for part in path.parts):
            yield path


def test_no_em_dash_anywhere():
    dash = "\u2014"
    hits = [str(p.relative_to(ROOT)) for p in _files()
            if p.suffix not in {".png", ".jpg"} and dash in p.read_text(encoding="utf-8", errors="ignore")]
    assert hits == []


def test_no_absolute_server_paths():
    needle = os.sep + "opt" + os.sep + "data"
    hits = [str(p.relative_to(ROOT)) for p in _files()
            if p.suffix not in {".png", ".jpg"} and needle in p.read_text(encoding="utf-8", errors="ignore")]
    assert hits == []
