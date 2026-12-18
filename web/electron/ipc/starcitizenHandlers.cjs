/**
 * IPC handlers for Star Citizen local telemetry integration.
 */

const { ipcMain, dialog } = require("electron");
const fs = require("fs");
const path = require("path");
const { getDaemonBridge } = require("../daemonBridge.cjs");
const starcitizenStorage = require("../starcitizenStorage.cjs");

const TELEMETRY_KEY = "server.game.telemetry.enabled";
const TELEMETRY_LINE = "server.game.telemetry.enabled = 1";

/**
 * Resolve a user-selected Star Citizen folder (LIVE/PTU/StarCitizen) or user.cfg
 * file path into the concrete user.cfg file path.
 */
function resolveUserCfgPath(inputPath) {
  if (!inputPath || typeof inputPath !== "string") return null;
  const trimmed = inputPath.trim();
  if (!trimmed) return null;

  try {
    if (fs.existsSync(trimmed)) {
      const stat = fs.statSync(trimmed);
      if (stat.isFile()) {
        return trimmed;
      }
      if (stat.isDirectory()) {
        const directCfg = path.join(trimmed, "user.cfg");
        if (fs.existsSync(directCfg)) {
          return directCfg;
        }
        // If user selected parent "...\StarCitizen", check LIVE subfolder
        const liveDir = path.join(trimmed, "LIVE");
        if (fs.existsSync(liveDir) && fs.statSync(liveDir).isDirectory()) {
          return path.join(liveDir, "user.cfg");
        }
        return directCfg;
      }
    }
  } catch (error) {
    console.error("Error resolving Star Citizen user.cfg path:", error);
  }

  if (trimmed.toLowerCase().endsWith(".cfg")) {
    return trimmed;
  }
  return path.join(trimmed, "user.cfg");
}

function stripInlineComment(line) {
  return line.replace(/(?:--|#|;|\/\/).*$/, "").trim();
}

function inspectUserCfg(targetPath) {
  const userCfgPath = resolveUserCfgPath(targetPath);
  if (!userCfgPath) {
    return {
      success: true,
      selectedPath: null,
      userCfgPath: null,
      fileExists: false,
      telemetryEnabled: false,
      hasKey: false,
      currentValue: null,
    };
  }

  if (!fs.existsSync(userCfgPath)) {
    return {
      success: true,
      selectedPath: targetPath,
      userCfgPath,
      fileExists: false,
      telemetryEnabled: false,
      hasKey: false,
      currentValue: null,
    };
  }

  const content = fs.readFileSync(userCfgPath, "utf-8");
  const lines = content.split(/\r?\n/);
  let hasKey = false;
  let currentValue = null;

  for (const rawLine of lines) {
    const clean = stripInlineComment(rawLine);
    if (!clean) continue;
    const match = clean.match(/^server\.game\.telemetry\.enabled\s*=\s*(.+)$/i);
    if (match) {
      hasKey = true;
      currentValue = match[1].trim();
    }
  }

  const normalized = (currentValue || "").toLowerCase();
  const telemetryEnabled = normalized === "1" || normalized === "true";

  return {
    success: true,
    selectedPath: targetPath,
    userCfgPath,
    fileExists: true,
    telemetryEnabled,
    hasKey,
    currentValue,
  };
}

function patchUserCfgFile(targetPath) {
  const userCfgPath = resolveUserCfgPath(targetPath);
  if (!userCfgPath) {
    return {
      success: false,
      error: "Select a Star Citizen folder or user.cfg file first.",
    };
  }

  const parentDir = path.dirname(userCfgPath);
  if (!fs.existsSync(parentDir)) {
    return {
      success: false,
      error: `Folder does not exist: ${parentDir}`,
    };
  }

  const existed = fs.existsSync(userCfgPath);
  if (!existed) {
    fs.writeFileSync(userCfgPath, `${TELEMETRY_LINE}\r\n`, "utf-8");
    return {
      ...inspectUserCfg(targetPath),
      patched: true,
      created: true,
    };
  }

  const content = fs.readFileSync(userCfgPath, "utf-8");
  const eol = content.includes("\r\n") ? "\r\n" : "\n";
  const lines = content.split(/\r?\n/);
  let replaced = false;

  const updatedLines = lines.map((rawLine) => {
    const clean = stripInlineComment(rawLine);
    if (!clean) return rawLine;
    if (/^server\.game\.telemetry\.enabled\s*=/i.test(clean)) {
      replaced = true;
      return TELEMETRY_LINE;
    }
    return rawLine;
  });

  if (!replaced) {
    // Avoid double trailing blank lines if file already ends with newline
    if (updatedLines.length > 0 && updatedLines[updatedLines.length - 1] === "") {
      updatedLines.splice(updatedLines.length - 1, 0, TELEMETRY_LINE);
    } else {
      updatedLines.push(TELEMETRY_LINE);
    }
  }

  let nextContent = updatedLines.join(eol);
  if (!nextContent.endsWith(eol)) {
    nextContent += eol;
  }
  fs.writeFileSync(userCfgPath, nextContent, "utf-8");

  return {
    ...inspectUserCfg(targetPath),
    patched: true,
    created: false,
  };
}

function registerStarCitizenHandlers(getMainWindow) {
  ipcMain.handle("starcitizen:start", async () => {
    const daemon = getDaemonBridge();
    const solenoid = starcitizenStorage.getStarCitizenSolenoidRecoil();
    const enabledEvents = starcitizenStorage.getStarCitizenEnabledEvents();
    return await daemon.starcitizenStart({
      telemetry_host: starcitizenStorage.getStarCitizenTelemetryHost(),
      telemetry_port: starcitizenStorage.getStarCitizenTelemetryPort(),
      telemetry_passphrase: starcitizenStorage.getStarCitizenTelemetryPassphrase(),
      enabled: solenoid.enabled,
      duration_ms: solenoid.durationMs,
      enabled_events: enabledEvents,
    });
  });

  ipcMain.handle("starcitizen:stop", async () => {
    return await getDaemonBridge().starcitizenStop();
  });

  ipcMain.handle("starcitizen:status", async () => {
    return await getDaemonBridge().starcitizenStatus();
  });

  ipcMain.handle("starcitizen:getSettings", async () => {
    try {
      return {
        success: true,
        telemetryHost: starcitizenStorage.getStarCitizenTelemetryHost(),
        telemetryPort: starcitizenStorage.getStarCitizenTelemetryPort(),
        telemetryPassphrase: starcitizenStorage.getStarCitizenTelemetryPassphrase(),
        solenoidRecoil: starcitizenStorage.getStarCitizenSolenoidRecoil(),
        enabledEvents: starcitizenStorage.getStarCitizenEnabledEvents(),
      };
    } catch (error) {
      console.error("Error in starcitizen:getSettings:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("starcitizen:setSolenoidRecoil", async (_, solenoidRecoil) => {
    try {
      const saved = starcitizenStorage.setStarCitizenSolenoidRecoil(solenoidRecoil || {});
      return { success: true, solenoidRecoil: saved };
    } catch (error) {
      console.error("Error in starcitizen:setSolenoidRecoil:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("starcitizen:setEnabledEvents", async (_, enabledEvents) => {
    try {
      const saved = starcitizenStorage.setStarCitizenEnabledEvents(enabledEvents || {});
      return { success: true, enabledEvents: saved };
    } catch (error) {
      console.error("Error in starcitizen:setEnabledEvents:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("starcitizen:setTelemetryEndpoint", async (_, payload) => {
    try {
      const host =
        payload && typeof payload.host === "string"
          ? starcitizenStorage.setStarCitizenTelemetryHost(payload.host)
          : starcitizenStorage.getStarCitizenTelemetryHost();
      const port =
        payload && typeof payload.port === "number"
          ? starcitizenStorage.setStarCitizenTelemetryPort(payload.port)
          : starcitizenStorage.getStarCitizenTelemetryPort();
      return { success: true, telemetryHost: host, telemetryPort: port };
    } catch (error) {
      console.error("Error in starcitizen:setTelemetryEndpoint:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("starcitizen:setTelemetryPassphrase", async (_, passphrase) => {
    try {
      const saved = starcitizenStorage.setStarCitizenTelemetryPassphrase(passphrase);
      return { success: true, telemetryPassphrase: saved, hasPassphrase: Boolean(saved) };
    } catch (error) {
      console.error("Error in starcitizen:setTelemetryPassphrase:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("starcitizen:browseGameFolder", async () => {
    try {
      const win = typeof getMainWindow === "function" ? getMainWindow() : null;
      const result = await dialog.showOpenDialog(win || undefined, {
        title: "Select Star Citizen Folder (LIVE / PTU)",
        properties: ["openDirectory"],
      });
      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        return { success: true, canceled: true };
      }
      const selected = result.filePaths[0];
      starcitizenStorage.setStarCitizenUserCfgTarget(selected);
      return { canceled: false, ...inspectUserCfg(selected) };
    } catch (error) {
      console.error("Error in starcitizen:browseGameFolder:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("starcitizen:browseUserCfg", async () => {
    try {
      const win = typeof getMainWindow === "function" ? getMainWindow() : null;
      const result = await dialog.showOpenDialog(win || undefined, {
        title: "Select Star Citizen user.cfg",
        properties: ["openFile"],
        filters: [
          { name: "Config Files", extensions: ["cfg"] },
          { name: "All Files", extensions: ["*"] },
        ],
      });
      if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
        return { success: true, canceled: true };
      }
      const selected = result.filePaths[0];
      starcitizenStorage.setStarCitizenUserCfgTarget(selected);
      return { canceled: false, ...inspectUserCfg(selected) };
    } catch (error) {
      console.error("Error in starcitizen:browseUserCfg:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("starcitizen:checkUserCfg", async (_, targetPath) => {
    try {
      const target =
        typeof targetPath === "string" && targetPath.trim()
          ? starcitizenStorage.setStarCitizenUserCfgTarget(targetPath)
          : starcitizenStorage.getStarCitizenUserCfgTarget();
      return inspectUserCfg(target);
    } catch (error) {
      console.error("Error in starcitizen:checkUserCfg:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("starcitizen:patchUserCfg", async (_, targetPath) => {
    try {
      const target =
        typeof targetPath === "string" && targetPath.trim()
          ? starcitizenStorage.setStarCitizenUserCfgTarget(targetPath)
          : starcitizenStorage.getStarCitizenUserCfgTarget();
      return patchUserCfgFile(target);
    } catch (error) {
      console.error("Error in starcitizen:patchUserCfg:", error);
      return { success: false, error: error.message };
    }
  });
}

module.exports = { registerStarCitizenHandlers };
