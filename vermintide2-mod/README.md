# Vermintide 2 mod: tsc_haptics

VMF source for the Vermintide 2 haptic integration. The game loads Workshop
bundles, so this folder has to be built with Vermintide Mod Builder before the
launcher can enable it.

```json
{"cmd":"vermintide2_event","event":"handgun_fire","weapon":"es_handgun"}
{"cmd":"vermintide2_event","event":"player_hit","angle":90,"damage":18}
{"cmd":"vermintide2_event","event":"block"}
```

Start the Vermintide 2 integration in the TSC app so the daemon accepts these
events on TCP 5050. Play on the Modded Realm. VMF must be first in the launcher
load order.

The packaged copy lives in `mods/vermintide2/tsc_haptics`.

Build example, from a VMB folder that contains this mod as `mods/tsc_haptics`:

```text
vmb build tsc_haptics -g 2
vmb upload tsc_haptics
```

Subscribe to the uploaded item, enable it under VMF, and launch Modded Realm.
