"""Star Citizen official local telemetry helpers (SDK 5.0.4 schema)."""

from __future__ import annotations

__all__ = [
    "TELEMETRY_SERVICE",
    "DEFAULT_HOST",
    "DEFAULT_PORT",
]

TELEMETRY_SERVICE = "sc.game.telemetry.v1.GameTelemetryService"
DEFAULT_HOST = "127.0.0.1"
DEFAULT_PORT = 2942
