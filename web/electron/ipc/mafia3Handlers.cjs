/**
 * IPC handlers for the Mafia III ScriptHook log integration.
 * Install Mod copies our Lua only. ASI loader and ScriptHook stay user-installed.
 */

const { ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const { getDaemonBridge } = require("../daemonBridge.cjs");
const { mafia3Storage } = require("../mafia3Storage.cjs");

const IS_PACKAGED = !process.env.VITE_DEV_SERVER_URL;
const LUA_REL = path.join("lua", "tschaptics", "main.lua");
const SCRIPT_HOOK_URL = "https://www.nexusmods.com/mafia3/mods/260";
const ASI_LOADER_URL = "https://github.com/ThirteenAG/Ultimate-ASI-Loader/releases";

function repoRoot() {
  return path.resolve(__dirname, "..", "..", "..");
}

function bundledLuaPath() {
  if (IS_PACKAGED && process.resourcesPath) {
    const packaged = path.join(process.resourcesPath, "mods", "mafia3", LUA_REL);
    if (fs.existsSync(packaged)) return packaged;
  }
  const dev = path.join(repoRoot(), "mods", "mafia3", LUA_REL);
  return fs.existsSync(dev) ? dev : null;
}

function fileHasMarker(filePath) {
  try {
    return fs.readFileSync(filePath, "utf8").includes("[TSCHaptics]");
  } catch {
    return false;
  }
}

function inspectGameDir(gameDir) {
  const sourceAvailable = Boolean(bundledLuaPath());
  if (!gameDir) {
    return {
      installed: false,
      gameFound: false,
      asiLoader: false,
      scriptHook: false,
      luaInstalled: false,
      legacyProbe: false,
      sourceAvailable,
      missing: ["Browse to the Mafia III folder"],
      gameDir: null,
    };
  }

  const exe = path.join(gameDir, "mafia3definitiveedition.exe");
  const winmm = path.join(gameDir, "winmm.dll");
  const asi = path.join(gameDir, "scripts", "Mafia3ScriptHook.asi");
  const lua = path.join(gameDir, "ScriptHook", "lua", "tschaptics", "main.lua");
  const legacy = path.join(gameDir, "ScriptHook", "lua", "tschaptics-probe", "main.lua");

  const gameFound = fs.existsSync(exe);
  const asiLoader = fs.existsSync(winmm);
  const scriptHook = fs.existsSync(asi);
  const luaInstalled = fileHasMarker(lua);
  const legacyProbe = fileHasMarker(legacy);

  const missing = [];
  if (!gameFound) missing.push("mafia3definitiveedition.exe");
  if (!asiLoader) missing.push("winmm.dll (Ultimate ASI Loader)");
  if (!scriptHook) missing.push("scripts/Mafia3ScriptHook.asi");
  if (!luaInstalled) missing.push("ScriptHook/lua/tschaptics/main.lua");

  return {
    installed: luaInstalled,
    gameFound,
    asiLoader,
    scriptHook,
    luaInstalled,
    legacyProbe,
    sourceAvailable,
    missing,
    gameDir,
    scriptHookUrl: SCRIPT_HOOK_URL,
    asiLoaderUrl: ASI_LOADER_URL,
  };
}

function registerMafia3Handlers(getMainWindow) {
  ipcMain.handle("mafia3:getSettings", async () => {
    const settings = mafia3Storage.loadMafia3Settings();
    return { success: true, ...settings, modStatus: inspectGameDir(settings.gameDir) };
  });

  ipcMain.handle("mafia3:setSettings", async (_event, partial) => {
    const settings = mafia3Storage.setMafia3Settings(partial || {});
    return { success: true, ...settings, modStatus: inspectGameDir(settings.gameDir) };
  });

  ipcMain.handle("mafia3:browseGameDir", async () => {
    const mainWindow = getMainWindow();
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Select the Mafia III folder",
      properties: ["openDirectory"],
    });
    if (result.canceled || result.filePaths.length === 0) {
      return { success: false, canceled: true };
    }
    const gameDir = result.filePaths[0];
    const settings = mafia3Storage.setMafia3Settings({ gameDir });
    return { success: true, gameDir, ...settings, modStatus: inspectGameDir(gameDir) };
  });

  ipcMain.handle("mafia3:checkModInstalled", async () => {
    const settings = mafia3Storage.loadMafia3Settings();
    return { success: true, ...inspectGameDir(settings.gameDir) };
  });

  ipcMain.handle("mafia3:installMod", async () => {
    const settings = mafia3Storage.loadMafia3Settings();
    const gameDir = settings.gameDir;
    if (!gameDir) {
      return { success: false, error: "Browse to the Mafia III folder first." };
    }
    const source = bundledLuaPath();
    if (!source) {
      return { success: false, error: "mods/mafia3/lua/tschaptics/main.lua is missing from this build." };
    }
    const destDir = path.join(gameDir, "ScriptHook", "lua", "tschaptics");
    fs.mkdirSync(destDir, { recursive: true });
    const dest = path.join(destDir, "main.lua");
    fs.copyFileSync(source, dest);

    const legacyDir = path.join(gameDir, "ScriptHook", "lua", "tschaptics-probe");
    let removedLegacy = false;
    if (fs.existsSync(legacyDir)) {
      fs.rmSync(legacyDir, { recursive: true, force: true });
      removedLegacy = true;
    }

    const status = inspectGameDir(gameDir);
    const depsMissing = !status.asiLoader || !status.scriptHook;
    return {
      success: true,
      destination: dest,
      removedLegacy,
      warning: depsMissing
        ? "The script is in place. Ultimate ASI Loader (winmm.dll) and ScriptHook 2.0 are still required before the game will run it."
        : removedLegacy
          ? "Moved the script out of the old tschaptics-probe folder. In the ScriptHook console (F1) run reloadall, or continue a save again."
          : "Installed. Continue a save, or run reloadall in the ScriptHook console (F1).",
      ...status,
    };
  });

  ipcMain.handle("mafia3:start", async () => {
    const daemon = getDaemonBridge();
    const settings = mafia3Storage.loadMafia3Settings();
    if (!settings.gameDir) {
      return { success: false, error: "Browse to the Mafia III folder first." };
    }
    const logPath = path.join(settings.gameDir, "ScriptHook", "tsc_mafia3_haptics.log");
    return await daemon.mafia3Start(logPath, settings.enabledEvents, {
      enabled: settings.solenoidRecoil.enabled,
      duration_ms: settings.solenoidRecoil.durationMs,
    });
  });

  ipcMain.handle("mafia3:stop", async () => {
    return await getDaemonBridge().mafia3Stop();
  });

  ipcMain.handle("mafia3:status", async () => {
    return await getDaemonBridge().mafia3Status();
  });
}

module.exports = { registerMafia3Handlers };
