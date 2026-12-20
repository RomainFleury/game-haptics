# Darktide DMF mod

`tsc_haptics` is the Darktide Mod Framework client for TSC Haptics.

It observes local combat and sends newline JSON to `127.0.0.1:5050`:

```json
{"cmd":"darktide_event","event":"gun_fire","weapon":"autogun_p1_m1"}
{"cmd":"darktide_event","event":"player_hit","angle":90,"damage":18}
{"cmd":"darktide_event","event":"block"}
```

Requires Darktide Mod Loader and DMF. Install Mod in the app copies this folder to `Warhammer 40,000 DARKTIDE/mods/tsc_haptics` and adds `tsc_haptics` to `mods/mod_load_order.txt`.

The packaged copy lives in `mods/darktide/tsc_haptics`.
