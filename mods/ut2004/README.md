# TSCHaptics_UT2004

Client-only UnrealScript package for Unreal Tournament 2004. Install on each
haptic PC. The LAN / listen / dedicated server stays stock.

## Files the UI looks for

| Light / step | Filename |
| --- | --- |
| Game folder valid | `System/UT2004.ini` or `System/ucc.exe` / `UT2004.exe` |
| Package installed | `System/TSCHaptics_UT2004.u` |
| InputClass patched | `System/User.ini` → `TSCHaptics_UT2004.TSCHPlayerInput` |
| Backup | `System/User.ini.tschaptics.bak` |
| Compiler | `System/ucc.exe` (Windows) or `System/ucc-bin` (Linux) |

This folder ships UnrealScript source under `Classes/` plus this README. A
prebuilt `TSCHaptics_UT2004.u` is included when a release build could compile
it. **Mod compilation is required** until that `.u` is staged: **Install Mod**
compiles with the selected game's `System/ucc.exe`.

## Setup (UI)

1. Start the vest daemon.
2. Open **Games → Unreal Tournament 2004**.
3. **Browse** or **Auto-detect Steam** (`steamapps/common/UT2004`).
4. Click **Install Mod**. Recheck the three lights above.
5. Click **Start**, then **Launch via Steam**.
6. Instant Action or a LAN match is enough. Shoot and take a hit.

## Manual compile

```
ucc make
```

Run from the game `System/` folder after copying `TSCHaptics_UT2004/Classes`
into the install root and adding `EditPackages=TSCHaptics_UT2004` under
`[Editor.EditorEngine]` in `UT2004.ini`.

## LAN note

The listen host and dedicated LAN server need no mutator and no TSC files.
Each haptic PC installs locally.

## InputClass conflict

Only one client `PlayerInput` can load. If `User.ini` already points at another
class (for example foxWSFix), Install Mod leaves it and the page shows an amber
conflict warning.
