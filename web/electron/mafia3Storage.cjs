/**
 * Mafia III settings: game folder, per-event toggles, solenoid recoil.
 */

const fs = require("fs");
const path = require("path");
const { app } = require("electron");

const SETTINGS_FILE = "mafia3-settings.json";

const DEFAULT_ENABLED_EVENTS = {
  gun_fire: true,
  reload: true,
  grenade: true,
  medkit: true,
  death: true,
  critical: true,
  armor_hit: true,
  crash: true,
};

function getSettingsPath() {
  return path.join(app.getPath("userData"), SETTINGS_FILE);
}

function normalizeEnabledEvents(raw) {
  const merged = { ...DEFAULT_ENABLED_EVENTS };
  if (raw && typeof raw === "object") {
    for (const [key, value] of Object.entries(raw)) {
      if (typeof key === "string") merged[key] = Boolean(value);
    }
  }
  return merged;
}

function loadMafia3Settings() {
  try {
    const raw = JSON.parse(fs.readFileSync(getSettingsPath(), "utf8"));
    const solenoid = raw.solenoidRecoil && typeof raw.solenoidRecoil === "object" ? raw.solenoidRecoil : {};
    return {
      gameDir: typeof raw.gameDir === "string" ? raw.gameDir : null,
      enabledEvents: normalizeEnabledEvents(raw.enabledEvents),
      solenoidRecoil: {
        enabled: solenoid.enabled !== undefined ? Boolean(solenoid.enabled) : true,
        durationMs:
          typeof solenoid.durationMs === "number" && Number.isFinite(solenoid.durationMs)
            ? Math.max(25, Math.min(120, Math.round(solenoid.durationMs)))
            : 40,
      },
    };
  } catch {
    return {
      gameDir: null,
      enabledEvents: { ...DEFAULT_ENABLED_EVENTS },
      solenoidRecoil: { enabled: true, durationMs: 40 },
    };
  }
}

function saveMafia3Settings(settings) {
  fs.mkdirSync(path.dirname(getSettingsPath()), { recursive: true });
  fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2));
  return settings;
}

function setMafia3Settings(partial) {
  const settings = loadMafia3Settings();
  if (partial && typeof partial === "object") {
    if ("gameDir" in partial) settings.gameDir = partial.gameDir || null;
    if ("enabledEvents" in partial) settings.enabledEvents = normalizeEnabledEvents(partial.enabledEvents);
    if (partial.solenoidRecoil && typeof partial.solenoidRecoil === "object") {
      settings.solenoidRecoil = {
        enabled:
          partial.solenoidRecoil.enabled !== undefined
            ? Boolean(partial.solenoidRecoil.enabled)
            : settings.solenoidRecoil.enabled,
        durationMs:
          typeof partial.solenoidRecoil.durationMs === "number"
            ? Math.max(25, Math.min(120, Math.round(partial.solenoidRecoil.durationMs)))
            : settings.solenoidRecoil.durationMs,
      };
    }
  }
  return saveMafia3Settings(settings);
}

const mafia3Storage = {
  DEFAULT_ENABLED_EVENTS,
  loadMafia3Settings,
  setMafia3Settings,
};

module.exports = { mafia3Storage };
