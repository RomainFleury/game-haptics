-- TSC Haptics client for Warhammer 40,000: Darktide.
-- Observes local combat only and forwards newline JSON to 127.0.0.1:5050.
-- The daemon decides which events drive the vest.

local mod = get_mod("tsc_haptics")

local HOST = "127.0.0.1"
local PORT = 5050
local RETRY_S = 2.0
local LOW_HEALTH = 0.30
local PERIL_HIGH = 0.85

local ScriptUnit = mod:original_require("scripts/foundation/utilities/script_unit")

local queue = {}
local sock = nil
local connected = false
local next_retry = 0
local winsock = nil
local socket_error_shown = false

local last_health = nil
local last_toughness = nil
local last_corruption = nil
local last_stamina = nil
local last_peril = nil
local was_suppressed = false
local was_low_health = false
local last_wielded = nil
local was_disabled = false
local was_knocked = false

local function clock()
	local tm = Managers.time
	if tm then
		if tm:has_timer("main") then
			return tm:time("main")
		end
		if tm:has_timer("gameplay") then
			return tm:time("gameplay")
		end
	end
	return 0
end

local function local_player()
	return Managers.player and Managers.player:local_player_safe(1)
end

local function local_player_unit()
	local player = local_player()
	return player and player.player_unit
end

local function is_local_player(unit)
	local player = local_player()
	return player and unit == player.player_unit
end

local function json_escape(value)
	local text = tostring(value or "")
	text = text:gsub("\\", "\\\\")
	text = text:gsub("\"", "\\\"")
	text = text:gsub("\n", "\\n")
	text = text:gsub("\r", "\\r")
	return text
end

local function encode_event(event_name, fields)
	local parts = {
		"\"cmd\":\"darktide_event\"",
		"\"event\":\"" .. json_escape(event_name) .. "\"",
	}
	if fields then
		for key, value in pairs(fields) do
			if value ~= nil then
				if type(value) == "number" then
					parts[#parts + 1] = "\"" .. key .. "\":" .. tostring(value)
				elseif type(value) == "boolean" then
					parts[#parts + 1] = "\"" .. key .. "\":" .. (value and "true" or "false")
				else
					parts[#parts + 1] = "\"" .. key .. "\":\"" .. json_escape(value) .. "\""
				end
			end
		end
	end
	return "{" .. table.concat(parts, ",") .. "}\n"
end

local function enqueue(event_name, fields)
	if not mod:is_enabled() then
		return
	end
	queue[#queue + 1] = encode_event(event_name, fields)
	if #queue > 64 then
		table.remove(queue, 1)
	end
end

local function close_socket()
	if sock and winsock then
		pcall(winsock.closesocket, sock)
	end
	sock = nil
	connected = false
end

local function ensure_winsock()
	if winsock then
		return true
	end
	local ffi = Mods and Mods.lua and Mods.lua.ffi
	if not ffi then
		return false
	end
	local ok_cdef = pcall(ffi.typeof, "TSCHapticsDarktideCDEF")
	if not ok_cdef then
		ffi.cdef([[
			typedef struct { int unused; } TSCHapticsDarktideCDEF;
			typedef unsigned long long SOCKET;
			typedef struct { unsigned short sin_family; unsigned short sin_port; unsigned long sin_addr; char sin_zero[8]; } sockaddr_in;
			int WSAStartup(unsigned short version, void *data);
			int WSAGetLastError(void);
			SOCKET socket(int af, int type, int protocol);
			int connect(SOCKET s, const void *name, int namelen);
			int send(SOCKET s, const char *buf, int len, int flags);
			int closesocket(SOCKET s);
			int ioctlsocket(SOCKET s, long cmd, unsigned long *argp);
			unsigned short htons(unsigned short hostshort);
			unsigned long inet_addr(const char *cp);
		]])
	end
	local ok_load, lib = pcall(ffi.load, "ws2_32")
	if not ok_load then
		return false
	end
	local wsa = ffi.new("char[512]")
	if lib.WSAStartup(0x0202, wsa) ~= 0 then
		return false
	end
	winsock = lib
	mod._ffi = ffi
	return true
end

local function try_connect()
	if connected then
		return true
	end
	local now = clock()
	if now < next_retry then
		return false
	end
	next_retry = now + RETRY_S
	if not ensure_winsock() then
		if not socket_error_shown then
			socket_error_shown = true
			mod:echo("TSC Haptics could not open a local socket. The vest daemon will not receive events.")
		end
		return false
	end

	close_socket()
	local ffi = mod._ffi
	local handle = winsock.socket(2, 1, 6)
	if handle == ffi.cast("SOCKET", -1) then
		return false
	end
	local nonblock = ffi.new("unsigned long[1]", 1)
	winsock.ioctlsocket(handle, 0x8004667E, nonblock)

	local addr = ffi.new("sockaddr_in")
	addr.sin_family = 2
	addr.sin_port = winsock.htons(PORT)
	addr.sin_addr = winsock.inet_addr(HOST)
	local result = winsock.connect(handle, addr, ffi.sizeof(addr))
	local err = winsock.WSAGetLastError()
	-- 0 = connected, 10035 WSAEWOULDBLOCK, 10036 WSAEINPROGRESS
	if result ~= 0 and err ~= 10035 and err ~= 10036 and err ~= 0 then
		winsock.closesocket(handle)
		return false
	end
	sock = handle
	connected = true
	queue[#queue + 1] = encode_event("hello")
	return true
end

local function flush_queue()
	if not try_connect() or not sock then
		return
	end
	while #queue > 0 do
		local payload = queue[1]
		local sent = winsock.send(sock, payload, #payload, 0)
		if sent <= 0 then
			local err = winsock.WSAGetLastError()
			if err == 10035 then
				return
			end
			close_socket()
			return
		end
		if sent < #payload then
			queue[1] = payload:sub(sent + 1)
			return
		end
		table.remove(queue, 1)
	end
end

local function hit_angle(attack_direction)
	local unit = local_player_unit()
	if not unit or not attack_direction then
		return nil
	end
	local ok, angle = pcall(function()
		local rotation = Unit.local_rotation(unit, 1)
		local forward = Quaternion.forward(rotation)
		local right = Quaternion.right(rotation)
		-- attack_direction points along the incoming attack. The hit comes from the opposite side.
		local from_x = -attack_direction.x
		local from_y = -attack_direction.y
		local front = from_x * forward.x + from_y * forward.y
		local side = from_x * right.x + from_y * right.y
		local degrees = math.deg(math.atan2(side, front))
		if degrees < 0 then
			degrees = degrees + 360
		end
		return degrees
	end)
	if ok then
		return angle
	end
	return nil
end

local function weapon_name_from_action(self)
	local template = self and self._weapon_template
	if template and template.name then
		return tostring(template.name)
	end
	return nil
end

local function health_fraction()
	local unit = local_player_unit()
	if not unit then
		return nil
	end
	local ok, frac = pcall(function()
		local ext = ScriptUnit.has_extension(unit, "health_system")
		return ext and ext:current_health_percent()
	end)
	if ok then
		return frac
	end
	return nil
end

local function toughness_fraction()
	local unit = local_player_unit()
	if not unit then
		return nil
	end
	local ok, frac = pcall(function()
		local ext = ScriptUnit.has_extension(unit, "toughness_system")
		return ext and ext:current_toughness_percent()
	end)
	if ok then
		return frac
	end
	return nil
end

local function corruption_fraction()
	local unit = local_player_unit()
	if not unit then
		return nil
	end
	local ok, frac = pcall(function()
		local ext = ScriptUnit.has_extension(unit, "health_system")
		return ext and ext:permanent_damage_taken_percent()
	end)
	if ok then
		return frac
	end
	return nil
end

local function stamina_fraction()
	local unit = local_player_unit()
	if not unit then
		return nil
	end
	local ok, frac = pcall(function()
		local unit_data_ext = ScriptUnit.has_extension(unit, "unit_data_system")
		local stamina = unit_data_ext and unit_data_ext:read_component("stamina")
		return stamina and stamina.current_fraction
	end)
	if ok then
		return frac
	end
	return nil
end

local function peril_fraction()
	local unit = local_player_unit()
	if not unit then
		return nil
	end
	local ok, frac = pcall(function()
		local unit_data_ext = ScriptUnit.has_extension(unit, "unit_data_system")
		local warp = unit_data_ext and unit_data_ext:read_component("warp_charge")
		return warp and (warp.current_percentage or warp.percentage)
	end)
	if ok then
		return frac
	end
	return nil
end

local function is_suppressed()
	local unit = local_player_unit()
	if not unit then
		return false
	end
	local ok, suppressed = pcall(function()
		local ext = ScriptUnit.has_extension(unit, "suppression_system")
		return ext and ext:has_high_suppression()
	end)
	return ok and suppressed or false
end

local function character_state()
	local unit = local_player_unit()
	if not unit then
		return nil
	end
	local ok, state = pcall(function()
		local unit_data_ext = ScriptUnit.has_extension(unit, "unit_data_system")
		local component = unit_data_ext and unit_data_ext:read_component("character_state")
		return component and component.state_name
	end)
	if ok then
		return state
	end
	return nil
end

local function wielded_slot()
	local unit = local_player_unit()
	if not unit then
		return nil
	end
	local ok, slot = pcall(function()
		local unit_data_ext = ScriptUnit.has_extension(unit, "unit_data_system")
		local inventory = unit_data_ext and unit_data_ext:read_component("inventory")
		return inventory and inventory.wielded_slot
	end)
	if ok then
		return slot
	end
	return nil
end

local DISABLED_STATES = {
	pounced = true,
	netted = true,
	mutant_charged = true,
	consumed = true,
	grabbed = true,
}

mod.on_disabled = function()
	close_socket()
	queue = {}
end

mod.update = function()
	if not mod:is_enabled() then
		return
	end
	flush_queue()

	local health = health_fraction()
	if health then
		if last_health and health > last_health + 0.01 then
			enqueue("heal")
		end
		local low = health <= LOW_HEALTH
		if low and not was_low_health then
			enqueue("low_health_start")
		elseif not low and was_low_health then
			enqueue("low_health_end")
		end
		was_low_health = low
		last_health = health
	else
		if was_low_health then
			enqueue("low_health_end")
		end
		last_health = nil
		was_low_health = false
	end

	local toughness = toughness_fraction()
	if toughness then
		if last_toughness and last_toughness > 0 and toughness <= 0 then
			enqueue("toughness_broken")
		end
		last_toughness = toughness
	else
		last_toughness = nil
	end

	local corruption = corruption_fraction()
	if corruption then
		if last_corruption and corruption > last_corruption + 0.005 then
			enqueue("corruption")
		end
		last_corruption = corruption
	else
		last_corruption = nil
	end

	local stamina = stamina_fraction()
	if stamina then
		if last_stamina and last_stamina > 0 and stamina <= 0 then
			enqueue("stamina_depleted")
		end
		last_stamina = stamina
	else
		last_stamina = nil
	end

	local peril = peril_fraction()
	if peril then
		if (not last_peril or last_peril < PERIL_HIGH) and peril >= PERIL_HIGH then
			enqueue("peril", { intensity = peril })
		end
		last_peril = peril
	else
		last_peril = nil
	end

	local suppressed = is_suppressed()
	if suppressed and not was_suppressed then
		enqueue("suppression")
	end
	was_suppressed = suppressed

	local slot = wielded_slot()
	if slot and last_wielded and slot ~= last_wielded then
		enqueue("weapon_swap", { weapon = slot })
	end
	if slot then
		last_wielded = slot
	end

	local state = character_state()
	local disabled = state and DISABLED_STATES[state] or false
	if disabled and not was_disabled then
		enqueue("disabler_start", { cause = state })
	elseif not disabled and was_disabled then
		enqueue("disabler_stop")
	end
	was_disabled = disabled

	local knocked = state == "knocked_down"
	if was_knocked and state and not knocked and state ~= "dead" then
		enqueue("revive")
	end
	was_knocked = knocked
end

local function hook_local_action(class_name, method, event_name)
	pcall(function()
		mod:hook_safe(class_name, method, function(self, ...)
			local ok, is_local = pcall(function()
				return self._is_local_unit and self._is_human_controlled
			end)
			if ok and is_local then
				enqueue(event_name, { weapon = weapon_name_from_action(self) })
			end
		end)
	end)
end

hook_local_action("ActionShoot", "_shoot", "gun_fire")
hook_local_action("ActionSweep", "start", "melee_hit")
hook_local_action("ActionReload", "start", "reload")
hook_local_action("ActionPush", "start", "push")
hook_local_action("ActionGrenade", "start", "grenade")

pcall(function()
	mod:hook_safe("PlayerUnitWeaponExtension", "blocked_attack", function(
		self,
		attacking_unit,
		hit_world_position,
		block_broken,
		weapon_template,
		attack_type,
		block_cost,
		is_perfect_block
	)
		if not self._unit or not is_local_player(self._unit) then
			return
		end
		if block_broken then
			enqueue("guard_broken")
		elseif is_perfect_block then
			enqueue("perfect_block")
		else
			enqueue("block")
		end
	end)
end)

pcall(function()
	mod:hook_safe(
		"AttackReportManager",
		"add_attack_result",
		function(
			self,
			damage_profile,
			attacked_unit,
			attacking_unit,
			attack_direction,
			hit_world_position,
			hit_weakspot,
			damage,
			attack_result,
			attack_type
		)
			local target_is_me = is_local_player(attacked_unit)
			local attacker_is_me = is_local_player(attacking_unit)
			if attack_result == "friendly_fire" and (target_is_me or attacker_is_me) then
				enqueue("friendly_fire")
			end
			if not target_is_me then
				return
			end
			if attack_result == "shield_blocked" then
				enqueue("shield_block", {
					angle = hit_angle(attack_direction),
					damage = damage,
				})
			elseif attack_result == "dodged" then
				enqueue("dodge")
			elseif attack_result == "damaged" or attack_result == "toughness_broken" or attack_result == "knock_down" then
				enqueue("player_hit", {
					angle = hit_angle(attack_direction),
					damage = damage,
					intensity = damage,
				})
			end
		end
	)
end)

local function state_event(class_name, event_name)
	pcall(function()
		mod:hook_safe(class_name, "on_enter", function(self, unit)
			if is_local_player(unit) then
				enqueue(event_name)
			end
		end)
	end)
end

state_event("PlayerCharacterStateKnockedDown", "knocked_down")
state_event("PlayerCharacterStateDead", "death")
state_event("PlayerCharacterStateExploding", "explosion")

pcall(function()
	mod:hook_safe("PlayerCharacterStateDodging", "on_enter", function(self, unit)
		if not is_local_player(unit) then
			return
		end
		local tired = false
		pcall(function()
			local dodge_state = self._dodge_character_state_component
			local weapon_ext = self._weapon_extension
			local buff_ext = self._buff_extension
			if not dodge_state or not weapon_ext or not buff_ext then
				return
			end
			local weapon_dodge_template = weapon_ext:dodge_template()
			local stat_buffs = buff_ext:stat_buffs()
			local extra = math.round(stat_buffs.extra_consecutive_dodges or 0)
			local start_at = (weapon_dodge_template and weapon_dodge_template.diminishing_return_start or 2) + extra
			tired = dodge_state.consecutive_dodges > start_at
		end)
		enqueue(tired and "tired_dodge" or "dodge")
	end)
end)

pcall(function()
	mod:hook_safe("BossExtension", "extensions_ready", function(self)
		local breed = self._breed
		if breed and breed.tags and breed.tags.monster then
			enqueue("boss_spawn")
		end
	end)
end)

pcall(function()
	mod:hook_safe("PlayerUnitAbilityExtension", "start_action", function(self, ability_type)
		local unit = self._unit
		if unit and is_local_player(unit) then
			local name = tostring(ability_type or "")
			if name:find("grenade") then
				enqueue("grenade")
			else
				enqueue("ability", { weapon = name })
			end
		end
	end)
end)
