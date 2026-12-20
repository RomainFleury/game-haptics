import { useState } from "react";
import {
  useVermintide2Integration,
  Vermintide2GameEvent,
} from "../../hooks/useVermintide2Integration";
import { GameIntegrationPage } from "../../components/GameIntegrationPage";
import { getIntegratedGame } from "../../data/integratedGames";
import type { GameEvent, EventDisplayInfo, ModInfo } from "../../types/integratedGames";

const game = getIntegratedGame("vermintide2")!;

const EVENT_DISPLAY_MAP: Record<string, EventDisplayInfo> = {
  handgun_fire: { label: "Handgun Fire", icon: "🔫", color: "text-amber-400" },
  shotgun_fire: { label: "Shotgun Fire", icon: "💥", color: "text-orange-400" },
  crossbow_fire: { label: "Crossbow Fire", icon: "🏹", color: "text-yellow-400" },
  bow_fire: { label: "Bow Fire", icon: "➶", color: "text-lime-300" },
  staff_fire: { label: "Staff Fire", icon: "✨", color: "text-sky-400" },
  beam_fire: { label: "Beam Staff", icon: "🔵", color: "text-cyan-300" },
  flamer_fire: { label: "Flamethrower", icon: "🔥", color: "text-orange-300" },
  melee_hit: { label: "Melee Swing", icon: "⚔️", color: "text-red-300" },
  player_hit: { label: "Hit Taken", icon: "💢", color: "text-red-400" },
  knocked_down: { label: "Knocked Down", icon: "⬇️", color: "text-orange-500" },
  death: { label: "Death", icon: "💀", color: "text-red-500" },
  disabler: { label: "Special Grab", icon: "🪝", color: "text-fuchsia-400" },
  disabler_start: { label: "Special Grab", icon: "🪝", color: "text-fuchsia-400" },
  disabler_stop: { label: "Grab Released", icon: "🪝", color: "text-fuchsia-200" },
  block: { label: "Block", icon: "🛡️", color: "text-blue-300" },
  perfect_block: { label: "Timed Block", icon: "✨", color: "text-cyan-300" },
  guard_broken: { label: "Guard Broken", icon: "💔", color: "text-rose-400" },
  push: { label: "Push", icon: "👐", color: "text-lime-300" },
  reload: { label: "Reload", icon: "🔄", color: "text-cyan-400" },
  weapon_swap: { label: "Weapon Swap", icon: "🔁", color: "text-slate-300" },
  heal: { label: "Heal", icon: "💚", color: "text-green-400" },
  overcharge: { label: "High Overcharge", icon: "🌀", color: "text-indigo-300" },
  low_health: { label: "Low Health", icon: "❤️", color: "text-pink-400" },
  low_health_start: { label: "Low Health", icon: "❤️", color: "text-pink-300" },
  low_health_end: { label: "Low Health End", icon: "💗", color: "text-pink-200" },
  ability: { label: "Career Skill", icon: "⚡", color: "text-violet-300" },
  boss_spawn: { label: "Boss Spawn", icon: "👹", color: "text-red-400" },
  revive: { label: "Revived", icon: "✝️", color: "text-emerald-300" },
  dodge: { label: "Dodge", icon: "💨", color: "text-slate-300" },
  hello: { label: "Mod Connected", icon: "🔌", color: "text-slate-400" },
};

const CORE_TOGGLES: string[] = [
  "handgun_fire",
  "shotgun_fire",
  "crossbow_fire",
  "bow_fire",
  "staff_fire",
  "beam_fire",
  "flamer_fire",
  "melee_hit",
  "player_hit",
  "knocked_down",
  "death",
  "disabler",
];

const OPTIONAL_TOGGLES: string[] = [
  "block",
  "perfect_block",
  "guard_broken",
  "push",
  "reload",
  "weapon_swap",
  "heal",
  "overcharge",
  "low_health",
  "ability",
  "boss_spawn",
  "revive",
  "dodge",
];

const EVENT_TOGGLE_HINTS: Record<string, string> = {
  block: "Successful melee or ranged block",
  perfect_block: "Timed block / parry window",
  guard_broken: "Block stamina broken",
  push: "Melee push",
  reload: "Reload action start",
  weapon_swap: "Weapon wield started",
  heal: "Health increased",
  overcharge: "Sienna overcharge crossed 85%",
  low_health: "Heartbeat while at or below 30% health",
  ability: "Career skill action started",
  boss_spawn: "Boss unit initialized",
  revive: "Stood back up from knockdown",
  dodge: "Dodge",
  disabler: "Gutter Runner, Packmaster, Lifeleech, hook",
  beam_fire: "Debounced beam pulse",
  flamer_fire: "Debounced stream pulse",
};

function formatEventDetails(event: GameEvent): string {
  const params = event.params as {
    weapon?: string;
    angle?: number;
    damage?: number;
  };
  const parts: string[] = [];
  if (params?.weapon) parts.push(params.weapon);
  if (typeof params?.angle === "number") parts.push(`${Math.round(params.angle)}°`);
  if (typeof params?.damage === "number") parts.push(`${Math.round(params.damage)} dmg`);
  return parts.join(" ");
}

function StatusLight({ ok, label }: { ok: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className={`h-2 w-2 rounded-full ${ok ? "bg-emerald-400" : "bg-amber-400"}`} />
      <span className={ok ? "text-slate-300" : "text-amber-200"}>{label}</span>
    </div>
  );
}

function ToggleGrid({
  keys,
  enabledEvents,
  onToggle,
}: {
  keys: string[];
  enabledEvents: Record<string, boolean>;
  onToggle: (eventType: string, enabled: boolean) => void;
}) {
  return (
    <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
      {keys.map((eventType) => {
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
              <div className="text-xs text-slate-500 font-mono truncate">{hint || eventType}</div>
            </div>
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => onToggle(eventType, e.target.checked)}
              className="h-4 w-4"
            />
          </label>
        );
      })}
    </div>
  );
}

export function Vermintide2IntegrationPage() {
  const {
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
  } = useVermintide2Integration();

  const [installMessage, setInstallMessage] = useState<string | null>(null);

  const handleInstallMod = async () => {
    setInstallMessage(null);
    const result = await installMod();
    if (result.success) {
      setInstallMessage(
        result.warning ||
          "Copied tsc_haptics source. Build it with Vermintide Mod Builder before launching."
      );
    } else {
      setInstallMessage(result.error || "Install failed.");
    }
  };

  const events: GameEvent[] = gameEvents.map((e: Vermintide2GameEvent) => ({
    id: e.id,
    type: e.type,
    ts: e.ts,
    params: e.params,
  }));

  const modInfo: ModInfo = {
    name: "tsc_haptics (Vermintide Mod Framework)",
    downloadUrl: "https://steamcommunity.com/sharedfiles/filedetails/?id=1369573612",
    githubUrl: "https://github.com/RomainFleury/game-haptics/tree/master/vermintide2-mod",
    installInstructions: [
      "Subscribe to Vermintide Mod Framework and launch the Modded Realm",
      "Select the Vermintide 2 folder and click Install Mod to copy the source",
      "Build and subscribe the mod with Vermintide Mod Builder, then enable it under VMF",
      "Start this integration, then launch the game",
      "Optional feedback, including blocks, starts off and can be enabled below",
    ],
  };

  const configurationPanel = (
    <div className="space-y-4">
      <div className="rounded-lg bg-slate-800/60 p-4 ring-1 ring-white/10">
        <h4 className="text-sm font-medium text-slate-200 mb-3">VMF mod installation</h4>
        <div className="mb-3">
          <label className="text-xs text-slate-400 block mb-1">Vermintide 2 game directory</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={gameDir}
              readOnly
              placeholder="Click Browse to select the Warhammer Vermintide 2 folder"
              className="flex-1 rounded-lg bg-slate-700/50 px-3 py-2 text-sm text-white placeholder-slate-500 ring-1 ring-white/10"
            />
            <button
              onClick={browseGameDir}
              disabled={loading}
              className="rounded-lg bg-slate-600/80 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-600 disabled:opacity-50"
            >
              Browse
            </button>
          </div>
        </div>

        <div className="mb-3 rounded-lg bg-amber-900/20 border border-amber-700/30 px-3 py-2 text-xs text-amber-200">
          Vermintide 2 loads Workshop bundles. Install Mod copies the source into
          {" "}
          <code className="bg-slate-800 px-1 rounded">mods_src/tsc_haptics</code>.
          Build and subscribe that mod with Vermintide Mod Builder. Unsanctioned mods run on the Modded Realm.
        </div>

        <div className="mb-3 space-y-1">
          <StatusLight ok={Boolean(modStatus.gameInstalled)} label="Vermintide 2 game files" />
          <StatusLight ok={Boolean(modStatus.vmfInstalled)} label="Vermintide Mod Framework" />
          <StatusLight ok={Boolean(modStatus.modInstalled)} label="tsc_haptics source copied" />
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => void handleInstallMod()}
            disabled={loading || !gameDir}
            className="rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-blue-500 disabled:opacity-50"
          >
            Install Mod
          </button>
          <button
            onClick={() => void checkModInstalled()}
            disabled={loading}
            className="rounded-lg bg-slate-600/80 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-600 disabled:opacity-50"
          >
            Recheck
          </button>
        </div>
        {installMessage && <p className="mt-2 text-xs text-slate-400">{installMessage}</p>}
      </div>

      <div>
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-slate-200">Solenoid recoil</h3>
          <span className="text-xs text-slate-500">USB relay on the Recoil page</span>
        </div>
        <label className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-slate-900/40 border border-slate-700/40 px-3 py-2">
          <div className="min-w-0">
            <div className="text-sm text-slate-200">Pulse USB relay on fire</div>
            <div className="text-xs text-slate-500">Handgun, shotgun, and crossbow. Bows, staves, and flamers stay off.</div>
          </div>
          <input
            type="checkbox"
            checked={solenoidRecoil.enabled}
            onChange={(e) => setSolenoidRecoilSettings({ enabled: e.target.checked })}
            className="h-4 w-4"
          />
        </label>
        <label className="mt-2 block space-y-1.5 max-w-xs">
          <span className="text-xs text-slate-400">Base fire pulse (ms)</span>
          <input
            type="number"
            min={25}
            max={120}
            value={solenoidRecoil.durationMs}
            onChange={(e) =>
              setSolenoidRecoilSettings({
                durationMs: Math.max(25, Math.min(120, Number(e.target.value) || 40)),
              })
            }
            className="w-full rounded-lg bg-slate-900 border border-slate-600 px-3 py-2 text-sm text-white"
          />
        </label>
      </div>

      <div className="pt-2 border-t border-slate-700/60">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-slate-200">Core haptics</h3>
          <span className="text-xs text-slate-500">Defaults: on</span>
        </div>
        {restartRequired && status.running && (
          <div className="mt-3 rounded-lg bg-amber-900/20 border border-amber-700/30 px-3 py-2 text-xs text-amber-200">
            Settings saved. Stop and Start the integration to apply changes.
          </div>
        )}
        {!enabledEvents ? (
          <p className="mt-3 text-sm text-slate-500">Loading settings…</p>
        ) : (
          <ToggleGrid
            keys={CORE_TOGGLES}
            enabledEvents={enabledEvents}
            onToggle={(eventType, enabled) => void setEventEnabled(eventType, enabled)}
          />
        )}
      </div>

      <div className="pt-2 border-t border-slate-700/60">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-slate-200">Optional feedback</h3>
          <span className="text-xs text-slate-500">Defaults: off</span>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Blocks, timed blocks, guard breaks, reloads, and other extra cues stay quiet until you enable them.
        </p>
        {enabledEvents && (
          <ToggleGrid
            keys={OPTIONAL_TOGGLES}
            enabledEvents={enabledEvents}
            onToggle={(eventType, enabled) => void setEventEnabled(eventType, enabled)}
          />
        )}
      </div>
    </div>
  );

  const setupGuide = (
    <div className="space-y-3 text-sm">
      <p className="text-slate-300">
        Vermintide 2 talks to the daemon over TCP 5050. The VMF mod `tsc_haptics` sends local combat events.
        Core hits and fire are on by default. Block feedback is optional.
      </p>
      <ol className="list-decimal list-inside space-y-2 text-slate-400">
        <li>
          Subscribe to{" "}
          <a className="underline" href="https://steamcommunity.com/sharedfiles/filedetails/?id=1369573612" target="_blank" rel="noreferrer">
            Vermintide Mod Framework
          </a>
          {" "}and put it first in the launcher load order.
        </li>
        <li>Select the game folder and click Install Mod. That copies the source into `mods_src/tsc_haptics`.</li>
        <li>Build the mod with Vermintide Mod Builder, subscribe to it, and enable it under VMF.</li>
        <li>Switch the launcher to the Modded Realm, click Start, then launch the game.</li>
      </ol>
    </div>
  );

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
      modInfo={modInfo}
      setupGuide={setupGuide}
      configurationPanel={configurationPanel}
    />
  );
}
