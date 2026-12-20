/**
 * IPC handlers for Warhammer: Vermintide 2.
 *
 * Install Mod copies the VMF source folder. The game loads a Workshop bundle,
 * so the player still builds and subscribes with Vermintide Mod Builder.
 */

const { ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs");
const { getDaemonBridge } = require("../daemonBridge.cjs");
const vermintide2Storage = require("../vermintide2Storage.cjs");

const IS_PACKAGED = !process.env.VITE_DEV_SERVER_URL;
const MOD_FOLDER = "tsc_haptics";
const MOD_MARKER = "tsc_haptics.mod";
const VMF_WORKSHOP_ID = "1369573612";

function repoRoot() {
  return path.resolve(__dirname, "..", "..", "..");
}

function getModSourcePath() {
  if (IS_PACKAGED) {
    const bundledPath = path.join(process.resourcesPath, "mods", "vermintide2", MOD_FOLDER);
    if (fs.existsSync(path.join(bundledPath, MOD_MARKER))) {
      return bundledPath;
    }
  }
  const root = repoRoot();
  const candidates = [
    path.join(root, "mods", "vermintide2", MOD_FOLDER),
    path.join(root, "vermintide2-mod", MOD_FOLDER),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, MOD_MARKER))) {
      return dir;
    }
  }
  return path.join(root, "mods", "vermintide2", MOD_FOLDER);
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

function workshopContentDir(gameDir) {
  // .../steamapps/common/Warhammer Vermintide 2 -> .../steamapps/workshop/content/552500
  const steamapps = path.resolve(gameDir, "..", "..");
  return path.join(steamapps, "workshop", "content", "552500");
}

function inspectGameDir(gameDir) {
  const missing = [];
  const gameInstalled =
    fs.existsSync(path.join(gameDir, "launcher", "Launcher.exe")) ||
    fs.existsSync(path.join(gameDir, "binaries", "vermintide2.exe"));
  const vmfInstalled = fs.existsSync(path.join(workshopContentDir(gameDir), VMF_WORKSHOP_ID));
  const sourceCopied = fs.existsSync(path.join(gameDir, "mods_src", MOD_FOLDER, MOD_MARKER));
  if (!gameInstalled) missing.push("Vermintide 2 game files");
  if (!vmfInstalled) missing.push("Vermintide Mod Framework (Workshop 1369573612)");
  if (!sourceCopied) missing.push("mods_src/tsc_haptics");
  return {
    installed: gameInstalled && vmfInstalled && sourceCopied,
    gameInstalled,
    vmfInstalled,
    modInstalled: sourceCopied,
    missingFiles: missing,
    sourceAvailable: fs.existsSync(path.join(getModSourcePath(), MOD_MARKER)),
    gameDir,
  };
}

function registerVermintide2Handlers(getMainWindow) {
  ipcMain.handle("vermintide2:start", async () => {
    const daemon = getDaemonBridge();
    const solenoid = vermintide2Storage.getVermintide2SolenoidRecoil();
    const enabledEvents = vermintide2Storage.getVermintide2EnabledEvents();
    return await daemon.vermintide2Start({
      ...solenoid,
      enabled_events: enabledEvents,
    });
  });

  ipcMain.handle("vermintide2:stop", async () => {
    return await getDaemonBridge().vermintide2Stop();
  });

  ipcMain.handle("vermintide2:status", async () => {
    return await getDaemonBridge().vermintide2Status();
  });

  ipcMain.handle("vermintide2:getSettings", async () => {
    try {
      return {
        success: true,
        gameDir: vermintide2Storage.getVermintide2GameDir(),
        solenoidRecoil: vermintide2Storage.getVermintide2SolenoidRecoil(),
        enabledEvents: vermintide2Storage.getVermintide2EnabledEvents(),
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("vermintide2:setSolenoidRecoil", async (_, solenoidRecoil) => {
    try {
      const saved = vermintide2Storage.setVermintide2SolenoidRecoil(solenoidRecoil || {});
      return { success: true, solenoidRecoil: saved };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("vermintide2:setEnabledEvents", async (_, enabledEvents) => {
    try {
      const saved = vermintide2Storage.setVermintide2EnabledEvents(enabledEvents || {});
      return { success: true, enabledEvents: saved };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("vermintide2:browseGameDir", async () => {
    try {
      const mainWindow = getMainWindow();
      const result = await dialog.showOpenDialog(mainWindow, {
        title: "Select Vermintide 2 Game Directory",
        properties: ["openDirectory"],
        message: "Select the Warhammer Vermintide 2 folder",
      });
      if (result.canceled || result.filePaths.length === 0) {
        return { success: false, canceled: true };
      }
      const selectedPath = result.filePaths[0];
      vermintide2Storage.setVermintide2GameDir(selectedPath);
      return { success: true, gameDir: selectedPath };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("vermintide2:getGameDir", async () => {
    return { success: true, gameDir: vermintide2Storage.getVermintide2GameDir() };
  });

  ipcMain.handle("vermintide2:setGameDir", async (_, gameDir) => {
    vermintide2Storage.setVermintide2GameDir(gameDir || null);
    return { success: true };
  });

  ipcMain.handle("vermintide2:checkModInstalled", async () => {
    try {
      const gameDir = vermintide2Storage.getVermintide2GameDir();
      if (!gameDir) {
        return { success: true, installed: false, reason: "Game directory not set" };
      }
      return { success: true, ...inspectGameDir(gameDir) };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("vermintide2:installMod", async () => {
    try {
      const gameDir = vermintide2Storage.getVermintide2GameDir();
      if (!gameDir) {
        return { success: false, error: "Select the Vermintide 2 game folder first." };
      }
      const source = getModSourcePath();
      if (!fs.existsSync(path.join(source, MOD_MARKER))) {
        return { success: false, error: `Mod source not found: ${source}` };
      }
      const dest = path.join(gameDir, "mods_src", MOD_FOLDER);
      copyDir(source, dest);
      const status = inspectGameDir(gameDir);
      const warning =
        "Copied tsc_haptics source to mods_src. Build it with Vermintide Mod Builder, upload or subscribe, put VMF first, and launch Modded Realm.";
      return {
        success: true,
        copiedFiles: [MOD_FOLDER],
        destination: dest,
        warning: status.vmfInstalled ? warning : `${warning} Vermintide Mod Framework is not in the Workshop folder yet.`,
      };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });
}

module.exports = { registerVermintide2Handlers };
