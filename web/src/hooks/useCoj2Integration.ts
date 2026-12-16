import { useState, useEffect, useCallback, useRef } from "react";
import {
  coj2Start,
  coj2Stop,
  coj2Status,
  coj2GetSettings,
  coj2SetSolenoidRecoil,
  coj2SetVestGunFire,
  coj2CheckModInstalled,
  coj2InstallMod,
  coj2DetectGameDir,
  coj2OpenGameDir,
  coj2OpenLog,
  coj2LaunchGame,
  subscribeToDaemonEvents,
  Coj2Status,
  DaemonEvent,
  SolenoidRecoilSettings,
} from "../lib/bridgeApi";

export type Coj2GameEvent = {
  id: string;
  type: string;
  ts: number;
  params?: Record<string, unknown>;
};

export type Coj2ModStatus = {
  installed: boolean;
  gameFound?: boolean;
  engineDll?: boolean;
  dllInstalled?: boolean;
  logExists?: boolean;
  sourceAvailable?: boolean;
  missingFiles?: string[];
  gameDir?: string | null;
  logPath?: string | null;
};

const MAX_EVENTS = 50;
const DEFAULT_SOLENOID: SolenoidRecoilSettings = { enabled: true, durationMs: 40 };

export function useCoj2Integration() {
  const [status, setStatus] = useState<Coj2Status>({
    running: false,
    events_received: 0,
    last_event_ts: null,
    last_event_type: null,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [installMessage, setInstallMessage] = useState<string | null>(null);
  const [gameEvents, setGameEvents] = useState<Coj2GameEvent[]>([]);
  const [solenoidRecoil, setSolenoidRecoil] = useState<SolenoidRecoilSettings>(DEFAULT_SOLENOID);
  const [vestGunFire, setVestGunFireState] = useState(true);
  const [gameDir, setGameDir] = useState("");
  const [modStatus, setModStatus] = useState<Coj2ModStatus>({ installed: false });
  const eventIdCounter = useRef(0);

  const applyModStatus = useCallback((result: Partial<Coj2ModStatus> & { success?: boolean }) => {
    setModStatus({
      installed: Boolean(result.installed),
      gameFound: Boolean(result.gameFound),
      engineDll: Boolean(result.engineDll),
      dllInstalled: Boolean(result.dllInstalled ?? result.installed),
      logExists: Boolean(result.logExists),
      sourceAvailable: result.sourceAvailable,
      missingFiles: result.missingFiles,
      gameDir: result.gameDir,
      logPath: result.logPath,
    });
    if (result.gameDir) {
      setGameDir(result.gameDir);
    }
  }, []);

  const fetchStatus = useCallback(async (preserveError = false) => {
    try {
      const result = await coj2Status();
      setStatus(result);
      if (!preserveError) {
        setError(result.error || null);
      }
    } catch (err) {
      if (!preserveError) {
        setError(err instanceof Error ? err.message : "Failed to get status");
      }
    }
  }, []);

  const fetchSettings = useCallback(async () => {
    try {
      const result = await coj2GetSettings();
      if (result.success) {
        if (result.solenoidRecoil) {
          setSolenoidRecoil(result.solenoidRecoil);
        }
        if (typeof result.vestGunFire === "boolean") {
          setVestGunFireState(result.vestGunFire);
        }
        if (result.gameDir) {
          setGameDir(result.gameDir);
        }
      }
    } catch (err) {
      console.error("Failed to load CoJ2 settings:", err);
    }
  }, []);

  const checkModInstalled = useCallback(async () => {
    try {
      const result = await coj2CheckModInstalled();
      if (result.success) {
        applyModStatus(result);
      }
    } catch (err) {
      console.error("Failed to check CoJ2 mod status:", err);
    }
  }, [applyModStatus]);

  const installMod = useCallback(
    async (options?: { pickFolder?: boolean }) => {
      setLoading(true);
      setError(null);
      setInstallMessage(null);
      try {
        const result = await coj2InstallMod(options);
        if (result.canceled) {
          return { success: false, canceled: true };
        }
        if (result.success) {
          applyModStatus(result);
          if (result.destination) {
            setGameDir(result.destination);
          }
          setInstallMessage(
            result.copiedFiles?.length
              ? `Installed ${result.copiedFiles.join(", ")} into the game folder. Click Start, then launch the game.`
              : "Install complete. Click Start, then launch the game."
          );
          await checkModInstalled();
          return { success: true, copiedFiles: result.copiedFiles };
        }
        setError(result.error || "Failed to install CoJ2 probe");
        return { success: false, error: result.error };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to install CoJ2 probe";
        setError(message);
        return { success: false, error: message };
      } finally {
        setLoading(false);
      }
    },
    [applyModStatus, checkModInstalled]
  );

  const browseGameDir = useCallback(async () => {
    // One-click: pick folder, then install the bundled probe immediately.
    return await installMod({ pickFolder: true });
  }, [installMod]);

  const detectGameDir = useCallback(async () => {
    setLoading(true);
    setError(null);
    setInstallMessage(null);
    try {
      const result = await coj2DetectGameDir();
      if (result.success && result.gameDir) {
        setGameDir(result.gameDir);
        // Auto-install bundled probe after detect when missing / always refresh copy.
        const installed = await coj2InstallMod();
        if (installed.success) {
          applyModStatus(installed);
          setInstallMessage(
            `Found game folder and installed dinput8.dll. Click Start, then launch the game.`
          );
        } else if (!installed.canceled) {
          setInstallMessage(`Found: ${result.gameDir}`);
          setError(installed.error || "Detected folder but probe install failed");
        }
        await checkModInstalled();
      } else {
        setError(result.error || "Could not auto-detect Bound in Blood");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Detect failed");
    } finally {
      setLoading(false);
    }
  }, [applyModStatus, checkModInstalled]);

  const openGameDir = useCallback(async () => {
    const result = await coj2OpenGameDir();
    if (!result.success) {
      setError(result.error || "Could not open game folder");
    }
  }, []);

  const openLog = useCallback(async () => {
    const result = await coj2OpenLog();
    if (!result.success) {
      setInstallMessage(result.error || "Log not available yet");
    }
  }, []);

  const launchGame = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await coj2LaunchGame();
      if (!result.success) {
        setError(result.error || "Failed to launch game");
      } else if (result.warning) {
        setInstallMessage(result.warning);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to launch game");
    } finally {
      setLoading(false);
    }
  }, []);

  const start = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await coj2Start();
      if (result.success) {
        await fetchStatus(true);
      } else {
        setError(result.error || "Failed to start CoJ2 integration");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start CoJ2 integration");
    } finally {
      setLoading(false);
    }
  }, [fetchStatus]);

  const stop = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await coj2Stop();
      if (result.success) {
        await fetchStatus(true);
      } else {
        setError(result.error || "Failed to stop CoJ2 integration");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to stop CoJ2 integration");
    } finally {
      setLoading(false);
    }
  }, [fetchStatus]);

  const clearEvents = useCallback(() => {
    setGameEvents([]);
  }, []);

  const setSolenoidRecoilSettings = useCallback(
    async (partial: Partial<SolenoidRecoilSettings>) => {
      const next = { ...solenoidRecoil, ...partial };
      setSolenoidRecoil(next);
      try {
        await coj2SetSolenoidRecoil(next);
      } catch (err) {
        console.error("Failed to save CoJ2 solenoid settings:", err);
      }
    },
    [solenoidRecoil]
  );

  const setVestGunFire = useCallback(async (enabled: boolean) => {
    setVestGunFireState(enabled);
    try {
      await coj2SetVestGunFire(enabled);
    } catch (err) {
      console.error("Failed to save CoJ2 vest gun-fire setting:", err);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await fetchSettings();
      await fetchStatus();
      await checkModInstalled();
    })();
  }, [fetchSettings, fetchStatus, checkModInstalled]);

  useEffect(() => {
    const unsubscribe = subscribeToDaemonEvents((event: DaemonEvent) => {
      if (event.event === "coj2_game_event") {
        eventIdCounter.current += 1;
        const gameEvent: Coj2GameEvent = {
          id: `coj2-${event.ts}-${eventIdCounter.current}`,
          type: event.event_type || "unknown",
          ts: event.ts || Date.now() / 1000,
          params: event.params || {},
        };
        setGameEvents((prev) => [gameEvent, ...prev].slice(0, MAX_EVENTS));
        fetchStatus(true);
      } else if (event.event === "coj2_started" || event.event === "coj2_stopped") {
        fetchStatus(true);
      }
    });
    return unsubscribe;
  }, [fetchStatus]);

  return {
    status,
    loading,
    error,
    installMessage,
    gameEvents,
    solenoidRecoil,
    setSolenoidRecoilSettings,
    vestGunFire,
    setVestGunFire,
    gameDir,
    modStatus,
    browseGameDir,
    detectGameDir,
    checkModInstalled,
    installMod,
    openGameDir,
    openLog,
    launchGame,
    start,
    stop,
    clearEvents,
  };
}
