return {
	run = function()
		fassert(rawget(_G, "new_mod"), "`tsc_haptics` encountered an error loading the Darktide Mod Framework.")

		new_mod("tsc_haptics", {
			mod_script       = "tsc_haptics/scripts/mods/tsc_haptics/tsc_haptics",
			mod_data         = "tsc_haptics/scripts/mods/tsc_haptics/tsc_haptics_data",
			mod_localization = "tsc_haptics/scripts/mods/tsc_haptics/tsc_haptics_localization",
		})
	end,
	packages = {},
}
