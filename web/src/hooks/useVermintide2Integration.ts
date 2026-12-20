import { useState, useEffect, useCallback, useRef } from "react";
import {
  vermintide2Start,
  vermintide2Stop,
  vermintide2Status,
  vermintide2GetSettings,
  vermintide2SetSolenoidRecoil,
  vermintide2SetEnabledEvents,
  vermintide2BrowseGameDir,
  vermintide2CheckModInstalled,
  vermintide2InstallMod,
  subscribeToDaemonEvents,
  Vermintide2Status,
  DaemonEvent,
  SolenoidRecoilSettings,
} from "../lib/bridgeApi";

export type Vermintide2GameEvent = {
  id: string;
  type: string;
  ts: number;
  params?: Record<string, unknown>;
};

export type Vermintide2EnabledEvents = Record<string, boolean>;

const MAX_EVENTS = 50;
const DEFAULT_SOLENOID: SolenoidRecoilSettings = {
  enabled: true,
  durationMs: 40,
};

export function useVermintide2Integration() {
  const [status, setStatus] = useState<Vermintide2Status>({
    running: false,
    events_received: 0,
    last_event_ts: null,
    last_event_type: null,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gameEvents, setGameEvents] = useState<Vermintide2GameEvent[]>([]);
  const [solenoidRecoil, setSolenoidRecoil] = useState<SolenoidRecoilSettings>(DEFAULT_SOLENOID);
  const [enabledEvents, setEnabledEvents] = useState<Vermintide2EnabledEvents | null>(null);
  const [restartRequired, setRestartRequired] = useState(false);
  const [gameDir, setGameDir] = useState("");
  const [modStatus, setModStatus] = useState<{
    installed: boolean;
    gameInstalled?: boolean;
    vmfInstalled?: boolean;
    modInstalled?: boolean;
    sourceAvailable?: boolean;
    missingFiles?: string[];
    gameDir?: string;
  }>({ installed: false });
  const eventIdCounter = useRef(0);

  const fetchStatus = useCallback(async (preserveError = false) => {
    try {
      const result = await vermintide2Status();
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
      const result = await vermintide2GetSettings();
      if (result.success) {
        if (result.solenoidRecoil) {
          setSolenoidRecoil(result.solenoidRecoil);
        }
        if (result.enabledEvents) {
          setEnabledEvents(result.enabledEvents);
        }
        if (result.gameDir) {
          setGameDir(result.gameDir);
        }
      }
    } catch (err) {
      console.error("Failed to load Vermintide 2 settings:", err);
    }
  }, []);

  const checkModInstalled = useCallback(async () => {
    try {
      const result = await vermintide2CheckModInstalled();
      if (result.success) {
        setModStatus({
          installed: Boolean(result.installed),
          gameInstalled: Boolean(result.gameInstalled),
          vmfInstalled: Boolean(result.vmfInstalled),
          modInstalled: Boolean(result.modInstalled),
          sourceAvailable: result.sourceAvailable,
          missingFiles: result.missingFiles,
          gameDir: result.gameDir,
        });
      }
    } catch (err) {
      console.error("Failed to check Vermintide 2 mod status:", err);
    }
  }, []);

  const browseGameDir = useCallback(async () => {
    try {
      const result = await vermintide2BrowseGameDir();
      if (result.success && result.gameDir) {
        setGameDir(result.gameDir);
        await checkModInstalled();
      }
    } catch (err) {
      console.error("Failed to browse Vermintide 2 game dir:", err);
    }
  }, [checkModInstalled]);

  const installMod = useCallback(async () => {
    setLoading(true);
    try {
      const result = await vermintide2InstallMod();
      await checkModInstalled();
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to install Vermintide 2 mod";
      setError(message);
      return { success: false, error: message };
    } finally {
      setLoading(false);
    }
  }, [checkModInstalled]);

  const start = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await vermintide2Start();
      if (result.success) {
        setRestartRequired(false);
        await fetchStatus(true);
      } else {
        setError(result.error || "Failed to start Vermintide 2 integration");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start Vermintide 2 integration");
    } finally {
      setLoading(false);
    }
  }, [fetchStatus]);

  const stop = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await vermintide2Stop();
      if (result.success) {
        await fetchStatus(true);
      } else {
        setError(result.error || "Failed to stop Vermintide 2 integration");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to stop Vermintide 2 integration");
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
        await vermintide2SetSolenoidRecoil(next);
        if (status.running) setRestartRequired(true);
      } catch (err) {
        console.error("Failed to save Vermintide 2 solenoid settings:", err);
      }
    },
    [solenoidRecoil, status.running]
  );

  const setEventEnabled = useCallback(
    async (eventType: string, enabled: boolean) => {
      const prev = enabledEvents || {};
      const next: Vermintide2EnabledEvents = { ...prev, [eventType]: enabled };
      setEnabledEvents(next);
      try {
        const result = await vermintide2SetEnabledEvents(next);
        if (!result.success) {
          setError(result.error || "Failed to save feedback settings");
        } else {
          setError(null);
          if (status.running) setRestartRequired(true);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to save feedback settings");
      }
    },
    [enabledEvents, status.running]
  );

  useEffect(() => {
    fetchSettings();
    fetchStatus();
    checkModInstalled();
  }, [fetchSettings, fetchStatus, checkModInstalled]);

  useEffect(() => {
    const unsubscribe = subscribeToDaemonEvents((event: DaemonEvent) => {
      if (event.event === "vermintide2_game_event") {
        eventIdCounter.current += 1;
        const gameEvent: Vermintide2GameEvent = {
          id: `vermintide2-${event.ts}-${eventIdCounter.current}`,
          type: event.event_type || "unknown",
          ts: event.ts || Date.now() / 1000,
          params: {
            ...(event.params || {}),
            ...(event.hand ? { hand: event.hand } : {}),
          },
        };
        setGameEvents((prev) => [gameEvent, ...prev].slice(0, MAX_EVENTS));
        fetchStatus(true);
      } else if (event.event === "vermintide2_started" || event.event === "vermintide2_stopped") {
        fetchStatus(true);
      }
    });
    return unsubscribe;
  }, [fetchStatus]);

  return {
    status,
    loading,
    error,
    gameEvents,
    solenoidRecoil,
    setSolenoidRecoilSettings,
    enabledEvents,
    setEventEnabled,
    restartRequired,
    gameDir,
    modStatus,
    browseGameDir,
    installMod,
    checkModInstalled,
    start,
    stop,
    clearEvents,
  };
}
