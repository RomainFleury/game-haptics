# TSC Haptics — Gunman Contracts Standalone Mod

MelonLoader mod that sends haptic events to the vest daemon (TCP 5050).

Harmony patches are adapted from [GunmanContracts_bhaptics](https://github.com/floh-bhaptics/GunmanContracts_bhaptics) **v1.3.0**.
Fire/recoil event choice is inspired by [GunmanContracts_Provolver](https://github.com/Astienth/GunmanContracts_Provolver) (no public source — we use bHaptics `OnFire`).

Do **not** install `GunmanContracts_bhaptics.dll` for this vest — that talks to bHaptics Player.
Install Mod removes legacy `ThirdSpace_GunmanContracts.dll` / `TSC_Haptics_GunmanContracts.dll` if present.

## Prerequisites

1. Gunman Contracts Standalone (Steam App ID 2421750)
2. MelonLoader 0.6.x+
3. Vest daemon on port 5050

## Build

Needs a .NET 6 or 8 SDK. If MelonLoader is installed in the game, pass that folder:

```powershell
./build.ps1 -GameDir "C:\path\to\Gunman Contracts"
```

Game folder candidates: `Gunman Contracts`, `GunmanContracts`.

Copy `..\mods\gunmancontracts\TSCHaptics_GunmanContracts.dll` into the game `Mods/` folder after MelonLoader is installed, or use **Install Mod** in the Electron UI.

## Events

| Event | Notes |
|-------|-------|
| `gun_fire` / `shotgun_fire` / `rifle_fire` | From `ANBHVRGunBase.OnFire` / `FPSshoot`; may set `two_handed` |
| `bow_fire` | From `HVRBowBase` / `HVRPhysicsBow.ShootArrow` |
| `player_hit` | From `ANBGameLogic.HurtPlayer` (optional angle) |
| `holster_in` / `holster_out` | Guns + knives; hip or shoulder via `holster` param |
| `mag_eject` | Mag release / hand grab |
| `reload` | Mag socketed / shotgun shell |
| `cock_back` / `cock_forward` | Cocking handle; `cock_forward` also ends empty-slide solenoid hold |
| `slide_lock` / `slide_release` | Empty chamber lock (`OnOutOfAmmo`); release via Infima `SetSlideBack(0)` only |
| `ammo_pouch` | Chest pouch + ammo credit/substract + pickups |
| `wrist_pouch` | Smartphone grab / retract |
| `slowmotion` | Bullet-time start |
| `explosion` / `slomo_explosion` | Breakable explosions |
| `explosion_epic` | Rook death / bomb timer |
| `heartbeat` | Once on Melon init |
| `heartbeat_start` / `heartbeat_stop` | Last health bar / heal / death / end run |
| `healing` | On heal |
