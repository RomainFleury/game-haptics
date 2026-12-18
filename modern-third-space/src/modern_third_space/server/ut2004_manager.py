"""
Unreal Tournament 2004 integration manager.

A client-only UnrealScript package connects to the daemon as a TCP client and
sends `ut2004_event` commands for local gun fire, directional hits, and death.
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from typing import Any, Callable, Dict, List, Optional, Tuple

from ..relay.recoil import (
    DEFAULT_RECOIL_MS,
    duration_ms_for_weapon,
    parse_solenoid_settings,
    should_pulse_recoil_for_weapon,
)
from ..vest.cell_layout import ALL_CELLS, LEFT_SIDE, RIGHT_SIDE, Cell

logger = logging.getLogger(__name__)

GameEventCallback = Callable[[str, dict], None]
TriggerCallback = Callable[[int, int], None]
RecoilCallback = Callable[[int], None]

# Vest-only toggles (solenoid recoil is gated separately via solenoid_recoil.enabled).
DEFAULT_ENABLED_EVENTS: Dict[str, bool] = {
    "gun_fire": True,
    "player_hit": True,
    "death": True,
}

# Recoil Link / USB solenoid should not click on every minigun pellet.
RECOIL_DEBOUNCE_S = 0.08

_NO_RECOIL_TOKENS = (
    "shield",
    "translocator",
    "painter",
    "redeemer",
    "balllauncher",
)


def normalize_enabled_events(raw: Optional[Dict[str, Any]]) -> Dict[str, bool]:
    """Merge a partial enabled_events payload with defaults (all True)."""
    enabled = dict(DEFAULT_ENABLED_EVENTS)
    if isinstance(raw, dict):
        for key, value in raw.items():
            if isinstance(key, str) and key in enabled:
                enabled[key] = bool(value)
    return enabled


def recoil_key_for_weapon(weapon: Optional[str]) -> str:
    """Map a UT2004 weapon class string onto pistol / rifle / shotgun."""
    raw = str(weapon or "").strip().lower()
    raw = raw.replace("class'", "").replace("'", "")
    if "." in raw:
        raw = raw.rsplit(".", 1)[-1]
    raw = raw.replace("-", "").replace(" ", "").replace("_", "")

    if raw in ("pistol", "rifle", "shotgun"):
        return raw
    if any(token in raw for token in ("bio", "gesbio")):
        return "pistol"
    if any(token in raw for token in ("flak", "rocket", "redeemer", "ion", "grenade", "shotgun")):
        return "shotgun"
    if any(
        token in raw
        for token in (
            "shock",
            "sniper",
            "lightning",
            "classic",
            "avril",
            "rifle",
        )
    ):
        return "rifle"
    if any(
        token in raw
        for token in (
            "assault",
            "minigun",
            "link",
            "stinger",
        )
    ):
        return "rifle"
    return "pistol"


def should_pulse_ut2004_recoil(weapon: Optional[str]) -> bool:
    """Skip mechanical recoil for melee / utility weapons."""
    raw = str(weapon or "").strip().lower()
    if any(token in raw for token in _NO_RECOIL_TOKENS):
        return False
    return should_pulse_recoil_for_weapon(weapon)


def cells_for_hit_angle(angle: Optional[float]) -> List[int]:
    """
    Map hit rotation to vest cells.

    0 deg is front, 90 deg is left, 180 deg is back, 270 deg is right.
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


@dataclass
class UT2004Event:
    type: str
    raw: str = ""
    params: Dict[str, Any] = field(default_factory=dict)
    timestamp: float = 0.0

    def __post_init__(self) -> None:
        if self.timestamp == 0.0:
            self.timestamp = time.time()


def map_event_to_haptics(event: UT2004Event) -> List[Tuple[int, int]]:
    """Map a UT2004 event to vest (cell, speed) commands."""
    event_type = str(event.type or "")
    intensity = event.params.get("intensity")
    commands: List[Tuple[int, int]] = []

    hit_speed = 7
    if isinstance(intensity, (int, float)):
        try:
            t = max(0.0, min(1.0, float(intensity)))
            hit_speed = int(round(3 + t * 6))
        except (TypeError, ValueError):
            hit_speed = 7

    if event_type == "gun_fire":
        commands.append((Cell.FRONT_UPPER_LEFT, 5))
        commands.append((Cell.FRONT_UPPER_RIGHT, 5))

    elif event_type == "player_hit":
        angle = event.params.get("angle")
        hit_angle = angle if isinstance(angle, (int, float)) else None
        commands.extend((cell, hit_speed) for cell in cells_for_hit_angle(hit_angle))

    elif event_type == "death":
        commands.extend((cell, 10) for cell in ALL_CELLS)

    return commands


class UT2004Manager:
    """TCP-client handler for Unreal Tournament 2004."""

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
        self._last_recoil_ts = 0.0

    @property
    def enabled(self) -> bool:
        return self._enabled

    @property
    def is_running(self) -> bool:
        return self._enabled

    @property
    def enabled_events(self) -> Dict[str, bool]:
        return dict(self._enabled_events)

    def is_vest_event_enabled(self, event_type: str) -> bool:
        if event_type not in self._enabled_events:
            return True
        return bool(self._enabled_events.get(event_type, True))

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
        self._last_recoil_ts = 0.0
        logger.info(
            "[ut2004] enabled (solenoid_recoil=%s duration_ms=%s enabled_events=%s)",
            self._solenoid_enabled,
            self._solenoid_recoil_ms,
            self._enabled_events,
        )

    def disable(self) -> None:
        self._enabled = False
        logger.info("[ut2004] disabled")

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
        angle: Optional[float] = None,
        weapon: Optional[str] = None,
        intensity: Optional[float] = None,
        damage: Optional[float] = None,
    ) -> bool:
        """Handle one ut2004_event from the game mod. Returns False if ignored."""
        if not self._enabled:
            return False
        name = str(event_name or "").strip()
        if not name:
            return False

        params: Dict[str, Any] = {}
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

        event = UT2004Event(type=name, raw=name, params=params)
        self.events_received += 1
        self.last_event_ts = event.timestamp
        self.last_event_type = name

        if self.on_game_event:
            self.on_game_event(name, params)

        # Vest cells and solenoid are independent: enabled_events gates vest only.
        if self.is_vest_event_enabled(name):
            for cell, speed in map_event_to_haptics(event):
                self._trigger(cell, speed)

        if self._solenoid_enabled and name == "gun_fire":
            self._maybe_pulse_recoil(weapon)

        return True

    def _maybe_pulse_recoil(self, weapon: Optional[str]) -> None:
        if not should_pulse_ut2004_recoil(weapon):
            return
        now = time.monotonic()
        if self._last_recoil_ts and (now - self._last_recoil_ts) < RECOIL_DEBOUNCE_S:
            return
        self._last_recoil_ts = now
        key = recoil_key_for_weapon(weapon)
        duration_ms = duration_ms_for_weapon(key, self._solenoid_recoil_ms)
        self._pulse_recoil(duration_ms)

    def _trigger(self, cell: int, speed: int) -> None:
        if not self.on_trigger:
            return
        self.on_trigger(int(cell), int(speed))

    def _pulse_recoil(self, duration_ms: int) -> None:
        if not self.on_recoil:
            return
        self.on_recoil(int(duration_ms))
