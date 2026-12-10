-- TSC Haptics for Mafia III: Definitive Edition.
-- Loaded by ScriptHook 2.0 from ScriptHook/lua/tschaptics/main.lua.
-- Writes one tagged line per haptic event to ScriptHook/tsc_mafia3_haptics.log.
-- The vest daemon tails that file. This script does not open a socket.

local LOG_PATH = "ScriptHook/tsc_mafia3_haptics.log"
local SLOW_EVERY = 12
local MAX_SHOTS = 8
local CRASH_SPEED_DROP = 18
local CRASH_COOLDOWN_TICKS = 45

local tick = 0
local nil_ticks = 0
local io_ready = false
local primed_fire = false
local primed_slow = false
local saw_ready = false
local prev_weapon = nil
local prev_clip = nil
local prev_reloading = false
local prev_armor = nil
local prev_critical = false
local prev_dead = false
local prev_grenades = nil
local prev_medkits = nil
local prev_speed = nil
local prev_motor = nil
local prev_body = nil
local last_crash_tick = -10000

local function emit(line)
    pcall(function()
        print(line)
    end)
    if not io_ready then
        return
    end
    local f = io.open(LOG_PATH, "a")
    if f then
        f:write(line .. "\n")
        f:close()
    end
end

local function emit_event(kind, rest)
    if rest and rest ~= "" then
        emit("[TSCHaptics] " .. kind .. " " .. rest)
    else
        emit("[TSCHaptics] " .. kind)
    end
end

local function init_log()
    io_ready = false
    if io and io.open then
        local f = io.open(LOG_PATH, "a")
        if f then
            f:close()
            io_ready = true
        end
    end
end

local function truthy(v)
    if v == true then
        return true
    end
    if type(v) == "number" then
        return v ~= 0
    end
    return false
end

local function as_int(v)
    if type(v) ~= "number" then
        return nil
    end
    return math.floor(v + 0.0001)
end

local function token(v)
    if v == nil then
        return "nil"
    end
    local s = tostring(v)
    s = string.gsub(s, "%s+", "_")
    s = string.gsub(s, "[^%w_%-%.]", "")
    if s == "" then
        return "nil"
    end
    return s
end

local function call(obj, method)
    local ok, res = pcall(function()
        return obj[method](obj)
    end)
    if not ok then
        return nil
    end
    return res
end

local function reset_baseline()
    primed_fire = false
    primed_slow = false
    saw_ready = false
    prev_weapon = nil
    prev_clip = nil
    prev_reloading = false
    prev_armor = nil
    prev_critical = false
    prev_dead = false
    prev_grenades = nil
    prev_medkits = nil
    prev_speed = nil
    prev_motor = nil
    prev_body = nil
end

local function player_or_nil()
    if type(getp) == "function" then
        local ok, player = pcall(getp)
        if ok and player ~= nil then
            return player
        end
    end
    if type(game) ~= "table" or type(game.game) ~= "table" then
        return nil
    end
    local ok, player = pcall(function()
        return game.game:GetActivePlayer()
    end)
    if ok then
        return player
    end
    return nil
end

local function sample_fire(player)
    local weapon = call(player, "InventoryGetSelected")
    local clip = as_int(call(player, "DbgTesting_HelperFire_GetAmmoCountInEquipedWeapon"))
    local reloading = truthy(call(player, "IsReloading"))
    local firearm = truthy(call(player, "HaveFireWeaponInHand"))

    if not primed_fire then
        primed_fire = true
        prev_weapon = weapon
        prev_clip = clip
        prev_reloading = reloading
        return
    end

    if weapon ~= prev_weapon then
        prev_weapon = weapon
        prev_clip = clip
        prev_reloading = reloading
        return
    end

    if firearm and not reloading and clip ~= nil and prev_clip ~= nil and clip < prev_clip then
        local shots = prev_clip - clip
        if shots > MAX_SHOTS then
            shots = MAX_SHOTS
        end
        if shots >= 1 then
            emit_event(
                "gun_fire",
                "weapon=" .. token(weapon) .. " clip=" .. tostring(clip) .. " shots=" .. tostring(shots)
            )
        end
    end

    if reloading and not prev_reloading then
        emit_event("reload", "weapon=" .. token(weapon))
    elseif firearm and clip ~= nil and prev_clip ~= nil and clip > prev_clip then
        emit_event("reload", "weapon=" .. token(weapon) .. " clip=" .. tostring(clip))
    end

    prev_weapon = weapon
    prev_clip = clip
    prev_reloading = reloading
end

local function note_count_drop(kind, previous, current)
    if previous == nil or current == nil then
        return
    end
    if previous < 0 or current < 0 then
        return
    end
    if current < previous then
        local shots = previous - current
        if shots > MAX_SHOTS then
            shots = MAX_SHOTS
        end
        emit_event(kind, "count=" .. tostring(current) .. " shots=" .. tostring(shots))
    end
end

local function sample_slow(player)
    local armor = call(player, "GetArmor")
    local critical = truthy(call(player, "IsHealthInCriticalState"))
    local dead = truthy(call(player, "IsDeath"))
    local grenades = as_int(call(player, "InventoryGetGrenadeCount"))
    local medkits = as_int(call(player, "InventoryGetMedkitCount"))

    local speed, motor, body = nil, nil, nil
    local veh = call(player, "GetOwner")
    if veh ~= nil then
        speed = call(veh, "GetSpeedFloat")
        if type(speed) ~= "number" then
            speed = call(veh, "GetSpeed")
        end
        motor = call(veh, "GetMotorDamage")
        body = call(veh, "GetDamage")
    end

    if not primed_slow then
        primed_slow = true
        prev_armor = armor
        prev_critical = critical
        prev_dead = dead
        prev_grenades = grenades
        prev_medkits = medkits
        prev_speed = speed
        prev_motor = motor
        prev_body = body
        if not saw_ready then
            saw_ready = true
            emit_event("ready", "weapon=" .. token(prev_weapon))
        end
        return
    end

    if type(armor) == "number" and type(prev_armor) == "number" and armor < prev_armor - 0.5 then
        emit_event("armor_hit", "armor=" .. token(armor))
    end

    if critical and not prev_critical then
        emit_event("critical")
    elseif prev_critical and not critical then
        emit_event("critical_end")
    end

    if dead and not prev_dead then
        emit_event("death")
    end

    note_count_drop("grenade", prev_grenades, grenades)
    note_count_drop("medkit", prev_medkits, medkits)

    if type(speed) == "number" and type(prev_speed) == "number" then
        local dropped = prev_speed - speed
        local body_up = type(body) == "number" and type(prev_body) == "number" and body > prev_body + 0.001
        local motor_up = type(motor) == "number" and type(prev_motor) == "number" and motor > prev_motor + 0.001
        if dropped >= CRASH_SPEED_DROP and (body_up or motor_up) and (tick - last_crash_tick) > CRASH_COOLDOWN_TICKS then
            last_crash_tick = tick
            emit_event(
                "crash",
                "speed=" .. string.format("%.1f", speed) .. " body=" .. token(body) .. " motor=" .. token(motor)
            )
        end
    end

    prev_armor = armor
    prev_critical = critical
    prev_dead = dead
    prev_grenades = grenades
    prev_medkits = medkits
    prev_speed = speed
    prev_motor = motor
    prev_body = body
end

function OnLoad()
    init_log()
    emit_event("loaded")
end

function OnReload()
    reset_baseline()
    nil_ticks = 0
    init_log()
    emit_event("loaded")
end

function OnTick()
    tick = tick + 1
    local player = player_or_nil()
    if player == nil then
        nil_ticks = nil_ticks + 1
        if nil_ticks == 8 then
            reset_baseline()
        end
        return
    end
    nil_ticks = 0
    sample_fire(player)
    if tick % SLOW_EVERY == 0 then
        sample_slow(player)
    end
end
