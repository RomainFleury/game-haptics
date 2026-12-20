/**
 * Storage for Warhammer 40,000: Darktide integration settings.
 */

const { app } = require("electron");
const fs = require("fs");
const path = require("path");

const SETTINGS_FILE = "darktide-settings.json";

/** Core combat on. Extra feedback, including blocks, starts off. */
const DEFAULT_ENABLED_EVENTS = {
  gun_fire: true,
  rifle_fire: true,
  shotgun_fire: true,
  plasma_fire: true,
  flamer_fire: true,
  melee_hit: true,
  player_hit: true,
  toughness_broken: true,
  knocked_down: true,
  death: true,
  disabler: true,
  explosion: true,
  block: false,
  perfect_block: false,
  guard_broken: false,
  push: false,
  reload: false,
  weapon_swap: false,
  heal: false,
  corruption: false,
  low_health: false,
  suppression: false,
  stamina_depleted: false,
  dodge: false,
  tired_dodge: false,
  boss_spawn: false,
  ability: false,
  grenade: false,
  friendly_fire: false,
  peril: false,
  revive: false,
};

function getSettingsPath() {
  return path.join(app.getPath("userData"), SETTINGS_FILE);
}

function normalizeEnabledEvents(raw) {
  const merged = { ...DEFAULT_ENABLED_EVENTS };
  if (raw && typeof raw === "object") {
    for (const [k, v] of Object.entries(raw)) {
      if (typeof k === "string" && Object.prototype.hasOwnProperty.call(merged, k)) {
        merged[k] = Boolean(v);
      }
    }
  }
  return merged;
}

function loadSettings() {
  try {
    const settingsPath = getSettingsPath();
    if (fs.existsSync(settingsPath)) {
      return JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
    }
  } catch (error) {
    console.error("Error loading Darktide settings:", error);
  }
  return {};
}

function saveSettings(settings) {
  try {
    fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), "utf-8");
  } catch (error) {
    console.error("Error saving Darktide settings:", error);
  }
}

function getDarktideSolenoidRecoil() {
  const settings = loadSettings();
  const solenoid =
    settings.solenoidRecoil && typeof settings.solenoidRecoil === "object"
      ? settings.solenoidRecoil
      : {};
  return {
    enabled: solenoid.enabled !== undefined ? Boolean(solenoid.enabled) : true,
    durationMs:
      typeof solenoid.durationMs === "number" && Number.isFinite(solenoid.durationMs)
        ? Math.max(25, Math.min(120, Math.round(solenoid.durationMs)))
        : 40,
  };
}

function getDarktideEnabledEvents() {
  const settings = loadSettings();
  return normalizeEnabledEvents(settings.enabledEvents);
}

function setDarktideEnabledEvents(enabledEvents) {
  const settings = loadSettings();
  settings.enabledEvents = normalizeEnabledEvents(enabledEvents);
  saveSettings(settings);
  return settings.enabledEvents;
}

function getDarktideGameDir() {
  const settings = loadSettings();
  return settings.gameDir || null;
}

function setDarktideGameDir(gameDir) {
  const settings = loadSettings();
  settings.gameDir = gameDir;
  saveSettings(settings);
}

function setDarktideSolenoidRecoil(solenoidRecoil) {
  const settings = loadSettings();
  const current = getDarktideSolenoidRecoil();
  settings.solenoidRecoil = {
    enabled:
      solenoidRecoil && solenoidRecoil.enabled !== undefined
        ? Boolean(solenoidRecoil.enabled)
        : current.enabled,
    durationMs:
      solenoidRecoil && typeof solenoidRecoil.durationMs === "number"
        ? Math.max(25, Math.min(120, Math.round(solenoidRecoil.durationMs)))
        : current.durationMs,
  };
  saveSettings(settings);
  return settings.solenoidRecoil;
}

module.exports = {
  DEFAULT_ENABLED_EVENTS,
  getDarktideGameDir,
  setDarktideGameDir,
  getDarktideSolenoidRecoil,
  setDarktideSolenoidRecoil,
  getDarktideEnabledEvents,
  setDarktideEnabledEvents,
};
