import { useState, useEffect, useCallback, useRef } from "react";
import {
  starcitizenStart,
  starcitizenStop,
  starcitizenStatus,
  starcitizenGetSettings,
  starcitizenSetSolenoidRecoil,
  starcitizenSetEnabledEvents,
  starcitizenSetTelemetryEndpoint,
  starcitizenSetTelemetryPassphrase,
  subscribeToDaemonEvents,
  StarCitizenStatus,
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
  const [telemetryPassphrase, setTelemetryPassphrase] = useState("");
  const [restartRequired, setRestartRequired] = useState(false);
  const eventIdCounter = useRef(0);

  const fetchStatus = useCallback(async (preserveError = false) => {
    try {
      const result = await starcitizenStatus();
      setStatus(result);
      if (!preserveError) {
        const statusError = result.error || null;
        // Older daemons stuffed host:port into status.message; that is not an error.
        const looksLikeEndpoint = Boolean(statusError && /^[^/\s]+:\d+$/.test(statusError));
        setError(looksLikeEndpoint ? null : statusError);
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
        if (typeof result.telemetryPassphrase === "string") {
          setTelemetryPassphrase(result.telemetryPassphrase);
        }
      }
    } catch (err) {
      console.error("Failed to load Star Citizen settings:", err);
    }
  }, []);

  const start = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const trimmed = telemetryPassphrase.trim();
      if (!trimmed) {
        setError(
          "Paste the Game Telemetry Passphrase from Star Citizen Options (Comms, FOIP, VR & Head Tracking)."
        );
        return;
      }
      if (trimmed.length > 128) {
        setError("Game Telemetry Passphrase must be at most 128 characters.");
        return;
      }
      if ([...trimmed].some((ch) => {
        const code = ch.charCodeAt(0);
        return code < 0x20 || code > 0x7e;
      })) {
        setError("Game Telemetry Passphrase may hold only printable ASCII characters.");
        return;
      }
      const saved = await starcitizenSetTelemetryPassphrase(telemetryPassphrase);
      if (!saved.success) {
        setError(saved.error || "Failed to save telemetry passphrase");
        return;
      }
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
  }, [fetchStatus, telemetryPassphrase]);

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

  const saveTelemetryPassphrase = useCallback(
    async (passphrase: string) => {
      setTelemetryPassphrase(passphrase);
      try {
        const result = await starcitizenSetTelemetryPassphrase(passphrase);
        if (!result.success) {
          setError(result.error || "Failed to save telemetry passphrase");
        } else {
          setError(null);
          if (typeof result.telemetryPassphrase === "string") {
            setTelemetryPassphrase(result.telemetryPassphrase);
          }
          if (status.running) setRestartRequired(true);
        }
      } catch (err) {
        console.error("Failed to save Star Citizen telemetry passphrase:", err);
      }
    },
    [status.running]
  );

  useEffect(() => {
    fetchSettings();
    fetchStatus();
  }, [fetchSettings, fetchStatus]);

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
    telemetryPassphrase,
    saveTelemetryPassphrase,
    restartRequired,
    start,
    stop,
    clearEvents,
  };
}
