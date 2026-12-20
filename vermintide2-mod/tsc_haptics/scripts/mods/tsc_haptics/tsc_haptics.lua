-- TSC Haptics client for Warhammer: Vermintide 2.
-- Observes local combat only and forwards newline JSON to 127.0.0.1:5050.
-- The daemon decides which events drive the vest.

local MOD_VERSION = "0.1.0"
local mod = get_mod("tsc_haptics")

local HOST = "127.0.0.1"
local PORT = 5050
local RETRY_S = 2.0
local LOW_HEALTH = 0.30
local OVERCHARGE_HIGH = 0.85

local queue = {}
local sock = nil
local connected = false
local next_retry = 0
local winsock = nil
local socket_error_shown = false

local last_health = nil
local was_low_health = false
local last_overcharge = nil
local was_disabled = false
local was_knocked = false

local function clock()
	local tm = Managers.time
	if tm and tm.has_timer and tm:has_timer("main") then
		return tm:time("main")
	end
	if tm and tm.time then
		local ok, value = pcall(tm.time, tm, "game")
		if ok and type(value) == "number" then
			return value
		end
	end
	return 0
end

local function local_player()
	if not Managers.player then
		return nil
	end
	if Managers.player.local_player then
		return Managers.player:local_player()
	end
	return nil
end

local function local_player_unit()
	local player = local_player()
	return player and player.player_unit
end

local function is_local_player(unit)
	local player = local_player()
	return player and unit and unit == player.player_unit
end

local function is_local_action(action)
	local unit = action and action.owner_unit
	if not unit then
		return false
	end
	local ok, owner = pcall(function()
		return Managers.player:owner(unit)
	end)
	return ok and owner and owner.local_player and not owner.bot_player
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
		"\"cmd\":\"vermintide2_event\"",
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

local function load_ffi()
	if Mods and Mods.lua and Mods.lua.ffi then
		return Mods.lua.ffi
	end
	local ok, ffi = pcall(require, "ffi")
	if ok then
		return ffi
	end
	return nil
end

local function ensure_winsock()
	if winsock then
		return true
	end
	local ffi = load_ffi()
	if not ffi then
		return false
	end
	local ok_cdef = pcall(ffi.typeof, "TSCHapticsVermintide2CDEF")
	if not ok_cdef then
		ffi.cdef([[
			typedef struct { int unused; } TSCHapticsVermintide2CDEF;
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
	queue[#queue + 1] = encode_event("hello", { weapon = MOD_VERSION })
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

local function overcharge_fraction()
	local unit = local_player_unit()
	if not unit then
		return nil
	end
	local ok, frac = pcall(function()
		local ext = ScriptUnit.has_extension(unit, "overcharge_system")
		if not ext then
			return nil
		end
		if ext.get_overcharge_percentage then
			return ext:get_overcharge_percentage()
		end
		if ext.current_overcharge and ext.max_value then
			return ext:current_overcharge() / math.max(ext.max_value, 1)
		end
		return nil
	end)
	if ok then
		return frac
	end
	return nil
end

local function status_extension()
	local unit = local_player_unit()
	if not unit then
		return nil
	end
	local ok, ext = pcall(function()
		return ScriptUnit.has_extension(unit, "status_system")
	end)
	if ok then
		return ext
	end
	return nil
end

local function is_disabled()
	local ext = status_extension()
	if not ext then
		return false
	end
	local ok, disabled = pcall(function()
		if ext.is_pounced_down and ext:is_pounced_down() then
			return true
		end
		if ext.is_grabbed_by_pack_master and ext:is_grabbed_by_pack_master() then
			return true
		end
		if ext.is_grabbed_by_corruptor and ext:is_grabbed_by_corruptor() then
			return true
		end
		if ext.is_hanging_from_hook and ext:is_hanging_from_hook() then
			return true
		end
		return false
	end)
	return ok and disabled or false
end

local function is_knocked()
	local ext = status_extension()
	if not ext or not ext.is_knocked_down then
		return false
	end
	local ok, knocked = pcall(function()
		return ext:is_knocked_down()
	end)
	return ok and knocked or false
end

local function is_dead()
	local ext = status_extension()
	if not ext or not ext.is_dead then
		return false
	end
	local ok, dead = pcall(function()
		return ext:is_dead()
	end)
	return ok and dead or false
end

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

	local overcharge = overcharge_fraction()
	if overcharge then
		if (not last_overcharge or last_overcharge < OVERCHARGE_HIGH) and overcharge >= OVERCHARGE_HIGH then
			enqueue("overcharge", { intensity = overcharge })
		end
		last_overcharge = overcharge
	else
		last_overcharge = nil
	end

	local disabled = is_disabled()
	if disabled and not was_disabled then
		enqueue("disabler_start")
	elseif not disabled and was_disabled then
		enqueue("disabler_stop")
	end
	was_disabled = disabled

	local knocked = is_knocked()
	if was_knocked and not knocked and not is_dead() then
		enqueue("revive")
	end
	was_knocked = knocked
end

local function hook_fire(class_name, event_name)
	pcall(function()
		mod:hook_safe(class_name, "client_owner_post_update", function(self)
			if not is_local_action(self) then
				return
			end
			if self.state == "shot" or self.state == "shooting" then
				if not self._tsc_shot then
					self._tsc_shot = true
					enqueue(event_name, { weapon = self.item_name })
				end
			else
				self._tsc_shot = false
			end
		end)
	end)
end

local function hook_start(class_name, event_name)
	pcall(function()
		mod:hook_safe(class_name, "client_owner_start_action", function(self)
			if is_local_action(self) then
				enqueue(event_name, { weapon = self.item_name })
			end
		end)
	end)
end

hook_fire("ActionHandgun", "handgun_fire")
hook_fire("ActionBountyHunterHandgun", "handgun_fire")
hook_fire("ActionMultiShoot", "handgun_fire")
hook_fire("ActionBulletSpray", "handgun_fire")
hook_fire("ActionMinigun", "handgun_fire")
hook_fire("ActionShotgun", "shotgun_fire")
hook_fire("ActionCrossbow", "crossbow_fire")
hook_fire("ActionBow", "bow_fire")
hook_fire("ActionTrueFlightBow", "bow_fire")
hook_fire("ActionBowEnergy", "bow_fire")
hook_fire("ActionStaff", "staff_fire")
hook_fire("ActionGeiser", "staff_fire")
hook_fire("ActionChargedProjectile", "staff_fire")
hook_fire("ActionMagmaProjectile", "staff_fire")
hook_fire("ActionBeam", "beam_fire")
hook_fire("ActionFlamethrower", "flamer_fire")
hook_fire("ActionWarpfireThrower", "flamer_fire")

hook_start("ActionSweep", "melee_hit")
hook_start("ActionReload", "reload")
hook_start("ActionPushStagger", "push")
hook_start("ActionWield", "weapon_swap")
hook_start("ActionCareerAim", "ability")
hook_start("ActionCareerBWScholar", "ability")
hook_start("ActionCareerDRRanger", "ability")
hook_start("ActionCareerWEWaywatcher", "ability")
hook_start("ActionCareerWHBountyHunter", "ability")

pcall(function()
	mod:hook_safe(
		"PlayerUnitHealthExtension",
		"add_damage",
		function(self, attacker_unit, damage_amount, hit_zone_name, damage_type, hit_position, damage_direction)
			if not self.unit or not is_local_player(self.unit) then
				return
			end
			if type(damage_amount) ~= "number" or damage_amount <= 0 then
				return
			end
			if damage_type == "temporary_health_degen" or damage_type == "knockdown_bleed" then
				return
			end
			enqueue("player_hit", {
				angle = hit_angle(damage_direction),
				damage = damage_amount,
				intensity = damage_amount,
			})
		end
	)
end)

pcall(function()
	mod:hook_safe(
		"GenericStatusExtension",
		"blocked_attack",
		function(self, fatigue_type, attacking_unit)
			if not self.unit or not is_local_player(self.unit) then
				return
			end
			local timed = false
			pcall(function()
				timed = self.is_timed_block and self:is_timed_block()
			end)
			if timed then
				enqueue("perfect_block")
			else
				enqueue("block")
			end
		end
	)
end)

pcall(function()
	mod:hook_safe("GenericStatusExtension", "set_block_broken", function(self, block_broken)
		if block_broken and self.unit and is_local_player(self.unit) then
			enqueue("guard_broken")
		end
	end)
end)

pcall(function()
	mod:hook_safe("PlayerUnitHealthExtension", "knock_down", function(self)
		if self.unit and is_local_player(self.unit) then
			enqueue("knocked_down")
		end
	end)
end)

pcall(function()
	mod:hook_safe("PlayerUnitHealthExtension", "die", function(self)
		if self.unit and is_local_player(self.unit) then
			enqueue("death")
		end
	end)
end)

pcall(function()
	mod:hook_safe("BossExtension", "init", function(self)
		enqueue("boss_spawn")
	end)
end)
