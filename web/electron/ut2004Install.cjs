/**
 * UT2004 client package install / verify helpers.
 * Pure Node so User.ini patching can be unit-tested without Electron or the game.
 */

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const PACKAGE_NAME = "TSCHaptics_UT2004";
const PACKAGE_U = "TSCHaptics_UT2004.u";
const INPUT_CLASS = "TSCHaptics_UT2004.TSCHPlayerInput";
const STOCK_INPUT_CLASS = "Engine.PlayerInput";
const BACKUP_NAME = "User.ini.tschaptics.bak";
const REQUIRED_SECTIONS = ["Engine.PlayerController", "XGame.xPlayer"];
const CLASS_FILES = ["TSCHPlayerInput.uc", "TSCHInteraction.uc", "TSCHTcpLink.uc"];

function existsCaseInsensitive(dir, name) {
  if (!dir || !fs.existsSync(dir)) return null;
  const direct = path.join(dir, name);
  if (fs.existsSync(direct)) return direct;
  try {
    const entries = fs.readdirSync(dir);
    const match = entries.find((entry) => entry.toLowerCase() === name.toLowerCase());
    return match ? path.join(dir, match) : null;
  } catch {
    return null;
  }
}

function findSystemDir(gameDir) {
  if (!gameDir) return null;
  const system = existsCaseInsensitive(gameDir, "System");
  if (system && fs.statSync(system).isDirectory()) return system;
  return null;
}

function findIni(systemDir, names) {
  if (!systemDir) return null;
  for (const name of names) {
    const found = existsCaseInsensitive(systemDir, name);
    if (found) return found;
  }
  return null;
}

function findUserIni(systemDir) {
  return findIni(systemDir, ["User.ini", "user.ini"]);
}

function findGameIni(systemDir) {
  return findIni(systemDir, ["UT2004.ini", "ut2004.ini"]);
}

function findUcc(systemDir) {
  return findIni(systemDir, ["ucc.exe", "UCC.exe", "ucc-bin", "ucc"]);
}

function gameFolderValid(gameDir) {
  const systemDir = findSystemDir(gameDir);
  if (!systemDir) return false;
  const markers = [
    findGameIni(systemDir),
    findUcc(systemDir),
    existsCaseInsensitive(systemDir, "UT2004.exe"),
    existsCaseInsensitive(systemDir, "ut2004-bin"),
    existsCaseInsensitive(gameDir, "UT2004.exe"),
  ];
  return markers.some(Boolean);
}

function parseInputClassValue(raw) {
  const text = String(raw || "").trim();
  const match = text.match(/Class\s*'([^']+)'/i) || text.match(/^([A-Za-z0-9_.]+)$/);
  return match ? match[1] : text;
}

function classifyInputClass(value) {
  const cls = parseInputClassValue(value);
  if (!cls) return "missing";
  if (cls.toLowerCase() === STOCK_INPUT_CLASS.toLowerCase()) return "stock";
  if (cls.toLowerCase() === INPUT_CLASS.toLowerCase()) return "ours";
  return "conflict";
}

function readText(filePath) {
  return fs.readFileSync(filePath, "utf8");
}

/**
 * Inspect User.ini InputClass lines.
 * patched = every InputClass is ours, required sections present, no conflict.
 */
function inspectUserIni(userIniPath) {
  const result = {
    exists: Boolean(userIniPath && fs.existsSync(userIniPath)),
    patched: false,
    conflict: false,
    conflictClass: null,
    sections: {},
    inputClassLines: [],
    backupExists: false,
  };
  if (!result.exists) {
    return result;
  }

  const backupPath = path.join(path.dirname(userIniPath), BACKUP_NAME);
  result.backupExists = fs.existsSync(backupPath);

  const lines = readText(userIniPath).split(/\r?\n/);
  let section = "";
  for (const line of lines) {
    const sectionMatch = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (sectionMatch) {
      section = sectionMatch[1];
      continue;
    }
    const inputMatch = line.match(/^\s*InputClass\s*=\s*(.+?)\s*$/i);
    if (!inputMatch) continue;
    const value = inputMatch[1];
    const kind = classifyInputClass(value);
    result.inputClassLines.push({ section, value, kind });
    if (section) result.sections[section] = { value, kind };
    if (kind === "conflict") {
      result.conflict = true;
      result.conflictClass = parseInputClassValue(value);
    }
  }

  const requiredOk = REQUIRED_SECTIONS.every((name) => {
    const entry = Object.entries(result.sections).find(
      ([sectionName]) => sectionName.toLowerCase() === name.toLowerCase()
    );
    return entry && entry[1].kind === "ours";
  });
  const allOurs =
    result.inputClassLines.length > 0 &&
    result.inputClassLines.every((line) => line.kind === "ours");
  result.patched = requiredOk && allOurs && !result.conflict;
  return result;
}

function ensureSectionInputClass(text, sectionName, classValue) {
  const header = `[${sectionName}]`;
  const headerRe = new RegExp(`^\\[${sectionName.replace(".", "\\.")}\\]\\s*$`, "im");
  const lines = text.split(/\r?\n/);
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim().toLowerCase() === header.toLowerCase()) {
      start = i;
      break;
    }
  }
  const desired = `InputClass=Class'${classValue}'`;
  if (start < 0) {
    const suffix = text.endsWith("\n") || text.length === 0 ? "" : "\n";
    return `${text}${suffix}${header}\n${desired}\n`;
  }
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^\s*\[/.test(lines[i])) {
      end = i;
      break;
    }
  }
  let found = false;
  for (let i = start + 1; i < end; i++) {
    if (/^\s*InputClass\s*=/i.test(lines[i])) {
      const kind = classifyInputClass(lines[i].split("=").slice(1).join("="));
      if (kind === "conflict") {
        return text;
      }
      lines[i] = desired;
      found = true;
    }
  }
  if (!found) {
    lines.splice(start + 1, 0, desired);
  }
  return lines.join("\n");
}

/**
 * Patch User.ini InputClass lines. Does not overwrite third-party classes.
 * Returns { patched, conflict, conflictClass, changed, text }.
 */
function patchUserIniText(originalText) {
  let text = String(originalText || "");
  const lines = text.split(/\r?\n/);
  let conflict = false;
  let conflictClass = null;
  const next = lines.map((line) => {
    const inputMatch = line.match(/^(\s*InputClass\s*=\s*)(.+?)\s*$/i);
    if (!inputMatch) return line;
    const kind = classifyInputClass(inputMatch[2]);
    if (kind === "conflict") {
      conflict = true;
      conflictClass = parseInputClassValue(inputMatch[2]);
      return line;
    }
    return `${inputMatch[1]}Class'${INPUT_CLASS}'`;
  });
  text = next.join("\n");
  if (!conflict) {
    for (const section of REQUIRED_SECTIONS) {
      text = ensureSectionInputClass(text, section, INPUT_CLASS);
    }
  }
  const inspection = (() => {
    // Re-parse from the patched text via a temp write-free inspect.
    const fake = inspectUserIniFromText(text);
    return fake;
  })();
  return {
    text,
    changed: text !== String(originalText || ""),
    conflict,
    conflictClass,
    patched: inspection.patched,
  };
}

function inspectUserIniFromText(text) {
  const result = {
    patched: false,
    conflict: false,
    conflictClass: null,
    sections: {},
    inputClassLines: [],
  };
  let section = "";
  for (const line of String(text || "").split(/\r?\n/)) {
    const sectionMatch = line.match(/^\s*\[([^\]]+)\]\s*$/);
    if (sectionMatch) {
      section = sectionMatch[1];
      continue;
    }
    const inputMatch = line.match(/^\s*InputClass\s*=\s*(.+?)\s*$/i);
    if (!inputMatch) continue;
    const value = inputMatch[1];
    const kind = classifyInputClass(value);
    result.inputClassLines.push({ section, value, kind });
    if (section) result.sections[section] = { value, kind };
    if (kind === "conflict") {
      result.conflict = true;
      result.conflictClass = parseInputClassValue(value);
    }
  }
  const requiredOk = REQUIRED_SECTIONS.every((name) => {
    const entry = Object.entries(result.sections).find(
      ([sectionName]) => sectionName.toLowerCase() === name.toLowerCase()
    );
    return entry && entry[1].kind === "ours";
  });
  const allOurs =
    result.inputClassLines.length > 0 &&
    result.inputClassLines.every((line) => line.kind === "ours");
  result.patched = requiredOk && allOurs && !result.conflict;
  return result;
}

function backupUserIniOnce(userIniPath) {
  if (!userIniPath || !fs.existsSync(userIniPath)) return { created: false, path: null };
  const backupPath = path.join(path.dirname(userIniPath), BACKUP_NAME);
  if (fs.existsSync(backupPath)) {
    return { created: false, path: backupPath };
  }
  fs.copyFileSync(userIniPath, backupPath);
  return { created: true, path: backupPath };
}

function patchUserIniFile(userIniPath) {
  if (!userIniPath) {
    return { success: false, error: "User.ini path missing" };
  }
  const original = fs.existsSync(userIniPath) ? readText(userIniPath) : "";
  const backup = backupUserIniOnce(userIniPath);
  const patched = patchUserIniText(original);
  if (patched.conflict) {
    return {
      success: true,
      conflict: true,
      conflictClass: patched.conflictClass,
      patched: false,
      backup,
      warning:
        `User.ini InputClass is already ${patched.conflictClass}. ` +
        "Only one client PlayerInput can load; TSC Haptics did not overwrite it.",
    };
  }
  fs.writeFileSync(userIniPath, patched.text.endsWith("\n") ? patched.text : `${patched.text}\n`, "utf8");
  const after = inspectUserIni(userIniPath);
  return {
    success: after.patched,
    conflict: false,
    patched: after.patched,
    backup,
    warning: after.patched ? undefined : "User.ini InputClass patch did not verify.",
  };
}

function copyDirFiles(srcDir, destDir, filterFn) {
  fs.mkdirSync(destDir, { recursive: true });
  const copied = [];
  if (!srcDir || !fs.existsSync(srcDir)) return copied;
  for (const name of fs.readdirSync(srcDir)) {
    if (filterFn && !filterFn(name)) continue;
    const src = path.join(srcDir, name);
    if (!fs.statSync(src).isFile()) continue;
    fs.copyFileSync(src, path.join(destDir, name));
    copied.push(name);
  }
  return copied;
}

function findClassSourceDir(modRoot) {
  const candidates = [
    path.join(modRoot, "Classes"),
    path.join(modRoot, PACKAGE_NAME, "Classes"),
  ];
  for (const dir of candidates) {
    if (CLASS_FILES.every((name) => fs.existsSync(path.join(dir, name)))) {
      return dir;
    }
  }
  return null;
}

function ensureEditPackages(gameIniPath) {
  if (!gameIniPath || !fs.existsSync(gameIniPath)) {
    return { ok: false, error: "UT2004.ini not found" };
  }
  let text = readText(gameIniPath);
  if (new RegExp(`^\\s*EditPackages\\s*=\\s*${PACKAGE_NAME}\\s*$`, "im").test(text)) {
    return { ok: true, changed: false };
  }
  const headerRe = /^\[Editor\.EditorEngine\]\s*$/im;
  if (headerRe.test(text)) {
    text = text.replace(headerRe, `[Editor.EditorEngine]\nEditPackages=${PACKAGE_NAME}`);
  } else {
    const suffix = text.endsWith("\n") ? "" : "\n";
    text = `${text}${suffix}[Editor.EditorEngine]\nEditPackages=${PACKAGE_NAME}\n`;
  }
  fs.writeFileSync(gameIniPath, text, "utf8");
  return { ok: true, changed: true };
}

function compilePackage(gameDir) {
  const systemDir = findSystemDir(gameDir);
  const ucc = findUcc(systemDir);
  if (!ucc) {
    return { ok: false, error: "System/ucc.exe (or ucc-bin) is missing; cannot compile TSCHaptics_UT2004." };
  }
  const result = spawnSync(ucc, ["make"], {
    cwd: systemDir,
    encoding: "utf8",
    timeout: 180000,
    windowsHide: true,
  });
  const output = `${result.stdout || ""}\n${result.stderr || ""}`.trim();
  if (result.error) {
    return { ok: false, error: result.error.message, output };
  }
  if (result.status !== 0) {
    return {
      ok: false,
      error: output.split("\n").filter(Boolean).slice(-8).join(" ").slice(0, 800) || `ucc make exited ${result.status}`,
      output,
    };
  }
  const compiled = existsCaseInsensitive(systemDir, PACKAGE_U);
  if (!compiled) {
    return { ok: false, error: `ucc make finished but System/${PACKAGE_U} is missing.`, output };
  }
  return { ok: true, output, compiledPath: compiled };
}

function inspectGameDir(gameDir, options = {}) {
  const sourceRoot = options.sourceRoot || null;
  const systemDir = findSystemDir(gameDir);
  const userIni = findUserIni(systemDir);
  const gameIni = findGameIni(systemDir);
  const ucc = findUcc(systemDir);
  const packagePath = systemDir ? existsCaseInsensitive(systemDir, PACKAGE_U) : null;
  const user = inspectUserIni(userIni);
  const sourceAvailable = Boolean(
    (sourceRoot && existsCaseInsensitive(sourceRoot, PACKAGE_U)) ||
      (sourceRoot && findClassSourceDir(sourceRoot))
  );
  const folderValid = gameFolderValid(gameDir);
  const packageInstalled = Boolean(packagePath);
  const missingFiles = [];
  if (!folderValid) missingFiles.push("UT2004 game folder");
  if (!packageInstalled) missingFiles.push(`System/${PACKAGE_U}`);
  if (!user.patched) missingFiles.push("User.ini InputClass");
  const compileRequired = folderValid && !packageInstalled;
  const uccMissing = compileRequired && !ucc;

  return {
    installed: Boolean(folderValid && packageInstalled && user.patched && !user.conflict),
    gameFound: folderValid,
    gameFolderValid: folderValid,
    packageInstalled,
    inputClassPatched: Boolean(user.patched),
    inputClassConflict: Boolean(user.conflict),
    conflictClass: user.conflictClass,
    uccPresent: Boolean(ucc),
    compileRequired,
    uccMissing,
    userIniExists: Boolean(userIni),
    backupExists: Boolean(user.backupExists),
    sourceAvailable,
    missingFiles,
    gameDir: gameDir || null,
    userIniPath: userIni,
    gameIniPath: gameIni,
    packagePath,
  };
}

function installIntoGameDir(gameDir, sourceRoot) {
  const inspection = inspectGameDir(gameDir, { sourceRoot });
  if (!inspection.gameFolderValid) {
    return {
      success: false,
      error:
        "That folder is not a UT2004 install. Select the directory that contains System/UT2004.ini or System/ucc.exe.",
      ...inspection,
    };
  }

  const copiedFiles = [];
  const systemDir = findSystemDir(gameDir);
  const classSource = findClassSourceDir(sourceRoot);
  const stagedU = sourceRoot ? existsCaseInsensitive(sourceRoot, PACKAGE_U) : null;

  if (classSource) {
    const destClasses = path.join(gameDir, PACKAGE_NAME, "Classes");
    const copied = copyDirFiles(classSource, destClasses, (name) => name.toLowerCase().endsWith(".uc"));
    copiedFiles.push(...copied.map((name) => `${PACKAGE_NAME}/Classes/${name}`));
  }

  if (stagedU) {
    fs.copyFileSync(stagedU, path.join(systemDir, PACKAGE_U));
    copiedFiles.push(`System/${PACKAGE_U}`);
  } else if (!existsCaseInsensitive(systemDir, PACKAGE_U)) {
    if (!classSource) {
      return {
        success: false,
        error: "Bundled UT2004 UnrealScript source is missing from mods/ut2004/.",
        ...inspectGameDir(gameDir, { sourceRoot }),
      };
    }
    if (!findUcc(systemDir)) {
      return {
        success: false,
        error:
          "System/TSCHaptics_UT2004.u is missing and System/ucc.exe was not found. Point Install Mod at a full UT2004 install so the package can compile.",
        ...inspectGameDir(gameDir, { sourceRoot }),
      };
    }
    const gameIni = findGameIni(systemDir) || path.join(systemDir, "UT2004.ini");
    const edit = ensureEditPackages(gameIni);
    if (!edit.ok) {
      return { success: false, error: edit.error, ...inspectGameDir(gameDir, { sourceRoot }) };
    }
    const compiled = compilePackage(gameDir);
    if (!compiled.ok) {
      return {
        success: false,
        error: compiled.error,
        compileOutput: compiled.output,
        ...inspectGameDir(gameDir, { sourceRoot }),
      };
    }
    copiedFiles.push(`System/${PACKAGE_U}`);
  }

  let userIni = findUserIni(systemDir);
  if (!userIni) {
    userIni = path.join(systemDir, "User.ini");
    fs.writeFileSync(
      userIni,
      "[Engine.PlayerController]\nInputClass=Class'Engine.PlayerInput'\n\n[XGame.xPlayer]\nInputClass=Class'Engine.PlayerInput'\n",
      "utf8"
    );
  }

  const patch = patchUserIniFile(userIni);
  const after = inspectGameDir(gameDir, { sourceRoot });
  const warning = patch.warning;
  const success = Boolean(after.packageInstalled && (after.inputClassPatched || after.inputClassConflict));
  return {
    success,
    copiedFiles,
    destination: gameDir,
    warning,
    conflict: after.inputClassConflict,
    conflictClass: after.conflictClass,
    ...after,
  };
}

module.exports = {
  PACKAGE_NAME,
  PACKAGE_U,
  INPUT_CLASS,
  STOCK_INPUT_CLASS,
  BACKUP_NAME,
  REQUIRED_SECTIONS,
  CLASS_FILES,
  findSystemDir,
  findUserIni,
  findGameIni,
  findUcc,
  gameFolderValid,
  classifyInputClass,
  inspectUserIni,
  inspectUserIniFromText,
  patchUserIniText,
  backupUserIniOnce,
  patchUserIniFile,
  inspectGameDir,
  installIntoGameDir,
  ensureEditPackages,
  compilePackage,
};
