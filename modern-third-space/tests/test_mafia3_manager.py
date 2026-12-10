"""Parser and haptic mapping tests for the Mafia III log tail."""

import time

from modern_third_space.server.mafia3_manager import (
    Mafia3Manager,
    map_event_to_haptics,
    parse_haptics_line,
)
from modern_third_space.vest.cell_layout import ALL_CELLS, Cell


def test_parse_gun_fire_line():
    event = parse_haptics_line(
        "[TSCHaptics] gun_fire weapon=rev_mast_phoenix_gold clip=5 shots=1"
    )
    assert event is not None
    assert event.type == "gun_fire"
    assert event.params["weapon"] == "rev_mast_phoenix_gold"
    assert event.params["clip"] == 5
    assert event.params["shots"] == 1


def test_parse_ignores_probe_dumps():
    assert parse_haptics_line("weapon=empty clip=0 ammo=nil") is None
    assert parse_haptics_line("fail InventoryGetAmmo Missing adaptor arguments.") is None


def test_gun_fire_pulses_upper_chest_once_per_shot():
    event = parse_haptics_line("[TSCHaptics] gun_fire weapon=rev_mast_phoenix_gold clip=2 shots=4")
    pulses = map_event_to_haptics(event)
    assert pulses == [
        (Cell.FRONT_UPPER_LEFT, 6),
        (Cell.FRONT_UPPER_RIGHT, 6),
        (Cell.FRONT_UPPER_LEFT, 6),
        (Cell.FRONT_UPPER_RIGHT, 6),
        (Cell.FRONT_UPPER_LEFT, 6),
        (Cell.FRONT_UPPER_RIGHT, 6),
        (Cell.FRONT_UPPER_LEFT, 6),
        (Cell.FRONT_UPPER_RIGHT, 6),
    ]
    assert all(0 <= cell <= 7 for cell, _speed in pulses)


def test_status_lines_do_not_pulse():
    for kind in ("loaded", "ready", "critical_end"):
        event = parse_haptics_line(f"[TSCHaptics] {kind}")
        assert map_event_to_haptics(event) == []


def test_death_uses_every_cell():
    event = parse_haptics_line("[TSCHaptics] death")
    cells = [cell for cell, _speed in map_event_to_haptics(event)]
    assert set(cells) == set(ALL_CELLS)


def test_watcher_reads_a_line_appended_after_start(tmp_path):
    log_path = tmp_path / "tsc_mafia3_haptics.log"
    log_path.write_text("old probe line\n", encoding="utf-8")
    seen = []

    manager = Mafia3Manager(on_game_event=lambda kind, params: seen.append((kind, params)))
    ok, error = manager.start(log_path=str(log_path))
    assert ok, error
    try:
        with log_path.open("a", encoding="utf-8") as handle:
            handle.write("[TSCHaptics] gun_fire weapon=rev_mast_phoenix_gold clip=5 shots=1\n")
        deadline = time.time() + 2
        while time.time() < deadline and not seen:
            time.sleep(0.05)
        assert seen == [("gun_fire", {"weapon": "rev_mast_phoenix_gold", "clip": 5, "shots": 1})]
    finally:
        manager.stop()


def test_disabled_gun_fire_still_reaches_the_event_log(tmp_path):
    log_path = tmp_path / "tsc_mafia3_haptics.log"
    log_path.write_text("", encoding="utf-8")
    pulses = []
    seen = []
    manager = Mafia3Manager(
        on_game_event=lambda kind, params: seen.append(kind),
        on_trigger=lambda cell, speed: pulses.append((cell, speed)),
    )
    ok, error = manager.start(
        log_path=str(log_path),
        enabled_events={"gun_fire": False},
    )
    assert ok, error
    try:
        with log_path.open("a", encoding="utf-8") as handle:
            handle.write("[TSCHaptics] gun_fire weapon=rev_mast_phoenix_gold clip=4 shots=1\n")
        deadline = time.time() + 2
        while time.time() < deadline and not seen:
            time.sleep(0.05)
        assert seen == ["gun_fire"]
        assert pulses == []
    finally:
        manager.stop()
