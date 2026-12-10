import { useCallback, useEffect, useState } from "react";

export interface Mafia3ModStatus {
  installed: boolean;
  gameFound?: boolean;
  asiLoader?: boolean;
  scriptHook?: boolean;
  luaInstalled?: boolean;
  legacyProbe?: boolean;
  sourceAvailable?: boolean;
  missing?: string[];
  gameDir?: string | null;
  scriptHookUrl?: string;
  asiLoaderUrl?: string;
}

export interface Mafia3GameEvent {
  id: string;
  type: string;
  ts: number;
  params?: Record<string, unknown>;
}

const DEFAULT_ENABLED: Record<string, boolean> = {
  gun_fire: true,
  reload: true,
  grenade: true,
  medkit: true,
  death: true,
  critical: true,
  armor_hit: true,
  crash: true,
};

export function useMafia3Integration() {
  const [status, setStatus] = useState({
    running: false,
    events_received: 0,
    last_event_ts: null as number | null,
    last_event_type: null as string | null,
    log_path: null as string | null,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gameEvents, setGameEvents] = useState<Mafia3GameEvent[]>([]);
  const [gameDir, setGameDir] = useState("");
  const [modStatus, setModStatus] = useState<Mafia3ModStatus>({ installed: false });
  const [installMessage, setInstallMessage] = useState<string | null>(null);
  const [enabledEvents, setEnabledEvents] = useState<Record<string, boolean>>(DEFAULT_ENABLED);
  const [solenoidRecoil, setSolenoidRecoil] = useState({ enabled: true, durationMs: 40 });

  const refreshStatus = useCallback(async () => {
    try {
      // @ts-ignore vestBridge is injected by the Electron preload
      const result = await window.vestBridge?.mafia3Status?.();
      if (result) {
        setStatus({
          running: Boolean(result.running),
          events_received: result.events_received || 0,
          last_event_ts: result.last_event_ts ?? null,
          last_event_type: result.last_event_type ?? null,
          log_path: result.log_path ?? null,
        });
        if (result.error) setError(result.error);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Status failed";
      setError(message);
    }
  }, []);

  const checkModInstalled = useCallback(async () => {
    try {
      // @ts-ignore vestBridge is injected by the Electron preload
      const result = await window.vestBridge?.mafia3CheckModInstalled?.();
      if (result) setModStatus(result);
      return result;
    } catch (err) {
      console.error("Mafia III mod check failed", err);
      return null;
    }
  }, []);

  const loadSettings = useCallback(async () => {
    try {
      // @ts-ignore vestBridge is injected by the Electron preload
      const result = await window.vestBridge?.mafia3GetSettings?.();
      if (!result?.success) return;
      if (result.gameDir) setGameDir(result.gameDir);
      if (result.enabledEvents) setEnabledEvents(result.enabledEvents);
      if (result.solenoidRecoil) setSolenoidRecoil(result.solenoidRecoil);
      if (result.modStatus) setModStatus(result.modStatus);
    } catch (err) {
      console.error("Mafia III settings failed", err);
    }
  }, []);

  const browseGameDir = useCallback(async () => {
    // @ts-ignore vestBridge is injected by the Electron preload
    const result = await window.vestBridge?.mafia3BrowseGameDir?.();
    if (result?.success && result.gameDir) {
      setGameDir(result.gameDir);
      if (result.modStatus) setModStatus(result.modStatus);
    }
  }, []);

  const installMod = useCallback(async () => {
    setLoading(true);
    setError(null);
    setInstallMessage(null);
    try {
      // @ts-ignore vestBridge is injected by the Electron preload
      const result = await window.vestBridge?.mafia3InstallMod?.();
      if (result?.success) {
        setModStatus(result);
        setInstallMessage(result.warning || "Installed.");
      } else {
        setError(result?.error || "Install failed");
      }
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : "Install failed";
      setError(message);
      return { success: false, error: message };
    } finally {
      setLoading(false);
    }
  }, []);

  const start = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // @ts-ignore vestBridge is injected by the Electron preload
      const result = await window.vestBridge?.mafia3Start?.();
      if (!result?.success) setError(result?.error || "Could not start");
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start");
    } finally {
      setLoading(false);
    }
  }, [refreshStatus]);

  const stop = useCallback(async () => {
    setLoading(true);
    try {
      // @ts-ignore vestBridge is injected by the Electron preload
      await window.vestBridge?.mafia3Stop?.();
      await refreshStatus();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not stop");
    } finally {
      setLoading(false);
    }
  }, [refreshStatus]);

  const setEventEnabled = useCallback(async (eventType: string, enabled: boolean) => {
    const next = { ...enabledEvents, [eventType]: enabled };
    setEnabledEvents(next);
    // @ts-ignore vestBridge is injected by the Electron preload
    await window.vestBridge?.mafia3SetSettings?.({ enabledEvents: next });
  }, [enabledEvents]);

  const setSolenoidRecoilSettings = useCallback(async (partial: { enabled?: boolean; durationMs?: number }) => {
    const next = { ...solenoidRecoil, ...partial };
    setSolenoidRecoil(next);
    // @ts-ignore vestBridge is injected by the Electron preload
    await window.vestBridge?.mafia3SetSettings?.({ solenoidRecoil: next });
  }, [solenoidRecoil]);

  useEffect(() => {
    loadSettings();
    refreshStatus();
    checkModInstalled();
  }, [loadSettings, refreshStatus, checkModInstalled]);

  useEffect(() => {
    // @ts-ignore vestBridge is injected by the Electron preload
    const bridge = window.vestBridge;
    if (!bridge?.onDaemonEvent) return;
    const onEvent = (event: { event?: string; event_type?: string; params?: Record<string, unknown>; ts?: number }) => {
      if (event.event === "mafia3_game_event") {
        const entry: Mafia3GameEvent = {
          id: `mafia3-${event.ts || Date.now()}-${event.event_type}`,
          type: event.event_type || "unknown",
          ts: event.ts || Date.now() / 1000,
          params: event.params,
        };
        setGameEvents((prev) => [entry, ...prev].slice(0, 50));
        refreshStatus();
      } else if (event.event === "mafia3_started" || event.event === "mafia3_stopped") {
        refreshStatus();
      }
    };
    const unsubscribe = bridge.onDaemonEvent(onEvent);
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, [refreshStatus]);

  return {
    status,
    loading,
    error,
    gameEvents,
    gameDir,
    modStatus,
    installMessage,
    enabledEvents,
    solenoidRecoil,
    start,
    stop,
    clearEvents: () => setGameEvents([]),
    browseGameDir,
    checkModInstalled,
    installMod,
    setEventEnabled,
    setSolenoidRecoilSettings,
  };
}
