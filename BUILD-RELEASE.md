# Building a Release

This document describes how to build a distributable Windows installer for TSCHaptics.

## Overview

The build process creates:
1. **vest-daemon.exe** - Standalone Python daemon (via PyInstaller)
2. **TSCHaptics Setup.exe** - Windows installer (via electron-builder)
3. **TSCHaptics-portable.zip** - Portable version (no install needed)

## Prerequisites

### Required Software

| Software | Version | Download |
|----------|---------|----------|
| Python | 3.11+ | [python.org](https://www.python.org/downloads/) |
| Node.js | 18+ (LTS) | [nodejs.org](https://nodejs.org/) |
| Git | Latest | [git-scm.com](https://git-scm.com/) |

### Python Packages

```bash
pip install pyinstaller libusb
```

### Node.js Setup

```bash
corepack enable  # Enables Yarn
```

### Windows Developer Mode (Recommended)

To avoid symbolic link permission errors during the build, enable Windows Developer Mode:

**Option 1: Via Settings (Recommended)**
1. Open Windows Settings (Win + I)
2. Go to **Privacy & Security** → **For developers**
3. Enable **"Developer Mode"**
4. Restart your terminal/PowerShell

**Option 2: Via Registry (Requires Admin)**
Run PowerShell as Administrator and execute:
```powershell
reg add "HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\AppModelUnlock" /t REG_DWORD /f /v AllowDevelopmentWithoutDevLicense /d 1
```

**Why?** Electron-Builder needs to extract code signing tools that contain symbolic links. Without Developer Mode, you'll get "A required privilege is not held by the client" errors.

## Quick Build (Windows)

**First, ensure prerequisites are installed:**

```
windows/check-setup.bat
```

This checks Python, Node.js, and all dependencies. Fix any issues before building.

**Then, double-click to build:**

```
windows/build-release.bat
```

This script:
1. Installs all dependencies
2. Builds the Python daemon
3. Builds the React UI
4. Packages everything into an installer

Output: `web/release/<yyyy-MM-dd_HH-mm_xxxxxxxx>/` (new subfolder each run; avoids reusing locked `win-unpacked`).

## Manual Build Steps

### Step 1: Build Python Daemon

```bash
cd modern-third-space

# Install dependencies
pip install -e .
pip install pyinstaller libusb

# Build daemon executable
cd build
python build-daemon.py
```

Output: `modern-third-space/build/dist/vest-daemon.exe`

### Step 2: Build React App

```bash
cd web

# Install dependencies
yarn install

# Build for production
yarn build
```

Output: `web/dist/`

### Step 3: Package with Electron Builder

```bash
cd web

# Create installer
yarn build:electron
```

Output: `web/release/<yyyy-MM-dd_HH-mm_xxxxxxxx>/`

### Alternative: Build Directory Only (Faster)

For testing without creating an installer:

```bash
yarn build:electron:dir
```

Output: `web/release/<yyyy-MM-dd_HH-mm_xxxxxxxx>/win-unpacked/`

## Build Script Options

The `build-release.mjs` script supports options:

```bash
# Full build
node scripts/build-release.mjs

# Skip daemon (use existing)
node scripts/build-release.mjs --skip-daemon

# Skip renderer (use existing)
node scripts/build-release.mjs --skip-renderer

# Build unpacked directory only
node scripts/build-release.mjs --dir
```

## Output Files

After a successful build:

```
web/release/
├── TSCHaptics Setup 1.0.0.exe    # NSIS installer (~150 MB)
├── TSCHaptics-1.0.0-portable.zip # Portable version
└── win-unpacked/                        # Unpacked app directory
    ├── TSCHaptics.exe
    └── resources/
        ├── daemon/
        │   └── vest-daemon.exe          # Python daemon (PyInstaller)
        └── mods/
            └── l4d2/                     # Bundled game mods
                ├── coop.nut
                └── thirdspacevest_haptics.nut
```

### Integration setup standard

Before shipping a game integration change, validate against
`docs-external-integrations-ideas/INTEGRATION_SETUP_STANDARD.md`
(Cyberpunk = DLL/mod gold standard; Alyx = log/script reference).

### Bundled Game Mods

Game mods are bundled with the app in `resources/mods/`:

| Game | Files | Install Method |
|------|-------|----------------|
| Left 4 Dead 2 | `*.nut` VScripts | Click "Install Mod" in UI |
| Half-Life: Alyx | Link to NexusMods | External download |
| Mafia III | `lua/tschaptics/main.lua` | **Install Mod** copies that file only. User installs Ultimate ASI Loader and ScriptHook 2.0 |
| Pistol Whip / Battle Sister / Gunman | MelonLoader `*.dll` in `mods/<game>/` | **Install Mod** in UI (DLLs must exist under `mods/` at package time) |
| **Titanfall 2** | `TSCHaptics_Titanfall2.dll` + Northstar mod folder | Built by `titanfall2-mod/build.ps1` during release; **Install Mod** copies into TF2VR / R2Northstar |
| **Call of Juarez: Bound in Blood** | `mods/coj2/dinput8.dll` | Built/staged by `coj2-mod/build.ps1`; **Install probe** copies into the game root |
| **Unreal Tournament 2004** | `mods/ut2004/` (`Classes/*.uc`, `README.md`, optional `TSCHaptics_UT2004.u`) | **Install Mod** copies source, compiles with the player's `ucc.exe` if the `.u` is missing, patches `User.ini` |
| Cyberpunk / Star Citizen extras | under `mods/` as applicable | See each integration README |

**Release requirement:** `windows/build-release.bat` and `web/scripts/build-release.mjs` run `scripts/prepare-release-mods.ps1`, which **rebuilds and verifies** every bundled mod and **fails the release** if any artifact is missing:

| Artifact | Built by | Needs on build machine |
|----------|----------|------------------------|
| `mods/titanfall2/TSCHaptics_Titanfall2.dll` (+ Northstar mod folder) | `titanfall2-mod/build.ps1` | VS 2022 C++ Build Tools |
| `mods/pistolwhip/TSCHaptics_PistolWhip.dll` | `pistolwhip-mod/build.ps1` | .NET SDK + Pistol Whip with MelonLoader net6 |
| `mods/battlesister/TSCHaptics_BattleSister.dll` | `battlesister-mod/build.ps1` | .NET SDK + Battle Sister with MelonLoader net6 |
| `mods/gunmancontracts/TSCHaptics_GunmanContracts.dll` | `gunmancontracts-mod/build.ps1` | .NET SDK + Gunman Contracts with MelonLoader net6 |
| L4D2 `*.nut` sources | checked in-repo | present under misc-documentations path |
| `mods/coj2/dinput8.dll` | `coj2-mod/build.ps1` (or committed under `mods/coj2/`) | MSVC x86 tools if rebuilding |
| `mods/ut2004/README.md` + `Classes/*.uc` (+ optional `.u`) | checked in from `ut2004-mod/` | UT2004 + `ucc.exe` only if staging a prebuilt `.u` |
| `mods/mafia3/lua/tschaptics/main.lua` | checked in-repo | — |
| `mods/darktide/tsc_haptics/` | checked in from `darktide-mod/` | — |
| `mods/vermintide2/tsc_haptics/` | checked in from `vermintide2-mod/` | Vermintide Mod Builder to produce the Workshop bundle |

Shipped binaries under `mods/**/*.dll` are versioned when present (`!mods/**/*.dll` in `.gitignore`). Melon/TF2 DLLs are still rebuilt at release time when the build machine has the required SDKs / game installs.

Manual check:

```powershell
.\scripts\prepare-release-mods.ps1
```

## Distribution

### Installer Version

- Users run `TSCHaptics Setup <version>.exe` (NSIS)
- Creates Start Menu shortcut
- Installs under `%LOCALAPPDATA%\Programs\TSCHaptics\`
- Can be uninstalled via Windows Settings

### Portable Version

- Users extract `TSCHaptics-<version>-portable.zip`
- Run `TSCHaptics.exe` directly
- No installation needed
- Good for USB drives or testing

## Publishing a GitHub release (checklist)

Use this after the installer build succeeds. Target repo:
[`RomainFleury/game-haptics`](https://github.com/RomainFleury/game-haptics).
PRs and release tags always go to `master` on that repo.

### 1. Preflight

- [ ] `master` is clean and includes the changes you want to ship
- [ ] Integration tests pass:  
      `cd modern-third-space && python -m pytest tests/test_game_integrations.py -v`
- [ ] Release mods present: `.\scripts\prepare-release-mods.ps1`  
      (or rely on `windows/build-release.bat`, which runs it)
- [ ] Version bumped in lockstep:
  - `web/package.json` → `version` (drives installer / portable filenames)
  - Optionally note the same version in `CHANGELOG.md` / release notes  
    (`modern-third-space/pyproject.toml` may stay on its own package version)
- [ ] `CHANGELOG.md` (or the GitHub release body) lists user-visible highlights

### 2. Build artifacts

```bat
windows\build-release.bat
```

Artifacts land in a fresh folder:

`web/release/<yyyy-MM-dd_HH-mm_xxxxxxxx>/`

Expected files (names use the `web/package.json` version):

| File | Purpose |
|------|---------|
| `TSCHaptics Setup <version>.exe` | NSIS installer |
| `TSCHaptics-<version>-portable.zip` | Portable zip |
| `win-unpacked/` | Unpacked app (smoke-test only; usually not uploaded) |

Smoke-test before tagging: run the portable or unpacked exe, confirm daemon starts, Games list loads, and one integration Start works.

### 3. Screenshots of the updates

Attach **2–5 PNG/JPEG** screenshots that show what changed for users. Typical set:

1. **Games list** (Steam covers / new game rows)
2. **New or updated game page** (e.g. CoJ2 Install probe, Star Citizen)
3. Optional: Recoil / vest connected, live events firing

Save them under something like `docs-release/<version>/` (optional, for the repo) **and** upload them on the GitHub release.

Tips:

- Capture at a normal window size; crop chrome noise if needed
- Prefer the packaged build, not only `yarn dev`, so what users download matches the shots
- Do not include personal paths, emails, or API keys in the frame

### 4. Commit, push, tag

Version string example: `0.2.4-beta.7` (tag **without** a leading `v`, matching existing releases).

```powershell
git add -A
git commit -m "Release 0.2.4-beta.7: <short highlights>."
git push origin master

git tag -a 0.2.4-beta.7 -m "TSCHaptics 0.2.4-beta.7"
git push origin 0.2.4-beta.7
```

### 5. Create the GitHub release

From the build output directory (adjust the dated folder name):

```powershell
$ver = "0.2.4-beta.7"
$out = Get-ChildItem web\release -Directory | Sort-Object LastWriteTime -Descending | Select-Object -First 1
$setup = Get-ChildItem $out.FullName -Filter "TSCHaptics Setup*.exe" | Select-Object -First 1
$zip = Get-ChildItem $out.FullName -Filter "TSCHaptics-*-portable.zip" | Select-Object -First 1

gh release create $ver `
  --title "TSCHaptics $ver" `
  --notes-file docs-release\$ver\NOTES.md `
  --prerelease `
  "$($setup.FullName)" `
  "$($zip.FullName)"
```

Then attach screenshots:

```powershell
gh release upload $ver docs-release\$ver\*.png docs-release\$ver\*.jpg --clobber
```

If you skip `--notes-file`, pass `--notes "..."` with the same highlights as the changelog.

Mark **Latest** only for stable (non-beta) cuts. Betas use `--prerelease`.

### 6. Post-publish

- [ ] Open the release URL and verify both binaries download
- [ ] Spot-check the README “latest release” link
- [ ] Tell testers: quit any old `vest-daemon.exe` before launching the new build

## Troubleshooting

### "PyInstaller not found"

```bash
pip install pyinstaller
```

### "libusb DLL not found"

```bash
pip install libusb
```

### "Yarn not found"

```bash
corepack enable
# or
npm install -g yarn
```

### "Cannot create symbolic link: A required privilege is not held by the client"

This warning occurs when electron-builder tries to extract code signing tools. Solutions:

1. **Enable Windows Developer Mode** (Recommended - see Prerequisites above)
2. **Run PowerShell as Administrator** when building
3. **The build will still complete** - this is just a warning about code signing tools

Code signing is already disabled in the config, but electron-builder may still download the tools.

### "file source doesn't exist from=...\dist\daemon"

**Error:** `file source doesn't exist from=C:\...\web\dist\daemon`

**Solution:** The daemon must be copied to `dist/daemon/` before electron-builder runs. The `build-release.bat` script does this automatically. If building manually:

```bash
# Ensure daemon is built first
cd modern-third-space/build
python build-daemon.py

# Copy daemon to dist/daemon for bundling
cd ../../web
mkdir -p dist/daemon
copy ..\modern-third-space\build\dist\vest-daemon.exe dist\daemon\
```

The `prebuild:electron` script in `package.json` handles this automatically when using `yarn build:electron`.

### Anti-virus false positive

PyInstaller executables sometimes trigger false positives. Solutions:
1. Add exception to your anti-virus
2. Code-sign the executable (requires certificate)
3. Submit to anti-virus vendors for whitelisting

### Build fails on "extraResources" or "file source doesn't exist"

**Error:** `file source doesn't exist from=...\dist\daemon`

**Solution:** The daemon must be copied to `dist/daemon/` before electron-builder runs. The build script does this automatically, but if building manually:

```bash
# Ensure daemon is built first
cd modern-third-space/build
python build-daemon.py

# Copy daemon to dist/daemon for bundling
cd ../../web
mkdir -p dist/daemon
copy ..\modern-third-space\build\dist\vest-daemon.exe dist\daemon\
```

The `prebuild:electron` script in `package.json` handles this automatically when using `yarn build:electron`.

## CI/CD (Future)

For automated builds, create a GitHub Actions workflow:

```yaml
# .github/workflows/build.yml
name: Build Release

on:
  push:
    tags:
      - 'v*'

jobs:
  build-windows:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4
      
      - uses: actions/setup-python@v5
        with:
          python-version: '3.11'
          
      - uses: actions/setup-node@v4
        with:
          node-version: '20'
          
      - name: Build
        run: |
          cd windows
          build-release.bat
          
      - uses: actions/upload-artifact@v4
        with:
          name: windows-release
          path: web/release
```

## Versioning

Update version in:
1. `web/package.json` — `version` field (**required**; used for installer / portable filenames and the Git tag)
2. `CHANGELOG.md` / GitHub release notes — human highlights for that version
3. `modern-third-space/pyproject.toml` — Python package version (optional; not what electron-builder names the `.exe`)

Tag format matches existing GitHub releases: `0.2.4-beta.7` (no `v` prefix).

See **Publishing a GitHub release** above for the full cut-and-ship checklist.

## Code Signing (Optional)

For professional distribution without SmartScreen warnings:

1. Obtain a code signing certificate (~$100-400/year)
2. Add to `electron-builder.yml`:

```yaml
win:
  certificateFile: path/to/certificate.pfx
  certificatePassword: YOUR_PASSWORD
```

Or use environment variables:
```yaml
win:
  certificateSubjectName: "Your Company Name"
```
