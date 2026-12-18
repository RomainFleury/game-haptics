/**
 * Storage for Star Citizen telemetry integration settings.
 */

const { app } = require("electron");
const fs = require("fs");
const path = require("path");

const SETTINGS_FILE = "starcitizen-settings.json";

/** Defaults: all feedback ON (matches Python DEFAULT_ENABLED_EVENTS). */
const DEFAULT_ENABLED_EVENTS = {
  actor_spawn: true,
  actor_dead: true,
  actor_enter_seat: true,
  actor_leave_seat: true,
  actor_respawn: true,
  actor_downed: true,
  player_damage: true,
  low_health: true,
  low_oxygen: true,
  heartbeat: true,
  radiation: true,
  ship_damage: true,
  shield_damage: true,
  shield_face_hit: true,
  boost: true,
  g_force: true,
  gunfire: true,
  ship_gunfire: true,
  stick_shaker: true,
  quantum_travel: true,
  annunciator_warning: true,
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
    console.error("Error loading Star Citizen settings:", error);
  }
  return {};
}

function saveSettings(settings) {
  try {
    fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), "utf-8");
  } catch (error) {
    console.error("Error saving Star Citizen settings:", error);
  }
}

function getStarCitizenSolenoidRecoil() {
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

function setStarCitizenSolenoidRecoil(solenoidRecoil) {
  const settings = loadSettings();
  const current = getStarCitizenSolenoidRecoil();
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

function getStarCitizenEnabledEvents() {
  const settings = loadSettings();
  return normalizeEnabledEvents(settings.enabledEvents);
}

function setStarCitizenEnabledEvents(enabledEvents) {
  const settings = loadSettings();
  settings.enabledEvents = normalizeEnabledEvents(enabledEvents);
  saveSettings(settings);
  return settings.enabledEvents;
}

function getStarCitizenTelemetryHost() {
  const settings = loadSettings();
  const host = typeof settings.telemetryHost === "string" ? settings.telemetryHost.trim() : "";
  return host || "127.0.0.1";
}

function setStarCitizenTelemetryHost(host) {
  const settings = loadSettings();
  const next = typeof host === "string" && host.trim() ? host.trim() : "127.0.0.1";
  settings.telemetryHost = next;
  saveSettings(settings);
  return next;
}

function getStarCitizenTelemetryPort() {
  const settings = loadSettings();
  const port = settings.telemetryPort;
  if (typeof port === "number" && Number.isFinite(port) && port >= 1024 && port <= 65535) {
    return Math.round(port);
  }
  return 2942;
}

function setStarCitizenTelemetryPort(port) {
  const settings = loadSettings();
  let next = 2942;
  if (typeof port === "number" && Number.isFinite(port)) {
    next = Math.max(1024, Math.min(65535, Math.round(port)));
  }
  settings.telemetryPort = next;
  saveSettings(settings);
  return next;
}

const PASSPHRASE_MAX_LEN = 128;

function validateStarCitizenTelemetryPassphrase(value) {
  if (typeof value !== "string" || !value.trim()) {
    return "Paste the Game Telemetry Passphrase from Star Citizen Options (Comms, FOIP, VR & Head Tracking).";
  }
  const cleaned = value.trim();
  if (cleaned.length > PASSPHRASE_MAX_LEN) {
    return "Game Telemetry Passphrase must be at most 128 characters.";
  }
  for (let i = 0; i < cleaned.length; i += 1) {
    const code = cleaned.charCodeAt(i);
    if (code < 0x20 || code > 0x7e) {
      return "Game Telemetry Passphrase may hold only printable ASCII characters.";
    }
  }
  return null;
}

function normalizeTelemetryPassphrase(value) {
  if (typeof value !== "string") return "";
  const cleaned = value.trim();
  if (!cleaned) return "";
  if (validateStarCitizenTelemetryPassphrase(cleaned)) return "";
  return cleaned;
}

function getStarCitizenTelemetryPassphrase() {
  const settings = loadSettings();
  return normalizeTelemetryPassphrase(settings.telemetryPassphrase);
}

function setStarCitizenTelemetryPassphrase(passphrase) {
  const settings = loadSettings();
  if (typeof passphrase !== "string" || !passphrase.trim()) {
    settings.telemetryPassphrase = "";
    saveSettings(settings);
    return { value: "", error: null };
  }
  const error = validateStarCitizenTelemetryPassphrase(passphrase);
  if (error) {
    return { value: getStarCitizenTelemetryPassphrase(), error };
  }
  const next = passphrase.trim();
  settings.telemetryPassphrase = next;
  saveSettings(settings);
  return { value: next, error: null };
}

module.exports = {
  DEFAULT_ENABLED_EVENTS,
  getStarCitizenSolenoidRecoil,
  setStarCitizenSolenoidRecoil,
  getStarCitizenEnabledEvents,
  setStarCitizenEnabledEvents,
  getStarCitizenTelemetryHost,
  setStarCitizenTelemetryHost,
  getStarCitizenTelemetryPort,
  setStarCitizenTelemetryPort,
  getStarCitizenTelemetryPassphrase,
  setStarCitizenTelemetryPassphrase,
  validateStarCitizenTelemetryPassphrase,
};
