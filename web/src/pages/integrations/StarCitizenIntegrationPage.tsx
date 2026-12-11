import {
  useStarCitizenIntegration,
  StarCitizenGameEvent,
} from "../../hooks/useStarCitizenIntegration";
import { GameIntegrationPage } from "../../components/GameIntegrationPage";
import { getIntegratedGame } from "../../data/integratedGames";
import type { GameEvent, EventDisplayInfo } from "../../types/integratedGames";

const game = getIntegratedGame("starcitizen")!;

const EVENT_DISPLAY_MAP: Record<string, EventDisplayInfo> = {
  actor_spawn: { label: "Spawn", icon: "✨", color: "text-slate-300" },
  actor_dead: { label: "Death", icon: "💀", color: "text-red-500" },
  actor_downed: { label: "Downed", icon: "🩹", color: "text-red-400" },
  actor_respawn: { label: "Respawn", icon: "♻️", color: "text-emerald-400" },
  actor_enter_seat: { label: "Enter Seat", icon: "💺", color: "text-sky-300" },
  actor_leave_seat: { label: "Leave Seat", icon: "🚪", color: "text-sky-400" },
  player_damage: { label: "Player Damage", icon: "💥", color: "text-orange-400" },
  low_health: { label: "Low Health", icon: "❤️", color: "text-pink-400" },
  low_oxygen: { label: "Low Oxygen", icon: "🫁", color: "text-cyan-400" },
  heartbeat: { label: "Heartbeat", icon: "💓", color: "text-rose-400" },
  radiation: { label: "Radiation", icon: "☢️", color: "text-lime-400" },
  ship_damage: { label: "Ship Hull Hit", icon: "🚀", color: "text-orange-500" },
  shield_damage: { label: "Shield Hit", icon: "🛡️", color: "text-blue-400" },
  shield_face_hit: { label: "Shield Face Hit", icon: "🧭", color: "text-indigo-400" },
  boost: { label: "Boost", icon: "🔥", color: "text-amber-400" },
  g_force: { label: "G-Force", icon: "📉", color: "text-violet-400" },
  gunfire: { label: "FPS Gunfire", icon: "🔫", color: "text-yellow-400" },
  ship_gunfire: { label: "Ship / Turret Gunfire", icon: "🛸", color: "text-yellow-300" },
  stick_shaker: { label: "Stick Shaker", icon: "🎛️", color: "text-stone-300" },
  quantum_travel: { label: "Quantum Travel", icon: "🌌", color: "text-purple-400" },
  annunciator_warning: { label: "Warning Light", icon: "⚠️", color: "text-amber-300" },
};

const EFFECT_TOGGLE_ORDER: string[] = [
  "gunfire",
  "ship_gunfire",
  "player_damage",
  "ship_damage",
  "shield_damage",
  "shield_face_hit",
  "actor_dead",
  "actor_downed",
  "actor_respawn",
  "actor_spawn",
  "actor_enter_seat",
  "actor_leave_seat",
  "low_health",
  "low_oxygen",
  "heartbeat",
  "radiation",
  "boost",
  "g_force",
  "stick_shaker",
  "quantum_travel",
  "annunciator_warning",
];

const EVENT_TOGGLE_HINTS: Record<string, string> = {
  gunfire: "On-foot / EVA + Recoil Link",
  ship_gunfire: "Seated pilot/gunner + Recoil Link",
  player_damage: "Health drop",
  ship_damage: "Hull health drop",
  shield_damage: "Overall shields",
  shield_face_hit: "Directional face drop",
  actor_dead: "Discrete death event",
  actor_downed: "Discrete downed event",
  boost: "Thruster boost",
  g_force: "High G-meter",
  stick_shaker: "FFB stick shaker channel",
  quantum_travel: "QT aligning / traveling",
};

function formatEventDetails(event: GameEvent): string {
  const params = event.params as {
    intensity?: number;
    amount?: number;
    source?: string;
    face?: number;
    annunciator?: string;
    state?: string;
  };
  const parts: string[] = [];
  if (params?.source) parts.push(params.source);
  if (typeof params?.face === "number") parts.push(`face ${params.face}`);
  if (params?.annunciator) parts.push(params.annunciator);
  if (params?.state) parts.push(params.state);
  if (typeof params?.amount === "number") parts.push(`${Math.round(params.amount * 100)}%`);
  if (typeof params?.intensity === "number") {
    parts.push(`${Math.round(params.intensity * 100)}%`);
  }
  return parts.join(" ");
}

export function StarCitizenIntegrationPage() {
  const {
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
  } = useStarCitizenIntegration();

  const events: GameEvent[] = gameEvents.map((e: StarCitizenGameEvent) => ({
    id: e.id,
    type: e.type,
    ts: e.ts,
    params: e.params,
  }));

  const configurationPanel = (
    <div className="space-y-4">
      <div className="rounded-lg bg-slate-800/60 p-4 ring-1 ring-white/10 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-medium text-slate-200">Star Citizen user.cfg</h4>
            <p className="text-xs text-slate-500">
              Select your LIVE/PTU folder or <code className="bg-slate-900 px-1 rounded">user.cfg</code>{" "}
              to check or enable <code className="bg-slate-900 px-1 rounded">grpc.client.server.enabled = 1</code>
            </p>
          </div>
          {userCfgStatus?.userCfgPath ? (
            userCfgStatus.telemetryEnabled ? (
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30">
                Telemetry enabled
              </span>
            ) : !userCfgStatus.fileExists ? (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 ring-1 ring-amber-500/30">
                user.cfg not found
              </span>
            ) : userCfgStatus.hasKey ? (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 ring-1 ring-amber-500/30">
                Telemetry disabled ({userCfgStatus.currentValue})
              </span>
            ) : (
              <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 ring-1 ring-amber-500/30">
                Telemetry key missing
              </span>
            )
          ) : (
            <span className="rounded-full bg-slate-700/60 px-2.5 py-1 text-xs font-medium text-slate-300">
              Not selected
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={userCfgBusy}
            onClick={() => void browseGameFolder()}
            className="rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-white transition-colors"
          >
            Select Star Citizen Folder
          </button>
          <button
            type="button"
            disabled={userCfgBusy}
            onClick={() => void browseUserCfg()}
            className="rounded-lg bg-slate-700 hover:bg-slate-600 disabled:opacity-50 px-3 py-1.5 text-xs font-medium text-white transition-colors"
          >
            Select user.cfg
          </button>
          <button
            type="button"
            disabled={userCfgBusy || !userCfgStatus?.userCfgPath}
            onClick={() => void checkUserCfg()}
            className="rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors"
          >
            Re-check
          </button>
          <button
            type="button"
            disabled={
              userCfgBusy || !userCfgStatus?.userCfgPath || Boolean(userCfgStatus?.telemetryEnabled)
            }
            onClick={() => void patchUserCfg()}
            className="rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 px-3 py-1.5 text-xs font-medium text-white transition-colors"
          >
            {userCfgStatus?.fileExists ? "Patch user.cfg" : "Create & Patch user.cfg"}
          </button>
        </div>

        {userCfgStatus?.userCfgPath && (
          <div className="text-xs text-slate-400 font-mono break-all bg-slate-900/60 rounded px-2.5 py-1.5 border border-slate-700/50">
            {userCfgStatus.userCfgPath}
          </div>
        )}

        {userCfgMessage && (
          <div className="text-xs text-emerald-300 bg-emerald-950/40 border border-emerald-700/40 rounded px-2.5 py-1.5">
            {userCfgMessage}
          </div>
        )}
      </div>

      <div className="rounded-lg bg-slate-800/60 p-4 ring-1 ring-white/10 space-y-3">
        <h4 className="text-sm font-medium text-slate-200">Telemetry endpoint</h4>
        <p className="text-xs text-slate-500">
          Enable in LIVE/PTU <code className="bg-slate-900 px-1 rounded">user.cfg</code>:{" "}
          <code className="bg-slate-900 px-1 rounded">grpc.client.server.enabled = 1</code>
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs text-slate-400">Host</span>
            <input
              type="text"
              value={telemetryHost}
              onChange={(e) => void saveTelemetryEndpoint(e.target.value, telemetryPort)}
              className="w-full rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-slate-400">Port</span>
            <input
              type="number"
              min={1}
              max={65535}
              value={telemetryPort}
              onChange={(e) =>
                void saveTelemetryEndpoint(
                  telemetryHost,
                  Math.max(1, Math.min(65535, Number(e.target.value) || 2942))
                )
              }
              className="w-full rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-sm text-white"
            />
          </label>
        </div>
        {status.running && (
          <div className="text-xs text-slate-400">
            Stream:{" "}
            <span className={status.connected ? "text-emerald-400" : "text-amber-400"}>
              {status.connected ? "connected" : "waiting / reconnecting"}
            </span>
          </div>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-slate-200">Solenoid / Recoil Link</h3>
          <span className="text-xs text-slate-500">FPS + ship gunfire</span>
        </div>
        <label className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-slate-900/40 border border-slate-700/40 px-3 py-2">
          <div className="min-w-0">
            <div className="text-sm text-slate-200">Pulse recoil on gunfire</div>
            <div className="text-xs text-slate-500">
              Uses Recoil Link when connected, otherwise USB LC relay
            </div>
          </div>
          <input
            type="checkbox"
            checked={solenoidRecoil.enabled}
            onChange={(e) => void setSolenoidRecoilSettings({ enabled: e.target.checked })}
            className="h-4 w-4"
          />
        </label>
        <label className="mt-2 block space-y-1.5 max-w-xs">
          <span className="text-xs text-slate-400">
            Base pulse (ms): {solenoidRecoil.durationMs}
          </span>
          <input
            type="range"
            min={25}
            max={120}
            value={solenoidRecoil.durationMs}
            onChange={(e) =>
              void setSolenoidRecoilSettings({
                durationMs: Math.max(25, Math.min(120, Number(e.target.value) || 40)),
              })
            }
            className="w-full"
          />
        </label>
      </div>

      <div className="pt-2 border-t border-slate-700/60">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-slate-200">Haptics (per-event)</h3>
          <span className="text-xs text-slate-500">Multiple checkboxes · defaults ON</span>
        </div>

        {restartRequired && status.running && (
          <div className="mt-3 rounded-lg bg-amber-900/20 border border-amber-700/30 px-3 py-2 text-xs text-amber-200">
            Settings saved. Stop and Start the integration to apply changes.
          </div>
        )}

        {!enabledEvents ? (
          <p className="mt-3 text-sm text-slate-500">Loading settings…</p>
        ) : (
          <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
            {EFFECT_TOGGLE_ORDER.map((eventType) => {
              const checked = Boolean(enabledEvents[eventType]);
              const label = EVENT_DISPLAY_MAP[eventType]?.label || eventType;
              const hint = EVENT_TOGGLE_HINTS[eventType];
              return (
                <label
                  key={eventType}
                  className="flex items-center justify-between gap-3 rounded-lg bg-slate-900/40 border border-slate-700/40 px-3 py-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm text-slate-200 truncate">{label}</div>
                    <div className="text-xs text-slate-500 font-mono truncate">
                      {hint || eventType}
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={(e) => void setEventEnabled(eventType, e.target.checked)}
                    className="h-4 w-4"
                  />
                </label>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );

  const setupGuide = (
    <div className="space-y-3 text-sm text-slate-400">
      <p className="text-slate-300">
        Star Citizen streams local telemetry. <strong className="text-slate-200">TSC Haptics</strong>{" "}
        Star Citizen reads that stream — no Game.log watcher and no external mod.
      </p>
      <ol className="list-decimal list-outside ml-4 space-y-2">
        <li>
          Add <code className="bg-slate-800 px-1 rounded">grpc.client.server.enabled = 1</code> to
          LIVE/PTU <code className="bg-slate-800 px-1 rounded">user.cfg</code>.
        </li>
        <li>
          Confirm the game opens a listener (default{" "}
          <code className="bg-slate-800 px-1 rounded">127.0.0.1:2942</code>).
        </li>
        <li>Start the TSC Haptics daemon, click Start here, then play.</li>
      </ol>
    </div>
  );

  const additionalStats = status.connected ? (
    <div className="rounded-lg bg-emerald-900/20 px-4 py-2 text-sm text-emerald-300">
      Telemetry connected
    </div>
  ) : status.running ? (
    <div className="rounded-lg bg-amber-900/20 px-4 py-2 text-sm text-amber-200">
      Waiting for telemetry port
    </div>
  ) : null;

  return (
    <GameIntegrationPage
      game={game}
      status={{
        running: status.running,
        events_received: status.events_received,
        last_event_ts: status.last_event_ts,
        last_event_type: status.last_event_type,
      }}
      loading={loading}
      error={error}
      events={events}
      eventDisplayMap={EVENT_DISPLAY_MAP}
      onStart={start}
      onStop={stop}
      onClearEvents={clearEvents}
      formatEventDetails={formatEventDetails}
      configurationPanel={configurationPanel}
      setupGuide={setupGuide}
      additionalStats={additionalStats}
    />
  );
}
