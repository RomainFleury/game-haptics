/**
 * Storage for Call of Juarez: Bound in Blood integration settings.
 */

const { app } = require("electron");
const fs = require("fs");
const path = require("path");

const SETTINGS_FILE = "coj2-settings.json";

function getSettingsPath() {
  return path.join(app.getPath("userData"), SETTINGS_FILE);
}

function loadSettings() {
  try {
    const settingsPath = getSettingsPath();
    if (fs.existsSync(settingsPath)) {
      return JSON.parse(fs.readFileSync(settingsPath, "utf-8"));
    }
  } catch (error) {
    console.error("Error loading CoJ2 settings:", error);
  }
  return {};
}

function saveSettings(settings) {
  try {
    fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), "utf-8");
  } catch (error) {
    console.error("Error saving CoJ2 settings:", error);
  }
}

function getCoj2SolenoidRecoil() {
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

function getCoj2GameDir() {
  const settings = loadSettings();
  return settings.gameDir || null;
}

function setCoj2GameDir(gameDir) {
  const settings = loadSettings();
  settings.gameDir = gameDir;
  saveSettings(settings);
}

function setCoj2SolenoidRecoil(solenoidRecoil) {
  const settings = loadSettings();
  const current = getCoj2SolenoidRecoil();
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

/** Vest cell feedback on gun/bow fire (independent of solenoid recoil). Default on. */
function getCoj2VestGunFire() {
  const settings = loadSettings();
  return settings.vestGunFire !== undefined ? Boolean(settings.vestGunFire) : true;
}

function setCoj2VestGunFire(enabled) {
  const settings = loadSettings();
  settings.vestGunFire = Boolean(enabled);
  saveSettings(settings);
  return settings.vestGunFire;
}

function getCoj2EnabledEvents() {
  return {
    gun_fire: getCoj2VestGunFire(),
    player_hit: true,
    death: true,
  };
}

module.exports = {
  getCoj2GameDir,
  setCoj2GameDir,
  getCoj2SolenoidRecoil,
  setCoj2SolenoidRecoil,
  getCoj2VestGunFire,
  setCoj2VestGunFire,
  getCoj2EnabledEvents,
};
