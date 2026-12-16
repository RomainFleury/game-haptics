"""
Call of Juarez: Bound in Blood integration manager.

A native dinput8.dll probe in the game process connects to the daemon as a TCP
client and sends `coj2_event` commands for local gun/bow fire and player hits.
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
)
from ..vest.cell_layout import ALL_CELLS, Cell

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


def normalize_enabled_events(raw: Optional[Dict[str, Any]]) -> Dict[str, bool]:
    """Merge a partial enabled_events payload with defaults (all True)."""
    enabled = dict(DEFAULT_ENABLED_EVENTS)
    if isinstance(raw, dict):
        for key, value in raw.items():
            if isinstance(key, str) and key in enabled:
                enabled[key] = bool(value)
    return enabled


@dataclass
class Coj2Event:
    type: str
    raw: str = ""
    params: Dict[str, Any] = field(default_factory=dict)
    timestamp: float = 0.0

    def __post_init__(self) -> None:
        if self.timestamp == 0.0:
            self.timestamp = time.time()


def map_event_to_haptics(event: Coj2Event) -> List[Tuple[int, int]]:
    """Map a CoJ2 event to vest (cell, speed) commands."""
    event_type = str(event.type or "")
    commands: List[Tuple[int, int]] = []

    if event_type == "gun_fire":
        # Upper chest recoil for pistols / rifles / bow release.
        commands.append((Cell.FRONT_UPPER_LEFT, 5))
        commands.append((Cell.FRONT_UPPER_RIGHT, 5))

    elif event_type == "player_hit":
        commands.append((Cell.FRONT_UPPER_LEFT, 7))
        commands.append((Cell.FRONT_UPPER_RIGHT, 7))
        commands.append((Cell.FRONT_LOWER_LEFT, 6))
        commands.append((Cell.FRONT_LOWER_RIGHT, 6))

    elif event_type == "death":
        commands.extend((cell, 10) for cell in ALL_CELLS)

    return commands


class Coj2Manager:
    """TCP-client handler for Call of Juarez: Bound in Blood."""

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
        logger.info(
            "[coj2] enabled (solenoid_recoil=%s duration_ms=%s enabled_events=%s)",
            self._solenoid_enabled,
            self._solenoid_recoil_ms,
            self._enabled_events,
        )

    def disable(self) -> None:
        self._enabled = False
        logger.info("[coj2] disabled")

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

    def process_event(self, event_name: str) -> bool:
        """Handle one coj2_event from the game mod. Returns False if ignored."""
        if not self._enabled:
            return False
        name = str(event_name or "").strip()
        if not name:
            return False

        event = Coj2Event(type=name, raw=name)
        self.events_received += 1
        self.last_event_ts = event.timestamp
        self.last_event_type = name

        if self.on_game_event:
            self.on_game_event(name, {})

        # Vest cells and solenoid are independent: enabled_events gates vest only.
        if self.is_vest_event_enabled(name):
            for cell, speed in map_event_to_haptics(event):
                self._trigger(cell, speed)

        if self._solenoid_enabled and name == "gun_fire":
            duration_ms = duration_ms_for_weapon("pistol", self._solenoid_recoil_ms)
            self._pulse_recoil(duration_ms)

        return True

    def _trigger(self, cell: int, speed: int) -> None:
        if not self.on_trigger:
            return
        self.on_trigger(int(cell), int(speed))

    def _pulse_recoil(self, duration_ms: int) -> None:
        if not self.on_recoil:
            return
        self.on_recoil(int(duration_ms))
