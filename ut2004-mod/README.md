# TSCHaptics_UT2004

Client-only UnrealScript package for Unreal Tournament 2004. Each haptic PC
loads `TSCHaptics_UT2004.TSCHPlayerInput` through `System/User.ini`
`InputClass`. The package observes local fire, HUD directional flashes, and
health, then sends newline JSON to the vest daemon on `127.0.0.1:5050`.

LAN / Instant Action / listen server only. The listen host and dedicated LAN
server stay stock: no mutator and no server files.

## Classes

| Class | Role |
| --- | --- |
| `TSCHPlayerInput` | `Engine.PlayerInput` subclass (`config(User)`). Registers the Interaction on first `PlayerInput`. |
| `TSCHInteraction` | Ticking Interaction. Owns the TcpLink and emits `gun_fire`, `player_hit`, `death`. |
| `TSCHTcpLink` | `IpDrv.TcpLink` client to `127.0.0.1:5050`. Reconnects on close. |

## Compile (`ucc make`)

**Mod compilation is required** until a prebuilt `TSCHaptics_UT2004.u` is
staged. This package needs a real UT2004 install with `System/ucc.exe`
(Windows) or `System/ucc-bin` (Linux). The cloud build environment does not
include UT2004, so releases ship source and compile on the player's machine
when the `.u` is missing.

1. Copy `TSCHaptics_UT2004/` into the UT2004 install root (next to `System/`).
2. In `System/UT2004.ini` (or `ut2004.ini`), under `[Editor.EditorEngine]`, add:

   ```
   EditPackages=TSCHaptics_UT2004
   ```

3. From the game `System/` folder:

   ```
   ucc make
   ```

   Windows: `ucc.exe make`. Linux: `./ucc-bin make`.

4. Confirm `System/TSCHaptics_UT2004.u` exists.

The TSC Haptics **Install Mod** button performs these steps for the selected
game folder.

## Install (manual)

1. Copy `TSCHaptics_UT2004.u` into `UT2004/System/`.
2. Back up `System/User.ini` to `User.ini.tschaptics.bak`.
3. Point every `InputClass=` line at `TSCHaptics_UT2004.TSCHPlayerInput`,
   including `[Engine.PlayerController]` and `[XGame.xPlayer]`.
4. If `InputClass` already names another client PlayerInput (widescreen fixes
   such as foxWSFix), leave it. Only one InputClass can load.

## Protocol

```json
{"cmd":"ut2004_event","event":"hello"}
{"cmd":"ut2004_event","event":"gun_fire","weapon":"XWeapons.AssaultRifle"}
{"cmd":"ut2004_event","event":"player_hit","angle":90.0,"intensity":0.7,"damage":35}
{"cmd":"ut2004_event","event":"death"}
```

`ut2004_start` comes from the UI, not the game.

## Observation rules

- Fire: `GetFireMode(i).FireCount` increment and/or `AmmoAmount` drop. Dry-fire
  `bFire` alone is ignored.
- Hits: `Pawn.Health` drop plus `HudBase.DamageTime[4]` / `Emphasized[4]`
  (0 front, 1 back, 2 right, 3 left → angles 0 / 180 / 270 / 90).
- Death: health `<= 0` or pawn gone after being alive.
- Rapid fire still emits `gun_fire`; the daemon debounces Recoil Link / USB
  solenoid pulses.
