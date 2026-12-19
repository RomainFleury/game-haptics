import { useState } from "react";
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
    telemetryPassphrase,
    saveTelemetryPassphrase,
    restartRequired,
    start,
    stop,
    clearEvents,
  } = useStarCitizenIntegration();
  const [showPassphrase, setShowPassphrase] = useState(false);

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
            <h4 className="text-sm font-medium text-slate-200">Game Telemetry Passphrase</h4>
            <p className="text-xs text-slate-500">
              In Star Citizen, open Options &gt; Comms, FOIP, VR &amp; Head Tracking,
              set Game Telemetry to Yes, then copy Game Telemetry Passphrase here.
              The passphrase is up to 128 printable ASCII characters. TSC Haptics
              only reads TelemetryStream.
            </p>
          </div>
          {telemetryPassphrase.trim() ? (
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300 ring-1 ring-emerald-500/30">
              Passphrase saved
            </span>
          ) : (
            <span className="rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 ring-1 ring-amber-500/30">
              Passphrase needed
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type={showPassphrase ? "text" : "password"}
            value={telemetryPassphrase}
            onChange={(e) => void saveTelemetryPassphrase(e.target.value)}
            placeholder="Paste Game Telemetry Passphrase"
            autoComplete="off"
            spellCheck={false}
            maxLength={128}
            className="min-w-[16rem] flex-1 rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-sm text-white"
          />
          <button
            type="button"
            onClick={() => setShowPassphrase((prev) => !prev)}
            className="rounded-lg bg-slate-700 hover:bg-slate-600 px-3 py-2 text-xs font-medium text-white transition-colors"
          >
            {showPassphrase ? "Hide" : "Show"}
          </button>
        </div>
      </div>

      <div className="rounded-lg bg-slate-800/60 p-4 ring-1 ring-white/10 space-y-3">
        <h4 className="text-sm font-medium text-slate-200">Telemetry endpoint</h4>
        <p className="text-xs text-slate-500">
          Official default is{" "}
          <code className="bg-slate-900 px-1 rounded">127.0.0.1:2942</code>.
          The game accepts ports 1024 to 65535. If the game uses a different
          telemetry port, set the same port here.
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
              min={1024}
              max={65535}
              value={telemetryPort}
              onChange={(e) =>
                void saveTelemetryEndpoint(
                  telemetryHost,
                  Math.max(1024, Math.min(65535, Number(e.target.value) || 2942))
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
        Star Citizen 5.0 hosts the official Telemetry API on this PC.
        <strong className="text-slate-200"> TSC Haptics</strong> reads{" "}
        <code className="bg-slate-900 px-1 rounded">TelemetryStream</code> only.
        Game Telemetry Actions can stay off. Several apps can connect at once.
      </p>
      <ol className="list-decimal list-outside ml-4 space-y-2">
        <li>
          In Star Citizen, open Options &gt; Comms, FOIP, VR &amp; Head Tracking,
          and scroll to the bottom.
        </li>
        <li>Set Game Telemetry to Yes. Leave Game Telemetry Actions off.</li>
        <li>
          Copy Game Telemetry Passphrase and paste it into the Passphrase field on this page.
          Regenerating the passphrase closes the stream; paste the new value and Start again.
        </li>
        <li>
          Start the TSC Haptics daemon, click Start here, then spawn into the universe.
          A frame without player data in the menu is normal. The stream fills after your
          character is in the world.
        </li>
      </ol>
      <p className="text-xs text-slate-500">
        Official docs currently mark force_feedback as not filled yet. Damage, shields,
        seat, and death events still come from the other telemetry sections.
      </p>
    </div>
  );

  const additionalStats = status.connected ? (
    <div className="rounded-lg bg-emerald-900/20 px-4 py-2 text-sm text-emerald-300">
      Telemetry connected
    </div>
  ) : status.running ? (
    <div className="rounded-lg bg-amber-900/20 px-4 py-2 text-sm text-amber-200">
      Waiting for telemetry stream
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
