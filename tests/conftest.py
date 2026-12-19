"""Shared fixtures: a throwaway Hermes home with fictional profiles, boards and session leases."""
from __future__ import annotations

import sqlite3
import sys
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "dashboard"))

PROFILES = {
    "ada": "Ada · Data engineer",
    "grace": "Grace · Compiler expert",
    "linus": "Linus",
    "margaret": "Margaret · Flight software",
    "alan": "",
}


def make_board(path: Path, rows: list[tuple]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(path)
    con.executescript(
        "CREATE TABLE tasks (id TEXT, title TEXT, assignee TEXT, status TEXT, created_by TEXT,"
        " created_at INTEGER, started_at INTEGER);"
    )
    con.executemany("INSERT INTO tasks VALUES (?,?,?,?,?,?,?)", rows)
    con.commit()
    con.close()


def make_state(path: Path, leases: list[tuple], sessions: list[tuple]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    con = sqlite3.connect(path)
    con.executescript(
        "CREATE TABLE session_turn_leases (conversation_id TEXT, holder TEXT, acquired_at REAL, expires_at REAL);"
        "CREATE TABLE sessions (id TEXT, source TEXT, title TEXT);"
    )
    con.executemany("INSERT INTO session_turn_leases VALUES (?,?,?,?)", leases)
    con.executemany("INSERT INTO sessions VALUES (?,?,?)", sessions)
    con.commit()
    con.close()


@pytest.fixture
def home(tmp_path: Path) -> Path:
    """Hermes root: default profile ("Atlas") plus five fictional profiles."""
    (tmp_path / "profile.yaml").write_text('display_name: "Atlas"\n', encoding="utf-8")
    for pid, display in PROFILES.items():
        folder = tmp_path / "profiles" / pid
        folder.mkdir(parents=True)
        if display:
            (folder / "profile.yaml").write_text(f'description: "x"\ndisplay_name: "{display}"\n', encoding="utf-8")
    (tmp_path / "profiles" / ".hidden").mkdir()
    (tmp_path / "profiles" / "Bad Name").mkdir()
    return tmp_path


@pytest.fixture
def now() -> float:
    return float(int(time.time()))
