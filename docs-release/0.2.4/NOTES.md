## TSCHaptics 0.2.4

Windows installer + portable zip. **Stable** release (not alpha/beta).

### Highlights

- **Call of Juarez: Bound in Blood** — one-click `dinput8` probe; local gun/bow fire and hits → vest; optional Recoil Link; vest fire vs solenoid toggles; Launch uses `-nologos`
- **Daemon lifecycle** — quitting the app stops the background vest daemon
- **Games list** — Vest / Recoil / Mod chips; Screen Health + Star Citizen covers
- Star Citizen telemetry and other integrations from recent master

### Install

1. Run `TSCHaptics Setup 0.2.4.exe`, **or** extract the portable zip and run `TSCHaptics.exe`
2. If an old `vest-daemon.exe` is still running, end it in Task Manager before the first launch of this build
3. Open **Games** → **Start** the integration you want, then launch the game

### CoJ2 quick path

Games → Call of Juarez: Bound in Blood → **Install probe** → **Start** → Launch (always `-nologos`) → enter a level and shoot / take a hit
