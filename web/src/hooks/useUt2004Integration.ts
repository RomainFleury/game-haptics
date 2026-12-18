import { useState, useEffect, useCallback, useRef } from "react";
import {
  ut2004Start,
  ut2004Stop,
  ut2004Status,
  ut2004GetSettings,
  ut2004SetSolenoidRecoil,
  ut2004SetEnabledEvents,
  ut2004BrowseGameDir,
  ut2004CheckModInstalled,
  ut2004InstallMod,
  ut2004DetectGameDir,
  ut2004OpenGameDir,
  ut2004LaunchGame,
  subscribeToDaemonEvents,
  Ut2004Status,
  DaemonEvent,
  SolenoidRecoilSettings,
} from "../lib/bridgeApi";

export type Ut2004GameEvent = {
  id: string;
  type: string;
  ts: number;
  params?: Record<string, unknown>;
};

export type Ut2004ModStatus = {
  installed: boolean;
  gameFound?: boolean;
  gameFolderValid?: boolean;
  packageInstalled?: boolean;
  inputClassPatched?: boolean;
  inputClassConflict?: boolean;
  conflictClass?: string | null;
  uccPresent?: boolean;
  compileRequired?: boolean;
  uccMissing?: boolean;
  userIniExists?: boolean;
  backupExists?: boolean;
  sourceAvailable?: boolean;
  missingFiles?: string[];
  gameDir?: string | null;
};

export type Ut2004EnabledEvents = Record<string, boolean>;

const MAX_EVENTS = 50;
const DEFAULT_SOLENOID: SolenoidRecoilSettings = { enabled: true, durationMs: 40 };

export function useUt2004Integration() {
  const [status, setStatus] = useState<Ut2004Status>({
    running: false,
    events_received: 0,
    last_event_ts: null,
    last_event_type: null,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [installMessage, setInstallMessage] = useState<string | null>(null);
  const [gameEvents, setGameEvents] = useState<Ut2004GameEvent[]>([]);
  const [solenoidRecoil, setSolenoidRecoil] = useState<SolenoidRecoilSettings>(DEFAULT_SOLENOID);
  const [enabledEvents, setEnabledEvents] = useState<Ut2004EnabledEvents | null>(null);
  const [restartRequired, setRestartRequired] = useState(false);
  const [gameDir, setGameDir] = useState("");
  const [modStatus, setModStatus] = useState<Ut2004ModStatus>({ installed: false });
  const eventIdCounter = useRef(0);

  const applyModStatus = useCallback((result: Partial<Ut2004ModStatus> & { success?: boolean }) => {
    setModStatus({
      installed: Boolean(result.installed),
      gameFound: Boolean(result.gameFound ?? result.gameFolderValid),
      gameFolderValid: Boolean(result.gameFolderValid ?? result.gameFound),
      packageInstalled: Boolean(result.packageInstalled),
      inputClassPatched: Boolean(result.inputClassPatched),
      inputClassConflict: Boolean(result.inputClassConflict),
      conflictClass: result.conflictClass ?? null,
      uccPresent: Boolean(result.uccPresent),
      compileRequired: Boolean(result.compileRequired),
      uccMissing: Boolean(result.uccMissing),
      userIniExists: Boolean(result.userIniExists),
      backupExists: Boolean(result.backupExists),
      sourceAvailable: result.sourceAvailable,
      missingFiles: result.missingFiles,
      gameDir: result.gameDir,
    });
    if (result.gameDir) {
      setGameDir(result.gameDir);
    }
  }, []);

  const fetchStatus = useCallback(async (preserveError = false) => {
    try {
      const result = await ut2004Status();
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
      const result = await ut2004GetSettings();
      if (result.success) {
        if (result.solenoidRecoil) setSolenoidRecoil(result.solenoidRecoil);
        if (result.enabledEvents) setEnabledEvents(result.enabledEvents);
        if (result.gameDir) setGameDir(result.gameDir);
      }
    } catch (err) {
      console.error("Failed to load UT2004 settings:", err);
    }
  }, []);

  const checkModInstalled = useCallback(async () => {
    try {
      const result = await ut2004CheckModInstalled();
      if (result.success) {
        applyModStatus(result);
      }
    } catch (err) {
      console.error("Failed to check UT2004 mod status:", err);
    }
  }, [applyModStatus]);

  const installMod = useCallback(
    async (options?: { pickFolder?: boolean }) => {
      setLoading(true);
      setError(null);
      setInstallMessage(null);
      try {
        const result = await ut2004InstallMod(options);
        if (result.canceled) {
          return { success: false, canceled: true };
        }
        applyModStatus(result);
        if (result.destination) {
          setGameDir(result.destination);
        }
        if (result.success) {
          const copied = result.copiedFiles?.length
            ? `Installed ${result.copiedFiles.join(", ")}.`
            : "Install complete.";
          setInstallMessage(
            result.warning ? `${copied} ${result.warning}` : `${copied} Click Start, then launch the game.`
          );
          await checkModInstalled();
          return { success: true, copiedFiles: result.copiedFiles, warning: result.warning };
        }
        setError(result.error || "Failed to install UT2004 package");
        return { success: false, error: result.error };
      } catch (err) {
        const message = err instanceof Error ? err.message : "Failed to install UT2004 package";
        setError(message);
        return { success: false, error: message };
      } finally {
        setLoading(false);
      }
    },
    [applyModStatus, checkModInstalled]
  );

  const browseGameDir = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await ut2004BrowseGameDir();
      if (result.success && result.gameDir) {
        setGameDir(result.gameDir);
        await checkModInstalled();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Browse failed");
    } finally {
      setLoading(false);
    }
  }, [checkModInstalled]);

  const detectGameDir = useCallback(async () => {
    setLoading(true);
    setError(null);
    setInstallMessage(null);
    try {
      const result = await ut2004DetectGameDir();
      if (result.success && result.gameDir) {
        setGameDir(result.gameDir);
        setInstallMessage(`Found: ${result.gameDir}`);
        await checkModInstalled();
      } else {
        setError(result.error || "Could not auto-detect UT2004");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Detect failed");
    } finally {
      setLoading(false);
    }
  }, [checkModInstalled]);

  const openGameDir = useCallback(async () => {
    const result = await ut2004OpenGameDir();
    if (!result.success) {
      setError(result.error || "Could not open game folder");
    }
  }, []);

  const launchGame = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await ut2004LaunchGame();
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
      const result = await ut2004Start();
      if (result.success) {
        setRestartRequired(false);
        await fetchStatus(true);
      } else {
        setError(result.error || "Failed to start UT2004 integration");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start UT2004 integration");
    } finally {
      setLoading(false);
    }
  }, [fetchStatus]);

  const stop = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await ut2004Stop();
      if (result.success) {
        await fetchStatus(true);
      } else {
        setError(result.error || "Failed to stop UT2004 integration");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to stop UT2004 integration");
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
        await ut2004SetSolenoidRecoil(next);
        if (status.running) setRestartRequired(true);
      } catch (err) {
        console.error("Failed to save UT2004 solenoid settings:", err);
      }
    },
    [solenoidRecoil, status.running]
  );

  const setEventEnabled = useCallback(
    async (eventType: string, enabled: boolean) => {
      const prev = enabledEvents || {};
      const next: Ut2004EnabledEvents = { ...prev, [eventType]: enabled };
      setEnabledEvents(next);
      try {
        const result = await ut2004SetEnabledEvents(next);
        if (!result.success) {
          setError(result.error || "Failed to save feedback settings");
        } else {
          setError(null);
          if (status.running) setRestartRequired(true);
        }
      } catch (err) {
        console.error("Failed to save UT2004 enabled events:", err);
        setError(err instanceof Error ? err.message : "Failed to save feedback settings");
      }
    },
    [enabledEvents, status.running]
  );

  useEffect(() => {
    void (async () => {
      await fetchSettings();
      await fetchStatus();
      await checkModInstalled();
    })();
  }, [fetchSettings, fetchStatus, checkModInstalled]);

  useEffect(() => {
    const unsubscribe = subscribeToDaemonEvents((event: DaemonEvent) => {
      if (event.event === "ut2004_game_event") {
        eventIdCounter.current += 1;
        const gameEvent: Ut2004GameEvent = {
          id: `ut2004-${event.ts}-${eventIdCounter.current}`,
          type: event.event_type || "unknown",
          ts: event.ts || Date.now() / 1000,
          params: event.params || {},
        };
        setGameEvents((prev) => [gameEvent, ...prev].slice(0, MAX_EVENTS));
        fetchStatus(true);
      } else if (event.event === "ut2004_started" || event.event === "ut2004_stopped") {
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
    enabledEvents,
    setEventEnabled,
    restartRequired,
    gameDir,
    modStatus,
    browseGameDir,
    detectGameDir,
    checkModInstalled,
    installMod,
    openGameDir,
    launchGame,
    start,
    stop,
    clearEvents,
  };
}
