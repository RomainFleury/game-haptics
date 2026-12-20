return {
	run = function()
		fassert(rawget(_G, "new_mod"), "`tsc_haptics` must be lower than Vermintide Mod Framework in your launcher's load order.")

		new_mod("tsc_haptics", {
			mod_script = "scripts/mods/tsc_haptics/tsc_haptics",
			mod_data = "scripts/mods/tsc_haptics/tsc_haptics_data",
			mod_localization = "scripts/mods/tsc_haptics/tsc_haptics_localization",
		})
	end,
	packages = {
		"resource_packages/tsc_haptics/tsc_haptics",
	},
}
