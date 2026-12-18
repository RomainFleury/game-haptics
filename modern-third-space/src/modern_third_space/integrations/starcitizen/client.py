"""
gRPC client for Star Citizen's official local GameTelemetryService.

grpcio/protobuf ship with the TSC Haptics app + daemon build. Converts stream
responses into plain dicts that starcitizen_manager.normalize_frame understands.

Star Citizen SDK 5.0.4:
https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Iterator, Optional, Sequence, Tuple

logger = logging.getLogger(__name__)

PASSPHRASE_MAX_LEN = 128
AUTH_METADATA_KEY = "authorization"
PASSPHRASE_HINT = (
    "Copy Game Telemetry Passphrase from Options > Comms, FOIP, VR & Head Tracking."
)


def validate_telemetry_passphrase(value: Optional[str]) -> Tuple[str, Optional[str]]:
    """
    Trim and validate a Game Telemetry Passphrase.

    Official rules: up to 128 printable ASCII characters, with no space at
    either end. Empty input is treated as missing, not invalid.
    """
    if not isinstance(value, str):
        return "", None
    cleaned = value.strip()
    if not cleaned:
        return "", None
    if len(cleaned) > PASSPHRASE_MAX_LEN:
        return "", "Game Telemetry Passphrase must be at most 128 characters."
    if any(ord(ch) < 0x20 or ord(ch) > 0x7E for ch in cleaned):
        return "", "Game Telemetry Passphrase may hold only printable ASCII characters."
    return cleaned, None


def normalize_telemetry_passphrase(value: Optional[str]) -> str:
    """Return a validated passphrase, or empty if missing or invalid."""
    cleaned, error = validate_telemetry_passphrase(value)
    if error:
        return ""
    return cleaned


def telemetry_call_metadata(
    passphrase: Optional[str],
) -> Optional[Tuple[Tuple[str, str], ...]]:
    """Build gRPC metadata `authorization: Bearer <passphrase>`."""
    cleaned = normalize_telemetry_passphrase(passphrase)
    if not cleaned:
        return None
    return ((AUTH_METADATA_KEY, f"Bearer {cleaned}"),)


def describe_stream_error(exc: BaseException, has_passphrase: bool) -> str:
    """Map a gRPC/stream failure to a player-facing message. Never includes the passphrase."""
    details = str(exc)
    code_name = ""
    try:
        import grpc

        if isinstance(exc, grpc.RpcError):
            code = exc.code()
            code_name = getattr(code, "name", "") or str(code)
            details = exc.details() or details
    except Exception:
        pass

    haystack = f"{code_name} {details}".lower()
    if "resource_exhausted" in haystack:
        return (
            "Star Citizen briefly blocked telemetry after a burst of wrong passphrases. "
            "Wait a second, then Start again with the current Game Telemetry Passphrase."
        )
    if "unavailable" in haystack and "passphrase" in haystack:
        return (
            "Star Citizen does not have a Game Telemetry Passphrase yet. "
            + PASSPHRASE_HINT
        )
    auth_failed = (
        "unauthenticated" in haystack
        or "unauthorized" in haystack
        or "permission_denied" in haystack
        or "passphrase" in haystack
        or "authorization" in haystack
    )
    if auth_failed:
        if not has_passphrase:
            return (
                "Star Citizen 5.0 requires the Game Telemetry Passphrase. " + PASSPHRASE_HINT
            )
        return (
            "The game rejected the Game Telemetry Passphrase. "
            + PASSPHRASE_HINT
            + " Regenerating the passphrase closes open streams."
        )
    if not has_passphrase:
        return (
            (details or "Star Citizen telemetry stream failed")
            + ". Star Citizen 5.0 also needs the Game Telemetry Passphrase. "
            + PASSPHRASE_HINT
        )
    return details or "Star Citizen telemetry stream failed"


def grpc_deps_available() -> bool:
    try:
        import grpc  # noqa: F401
        from . import telemetry_pb2  # noqa: F401
        from . import telemetry_pb2_grpc  # noqa: F401

        return True
    except Exception:
        return False


def _msg_to_dict(message: Any) -> Dict[str, Any]:
    from google.protobuf.json_format import MessageToDict

    return MessageToDict(
        message,
        preserving_proto_field_name=True,
        use_integers_for_enums=True,
    )


def iter_telemetry_frames(
    host: str = "127.0.0.1",
    port: int = 2942,
    stop_check=None,
    passphrase: Optional[str] = None,
) -> Iterator[Dict[str, Any]]:
    """
    Yield official TelemetryStreamResponse dicts until stop_check() is true.

    Every call sends `authorization: Bearer <passphrase>`. This client only
    reads TelemetryStream; it never calls TriggerGameAction.
    """
    import grpc

    from . import telemetry_pb2, telemetry_pb2_grpc

    metadata: Optional[Sequence[Tuple[str, str]]] = telemetry_call_metadata(passphrase)
    if not metadata:
        raise RuntimeError(
            "Star Citizen 5.0 requires the Game Telemetry Passphrase. " + PASSPHRASE_HINT
        )

    target = f"{host}:{port}"
    channel = grpc.insecure_channel(target)
    try:
        grpc.channel_ready_future(channel).result(timeout=3.0)
        stub = telemetry_pb2_grpc.GameTelemetryServiceStub(channel)
        request = telemetry_pb2.TelemetryStreamRequest()
        stream = stub.TelemetryStream(request, metadata=metadata)
        for response in stream:
            if stop_check is not None and stop_check():
                break
            yield _msg_to_dict(response)
    finally:
        channel.close()


def probe_service(host: str, port: int, timeout: float = 2.0) -> tuple[bool, Optional[str]]:
    """Return (ok, error) after attempting a channel-ready wait."""
    if not grpc_deps_available():
        return False, "grpcio/protobuf not installed"
    try:
        import grpc

        channel = grpc.insecure_channel(f"{host}:{port}")
        try:
            grpc.channel_ready_future(channel).result(timeout=timeout)
            return True, None
        finally:
            channel.close()
    except Exception as exc:
        return False, str(exc)
