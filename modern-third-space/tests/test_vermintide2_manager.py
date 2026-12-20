"""Unit tests for Vermintide 2 haptic mapping and TCP event handling."""

from modern_third_space.server.vermintide2_manager import (
    DEFAULT_ENABLED_EVENTS,
    Vermintide2Event,
    Vermintide2Manager,
    cells_for_hit_angle,
    classify_weapon,
    map_event_to_haptics,
    normalize_enabled_events,
)
from modern_third_space.vest.cell_layout import ALL_CELLS, LEFT_SIDE, Cell


def test_classify_weapon_families():
    assert classify_weapon("es_handgun") == "handgun_fire"
    assert classify_weapon("dr_shotgun") == "shotgun_fire"
    assert classify_weapon("wh_crossbow") == "crossbow_fire"
    assert classify_weapon("we_longbow") == "bow_fire"
    assert classify_weapon("bw_skullstaff_beam") == "beam_fire"
    assert classify_weapon("drakegun") == "flamer_fire"


def test_block_feedback_defaults_off():
    assert DEFAULT_ENABLED_EVENTS["block"] is False
    assert DEFAULT_ENABLED_EVENTS["perfect_block"] is False
    assert DEFAULT_ENABLED_EVENTS["guard_broken"] is False
    assert DEFAULT_ENABLED_EVENTS["player_hit"] is True


def test_normalize_enabled_events_keeps_optional_off():
    enabled = normalize_enabled_events({"block": True, "handgun_fire": False})
    assert enabled["block"] is True
    assert enabled["handgun_fire"] is False
    assert enabled["perfect_block"] is False


def test_player_hit_front_and_left():
    assert cells_for_hit_angle(0) == [Cell.FRONT_UPPER_LEFT, Cell.FRONT_UPPER_RIGHT]
    assert cells_for_hit_angle(90) == list(LEFT_SIDE)


def test_block_uses_front_and_arms():
    commands = map_event_to_haptics(Vermintide2Event(type="block"))
    cells = {cell for cell, _speed in commands}
    assert Cell.FRONT_UPPER_LEFT in cells
    assert Cell.FRONT_UPPER_RIGHT in cells


def test_perfect_block_is_stronger_than_block():
    block = max(speed for _cell, speed in map_event_to_haptics(Vermintide2Event(type="block")))
    perfect = max(
        speed for _cell, speed in map_event_to_haptics(Vermintide2Event(type="perfect_block"))
    )
    assert perfect > block


def test_death_uses_all_cells():
    cells = {cell for cell, _speed in map_event_to_haptics(Vermintide2Event(type="death"))}
    assert cells == set(ALL_CELLS)


def test_disabled_block_is_logged_but_not_triggered():
    triggered = []
    manager = Vermintide2Manager(on_trigger=lambda cell, speed: triggered.append((cell, speed)))
    manager.start()
    assert manager.process_event("block") is True
    assert triggered == []
    manager.stop()


def test_enabled_block_triggers_vest():
    triggered = []
    manager = Vermintide2Manager(on_trigger=lambda cell, speed: triggered.append((cell, speed)))
    manager.start(enabled_events={"block": True})
    assert manager.process_event("block") is True
    assert triggered
    manager.stop()


def test_timed_block_uses_perfect_block_toggle():
    triggered = []
    manager = Vermintide2Manager(on_trigger=lambda cell, speed: triggered.append((cell, speed)))
    manager.start(enabled_events={"perfect_block": True})
    assert manager.process_event("timed_block") is True
    assert triggered
    manager.stop()


def test_events_ignored_until_started():
    manager = Vermintide2Manager()
    assert manager.process_event("player_hit") is False
