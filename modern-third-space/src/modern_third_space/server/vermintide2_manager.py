"""
Warhammer: Vermintide 2 integration manager.

A VMF mod in the game connects to the daemon as a TCP client and sends
`vermintide2_event` commands. This manager maps those events to vest cells
and optional USB-relay solenoid recoil.

Core combat feedback is on by default. Block, reload, and other extra
feedback stays off until the player enables it on the Vermintide 2 page.
"""

from __future__ import annotations

import logging
import threading
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Tuple

from ..relay.recoil import (
    DEFAULT_RECOIL_MS,
    duration_ms_for_weapon,
    parse_solenoid_settings,
)
from ..vest.cell_layout import (
    ALL_CELLS,
    LEFT_ARM,
    LEFT_SIDE,
    LOWER_CELLS,
    RIGHT_ARM,
    RIGHT_SIDE,
    Cell,
)

logger = logging.getLogger(__name__)

GameEventCallback = Callable[[str, dict], None]
TriggerCallback = Callable[[int, int], None]
RecoilCallback = Callable[[int], None]

_FIRE_EVENTS = frozenset(
    {
        "handgun_fire",
        "shotgun_fire",
        "crossbow_fire",
        "bow_fire",
        "staff_fire",
        "beam_fire",
        "flamer_fire",
    }
)
_FIRE_RECOIL_WEAPON = {
    "handgun_fire": "pistol",
    "shotgun_fire": "shotgun",
    "crossbow_fire": "rifle",
}

_FIRE_DEBOUNCE_S = {
    "handgun_fire": 0.05,
    "shotgun_fire": 0.08,
    "crossbow_fire": 0.08,
    "bow_fire": 0.08,
    "staff_fire": 0.08,
    "beam_fire": 0.16,
    "flamer_fire": 0.16,
}
_RECOIL_DEBOUNCE_S = 0.08
_LOW_HEALTH_INTERVAL_S = 1.0
_DISABLER_INTERVAL_S = 0.8

# Core combat is on. Extra feedback, including blocks, is opt-in.
DEFAULT_ENABLED_EVENTS: Dict[str, bool] = {
    "handgun_fire": True,
    "shotgun_fire": True,
    "crossbow_fire": True,
    "bow_fire": True,
    "staff_fire": True,
    "beam_fire": True,
    "flamer_fire": True,
    "melee_hit": True,
    "player_hit": True,
    "knocked_down": True,
    "death": True,
    "disabler": True,
    "block": False,
    "perfect_block": False,
    "guard_broken": False,
    "push": False,
    "reload": False,
    "weapon_swap": False,
    "heal": False,
    "overcharge": False,
    "low_health": False,
    "ability": False,
    "boss_spawn": False,
    "revive": False,
    "dodge": False,
}

_EVENT_TOGGLE_ALIASES: Dict[str, str] = {
    "low_health_start": "low_health",
    "low_health_end": "low_health",
    "disabler_start": "disabler",
    "disabler_stop": "disabler",
    "timed_block": "perfect_block",
}

_CONTROL_EVENTS = frozenset(
    {"hello", "low_health_start", "low_health_end", "disabler_start", "disabler_stop"}
)


@dataclass
class Vermintide2Event:
    """Parsed event from the Vermintide 2 VMF mod."""

    type: str
    raw: str = ""
    params: Dict[str, Any] = field(default_factory=dict)
    timestamp: float = 0.0

    def __post_init__(self) -> None:
        if self.timestamp == 0.0:
            self.timestamp = time.time()


def normalize_enabled_events(raw: Optional[Dict[str, Any]]) -> Dict[str, bool]:
    """Merge a partial enabled_events payload with Vermintide 2 defaults."""
    enabled = dict(DEFAULT_ENABLED_EVENTS)
    if isinstance(raw, dict):
        for key, value in raw.items():
            if isinstance(key, str) and key in enabled:
                enabled[key] = bool(value)
    return enabled


def toggle_key_for_event(event_type: str) -> str:
    """Map a raw event name to its UI / enabled_events toggle key."""
    return _EVENT_TOGGLE_ALIASES.get(event_type, event_type)


def classify_weapon(weapon: Optional[str]) -> str:
    """Map a Vermintide 2 weapon or action name onto a fire event."""
    raw = str(weapon or "").strip().lower().replace("-", "_").replace(" ", "_")
    if not raw:
        return "handgun_fire"
    if any(token in raw for token in ("flamer", "warpfire", "drakegun", "drake")):
        return "flamer_fire"
    if any(token in raw for token in ("beam",)):
        return "beam_fire"
    if any(token in raw for token in ("shotgun", "grudgeraker", "blunderbuss")):
        return "shotgun_fire"
    if any(token in raw for token in ("crossbow", "repeater")):
        return "crossbow_fire"
    if any(token in raw for token in ("bow", "longbow", "hagbane", "swiftbow")):
        return "bow_fire"
    if any(token in raw for token in ("staff", "geiser", "conflag", "bolt")):
        return "staff_fire"
    return "handgun_fire"


def cells_for_hit_angle(angle: Optional[float]) -> List[int]:
    """
    Map hit rotation to vest cells.

    0 degrees is front, 90 is left, 180 is back, 270 is right.
    """
    if angle is None:
        return [Cell.FRONT_UPPER_LEFT, Cell.FRONT_UPPER_RIGHT]
    try:
        a = float(angle) % 360.0
    except (TypeError, ValueError):
        return [Cell.FRONT_UPPER_LEFT, Cell.FRONT_UPPER_RIGHT]
    if a < 0:
        a += 360.0
    if a < 45.0 or a >= 315.0:
        return [Cell.FRONT_UPPER_LEFT, Cell.FRONT_UPPER_RIGHT]
    if a < 135.0:
        return list(LEFT_SIDE)
    if a < 225.0:
        return [Cell.BACK_UPPER_LEFT, Cell.BACK_UPPER_RIGHT]
    return list(RIGHT_SIDE)


def _hit_speed(intensity: Optional[float], damage: Optional[float]) -> int:
    scale = None
    if isinstance(intensity, (int, float)):
        scale = float(intensity)
        if scale > 1.0:
            scale = min(1.0, scale / 100.0)
    elif isinstance(damage, (int, float)) and damage > 0:
        scale = min(1.0, float(damage) / 40.0)
    if scale is None:
        return 7
    return max(3, min(10, int(round(3 + scale * 7))))


def map_event_to_haptics(event: Vermintide2Event) -> List[Tuple[int, int]]:
    """Map a Vermintide 2 event to vest (cell, speed) commands."""
    event_type = str(event.type or "")
    angle = event.params.get("angle")
    intensity = event.params.get("intensity")
    damage = event.params.get("damage")
    commands: List[Tuple[int, int]] = []

    if event_type == "handgun_fire":
        commands.extend((cell, 5) for cell in list(LEFT_ARM) + list(RIGHT_ARM))
    elif event_type == "shotgun_fire":
        commands.extend((cell, 8) for cell in list(LEFT_SIDE) + list(RIGHT_SIDE))
    elif event_type == "crossbow_fire":
        commands.extend((cell, 6) for cell in list(LEFT_ARM) + list(RIGHT_ARM))
    elif event_type == "bow_fire":
        commands.extend((cell, 4) for cell in list(LEFT_ARM) + list(RIGHT_ARM))
    elif event_type == "staff_fire":
        commands.extend((cell, 5) for cell in list(LEFT_ARM) + list(RIGHT_ARM))
    elif event_type in ("beam_fire", "flamer_fire"):
        commands.append((Cell.FRONT_UPPER_LEFT, 3))
        commands.append((Cell.FRONT_UPPER_RIGHT, 3))
    elif event_type == "melee_hit":
        commands.extend((cell, 5) for cell in list(LEFT_ARM) + list(RIGHT_ARM))
    elif event_type == "player_hit":
        hit_angle = angle if isinstance(angle, (int, float)) else None
        speed = _hit_speed(
            intensity if isinstance(intensity, (int, float)) else None,
            damage if isinstance(damage, (int, float)) else None,
        )
        commands.extend((cell, speed) for cell in cells_for_hit_angle(hit_angle))
    elif event_type in ("knocked_down", "death"):
        speed = 8 if event_type == "knocked_down" else 10
        commands.extend((cell, speed) for cell in ALL_CELLS)
    elif event_type in ("disabler", "disabler_start"):
        commands.extend((cell, 7) for cell in ALL_CELLS)
    elif event_type == "block":
        commands.append((Cell.FRONT_UPPER_LEFT, 4))
        commands.append((Cell.FRONT_UPPER_RIGHT, 4))
        commands.extend((cell, 3) for cell in list(LEFT_ARM) + list(RIGHT_ARM))
    elif event_type in ("perfect_block", "timed_block"):
        commands.append((Cell.FRONT_UPPER_LEFT, 7))
        commands.append((Cell.FRONT_UPPER_RIGHT, 7))
        commands.extend((cell, 6) for cell in list(LEFT_ARM) + list(RIGHT_ARM))
    elif event_type == "guard_broken":
        commands.extend((cell, 8) for cell in list(LEFT_SIDE) + list(RIGHT_SIDE))
    elif event_type == "push":
        commands.extend((cell, 4) for cell in list(LEFT_ARM) + list(RIGHT_ARM))
    elif event_type == "reload":
        commands.append((Cell.FRONT_LOWER_LEFT, 4))
        commands.append((Cell.FRONT_LOWER_RIGHT, 4))
    elif event_type == "weapon_swap":
        commands.append((Cell.FRONT_LOWER_RIGHT, 3))
    elif event_type == "heal":
        commands.extend((cell, 4) for cell in LOWER_CELLS)
    elif event_type == "overcharge":
        commands.append((Cell.BACK_UPPER_LEFT, 4))
        commands.append((Cell.BACK_UPPER_RIGHT, 4))
        commands.append((Cell.FRONT_UPPER_LEFT, 3))
        commands.append((Cell.FRONT_UPPER_RIGHT, 3))
    elif event_type == "low_health":
        commands.append((Cell.FRONT_LOWER_LEFT, 2))
        commands.append((Cell.FRONT_LOWER_RIGHT, 2))
    elif event_type == "ability":
        commands.append((Cell.FRONT_UPPER_LEFT, 5))
        commands.append((Cell.FRONT_UPPER_RIGHT, 5))
        commands.append((Cell.BACK_UPPER_LEFT, 4))
        commands.append((Cell.BACK_UPPER_RIGHT, 4))
    elif event_type == "boss_spawn":
        commands.extend((cell, 6) for cell in ALL_CELLS)
    elif event_type == "revive":
        commands.extend((cell, 4) for cell in LOWER_CELLS)
    elif event_type == "dodge":
        commands.append((Cell.FRONT_LOWER_LEFT, 2))
        commands.append((Cell.FRONT_LOWER_RIGHT, 2))

    return commands


class Vermintide2Manager:
    """TCP-client handler for Warhammer: Vermintide 2."""

    def __init__(
        self,
        on_game_event: Optional[GameEventCallback] = None,
        on_trigger: Optional[TriggerCallback] = None,
        on_recoil: Optional[RecoilCallback] = None,
    ) -> None:
        self.on_game_event = on_game_event
        self.on_trigger = on_trigger
        self.on_recoil = on_recoil
        self._enabled = False
        self.events_received = 0
        self.last_event_ts: Optional[float] = None
        self.last_event_type: Optional[str] = None
        self._solenoid_enabled = True
        self._solenoid_recoil_ms = DEFAULT_RECOIL_MS
        self._enabled_events: Dict[str, bool] = dict(DEFAULT_ENABLED_EVENTS)
        self._last_fire_ts: Dict[str, float] = {}
        self._last_recoil_ts = 0.0
        self._low_health_stop = threading.Event()
        self._low_health_thread: Optional[threading.Thread] = None
        self._disabler_stop = threading.Event()
        self._disabler_thread: Optional[threading.Thread] = None
        self._loop_lock = threading.Lock()

    @property
    def enabled(self) -> bool:
        return self._enabled

    @property
    def is_running(self) -> bool:
        return self._enabled

    @property
    def enabled_events(self) -> Dict[str, bool]:
        return dict(self._enabled_events)

    def is_event_enabled(self, event_type: str) -> bool:
        key = toggle_key_for_event(event_type)
        if key not in self._enabled_events:
            return False
        return bool(self._enabled_events.get(key, False))

    def enable(
        self,
        solenoid_recoil: Optional[Dict[str, Any]] = None,
        enabled_events: Optional[Dict[str, Any]] = None,
    ) -> None:
        settings = parse_solenoid_settings(solenoid_recoil)
        self._solenoid_enabled = bool(settings["enabled"])
        self._solenoid_recoil_ms = int(settings["duration_ms"])
        self._enabled_events = normalize_enabled_events(enabled_events)
        self._enabled = True
        logger.info(
            "[vermintide2] enabled (solenoid_recoil=%s duration_ms=%s enabled_events=%s)",
            self._solenoid_enabled,
            self._solenoid_recoil_ms,
            self._enabled_events,
        )

    def disable(self) -> None:
        self._stop_low_health()
        self._stop_disabler()
        self._enabled = False
        logger.info("[vermintide2] disabled")

    def start(
        self,
        solenoid_recoil: Optional[Dict[str, Any]] = None,
        enabled_events: Optional[Dict[str, Any]] = None,
    ) -> Tuple[bool, Optional[str]]:
        self.enable(solenoid_recoil, enabled_events=enabled_events)
        return True, None

    def stop(self) -> bool:
        self.disable()
        return True

    def process_event(
        self,
        event_name: str,
        hand: Optional[str] = None,
        priority: int = 0,
        angle: Optional[float] = None,
        weapon: Optional[str] = None,
        intensity: Optional[float] = None,
        damage: Optional[float] = None,
    ) -> bool:
        """Handle one vermintide2_event from the game mod. Returns False if ignored."""
        if not self._enabled:
            return False
        name = str(event_name or "").strip()
        if not name:
            return False

        if name == "fire":
            name = classify_weapon(weapon)
        if name == "timed_block":
            name = "perfect_block"

        params: Dict[str, Any] = {"priority": int(priority or 0)}
        if hand:
            params["hand"] = str(hand)
        if angle is not None:
            try:
                params["angle"] = float(angle)
            except (TypeError, ValueError):
                pass
        if weapon:
            params["weapon"] = str(weapon)
        if intensity is not None:
            try:
                params["intensity"] = float(intensity)
            except (TypeError, ValueError):
                pass
        if damage is not None:
            try:
                params["damage"] = float(damage)
            except (TypeError, ValueError):
                pass

        event = Vermintide2Event(type=name, raw=name, params=params)
        self.events_received += 1
        self.last_event_ts = event.timestamp
        self.last_event_type = name

        if self.on_game_event:
            self.on_game_event(name, params)

        if name == "hello":
            return True
        if name == "low_health_start":
            if self.is_event_enabled("low_health"):
                self._start_low_health()
            return True
        if name == "low_health_end":
            self._stop_low_health()
            return True
        if name == "disabler_start":
            if self.is_event_enabled("disabler"):
                self._pulse_named("disabler")
                self._start_disabler()
            return True
        if name == "disabler_stop":
            self._stop_disabler()
            return True
        if name in ("death", "knocked_down"):
            self._stop_low_health()
            self._stop_disabler()

        if not self.is_event_enabled(name):
            return True

        if name in _FIRE_EVENTS and not self._allow_fire_pulse(name):
            self._maybe_recoil(name, weapon)
            return True

        self._pulse_named(name, event)

        if name in _FIRE_EVENTS:
            self._maybe_recoil(name, weapon)

        return True

    def _allow_fire_pulse(self, event_type: str) -> bool:
        now = time.monotonic()
        gap = _FIRE_DEBOUNCE_S.get(event_type, 0.05)
        last = self._last_fire_ts.get(event_type, 0.0)
        if now - last < gap:
            return False
        self._last_fire_ts[event_type] = now
        return True

    def _maybe_recoil(self, event_type: str, weapon: Optional[str]) -> None:
        if not self._solenoid_enabled or event_type not in _FIRE_RECOIL_WEAPON:
            return
        now = time.monotonic()
        if now - self._last_recoil_ts < _RECOIL_DEBOUNCE_S:
            return
        self._last_recoil_ts = now
        weapon_key = str(weapon or _FIRE_RECOIL_WEAPON[event_type])
        duration_ms = duration_ms_for_weapon(
            _FIRE_RECOIL_WEAPON[event_type] if not weapon else weapon_key,
            self._solenoid_recoil_ms,
        )
        self._pulse_recoil(duration_ms)

    def _pulse_named(
        self, event_type: str, event: Optional[Vermintide2Event] = None
    ) -> None:
        mapped = event if event is not None else Vermintide2Event(type=event_type)
        for cell, speed in map_event_to_haptics(mapped):
            self._trigger(cell, speed)

    def _trigger(self, cell: int, speed: int) -> None:
        if not self.on_trigger:
            return
        self.on_trigger(int(cell), int(speed))

    def _pulse_recoil(self, duration_ms: int) -> None:
        if not self.on_recoil:
            return
        self.on_recoil(int(duration_ms))

    def _start_low_health(self) -> None:
        with self._loop_lock:
            if self._low_health_thread is not None and self._low_health_thread.is_alive():
                return
            self._low_health_stop.clear()
            thread = threading.Thread(
                target=self._low_health_loop,
                name="vermintide2-low-health",
                daemon=True,
            )
            self._low_health_thread = thread
            thread.start()

    def _stop_low_health(self) -> None:
        with self._loop_lock:
            self._low_health_stop.set()
            thread = self._low_health_thread
            self._low_health_thread = None
        if thread is not None and thread.is_alive():
            thread.join(timeout=1.5)

    def _low_health_loop(self) -> None:
        while self._enabled and not self._low_health_stop.is_set():
            if self.is_event_enabled("low_health"):
                self._pulse_named("low_health")
            if self._low_health_stop.wait(_LOW_HEALTH_INTERVAL_S):
                break

    def _start_disabler(self) -> None:
        with self._loop_lock:
            if self._disabler_thread is not None and self._disabler_thread.is_alive():
                return
            self._disabler_stop.clear()
            thread = threading.Thread(
                target=self._disabler_loop,
                name="vermintide2-disabler",
                daemon=True,
            )
            self._disabler_thread = thread
            thread.start()

    def _stop_disabler(self) -> None:
        with self._loop_lock:
            self._disabler_stop.set()
            thread = self._disabler_thread
            self._disabler_thread = None
        if thread is not None and thread.is_alive():
            thread.join(timeout=1.5)

    def _disabler_loop(self) -> None:
        # First pulse already fired on disabler_start.
        while self._enabled and not self._disabler_stop.wait(_DISABLER_INTERVAL_S):
            if self.is_event_enabled("disabler"):
                self._pulse_named("disabler")
