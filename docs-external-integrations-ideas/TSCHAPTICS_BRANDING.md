# TSC Haptics branding and naming

## What "TSC Haptics" is

**TSC Haptics** (also written `tscHaptics` in code/mod folders) is the product
name for this project: a shared haptic stack built around TN Games Third Space
Vests, game integrations, recoil hardware, and related outputs.

It is not "just a new adapter for the vest." The vest driver is one hardware
backend. The product goal is a single Windows app + daemon that:

- connects Third Space Vests and related haptic devices;
- installs/configures game integrations;
- turns game telemetry / mods / screen signals into feel; and
- can route the same game signals to more than one output class over time
  (vest cells, recoil solenoid / Recoil Link, and later bass shakers / FFB
  channels).

Public-facing names:

| Audience | Prefer |
|----------|--------|
| App / README / releases | **Game Haptics** app, powered by **TSC Haptics** |
| Cyberpunk mod folder / credits | **TSC Haptics** |
| Short code / package rename target | `tscHaptics` / `tschaptics` |

## Why the repo still says `modern-third-space`

The Python package path is still:

```text
modern-third-space/
  src/modern_third_space/
```

That name is historical: it started as a modern Python bridge over the legacy
Third Space driver. The product outgrew that framing, so **TSC Haptics** is
the brand going forward while the folder/import rename is staged carefully.

Until a full package rename lands:

- Keep using `python3 -m modern_third_space.cli ...` and
  `from modern_third_space...` in code.
- Prefer **TSC Haptics** in user-facing UI copy, mod names, and docs when
  talking about the product (not the USB protocol itself).
- Do not invent a second pip package name in the wild without updating
  `pyproject.toml`, imports, Windows scripts, and Electron IPC together.

When renaming the package later, treat it as a coordinated cutover:

1. `pyproject.toml` name + console scripts
2. import path + tests
3. Windows launchers / installer metadata
4. Electron "Python package" checks
5. Docs (`AI_ONBOARDING.md`, `DEVELOPERS.md`, `.cursorrules`)

## Related names (do not conflate)

| Name | Meaning |
|------|---------|
| Third Space Vest / TN Games | The pneumatic vest hardware |
| Game Haptics | This GitHub repo / Windows app umbrella |
| TSC Haptics | Product / team brand for the stack and mods |
| `modern-third-space` | Current Python package directory (legacy name) |
| Recoil Link | Wireless recoil emitter/receiver hardware in this repo |

## Star Citizen fit

Star Citizen local telemetry is a good showcase for TSC Haptics as a
multi-output product: discrete impacts belong on the vest; continuous
G-force / boost / stick-shaker / gunfire belong on bass shakers or FFB
channels. See `STAR_CITIZEN_INTEGRATION.md` → **UI plan**.
