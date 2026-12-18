/**
 * Storage for Unreal Tournament 2004 integration settings.
 */

const { app } = require("electron");
const fs = require("fs");
const path = require("path");

const SETTINGS_FILE = "ut2004-settings.json";

const DEFAULT_ENABLED_EVENTS = {
  gun_fire: true,
  player_hit: true,
  death: true,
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
    console.error("Error loading UT2004 settings:", error);
  }
  return {};
}

function saveSettings(settings) {
  try {
    fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), "utf-8");
  } catch (error) {
    console.error("Error saving UT2004 settings:", error);
  }
}

function getUt2004SolenoidRecoil() {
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

function getUt2004EnabledEvents() {
  const settings = loadSettings();
  return normalizeEnabledEvents(settings.enabledEvents);
}

function setUt2004EnabledEvents(enabledEvents) {
  const settings = loadSettings();
  settings.enabledEvents = normalizeEnabledEvents(enabledEvents);
  saveSettings(settings);
  return settings.enabledEvents;
}

function getUt2004GameDir() {
  const settings = loadSettings();
  return settings.gameDir || null;
}

function setUt2004GameDir(gameDir) {
  const settings = loadSettings();
  settings.gameDir = gameDir;
  saveSettings(settings);
}

function setUt2004SolenoidRecoil(solenoidRecoil) {
  const settings = loadSettings();
  const current = getUt2004SolenoidRecoil();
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
  getUt2004GameDir,
  setUt2004GameDir,
  getUt2004SolenoidRecoil,
  setUt2004SolenoidRecoil,
  getUt2004EnabledEvents,
  setUt2004EnabledEvents,
};
