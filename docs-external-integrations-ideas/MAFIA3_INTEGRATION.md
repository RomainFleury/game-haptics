# Mafia III: Definitive Edition

Log-file integration. ScriptHook 2.0 runs `mods/mafia3/lua/tschaptics/main.lua`, which appends `[TSCHaptics]` lines to `ScriptHook/tsc_mafia3_haptics.log`. `Mafia3Manager` tails that file and pulses the vest.

There is no bHaptics or OWO mod to reuse. The player API comes from the ScriptHook trainer (`getp()`, clip via `DbgTesting_HelperFire_GetAmmoCountInEquipedWeapon`). Health has no Lua getter; low health is `IsHealthInCriticalState`. Hits are not directional.

## Setup

1. Ultimate ASI Loader as `winmm.dll` in the game folder. Do not replace ReShade’s `dxgi.dll`.
2. [ScriptHook 2.0 v2.1+](https://www.nexusmods.com/mafia3/mods/260).
3. Install Mod copies only `ScriptHook/lua/tschaptics/main.lua`.
4. Start the integration, continue a save, or run `reloadall` in the ScriptHook console (F1).

Steam app id **360430**. The `steam_appid.txt` inside the game folder (`398870`) is not the id used to launch.

## Events

| Line | Vest |
|------|------|
| `gun_fire` | Upper chest, plus solenoid recoil |
| `reload` | Lower chest |
| `grenade` | All cells |
| `medkit` | Lower cells |
| `armor_hit` | Front cells |
| `critical` / `critical_end` | Upper cells on the way in |
| `death` | All cells |
| `crash` | All cells when speed falls and vehicle damage rises |

`loaded` and `ready` are status lines and do not pulse the vest.
