/**
 * Node tests for UT2004 User.ini patch / folder verify.
 * Run: node --test electron/ut2004Install.test.cjs
 */

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const os = require("os");
const path = require("path");
const install = require("./ut2004Install.cjs");

function makeFixture() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "ut2004-"));
  const system = path.join(root, "System");
  fs.mkdirSync(system);
  fs.writeFileSync(path.join(system, "UT2004.ini"), "[Editor.EditorEngine]\nEditPackages=Core\n");
  fs.writeFileSync(
    path.join(system, "User.ini"),
    [
      "[Engine.PlayerController]",
      "InputClass=Class'Engine.PlayerInput'",
      "",
      "[XGame.xPlayer]",
      "InputClass=Class'Engine.PlayerInput'",
      "",
      "[UnrealGame.UnrealPlayer]",
      "InputClass=Class'Engine.PlayerInput'",
      "",
    ].join("\n")
  );
  fs.writeFileSync(path.join(system, "ucc.exe"), "fake-ucc");
  return root;
}

describe("ut2004 User.ini patch", () => {
  it("patches every InputClass line including required sections", () => {
    const original = [
      "[Engine.PlayerController]",
      "InputClass=Class'Engine.PlayerInput'",
      "[XGame.xPlayer]",
      "InputClass=Class'Engine.PlayerInput'",
      "[UnrealGame.UnrealPlayer]",
      "InputClass=Class'Engine.PlayerInput'",
    ].join("\n");
    const patched = install.patchUserIniText(original);
    assert.equal(patched.conflict, false);
    assert.equal(patched.patched, true);
    assert.match(patched.text, /TSCHaptics_UT2004\.TSCHPlayerInput/);
    assert.equal(patched.text.includes("Engine.PlayerInput"), false);
  });

  it("does not overwrite a third-party InputClass", () => {
    const original = [
      "[Engine.PlayerController]",
      "InputClass=Class'foxWSFix.foxPlayerInput'",
      "[XGame.xPlayer]",
      "InputClass=Class'foxWSFix.foxPlayerInput'",
    ].join("\n");
    const patched = install.patchUserIniText(original);
    assert.equal(patched.conflict, true);
    assert.equal(patched.conflictClass, "foxWSFix.foxPlayerInput");
    assert.equal(patched.patched, false);
    assert.match(patched.text, /foxWSFix\.foxPlayerInput/);
    assert.equal(patched.text.includes("TSCHaptics_UT2004"), false);
  });

  it("adds missing required InputClass sections", () => {
    const patched = install.patchUserIniText("[Engine.PlayerController]\n");
    assert.equal(patched.patched, true);
    assert.match(patched.text, /\[XGame\.xPlayer\]/);
  });
});

describe("ut2004 folder inspect and install", () => {
  let gameDir;
  let sourceRoot;

  before(() => {
    gameDir = makeFixture();
    sourceRoot = fs.mkdtempSync(path.join(os.tmpdir(), "ut2004-src-"));
    const classes = path.join(sourceRoot, "Classes");
    fs.mkdirSync(classes);
    for (const name of install.CLASS_FILES) {
      fs.writeFileSync(path.join(classes, name), `class ${name} extends Object;\n`);
    }
    fs.writeFileSync(path.join(sourceRoot, install.PACKAGE_U), "fake-u");
  });

  after(() => {
    fs.rmSync(gameDir, { recursive: true, force: true });
    fs.rmSync(sourceRoot, { recursive: true, force: true });
  });

  it("reports a valid unpatched folder", () => {
    const status = install.inspectGameDir(gameDir, { sourceRoot });
    assert.equal(status.gameFolderValid, true);
    assert.equal(status.packageInstalled, false);
    assert.equal(status.inputClassPatched, false);
    assert.equal(status.uccPresent, true);
  });

  it("installs a prebuilt .u, backs up User.ini once, and patches InputClass", () => {
    const first = install.installIntoGameDir(gameDir, sourceRoot);
    assert.equal(first.success, true);
    assert.equal(first.packageInstalled, true);
    assert.equal(first.inputClassPatched, true);
    const backup = path.join(gameDir, "System", install.BACKUP_NAME);
    assert.equal(fs.existsSync(backup), true);
    const backupText = fs.readFileSync(backup, "utf8");
    const second = install.installIntoGameDir(gameDir, sourceRoot);
    assert.equal(second.success, true);
    assert.equal(fs.readFileSync(backup, "utf8"), backupText);
  });

  it("rejects an invalid folder", () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), "ut2004-empty-"));
    const result = install.installIntoGameDir(empty, sourceRoot);
    assert.equal(result.success, false);
    fs.rmSync(empty, { recursive: true, force: true });
  });

  it("compiles with a stub ucc when the prebuilt .u is missing", () => {
    const compileGame = makeFixture();
    const sourceOnly = fs.mkdtempSync(path.join(os.tmpdir(), "ut2004-src-only-"));
    const classes = path.join(sourceOnly, "Classes");
    fs.mkdirSync(classes);
    for (const name of install.CLASS_FILES) {
      fs.writeFileSync(path.join(classes, name), `class ${name} extends Object;\n`);
    }
    const ucc = path.join(compileGame, "System", "ucc.exe");
    fs.writeFileSync(
      ucc,
      "#!/bin/sh\nDIR=$(dirname \"$0\")\necho compiled > \"$DIR/TSCHaptics_UT2004.u\"\nexit 0\n"
    );
    fs.chmodSync(ucc, 0o755);
    const result = install.installIntoGameDir(compileGame, sourceOnly);
    assert.equal(result.success, true, result.error);
    assert.equal(result.packageInstalled, true);
    assert.equal(result.inputClassPatched, true);
    fs.rmSync(compileGame, { recursive: true, force: true });
    fs.rmSync(sourceOnly, { recursive: true, force: true });
  });
});
