# Star Citizen Integration

## Status: BETA (local telemetry)

## Overview

Star Citizen exposes a **local gRPC telemetry service** that tools on the same
PC can read. **TSC Haptics uses this telemetry path only** for Star Citizen
haptics (vest cells now; bass shakers / FFB routing planned in the UI).

Telemetry covers ship systems, vitals, force feedback, and discrete
seat/death events at ~20 Hz. No Game.log watcher is planned for the product
path.

CIG has not published an official public API document. Community research
(Pipeline Discord / Oshida notes, GameGlass data reference, voidput /
greenygh0st / Sokren tooling) reconstructed the service from embedded protobuf
descriptors.

Older Game.log research (directional death lines, hostility hits) is kept only
as archive notes:
[`archive/STAR_CITIZEN_GAMELOG_ARCHIVE.md`](archive/STAR_CITIZEN_GAMELOG_ARCHIVE.md).

## Enable telemetry in the game (Star Citizen 5.0)

Follow the in-game 5.0 setup used by current telemetry apps such as VerseMFD
1.0.9:

1. In Star Citizen, open **Options**, last tab **Comms, FOIP, VR & Head Tracking**,
   and scroll to the bottom.
2. Turn on **Game Telemetry**.
3. Leave **Game Telemetry Actions** off. TSC Haptics only reads the stream and
   never calls `TriggerGameAction`.
4. Copy **Game Telemetry Passphrase** and paste it into the TSC Haptics Star
   Citizen page.
5. Spawn into the universe. The stream starts after the character is in the world.

The game sends the passphrase as gRPC metadata:

```
authorization: Bearer <passphrase>
```

The passphrase stays on this PC in the app settings. Regenerating it in the
game disconnects connected apps; paste the new value and Start again.

**Default host/port:** `127.0.0.1:2942`

Game.log diagnostics (telemetry on, port, game version) can be added later.
This integration does not parse Game.log for haptic events.

> Older LIVE 4.10 / early-PTU `user.cfg` or environment-variable setup is no
> longer the product path. Use the 5.0 options + passphrase flow.

## Architecture

```
Star Citizen (local gRPC :2942)
        │ TelemetryStream (~20 Hz)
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

### Gunfire → vest + Recoil Link

`force_feedback.gunfire` drives both vest cells and mechanical recoil
(Recoil Link when connected, else USB LC relay):

| Context | Event | How we classify | Recoil |
|---------|-------|-----------------|--------|
| On foot / EVA | `gunfire` | locomotion on_foot/eva | pistol-scale pulse |
| Seated / pilot / gunner | `ship_gunfire` | seated, seat name, or pilot/gunner role | heavier rifle-scale pulse |

Sustained fire is throttled (~90 ms FPS / ~110 ms ship) so the ~20 Hz stream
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
# Start (defaults 127.0.0.1:2942). Pass the 5.0 Game Telemetry Passphrase.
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

Community-reconstructed schema lives at:

`modern-third-space/src/modern_third_space/integrations/starcitizen/telemetry.proto`

## Implementation files

| File | Role |
|------|------|
| `server/starcitizen_manager.py` | Frame diffing, haptic map, manager |
| `integrations/starcitizen/client.py` | gRPC TelemetryStream client |
| `integrations/starcitizen/telemetry.proto` | Reconstructed schema |
| `integrations/registry.py` | `starcitizen` registration |

## UI plan (Electron)

Do **not** build Star Citizen as "event log only." Telemetry is mostly
continuous state (~20 Hz) plus a few discrete events. The page should follow
the existing `GameIntegrationPage` shell, then add SC-specific panels.

### Recommended page sections

1. **Connection & setup**
   - Start/Stop telemetry reader
   - Host/port (default `127.0.0.1:2942`)
   - Game Telemetry Passphrase paste field
   - Connected / reconnecting / last error
   - Setup guide: Options → Comms, FOIP, VR & Head Tracking → Game Telemetry
   - Optional later: Game.log diagnostics for telemetry on / port / game version

2. **Live cockpit snapshot** (throttled UI updates, not 20 Hz spam)
   - Health / oxygen / heart rate
   - Hull + shield level
   - Four shield faces as a simple directional widget (matches vest fronts)
   - Boost engaged + G-meter
   - Seat / crew role / master mode / quantum state
   - This is the "am I getting data?" confidence panel

3. **Discrete event feed** (same pattern as Titanfall / Alyx)
   - Death, downed, respawn, enter/leave seat, warnings, hits
   - Filter noise (do not log every G-meter tick)
   - Test inject buttons (`starcitizen_event`) for calibration without undocking

4. **Outputs / routing** (TSC Haptics differentiator)
   - **Vest**: toggles + intensity for impact-style events
     (damage, shield face hits, death, warnings)
   - **Force feedback channels** from telemetry:
     map `gunfire`, `stick_shaker`, linear/angular resistance to future FFB
     / shaker outputs (and optionally soft vest rumble while calibrating)
   - **Bass shakers** (planned): continuous signals — G-meter, boost output,
     quantum spool, thruster rumble — not the event log
   - **Recoil Link / solenoid**: optional gunfire pulse when seated as pilot
     or FPS (gated; do not double-kick with vest forever)

5. **Per-signal calibration**
   - Enable/disable map (`enabled_events`)
   - Deadzones / thresholds (especially FFB gunfire & stick shaker)
   - Intensity multipliers per output class

### What belongs where

| Signal kind | Example | Prefer output |
|-------------|---------|---------------|
| Discrete impact | hull hit, shield face drop, death | Vest cells |
| Continuous motion | G-meter, boost, QT spool | Bass shaker |
| Stick / weapon FFB | `stick_shaker`, `gunfire` | FFB / shaker (vest optional) |
| Body vitals | heartbeat, low O2 | Soft vest pulse |
| Annunciator flash | MAJOR hit/shield warn | Short vest buzz + UI flash |

### Why not "just live events"?

An event-only UI under-sells SC telemetry and fights the stream rate. Users
need:

- proof the gRPC pipe is alive (snapshot gauges);
- setup that is easy on LIVE vs PTU; and
- routing so vest + shakers + FFB do different jobs instead of everything
  vibrating the vest.

Bass-shaker / FFB hardware backends can land later; the UI should still
expose **routing toggles and calibration** against named signals so we do not
have to redesign the page when outputs arrive.

### Implementation sketch (follow-up PR)

| Piece | Location |
|-------|----------|
| Page | `web/src/pages/integrations/StarCitizenIntegrationPage.tsx` |
| Hook | `web/src/hooks/useStarCitizenIntegration.ts` |
| Game card | `web/src/data/integratedGames.ts` |
| IPC | `web/electron/ipc/starcitizenHandlers.cjs` + storage |
| Settings UI | Per-event checkboxes + Recoil Link checkbox + host/port |
| Snapshot events | Optional later: throttled `starcitizen_snapshot` |

Brand note: user-facing copy should say **TSC Haptics** / Game Haptics, not
"modern-third-space". See `TSCHAPTICS_BRANDING.md`.

## Known limitations

- Unofficial / unstable across patches (PTU has dropped the listener before)
- 5.0 requires the Game Telemetry Passphrase; a regenerated passphrase drops the stream
- No official units for many floats
- Shield face index → vest direction mapping is assumed (front/back/left/right)
- Force-feedback gunfire/shaker thresholds need in-game calibration
- No death world-direction vector in telemetry (old Game.log had it; archived)
- TriggerGameAction write path is intentionally unused
- Game.log port/version diagnostics are deferred
- Bass shaker / multi-output backends not wired yet

## References

- Reddit discussion of local telem / sim-pit intent:
  https://www.reddit.com/r/starcitizen/comments/1y0t13f/am_i_way_off_here_or_is_the_addition_of_local/
- GameGlass Star Citizen data reference: https://gameglass.gg/games/star-citizen/data
- Community clients: voidput/sc-telemetry, Sokren/sc-telemetry-deck, greenygh0st notes
- Wingman-AI PTU build 13392454 status report (full proto schema, switches, passphrase notes):
  [`Star Citizen PTU game telemetry - status report - build 13392454.pdf`](Star%20Citizen%20PTU%20game%20telemetry%20-%20status%20report%20-%20build%2013392454.pdf)
- Archived Game.log notes:
  [`archive/STAR_CITIZEN_GAMELOG_ARCHIVE.md`](archive/STAR_CITIZEN_GAMELOG_ARCHIVE.md)
