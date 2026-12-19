# Star Citizen Integration

## Status: BETA (official local telemetry)

## Overview

Star Citizen 5.0 hosts the official **Telemetry API**: a local gRPC service
that tools on the same PC can read. **TSC Haptics uses this telemetry path
only** for Star Citizen haptics (vest cells now; bass shakers / FFB routing
planned in the UI).

Official sources:

- Telemetry API guide: https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/
- API reference (SDK 5.0.4): https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/
- SDK schemas: https://github.com/cig-oss/starcitizen-sdk

Telemetry covers ship systems, vitals, and discrete seat/death events at
**20 Hz** by default (`server.game.telemetry.stream.interval.ms = 50`).
Several apps can connect at the same time.

## Enable telemetry in the game (Star Citizen 5.0)

Follow the official in-game setup:

1. In Star Citizen, open **Options > Comms, FOIP, VR & Head Tracking**,
   and scroll to the bottom.
2. Set **Game Telemetry** to **Yes**. The service starts at once on
   `127.0.0.1:2942`.
3. Leave **Game Telemetry Actions** off. TSC Haptics only reads the stream
   and never calls `TriggerGameAction`.
4. Copy **Game Telemetry Passphrase** and paste it into the TSC Haptics Star
   Citizen page.
5. Spawn into the universe. A frame without `actor` in the menu is normal.

Every call sends the passphrase as gRPC metadata (`Bearer` is case-sensitive):

```
authorization: Bearer <passphrase>
```

The passphrase is up to 128 printable ASCII characters. It stays on this PC
in the app settings. Regenerating it in the game closes open streams with
`UNAUTHENTICATED`; paste the new value and Start again.

**Default host/port:** `127.0.0.1:2942`  
Accepted port range: 1024 to 65535.

Official status codes:

| Status | Meaning |
|--------|---------|
| `UNAUTHENTICATED` | Passphrase missing or wrong |
| `RESOURCE_EXHAUSTED` | Burst of wrong passphrases; retry after about one second |
| `UNAVAILABLE` | The game does not have a passphrase yet |

## Architecture

```
Star Citizen (local gRPC :2942)
        │ TelemetryStream (20 Hz default)
        ▼
StarCitizenManager (daemon)
        │ diffs frames → haptic events
        ▼
Vest cells via daemon trigger callbacks
(+ future: bass shakers / FFB routing)
```

Service: `sc.game.telemetry.v1.GameTelemetryService`

| RPC | Role |
|-----|------|
| `TelemetryStream` | Server-streaming frames |
| `ListTriggerableActions` | Allowlisted action names (write path) |
| `TriggerGameAction` | Fire an allowlisted action |

This integration consumes **TelemetryStream** only (read path). Write actions
are unused: Game Telemetry Actions can stay off.

Each `TelemetryStreamResponse` always includes `header` (`sequence`,
`game_time_unix_ms`) and `game`. A repeated `header.sequence` means the same
frame was sent again; TSC Haptics skips that duplicate.

## Stream sections used for haptics

| Section | Useful fields | Haptic mapping |
|---------|---------------|----------------|
| `events` | spawn, dead, downed, respawn, enter/leave seat | Death / seat transitions |
| `actor.vitals` | health, oxygen, heart_rate | Damage, low health/O2, heartbeat |
| `actor.environment` | ambient_radiation_rate | Radiation pulse |
| `vehicle.state.health` | hull (0.0-1.0) | Ship damage |
| `vehicle.state.shields` | level + faces[] | Shield hits (faces → direction) |
| `vehicle.state.flight.instruments` | boost, g_meter | Boost / G-force rumble |
| `vehicle.state.annunciators` | MAJOR/MINOR warnings | Warning buzz |
| `vehicle.state.quantum_travel` | aligning / traveling | Quantum spool feel |
| `force_feedback` | gunfire, stick_shaker | Weapon / stall-style shake |

Official shield face order is **Front, Back, Left, Right**.

### Force feedback in 5.0

The official Telemetry API guide currently lists `force_feedback` as
**Not filled yet**. The schema still defines `gunfire` and `stick_shaker`
(0.0 to 1.0). TSC Haptics keeps those mappings for when the game fills the
channel. Until then, Recoil Link gunfire pulses may stay quiet even while
other telemetry haptics work.

### Gunfire → vest + Recoil Link

When `force_feedback.gunfire` is present, it drives both vest cells and
mechanical recoil (Recoil Link when connected, else USB LC relay):

| Context | Event | How we classify | Recoil |
|---------|-------|-----------------|--------|
| On foot / EVA | `gunfire` | locomotion on_foot/eva | pistol-scale pulse |
| Seated / pilot / gunner | `ship_gunfire` | seated, seat name, or pilot/gunner role | heavier rifle-scale pulse |

Sustained fire is throttled (~90 ms FPS / ~110 ms ship) so the 20 Hz stream
does not spam the solenoid. Pass `solenoid_recoil: {enabled, duration_ms}` on
`starcitizen_start` (same schema as other games).

Player world position is **not** exposed.

## Daemon commands

| Command | Purpose |
|---------|---------|
| `starcitizen_start` | Start reconnecting reader (`telemetry_host`, `telemetry_port`, `telemetry_passphrase`, `enabled_events`) |
| `starcitizen_stop` | Stop reader |
| `starcitizen_status` | running / connected / last error / event stats |
| `starcitizen_ingest` | Push a JSON frame (`frame: {...}`) without live gRPC |
| `starcitizen_event` | Inject a discrete haptic event for testing |

### Examples

```bash
# Start (defaults 127.0.0.1:2942). Pass the Game Telemetry Passphrase.
echo '{"cmd":"starcitizen_start","req_id":"1","telemetry_passphrase":"PASTE_FROM_GAME_OPTIONS"}' | nc 127.0.0.1 5050

# Status
echo '{"cmd":"starcitizen_status","req_id":"2"}' | nc 127.0.0.1 5050

# Inject a ship hit without the game running
echo '{"cmd":"starcitizen_event","req_id":"3","event":"ship_damage","damage":0.2}' | nc 127.0.0.1 5050

# Ingest a synthetic frame pair via two calls (health drop)
echo '{"cmd":"starcitizen_ingest","req_id":"4","frame":{"actor":{"vitals":{"health":{"current":100,"max":100}}}}}' | nc 127.0.0.1 5050
echo '{"cmd":"starcitizen_ingest","req_id":"5","frame":{"actor":{"vitals":{"health":{"current":70,"max":100}}}}}' | nc 127.0.0.1 5050
```

## App + daemon packaging

**TSC Haptics Star Citizen is ready in the normal app + daemon build.**
`grpcio` and `protobuf` are core Python dependencies and are collected into
`vest-daemon.exe` via the Windows release PyInstaller step. End users do not
install extras or run pip.

Developers working from a source checkout get the same deps from:

```bash
pip install -e .
```

Without a live game connection the manager still accepts
`starcitizen_ingest` / `starcitizen_event` for development.

Official SDK 5.0.4 field numbers live at:

`modern-third-space/src/modern_third_space/integrations/starcitizen/telemetry.proto`

## Implementation files

| File | Role |
|------|------|
| `server/starcitizen_manager.py` | Frame diffing, haptic map, manager |
| `integrations/starcitizen/client.py` | gRPC TelemetryStream client |
| `integrations/starcitizen/telemetry.proto` | Official 5.0.4 schema surface |
| `integrations/registry.py` | `starcitizen` registration |

## UI

The Electron page follows the existing `GameIntegrationPage` shell and adds
Star Citizen setup, passphrase, endpoint, Recoil Link, and per-event toggles.

Brand note: user-facing copy should say **TSC Haptics** / Game Haptics, not
"modern-third-space". See `TSCHAPTICS_BRANDING.md`.

## Known limitations

- Official API can change between game releases with no backward-compatibility guarantee
- 5.0 requires the Game Telemetry Passphrase; a regenerated passphrase drops the stream
- Official guide currently marks `force_feedback` as not filled yet
- Force-feedback gunfire/shaker thresholds need in-game calibration once that channel is filled
- No death world-direction vector in telemetry
- TriggerGameAction write path is intentionally unused
- Bass shaker / multi-output backends not wired yet

## References

- Star Citizen Telemetry API: https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/telemetry/
- Telemetry API 5.0.4 reference: https://developers.robertsspaceindustries.com/sc/sdk/5.0.0/api/
- Star Citizen SDK: https://github.com/cig-oss/starcitizen-sdk
- Introducing Telemetry & StarDeck: https://robertsspaceindustries.com/comm-link/transmission/21500-Introducing-Telemetry-StarDeck
