"""Unit tests for Call of Juarez Bound in Blood manager."""

from modern_third_space.server.coj2_manager import (
    Coj2Manager,
    DEFAULT_ENABLED_EVENTS,
    normalize_enabled_events,
)


def test_normalize_enabled_events_defaults_all_on():
    assert normalize_enabled_events(None) == DEFAULT_ENABLED_EVENTS
    partial = normalize_enabled_events({"gun_fire": False})
    assert partial["gun_fire"] is False
    assert partial["player_hit"] is True
    assert partial["death"] is True


def test_vest_gun_fire_independent_of_solenoid():
    triggers = []
    recoils = []
    manager = Coj2Manager(
        on_trigger=lambda cell, speed: triggers.append((cell, speed)),
        on_recoil=lambda ms: recoils.append(ms),
    )
    manager.start(
        solenoid_recoil={"enabled": True, "duration_ms": 40},
        enabled_events={"gun_fire": False},
    )

    assert manager.process_event("gun_fire") is True
    assert triggers == []
    assert recoils == [40]

    assert manager.process_event("player_hit") is True
    assert len(triggers) > 0


def test_solenoid_off_still_triggers_vest_gun_fire():
    triggers = []
    recoils = []
    manager = Coj2Manager(
        on_trigger=lambda cell, speed: triggers.append((cell, speed)),
        on_recoil=lambda ms: recoils.append(ms),
    )
    manager.start(
        solenoid_recoil={"enabled": False, "duration_ms": 40},
        enabled_events={"gun_fire": True},
    )

    assert manager.process_event("gun_fire") is True
    assert len(triggers) > 0
    assert recoils == []
