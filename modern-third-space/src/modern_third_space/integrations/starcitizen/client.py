"""
gRPC client for Star Citizen's local GameTelemetryService.

grpcio/protobuf ship with the TSC Haptics app + daemon build. Converts stream
responses into plain dicts that starcitizen_manager.normalize_frame understands.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Iterator, Optional, Sequence, Tuple

logger = logging.getLogger(__name__)

PASSPHRASE_MAX_LEN = 128
AUTH_METADATA_KEY = "authorization"


def normalize_telemetry_passphrase(value: Optional[str]) -> str:
    """Return a trimmed passphrase, or empty if none was provided."""
    if not isinstance(value, str):
        return ""
    cleaned = value.strip()
    if len(cleaned) > PASSPHRASE_MAX_LEN:
        return cleaned[:PASSPHRASE_MAX_LEN]
    return cleaned


def telemetry_call_metadata(
    passphrase: Optional[str],
) -> Optional[Tuple[Tuple[str, str], ...]]:
    """Build gRPC metadata for the 5.0 Bearer passphrase, if one is set."""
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
                "Star Citizen 5.0 requires the Game Telemetry Passphrase. "
                "Copy it from Options > Comms, FOIP, VR & Head Tracking and paste it here."
            )
        return (
            "The game rejected the Game Telemetry Passphrase. "
            "Copy the current value from Options > Comms, FOIP, VR & Head Tracking. "
            "Regenerating the passphrase disconnects connected apps."
        )
    if not has_passphrase:
        return (
            (details or "Star Citizen telemetry stream failed")
            + ". Star Citizen 5.0 also needs the Game Telemetry Passphrase "
            "from Options > Comms, FOIP, VR & Head Tracking."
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
    Yield TelemetryStreamResponse dicts until stop_check() is true or stream ends.

    Star Citizen 5.0 expects `authorization: Bearer <passphrase>` on the stream.
    This client only reads TelemetryStream; it never calls TriggerGameAction.
    """
    import grpc

    from . import telemetry_pb2, telemetry_pb2_grpc

    target = f"{host}:{port}"
    channel = grpc.insecure_channel(target)
    metadata: Optional[Sequence[Tuple[str, str]]] = telemetry_call_metadata(passphrase)
    try:
        grpc.channel_ready_future(channel).result(timeout=3.0)
        stub = telemetry_pb2_grpc.GameTelemetryServiceStub(channel)
        request = telemetry_pb2.TelemetryStreamRequest()
        stream = (
            stub.TelemetryStream(request, metadata=metadata)
            if metadata
            else stub.TelemetryStream(request)
        )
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
