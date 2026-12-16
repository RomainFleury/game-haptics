/**
 * IPC handlers for Call of Juarez: Bound in Blood (native dinput8.dll TCP client).
 */

const { ipcMain, dialog, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const { spawn, spawnSync } = require("child_process");
const { getDaemonBridge } = require("../daemonBridge.cjs");
const coj2Storage = require("../coj2Storage.cjs");

const IS_PACKAGED = !process.env.VITE_DEV_SERVER_URL;
const MOD_DLL = "dinput8.dll";
const ENGINE_DLL = "CoJ2_x86.dll";
const LOG_NAME = "tsc_coj2_hooks.log";
const STEAM_APP_ID = "21980";
const GAME_FOLDER_NAME = "Call of Juarez - Bound in Blood";
/** Always passed on UI launch — skip startup logos/intros. */
const LAUNCH_ARGS = ["-nologos"];
const GAME_EXE_CANDIDATES = [
  "CoJBiBGame_x86.exe",
  "CoJBiB.exe",
  "CoJBiBGame.exe",
  "Call of Juarez Bound in Blood.exe",
];

function repoRoot() {
  return path.resolve(__dirname, "..", "..", "..");
}

/**
 * Directory that contains the built probe DLL.
 * Packaged app: resources/mods/coj2/
 * Dev: mods/coj2/ or coj2-mod/bin/
 */
function getModSourcePath() {
  if (IS_PACKAGED) {
    const bundledPath = path.join(process.resourcesPath, "mods", "coj2");
    if (fs.existsSync(path.join(bundledPath, MOD_DLL))) {
      console.log(`[coj2] Using bundled mod: ${bundledPath}`);
      return bundledPath;
    }
    console.warn(`[coj2] Bundled ${MOD_DLL} not found at: ${bundledPath}`);
  }

  const root = repoRoot();
  const candidates = [
    path.join(root, "mods", "coj2"),
    path.join(root, "coj2-mod", "bin"),
  ];
  for (const dir of candidates) {
    if (fs.existsSync(path.join(dir, MOD_DLL))) {
      console.log(`[coj2] Using mod source: ${dir}`);
      return dir;
    }
  }
  return path.join(root, "mods", "coj2");
}

function tryBuildMod() {
  const script = path.join(repoRoot(), "coj2-mod", "build.ps1");
  if (!fs.existsSync(script)) {
    return { ok: false, error: `Build script not found: ${script}` };
  }
  const result = spawnSync(
    "powershell.exe",
    ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", script],
    {
      encoding: "utf8",
      timeout: 180000,
      windowsHide: true,
    }
  );
  const output = `${result.stdout || ""}\n${result.stderr || ""}`.trim();
  if (result.error) {
    return { ok: false, error: result.error.message, output };
  }
  if (result.status !== 0) {
    return {
      ok: false,
      error:
        output.split("\n").filter(Boolean).slice(-8).join(" ").slice(0, 800) ||
        `build.ps1 exited ${result.status}`,
      output,
    };
  }
  return { ok: true, output };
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
  ];
  for (const steamRoot of defaults) {
    if (fs.existsSync(steamRoot) && !libraries.includes(steamRoot)) {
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

function detectCoj2GameDir() {
  for (const lib of readSteamLibraryFolders()) {
    const candidate = path.join(lib, "steamapps", "common", GAME_FOLDER_NAME);
    if (fs.existsSync(path.join(candidate, ENGINE_DLL))) {
      return candidate;
    }
  }
  // Known lab path from earlier probing
  const lab = "G:\\Jeux\\SteamLibrary\\steamapps\\common\\Call of Juarez - Bound in Blood";
  if (fs.existsSync(path.join(lab, ENGINE_DLL))) {
    return lab;
  }
  return null;
}

function ensureGameDir() {
  let gameDir = coj2Storage.getCoj2GameDir();
  if (gameDir && fs.existsSync(gameDir)) {
    return gameDir;
  }
  const detected = detectCoj2GameDir();
  if (detected) {
    coj2Storage.setCoj2GameDir(detected);
    console.log(`[coj2] Auto-detected game dir: ${detected}`);
    return detected;
  }
  return gameDir;
}

async function pickGameDir(getMainWindow) {
  const mainWindow = getMainWindow();
  const current = ensureGameDir();
  const result = await dialog.showOpenDialog(mainWindow, {
    title: "Select Call of Juarez: Bound in Blood Directory",
    properties: ["openDirectory"],
    defaultPath: current || undefined,
    message: "Select the Bound in Blood folder (contains CoJ2_x86.dll)",
  });
  if (result.canceled || result.filePaths.length === 0) {
    return { canceled: true };
  }
  const selectedPath = result.filePaths[0];
  coj2Storage.setCoj2GameDir(selectedPath);
  return { canceled: false, gameDir: selectedPath };
}

function resolveProbeSource() {
  let sourcePath = path.join(getModSourcePath(), MOD_DLL);
  if (fs.existsSync(sourcePath)) {
    return { ok: true, sourcePath, built: false };
  }
  // Dev fallback only — packaged builds ship mods/coj2/dinput8.dll.
  if (!IS_PACKAGED) {
    const built = tryBuildMod();
    if (built.ok) {
      sourcePath = path.join(getModSourcePath(), MOD_DLL);
      if (fs.existsSync(sourcePath)) {
        return { ok: true, sourcePath, built: true };
      }
    }
    return {
      ok: false,
      error:
        `Bundled ${MOD_DLL} is missing under mods/coj2/. Run coj2-mod/build.ps1 once to stage it. ` +
        (built.error || ""),
    };
  }
  return {
    ok: false,
    error: `This app build is missing mods/coj2/${MOD_DLL}. Reinstall the app or update to a build that includes the CoJ2 probe.`,
  };
}

function installProbeInto(gameDir) {
  const inspection = inspectGameDir(gameDir);
  if (!inspection.engineDll) {
    return {
      success: false,
      error: `${ENGINE_DLL} not found in that folder. Select the Bound in Blood game root (Steam → Manage → Browse local files).`,
      ...inspection,
    };
  }

  const source = resolveProbeSource();
  if (!source.ok) {
    return { success: false, error: source.error, ...inspection };
  }

  const destPath = path.join(gameDir, MOD_DLL);
  fs.copyFileSync(source.sourcePath, destPath);
  console.log(`[coj2] Copied ${MOD_DLL} -> ${destPath}${source.built ? " (built)" : ""}`);

  return {
    success: true,
    copiedFiles: [MOD_DLL],
    destination: gameDir,
    built: source.built,
    ...inspectGameDir(gameDir),
  };
}

function inspectGameDir(gameDir) {
  if (!gameDir) {
    return {
      installed: false,
      gameFound: false,
      engineDll: false,
      dllInstalled: false,
      logExists: false,
      sourceAvailable: fs.existsSync(path.join(getModSourcePath(), MOD_DLL)),
      missingFiles: [MOD_DLL],
      gameDir: null,
      logPath: null,
    };
  }

  const enginePath = path.join(gameDir, ENGINE_DLL);
  const destPath = path.join(gameDir, MOD_DLL);
  const logPath = path.join(gameDir, LOG_NAME);
  const exeFound = GAME_EXE_CANDIDATES.some((name) => fs.existsSync(path.join(gameDir, name)));
  const engineDll = fs.existsSync(enginePath);
  const gameFound = engineDll || exeFound;
  const dllInstalled = fs.existsSync(destPath);
  const logExists = fs.existsSync(logPath);
  const sourceAvailable = fs.existsSync(path.join(getModSourcePath(), MOD_DLL));
  const missingFiles = [];
  if (!engineDll) missingFiles.push(ENGINE_DLL);
  if (!dllInstalled) missingFiles.push(MOD_DLL);

  return {
    installed: dllInstalled && gameFound,
    gameFound,
    engineDll,
    dllInstalled,
    logExists,
    sourceAvailable,
    missingFiles,
    gameDir,
    logPath: logExists ? logPath : null,
  };
}

function registerCoj2Handlers(getMainWindow) {
  ipcMain.handle("coj2:start", async () => {
    const daemon = getDaemonBridge();
    const solenoid = coj2Storage.getCoj2SolenoidRecoil();
    return await daemon.coj2Start(
      {
        enabled: solenoid.enabled,
        duration_ms: solenoid.durationMs,
      },
      coj2Storage.getCoj2EnabledEvents()
    );
  });

  ipcMain.handle("coj2:stop", async () => {
    const daemon = getDaemonBridge();
    return await daemon.coj2Stop();
  });

  ipcMain.handle("coj2:status", async () => {
    const daemon = getDaemonBridge();
    return await daemon.coj2Status();
  });

  ipcMain.handle("coj2:getSettings", async () => {
    try {
      const gameDir = ensureGameDir();
      return {
        success: true,
        gameDir,
        solenoidRecoil: coj2Storage.getCoj2SolenoidRecoil(),
        vestGunFire: coj2Storage.getCoj2VestGunFire(),
      };
    } catch (error) {
      console.error("Error in coj2:getSettings:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("coj2:setSolenoidRecoil", async (_, solenoidRecoil) => {
    try {
      const saved = coj2Storage.setCoj2SolenoidRecoil(solenoidRecoil || {});
      return { success: true, solenoidRecoil: saved };
    } catch (error) {
      console.error("Error in coj2:setSolenoidRecoil:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("coj2:setVestGunFire", async (_, enabled) => {
    try {
      const vestGunFire = coj2Storage.setCoj2VestGunFire(Boolean(enabled));
      return { success: true, vestGunFire };
    } catch (error) {
      console.error("Error in coj2:setVestGunFire:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("coj2:browseGameDir", async () => {
    try {
      const picked = await pickGameDir(getMainWindow);
      if (picked.canceled) {
        return { success: false, canceled: true };
      }
      return { success: true, gameDir: picked.gameDir };
    } catch (error) {
      console.error("Error in coj2:browseGameDir:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("coj2:getGameDir", async () => {
    try {
      return {
        success: true,
        gameDir: ensureGameDir(),
      };
    } catch (error) {
      console.error("Error in coj2:getGameDir:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("coj2:setGameDir", async (_, gameDir) => {
    try {
      coj2Storage.setCoj2GameDir(gameDir || null);
      return { success: true };
    } catch (error) {
      console.error("Error in coj2:setGameDir:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("coj2:detectGameDir", async () => {
    try {
      const detected = detectCoj2GameDir();
      if (!detected) {
        return {
          success: false,
          error:
            `Could not find "${GAME_FOLDER_NAME}" in Steam libraries. Browse to the folder manually.`,
        };
      }
      coj2Storage.setCoj2GameDir(detected);
      return { success: true, gameDir: detected };
    } catch (error) {
      console.error("Error in coj2:detectGameDir:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("coj2:checkModInstalled", async () => {
    try {
      const gameDir = ensureGameDir();
      return { success: true, ...inspectGameDir(gameDir) };
    } catch (error) {
      console.error("Error in coj2:checkModInstalled:", error);
      return { success: false, error: error.message };
    }
  });

  /**
   * One-click install: if no game folder is set (or pickFolder=true), open the
   * folder picker first, then copy the bundled dinput8.dll into the game root.
   */
  ipcMain.handle("coj2:installMod", async (_, options = {}) => {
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

      return installProbeInto(gameDir);
    } catch (error) {
      console.error("Error in coj2:installMod:", error);
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("coj2:openGameDir", async () => {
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

  ipcMain.handle("coj2:openLog", async () => {
    try {
      const gameDir = ensureGameDir();
      if (!gameDir) {
        return { success: false, error: "Game directory not set." };
      }
      const logPath = path.join(gameDir, LOG_NAME);
      if (!fs.existsSync(logPath)) {
        return {
          success: false,
          error: `${LOG_NAME} not found yet — launch the game once with the probe installed.`,
        };
      }
      await shell.openPath(logPath);
      return { success: true, logPath };
    } catch (error) {
      return { success: false, error: error.message };
    }
  });

  ipcMain.handle("coj2:launchGame", async () => {
    try {
      return launchCoj2Game();
    } catch (error) {
      return { success: false, error: error.message };
    }
  });
}

/**
 * Resolve Steam.exe on Windows (registry + common install paths).
 * @returns {string|null}
 */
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

/**
 * Launch Bound in Blood always with -nologos.
 * Prefer steam.exe -applaunch (steam:// URLs often drop args).
 */
function launchCoj2Game() {
  const gameDir = coj2Storage.getCoj2GameDir() || ensureGameDir();
  const steamExe = findSteamExe();
  const launchArgs = [...LAUNCH_ARGS];

  if (steamExe) {
    const args = ["-applaunch", String(STEAM_APP_ID), ...launchArgs];
    spawn(steamExe, args, {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    }).unref();
    console.log(`[coj2] Launch via Steam: ${steamExe} ${args.join(" ")}`);
    return {
      success: true,
      method: "steam-applaunch",
      args: launchArgs,
    };
  }

  if (gameDir) {
    const exeName = GAME_EXE_CANDIDATES.find((name) =>
      fs.existsSync(path.join(gameDir, name))
    );
    if (exeName) {
      const exe = path.join(gameDir, exeName);
      spawn(exe, launchArgs, {
        cwd: gameDir,
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      }).unref();
      console.log(`[coj2] Launch via exe: ${exe} ${launchArgs.join(" ")}`);
      return {
        success: true,
        method: "direct-exe",
        args: launchArgs,
      };
    }
  }

  const url = `steam://rungameid/${STEAM_APP_ID}`;
  shell.openExternal(url);
  return {
    success: true,
    method: "steam-protocol",
    warning:
      "Steam.exe not found and no game exe found — opened Steam without -nologos. " +
      "Set the game folder (or install Steam) so launch args apply.",
  };
}

module.exports = { registerCoj2Handlers };
