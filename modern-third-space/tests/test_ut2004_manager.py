"""Unit tests for Unreal Tournament 2004 haptic mapping and TCP event handling."""

from modern_third_space.server.ut2004_manager import (
    DEFAULT_ENABLED_EVENTS,
    UT2004Event,
    UT2004Manager,
    cells_for_hit_angle,
    map_event_to_haptics,
    normalize_enabled_events,
    recoil_key_for_weapon,
)
from modern_third_space.vest.cell_layout import LEFT_SIDE, RIGHT_SIDE, Cell


def test_normalize_enabled_events_defaults_all_on():
    assert normalize_enabled_events(None) == DEFAULT_ENABLED_EVENTS
    partial = normalize_enabled_events({"gun_fire": False})
    assert partial["gun_fire"] is False
    assert partial["player_hit"] is True
    assert partial["death"] is True


def test_gun_fire_uses_front_upper():
    event = UT2004Event(type="gun_fire", params={"weapon": "XWeapons.AssaultRifle"})
    cells = {cell for cell, _speed in map_event_to_haptics(event)}
    assert cells == {Cell.FRONT_UPPER_LEFT, Cell.FRONT_UPPER_RIGHT}


def test_player_hit_front_angle():
    event = UT2004Event(type="player_hit", params={"angle": 0.0})
    cells = {cell for cell, _speed in map_event_to_haptics(event)}
    assert cells == {Cell.FRONT_UPPER_LEFT, Cell.FRONT_UPPER_RIGHT}


def test_player_hit_left_angle():
    event = UT2004Event(type="player_hit", params={"angle": 90.0})
    cells = {cell for cell, _speed in map_event_to_haptics(event)}
    assert cells == set(LEFT_SIDE)


def test_player_hit_right_angle():
    event = UT2004Event(type="player_hit", params={"angle": 270.0})
    cells = {cell for cell, _speed in map_event_to_haptics(event)}
    assert cells == set(RIGHT_SIDE)


def test_player_hit_back_angle():
    assert set(cells_for_hit_angle(180.0)) == {Cell.BACK_UPPER_LEFT, Cell.BACK_UPPER_RIGHT}


def test_player_hit_scales_intensity():
    event = UT2004Event(type="player_hit", params={"angle": 0.0, "intensity": 1.0})
    commands = map_event_to_haptics(event)
    assert all(speed == 9 for _cell, speed in commands)


def test_death_uses_all_cells():
    event = UT2004Event(type="death")
    cells = {cell for cell, speed in map_event_to_haptics(event)}
    assert cells == set(range(8))
    assert all(speed == 10 for _cell, speed in map_event_to_haptics(event))


def test_unknown_event_maps_to_nothing():
    event = UT2004Event(type="hello")
    assert map_event_to_haptics(event) == []


def test_weapon_recoil_keys():
    assert recoil_key_for_weapon("XWeapons.AssaultRifle") == "rifle"
    assert recoil_key_for_weapon("XWeapons.Minigun") == "rifle"
    assert recoil_key_for_weapon("XWeapons.LinkGun") == "rifle"
    assert recoil_key_for_weapon("XWeapons.ShockRifle") == "rifle"
    assert recoil_key_for_weapon("XWeapons.SniperRifle") == "rifle"
    assert recoil_key_for_weapon("XWeapons.FlakCannon") == "shotgun"
    assert recoil_key_for_weapon("XWeapons.RocketLauncher") == "shotgun"
    assert recoil_key_for_weapon("XWeapons.BioRifle") == "pistol"
    assert recoil_key_for_weapon("assault") == "rifle"
    assert recoil_key_for_weapon("shotgun") == "shotgun"
    assert recoil_key_for_weapon("pistol") == "pistol"


def test_process_event_ignored_until_started():
    triggers = []
    manager = UT2004Manager(on_trigger=lambda cell, speed: triggers.append((cell, speed)))
    assert manager.process_event("gun_fire", weapon="assault") is False
    assert triggers == []
    assert manager.events_received == 0


def test_vest_gun_fire_independent_of_solenoid():
    triggers = []
    recoils = []
    manager = UT2004Manager(
        on_trigger=lambda cell, speed: triggers.append((cell, speed)),
        on_recoil=lambda ms: recoils.append(ms),
    )
    manager.start(
        solenoid_recoil={"enabled": True, "duration_ms": 40},
        enabled_events={"gun_fire": False},
    )

    assert manager.process_event("gun_fire", weapon="XWeapons.AssaultRifle") is True
    assert triggers == []
    assert recoils
    assert manager.process_event("player_hit", angle=90.0, intensity=0.5, damage=35) is True
    assert len(triggers) > 0


def test_solenoid_off_still_triggers_vest_gun_fire():
    triggers = []
    recoils = []
    manager = UT2004Manager(
        on_trigger=lambda cell, speed: triggers.append((cell, speed)),
        on_recoil=lambda ms: recoils.append(ms),
    )
    manager.start(
        solenoid_recoil={"enabled": False, "duration_ms": 40},
        enabled_events={"gun_fire": True},
    )

    assert manager.process_event("gun_fire", weapon="pistol") is True
    assert len(triggers) > 0
    assert recoils == []


def test_shotgun_recoil_longer_than_pistol():
    recoils = []
    manager = UT2004Manager(on_recoil=lambda ms: recoils.append(ms))
    manager.start(solenoid_recoil={"enabled": True, "duration_ms": 40})
    assert manager.process_event("gun_fire", weapon="pistol") is True
    manager._last_recoil_ts = 0.0
    assert manager.process_event("gun_fire", weapon="XWeapons.FlakCannon") is True
    assert recoils[1] > recoils[0]


def test_rapid_fire_debounces_recoil_but_keeps_events():
    recoils = []
    events = []
    manager = UT2004Manager(
        on_game_event=lambda name, params: events.append(name),
        on_recoil=lambda ms: recoils.append(ms),
    )
    manager.start(solenoid_recoil={"enabled": True, "duration_ms": 40})
    assert manager.process_event("gun_fire", weapon="XWeapons.Minigun") is True
    assert manager.process_event("gun_fire", weapon="XWeapons.Minigun") is True
    assert events == ["gun_fire", "gun_fire"]
    assert len(recoils) == 1


def test_shield_gun_skips_solenoid():
    recoils = []
    manager = UT2004Manager(on_recoil=lambda ms: recoils.append(ms))
    manager.start(solenoid_recoil={"enabled": True, "duration_ms": 40})
    assert manager.process_event("gun_fire", weapon="XWeapons.ShieldGun") is True
    assert recoils == []
