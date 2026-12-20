/**
 * IPC Handlers Index - Exports all IPC handler registration functions.
 *
 * Usage in main.cjs:
 *   const { registerAllHandlers } = require('./ipc/index.cjs');
 *   registerAllHandlers(getDaemonBridge, getMainWindow, reconnectToDaemon);
 */

const { registerVestHandlers } = require("./vestHandlers.cjs");
const { registerDaemonHandlers } = require("./daemonHandlers.cjs");
const { registerCS2Handlers } = require("./cs2Handlers.cjs");
const { registerAlyxHandlers } = require("./alyxHandlers.cjs");
const { registerL4D2Handlers } = require("./l4d2Handlers.cjs");
const { registerMafia3Handlers } = require("./mafia3Handlers.cjs");
const { registerPistolWhipHandlers } = require("./pistolwhipHandlers.cjs");
const { registerCoj2Handlers } = require("./coj2Handlers.cjs");
const { registerUt2004Handlers } = require("./ut2004Handlers.cjs");
const { registerBattleSisterHandlers } = require("./battlesisterHandlers.cjs");
const { registerGunmanContractsHandlers } = require("./gunmancontractsHandlers.cjs");
const { registerDarktideHandlers } = require("./darktideHandlers.cjs");
const { registerVermintide2Handlers } = require("./vermintide2Handlers.cjs");
const { registerCyberpunkHandlers } = require("./cyberpunkHandlers.cjs");
const { registerTitanfall2Handlers } = require("./titanfall2Handlers.cjs");
const { registerStarCitizenHandlers } = require("./starcitizenHandlers.cjs");
const { registerEffectsHandlers } = require("./effectsHandlers.cjs");
const { registerScreenHealthHandlers } = require("./screenHealthHandlers.cjs");
const { registerMultiVestHandlers } = require("./multiVestHandlers.cjs");
const { registerModsHandlers } = require("./modsHandlers.cjs");
const { registerRelayHandlers } = require("./relayHandlers.cjs");
const { registerRecoilFirmwareHandlers } = require("./recoilFirmwareHandlers.cjs");
const { registerOcrHandlers } = require("./ocrHandlers.cjs");

/**
 * Register all IPC handlers.
 * @param {Function} getDaemonBridge - Function that returns the daemon bridge instance
 * @param {Function} getMainWindow - Function that returns the main window instance
 * @param {Function} reconnectToDaemon - Function to reconnect to the daemon
 */
function registerAllHandlers(getDaemonBridge, getMainWindow, reconnectToDaemon) {
  // Vest control handlers
  registerVestHandlers(getDaemonBridge);

  // Daemon connection handlers
  registerDaemonHandlers(getDaemonBridge, reconnectToDaemon);

  // CS2 / Game integration handlers
  registerCS2Handlers(getDaemonBridge, getMainWindow);

  // Half-Life: Alyx integration handlers
  registerAlyxHandlers(getMainWindow);

  // Left 4 Dead 2 integration handlers
  registerL4D2Handlers(getMainWindow);

  // Mafia III integration handlers
  registerMafia3Handlers(getMainWindow);

  // Pistol Whip integration handlers
  registerPistolWhipHandlers(getMainWindow);

  // Call of Juarez: Bound in Blood integration handlers
  registerCoj2Handlers(getMainWindow);

  // Unreal Tournament 2004 integration handlers
  registerUt2004Handlers(getMainWindow);

  // Battle Sister integration handlers
  registerBattleSisterHandlers(getMainWindow);

  // Gunman Contracts Standalone integration handlers
  registerGunmanContractsHandlers(getMainWindow);

  // Darktide DMF integration handlers
  registerDarktideHandlers(getMainWindow);

  // Vermintide 2 VMF integration handlers
  registerVermintide2Handlers(getMainWindow);

  // Cyberpunk 2077 integration handlers
  registerCyberpunkHandlers(getMainWindow);

  // Titanfall 2 VR integration handlers
  registerTitanfall2Handlers(getMainWindow);

  // Star Citizen local telemetry handlers
  registerStarCitizenHandlers(getMainWindow);

  // Predefined effects library handlers
  registerEffectsHandlers();

  // Generic Screen Health Watcher handlers
  registerScreenHealthHandlers(getDaemonBridge, getMainWindow);

  // Multi-vest management handlers
  registerMultiVestHandlers(getDaemonBridge);

  // Bundled game mods handlers
  registerModsHandlers(getMainWindow);

  // USB LC relay / solenoid recoil
  registerRelayHandlers();
  registerRecoilFirmwareHandlers();
  registerOcrHandlers();

  console.log("✓ IPC handlers registered");
}

module.exports = {
  registerAllHandlers,
  registerVestHandlers,
  registerDaemonHandlers,
  registerCS2Handlers,
  registerAlyxHandlers,
  registerPistolWhipHandlers,
  registerCoj2Handlers,
  registerBattleSisterHandlers,
  registerGunmanContractsHandlers,
  registerDarktideHandlers,
  registerCyberpunkHandlers,
  registerStarCitizenHandlers,
  registerEffectsHandlers,
  registerScreenHealthHandlers,
  registerRelayHandlers,
  registerRecoilFirmwareHandlers,
  registerOcrHandlers,
};

