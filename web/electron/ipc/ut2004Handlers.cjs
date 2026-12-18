/**
 * IPC handlers for Unreal Tournament 2004 (client-only UnrealScript TCP client).
 */

const { ipcMain, dialog, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const { getDaemonBridge } = require("../daemonBridge.cjs");
const ut2004Storage = require("../ut2004Storage.cjs");
const ut2004Install = require("../ut2004Install.cjs");

const IS_PACKAGED = !process.env.VITE_DEV_SERVER_URL;
const STEAM_APP_ID = "13250";
const GAME_FOLDER_NAME = "UT2004";

function repoRoot() {
  return path.resolve(__dirname, "..", "..", "..");
}

function getModSourcePath() {
  if (IS_PACKAGED) {
    const bundledPath = path.join(process.resourcesPath, "mods", "ut2004");
    if (fs.existsSync(bundledPath)) {
      console.log(`[ut2004] Using bundled mod: ${bundledPath}`);
      return bundledPath;
    }
    console.warn(`[ut2004] Bundled mods/ut2004 not found at: ${bundledPath}`);
  }

  const root = repoRoot();
  const candidates = [
    path.join(root, "mods", "ut2004"),
    path.join(root, "ut2004-mod"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(dir)) {
      console.log(`[ut2004] Using mod source: ${dir}`);
      return dir;
    }
  }
  return path.join(root, "mods", "ut2004");
}

function readSteamLibraryFolders() {
  const libraries = [];
  try {
    const { execSync } = require("child_process");
    const out = execSync(
      'reg query "HKCU\\Software\\Valve\\Steam" /v SteamPath',
      { encoding: "utf8", windowsHide: true }
    );
    const match = out.match(/SteamPath\s+REG_SZ\s+(.+)/i);
    if (match?.[1]) {
      libraries.push(match[1].trim().replace(/\//g, "\\"));
    }
  } catch {
    // registry missing
  }

  const defaults = [
    path.join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "Steam"),
    path.join(process.env.ProgramFiles || "C:\\Program Files", "Steam"),
    path.join(process.env.HOME || "", ".steam", "steam"),
    path.join(process.env.HOME || "", ".local", "share", "Steam"),
  ];
  for (const steamRoot of defaults) {
    if (steamRoot && fs.existsSync(steamRoot) && !libraries.includes(steamRoot)) {
      libraries.push(steamRoot);
    }
  }

  const expanded = [...libraries];
  for (const steamRoot of libraries) {
    const vdf = path.join(steamRoot, "steamapps", "libraryfolders.vdf");
    if (!fs.existsSync(vdf)) continue;
    try {
      const text = fs.readFileSync(vdf, "utf8");
      const pathMatches = [...text.matchAll(/"path"\s+"([^"]+)"/gi)];
      for (const m of pathMatches) {
        const lib = m[1].replace(/\\\\/g, "\\");
        if (lib && !expanded.includes(lib)) expanded.push(lib);
      }
    } catch {
      // ignore parse errors
    }
  }
  return expanded;
}

function detectUt2004GameDir() {
  for (const lib of readSteamLibraryFolders()) {
    const candidate = path.join(lib, "steamapps", "common", GAME_FOLDER_NAME);
    if (ut2004Install.gameFolderValid(candidate)) {
      return candidate;
    }
  }
  return null;
}

function ensureGameDir() {
  let gameDir = ut2004Storage.getUt2004GameDir();
  if (gameDir && fs.existsSync(gameDir)) {
    return gameDir;
  }
  const detected = detectUt2004GameDir();
  if (detected) {
    ut2004Storage.setUt2004GameDir(detected);
    console.log(`[ut2004] Auto-detected game dir: ${detected}`);
    return detected;
  }
  return gameDir;
}

async function pickGameDir(getMainWindow) {
  const mainWindow = getMainWindow();
  const current = ensureGameDir();
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Select Unreal Tournament 2004 Directory",
    properties: ["openDirectory"],
    defaultPath: current || undefined,
    message: "Select the UT2004 folder (contains System/UT2004.ini)",
  });
  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true };
  }
  const selectedPath = result.filePaths[0];
  ut2004Storage.setUt2004GameDir(selectedPath);
  return { canceled: false, gameDir: selectedPath };
}

function inspectCurrent() {
  return ut2004Install.inspectGameDir(ensureGameDir(), { sourceRoot: getModSourcePath() });
}

function registerUt2004Handlers(getMainWindow) {
  ipcMain.handle("ut2004:start", async () => {
    const daemon = getDaemonBridge();
    const solenoid = ut2004Storage.getUt2004SolenoidRecoil();
    return await daemon.ut2004Start(
      {
        enabled: solenoid.enabled,
        duration_ms: solenoid.durationMs,
      },
      ut2004Storage.getUt2004EnabledEvents()
    );
  });

  ipcMain.handle("ut2004:stop", async () => {
    const daemon = getDaemonBridge();
    return await daemon.ut2004Stop();
  });

  ipcMain.handle("ut2004:status", async () => {
    const daemon = getDaemonBridge();
    return await daemon.ut2004Status();
  });

  ipcMain.handle("ut2004:getSettings", async () => {
    try {
      const gameDir = ensureGameDir();
      return {
        success: true,
        gameDir,
        solenoidRecoil: ut2004Storage.getUt2004SolenoidRecoil(),
        enabledEvents: ut2004Storage.getUt2004EnabledEvents(),
      };
    } catch (error) {
      console.error("Error in ut2004:getSettings:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("ut2004:setSolenoidRecoil", async (_, solenoidRecoil) => {
    try {
      const saved = ut2004Storage.setUt2004SolenoidRecoil(solenoidRecoil || {});
      return { success: true, solenoidRecoil: saved };
    } catch (error) {
      console.error("Error in ut2004:setSolenoidRecoil:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("ut2004:setEnabledEvents", async (_, enabledEvents) => {
    try {
      const saved = ut2004Storage.setUt2004EnabledEvents(enabledEvents || {});
      return { success: true, enabledEvents: saved };
    } catch (error) {
      console.error("Error in ut2004:setEnabledEvents:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("ut2004:browseGameDir", async () => {
    try {
      const picked = await pickGameDir(getMainWindow);
      if (picked.canceled) {
        return { success: false, canceled: true };
      }
      return { success: true, gameDir: picked.gameDir };
    } catch (error) {
      console.error("Error in ut2004:browseGameDir:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("ut2004:getGameDir", async () => {
    try {
      return { success: true, gameDir: ensureGameDir() };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("ut2004:setGameDir", async (_, gameDir) => {
    try {
      ut2004Storage.setUt2004GameDir(gameDir || null);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("ut2004:detectGameDir", async () => {
    try {
      const detected = detectUt2004GameDir();
      if (!detected) {
        return {
          success: false,
          error: `Could not find "${GAME_FOLDER_NAME}" in Steam libraries. Browse to the folder manually.`,
        };
      }
      ut2004Storage.setUt2004GameDir(detected);
      return { success: true, gameDir: detected };
    } catch (error) {
      console.error("Error in ut2004:detectGameDir:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("ut2004:checkModInstalled", async () => {
    try {
      return { success: true, ...inspectCurrent() };
    } catch (error) {
      console.error("Error in ut2004:checkModInstalled:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("ut2004:installMod", async (_, options = {}) => {
    try {
      const pickFolder = Boolean(options && options.pickFolder);
      let gameDir = ensureGameDir();

      if (!gameDir || pickFolder) {
        const picked = await pickGameDir(getMainWindow);
        if (picked.canceled) {
          return { success: false, canceled: true };
        }
        gameDir = picked.gameDir;
      }

      return ut2004Install.installIntoGameDir(gameDir, getModSourcePath());
    } catch (error) {
      console.error("Error in ut2004:installMod:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("ut2004:openGameDir", async () => {
    try {
      const gameDir = ensureGameDir();
      if (!gameDir || !fs.existsSync(gameDir)) {
        return { success: false, error: "Game directory not set or missing." };
      }
      await shell.openPath(gameDir);
      return { success: true, gameDir };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("ut2004:launchGame", async () => {
    try {
      return launchUt2004Game();
    } catch (error) {
      return { success: false, error: error.message };
    }
  });
}

function findSteamExe() {
  if (process.platform !== "win32") return null;

  try {
    const { execSync } = require("child_process");
    const out = execSync('reg query "HKCU\\Software\\Valve\\Steam" /v SteamPath', {
      encoding: "utf8",
      windowsHide: true,
    });
    const match = out.match(/SteamPath\s+REG_SZ\s+(.+)/i);
    if (match?.[1]) {
      const candidate = path.join(match[1].trim(), "steam.exe");
      if (fs.existsSync(candidate)) return candidate;
    }
  } catch {
    // registry missing
  }

  const candidates = [
    path.join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "Steam", "steam.exe"),
    path.join(process.env.ProgramFiles || "C:\\Program Files", "Steam", "steam.exe"),
    "C:\\Program Files (x86)\\Steam\\steam.exe",
    "C:\\Program Files\\Steam\\steam.exe",
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function launchUt2004Game() {
  const gameDir = ut2004Storage.getUt2004GameDir() || ensureGameDir();
  const steamExe = findSteamExe();

  if (steamExe) {
    const args = ["-applaunch", String(STEAM_APP_ID)];
    spawn(steamExe, args, {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    }).unref();
    return { success: true, method: "steam-applaunch" };
  }

  if (gameDir) {
    const systemDir = ut2004Install.findSystemDir(gameDir);
    const exeCandidates = ["UT2004.exe", "ut2004-bin"];
    for (const name of exeCandidates) {
      const exe = systemDir ? path.join(systemDir, name) : path.join(gameDir, name);
      if (fs.existsSync(exe)) {
        spawn(exe, [], {
          cwd: systemDir || gameDir,
          detached: true,
          stdio: "ignore",
          windowsHide: true,
        }).unref();
        return { success: true, method: "direct-exe" };
      }
    }
  }

  const url = `steam://rungameid/${STEAM_APP_ID}`;
  shell.openExternal(url);
  return {
    success: true,
    method: "steam-protocol",
    warning: "Steam.exe not found — opened the Steam protocol URL.",
  };
}

module.exports = { registerUt2004Handlers };
