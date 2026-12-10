# Game integration setup standard

**Gold standard for mod/DLL games: Cyberpunk 2077.**  
**Gold standard for log/script games: Half-Life: Alyx** (install UX), with Cyberpunk-style status lights and missing-deps banners.

Every shipped integration should pass this checklist before leaving beta.

## Required setup UX

| # | Requirement | Pass criteria |
|---|-------------|----------------|
| 1 | Path picker | Browse (or Auto-detect) to game dir or log file |
| 2 | Live artifact lights | Separate status for each required file/loader (not a single “installed” bit) |
| 3 | Install Mod | Deploys **our** assets only; never pretends third-party loaders were installed |
| 4 | Recheck | Re-scans disk after the user installs MelonLoader / RED4ext / etc. |
| 5 | Missing-deps banner | Amber warning + copyable URLs / clear next step when a loader is absent |
| 6 | Legacy cleanup | Install removes or migrates old `ThirdSpace_*` / short `TSC_*` names so Recheck turns green on **current** names only |
| 7 | Start → live events | Start integration, launch game, at least one fire + one hit (or game-equivalent) in the event log |
| 8 | Effect toggles | Per-event enable where the manager supports it; solenoid where applicable |
| 9 | Setup guide sync | Numbered guide uses the same filenames as the status panel and README |
| 10 | Release packaging | `prepare-release-mods.ps1` / electron-builder ships the artifact Install Mod copies |

## Naming

| Kind | Canonical name | Legacy (detect + remove/migrate) |
|------|----------------|----------------------------------|
| Melon DLL | `TSCHaptics_<Game>.dll` | `ThirdSpace_<Game>.dll`, `TSC_Haptics_<Game>.dll` |
| Melon remote config | `TSCHaptics_Config.txt` | `TSC_Config.txt`, `ThirdSpace_Config.txt` |
| RED4ext plugin | `TSC_Cyberpunk.dll` under `red4ext/plugins/TSC_Cyberpunk/` | script package folder `TSC` → `TSC Haptics` |
| RED4ext remote config | Prefer `TSCHaptics_Config.txt` next to the DLL | `TSC_Config.txt` |
| Northstar | `TSCHaptics_Titanfall2.dll` + mod folder | `ThirdSpace_Titanfall2` |
| CS2 GSI | `gamestate_integration_tschaptics.cfg` | `gamestate_integration_thirdspace.cfg` |
| Alyx | Bundled `tactsuit.lua` + `skill_manifest` patch | Keep emitter filename (upstream); docs say TSC Haptics |
| L4D2 | `thirdspacevest_haptics.nut` + mode scripts | Filename is historical; UI labels as TSC Haptics |

## Per-game validation protocol

1. **Fresh install** — missing artifacts → Install → all lights green (or amber only for true third-party deps).
2. **Upgrade path** — plant a legacy name → Install → legacy gone → Recheck green on new name.
3. **Missing dependency** — no MelonLoader / RED4ext / redscript → banner; Install must not report full success without a warning.
4. **Live smoke** — Start → play → fire + hit (or equivalent) in UI event log.
5. **Release path** — build/prepare script produces the file the UI installs.
6. **Docs/UI sync** — page guide, `mods/<game>/README.md`, and `BUILD-RELEASE.md` agree.

## Reference implementations

- **Cyberpunk**: `web/src/pages/integrations/CyberpunkIntegrationPage.tsx` + `web/electron/ipc/cyberpunkHandlers.cjs`
- **Melon shared status**: `web/src/components/MelonModInstallStatus.tsx`
- **Alyx (log/script)**: `web/src/pages/integrations/AlyxIntegrationPage.tsx` + `web/electron/ipc/alyxHandlers.cjs`
