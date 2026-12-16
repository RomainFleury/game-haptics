# Call of Juarez: Bound in Blood

Native `dinput8.dll` probe. Hooks local `WeaponFire` and `ArmedPlayerBeing::OnTakeDamage` in `CoJ2_x86.dll`, filters with `Session::sm_LocalPlayer`, and sends TCP events to the vest daemon on port 5050.

Works for single-player and multiplayer (no automatic weapons in MP; bow release uses the same fire path).

## Setup (UI)

1. Start the vest daemon.
2. Open **Games → Call of Juarez: Bound in Blood**.
3. Click **Install probe** (or **Detect & install**). Pick the Bound in Blood folder if asked — the app copies the bundled `dinput8.dll` into that root. No extra downloads or compilers.
4. Click **Start**, then **Launch via Steam**.
5. Enter a level / match, shoot or take a hit. Watch **Live Events**, or **Open log** (`tsc_coj2_hooks.log`).

## Setup (CLI)

```powershell
powershell -ExecutionPolicy Bypass -File coj2-mod\build.ps1
```

Arm the integration: `{"cmd":"coj2_start"}`.

Debug log (always written next to the DLL): `tsc_coj2_hooks.log`.

## Events

| Event | Vest |
|------|------|
| `gun_fire` | Upper chest + optional solenoid recoil (guns and bow) |
| `player_hit` | Front cells |
| `death` | All cells (reserved; not yet emitted by the probe) |

Paired fire callbacks (~5 ms) are collapsed in the mod. Remote/AI weapons are skipped via the local-player pointer scan.

## Packaging

Built DLL is staged at `mods/coj2/dinput8.dll` for Electron `extraResources` and the UI Install Probe source.
