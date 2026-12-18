# Unreal Tournament 2004 — Haptic Integration Research

> **Status: 🔬 RESEARCH / FEASIBLE**
>
> No dedicated UT2004 integration exists yet. The app already ships a
> **screen-health** damage-vignette preset (`ut2004_red_vignette_v1`) and an
> ammo-OCR fixture (`30_ut2004.png`). This document evaluates how to drive the
> vest **and** Recoil Link / USB solenoid from the game itself via a real mod.
>
> **Scope: LAN / Instant Action / listen server only.** This is not for public
> matchmaking.
>
> **Server requirement: none.** Each haptic player installs a client-side
> package. The listen or dedicated LAN server does not enable a mutator and
> does not need our files.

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
the way a mod can. A client-side UnrealScript package is the preferred LAN path.

## Engine reality (UT2004 / UE2)

| Aspect | Detail |
| --- | --- |
| Engine | Unreal Engine 2 |
| Mod language | **UnrealScript** (`.uc` → compile with `ucc make`) |
| Install layout | Package under `UT2004/<Package>/Classes/*.uc`, compiled `.u` into `System/` |
| Mutators | Server-side by default; host must enable them for the match |
| Client-only load | `User.ini` `InputClass` (same pattern as client widescreen fixes) |
| Networking | Built-in `IpDrv.TcpLink` / `UdpLink` |
| Official native DLLBind | **No** (DLLBind is UE3/UDK+) |
| Community native SDK | Exists ([DarklightGames/UT2004-NativeSDK](https://github.com/DarklightGames/UT2004-NativeSDK)) but fragile, Anti-TCC hostile, VS 2003-era |

Epic’s own modding guide covers mutators, `RegisterDamageMutator`, and the
`IpDrv` package for TCP/UDP. Community consensus for “talk to an external C++
app” is: **UnrealScript `TcpLink` ↔ localhost socket**, not a game-process DLL.

`PlayerInput` is spawned **only on the client**. Replacing `InputClass` in
`System/User.ini` is a known client-only install (see
[foxWSFix-UT2k4](https://github.com/alexstrout/foxWSFix-UT2k4)): change every
`InputClass=Class'Engine.PlayerInput'` under `[Engine.PlayerController]` and
`[XGame.xPlayer]`. No mutator, no `ServerPackages` line on the LAN host.

No public bHaptics / OWO UT2004 vest mod was found; we would be first-party.

## Goal architecture (matches existing TSC pattern)

Gold standard for “game emits events → daemon maps haptics” is the TCP client
pattern used by Cyberpunk, CoJ2, Pistol Whip, etc.:

```
Each haptic PC
  UT2004 client (PlayerInput → Interaction)
    → IpDrv.TcpLink to 127.0.0.1:5050
      → newline JSON: {"cmd":"ut2004_event","event":"gun_fire",...}
        → ut2004_manager.py
          → vest cells (map_event_to_haptics)
          → on_recoil(duration_ms)  → Recoil Link, else USB solenoid

LAN server / listen host
  stock UT2004, no mutator, no TSC package required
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

### 1. Client-only `PlayerInput` + Interaction + `TcpLink` (recommended)

**Complexity: medium** | **Fit: excellent for LAN** | **Server install: none**

Build a small package, e.g. `TSCHaptics_UT2004`, installed only on PCs that
want haptics:

1. **`User.ini` `InputClass`** points at `TSCHaptics_UT2004.TSCHPlayerInput`.
   That class is created locally with the viewport, including Instant Action,
   listen-server host, listen-server joiner, and dedicated-LAN joiner.
2. On first tick / `PlayerInput`, add a local **Interaction**
   (`AddInteraction`) that ticks and owns the TcpLink.
3. **Fire / recoil (observe, do not replace weapons):**
   - Local `Pawn.Weapon.FireMode[i].bIsFiring` and `FireCount` (WeaponFire runs
     on the locally controlled client).
   - `AmmoAmount` drop as a confirming signal (same idea as ammo OCR, but from
     the replicated clip the HUD already shows).
   - Weapon class from `Pawn.Weapon.Class`.
4. **Hits / death (observe replicated client state):**
   - `Pawn.Health` drop and death.
   - `HudBase.DamageTime[4]` / `Emphasized[4]` — the same directional vignette
     the stock HUD already draws (front / back / left / right relative to look).
   - This is in-game state, so it beats screen capture of those flashes.
5. **`TcpLink` helper** opens `127.0.0.1:5050` on **that PC**, `SendText`
   newline JSON, reconnects on `Closed`.

Why this wins for the stated LAN use:

- Nothing to enable on the listen host or a dedicated LAN server.
- Each vest talks to its own daemon; a dedicated server never sees our TCP.
- Same integration type as CoJ2 / Melon mods: `IntegrationType.TCP_CLIENT`.
- No reverse-engineered native headers or DLL injection.
- Works even if a joiner wants haptics and the host does not.

Limits of observe-only client state:

- We cannot subclass `UnrealPlayer.NewClientPlayTakeHit` without replacing the
  PlayerController, which the server owns. HUD `DamageTime` is the client-side
  substitute and already encodes direction.
- Rapid hits can merge in HUD flash timers; pair HUD edges with `Health` deltas.
- `InputClass` is a single slot. A player already using another client
  `PlayerInput` mod (widescreen fixes, etc.) needs a chained subclass or a
  documented conflict.
- Empty clicks / dry fire must not pulse recoil: require ammo decrease or
  `FireCount` increment, not `bFire` alone.

### 2. Server mutator + `TcpLink` (optional extra, not required)

**Complexity: medium** | **Fit: good if the LAN host wants authoritative hits**

A mutator with `RegisterDamageMutator` / `MutatorTakeDamage` sees exact damage
on the authority process. That still does **not** drive joiners' vests by
itself: `MutatorTakeDamage` runs on the server, while each daemon is on a
player PC. Joiners would still need the client emit path from approach 1.

Use a mutator only if a later spike shows HUD/`Health` observation is too
coarse. It is not part of the LAN MVP.

### 3. Log-tail (Alyx / L4D2 style)

**Complexity: low–medium** | **Fit: acceptable MVP bridge**

Client Interaction writes tagged lines, e.g.:

```text
[TSCHaptics] gun_fire weapon=assault
[TSCHaptics] player_hit angle=90 damage=35
```

Daemon `ut2004_manager` tails `UT2004.log` (or a dedicated file).

Pros: trivial UnrealScript (`Log(...)`); no socket state machine.  
Cons: disk latency; log rotation / path quirks; weaker than TcpLink once TCP
works. Useful as a **debug / bootstrap** path, not the preferred end state.

### 4. Native DLL / memory hook (CoJ2-style `dinput8`)

**Complexity: high** | **Fit: poor first choice**

Possible via reverse-engineered Native SDK or process injection, but:

- No official DLLBind.
- Toolchain is ancient (VS 2003/2005).
- TcpLink already solves IPC without living inside the engine ABI.

Reserve this only if UnrealScript cannot reach fire/hit reliably from the
client.

### 5. Stay on screen-health only

**Complexity: none** | **Fit: already shipped**

Keep vignette + ammo OCR. Adequate for “something buzzes when hurt / when
ammo drops,” not for crisp weapon-class recoil.

## Repo work items (when implementing)

Follow `.cursorrules` game-integration checklist and
`INTEGRATION_SETUP_STANDARD.md` (Cyberpunk gold standard for mod install UX).

1. **Research spike (no UI yet)**
   - Compile the client package with `ucc make`.
   - Point `User.ini` `InputClass` at the test class; confirm it loads with
     **no mutator**.
   - Prove `TcpLink` can `Open` localhost:5050 and send one JSON line the
     daemon accepts.
   - Prove local `gun_fire` + `player_hit` in Instant Action, on a listen-server
     host, and on a joining client, with the server running stock UT2004.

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
   - Install: copy `.u` into each haptic player's `System/`, set `InputClass`
     in `User.ini`. LAN host / dedicated server stays stock.

4. **Electron**
   - Games → Unreal Tournament 2004 page: path picker, Install Mod, Start,
     solenoid toggle, live events.
   - Steam App ID: **13250** (classic UT2004 on Steam).

5. **Docs**
   - Promote this file from RESEARCH → BETA when the spike lands.
   - Document per-PC install only. No LAN-host mutator step.
   - Keep the screen-health preset as an optional extra.
   - Note the `InputClass` conflict with other client PlayerInput mods.

## Suggested haptic mapping (first pass)

Reuse CoJ2 / Cyberpunk conventions until playtested:

| Weapon class (example) | Vest | Recoil `duration_ms` key |
| --- | --- | --- |
| Assault / link | Front upper L+R, speed 5 | `rifle` |
| Shock / sniper | Front upper, speed 6–7 | `rifle` |
| Flak / rocket / Redeemer | Broader front / all, speed 8 | `shotgun` |
| Shield gun / melee | Front mid | none or short pulse |
| Hit (front/left/right/back) | Directional cells from HUD edge / angle | none |

Minigun / link primary need **rate limiting** on the mod or manager so
mechanical Recoil Link is not pulsed every pellet tick.

## Tooling / build notes

- Need a real UT2004 install (Steam or DVD) with `System/ucc.exe`.
- Edit `UT2004.ini` `[Editor.EditorEngine]` `EditPackages=` to include the
  new package, then `ucc make`.
- Ship the compiled `.u` in releases; end users should not need the full UScript
  toolchain (same idea as shipping Melon DLLs).
- Test matrix: Instant Action DM, listen-server LAN (host + one joiner) with
  **no mutator**, dedicated LAN server with **no mutator**, one haptic client
  and one vanilla client in the same match. Public servers are out of scope.

## Recommendation

**Build a client-only UnrealScript package that speaks TCP 5050.** Each haptic
PC loads it through `User.ini` `InputClass`, observes local fire and HUD/health
hit state, and talks to that machine's daemon. The LAN server does not install
or enable anything.

Spike that client path first (including a joiner on a stock listen server).
Only then wire manager, registry, UI, and packaging.

Prefer this UnrealScript spike for LAN Instant Action and listen-server play.
Use a server mutator only if client observation cannot produce usable hits.
Use native DLL injection or the reverse-engineered Native SDK only if the
UnrealScript spike fails on fire or hit detection.

## References

- [Mod Authoring for UT2003/UT2004](https://docs.unrealengine.com/udk/Two/UT2Mods.html) — mutators, `RegisterDamageMutator`, `IpDrv`
- [IpDrv.TcpLink](https://www.ericdives.com/UT2004-UnCodex/ipdrv/tcplink.html)
- [Engine.WeaponFire](http://kos.informatik.uni-osnabrueck.de/download/utdocu/Source_engine/weaponfire.html) — `ModeDoFire` local vs authority branches
- [XInterface.HudBase DisplayHit](http://kos.informatik.uni-osnabrueck.de/download/utdocu/Source_xinterface/hudbase.html) — client directional damage flashes
- [foxWSFix-UT2k4](https://github.com/alexstrout/foxWSFix-UT2k4) — client-only `User.ini` `InputClass` install, no mutator
- BeyondUnreal: TcpLink preferred over C++ for UT2004 external IPC
- This repo: `COJ2_INTEGRATION.md`, `CYBERPUNK_INTEGRATION.md`, `DAEMON_ARCHITECTURE.md`, `INTEGRATION_SETUP_STANDARD.md`
- Hardware: `recoil-link/SETUP.md`, `recoil-link/LAB_HARDWARE.md`
