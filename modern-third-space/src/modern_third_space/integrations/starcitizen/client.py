"""
gRPC client for Star Citizen's local GameTelemetryService.

grpcio/protobuf ship with the TSC Haptics app + daemon build. Converts stream
responses into plain dicts that starcitizen_manager.normalize_frame understands.
"""

from __future__ import annotations

import logging
from typing import Any, Dict, Iterator, Optional

logger = logging.getLogger(__name__)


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
) -> Iterator[Dict[str, Any]]:
    """
    Yield TelemetryStreamResponse dicts until stop_check() is true or stream ends.
    """
    import grpc

    from . import telemetry_pb2, telemetry_pb2_grpc

    target = f"{host}:{port}"
    channel = grpc.insecure_channel(target)
    try:
        grpc.channel_ready_future(channel).result(timeout=3.0)
        stub = telemetry_pb2_grpc.GameTelemetryServiceStub(channel)
        request = telemetry_pb2.TelemetryStreamRequest()
        for response in stub.TelemetryStream(request):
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
