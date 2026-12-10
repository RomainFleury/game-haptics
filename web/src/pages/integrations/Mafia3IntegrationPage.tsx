import { GameIntegrationPage } from "../../components/GameIntegrationPage";
import { CopyUrlButton } from "../../components/CopyUrlButton";
import { getIntegratedGame } from "../../data/integratedGames";
import { useMafia3Integration } from "../../hooks/useMafia3Integration";
import type { EventDisplayInfo, GameEvent, ModInfo } from "../../types/integratedGames";

const game = getIntegratedGame("mafia3")!;

const SCRIPT_HOOK_URL = "https://www.nexusmods.com/mafia3/mods/260";
const ASI_LOADER_URL = "https://github.com/ThirteenAG/Ultimate-ASI-Loader/releases";

const EVENT_DISPLAY_MAP: Record<string, EventDisplayInfo> = {
  gun_fire: { label: "Gunfire", icon: "🔫", color: "text-amber-400" },
  reload: { label: "Reload", icon: "🔄", color: "text-sky-400" },
  grenade: { label: "Grenade", icon: "💣", color: "text-orange-400" },
  medkit: { label: "Medkit", icon: "💚", color: "text-green-400" },
  death: { label: "Death", icon: "💀", color: "text-red-500" },
  critical: { label: "Critical health", icon: "❤️", color: "text-red-300" },
  critical_end: { label: "Health recovered", icon: "❤️", color: "text-slate-400" },
  armor_hit: { label: "Armor hit", icon: "🛡️", color: "text-blue-300" },
  crash: { label: "Crash", icon: "🚗", color: "text-orange-300" },
  loaded: { label: "Script loaded", icon: "📄", color: "text-slate-400" },
  ready: { label: "Player ready", icon: "✅", color: "text-emerald-400" },
};

const EFFECT_TOGGLES: { id: string; label: string }[] = [
  { id: "gun_fire", label: "Gunfire" },
  { id: "reload", label: "Reload" },
  { id: "grenade", label: "Grenade" },
  { id: "medkit", label: "Medkit" },
  { id: "armor_hit", label: "Armor hit" },
  { id: "critical", label: "Critical health" },
  { id: "death", label: "Death" },
  { id: "crash", label: "Vehicle crash" },
];

function Light({ on, label }: { on: boolean; label: string }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={`h-2.5 w-2.5 rounded-full ${on ? "bg-emerald-400" : "bg-slate-600"}`} />
      <span className={on ? "text-slate-200" : "text-slate-400"}>{label}</span>
    </div>
  );
}

function formatEventDetails(event: GameEvent): string {
  const params = event.params || {};
  if (typeof params.weapon === "string" && params.weapon) return String(params.weapon);
  if (params.shots !== undefined) return `x${params.shots}`;
  if (params.armor !== undefined) return `armor ${params.armor}`;
  if (params.speed !== undefined) return `speed ${params.speed}`;
  return "";
}

export function Mafia3IntegrationPage() {
  const {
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
    clearEvents,
    browseGameDir,
    checkModInstalled,
    installMod,
    setEventEnabled,
    setSolenoidRecoilSettings,
  } = useMafia3Integration();

  const events: GameEvent[] = gameEvents;
  const depsMissing = Boolean(gameDir) && (!modStatus.asiLoader || !modStatus.scriptHook);

  const modInfo: ModInfo = {
    name: "TSC Haptics Lua",
    downloadUrl: SCRIPT_HOOK_URL,
    installInstructions: [
      "Install Ultimate ASI Loader as winmm.dll in the game folder. Leave ReShade’s dxgi.dll in place.",
      "Install Mafia III ScriptHook 2.0 (v2.1 or newer).",
      "Browse to the folder that contains mafia3definitiveedition.exe, then click Install Mod.",
      "Start this integration, continue a save, or run reloadall in the ScriptHook console (F1).",
    ],
    credits: {
      summary: "ScriptHook 2.0 by Kamzik123 loads our Lua. Install Mod does not download or install that loader.",
      links: [
        { label: "Mafia III ScriptHook 2.0", url: SCRIPT_HOOK_URL },
        { label: "Ultimate ASI Loader", url: ASI_LOADER_URL },
      ],
    },
  };

  const configurationPanel = (
    <div className="space-y-4">
      <div className="rounded-lg bg-slate-800/60 p-4 ring-1 ring-white/10 space-y-3">
        <h4 className="text-sm font-medium text-slate-200">Game folder</h4>
        <div className="flex gap-2">
          <input
            type="text"
            readOnly
            value={gameDir}
            placeholder="Browse to the Mafia III folder..."
            className="flex-1 rounded-lg bg-slate-900/50 border border-slate-600 px-3 py-2 text-sm text-slate-300 placeholder-slate-500"
          />
          <button
            type="button"
            onClick={browseGameDir}
            className="rounded-lg bg-slate-700 px-3 py-2 text-sm text-white hover:bg-slate-600"
          >
            Browse
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Light on={Boolean(modStatus.gameFound)} label="Game executable" />
          <Light on={Boolean(modStatus.asiLoader)} label="ASI loader (winmm.dll)" />
          <Light on={Boolean(modStatus.scriptHook)} label="ScriptHook 2.0" />
          <Light on={Boolean(modStatus.luaInstalled)} label="TSC Haptics main.lua" />
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={installMod}
            disabled={!gameDir || loading}
            className="rounded-lg bg-blue-600/80 px-3 py-2 text-sm font-medium text-white hover:bg-blue-600 disabled:opacity-40"
          >
            Install Mod
          </button>
          <button
            type="button"
            onClick={checkModInstalled}
            className="rounded-lg bg-slate-700 px-3 py-2 text-sm text-white hover:bg-slate-600"
          >
            Recheck
          </button>
        </div>
        {installMessage && <p className="text-sm text-slate-300">{installMessage}</p>}
        {modStatus.legacyProbe && !modStatus.luaInstalled && (
          <p className="text-sm text-amber-300">
            The live probe folder is still in place. Install Mod moves the script to ScriptHook/lua/tschaptics and removes that folder.
          </p>
        )}
      </div>

      {depsMissing && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
          <p className="text-sm text-amber-200">
            Install Mod only copies our script. The game still needs the ASI loader and ScriptHook before any events are written.
          </p>
          <div className="flex flex-wrap gap-2">
            {!modStatus.asiLoader && <CopyUrlButton label="ASI loader" url={ASI_LOADER_URL} />}
            {!modStatus.scriptHook && <CopyUrlButton label="ScriptHook 2.0" url={SCRIPT_HOOK_URL} />}
          </div>
        </div>
      )}

      <div className="rounded-lg bg-slate-800/60 p-4 ring-1 ring-white/10 space-y-3">
        <h4 className="text-sm font-medium text-slate-200">Effects</h4>
        <p className="text-xs text-slate-500">Toggle changes apply the next time you start the integration.</p>
        <div className="grid grid-cols-2 gap-2">
          {EFFECT_TOGGLES.map((item) => (
            <label key={item.id} className="flex items-center gap-2 text-sm text-slate-300">
              <input
                type="checkbox"
                checked={enabledEvents[item.id] !== false}
                onChange={(event) => setEventEnabled(item.id, event.target.checked)}
              />
              {item.label}
            </label>
          ))}
        </div>
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={solenoidRecoil.enabled}
            onChange={(event) => setSolenoidRecoilSettings({ enabled: event.target.checked })}
          />
          Solenoid recoil on gunfire
        </label>
      </div>
    </div>
  );

  return (
    <GameIntegrationPage
      game={game}
      status={status}
      loading={loading}
      error={error}
      events={events}
      eventDisplayMap={EVENT_DISPLAY_MAP}
      onStart={start}
      onStop={stop}
      onClearEvents={clearEvents}
      formatEventDetails={formatEventDetails}
      configurationPanel={configurationPanel}
      modInfo={modInfo}
    />
  );
}
