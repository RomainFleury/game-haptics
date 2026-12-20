/**
 * IPC handlers for Warhammer 40,000: Darktide.
 *
 * Install Mod copies the DMF folder tsc_haptics. Darktide Mod Loader and DMF
 * stay third-party dependencies.
 */

const { ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const { getDaemonBridge } = require("../daemonBridge.cjs");
const darktideStorage = require("../darktideStorage.cjs");

const IS_PACKAGED = !process.env.VITE_DEV_SERVER_URL;
const MOD_FOLDER = "tsc_haptics";
const MOD_MARKER = "tsc_haptics.mod";

function repoRoot() {
  return path.resolve(__dirname, "..", "..", "..");
}

function getModSourcePath() {
  if (IS_PACKAGED) {
    const bundledPath = path.join(process.resourcesPath, "mods", "darktide", MOD_FOLDER);
    if (fs.existsSync(path.join(bundledPath, MOD_MARKER))) {
      return bundledPath;
    }
  }
  const root = repoRoot();
  const candidates = [
    path.join(root, "mods", "darktide", MOD_FOLDER),
    path.join(root, "darktide-mod", MOD_FOLDER),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, MOD_MARKER))) {
      return dir;
    }
  }
  return path.join(root, "mods", "darktide", MOD_FOLDER);
}

function copyDir(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const from = path.join(src, entry.name);
    const to = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(from, to);
    } else {
      fs.copyFileSync(from, to);
    }
  }
}

function loadOrderHasMod(gameDir) {
  const loadOrder = path.join(gameDir, "mods", "mod_load_order.txt");
  if (!fs.existsSync(loadOrder)) {
    return false;
  }
  const lines = fs.readFileSync(loadOrder, "utf8").split(/\r?\n/);
  return lines.some((line) => line.trim() === MOD_FOLDER);
}

function ensureLoadOrder(gameDir) {
  const modsDir = path.join(gameDir, "mods");
  fs.mkdirSync(modsDir, { recursive: true });
  const loadOrder = path.join(modsDir, "mod_load_order.txt");
  let text = "";
  if (fs.existsSync(loadOrder)) {
    text = fs.readFileSync(loadOrder, "utf8");
  }
  if (loadOrderHasMod(gameDir)) {
    return;
  }
  const prefix = text.length === 0 || text.endsWith("\n") ? text : `${text}\n`;
  fs.writeFileSync(loadOrder, `${prefix}${MOD_FOLDER}\n`, "utf8");
}

function inspectGameDir(gameDir) {
  const missing = [];
  const loader =
    fs.existsSync(path.join(gameDir, "toggle_darktide_mods.bat")) ||
    fs.existsSync(path.join(gameDir, "binaries", "mod_loader"));
  const dmf = fs.existsSync(path.join(gameDir, "mods", "dmf"));
  const modInstalled = fs.existsSync(path.join(gameDir, "mods", MOD_FOLDER, MOD_MARKER));
  const loadOrder = loadOrderHasMod(gameDir);
  if (!loader) missing.push("Darktide Mod Loader");
  if (!dmf) missing.push("Darktide Mod Framework");
  if (!modInstalled) missing.push("mods/tsc_haptics");
  if (!loadOrder) missing.push("tsc_haptics in mod_load_order.txt");
  return {
    installed: loader && dmf && modInstalled && loadOrder,
    loaderInstalled: loader,
    dmfInstalled: dmf,
    modInstalled,
    loadOrderInstalled: loadOrder,
    missingFiles: missing,
    sourceAvailable: fs.existsSync(path.join(getModSourcePath(), MOD_MARKER)),
    gameDir,
  };
}

function registerDarktideHandlers(getMainWindow) {
  ipcMain.handle("darktide:start", async () => {
    const daemon = getDaemonBridge();
    const solenoid = darktideStorage.getDarktideSolenoidRecoil();
    const enabledEvents = darktideStorage.getDarktideEnabledEvents();
    return await daemon.darktideStart({
      ...solenoid,
      enabled_events: enabledEvents,
    });
  });

  ipcMain.handle("darktide:stop", async () => {
    return await getDaemonBridge().darktideStop();
  });

  ipcMain.handle("darktide:status", async () => {
    return await getDaemonBridge().darktideStatus();
  });

  ipcMain.handle("darktide:getSettings", async () => {
    try {
      return {
        success: true,
        gameDir: darktideStorage.getDarktideGameDir(),
        solenoidRecoil: darktideStorage.getDarktideSolenoidRecoil(),
        enabledEvents: darktideStorage.getDarktideEnabledEvents(),
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("darktide:setSolenoidRecoil", async (_, solenoidRecoil) => {
    try {
      const saved = darktideStorage.setDarktideSolenoidRecoil(solenoidRecoil || {});
      return { success: true, solenoidRecoil: saved };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("darktide:setEnabledEvents", async (_, enabledEvents) => {
    try {
      const saved = darktideStorage.setDarktideEnabledEvents(enabledEvents || {});
      return { success: true, enabledEvents: saved };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("darktide:browseGameDir", async () => {
    try {
      const mainWindow = getMainWindow();
      const result = await dialog.showOpenDialog(mainWindow, {
        title: "Select Darktide Game Directory",
        properties: ["openDirectory"],
        message: "Select the Warhammer 40,000 DARKTIDE folder",
      });
      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, canceled: true };
      }
      const selectedPath = result.filePaths[0];
      darktideStorage.setDarktideGameDir(selectedPath);
      return { success: true, gameDir: selectedPath };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("darktide:getGameDir", async () => {
    return { success: true, gameDir: darktideStorage.getDarktideGameDir() };
  });

  ipcMain.handle("darktide:setGameDir", async (_, gameDir) => {
    darktideStorage.setDarktideGameDir(gameDir || null);
    return { success: true };
  });

  ipcMain.handle("darktide:checkModInstalled", async () => {
    try {
      const gameDir = darktideStorage.getDarktideGameDir();
      if (!gameDir) {
        return { success: true, installed: false, reason: "Game directory not set" };
      }
      return { success: true, ...inspectGameDir(gameDir) };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("darktide:installMod", async () => {
    try {
      const gameDir = darktideStorage.getDarktideGameDir();
      if (!gameDir) {
        return { success: false, error: "Select the Darktide game folder first." };
      }
      const source = getModSourcePath();
      if (!fs.existsSync(path.join(source, MOD_MARKER))) {
        return { success: false, error: `Mod source not found: ${source}` };
      }
      const dest = path.join(gameDir, "mods", MOD_FOLDER);
      copyDir(source, dest);
      ensureLoadOrder(gameDir);
      const status = inspectGameDir(gameDir);
      const warning =
        !status.loaderInstalled || !status.dmfInstalled
          ? "Copied tsc_haptics. Install Darktide Mod Loader and DMF, then re-run toggle_darktide_mods.bat."
          : undefined;
      return {
        success: true,
        copiedFiles: [MOD_FOLDER],
        destination: dest,
        warning,
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });
}

module.exports = { registerDarktideHandlers };
