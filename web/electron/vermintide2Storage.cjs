/**
 * Storage for Warhammer: Vermintide 2 integration settings.
 */

const { app } = require("electron");
const fs = require("fs");
const path = require("path");

const SETTINGS_FILE = "vermintide2-settings.json";

/** Core combat on. Extra feedback, including blocks, starts off. */
const DEFAULT_ENABLED_EVENTS = {
  handgun_fire: true,
  shotgun_fire: true,
  crossbow_fire: true,
  bow_fire: true,
  staff_fire: true,
  beam_fire: true,
  flamer_fire: true,
  melee_hit: true,
  player_hit: true,
  knocked_down: true,
  death: true,
  disabler: true,
  block: false,
  perfect_block: false,
  guard_broken: false,
  push: false,
  reload: false,
  weapon_swap: false,
  heal: false,
  overcharge: false,
  low_health: false,
  ability: false,
  boss_spawn: false,
  revive: false,
  dodge: false,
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
    console.error("Error loading Vermintide 2 settings:", error);
  }
  return {};
}

function saveSettings(settings) {
  try {
    fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), "utf-8");
  } catch (error) {
    console.error("Error saving Vermintide 2 settings:", error);
  }
}

function getVermintide2SolenoidRecoil() {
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

function getVermintide2EnabledEvents() {
  const settings = loadSettings();
  return normalizeEnabledEvents(settings.enabledEvents);
}

function setVermintide2EnabledEvents(enabledEvents) {
  const settings = loadSettings();
  settings.enabledEvents = normalizeEnabledEvents(enabledEvents);
  saveSettings(settings);
  return settings.enabledEvents;
}

function getVermintide2GameDir() {
  const settings = loadSettings();
  return settings.gameDir || null;
}

function setVermintide2GameDir(gameDir) {
  const settings = loadSettings();
  settings.gameDir = gameDir;
  saveSettings(settings);
}

function setVermintide2SolenoidRecoil(solenoidRecoil) {
  const settings = loadSettings();
  const current = getVermintide2SolenoidRecoil();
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
  getVermintide2GameDir,
  setVermintide2GameDir,
  getVermintide2SolenoidRecoil,
  setVermintide2SolenoidRecoil,
  getVermintide2EnabledEvents,
  setVermintide2EnabledEvents,
};
