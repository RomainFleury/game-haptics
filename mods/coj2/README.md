# Call of Juarez: Bound in Blood probe

Native `dinput8.dll` DirectInput proxy. Hooks local `WeaponFire` and
`ArmedPlayerBeing::OnTakeDamage` in `CoJ2_x86.dll`, filters with
`Session::sm_LocalPlayer`, and sends `coj2_event` JSON lines to the vest daemon
on TCP 5050.

## What to install

This folder ships the prebuilt **`dinput8.dll`**. The Electron UI **Install probe**
button copies it into the Bound in Blood game root (same folder as `CoJ2_x86.dll`)
after you select that path — one click, no MelonLoader or external downloads.

## Building

Needs MSVC x86 tools (Visual Studio C++ workload).

```powershell
cd coj2-mod
./build.ps1
```

That writes `coj2-mod/bin/dinput8.dll`, copies into `mods/coj2/` for packaging,
and installs into a detected Steam game folder when present.

## Setup

1. Start the Third Space Vest daemon (TCP 5050)
2. In the app: Games → Call of Juarez: Bound in Blood
3. Detect / Browse → Install Probe → Start
4. Launch the game, enter a level / match, shoot or take a hit

Debug log (next to the DLL): `tsc_coj2_hooks.log`.

## Events

| Event | Notes |
|------|--------|
| `gun_fire` | Guns and bow release (paired callbacks collapsed ~40 ms) |
| `player_hit` | Local take-damage |
| `death` | Reserved in the daemon; not emitted by the probe yet |

Reload is not hooked. MP has no automatic weapons.
