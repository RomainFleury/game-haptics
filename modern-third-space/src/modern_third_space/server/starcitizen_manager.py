"""
Star Citizen local telemetry manager for the vest daemon.

Star Citizen 5.0 hosts the official local gRPC service
(`sc.game.telemetry.v1.GameTelemetryService`) on localhost
(127.0.0.1:2942 by default) when Game Telemetry is turned on in Options
(Comms, FOIP, VR & Head Tracking). Every call sends the Game Telemetry
Passphrase as `authorization: Bearer <passphrase>`.

The stream (20 Hz by default) carries actor vitals, vehicle state
(shields, health, boost, G-meter, annunciators), discrete game events,
and force-feedback channels. Official SDK 5.0.4 documents
`force_feedback` as not filled yet.

This manager:
1. Connects to that local stream (grpcio/protobuf bundled in app + daemon)
2. Accepts normalized JSON frames via process_frame / daemon ingest
3. Diffs consecutive frames into haptic events
4. Maps those events onto vest cells
5. Pulses Recoil Link / USB solenoid on FPS and ship gunfire

The integration only reads TelemetryStream. It does not enable Game
Telemetry Actions or call TriggerGameAction.
"""

from __future__ import annotations

import logging
import socket
import threading
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Tuple

from ..relay.recoil import (
    DEFAULT_RECOIL_MS,
    clamp_duration_ms,
    duration_ms_for_weapon,
    parse_solenoid_settings,
)
from ..vest.cell_layout import (
    ALL_CELLS,
    BACK_CELLS,
    FRONT_CELLS,
    LEFT_SIDE,
    LOWER_CELLS,
    RIGHT_SIDE,
    UPPER_CELLS,
    Cell,
)

logger = logging.getLogger(__name__)

GameEventCallback = Callable[[str, dict], None]
TriggerCallback = Callable[[int, int], None]
RecoilCallback = Callable[[int], None]

DEFAULT_TELEMETRY_HOST = "127.0.0.1"
DEFAULT_TELEMETRY_PORT = 2942
RECONNECT_SECONDS = 2.0
# Telemetry is ~20 Hz; throttle mechanical recoil while the gunfire channel stays hot.
FPS_RECOIL_REPEAT_MS = 90
SHIP_RECOIL_REPEAT_MS = 110
GUNFIRE_ACTIVE_THRESHOLD = 0.05

_RECOIL_EVENTS = frozenset({"gunfire", "ship_gunfire"})

# Discrete GameEventType names from sc.game.telemetry.v1
GAME_EVENT_NAMES = {
    0: "unspecified",
    1: "actor_spawn",
    2: "actor_dead",
    3: "actor_enter_seat",
    4: "actor_leave_seat",
    5: "actor_respawn",
    6: "actor_downed",
}

DEFAULT_ENABLED_EVENTS: Dict[str, bool] = {
    "actor_spawn": True,
    "actor_dead": True,
    "actor_enter_seat": True,
    "actor_leave_seat": True,
    "actor_respawn": True,
    "actor_downed": True,
    "player_damage": True,
    "low_health": True,
    "low_oxygen": True,
    "heartbeat": True,
    "radiation": True,
    "ship_damage": True,
    "shield_damage": True,
    "shield_face_hit": True,
    "boost": True,
    "g_force": True,
    "gunfire": True,
    "ship_gunfire": True,
    "stick_shaker": True,
    "quantum_travel": True,
    "annunciator_warning": True,
}


@dataclass
class StarCitizenEvent:
    """A haptic-relevant event derived from telemetry frames or game events."""

    type: str
    raw: str = ""
    params: Dict[str, Any] = field(default_factory=dict)
    timestamp: float = 0.0

    def __post_init__(self) -> None:
        if self.timestamp == 0.0:
            self.timestamp = time.time()


def normalize_enabled_events(raw: Optional[Dict[str, Any]]) -> Dict[str, bool]:
    """Merge a partial enabled_events payload with defaults."""
    enabled = dict(DEFAULT_ENABLED_EVENTS)
    if isinstance(raw, dict):
        for key, value in raw.items():
            if isinstance(key, str) and key in enabled:
                enabled[key] = bool(value)
    return enabled


def _clamp_speed(value: float, minimum: int = 1, maximum: int = 10) -> int:
    return max(minimum, min(maximum, int(round(value))))


def _gauge_current(value: Any) -> Optional[float]:
    """Extract current from a Gauge dict/object or bare number."""
    if value is None:
        return None
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, dict):
        current = value.get("current")
        if current is None:
            return None
        try:
            return float(current)
        except (TypeError, ValueError):
            return None
    return None


def _gauge_max(value: Any) -> Optional[float]:
    if isinstance(value, dict):
        maximum = value.get("max")
        if maximum is None:
            return None
        try:
            return float(maximum)
        except (TypeError, ValueError):
            return None
    return None


def _ratio(current: Optional[float], maximum: Optional[float]) -> Optional[float]:
    if current is None:
        return None
    if maximum is None or maximum <= 0:
        # Many SC gauges already look normalized 0..1 / 0..100.
        if 0.0 <= current <= 1.0:
            return current
        if 0.0 <= current <= 100.0:
            return current / 100.0
        return None
    return max(0.0, min(1.0, current / maximum))


def cells_for_shield_face(face_index: int) -> List[int]:
    """
    Map vehicle shield face index to vest cells.

    Official SDK face order is Front, Back, Left, Right. Extra faces map
    to the full vest.
    """
    mapping = {
        0: list(FRONT_CELLS),
        1: list(BACK_CELLS),
        2: list(LEFT_SIDE),
        3: list(RIGHT_SIDE),
    }
    return mapping.get(int(face_index), list(ALL_CELLS))


def classify_fire_context(snapshot: Dict[str, Any]) -> str:
    """
    Guess whether force_feedback.gunfire is FPS or ship/turret fire.

    Telemetry does not label the weapon. Seated / pilot / gunner (or a
    non-empty seat name) means ship context; on-foot / EVA means FPS.
    """
    loco = str(snapshot.get("locomotion") or "").lower()
    role = str(snapshot.get("crew_role") or "").lower()
    seat = str(snapshot.get("seat_name") or "").strip()

    if "seated" in loco or seat:
        return "ship"
    if "pilot" in role or "gunner" in role:
        return "ship"
    if "on_foot" in loco or "eva" in loco:
        return "fps"
    # Occupying a named vehicle without clear locomotion still leans ship.
    if snapshot.get("vehicle_name"):
        return "ship"
    return "fps"


def recoil_duration_ms(event_type: str, intensity: Optional[float], default_ms: int) -> int:
    """Solenoid pulse length for FPS vs ship guns."""
    if event_type == "ship_gunfire":
        base = duration_ms_for_weapon("rifle", default_ms)
        try:
            factor = float(intensity) if intensity is not None else 0.7
        except (TypeError, ValueError):
            factor = 0.7
        return clamp_duration_ms(int(round(base * (0.85 + 0.35 * max(0.0, min(1.0, factor))))))

    base = duration_ms_for_weapon("pistol", default_ms)
    try:
        factor = float(intensity) if intensity is not None else 0.6
    except (TypeError, ValueError):
        factor = 0.6
    return clamp_duration_ms(int(round(base * (0.8 + 0.4 * max(0.0, min(1.0, factor))))))


def map_event_to_haptics(event: StarCitizenEvent) -> List[Tuple[int, int]]:
    """Map a Star Citizen event to vest (cell, speed) commands."""
    event_type = str(event.type or "")
    params = event.params or {}
    commands: List[Tuple[int, int]] = []

    def add(cells: List[int], speed: int) -> None:
        if speed <= 0:
            return
        commands.extend((cell, speed) for cell in cells)

    amount = params.get("amount")
    intensity = params.get("intensity")
    try:
        intensity_f = float(intensity) if intensity is not None else None
    except (TypeError, ValueError):
        intensity_f = None

    if event_type == "actor_dead":
        add(list(ALL_CELLS), 10)
    elif event_type == "actor_downed":
        add(list(ALL_CELLS), 8)
    elif event_type == "actor_respawn":
        add(list(LOWER_CELLS), 3)
    elif event_type == "actor_spawn":
        add(list(LOWER_CELLS), 2)
    elif event_type == "actor_enter_seat":
        add(list(UPPER_CELLS), 3)
    elif event_type == "actor_leave_seat":
        add(list(LOWER_CELLS), 2)
    elif event_type == "player_damage":
        try:
            dmg = float(amount) if amount is not None else 0.15
        except (TypeError, ValueError):
            dmg = 0.15
        # amount is expected as a 0..1 health fraction lost
        speed = _clamp_speed(3 + dmg * 12)
        if dmg < 0.08:
            add([Cell.FRONT_UPPER_LEFT, Cell.FRONT_UPPER_RIGHT], speed)
        elif dmg < 0.25:
            add(list(FRONT_CELLS), speed)
        else:
            add(list(ALL_CELLS), speed)
    elif event_type == "low_health":
        add([Cell.FRONT_LOWER_LEFT, Cell.FRONT_LOWER_RIGHT], 4)
    elif event_type == "low_oxygen":
        add(list(UPPER_CELLS), 3)
    elif event_type == "heartbeat":
        add([Cell.FRONT_LOWER_LEFT, Cell.FRONT_LOWER_RIGHT], 2)
    elif event_type == "radiation":
        add(list(UPPER_CELLS), 5)
    elif event_type == "ship_damage":
        try:
            dmg = float(amount) if amount is not None else 0.1
        except (TypeError, ValueError):
            dmg = 0.1
        speed = _clamp_speed(4 + dmg * 10)
        add(list(ALL_CELLS), speed)
    elif event_type == "shield_damage":
        try:
            dmg = float(amount) if amount is not None else 0.1
        except (TypeError, ValueError):
            dmg = 0.1
        speed = _clamp_speed(3 + dmg * 8)
        add(list(FRONT_CELLS), speed)
    elif event_type == "shield_face_hit":
        face = params.get("face", 0)
        try:
            face_i = int(face)
        except (TypeError, ValueError):
            face_i = 0
        try:
            dmg = float(amount) if amount is not None else 0.1
        except (TypeError, ValueError):
            dmg = 0.1
        speed = _clamp_speed(3 + dmg * 10)
        add(cells_for_shield_face(face_i), speed)
    elif event_type == "boost":
        speed = _clamp_speed(4 + (intensity_f or 0.5) * 6)
        add(list(BACK_CELLS), speed)
    elif event_type == "g_force":
        try:
            g_val = float(amount) if amount is not None else (intensity_f or 1.5)
        except (TypeError, ValueError):
            g_val = 1.5
        speed = _clamp_speed(2 + abs(g_val) * 2)
        add(list(ALL_CELLS), speed)
    elif event_type == "gunfire":
        speed = _clamp_speed(4 + (intensity_f or 0.5) * 6)
        add([Cell.FRONT_UPPER_LEFT, Cell.FRONT_UPPER_RIGHT], speed)
    elif event_type == "ship_gunfire":
        # Heavier cockpit kick for ship/turret guns.
        speed = _clamp_speed(5 + (intensity_f or 0.5) * 5)
        add(list(FRONT_CELLS), speed)
        add([Cell.BACK_UPPER_LEFT, Cell.BACK_UPPER_RIGHT], max(1, speed - 2))
    elif event_type == "stick_shaker":
        speed = _clamp_speed(3 + (intensity_f or 0.5) * 7)
        add(list(UPPER_CELLS), speed)
    elif event_type == "quantum_travel":
        add(list(ALL_CELLS), 5)
    elif event_type == "annunciator_warning":
        add(list(UPPER_CELLS), 4)

    return commands


def normalize_frame(raw: Dict[str, Any]) -> Dict[str, Any]:
    """
    Normalize a TelemetryStreamResponse-like dict into a flat snapshot.

    Accepts snake_case protobuf JSON from the official stream, and
    camelCase JSON from ingest tests.
    """
    actor = raw.get("actor") or {}
    vehicle = raw.get("vehicle") or {}
    events = raw.get("events") or {}
    force_feedback = raw.get("force_feedback") or raw.get("forceFeedback") or {}
    game = raw.get("game") or {}
    header = raw.get("header") or {}

    vitals = actor.get("vitals") or {}
    actor_state = actor.get("state") or {}
    environment = actor.get("environment") or {}

    vehicle_state = vehicle.get("state") or vehicle
    flight = vehicle_state.get("flight") or {}
    instruments = flight.get("instruments") or {}
    boost = instruments.get("boost") or {}
    shields = vehicle_state.get("shields") or {}
    annunciators = vehicle_state.get("annunciators") or {}
    quantum = vehicle_state.get("quantum_travel") or vehicle_state.get("quantumTravel") or {}

    g_meter = instruments.get("g_meter") or instruments.get("gMeter")
    g_current = _gauge_current(g_meter)
    if g_current is None and isinstance(g_meter, (int, float)):
        g_current = float(g_meter)

    health = vitals.get("health")
    oxygen = vitals.get("oxygen")

    discrete_events: List[str] = []
    for item in events.get("events") or []:
        if isinstance(item, dict):
            et = item.get("type")
            if isinstance(et, int):
                discrete_events.append(GAME_EVENT_NAMES.get(et, f"event_{et}"))
            elif isinstance(et, str):
                name = et.lower()
                if name.startswith("game_event_type_"):
                    name = name[len("game_event_type_") :]
                discrete_events.append(name)
        elif isinstance(item, str):
            discrete_events.append(item.lower())
        elif isinstance(item, int):
            discrete_events.append(GAME_EVENT_NAMES.get(item, f"event_{item}"))

    faces = shields.get("faces") or []
    face_levels: List[float] = []
    for face in faces:
        try:
            face_levels.append(float(face))
        except (TypeError, ValueError):
            continue

    shield_level = shields.get("level")
    try:
        shield_level_f = float(shield_level) if shield_level is not None else None
    except (TypeError, ValueError):
        shield_level_f = None

    vehicle_health = vehicle_state.get("health")
    try:
        vehicle_health_f = float(vehicle_health) if vehicle_health is not None else None
    except (TypeError, ValueError):
        vehicle_health_f = None

    heart_rate = vitals.get("heart_rate", vitals.get("heartRate"))
    try:
        heart_rate_f = float(heart_rate) if heart_rate is not None else None
    except (TypeError, ValueError):
        heart_rate_f = None

    radiation = environment.get(
        "ambient_radiation_rate",
        environment.get("ambientRadiationRate"),
    )
    try:
        radiation_f = float(radiation) if radiation is not None else None
    except (TypeError, ValueError):
        radiation_f = None

    gunfire = force_feedback.get("gunfire")
    stick_shaker = force_feedback.get("stick_shaker", force_feedback.get("stickShaker"))
    try:
        gunfire_f = float(gunfire) if gunfire is not None else 0.0
    except (TypeError, ValueError):
        gunfire_f = 0.0
    try:
        stick_shaker_f = float(stick_shaker) if stick_shaker is not None else 0.0
    except (TypeError, ValueError):
        stick_shaker_f = 0.0

    qt_state = quantum.get("state")
    if isinstance(qt_state, int):
        qt_name = {
            0: "unspecified",
            1: "off",
            2: "idle",
            3: "aligning",
            4: "traveling",
            5: "cooldown",
        }.get(qt_state, str(qt_state))
    else:
        qt_name = str(qt_state or "").lower().replace("quantum_travel_state_", "")

    warning_keys = []
    for key, value in annunciators.items():
        if isinstance(value, str):
            state_name = value.upper()
        elif isinstance(value, int):
            state_name = {
                0: "UNSPECIFIED",
                1: "NOMINAL",
                2: "OFF",
                3: "MINOR_FLASHING",
                4: "MINOR_ON",
                5: "MAJOR_FLASHING",
                6: "MAJOR_ON",
            }.get(value, "UNSPECIFIED")
        else:
            continue
        if "MAJOR" in state_name or "MINOR" in state_name:
            warning_keys.append(str(key))

    sequence = header.get("sequence")
    try:
        sequence_i = int(sequence) if sequence is not None else None
    except (TypeError, ValueError):
        sequence_i = None

    return {
        "sequence": sequence_i,
        "health_ratio": _ratio(_gauge_current(health), _gauge_max(health)),
        "oxygen_ratio": _ratio(_gauge_current(oxygen), _gauge_max(oxygen)),
        "heart_rate": heart_rate_f,
        "radiation": radiation_f,
        "locomotion": str(
            actor_state.get("locomotion")
            or actor_state.get("ActorLocomotionState")
            or ""
        ).lower(),
        "seat_name": actor_state.get("seat_name") or actor_state.get("seatName") or "",
        "crew_role": str(
            actor_state.get("crew_role") or actor_state.get("crewRole") or ""
        ).lower(),
        "vehicle_name": vehicle_state.get("name") or "",
        "vehicle_health": vehicle_health_f,
        "shield_level": shield_level_f,
        "shield_faces": face_levels,
        "boost_engaged": bool(boost.get("engaged")),
        "boost_output": float(boost.get("output") or 0.0),
        "g_meter": g_current,
        "gunfire": gunfire_f,
        "stick_shaker": stick_shaker_f,
        "quantum_state": qt_name,
        "annunciator_warnings": warning_keys,
        "discrete_events": discrete_events,
        "game_state": str(game.get("state") or "").lower(),
    }


def detect_events(
    current: Dict[str, Any],
    previous: Optional[Dict[str, Any]],
) -> List[StarCitizenEvent]:
    """Diff two normalized snapshots into haptic events."""
    events: List[StarCitizenEvent] = []

    for name in current.get("discrete_events") or []:
        if name and name != "unspecified":
            events.append(StarCitizenEvent(type=name, raw=name, params={}))

    if previous is None:
        return events

    # Player health drop
    cur_h = current.get("health_ratio")
    prev_h = previous.get("health_ratio")
    if cur_h is not None and prev_h is not None and cur_h < prev_h - 0.01:
        drop = prev_h - cur_h
        events.append(
            StarCitizenEvent(
                type="player_damage",
                raw="player_damage",
                params={"amount": drop, "health_remaining": cur_h},
            )
        )
        if cur_h <= 0.25 and prev_h > 0.25:
            events.append(
                StarCitizenEvent(
                    type="low_health",
                    raw="low_health",
                    params={"health_remaining": cur_h},
                )
            )

    cur_o = current.get("oxygen_ratio")
    prev_o = previous.get("oxygen_ratio")
    if cur_o is not None and prev_o is not None and cur_o < 0.2 <= prev_o:
        events.append(
            StarCitizenEvent(
                type="low_oxygen",
                raw="low_oxygen",
                params={"oxygen_remaining": cur_o},
            )
        )

    # Heartbeat when elevated
    hr = current.get("heart_rate")
    prev_hr = previous.get("heart_rate")
    if hr is not None and hr >= 120:
        if prev_hr is None or prev_hr < 120 or abs(hr - (prev_hr or 0)) >= 5:
            events.append(
                StarCitizenEvent(
                    type="heartbeat",
                    raw="heartbeat",
                    params={"intensity": min(1.0, (hr - 80) / 80.0), "heart_rate": hr},
                )
            )

    rad = current.get("radiation")
    prev_rad = previous.get("radiation")
    if rad is not None and rad > 0.05:
        if prev_rad is None or rad > (prev_rad or 0) + 0.02:
            events.append(
                StarCitizenEvent(
                    type="radiation",
                    raw="radiation",
                    params={"intensity": min(1.0, float(rad))},
                )
            )

    # Ship hull
    cur_vh = current.get("vehicle_health")
    prev_vh = previous.get("vehicle_health")
    if cur_vh is not None and prev_vh is not None and cur_vh < prev_vh - 0.01:
        # Normalize if values look like 0..100
        scale = 100.0 if prev_vh > 1.5 else 1.0
        drop = (prev_vh - cur_vh) / scale
        events.append(
            StarCitizenEvent(
                type="ship_damage",
                raw="ship_damage",
                params={"amount": drop, "health_remaining": cur_vh},
            )
        )

    # Overall shield
    cur_s = current.get("shield_level")
    prev_s = previous.get("shield_level")
    if cur_s is not None and prev_s is not None and cur_s < prev_s - 0.01:
        scale = 100.0 if prev_s > 1.5 else 1.0
        drop = (prev_s - cur_s) / scale
        events.append(
            StarCitizenEvent(
                type="shield_damage",
                raw="shield_damage",
                params={"amount": drop, "shield_remaining": cur_s},
            )
        )

    # Per-face shield hits (directional)
    cur_faces = current.get("shield_faces") or []
    prev_faces = previous.get("shield_faces") or []
    for idx, cur_face in enumerate(cur_faces):
        if idx >= len(prev_faces):
            break
        prev_face = prev_faces[idx]
        if cur_face < prev_face - 0.01:
            scale = 100.0 if prev_face > 1.5 else 1.0
            drop = (prev_face - cur_face) / scale
            events.append(
                StarCitizenEvent(
                    type="shield_face_hit",
                    raw="shield_face_hit",
                    params={"face": idx, "amount": drop},
                )
            )

    if current.get("boost_engaged") and not previous.get("boost_engaged"):
        events.append(
            StarCitizenEvent(
                type="boost",
                raw="boost",
                params={"intensity": float(current.get("boost_output") or 0.5)},
            )
        )
    elif current.get("boost_engaged"):
        output = float(current.get("boost_output") or 0.0)
        prev_output = float(previous.get("boost_output") or 0.0)
        if output > 0.2 and abs(output - prev_output) > 0.15:
            events.append(
                StarCitizenEvent(
                    type="boost",
                    raw="boost",
                    params={"intensity": output},
                )
            )

    g_now = current.get("g_meter")
    g_prev = previous.get("g_meter")
    if g_now is not None:
        if abs(float(g_now)) >= 2.0 and (
            g_prev is None or abs(float(g_now) - float(g_prev or 0.0)) >= 0.4
        ):
            events.append(
                StarCitizenEvent(
                    type="g_force",
                    raw="g_force",
                    params={"amount": float(g_now), "intensity": min(1.0, abs(float(g_now)) / 6.0)},
                )
            )

    gunfire = float(current.get("gunfire") or 0.0)
    prev_gunfire = float(previous.get("gunfire") or 0.0)
    # Rising edge or clear intensity bump (not every equal sample at 20 Hz).
    if gunfire > GUNFIRE_ACTIVE_THRESHOLD and (
        prev_gunfire <= GUNFIRE_ACTIVE_THRESHOLD or gunfire > prev_gunfire + 0.08
    ):
        context = classify_fire_context(current)
        event_name = "ship_gunfire" if context == "ship" else "gunfire"
        events.append(
            StarCitizenEvent(
                type=event_name,
                raw=event_name,
                params={
                    "intensity": min(1.0, gunfire),
                    "source": context,
                },
            )
        )

    shaker = float(current.get("stick_shaker") or 0.0)
    prev_shaker = float(previous.get("stick_shaker") or 0.0)
    if shaker > GUNFIRE_ACTIVE_THRESHOLD and (
        prev_shaker <= GUNFIRE_ACTIVE_THRESHOLD or shaker > prev_shaker + 0.08
    ):
        events.append(
            StarCitizenEvent(
                type="stick_shaker",
                raw="stick_shaker",
                params={"intensity": min(1.0, shaker)},
            )
        )

    qt_now = current.get("quantum_state") or ""
    qt_prev = previous.get("quantum_state") or ""
    if qt_now in ("aligning", "traveling") and qt_now != qt_prev:
        events.append(
            StarCitizenEvent(
                type="quantum_travel",
                raw="quantum_travel",
                params={"state": qt_now},
            )
        )

    prev_warnings = set(previous.get("annunciator_warnings") or [])
    for key in current.get("annunciator_warnings") or []:
        if key not in prev_warnings:
            events.append(
                StarCitizenEvent(
                    type="annunciator_warning",
                    raw="annunciator_warning",
                    params={"annunciator": key},
                )
            )

    return events


def telemetry_port_open(host: str, port: int, timeout: float = 0.35) -> bool:
    """Cheap TCP probe to see if the game telemetry listener is up."""
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return True
    except OSError:
        return False


class StarCitizenManager:
    """
    Manages Star Citizen telemetry integration inside the daemon.

    start()/stop() control a reconnecting background reader. Live streaming
    uses bundled grpcio/protobuf; ingest/event injection still works offline
    via process_frame() / the starcitizen_ingest daemon command.
    """

    DEFAULT_HOST = DEFAULT_TELEMETRY_HOST
    DEFAULT_PORT = DEFAULT_TELEMETRY_PORT

    def __init__(
        self,
        on_game_event: Optional[GameEventCallback] = None,
        on_trigger: Optional[TriggerCallback] = None,
        on_recoil: Optional[RecoilCallback] = None,
    ) -> None:
        self.on_game_event = on_game_event
        self.on_trigger = on_trigger
        self.on_recoil = on_recoil

        self._running = False
        self._host = self.DEFAULT_HOST
        self._port = self.DEFAULT_PORT
        self._passphrase = ""
        self._thread: Optional[threading.Thread] = None
        self._stop_event = threading.Event()
        self._enabled_events = dict(DEFAULT_ENABLED_EVENTS)
        self._previous_snapshot: Optional[Dict[str, Any]] = None
        self._last_sequence: Optional[int] = None
        self._connected = False
        self._grpc_available = False
        self._last_error: Optional[str] = None
        self._solenoid_enabled = True
        self._solenoid_recoil_ms = DEFAULT_RECOIL_MS
        self._last_gunfire_recoil_ts = 0.0

        self._events_received = 0
        self._frames_received = 0
        self._last_event_ts: Optional[float] = None
        self._last_event_type: Optional[str] = None
        self._lock = threading.Lock()

    @property
    def is_running(self) -> bool:
        return self._running

    @property
    def host(self) -> str:
        return self._host

    @property
    def port(self) -> int:
        return self._port

    @property
    def connected(self) -> bool:
        return self._connected

    @property
    def events_received(self) -> int:
        return self._events_received

    @property
    def frames_received(self) -> int:
        return self._frames_received

    @property
    def last_event_ts(self) -> Optional[float]:
        return self._last_event_ts

    @property
    def last_event_type(self) -> Optional[str]:
        return self._last_event_type

    @property
    def last_error(self) -> Optional[str]:
        return self._last_error

    @property
    def grpc_available(self) -> bool:
        return self._grpc_available

    def start(
        self,
        host: Optional[str] = None,
        port: Optional[int] = None,
        enabled_events: Optional[Dict[str, Any]] = None,
        solenoid_recoil: Optional[Dict[str, Any]] = None,
        passphrase: Optional[str] = None,
    ) -> tuple[bool, Optional[str]]:
        """Start telemetry reader (and optional gRPC reconnect loop)."""
        if self._running:
            return False, "Star Citizen telemetry already running"

        self._host = (host or self.DEFAULT_HOST).strip() or self.DEFAULT_HOST
        try:
            self._port = int(port or self.DEFAULT_PORT)
        except (TypeError, ValueError):
            return False, "Invalid telemetry port"
        if self._port < 1024 or self._port > 65535:
            return False, "Telemetry port must be between 1024 and 65535"

        from ..integrations.starcitizen.client import validate_telemetry_passphrase

        cleaned, passphrase_error = validate_telemetry_passphrase(passphrase)
        if passphrase_error:
            return False, passphrase_error
        self._passphrase = cleaned

        settings = parse_solenoid_settings(solenoid_recoil)
        self._solenoid_enabled = bool(settings["enabled"])
        self._solenoid_recoil_ms = int(settings["duration_ms"])
        self._enabled_events = normalize_enabled_events(enabled_events)
        self._previous_snapshot = None
        self._last_sequence = None
        self._events_received = 0
        self._frames_received = 0
        self._last_event_ts = None
        self._last_event_type = None
        self._last_gunfire_recoil_ts = 0.0
        self._connected = False
        self._last_error = None
        self._grpc_available = self._probe_grpc()
        self._stop_event.clear()
        self._running = True

        self._thread = threading.Thread(
            target=self._reader_loop,
            name="starcitizen-telemetry",
            daemon=True,
        )
        self._thread.start()
        logger.info(
            "Star Citizen telemetry started (host=%s port=%s grpc=%s solenoid=%s passphrase=%s)",
            self._host,
            self._port,
            self._grpc_available,
            self._solenoid_enabled,
            "set" if self._passphrase else "missing",
        )
        return True, None

    def stop(self) -> bool:
        """Stop the telemetry reader."""
        if not self._running:
            return False
        self._stop_event.set()
        self._running = False
        self._connected = False
        thread = self._thread
        if thread and thread.is_alive():
            thread.join(timeout=2.0)
        self._thread = None
        logger.info("Star Citizen telemetry stopped")
        return True

    def process_frame(self, raw_frame: Dict[str, Any]) -> List[StarCitizenEvent]:
        """Ingest one normalized or raw telemetry frame and emit haptic events."""
        if not isinstance(raw_frame, dict):
            return []

        snapshot = normalize_frame(raw_frame)
        sequence = snapshot.get("sequence")
        with self._lock:
            # Official docs: a repeated header.sequence means the same frame
            # was sent again. Skip it so haptics do not fire twice.
            if (
                isinstance(sequence, int)
                and self._last_sequence is not None
                and sequence == self._last_sequence
            ):
                return []
            previous = self._previous_snapshot
            detected = detect_events(snapshot, previous)
            self._previous_snapshot = snapshot
            if isinstance(sequence, int):
                self._last_sequence = sequence
            self._frames_received += 1

        emitted: List[StarCitizenEvent] = []
        for event in detected:
            if not self._enabled_events.get(event.type, True):
                continue
            self._apply_event(event)
            emitted.append(event)

        # Sustained fire: FFB channel stays high without rising edges.
        repeat = self._maybe_repeat_gunfire(snapshot)
        if repeat is not None:
            emitted.append(repeat)
        return emitted

    def process_event(
        self,
        event_name: str,
        params: Optional[Dict[str, Any]] = None,
    ) -> bool:
        """Inject a discrete event (useful for tests / manual triggers)."""
        name = str(event_name or "").strip().lower()
        if not name:
            return False
        if not self._enabled_events.get(name, True) and name in self._enabled_events:
            return False
        event = StarCitizenEvent(type=name, raw=name, params=dict(params or {}))
        self._apply_event(event)
        return True

    def _maybe_repeat_gunfire(
        self, snapshot: Dict[str, Any]
    ) -> Optional[StarCitizenEvent]:
        """Pulse again while force_feedback.gunfire stays active (auto-fire)."""
        gunfire = float(snapshot.get("gunfire") or 0.0)
        if gunfire <= GUNFIRE_ACTIVE_THRESHOLD:
            return None

        context = classify_fire_context(snapshot)
        event_name = "ship_gunfire" if context == "ship" else "gunfire"
        if not self._enabled_events.get(event_name, True):
            return None

        interval_ms = SHIP_RECOIL_REPEAT_MS if context == "ship" else FPS_RECOIL_REPEAT_MS
        now = time.time()
        if (now - self._last_gunfire_recoil_ts) * 1000.0 < interval_ms:
            return None

        event = StarCitizenEvent(
            type=event_name,
            raw=event_name,
            params={
                "intensity": min(1.0, gunfire),
                "source": context,
                "repeat": True,
            },
        )
        self._apply_event(event)
        return event

    def _apply_event(self, event: StarCitizenEvent) -> None:
        self._events_received += 1
        self._last_event_ts = time.time()
        self._last_event_type = event.type

        if self.on_game_event:
            self.on_game_event(event.type, dict(event.params))

        for cell, speed in map_event_to_haptics(event):
            if self.on_trigger:
                self.on_trigger(cell, speed)

        if event.type in _RECOIL_EVENTS:
            # Always stamp the throttle clock so rising-edge + same-frame
            # sustained repeat cannot double-fire vest/recoil.
            self._last_gunfire_recoil_ts = time.time()
            if self._solenoid_enabled:
                intensity = event.params.get("intensity")
                duration_ms = recoil_duration_ms(
                    event.type,
                    intensity if isinstance(intensity, (int, float)) else None,
                    self._solenoid_recoil_ms,
                )
                self._pulse_recoil(duration_ms)

    def _pulse_recoil(self, duration_ms: int) -> None:
        if not self.on_recoil:
            return
        self.on_recoil(int(duration_ms))

    def _probe_grpc(self) -> bool:
        try:
            from ..integrations.starcitizen.client import grpc_deps_available

            return bool(grpc_deps_available())
        except Exception:
            return False

    def _reader_loop(self) -> None:
        """Background loop: probe port and stream via gRPC when available."""
        while not self._stop_event.is_set():
            open_now = telemetry_port_open(self._host, self._port)
            if not self._passphrase:
                self._connected = False
                self._last_error = (
                    "Star Citizen 5.0 requires the Game Telemetry Passphrase. "
                    "Copy it from Options > Comms, FOIP, VR & Head Tracking."
                )
                self._stop_event.wait(RECONNECT_SECONDS)
                continue

            if not open_now:
                self._connected = False
                self._last_error = (
                    f"No telemetry listener on {self._host}:{self._port}. "
                    "In Star Citizen, open Options > Comms, FOIP, VR & Head Tracking, "
                    "set Game Telemetry to Yes, then spawn into the universe."
                )
                self._stop_event.wait(RECONNECT_SECONDS)
                continue

            if not self._grpc_available:
                self._connected = False
                self._last_error = (
                    "Telemetry port is open, but Star Citizen streaming support "
                    "is missing from this daemon build. Use a TSC Haptics app + "
                    "daemon build, or push frames via starcitizen_ingest / "
                    "starcitizen_event."
                )
                self._stop_event.wait(RECONNECT_SECONDS)
                continue

            try:
                self._stream_grpc()
            except Exception as exc:
                from ..integrations.starcitizen.client import describe_stream_error

                self._connected = False
                self._last_error = describe_stream_error(exc, bool(self._passphrase))
                logger.warning("Star Citizen telemetry stream error: %s", self._last_error)
                self._stop_event.wait(RECONNECT_SECONDS)

    def _stream_grpc(self) -> None:
        """Consume TelemetryStream and feed frames into process_frame()."""
        from ..integrations.starcitizen.client import iter_telemetry_frames

        self._connected = True
        self._last_error = None
        logger.info(
            "Star Citizen telemetry stream connected to %s:%s",
            self._host,
            self._port,
        )
        try:
            for frame in iter_telemetry_frames(
                host=self._host,
                port=self._port,
                stop_check=self._stop_event.is_set,
                passphrase=self._passphrase,
            ):
                if self._stop_event.is_set():
                    break
                self.process_frame(frame)
        finally:
            self._connected = False
