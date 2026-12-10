-- TSC Haptics probe for Mafia III Definitive Edition.
-- Loaded by ScriptHook 2.0 from ScriptHook/lua/tschaptics-probe/main.lua.
-- Logs each state change to the ScriptHook console and, when the game Lua
-- allows it, to ScriptHook/tsc_mafia3_probe.log.

local LOG_NAME = "tsc_mafia3_probe.log"
local LOG_PATH = "ScriptHook/" .. LOG_NAME

local tick = 0
local saw_player = false
local no_player_ticks = 0
local last_key = nil
local last_speed_bucket = nil
local reported_fail = {}
local io_mode = nil

local function flatten(v)
    local t = type(v)
    if t == "nil" then
        return "nil"
    end
    if t == "boolean" then
        return v and "true" or "false"
    end
    if t == "number" then
        if v == math.floor(v) then
            return string.format("%d", v)
        end
        return string.format("%.2f", v)
    end
    if t == "string" then
        return v
    end
    if t == "table" then
        local parts = {}
        local n = 0
        for k, val in pairs(v) do
            n = n + 1
            if n > 8 then
                break
            end
            parts[#parts + 1] = tostring(k) .. "=" .. flatten(val)
        end
        return "{" .. table.concat(parts, ",") .. "}"
    end
    local ok, s = pcall(tostring, v)
    if ok then
        return s
    end
    return t
end

local function emit(msg)
    pcall(function()
        print("[TSC] " .. msg)
    end)
    if io_mode == "io" then
        local f = io.open(LOG_PATH, "a")
        if f then
            f:write(msg .. "\n")
            f:close()
        end
    elseif io_mode == "printToLog" then
        printToLog(LOG_NAME, msg)
    end
end

local function init_log()
    if io and io.open then
        local f = io.open(LOG_PATH, "a")
        if f then
            f:close()
            io_mode = "io"
            emit("log=io path=" .. LOG_PATH)
            return
        end
        emit("log=io-open-failed path=" .. LOG_PATH)
    else
        emit("log=no-io")
    end
    if type(printToLog) == "function" then
        io_mode = "printToLog"
        emit("log=printToLog file=" .. LOG_NAME)
        return
    end
    io_mode = "print"
    emit("log=print-only")
end

local function call(obj, method, arg)
    local ok, res = pcall(function()
        local fn = obj[method]
        if arg == nil then
            return fn(obj)
        end
        return fn(obj, arg)
    end)
    if not ok then
        return nil, tostring(res)
    end
    return res, nil
end

local function read_field(label, obj, method, arg)
    local value, err = call(obj, method, arg)
    if err ~= nil then
        if not reported_fail[label] then
            reported_fail[label] = true
            emit("fail " .. label .. " " .. err)
        end
        return nil
    end
    if reported_fail[label] then
        reported_fail[label] = nil
        emit("ok " .. label)
    end
    return value
end

local dumped_globals = false

local function dump_globals()
    if dumped_globals then
        return
    end
    dumped_globals = true
    emit("type(game)=" .. type(game) .. " type(getp)=" .. type(getp) .. " type(_G)=" .. type(_G))
    if type(_G) == "table" then
        local names = {}
        for k, v in pairs(_G) do
            local s = tostring(k)
            local low = string.lower(s)
            if low == "game" or low == "getp" or low == "enums" or low == "ui" or string.find(low, "player", 1, true) then
                names[#names + 1] = s .. ":" .. type(v)
            end
        end
        table.sort(names)
        emit("globals " .. table.concat(names, " "))
    end
end

local function player_or_nil()
    dump_globals()
    if type(getp) == "function" then
        local ok, player = pcall(getp)
        if ok and player ~= nil then
            return player, nil
        end
    end
    local ok, player = pcall(function()
        return game.game:GetActivePlayer()
    end)
    if not ok then
        return nil, "GetActivePlayer " .. tostring(player)
    end
    if player == nil then
        return nil, "nil"
    end
    return player, nil
end

local function snapshot(player)
    local selected = read_field("InventoryGetSelected", player, "InventoryGetSelected")
    -- Same call the ScriptHook trainer uses to notice a shot.
    local clip = read_field("clip", player, "DbgTesting_HelperFire_GetAmmoCountInEquipedWeapon")
    local ammo = read_field("InventoryGetAmmo", player, "InventoryGetAmmo")
    if ammo == nil and selected ~= nil and not reported_fail["InventoryGetAmmo(selected)"] then
        local with_arg, err = call(player, "InventoryGetAmmo", selected)
        if err ~= nil then
            reported_fail["InventoryGetAmmo(selected)"] = true
            emit("fail InventoryGetAmmo(selected) " .. err)
        else
            ammo = with_arg
        end
    end

    local fields = {
        weapon = selected,
        clip = clip,
        ammo = ammo,
        mag = read_field("GetWeaponMagazineSize", player, "GetWeaponMagazineSize"),
        reloading = read_field("IsReloading", player, "IsReloading"),
        firearm = read_field("HaveFireWeaponInHand", player, "HaveFireWeaponInHand"),
        empty_hand = read_field("HaveEmptyHand", player, "HaveEmptyHand"),
        armor = read_field("GetArmor", player, "GetArmor"),
        max_armor = read_field("GetMaxArmor", player, "GetMaxArmor"),
        critical = read_field("IsHealthInCriticalState", player, "IsHealthInCriticalState"),
        dead = read_field("IsDeath", player, "IsDeath"),
        grenades = read_field("InventoryGetGrenadeCount", player, "InventoryGetGrenadeCount"),
        medkits = read_field("InventoryGetMedkitCount", player, "InventoryGetMedkitCount"),
        weapon_name = read_field("GetWeaponName", player, "GetWeaponName"),
        weapon_id = read_field("GetWeaponID", player, "GetWeaponID"),
    }

    local speed, motor, body = nil, nil, nil
    local veh, veh_err = call(player, "GetOwner")
    if veh_err ~= nil then
        if not reported_fail["GetOwner"] then
            reported_fail["GetOwner"] = true
            emit("fail GetOwner " .. veh_err)
        end
    elseif veh ~= nil then
        speed = read_field("GetSpeedFloat", veh, "GetSpeedFloat")
        if speed == nil then
            speed = read_field("GetSpeed", veh, "GetSpeed")
        end
        motor = read_field("GetMotorDamage", veh, "GetMotorDamage")
        body = read_field("GetDamage", veh, "GetDamage")
        fields.in_vehicle = true
    else
        fields.in_vehicle = false
    end
    fields.speed = speed
    fields.motor = motor
    fields.body = body
    return fields
end

local function key_of(s)
    return table.concat({
        "weapon=" .. flatten(s.weapon),
        "clip=" .. flatten(s.clip),
        "ammo=" .. flatten(s.ammo),
        "mag=" .. flatten(s.mag),
        "reloading=" .. flatten(s.reloading),
        "firearm=" .. flatten(s.firearm),
        "empty_hand=" .. flatten(s.empty_hand),
        "armor=" .. flatten(s.armor),
        "max_armor=" .. flatten(s.max_armor),
        "critical=" .. flatten(s.critical),
        "dead=" .. flatten(s.dead),
        "grenades=" .. flatten(s.grenades),
        "medkits=" .. flatten(s.medkits),
        "weapon_name=" .. flatten(s.weapon_name),
        "weapon_id=" .. flatten(s.weapon_id),
        "in_vehicle=" .. flatten(s.in_vehicle),
        "motor=" .. flatten(s.motor),
        "body=" .. flatten(s.body),
    }, " ")
end

local function note_speed(speed)
    if type(speed) ~= "number" then
        if last_speed_bucket ~= nil then
            last_speed_bucket = nil
            emit("speed=nil")
        end
        return
    end
    local bucket = math.floor(speed / 5) * 5
    if bucket ~= last_speed_bucket then
        last_speed_bucket = bucket
        emit(string.format("speed=%.2f bucket=%d", speed, bucket))
    end
end

function OnLoad()
    init_log()
    emit("probe OnLoad")
end

function OnReload()
    reported_fail = {}
    last_key = nil
    last_speed_bucket = nil
    saw_player = false
    dumped_globals = false
    emit("probe OnReload")
end

function OnTick()
    tick = tick + 1
    if tick % 15 ~= 0 then
        return
    end

    local player, err = player_or_nil()
    if player == nil then
        no_player_ticks = no_player_ticks + 1
        if no_player_ticks == 1 or no_player_ticks % 40 == 0 then
            emit("no_player " .. tostring(err))
        end
        saw_player = false
        last_key = nil
        return
    end
    no_player_ticks = 0

    local s = snapshot(player)
    local key = key_of(s)
    if key ~= last_key then
        last_key = key
        if not saw_player then
            saw_player = true
            emit("player_seen")
        end
        emit(key)
    end
    note_speed(s.speed)
end
