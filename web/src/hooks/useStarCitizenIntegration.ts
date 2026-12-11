import { useState, useEffect, useCallback, useRef } from "react";
import {
  starcitizenStart,
  starcitizenStop,
  starcitizenStatus,
  starcitizenGetSettings,
  starcitizenSetSolenoidRecoil,
  starcitizenSetEnabledEvents,
  starcitizenSetTelemetryEndpoint,
  starcitizenBrowseGameFolder,
  starcitizenBrowseUserCfg,
  starcitizenCheckUserCfg,
  starcitizenPatchUserCfg,
  subscribeToDaemonEvents,
  StarCitizenStatus,
  StarCitizenUserCfgStatus,
  DaemonEvent,
  SolenoidRecoilSettings,
} from "../lib/bridgeApi";

export type StarCitizenGameEvent = {
  id: string;
  type: string;
  ts: number;
  params?: Record<string, unknown>;
};

export type StarCitizenEnabledEvents = Record<string, boolean>;

const MAX_EVENTS = 50;
const DEFAULT_SOLENOID: SolenoidRecoilSettings = {
  enabled: true,
  durationMs: 40,
};

export function useStarCitizenIntegration() {
  const [status, setStatus] = useState<StarCitizenStatus>({
    running: false,
    connected: false,
    events_received: 0,
    last_event_ts: null,
    last_event_type: null,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gameEvents, setGameEvents] = useState<StarCitizenGameEvent[]>([]);
  const [solenoidRecoil, setSolenoidRecoil] = useState<SolenoidRecoilSettings>(DEFAULT_SOLENOID);
  const [enabledEvents, setEnabledEvents] = useState<StarCitizenEnabledEvents | null>(null);
  const [telemetryHost, setTelemetryHost] = useState("127.0.0.1");
  const [telemetryPort, setTelemetryPort] = useState(2942);
  const [restartRequired, setRestartRequired] = useState(false);
  const [userCfgStatus, setUserCfgStatus] = useState<StarCitizenUserCfgStatus | null>(null);
  const [userCfgBusy, setUserCfgBusy] = useState(false);
  const [userCfgMessage, setUserCfgMessage] = useState<string | null>(null);
  const eventIdCounter = useRef(0);

  const fetchStatus = useCallback(async (preserveError = false) => {
    try {
      const result = await starcitizenStatus();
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
      const result = await starcitizenGetSettings();
      if (result.success) {
        if (result.solenoidRecoil) setSolenoidRecoil(result.solenoidRecoil);
        if (result.enabledEvents) setEnabledEvents(result.enabledEvents);
        if (result.telemetryHost) setTelemetryHost(result.telemetryHost);
        if (typeof result.telemetryPort === "number") setTelemetryPort(result.telemetryPort);
      }
    } catch (err) {
      console.error("Failed to load Star Citizen settings:", err);
    }
  }, []);

  const start = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await starcitizenStart();
      if (result.success) {
        setRestartRequired(false);
        await fetchStatus(true);
      } else {
        setError(result.error || "Failed to start Star Citizen integration");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start Star Citizen integration");
    } finally {
      setLoading(false);
    }
  }, [fetchStatus]);

  const stop = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await starcitizenStop();
      if (result.success) {
        await fetchStatus(true);
      } else {
        setError(result.error || "Failed to stop Star Citizen integration");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to stop Star Citizen integration");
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
        await starcitizenSetSolenoidRecoil(next);
        if (status.running) setRestartRequired(true);
      } catch (err) {
        console.error("Failed to save Star Citizen solenoid settings:", err);
      }
    },
    [solenoidRecoil, status.running]
  );

  const setEventEnabled = useCallback(
    async (eventType: string, enabled: boolean) => {
      const prev = enabledEvents || {};
      const next: StarCitizenEnabledEvents = { ...prev, [eventType]: enabled };
      setEnabledEvents(next);
      try {
        const result = await starcitizenSetEnabledEvents(next);
        if (!result.success) {
          setError(result.error || "Failed to save feedback settings");
        } else {
          setError(null);
          if (status.running) setRestartRequired(true);
        }
      } catch (err) {
        console.error("Failed to save Star Citizen enabled events:", err);
        setError(err instanceof Error ? err.message : "Failed to save feedback settings");
      }
    },
    [enabledEvents, status.running]
  );

  const saveTelemetryEndpoint = useCallback(
    async (host: string, port: number) => {
      setTelemetryHost(host);
      setTelemetryPort(port);
      try {
        const result = await starcitizenSetTelemetryEndpoint({ host, port });
        if (!result.success) {
          setError(result.error || "Failed to save telemetry endpoint");
        } else {
          setError(null);
          if (status.running) setRestartRequired(true);
        }
      } catch (err) {
        console.error("Failed to save Star Citizen telemetry endpoint:", err);
      }
    },
    [status.running]
  );

  const checkUserCfg = useCallback(async (targetPath?: string) => {
    setUserCfgBusy(true);
    try {
      const result = await starcitizenCheckUserCfg(targetPath);
      if (result.success) {
        setUserCfgStatus(result);
      } else if (result.error) {
        setUserCfgMessage(result.error);
      }
    } catch (err) {
      setUserCfgMessage(err instanceof Error ? err.message : "Failed to check user.cfg");
    } finally {
      setUserCfgBusy(false);
    }
  }, []);

  const browseGameFolder = useCallback(async () => {
    setUserCfgBusy(true);
    setUserCfgMessage(null);
    try {
      const result = await starcitizenBrowseGameFolder();
      if (result.canceled) return;
      if (result.success) {
        setUserCfgStatus(result);
      } else if (result.error) {
        setUserCfgMessage(result.error);
      }
    } catch (err) {
      setUserCfgMessage(err instanceof Error ? err.message : "Failed to select folder");
    } finally {
      setUserCfgBusy(false);
    }
  }, []);

  const browseUserCfg = useCallback(async () => {
    setUserCfgBusy(true);
    setUserCfgMessage(null);
    try {
      const result = await starcitizenBrowseUserCfg();
      if (result.canceled) return;
      if (result.success) {
        setUserCfgStatus(result);
      } else if (result.error) {
        setUserCfgMessage(result.error);
      }
    } catch (err) {
      setUserCfgMessage(err instanceof Error ? err.message : "Failed to select user.cfg");
    } finally {
      setUserCfgBusy(false);
    }
  }, []);

  const patchUserCfg = useCallback(async () => {
    setUserCfgBusy(true);
    setUserCfgMessage(null);
    try {
      const result = await starcitizenPatchUserCfg();
      if (result.success) {
        setUserCfgStatus(result);
        setUserCfgMessage(
          result.created
            ? "Created user.cfg with telemetry enabled. Restart Star Citizen if it is running."
            : "Patched user.cfg with telemetry enabled. Restart Star Citizen if it is running."
        );
      } else {
        setUserCfgMessage(result.error || "Failed to patch user.cfg");
      }
    } catch (err) {
      setUserCfgMessage(err instanceof Error ? err.message : "Failed to patch user.cfg");
    } finally {
      setUserCfgBusy(false);
    }
  }, []);

  useEffect(() => {
    fetchSettings();
    fetchStatus();
    checkUserCfg();
  }, [fetchSettings, fetchStatus, checkUserCfg]);

  useEffect(() => {
    const unsubscribe = subscribeToDaemonEvents((event: DaemonEvent) => {
      if (event.event === "starcitizen_game_event") {
        eventIdCounter.current += 1;
        const gameEvent: StarCitizenGameEvent = {
          id: `starcitizen-${event.ts}-${eventIdCounter.current}`,
          type: event.event_type || "unknown",
          ts: event.ts || Date.now() / 1000,
          params: { ...(event.params || {}) },
        };
        setGameEvents((prev) => [gameEvent, ...prev].slice(0, MAX_EVENTS));
        fetchStatus(true);
      } else if (event.event === "starcitizen_started" || event.event === "starcitizen_stopped") {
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
    telemetryHost,
    telemetryPort,
    saveTelemetryEndpoint,
    userCfgStatus,
    userCfgBusy,
    userCfgMessage,
    browseGameFolder,
    browseUserCfg,
    checkUserCfg,
    patchUserCfg,
    restartRequired,
    start,
    stop,
    clearEvents,
  };
}
