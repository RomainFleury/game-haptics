"""Unit tests for Darktide haptic mapping and TCP event handling."""

from modern_third_space.server.darktide_manager import (
    DEFAULT_ENABLED_EVENTS,
    DarktideEvent,
    DarktideManager,
    cells_for_hit_angle,
    classify_weapon,
    map_event_to_haptics,
    normalize_enabled_events,
)
from modern_third_space.vest.cell_layout import ALL_CELLS, LEFT_SIDE, Cell


def test_classify_weapon_families():
    assert classify_weapon("autogun_p1_m1") == "rifle_fire"
    assert classify_weapon("combatshotgun_p1_m1") == "shotgun_fire"
    assert classify_weapon("plasmagun_p1_m1") == "plasma_fire"
    assert classify_weapon("flamer_p1_m1") == "flamer_fire"
    assert classify_weapon("autopistol_p1_m1") == "gun_fire"
    assert classify_weapon("agripinaa_autogun") == "rifle_fire"


def test_block_feedback_defaults_off():
    assert DEFAULT_ENABLED_EVENTS["block"] is False
    assert DEFAULT_ENABLED_EVENTS["perfect_block"] is False
    assert DEFAULT_ENABLED_EVENTS["guard_broken"] is False
    assert DEFAULT_ENABLED_EVENTS["player_hit"] is True


def test_normalize_enabled_events_keeps_optional_off():
    enabled = normalize_enabled_events({"block": True, "gun_fire": False})
    assert enabled["block"] is True
    assert enabled["gun_fire"] is False
    assert enabled["perfect_block"] is False


def test_player_hit_front_and_left():
    assert cells_for_hit_angle(0) == [Cell.FRONT_UPPER_LEFT, Cell.FRONT_UPPER_RIGHT]
    assert cells_for_hit_angle(90) == list(LEFT_SIDE)


def test_block_uses_front_and_arms():
    commands = map_event_to_haptics(DarktideEvent(type="block"))
    cells = {cell for cell, _speed in commands}
    assert Cell.FRONT_UPPER_LEFT in cells
    assert Cell.FRONT_UPPER_RIGHT in cells


def test_perfect_block_is_stronger_than_block():
    block = max(speed for _cell, speed in map_event_to_haptics(DarktideEvent(type="block")))
    perfect = max(speed for _cell, speed in map_event_to_haptics(DarktideEvent(type="perfect_block")))
    assert perfect > block


def test_death_uses_all_cells():
    cells = {cell for cell, _speed in map_event_to_haptics(DarktideEvent(type="death"))}
    assert cells == set(ALL_CELLS)


def test_disabled_block_is_logged_but_not_triggered():
    triggered = []
    manager = DarktideManager(on_trigger=lambda cell, speed: triggered.append((cell, speed)))
    manager.start()
    assert manager.process_event("block") is True
    assert triggered == []
    manager.stop()


def test_enabled_block_triggers_vest():
    triggered = []
    manager = DarktideManager(on_trigger=lambda cell, speed: triggered.append((cell, speed)))
    manager.start(enabled_events={"block": True})
    assert manager.process_event("block") is True
    assert triggered
    manager.stop()


def test_events_ignored_until_started():
    manager = DarktideManager()
    assert manager.process_event("player_hit", angle=0) is False


def test_gun_fire_classifies_shotgun_and_pulses_recoil():
    recoils = []
    manager = DarktideManager(on_recoil=lambda duration: recoils.append(duration))
    manager.start()
    assert manager.process_event("gun_fire", weapon="combatshotgun_p1_m1") is True
    assert manager.last_event_type == "shotgun_fire"
    assert recoils
    manager.stop()
