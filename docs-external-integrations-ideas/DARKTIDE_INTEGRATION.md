# Warhammer 40,000: Darktide Integration

> **Status: BETA** (DMF mod untested in a live mission from this change)
>
> Client-side DMF mod. The game connects to the daemon as a TCP client on port 5050.

## Overview

Warhammer 40,000: Darktide is a co-op action shooter by Fatshark (Steam App ID **1361210**). There is no official telemetry API and no published bHaptics or OWO vest mod.

The integration uses the community Darktide Mod Framework. `tsc_haptics` observes local combat only and forwards newline JSON to the daemon. Fatshark's modding policy allows client-side mods that do not change other players' games. The mod does not change damage, stats, or inventory.

## Architecture

```
Darktide (Bitsquid / Stingray)
  Darktide Mod Loader + DMF
    mods/tsc_haptics
      LuaJIT FFI socket -> TCP 5050
        Python daemon -> vest / USB solenoid
```

Install Mod copies `mods/darktide/tsc_haptics` and adds `tsc_haptics` to `mods/mod_load_order.txt`. It does not install the Mod Loader or DMF.

## Event mapping

Core feedback is on by default.

| Event | Vest | Recoil Link |
| --- | --- | --- |
| `gun_fire` | Both arms | Pistol pulse |
| `rifle_fire` | Both arms, stronger | Rifle pulse |
| `shotgun_fire` | Both sides | Shotgun pulse |
| `plasma_fire` | Both arms, stronger | Rifle pulse |
| `flamer_fire` | Upper chest, debounced | None |
| `melee_hit` | Both arms | None |
| `player_hit` | Directional from `angle` | None |
| `toughness_broken` | Upper chest | None |
| `disabler` | All cells, repeating while held | None |
| `knocked_down` / `death` | All cells | None |
| `explosion` | Sides and lower cells | None |

Optional feedback starts off. Enable it on the Darktide page.

| Event | Vest |
| --- | --- |
| `block` / `shield_block` | Front and arms, light |
| `perfect_block` | Front and arms, stronger |
| `guard_broken` | Both sides |
| `push` | Arms |
| `reload` | Lower chest |
| `weapon_swap` | Lower right chest |
| `heal` | Lower cells |
| `corruption` | Lower back |
| `low_health` | Lower chest heartbeat at or below 30% health |
| `suppression` | Upper back |
| `stamina_depleted` | Lower cells |
| `dodge` / `tired_dodge` | Lower cells |
| `boss_spawn` | All cells |
| `ability` | Chest and upper back |
| `grenade` | Arms |
| `friendly_fire` | Upper back |
| `peril` | Chest and upper back when Psyker peril crosses 85% |
| `revive` | Lower cells |

`angle`: 0 front, 90 left, 180 back, 270 right.

## Protocol

```json
{"cmd":"darktide_start","solenoid_recoil":{"enabled":true,"duration_ms":40},"enabled_events":{"block":true}}
{"cmd":"darktide_event","event":"gun_fire","weapon":"autogun_p1_m1"}
{"cmd":"darktide_event","event":"player_hit","angle":90.0,"damage":18}
{"cmd":"darktide_event","event":"block"}
{"cmd":"darktide_stop"}
```

## Setup

1. Install [Darktide Mod Loader](https://www.nexusmods.com/warhammer40kdarktide/mods/19) and [DMF](https://www.nexusmods.com/warhammer40kdarktide/mods/8).
2. Run `toggle_darktide_mods.bat` in the game folder. Re-run it after every game patch.
3. In the app, browse to the Darktide folder and click **Install Mod**.
4. Start the daemon, click **Start** on the Darktide page, then launch the game.

Steam logs live under `%AppData%\Fatshark\Darktide\console_logs`. Microsoft Store installs use `%AppData%\Fatshark\MicrosoftStore\Darktide`.

## Candidate hooks

These names come from the decompiled scripts at patch 1.14.1 and still need a Meat Grinder check:

| Event | Hook |
| --- | --- |
| Fire | `ActionShoot._shoot` when `_is_local_unit` |
| Melee | `ActionSweep.start` |
| Block / perfect block / guard break | `PlayerUnitWeaponExtension.blocked_attack` |
| Hit, block result, dodge | `AttackReportManager.add_attack_result` |
| Death, knockdown, explosion | `PlayerCharacterState*.on_enter` |
| Disablers | local `character_state` (`pounced`, `netted`, `mutant_charged`, `consumed`, `grabbed`) |
