# Warhammer: Vermintide 2 Integration

> **Status: BETA** (VMF mod untested in a live mission from this change)
>
> Client-side VMF mod. The game connects to the daemon as a TCP client on port 5050.

## Overview

Warhammer: Vermintide 2 is a co-op action game by Fatshark (Steam App ID **552500**). There is no official telemetry API and no published bHaptics or OWO vest mod. Intiface Game Haptics Router can forward controller rumble, without hit direction or blocks.

The integration uses the community Vermintide Mod Framework. `tsc_haptics` observes local combat only and forwards newline JSON to the daemon. The mod does not change damage, stats, or inventory.

Unsanctioned mods run on the Modded Realm. Since patch 6.14.0, Modded Realm progression is stored locally.

## Architecture

```
Vermintide 2 (Bitsquid / Stingray)
  Vermintide Mod Framework
    tsc_haptics Workshop bundle
      LuaJIT FFI socket -> TCP 5050
        Python daemon -> vest / USB solenoid
```

Install Mod copies `mods/vermintide2/tsc_haptics` to `<game>/mods_src/tsc_haptics`. Vermintide 2 loads Workshop bundles, so the copied source still has to be built with Vermintide Mod Builder and subscribed.

## Event mapping

Core feedback is on by default.

| Event | Vest | Recoil Link |
| --- | --- | --- |
| `handgun_fire` | Both arms | Pistol pulse |
| `shotgun_fire` | Both sides | Shotgun pulse |
| `crossbow_fire` | Both arms | Rifle pulse |
| `bow_fire` | Both arms, lighter | None |
| `staff_fire` | Both arms | None |
| `beam_fire` / `flamer_fire` | Upper chest, debounced | None |
| `melee_hit` | Both arms | None |
| `player_hit` | Directional from `angle` | None |
| `disabler` | All cells, repeating while held | None |
| `knocked_down` / `death` | All cells | None |

Optional feedback starts off. Enable it on the Vermintide 2 page.

| Event | Vest |
| --- | --- |
| `block` | Front and arms, light |
| `perfect_block` | Front and arms, stronger. Timed block. |
| `guard_broken` | Both sides |
| `push` | Arms |
| `reload` | Lower chest |
| `weapon_swap` | Lower right chest |
| `heal` | Lower cells |
| `overcharge` | Chest and upper back when overcharge crosses 85% |
| `low_health` | Lower chest heartbeat at or below 30% health |
| `ability` | Chest and upper back |
| `boss_spawn` | All cells |
| `revive` | Lower cells |
| `dodge` | Lower chest |

`angle`: 0 front, 90 left, 180 back, 270 right.

Hit direction comes from `PlayerUnitHealthExtension.add_damage`. Blocks come from `GenericStatusExtension.blocked_attack`. A timed block is reported as `perfect_block`.

## Protocol

```json
{"cmd":"vermintide2_start","solenoid_recoil":{"enabled":true,"duration_ms":40},"enabled_events":{"block":true}}
{"cmd":"vermintide2_event","event":"handgun_fire","weapon":"es_handgun"}
{"cmd":"vermintide2_event","event":"player_hit","angle":90.0,"damage":18}
{"cmd":"vermintide2_event","event":"block"}
{"cmd":"vermintide2_stop"}
```

## Setup

1. Subscribe to [Vermintide Mod Framework](https://steamcommunity.com/sharedfiles/filedetails/?id=1369573612) and put it first in the launcher load order.
2. Select the Vermintide 2 folder and click Install Mod.
3. Build `mods_src/tsc_haptics` with Vermintide Mod Builder (`vmb build tsc_haptics -g 2`), upload or otherwise subscribe to the bundle, and enable it under VMF.
4. Switch the launcher to the Modded Realm.
5. Start the Vermintide 2 integration, then launch the game.

Socket access from a VMF mod has not been run in a mission from this environment. If the mod cannot open `127.0.0.1:5050`, the page will stay quiet even though the integration is started.
