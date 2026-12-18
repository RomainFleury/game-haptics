# Unreal Tournament 2004 — Haptic Integration

> **Status: BETA**
>
> Client-only UnrealScript package. LAN / Instant Action / listen server only.
> **The LAN server stays stock**: no mutator, no server files.

The app still ships a **screen-health** damage-vignette preset
(`ut2004_red_vignette_v1`) and an ammo-OCR fixture (`30_ut2004.png`) as an
optional fallback. The preferred path is the in-game client package.

## Current state in this repo

| Piece | Status |
| --- | --- |
| Screen-health red vignette preset | `web/src/data/screenHealthPresets/ut2004_red_vignette.ts` |
| Ammo OCR eval fixture | `modern-third-space/tests/fixtures/ammo_ocr/30_ut2004.png` |
| Daemon manager / protocol / UI page | `ut2004_manager.py`, Games → Unreal Tournament 2004 |
| Game mod (UnrealScript) | `ut2004-mod/` source, `mods/ut2004/` shipped artifact |
| Registry entry | `ut2004` in `integrations/registry.py` (`TCP_CLIENT`, BETA) |

## Architecture

```
Each haptic PC
  UT2004 client (User.ini InputClass → TSCHPlayerInput → TSCHInteraction)
    → IpDrv.TcpLink to 127.0.0.1:5050
      → newline JSON: {"cmd":"ut2004_event","event":"gun_fire",...}
        → ut2004_manager.py
          → vest cells (map_event_to_haptics)
          → on_recoil(duration_ms)  → Recoil Link, else USB solenoid

LAN server / listen host
  stock UT2004, no mutator, no TSC package required
```

## Protocol

UI / daemon:

```json
{"cmd":"ut2004_start","solenoid_recoil":{"enabled":true,"duration_ms":40}}
{"cmd":"ut2004_stop"}
{"cmd":"ut2004_status"}
```

Game client:

```json
{"cmd":"ut2004_event","event":"hello"}
{"cmd":"ut2004_event","event":"gun_fire","weapon":"XWeapons.AssaultRifle"}
{"cmd":"ut2004_event","event":"player_hit","angle":90.0,"intensity":0.7,"damage":35}
{"cmd":"ut2004_event","event":"death"}
```

## Event mapping (MVP)

| Event | Vest | Recoil |
| --- | --- | --- |
| `gun_fire` | Front upper L+R | Pulse; `pistol` / `rifle` / `shotgun` from weapon string. Rapid fire is debounced. |
| `player_hit` | Directional from `angle` (0 front, 90 left, 180 back, 270 right). `intensity` scales speed. | none |
| `death` | All cells | none |

Vest event toggles and solenoid recoil are independent.

## Paths

| Item | Path |
| --- | --- |
| UnrealScript source | `ut2004-mod/TSCHaptics_UT2004/Classes/` |
| Shipped artifact | `mods/ut2004/` (`README.md`, `Classes/*.uc`, optional `.u`) |
| Daemon | `modern-third-space/src/modern_third_space/server/ut2004_manager.py` |
| UI | `web/src/pages/integrations/Ut2004IntegrationPage.tsx` |
| Install helper | `web/electron/ut2004Install.cjs` |
| Steam App ID | 13250 |

Install on the haptic PC:

1. Copy/compile `System/TSCHaptics_UT2004.u`
2. Backup `User.ini` to `User.ini.tschaptics.bak` once
3. Patch every `InputClass=` line, including `[Engine.PlayerController]` and `[XGame.xPlayer]`, to `TSCHaptics_UT2004.TSCHPlayerInput`

If `InputClass` is already a third-party client PlayerInput, Install Mod leaves it and the UI shows an amber conflict.

Compile with the game's `System/ucc.exe` (`ucc make`) after adding
`EditPackages=TSCHaptics_UT2004` under `[Editor.EditorEngine]`.

## Observation (client, no mutator)

- Fire: local `GetFireMode(i).FireCount` increment and/or `AmmoAmount` drop. Dry-fire is ignored.
- Hits: `Pawn.Health` drop + `HudBase.DamageTime[4]` / `Emphasized[4]` (0 front, 1 back, 2 right, 3 left).
- Death: health `<= 0` or pawn gone after being alive.

## Test matrix still needed in-game

Instant Action DM, listen-server LAN (host + joiner) with no mutator, dedicated
LAN with no mutator. This repository's CI / cloud agents typically have no
UT2004 install, so `ucc make` and live fire/hit are not verified here.

## Optional fallback

Keep the screen-health UT2004 vignette preset when the client package cannot
be installed.

## References

- [foxWSFix-UT2k4](https://github.com/alexstrout/foxWSFix-UT2k4) — client-only `User.ini` `InputClass`
- [IpDrv.TcpLink](https://www.ericdives.com/UT2004-UnCodex/ipdrv/tcplink.html)
- This repo: `COJ2_INTEGRATION.md`, `CYBERPUNK_INTEGRATION.md`, `INTEGRATION_SETUP_STANDARD.md`
