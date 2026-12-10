# Mafia III: Definitive Edition — TSC Haptics

ScriptHook 2.0 Lua mod. It polls the player and appends tagged lines to
`ScriptHook/tsc_mafia3_haptics.log`. The vest daemon tails that file.

Install Mod copies only `lua/tschaptics/main.lua` into
`ScriptHook/lua/tschaptics/main.lua`. It does not install the ASI loader or
ScriptHook.

## You install these first

1. [Ultimate ASI Loader](https://github.com/ThirteenAG/Ultimate-ASI-Loader/releases) as `winmm.dll` in the game folder. Leave ReShade’s `dxgi.dll` alone.
2. [Mafia III ScriptHook 2.0](https://www.nexusmods.com/mafia3/mods/260) (Kamzik123, v2.1 or newer). That adds `scripts/Mafia3ScriptHook.asi` and `ScriptHook/`.

## Then

1. In TSC Haptics, open Mafia III and browse to the folder that contains `mafia3definitiveedition.exe`.
2. Click **Install Mod**.
3. Start the integration, launch the game, and continue a save. Mods load after the main menu.
4. If the script was already loaded, open the ScriptHook console with F1 and run `reloadall`.

## Events

`gun_fire` when the equipped clip count drops, `reload` when a reload starts or the clip refills, `grenade` and `medkit` when those counts drop, `armor_hit`, `critical`, `death`, and `crash` (speed drop plus vehicle damage). Hits are not directional.
