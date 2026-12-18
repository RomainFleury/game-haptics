/**
 * IPC handlers for Star Citizen official local telemetry integration.
 */

const { ipcMain } = require("electron");
const { getDaemonBridge } = require("../daemonBridge.cjs");
const starcitizenStorage = require("../starcitizenStorage.cjs");

function registerStarCitizenHandlers() {
  ipcMain.handle("starcitizen:start", async () => {
    const daemon = getDaemonBridge();
    const solenoid = starcitizenStorage.getStarCitizenSolenoidRecoil();
    const enabledEvents = starcitizenStorage.getStarCitizenEnabledEvents();
    const passphrase = starcitizenStorage.getStarCitizenTelemetryPassphrase();
    const passphraseError = starcitizenStorage.validateStarCitizenTelemetryPassphrase(passphrase);
    if (passphraseError) {
      return { success: false, error: passphraseError };
    }
    return await daemon.starcitizenStart({
      telemetry_host: starcitizenStorage.getStarCitizenTelemetryHost(),
      telemetry_port: starcitizenStorage.getStarCitizenTelemetryPort(),
      telemetry_passphrase: passphrase,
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
      if (saved.error) {
        return { success: false, error: saved.error, telemetryPassphrase: saved.value };
      }
      return {
        success: true,
        telemetryPassphrase: saved.value,
        hasPassphrase: Boolean(saved.value),
      };
    } catch (error) {
      console.error("Error in starcitizen:setTelemetryPassphrase:", error);
      return { success: false, error: error.message };
    }
  });
}

module.exports = { registerStarCitizenHandlers };
