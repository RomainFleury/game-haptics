"""
Mafia III integration manager.

Tails ScriptHook/tsc_mafia3_haptics.log. The Lua mod writes one
`[TSCHaptics] <event>` line per change. This module turns those lines into
vest pulses and a callback the daemon broadcasts to the UI.
"""

from __future__ import annotations

import logging
import re
import time
from dataclasses import dataclass, field
from pathlib import Path
from threading import Thread
from typing import Callable, Optional

from ..relay.recoil import (
    DEFAULT_RECOIL_MS,
    duration_ms_for_weapon,
    parse_solenoid_settings,
    should_pulse_recoil_for_weapon,
)
from ..vest.cell_layout import (
    ALL_CELLS,
    FRONT_CELLS,
    LOWER_CELLS,
    UPPER_CELLS,
    Cell,
)

logger = logging.getLogger(__name__)

LOG_NAME = "tsc_mafia3_haptics.log"
GAME_EXE = "mafia3definitiveedition.exe"
HAPTICS_LINE = re.compile(r"\[TSCHaptics\]\s+(\w+)(?:\s+(.*))?$", re.IGNORECASE)

# Lines that update the UI but never pulse the vest.
STATUS_EVENTS = frozenset({"loaded", "ready", "critical_end"})

DEFAULT_ENABLED_EVENTS = {
    "gun_fire": True,
    "reload": True,
    "grenade": True,
    "medkit": True,
    "death": True,
    "critical": True,
    "armor_hit": True,
    "crash": True,
}

TriggerCallback = Callable[[int, int], None]
EventCallback = Callable[[str, dict], None]
RecoilCallback = Callable[[int], None]


@dataclass
class Mafia3Event:
    """One parsed haptic line."""

    type: str
    raw: str = ""
    params: dict = field(default_factory=dict)
    timestamp: float = 0.0

    def __post_init__(self) -> None:
        if self.timestamp == 0.0:
            self.timestamp = time.time()


def _coerce(value: str):
    if re.fullmatch(r"-?\d+", value):
        return int(value)
    if re.fullmatch(r"-?\d+\.\d+", value):
        return float(value)
    return value


def parse_haptics_line(line: str) -> Optional[Mafia3Event]:
    """Parse a `[TSCHaptics] event key=value` line. Other lines return None."""
    match = HAPTICS_LINE.search(line.strip())
    if not match:
        return None
    params: dict = {}
    rest = match.group(2) or ""
    for token in rest.split():
        if "=" not in token:
            continue
        key, value = token.split("=", 1)
        if key:
            params[key] = _coerce(value)
    return Mafia3Event(type=match.group(1).lower(), raw=line.strip(), params=params)


def map_event_to_haptics(event: Mafia3Event) -> list[tuple[int, int]]:
    """Map a Mafia III event to (cell, speed) pulses."""
    kind = event.type
    shots = event.params.get("shots", 1)
    try:
        shots = int(shots)
    except (TypeError, ValueError):
        shots = 1
    shots = max(1, min(4, shots))

    if kind == "gun_fire":
        pulses: list[tuple[int, int]] = []
        for _ in range(shots):
            pulses.append((Cell.FRONT_UPPER_LEFT, 6))
            pulses.append((Cell.FRONT_UPPER_RIGHT, 6))
        return pulses
    if kind == "reload":
        return [(Cell.FRONT_LOWER_LEFT, 3), (Cell.FRONT_LOWER_RIGHT, 3)]
    if kind == "grenade":
        return [(cell, 6) for cell in ALL_CELLS]
    if kind == "medkit":
        return [(cell, 2) for cell in LOWER_CELLS]
    if kind == "death":
        return [(cell, 8) for cell in ALL_CELLS]
    if kind == "critical":
        return [(cell, 4) for cell in UPPER_CELLS]
    if kind == "armor_hit":
        return [(cell, 5) for cell in FRONT_CELLS]
    if kind == "crash":
        return [(cell, 7) for cell in ALL_CELLS]
    return []


def _steam_library_roots() -> list[Path]:
    roots: list[Path] = []
    for vdf in (
        Path(r"C:\Program Files (x86)\Steam\steamapps\libraryfolders.vdf"),
        Path(r"C:\Program Files\Steam\steamapps\libraryfolders.vdf"),
        Path.home() / "Library" / "Application Support" / "Steam" / "steamapps" / "libraryfolders.vdf",
        Path.home() / ".steam" / "steam" / "steamapps" / "libraryfolders.vdf",
        Path.home() / ".local" / "share" / "Steam" / "steamapps" / "libraryfolders.vdf",
    ):
        if not vdf.exists():
            continue
        try:
            text = vdf.read_text(encoding="utf-8", errors="ignore")
        except OSError:
            continue
        for match in re.finditer(r'"path"\s+"([^"]+)"', text):
            roots.append(Path(match.group(1).replace("\\\\", "\\")))
    return roots


def auto_detect_game_dir() -> Optional[Path]:
    """Return the Mafia III folder that contains the definitive-edition exe."""
    names = ("Mafia III", "Mafia 3")
    candidates: list[Path] = [
        Path(r"S:\SteamLibrary\steamapps\common\Mafia III"),
        Path(r"C:\Program Files (x86)\Steam\steamapps\common\Mafia III"),
        Path(r"C:\Program Files\Steam\steamapps\common\Mafia III"),
    ]
    for root in _steam_library_roots():
        for name in names:
            candidates.append(root / "steamapps" / "common" / name)
    seen: set[str] = set()
    for folder in candidates:
        key = str(folder).lower()
        if key in seen:
            continue
        seen.add(key)
        if (folder / GAME_EXE).exists():
            return folder
    return None


def log_path_for_game_dir(game_dir: Path) -> Path:
    return game_dir / "ScriptHook" / LOG_NAME


class Mafia3Manager:
    """Tail the Mafia III haptic log and fire vest pulses."""

    def __init__(
        self,
        on_game_event: Optional[EventCallback] = None,
        on_trigger: Optional[TriggerCallback] = None,
        on_recoil: Optional[RecoilCallback] = None,
    ):
        self.on_game_event = on_game_event
        self.on_trigger = on_trigger
        self.on_recoil = on_recoil
        self._log_path: Optional[Path] = None
        self._running = False
        self._thread: Optional[Thread] = None
        self._last_position = 0
        self._events_received = 0
        self._last_event_ts: Optional[float] = None
        self._last_event_type: Optional[str] = None
        self._enabled = dict(DEFAULT_ENABLED_EVENTS)
        self._solenoid_recoil_enabled = True
        self._solenoid_recoil_ms = DEFAULT_RECOIL_MS
        self._last_recoil_ts = 0.0
        self._recoil_cooldown_s = 0.08

    @property
    def is_running(self) -> bool:
        return self._running

    @property
    def log_path(self) -> Optional[Path]:
        return self._log_path

    @property
    def events_received(self) -> int:
        return self._events_received

    @property
    def last_event_ts(self) -> Optional[float]:
        return self._last_event_ts

    @property
    def last_event_type(self) -> Optional[str]:
        return self._last_event_type

    def start(
        self,
        log_path: Optional[str] = None,
        enabled_events: Optional[dict] = None,
        solenoid_recoil: Optional[dict] = None,
    ) -> tuple[bool, Optional[str]]:
        """Start tailing the haptic log. The file may appear after the game loads the mod."""
        if self._running:
            return False, "Mafia III integration already running"

        if enabled_events:
            merged = dict(DEFAULT_ENABLED_EVENTS)
            for key, value in enabled_events.items():
                if isinstance(key, str):
                    merged[key] = bool(value)
            self._enabled = merged
        else:
            self._enabled = dict(DEFAULT_ENABLED_EVENTS)

        settings = parse_solenoid_settings(
            {"solenoid_recoil": solenoid_recoil} if solenoid_recoil is not None else None
        )
        self._solenoid_recoil_enabled = bool(settings["enabled"])
        self._solenoid_recoil_ms = int(settings["duration_ms"])
        self._last_recoil_ts = 0.0

        if log_path:
            self._log_path = Path(log_path)
        else:
            game_dir = auto_detect_game_dir()
            if game_dir is None:
                return False, "Could not find Mafia III. Browse to the game folder."
            self._log_path = log_path_for_game_dir(game_dir)

        self._running = True
        self._events_received = 0
        self._last_event_ts = None
        self._last_event_type = None
        try:
            self._last_position = self._log_path.stat().st_size if self._log_path.exists() else 0
        except OSError:
            self._last_position = 0

        self._thread = Thread(target=self._watch_loop, daemon=True)
        self._thread.start()
        logger.info("Mafia III integration started, watching: %s", self._log_path)
        return True, None

    def stop(self) -> bool:
        if not self._running:
            return False
        self._running = False
        if self._thread:
            self._thread.join(timeout=1.0)
            self._thread = None
        logger.info("Mafia III integration stopped")
        return True

    def _event_enabled(self, event_type: str) -> bool:
        if event_type in STATUS_EVENTS:
            return False
        return bool(self._enabled.get(event_type, True))

    def _watch_loop(self) -> None:
        while self._running:
            try:
                self._check_for_new_lines()
            except Exception as exc:
                logger.error("Error reading Mafia III haptic log: %s", exc)
            time.sleep(0.05)

    def _check_for_new_lines(self) -> None:
        if self._log_path is None or not self._log_path.exists():
            return
        try:
            current_size = self._log_path.stat().st_size
        except OSError:
            return
        if current_size < self._last_position:
            self._last_position = 0
        if current_size == self._last_position:
            return
        try:
            with open(self._log_path, "r", encoding="utf-8", errors="ignore") as handle:
                handle.seek(self._last_position)
                new_content = handle.read()
                self._last_position = handle.tell()
        except OSError as exc:
            logger.debug("Mafia III log read failed: %s", exc)
            return
        for line in new_content.splitlines():
            event = parse_haptics_line(line)
            if event is not None:
                self._on_event(event)

    def _on_event(self, event: Mafia3Event) -> None:
        self._events_received += 1
        self._last_event_ts = event.timestamp
        self._last_event_type = event.type
        logger.debug("Mafia III event: %s %s", event.type, event.params)

        if self._event_enabled(event.type):
            if self.on_trigger:
                for cell, speed in map_event_to_haptics(event):
                    self.on_trigger(cell, speed)
            if event.type == "gun_fire":
                self._maybe_recoil(event)

        if self.on_game_event:
            self.on_game_event(event.type, event.params)

    def _recoil_ms(self, weapon: str) -> int:
        base = duration_ms_for_weapon(weapon, self._solenoid_recoil_ms)
        lowered = weapon.lower()
        if lowered.startswith("rev_") or "shotgun" in lowered or lowered.startswith("sg_"):
            return max(base, 55)
        return base

    def _maybe_recoil(self, event: Mafia3Event) -> None:
        if not self._solenoid_recoil_enabled or not self.on_recoil:
            return
        weapon = str(event.params.get("weapon", "") or "")
        if weapon and not should_pulse_recoil_for_weapon(weapon):
            return
        now = time.time()
        if (now - self._last_recoil_ts) < self._recoil_cooldown_s:
            return
        self._last_recoil_ts = now
        try:
            self.on_recoil(self._recoil_ms(weapon))
        except Exception as exc:
            logger.warning("Mafia III solenoid recoil failed: %s", exc)
