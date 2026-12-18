"""Unit tests for Star Citizen telemetry frame diffs and haptic mapping."""

from __future__ import annotations

from modern_third_space.integrations.starcitizen import telemetry_pb2
from modern_third_space.integrations.starcitizen.client import (
    describe_stream_error,
    normalize_telemetry_passphrase,
    telemetry_call_metadata,
    validate_telemetry_passphrase,
)
from modern_third_space.server.protocol import Command
from modern_third_space.server.starcitizen_manager import (
    StarCitizenEvent,
    StarCitizenManager,
    classify_fire_context,
    detect_events,
    map_event_to_haptics,
    normalize_frame,
)
from modern_third_space.vest.cell_layout import ALL_CELLS, FRONT_CELLS


def test_normalize_frame_health_and_shield_faces():
    raw = {
        "actor": {
            "vitals": {
                "health": {"current": 80.0, "max": 100.0},
                "oxygen": {"current": 40.0, "max": 100.0},
                "heartRate": 130.0,
            },
            "environment": {"ambientRadiationRate": 0.2},
        },
        "vehicle": {
            "state": {
                "name": "Gladius",
                "health": 0.9,
                "shields": {"level": 0.7, "faces": [0.8, 0.6, 0.5, 0.4]},
                "flight": {
                    "instruments": {
                        "boost": {"engaged": True, "output": 0.8},
                        "gMeter": {"current": 2.5, "max": 10.0},
                    }
                },
                "quantumTravel": {"state": 4},
                "annunciators": {"hit": 5},
            }
        },
        "events": {"events": [{"type": 2}]},
        "forceFeedback": {"gunfire": 0.4, "stickShaker": 0.0},
    }
    snap = normalize_frame(raw)
    assert snap["health_ratio"] == 0.8
    assert snap["oxygen_ratio"] == 0.4
    assert snap["heart_rate"] == 130.0
    assert snap["radiation"] == 0.2
    assert snap["vehicle_name"] == "Gladius"
    assert snap["shield_faces"] == [0.8, 0.6, 0.5, 0.4]
    assert snap["boost_engaged"] is True
    assert snap["g_meter"] == 2.5
    assert snap["quantum_state"] == "traveling"
    assert "hit" in snap["annunciator_warnings"]
    assert "actor_dead" in snap["discrete_events"]
    assert snap["gunfire"] == 0.4


def test_detect_player_and_shield_damage():
    prev = normalize_frame(
        {
            "actor": {"vitals": {"health": {"current": 100, "max": 100}}},
            "vehicle": {
                "state": {
                    "health": 1.0,
                    "shields": {"level": 1.0, "faces": [1.0, 1.0, 1.0, 1.0]},
                }
            },
        }
    )
    cur = normalize_frame(
        {
            "actor": {"vitals": {"health": {"current": 70, "max": 100}}},
            "vehicle": {
                "state": {
                    "health": 0.8,
                    "shields": {"level": 0.6, "faces": [0.5, 1.0, 1.0, 1.0]},
                }
            },
        }
    )
    events = detect_events(cur, prev)
    types = {e.type for e in events}
    assert "player_damage" in types
    assert "ship_damage" in types
    assert "shield_damage" in types
    assert "shield_face_hit" in types
    face = next(e for e in events if e.type == "shield_face_hit")
    assert face.params["face"] == 0


def test_map_event_to_haptics_death_and_face():
    death = map_event_to_haptics(StarCitizenEvent(type="actor_dead"))
    assert {(c, s) for c, s in death} == {(c, 10) for c in ALL_CELLS}

    face = map_event_to_haptics(
        StarCitizenEvent(type="shield_face_hit", params={"face": 0, "amount": 0.3})
    )
    cells = {c for c, _ in face}
    assert set(FRONT_CELLS).issubset(cells)


def test_manager_process_frame_emits_triggers():
    triggers = []
    events = []

    mgr = StarCitizenManager(
        on_game_event=lambda t, p: events.append((t, p)),
        on_trigger=lambda c, s: triggers.append((c, s)),
    )
    ok, err = mgr.start(host="127.0.0.1", port=2942)
    assert ok and err is None
    assert mgr.is_running

    mgr.process_frame(
        {"actor": {"vitals": {"health": {"current": 100, "max": 100}}}}
    )
    mgr.process_frame(
        {
            "actor": {"vitals": {"health": {"current": 50, "max": 100}}},
            "events": {"events": [{"type": "GAME_EVENT_TYPE_ACTOR_DOWNED"}]},
        }
    )

    assert any(t == "player_damage" for t, _ in events)
    assert any(t == "actor_downed" for t, _ in events)
    assert triggers
    assert mgr.events_received >= 2
    assert mgr.stop() is True
    assert not mgr.is_running


def test_manager_process_event_direct():
    triggers = []
    mgr = StarCitizenManager(on_trigger=lambda c, s: triggers.append((c, s)))
    mgr.start()
    assert mgr.process_event("boost", {"intensity": 0.9}) is True
    assert triggers
    mgr.stop()


def test_classify_fire_context_fps_vs_ship():
    fps = normalize_frame(
        {"actor": {"state": {"locomotion": "ACTOR_LOCOMOTION_STATE_ON_FOOT"}}}
    )
    ship = normalize_frame(
        {
            "actor": {
                "state": {
                    "locomotion": "ACTOR_LOCOMOTION_STATE_SEATED",
                    "crewRole": "ACTOR_CREW_ROLE_PILOT",
                    "seatName": "Pilot",
                }
            },
            "vehicle": {"state": {"name": "Gladius"}},
        }
    )
    assert classify_fire_context(fps) == "fps"
    assert classify_fire_context(ship) == "ship"


def test_detect_fps_and_ship_gunfire():
    idle = normalize_frame(
        {
            "actor": {"state": {"locomotion": "ACTOR_LOCOMOTION_STATE_ON_FOOT"}},
            "forceFeedback": {"gunfire": 0.0},
        }
    )
    fps_fire = normalize_frame(
        {
            "actor": {"state": {"locomotion": "ACTOR_LOCOMOTION_STATE_ON_FOOT"}},
            "forceFeedback": {"gunfire": 0.6},
        }
    )
    fps_events = detect_events(fps_fire, idle)
    assert any(e.type == "gunfire" for e in fps_events)

    ship_idle = normalize_frame(
        {
            "actor": {
                "state": {
                    "locomotion": "ACTOR_LOCOMOTION_STATE_SEATED",
                    "seatName": "Pilot",
                }
            },
            "forceFeedback": {"gunfire": 0.0},
        }
    )
    ship_fire = normalize_frame(
        {
            "actor": {
                "state": {
                    "locomotion": "ACTOR_LOCOMOTION_STATE_SEATED",
                    "seatName": "Pilot",
                }
            },
            "forceFeedback": {"gunfire": 0.7},
        }
    )
    ship_events = detect_events(ship_fire, ship_idle)
    assert any(e.type == "ship_gunfire" for e in ship_events)


def test_manager_gunfire_pulses_recoil():
    recoils: list[int] = []
    triggers: list[tuple[int, int]] = []
    mgr = StarCitizenManager(
        on_trigger=lambda c, s: triggers.append((c, s)),
        on_recoil=lambda ms: recoils.append(ms),
    )
    mgr.start(solenoid_recoil={"enabled": True, "duration_ms": 40})

    mgr.process_frame(
        {
            "actor": {"state": {"locomotion": "ACTOR_LOCOMOTION_STATE_ON_FOOT"}},
            "forceFeedback": {"gunfire": 0.0},
        }
    )
    mgr.process_frame(
        {
            "actor": {"state": {"locomotion": "ACTOR_LOCOMOTION_STATE_ON_FOOT"}},
            "forceFeedback": {"gunfire": 0.55},
        }
    )
    assert recoils, "FPS gunfire should pulse Recoil Link / solenoid"
    assert triggers

    recoils.clear()
    mgr.process_frame(
        {
            "actor": {
                "state": {
                    "locomotion": "ACTOR_LOCOMOTION_STATE_SEATED",
                    "seatName": "Pilot",
                }
            },
            "forceFeedback": {"gunfire": 0.0},
        }
    )
    # Reset throttle so ship rising-edge is allowed immediately.
    mgr._last_gunfire_recoil_ts = 0.0
    mgr.process_frame(
        {
            "actor": {
                "state": {
                    "locomotion": "ACTOR_LOCOMOTION_STATE_SEATED",
                    "seatName": "Pilot",
                }
            },
            "forceFeedback": {"gunfire": 0.8},
        }
    )
    assert recoils, "Ship gunfire should also pulse recoil"
    mgr.stop()


def test_normalize_and_metadata_passphrase():
    assert normalize_telemetry_passphrase("  verse-pass  ") == "verse-pass"
    assert normalize_telemetry_passphrase(None) == ""
    assert telemetry_call_metadata("") is None
    assert telemetry_call_metadata("verse-pass") == (
        ("authorization", "Bearer verse-pass"),
    )
    cleaned, error = validate_telemetry_passphrase("x" * 129)
    assert cleaned == ""
    assert error and "128" in error
    cleaned, error = validate_telemetry_passphrase("pilot-vänguard")
    assert cleaned == ""
    assert error and "ASCII" in error


def test_describe_stream_error_hides_passphrase():
    missing = describe_stream_error(RuntimeError("UNAUTHENTICATED"), False)
    assert "Game Telemetry Passphrase" in missing
    rejected = describe_stream_error(RuntimeError("invalid passphrase"), True)
    assert "rejected" in rejected.lower()
    assert "secret-value" not in rejected
    exhausted = describe_stream_error(RuntimeError("RESOURCE_EXHAUSTED"), True)
    assert "wrong passphrases" in exhausted.lower()


def test_protocol_parses_telemetry_passphrase():
    command = Command.from_dict(
        {
            "cmd": "starcitizen_start",
            "telemetry_host": "127.0.0.1",
            "telemetry_port": 2942,
            "telemetry_passphrase": "  abc123  ",
        }
    )
    assert command.telemetry_passphrase == "  abc123  "


def test_manager_start_keeps_passphrase_without_logging_it(caplog):
    mgr = StarCitizenManager()
    ok, err = mgr.start(passphrase="  secret-value  ")
    assert ok and err is None
    assert mgr._passphrase == "secret-value"
    assert "secret-value" not in caplog.text
    mgr.stop()


def test_official_schema_includes_header_and_read_only_client():
    fields = telemetry_pb2.TelemetryStreamResponse.DESCRIPTOR.fields_by_name
    assert fields["header"].number == 1
    assert fields["vehicle"].number == 3
    assert fields["weapons"].number == 4
    assert fields["events"].number == 5
    assert fields["actor"].number == 6
    assert fields["force_feedback"].number == 7
    assert fields["turret"].number == 8
    assert fields["game"].number == 9
    methods = {
        method.name
        for method in telemetry_pb2.DESCRIPTOR.services_by_name[
            "GameTelemetryService"
        ].methods
    }
    assert methods == {
        "TelemetryStream",
        "TriggerGameAction",
        "ListTriggerableActions",
    }


def test_duplicate_header_sequence_is_skipped():
    events = []
    mgr = StarCitizenManager(on_game_event=lambda t, p: events.append(t))
    mgr.start(passphrase="test-pass")
    frame = {
        "header": {"sequence": 10},
        "events": {"events": [{"type": 2}]},
    }
    first = mgr.process_frame(frame)
    second = mgr.process_frame(frame)
    assert any(event.type == "actor_dead" for event in first)
    assert second == []
    assert events.count("actor_dead") == 1
    mgr.stop()


def test_manager_rejects_invalid_passphrase_and_port():
    mgr = StarCitizenManager()
    ok, err = mgr.start(passphrase="bad passphrase with ü")
    assert ok is False
    assert err and "ASCII" in err
    ok, err = mgr.start(port=80, passphrase="ok-pass")
    assert ok is False
    assert err and "1024" in err
