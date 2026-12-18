# External Integration Ideas & Strategies

This folder contains documentation and strategies for integrating the Third Space Vest with external systems, games, and platforms.

## Purpose

These documents outline approaches, patterns, and implementation strategies for connecting the Third Space Vest to various external systems beyond the core debugger functionality. This includes:

- Game integrations (via mods, APIs, telemetry)
- Platform integrations (other haptic systems)
- Protocol bridges and adapters
- Event streaming and telemetry systems

## Contents

### Core Architecture

- **`INTEGRATION_SETUP_STANDARD.md`** - Gold-standard setup checklist (Cyberpunk for DLL/mod games; Alyx for log/script). Required before leaving beta.
- **`TSCHAPTICS_BRANDING.md`** - Product naming (**TSC Haptics**) vs legacy
  `modern-third-space` package path, and multi-output product framing
- **`DAEMON_ARCHITECTURE.md`** - Centralized Python daemon for vest control
  - TCP server accepting multiple clients (UI, game mods, scripts)
  - JSON-based protocol for commands and events
  - Event broadcasting (UI sees all activity, including from game mods)
  - Client examples in Python, C#, Node.js
  - Implementation phases

- **`EFFECTS_LIBRARY.md`** - Predefined haptic effects from TN Games SDK
  - 28 effects across 5 categories (Weapons, Impacts, Melee, Driving, Special)
  - Effect pattern definitions and cell mappings
  - Daemon protocol: `play_effect`, `list_effects`, `stop_effect`
  - UI panel with categorized effect buttons
  - ✅ **IMPLEMENTED**

- **`CELL_MAPPING_AUDIT.md`** - Hardware cell layout documentation
  - Correct cell indices from reverse engineering
  - Audit of game integration implementations
  - Central `cell_layout.py` module reference

### Game Integration Strategies

- **`CS2_INTEGRATION.md`** - Counter-Strike 2 integration via Game State Integration (GSI)
  - Uses Valve's official HTTP-based GSI API
  - No mods required - config file only
  - Embedded in daemon for real-time event broadcasting
  - ✅ **IMPLEMENTED**

- **`CS2_UI_INTEGRATION.md`** - Electron UI for managing CS2 GSI
  - Start/stop GSI server from UI
  - Config file generation and path management
  - Live event display
  - ✅ **IMPLEMENTED**

- **`STAR_CITIZEN_INTEGRATION.md`** - Star Citizen local gRPC telemetry
  - Enable via `user.cfg`; stream actor/vehicle/FFB/events ~20 Hz
  - Daemon manager draft + UI plan (cockpit snapshot, routing, shakers/FFB)
  - Telemetry-only product path (Game.log research archived)
  - 🧪 **BETA DRAFT** - daemon wired; Electron page follow-up

- **`archive/STAR_CITIZEN_GAMELOG_ARCHIVE.md`** - Archived Game.log patterns
  - Death direction vectors, ship-hit / medpen notes
  - Not for implementation; keep for possible future hybrid only

- **`ALYX_INTEGRATION.md`** - Half-Life: Alyx integration via console log parsing
  - No official API - requires Lua script mods (download links provided)
  - Parses [Tactsuit] events from console.log
  - Directional damage support (angle-based)
  - 50+ game events available
  - Embedded in daemon with UI panel
  - ✅ **IMPLEMENTED**

- **`SUPERHOTVR_INTEGRATION.md`** - SUPERHOT VR integration via MelonLoader mod
  - Fork of OWO_SuperhotVR mod with TCP client instead of OWO SDK
  - 12 events: death, gunfire (pistol/shotgun/uzi), punch, throw, parry, mindwave
  - Hand-specific haptics (left/right)
  - Direct TCP connection to daemon (lower latency than OWO)
  - ✅ **IMPLEMENTED** - See `superhot-mod/`

- **`PISTOLWHIP_INTEGRATION.md`** - Pistol Whip integration via MelonLoader mod
  - Rhythm-based VR shooter by Cloudhead Games
  - ~10 events: gun fire, shotgun, melee, reload (3 types), hit, death, healing
  - Hand-specific haptics with dual-wield support
  - Source available: bHaptics and OWO GitHub repos
  - 📋 **PLANNED** - Ready for implementation

- **`BATTLESISTER_INTEGRATION.md`** - Warhammer 40,000: Battle Sister via MelonLoader TCP
  - Harmony patches from [BattleSister_bhaptics](https://github.com/floh-bhaptics/BattleSister_bhaptics)
  - Events: bolter/grenade-launcher fire, melee, two-hand brace, directional hits, explosions, death, low health
  - Steam App ID 1733890; install `TSCHaptics_BattleSister.dll` (not the NexusMods bHaptics DLL)
  - ✅ **IMPLEMENTED** - See `battlesister-mod/`

- **`GUNMANCONTRACTS_INTEGRATION.md`** - Gunman Contracts Standalone via MelonLoader TCP
  - Harmony patches from [GunmanContracts_bhaptics](https://github.com/floh-bhaptics/GunmanContracts_bhaptics)
  - Recoil inspiration from [GunmanContracts_Provolver](https://github.com/Astienth/GunmanContracts_Provolver) (fire + dual wield)
  - Events: pistol/shotgun/rifle/bow fire, directional hits, gun+knife holsters, mag eject/reload, cocking, chest ammo pouch, low-HP heartbeat loop, healing
  - Per-event enable/disable on the integration page (defaults all ON)
  - Steam App ID 2421750; install `TSCHaptics_GunmanContracts.dll`
  - ✅ **IMPLEMENTED** - See `gunmancontracts-mod/`

- **`CYBERPUNK_INTEGRATION.md`** - Cyberpunk 2077 via RED4ext + redscript TCP
  - Original Third Space plugin (not a fork of OWO Nexus assets)
  - MVP: directional `player_hit` + weapon-class gunfire / solenoid recoil
  - Steam App ID 1091500; requires RED4ext + redscript
  - ✅ **IMPLEMENTED** - See `cyberpunk-mod/`

- **`MAFIA3_INTEGRATION.md`** - Mafia III: Definitive Edition via ScriptHook 2.0 log tail
  - Lua polls clip, reload, grenades, medkits, armor, critical health, death, and vehicle crashes
  - Install Mod copies `ScriptHook/lua/tschaptics/main.lua` only
  - Steam App ID 360430
  - ✅ **IMPLEMENTED** - See `mods/mafia3/`

- **`TITANFALL2_INTEGRATION.md`** - Titanfall 2 vest and gun recoil (flat + VR)
  - Event names from Florian's [Titanfall2VR_bhaptics](https://github.com/floh-bhaptics/Titanfall2VR_bhaptics)
  - One Northstar plugin for CircuitLord VR (`TF2VR`) and flat Northstar (`R2Northstar`)
  - App Install Mod deploys into all detected profiles
  - ✅ **IMPLEMENTED** - See `titanfall2-mod/`

- **`MELONLOADER_INTEGRATION_STRATEGY.md`** - Comprehensive strategy for integrating MelonLoader-based game mods (Unity games like SUPERHOT VR, Drunkn Bar Fight, etc.)
  - Multiple integration approaches (file logging, HTTP/WebSocket, IPC)
  - Event mapping strategies
  - Implementation phases and recommendations
  - Based on analysis of OWO_SuperhotVR mod

- **`EA_BATTLEFRONT2_2017_KYBER_PLAN.md`** - Exact EA Battlefront II (2017) events through KYBER
  - Native server-authoritative hooks for accepted shots and applied damage
  - KYBER Lua plugin streams NDJSON to a daemon-side integration manager
  - Private KYBER servers and offline development only
  - 📋 **PLANNED** - Native event spike required

- **`UT2004_INTEGRATION.md`** - Unreal Tournament 2004 via UnrealScript mutator + TcpLink
  - LAN / Instant Action / listen server only (mutator required by the host)
  - Screen-health vignette already exists; this covers a real game-driven mod
  - Recommended: mutator → TCP 5050 → `ut2004_manager` → vest + Recoil Link
  - Each haptic PC runs its own client emit path (host damage + joiner hit FX)
  - 🔬 **RESEARCH** - spike TcpLink + fire/hit before daemon/UI

### Future Additions

This folder will grow as new integration strategies are developed for:
- Other game modding frameworks
- Native game APIs (GSI, etc.)
- Other haptic device bridges

## Usage

These documents are reference materials for:
- **Developers** implementing new integrations
- **AI assistants** understanding integration patterns
- **Contributors** planning new features

When starting a new integration:
1. Review relevant strategy documents here
2. Check `misc-documentations/` for game-specific setup guides
3. Follow the implementation phases outlined in the strategy documents

## Related Documentation

- **Game-specific setup guides**: `misc-documentations/bhaptics-svg-24-nov/[GameName]/`
- **Project architecture**: See `AI_ONBOARDING.md` and `README.md`
- **Python bridge**: `modern-third-space/README.md`
- **Electron app**: `web/README.md`

