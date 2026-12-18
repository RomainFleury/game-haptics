# Unreal Tournament 2004 — Haptic Integration Research

> **Status: 🔬 RESEARCH / FEASIBLE**
>
> No dedicated UT2004 integration exists yet. The app already ships a
> **screen-health** damage-vignette preset (`ut2004_red_vignette_v1`) and an
> ammo-OCR fixture (`30_ut2004.png`). This document evaluates how to drive the
> vest **and** Recoil Link / USB solenoid from the game itself via a real mod.

## Current state in this repo

| Piece | Status |
| --- | --- |
| Screen-health red vignette preset | ✅ `web/src/data/screenHealthPresets/ut2004_red_vignette.ts` |
| Ammo OCR eval fixture | ✅ `modern-third-space/tests/fixtures/ammo_ocr/30_ut2004.png` |
| Daemon manager / protocol / UI page | ❌ none |
| Game mod (UnrealScript / native) | ❌ none |
| Registry entry | ❌ not in `integrations/registry.py` |

Screen capture is a useful **fallback** (hits from vignette, recoil from ammo
digit OCR), but it cannot match in-game timing, weapon class, or hit direction
the way a mod can.

## Engine reality (UT2004 / UE2)

| Aspect | Detail |
| --- | --- |
| Engine | Unreal Engine 2 |
| Mod language | **UnrealScript** (`.uc` → compile with `ucc make`) |
| Install layout | Package under `UT2004/<Package>/Classes/*.uc`, compiled `.u` into `System/` |
| Activation | Mutator selected in game menu / server URL (`?mutator=Pkg.MutClass`) |
| Networking | Built-in `IpDrv.TcpLink` / `UdpLink` |
| Official native DLLBind | **No** (DLLBind is UE3/UDK+) |
| Community native SDK | Exists ([DarklightGames/UT2004-NativeSDK](https://github.com/DarklightGames/UT2004-NativeSDK)) but fragile, Anti-TCC hostile, VS 2003-era |

Epic’s own modding guide covers mutators, `RegisterDamageMutator`, and the
`IpDrv` package for TCP/UDP. Community consensus for “talk to an external C++
app” is: **UnrealScript `TcpLink` ↔ localhost socket**, not a game-process DLL.

No public bHaptics / OWO UT2004 vest mod was found; we would be first-party.

## Goal architecture (matches existing TSC pattern)

Gold standard for “game emits events → daemon maps haptics” is the TCP client
pattern used by Cyberpunk, CoJ2, Pistol Whip, etc.:

```
UT2004 (UnrealScript mutator / Interaction)
  → IpDrv.TcpLink to 127.0.0.1:5050
    → newline JSON: {"cmd":"ut2004_event","event":"gun_fire",...}
      → ut2004_manager.py
        → vest cells (map_event_to_haptics)
        → on_recoil(duration_ms)  → Recoil Link, else USB solenoid
```

Daemon already routes `on_recoil` to wireless Recoil Link when connected, else
the wired USB relay (`daemon._on_solenoid_recoil`). No special UT2004 path is
required on the hardware side.

### Proposed protocol (mirror CoJ2 / Cyberpunk)

```json
{"cmd":"ut2004_start","solenoid_recoil":{"enabled":true,"duration_ms":40}}
{"cmd":"ut2004_event","event":"gun_fire","weapon":"assault","hand":"right"}
{"cmd":"ut2004_event","event":"player_hit","angle":90.0,"intensity":0.7,"damage":35}
{"cmd":"ut2004_event","event":"death"}
{"cmd":"ut2004_stop"}
```

MVP event set:

| Event | Vest | Recoil (solenoid / Recoil Link) |
| --- | --- | --- |
| `gun_fire` | Front upper (or weapon-class mapping) | Pulse; duration by weapon class |
| `player_hit` | Directional from `angle` | none |
| `death` | All cells | none |

Later: `reload`, shield / adrenaline, vehicle impact, flak splash, etc.

## Approaches ranked

### 1. UnrealScript mutator + `TcpLink` (recommended)

**Complexity: medium** | **Fit: excellent** | **Latency: low**

Build a small package, e.g. `TSCHaptics_UT2004`:

1. **Mutator** registers with `Level.Game.RegisterDamageMutator(Self)`.
2. `MutatorTakeDamage` filters `Victim == local player pawn`, computes hit
   angle from `HitLocation` vs pawn rotation, emits `player_hit` / `death`.
3. **Fire path** (pick one during spike):
   - Client `Interaction` that watches local pawn weapon / `bFire` / ammo
     changes and emits `gun_fire` when the local player actually shoots; or
   - Mutator `CheckReplacement` / weapon subclass wrappers that call into a
     shared TCP helper from `ModeDoFire` when
     `Instigator.IsLocallyControlled()` (WeaponFire already has that branch).
4. **`TcpLink` helper actor** opens `127.0.0.1:5050`, `SendText` newline JSON,
   reconnects on `Closed`.

Why this wins:

- Same integration type as CoJ2 / Melon mods: `IntegrationType.TCP_CLIENT`.
- No reverse-engineered native headers or DLL injection.
- Works offline / listen-server / LAN when the mutator is allowed.
- Maps cleanly onto `ut2004_manager.py` + registry + UI checklist.

Multiplayer caveat: stock dedicated servers must **list/allow** the mutator.
For public servers that refuse custom mutators, use approach 1b below or keep
screen-health as fallback.

### 1b. Client-side Interaction + optional log / TCP (MP-friendly spike)

**Complexity: medium–high** | **Fit: good for public servers**

Pattern used by many UT2004 client mods:

- Mutator (or `PlayerController` Interaction registration) only on the
  **client**, with `simulated` tick / Interaction hooks.
- Detect local fire via locally controlled weapon FX / ammo / `ModeDoFire`
  client branch.
- Detect hits via controller `NotifyTakeHit` / `ClientPlayTakeHit` style
  feedback (replicated hit FX), not authoritative `MutatorTakeDamage`.

Hits may be less accurate than a server damage mutator, but fire recoil can
still be excellent on any server. Validate this in a spike before committing
the MP story.

### 2. Log-tail (Alyx / L4D2 style)

**Complexity: low–medium** | **Fit: acceptable MVP bridge**

Mutator / Interaction writes tagged lines, e.g.:

```text
[TSCHaptics] gun_fire weapon=assault
[TSCHaptics] player_hit angle=90 damage=35
```

Daemon `ut2004_manager` tails `UT2004.log` (or a dedicated file).

Pros: trivial UnrealScript (`Log(...)`); no socket state machine.  
Cons: disk latency; log rotation / path quirks; weaker than TcpLink once TCP
works. Useful as a **debug / bootstrap** path, not the preferred end state.

### 3. Native DLL / memory hook (CoJ2-style `dinput8`)

**Complexity: high** | **Fit: poor first choice**

Possible via reverse-engineered Native SDK or process injection, but:

- No official DLLBind.
- Anti-TCC / server integrity mods may kick native packages.
- Toolchain is ancient (VS 2003/2005).
- TcpLink already solves IPC without living inside the engine ABI.

Reserve this only if UnrealScript cannot reach fire/hit reliably.

### 4. Stay on screen-health only

**Complexity: none** | **Fit: already shipped**

Keep vignette + ammo OCR. Adequate for “something buzzes when hurt / when
ammo drops,” not for crisp weapon-class recoil or directional hits.

## Repo work items (when implementing)

Follow `.cursorrules` game-integration checklist and
`INTEGRATION_SETUP_STANDARD.md` (Cyberpunk gold standard for mod install UX).

1. **Research spike (no UI yet)**
   - Compile empty mutator with `ucc make`.
   - Prove `TcpLink` can `Open` localhost:5050 and send one JSON line the
     daemon accepts (even a raw `{"cmd":"ping"}` / test echo).
   - Prove local `gun_fire` + `player_hit` emission in Instant Action.

2. **Daemon**
   - `server/ut2004_manager.py` (clone CoJ2 shape: `enable` / `process_event` /
     `map_event_to_haptics` / `on_recoil`).
   - Protocol: `ut2004_start` / `stop` / `status` / `event`.
   - Register in `integrations/registry.py` as `TCP_CLIENT`, `PLANNED` →
     `BETA`.
   - Snapshot entry in `tests/test_game_integrations.py`.

3. **Mod package**
   - Source: `ut2004-mod/` (UnrealScript + build notes).
   - Packaged artifact: `mods/ut2004/` (compiled `.u` + README).
   - Install: copy `.u` / ini edits into game `System/`; document mutator name.

4. **Electron**
   - Games → Unreal Tournament 2004 page: path picker, Install Mod, Start,
     solenoid toggle, live events.
   - Steam App ID: **13250** (classic UT2004 on Steam).

5. **Docs**
   - Promote this file from RESEARCH → BETA when the spike lands.
   - Keep screen-health preset as documented fallback when mutator is
     unavailable.

## Suggested haptic mapping (first pass)

Reuse CoJ2 / Cyberpunk conventions until playtested:

| Weapon class (example) | Vest | Recoil `duration_ms` key |
| --- | --- | --- |
| Assault / link | Front upper L+R, speed 5 | `rifle` |
| Shock / sniper | Front upper, speed 6–7 | `rifle` |
| Flak / rocket / Redeemer | Broader front / all, speed 8 | `shotgun` |
| Shield gun / melee | Front mid | none or short pulse |
| Hit (front/left/right/back) | Directional cells from angle | none |

Minigun / link primary need **rate limiting** on the mod or manager so
mechanical Recoil Link is not pulsed every pellet tick.

## Tooling / build notes

- Need a real UT2004 install (Steam or DVD) with `System/ucc.exe`.
- Edit `UT2004.ini` `[Editor.EditorEngine]` `EditPackages=` to include the
  new package, then `ucc make`.
- Ship the compiled `.u` in releases; end users should not need the full UScript
  toolchain (same idea as shipping Melon DLLs).
- Test matrix: Instant Action DM, listen server with mutator, one public-server
  attempt without mutator (client Interaction / screen-health fallback).

## Recommendation

**Build an UnrealScript mutator that speaks TCP 5050**, same shape as CoJ2 /
Cyberpunk managers. Spike TcpLink + local fire/hit first; only then wire
manager, registry, UI, and packaging. Keep the existing screen-health preset as
fallback for servers that block mutators.

Do **not** start with native DLL injection or the reverse-engineered Native SDK
unless the UnrealScript spike fails on fire or hit detection.

## References

- [Mod Authoring for UT2003/UT2004](https://docs.unrealengine.com/udk/Two/UT2Mods.html) — mutators, `RegisterDamageMutator`, `IpDrv`
- [IpDrv.TcpLink](https://www.ericdives.com/UT2004-UnCodex/ipdrv/tcplink.html)
- [Engine.WeaponFire](http://kos.informatik.uni-osnabrueck.de/download/utdocu/Source_engine/weaponfire.html) — `ModeDoFire` local vs authority branches
- BeyondUnreal: TcpLink preferred over C++ for UT2004 external IPC
- This repo: `COJ2_INTEGRATION.md`, `CYBERPUNK_INTEGRATION.md`, `DAEMON_ARCHITECTURE.md`, `INTEGRATION_SETUP_STANDARD.md`
- Hardware: `recoil-link/SETUP.md`, `recoil-link/LAB_HARDWARE.md`
