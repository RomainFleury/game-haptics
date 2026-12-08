# Star Citizen Integration

## Status: BETA (local telemetry draft)

## Overview

Star Citizen now exposes a **local gRPC telemetry service** that tools on the
same PC can read. This is the preferred integration path for Third Space Vest
haptics. The older Game.log watcher approach remains useful as a fallback for
death direction vectors, but telemetry covers ship systems, vitals, force
feedback, and discrete seat/death events at ~20 Hz.

CIG has not published an official public API document. Community research
(Pipeline Discord / Oshida notes, GameGlass data reference, voidput /
greenygh0st / Sokren tooling) reconstructed the service from embedded protobuf
descriptors.

## Enable telemetry in the game

Add to `user.cfg` in the LIVE or PTU install folder
(e.g. `...\Roberts Space Industries\StarCitizen\LIVE\user.cfg`):

```
server.game.telemetry.enabled = 1
```

Optional related cvars (community-documented):

| Setting | Purpose |
|---------|---------|
| `server.game.telemetry.enabled` | Starts local services + telemetry |
| `server.game.telemetry.trigger.actions.enabled` | Allow TriggerGameAction writes |
| `server.game.telemetry.stream.interval.ms` | Frame interval (50 ~= 20 Hz) |
| `grpc.client.server.port` | Override listen port |
| `grpc.client.server.external` | Bind `0.0.0.0` (LAN) instead of localhost |

On startup, Game.log should show something like:

```
Service 'sc.game.telemetry.v1.GameTelemetryService' registered
Local services server is running on 127.0.0.1:2942
```

**Default host/port used by this draft:** `127.0.0.1:2942`

> Note: Some PTU builds have temporarily disabled the listener even when the
> cvar is set. LIVE 4.10.x has been reported working for read-only streaming.
> Always verify the port is open before debugging the vest side.

## Architecture

```
Star Citizen (local gRPC :2942)
        │ TelemetryStream (~20 Hz)
        ▼
StarCitizenManager (daemon)
        │ diffs frames → haptic events
        ▼
Vest cells via daemon trigger callbacks
```

Service: `sc.game.telemetry.v1.GameTelemetryService`

| RPC | Role |
|-----|------|
| `TelemetryStream` | Server-streaming frames |
| `ListTriggerableActions` | Allowlisted action names (write path) |
| `TriggerGameAction` | Fire an allowlisted action |

This draft consumes **TelemetryStream** only (read path). Write actions are
documented for future sim-pit / panel work but not wired to the vest.

## Stream sections used for haptics

| Section | Useful fields | Haptic mapping |
|---------|---------------|----------------|
| `events` | spawn, dead, downed, respawn, enter/leave seat | Death / seat transitions |
| `actor.vitals` | health, oxygen, heart_rate | Damage, low health/O2, heartbeat |
| `actor.environment` | ambient_radiation_rate | Radiation pulse |
| `vehicle.state.health` | hull | Ship damage |
| `vehicle.state.shields` | level + faces[] | Shield hits (faces → direction) |
| `vehicle.state.flight.instruments` | boost, g_meter | Boost / G-force rumble |
| `vehicle.state.annunciators` | MAJOR/MINOR warnings | Warning buzz |
| `vehicle.state.quantum_travel` | aligning / traveling | Quantum spool feel |
| `force_feedback` | gunfire, stick_shaker | Weapon / stall-style shake |

Player world position is **not** exposed.

## Daemon commands

| Command | Purpose |
|---------|---------|
| `starcitizen_start` | Start reconnecting reader (`telemetry_host`, `telemetry_port`, `enabled_events`) |
| `starcitizen_stop` | Stop reader |
| `starcitizen_status` | running / connected / last error / event stats |
| `starcitizen_ingest` | Push a JSON frame (`frame: {...}`) without live gRPC |
| `starcitizen_event` | Inject a discrete haptic event for testing |

### Examples

```bash
# Start (defaults 127.0.0.1:2942)
echo '{"cmd":"starcitizen_start","req_id":"1"}' | nc 127.0.0.1 5050

# Status
echo '{"cmd":"starcitizen_status","req_id":"2"}' | nc 127.0.0.1 5050

# Inject a ship hit without the game running
echo '{"cmd":"starcitizen_event","req_id":"3","event":"ship_damage","damage":0.2}' | nc 127.0.0.1 5050

# Ingest a synthetic frame pair via two calls (health drop)
echo '{"cmd":"starcitizen_ingest","req_id":"4","frame":{"actor":{"vitals":{"health":{"current":100,"max":100}}}}}' | nc 127.0.0.1 5050
echo '{"cmd":"starcitizen_ingest","req_id":"5","frame":{"actor":{"vitals":{"health":{"current":70,"max":100}}}}}' | nc 127.0.0.1 5050
```

## Optional Python deps

Live gRPC streaming needs:

```bash
pip install "modern-third-space[starcitizen]"
# or: pip install grpcio protobuf
```

Without those packages the manager still starts and accepts
`starcitizen_ingest` / `starcitizen_event` for development.

Community-reconstructed schema lives at:

`modern-third-space/src/modern_third_space/integrations/starcitizen/telemetry.proto`

## Implementation files

| File | Role |
|------|------|
| `server/starcitizen_manager.py` | Frame diffing, haptic map, manager |
| `integrations/starcitizen/client.py` | gRPC TelemetryStream client |
| `integrations/starcitizen/telemetry.proto` | Reconstructed schema |
| `integrations/registry.py` | `starcitizen` registration |

## Fallback: Game.log watcher

Still documented in `STAR_CITIZEN_EVENTS_ANALYSIS.md`. Useful extras the
telemetry stream currently lacks:

- Death **direction vectors** from `<Actor Death>` lines
- Some hostility / attachment log patterns

A future hybrid can merge log direction into telemetry death events.

## Known limitations

- Unofficial / unstable across patches (PTU has dropped the listener before)
- No official units for many floats
- Shield face index → vest direction mapping is assumed (front/back/left/right)
- Force-feedback gunfire/shaker thresholds need in-game calibration
- TriggerGameAction write path not implemented yet
- Electron UI panel not included in this draft

## References

- Reddit discussion of local telem / sim-pit intent:
  https://www.reddit.com/r/starcitizen/comments/1y0t13f/am_i_way_off_here_or_is_the_addition_of_local/
- GameGlass Star Citizen data reference: https://gameglass.gg/games/star-citizen/data
- Community clients: voidput/sc-telemetry, Sokren/sc-telemetry-deck, greenygh0st notes
