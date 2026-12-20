import { useState } from "react";
import {
  useDarktideIntegration,
  DarktideGameEvent,
} from "../../hooks/useDarktideIntegration";
import { GameIntegrationPage } from "../../components/GameIntegrationPage";
import { getIntegratedGame } from "../../data/integratedGames";
import type { GameEvent, EventDisplayInfo, ModInfo } from "../../types/integratedGames";

const game = getIntegratedGame("darktide")!;

const EVENT_DISPLAY_MAP: Record<string, EventDisplayInfo> = {
  gun_fire: { label: "Pistol Fire", icon: "🔫", color: "text-amber-400" },
  rifle_fire: { label: "Rifle Fire", icon: "🎯", color: "text-yellow-400" },
  shotgun_fire: { label: "Shotgun Fire", icon: "💥", color: "text-orange-400" },
  plasma_fire: { label: "Plasma Fire", icon: "🔵", color: "text-sky-400" },
  flamer_fire: { label: "Flamer", icon: "🔥", color: "text-orange-300" },
  melee_hit: { label: "Melee Swing", icon: "⚔️", color: "text-red-300" },
  player_hit: { label: "Hit Taken", icon: "💢", color: "text-red-400" },
  toughness_broken: { label: "Toughness Broken", icon: "🛡️", color: "text-rose-300" },
  knocked_down: { label: "Knocked Down", icon: "⬇️", color: "text-orange-500" },
  death: { label: "Death", icon: "💀", color: "text-red-500" },
  disabler: { label: "Disabler Grab", icon: "🪝", color: "text-fuchsia-400" },
  disabler_start: { label: "Disabler Grab", icon: "🪝", color: "text-fuchsia-400" },
  disabler_stop: { label: "Disabler Released", icon: "🪝", color: "text-fuchsia-200" },
  explosion: { label: "Explosion", icon: "💣", color: "text-orange-500" },
  block: { label: "Block", icon: "🛡️", color: "text-blue-300" },
  shield_block: { label: "Shield Block", icon: "🛡️", color: "text-blue-200" },
  perfect_block: { label: "Perfect Block", icon: "✨", color: "text-cyan-300" },
  guard_broken: { label: "Guard Broken", icon: "💔", color: "text-rose-400" },
  push: { label: "Push", icon: "👐", color: "text-lime-300" },
  reload: { label: "Reload", icon: "🔄", color: "text-cyan-400" },
  weapon_swap: { label: "Weapon Swap", icon: "🔁", color: "text-slate-300" },
  heal: { label: "Heal", icon: "💚", color: "text-green-400" },
  corruption: { label: "Corruption", icon: "☠️", color: "text-purple-400" },
  low_health: { label: "Low Health", icon: "❤️", color: "text-pink-400" },
  low_health_start: { label: "Low Health", icon: "❤️", color: "text-pink-300" },
  low_health_end: { label: "Low Health End", icon: "💗", color: "text-pink-200" },
  suppression: { label: "Suppression", icon: "📢", color: "text-amber-200" },
  stamina_depleted: { label: "Stamina Empty", icon: "😮‍💨", color: "text-teal-300" },
  dodge: { label: "Dodge", icon: "💨", color: "text-slate-300" },
  tired_dodge: { label: "Tired Dodge", icon: "😵", color: "text-slate-400" },
  boss_spawn: { label: "Boss Spawn", icon: "👹", color: "text-red-400" },
  ability: { label: "Ability", icon: "⚡", color: "text-violet-300" },
  grenade: { label: "Grenade", icon: "💣", color: "text-lime-400" },
  friendly_fire: { label: "Friendly Fire", icon: "⚠️", color: "text-yellow-300" },
  peril: { label: "High Peril", icon: "🌀", color: "text-indigo-300" },
  revive: { label: "Revived", icon: "✝️", color: "text-emerald-300" },
  hello: { label: "Mod Connected", icon: "🔌", color: "text-slate-400" },
};

const CORE_TOGGLES: string[] = [
  "gun_fire",
  "rifle_fire",
  "shotgun_fire",
  "plasma_fire",
  "flamer_fire",
  "melee_hit",
  "player_hit",
  "toughness_broken",
  "knocked_down",
  "death",
  "disabler",
  "explosion",
];

const OPTIONAL_TOGGLES: string[] = [
  "block",
  "perfect_block",
  "guard_broken",
  "push",
  "reload",
  "weapon_swap",
  "heal",
  "corruption",
  "low_health",
  "suppression",
  "stamina_depleted",
  "dodge",
  "tired_dodge",
  "boss_spawn",
  "ability",
  "grenade",
  "friendly_fire",
  "peril",
  "revive",
];

const EVENT_TOGGLE_HINTS: Record<string, string> = {
  block: "Successful melee or shield block",
  perfect_block: "Timed block / parry window",
  guard_broken: "Block stamina broken",
  push: "Melee push",
  reload: "Reload action start",
  weapon_swap: "Wielded slot changed",
  heal: "Health increased",
  corruption: "Corruption or grimoire tick",
  low_health: "Heartbeat while at or below 30% health",
  suppression: "High suppression",
  stamina_depleted: "Stamina hit zero",
  dodge: "Successful dodge",
  tired_dodge: "Dodge after diminishing returns",
  boss_spawn: "Monster boss spawned",
  ability: "Combat ability started",
  grenade: "Grenade thrown",
  friendly_fire: "Friendly fire dealt or taken",
  peril: "Psyker peril crossed 85%",
  revive: "Stood back up from knockdown",
  disabler: "Hound, trapper, mutant, beast, spawn",
  flamer_fire: "Debounced stream pulse",
};

function formatEventDetails(event: GameEvent): string {
  const params = event.params as {
    weapon?: string;
    angle?: number;
    damage?: number;
    cause?: string;
  };
  const parts: string[] = [];
  if (params?.weapon) parts.push(params.weapon);
  if (params?.cause) parts.push(params.cause);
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

export function DarktideIntegrationPage() {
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
  } = useDarktideIntegration();

  const [installMessage, setInstallMessage] = useState<string | null>(null);

  const handleInstallMod = async () => {
    setInstallMessage(null);
    const result = await installMod();
    if (result.success) {
      setInstallMessage(result.warning || "Installed tsc_haptics and updated mod_load_order.txt.");
    } else {
      setInstallMessage(result.error || "Install failed.");
    }
  };

  const events: GameEvent[] = gameEvents.map((e: DarktideGameEvent) => ({
    id: e.id,
    type: e.type,
    ts: e.ts,
    params: e.params,
  }));

  const modInfo: ModInfo = {
    name: "tsc_haptics (Darktide Mod Framework)",
    downloadUrl: "https://www.nexusmods.com/warhammer40kdarktide/mods/19",
    githubUrl: "https://github.com/RomainFleury/game-haptics/tree/master/darktide-mod",
    installInstructions: [
      "Install Darktide Mod Loader and Darktide Mod Framework, then run toggle_darktide_mods.bat",
      "Select the Darktide folder and click Install Mod",
      "Start this integration, then launch the game",
      "Optional feedback, including blocks, starts off and can be enabled below",
    ],
  };

  const missingDeps = Boolean(gameDir) && (!modStatus.loaderInstalled || !modStatus.dmfInstalled);

  const configurationPanel = (
    <div className="space-y-4">
      <div className="rounded-lg bg-slate-800/60 p-4 ring-1 ring-white/10">
        <h4 className="text-sm font-medium text-slate-200 mb-3">DMF mod installation</h4>
        <div className="mb-3">
          <label className="text-xs text-slate-400 block mb-1">Darktide game directory</label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={gameDir}
              readOnly
              placeholder="Click Browse to select the Warhammer 40,000 DARKTIDE folder"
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

        {missingDeps && (
          <div className="mb-3 rounded-lg bg-amber-900/20 border border-amber-700/30 px-3 py-2 text-xs text-amber-200">
            Darktide Mod Loader and DMF are required and are not installed by this app.
            {" "}
            <a className="underline" href="https://www.nexusmods.com/warhammer40kdarktide/mods/19" target="_blank" rel="noreferrer">
              Mod Loader
            </a>
            {" · "}
            <a className="underline" href="https://www.nexusmods.com/warhammer40kdarktide/mods/8" target="_blank" rel="noreferrer">
              DMF
            </a>
            . After a game patch, run toggle_darktide_mods.bat again.
          </div>
        )}

        <div className="mb-3 space-y-1">
          <StatusLight ok={Boolean(modStatus.loaderInstalled)} label="Darktide Mod Loader" />
          <StatusLight ok={Boolean(modStatus.dmfInstalled)} label="Darktide Mod Framework" />
          <StatusLight ok={Boolean(modStatus.modInstalled)} label="tsc_haptics folder" />
          <StatusLight ok={Boolean(modStatus.loadOrderInstalled)} label="tsc_haptics in mod_load_order.txt" />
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
            <div className="text-xs text-slate-500">Pistol, rifle, shotgun, and plasma. Flamer streams stay off.</div>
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
          Blocks, perfect blocks, guard breaks, reloads, and other extra cues stay quiet until you enable them.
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
        Darktide talks to the daemon over TCP 5050. The DMF mod `tsc_haptics` sends local combat events.
        Core hits and fire are on by default. Block feedback is optional.
      </p>
      <ol className="list-decimal list-inside space-y-2 text-slate-400">
        <li>
          Install{" "}
          <a className="underline" href="https://www.nexusmods.com/warhammer40kdarktide/mods/19" target="_blank" rel="noreferrer">
            Darktide Mod Loader
          </a>{" "}
          and{" "}
          <a className="underline" href="https://www.nexusmods.com/warhammer40kdarktide/mods/8" target="_blank" rel="noreferrer">
            Darktide Mod Framework
          </a>
          , then run <code className="bg-slate-800 px-1 rounded">toggle_darktide_mods.bat</code>.
        </li>
        <li>Select the game folder and click Install Mod. That copies `tsc_haptics` and updates the load order.</li>
        <li>Click Start, then launch Darktide. After a game patch, re-run the toggle script.</li>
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
