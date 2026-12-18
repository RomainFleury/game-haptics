import {
  useUt2004Integration,
  Ut2004GameEvent,
} from "../../hooks/useUt2004Integration";
import { GameIntegrationPage } from "../../components/GameIntegrationPage";
import { getIntegratedGame } from "../../data/integratedGames";
import type { GameEvent, EventDisplayInfo, ModInfo } from "../../types/integratedGames";

const game = getIntegratedGame("ut2004")!;
const SOURCE_URL = "https://github.com/RomainFleury/game-haptics/tree/master/ut2004-mod";

const EVENT_DISPLAY_MAP: Record<string, EventDisplayInfo> = {
  hello: { label: "Game connected", icon: "🔌", color: "text-slate-300" },
  gun_fire: { label: "Gun Fire", icon: "🔫", color: "text-amber-400" },
  player_hit: { label: "Hit Taken", icon: "💥", color: "text-red-400" },
  death: { label: "Death", icon: "💀", color: "text-red-500" },
};

const EFFECT_TOGGLE_ORDER = ["gun_fire", "player_hit", "death"];

function Light({
  on,
  warn,
  label,
  hint,
}: {
  on: boolean;
  warn?: boolean;
  label: string;
  hint?: string;
}) {
  const color = on ? "bg-emerald-400" : warn ? "bg-amber-400" : "bg-slate-600";
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2 text-sm">
        <span className={`h-2.5 w-2.5 rounded-full ${color}`} />
        <span className={on ? "text-slate-200" : warn ? "text-amber-200" : "text-slate-400"}>
          {label}
        </span>
      </div>
      {hint && !on && <p className="ml-4 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

function formatEventDetails(event: GameEvent): string {
  const params = event.params as {
    weapon?: string;
    angle?: number;
    intensity?: number;
    damage?: number;
  };
  const parts: string[] = [];
  if (params?.weapon) parts.push(params.weapon);
  if (typeof params?.angle === "number") parts.push(`${Math.round(params.angle)}°`);
  if (typeof params?.damage === "number") parts.push(`${params.damage} dmg`);
  if (typeof params?.intensity === "number") parts.push(`${Math.round(params.intensity * 100)}%`);
  return parts.join(" ");
}

export function Ut2004IntegrationPage() {
  const {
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
    installMod,
    checkModInstalled,
    openGameDir,
    launchGame,
    start,
    stop,
    clearEvents,
  } = useUt2004Integration();

  const events: GameEvent[] = gameEvents.map((e: Ut2004GameEvent) => ({
    id: e.id,
    type: e.type,
    ts: e.ts,
    params: e.params,
  }));

  const folderValid = Boolean(modStatus.gameFolderValid);
  const packageInstalled = Boolean(modStatus.packageInstalled);
  const missingDeps =
    Boolean(gameDir) &&
    (!folderValid || Boolean(modStatus.uccMissing) || (modStatus.compileRequired && !modStatus.uccPresent));

  const modInfo: ModInfo = {
    name: "TSCHaptics_UT2004 (client UnrealScript)",
    githubUrl: SOURCE_URL,
    installInstructions: [
      "Browse or Auto-detect the UT2004 folder (steamapps/common/UT2004).",
      "Click Install Mod. This needs UT2004 mod compilation: the app copies TSCHaptics_UT2004 source, compiles System/TSCHaptics_UT2004.u with System/ucc.exe if the .u is missing, backs up User.ini to User.ini.tschaptics.bak, and patches InputClass.",
      "Click Start on this page, then Launch via Steam.",
      "LAN / Instant Action / listen server: the server stays stock. Each haptic PC installs locally.",
    ],
  };

  const configurationPanel = (
    <div className="space-y-4">
      {!packageInstalled && (
        <div className="rounded-lg bg-amber-900/30 border border-amber-600/40 px-3 py-2 text-sm text-amber-100 space-y-1">
          <p className="font-medium">Mod compilation required</p>
          <p>
            This build ships UnrealScript source only, not a prebuilt{" "}
            <code className="bg-amber-950/60 px-1 rounded">TSCHaptics_UT2004.u</code>. Install Mod
            must compile the package with the game&apos;s{" "}
            <code className="bg-amber-950/60 px-1 rounded">System/ucc.exe</code>. Use a full UT2004
            install on the PC that will run the game.
          </p>
        </div>
      )}
      <div className="rounded-lg bg-slate-800/60 p-4 ring-1 ring-white/10 space-y-3">
        <h4 className="text-sm font-medium text-slate-200">Client package install</h4>
        <p className="text-sm text-slate-400">
          Select the UT2004 folder once. Install Mod copies{" "}
          <code className="bg-slate-700 px-1 rounded">TSCHaptics_UT2004</code>, compiles{" "}
          <code className="bg-slate-700 px-1 rounded">System/TSCHaptics_UT2004.u</code> with the
          game&apos;s <code className="bg-slate-700 px-1 rounded">ucc.exe</code> when needed, and
          patches <code className="bg-slate-700 px-1 rounded">User.ini</code>{" "}
          <code className="bg-slate-700 px-1 rounded">InputClass</code>. The LAN server needs
          nothing.
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void browseGameDir()}
            disabled={loading}
            className="rounded-lg bg-slate-600/80 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-600 disabled:opacity-50"
          >
            Browse
          </button>
          <button
            type="button"
            onClick={() => void detectGameDir()}
            disabled={loading}
            className="rounded-lg bg-slate-600/80 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-600 disabled:opacity-50"
          >
            Auto-detect Steam
          </button>
          <button
            type="button"
            onClick={() => void installMod(gameDir ? undefined : { pickFolder: true })}
            disabled={loading}
            className="rounded-lg bg-blue-600/90 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:opacity-50"
          >
            {loading ? "Installing…" : "Install Mod"}
          </button>
        </div>

        <div className="flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={gameDir}
            readOnly
            placeholder="No folder selected yet"
            className="min-w-[16rem] flex-1 rounded-lg bg-slate-700/50 px-3 py-2 text-sm text-white placeholder-slate-500 ring-1 ring-white/10"
          />
          <button
            type="button"
            onClick={() => void checkModInstalled()}
            disabled={loading || !gameDir}
            className="rounded-lg bg-slate-600/80 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-600 disabled:opacity-50"
          >
            Recheck
          </button>
          <button
            type="button"
            onClick={() => void openGameDir()}
            disabled={!gameDir}
            className="rounded-lg bg-slate-600/80 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-600 disabled:opacity-50"
          >
            Open folder
          </button>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <Light
            on={folderValid}
            label="Game folder valid"
            hint="Need System/UT2004.ini or System/ucc.exe / UT2004.exe"
          />
          <Light
            on={Boolean(modStatus.packageInstalled)}
            label="System/TSCHaptics_UT2004.u installed"
            hint="Click Install Mod (compiles with ucc.exe if the .u is missing)"
          />
          <Light
            on={Boolean(modStatus.inputClassPatched)}
            warn={Boolean(modStatus.inputClassConflict)}
            label="User.ini InputClass patched"
            hint="Need TSCHaptics_UT2004.TSCHPlayerInput in every InputClass= line"
          />
          <Light
            on={Boolean(modStatus.uccPresent)}
            label="System/ucc.exe present"
            hint="Required to compile when a prebuilt .u is missing"
          />
          <Light
            on={Boolean(modStatus.sourceAvailable)}
            label="Bundled TSCHaptics_UT2004 source available"
            hint="App package should include mods/ut2004/"
          />
        </div>

        {missingDeps && (
          <div className="rounded-lg bg-amber-900/30 border border-amber-600/40 px-3 py-2 text-sm text-amber-100 space-y-1">
            <p className="font-medium">Missing dependencies</p>
            {!folderValid && (
              <p>Select a real UT2004 folder with System/UT2004.ini or System/ucc.exe.</p>
            )}
            {modStatus.uccMissing && (
              <p>
                Compile is required because System/TSCHaptics_UT2004.u is missing, and
                System/ucc.exe was not found.
              </p>
            )}
          </div>
        )}

        {modStatus.inputClassConflict && (
          <div className="rounded-lg bg-amber-900/30 border border-amber-600/40 px-3 py-2 text-sm text-amber-100">
            InputClass is already {modStatus.conflictClass || "a third-party PlayerInput"}. Only one
            client PlayerInput can load. TSC Haptics did not overwrite it. Restore stock
            Engine.PlayerInput or chain the other mod, then Recheck.
          </div>
        )}

        {installMessage && <p className="text-sm text-slate-300">{installMessage}</p>}
      </div>

      <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-4 space-y-2 text-sm text-sky-100/90">
        <p className="font-medium text-sky-100">LAN / Instant Action</p>
        <p className="text-sky-100/80">
          The listen host and dedicated LAN server stay stock: no mutator and no TSC files.
          Each haptic PC installs the client package locally. Screen-health UT2004 presets remain
          an optional fallback.
        </p>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-slate-200">Gun fire feedback</h3>
          <span className="text-xs text-slate-500">Vest and solenoid are independent</span>
        </div>
        <label className="flex items-center justify-between gap-3 rounded-lg bg-slate-900/40 border border-slate-700/40 px-3 py-2">
          <div className="min-w-0">
            <div className="text-sm text-slate-200">Pulse USB / Recoil Link on fire</div>
            <div className="text-xs text-slate-500">Requires a device connected on the Recoil page</div>
          </div>
          <input
            type="checkbox"
            checked={solenoidRecoil.enabled}
            onChange={(e) => setSolenoidRecoilSettings({ enabled: e.target.checked })}
            className="h-4 w-4"
          />
        </label>
        <label className="block space-y-1.5 max-w-xs">
          <span className="text-xs text-slate-400">Solenoid base pulse (ms)</span>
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
          <h3 className="text-sm font-medium text-slate-200">Haptics (per-event)</h3>
          <span className="text-xs text-slate-500">Defaults: all ON</span>
        </div>
        {restartRequired && status.running && (
          <div className="mt-3 rounded-lg bg-amber-900/20 border border-amber-700/30 px-3 py-2 text-xs text-amber-200">
            Settings saved. Stop and Start the integration to apply changes.
          </div>
        )}
        <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
          {EFFECT_TOGGLE_ORDER.map((eventType) => {
            const checked = enabledEvents ? Boolean(enabledEvents[eventType]) : true;
            const label = EVENT_DISPLAY_MAP[eventType]?.label || eventType;
            return (
              <label
                key={eventType}
                className="flex items-center justify-between gap-3 rounded-lg bg-slate-900/40 border border-slate-700/40 px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="text-sm text-slate-200 truncate">{label}</div>
                  <div className="text-xs text-slate-500 font-mono truncate">{eventType}</div>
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
      </div>
    </div>
  );

  const setupGuide = (
    <div className="space-y-3 text-sm">
      <p className="text-slate-300">
        UT2004 loads <code className="bg-slate-800 px-1 rounded">TSCHaptics_UT2004.TSCHPlayerInput</code>{" "}
        from <code className="bg-slate-800 px-1 rounded">User.ini</code>. The client package talks to
        the daemon on TCP 5050. No mutator.
      </p>
      <ol className="list-decimal list-inside space-y-2 text-slate-400">
        <li>
          <strong className="text-slate-300">Browse</strong> or <strong className="text-slate-300">Auto-detect Steam</strong>{" "}
          to the UT2004 folder.
        </li>
        <li>
          Click <strong className="text-slate-300">Install Mod</strong>. Compilation is required:
          the game&apos;s <code className="bg-slate-800 px-1 rounded">System/ucc.exe</code> builds{" "}
          <code className="bg-slate-800 px-1 rounded">System/TSCHaptics_UT2004.u</code>. Confirm
          that light and the <code className="bg-slate-800 px-1 rounded">User.ini</code> InputClass
          light.
        </li>
        <li>
          Click <strong className="text-slate-300">Start</strong>, then launch via Steam. Instant
          Action or a LAN listen match is enough.
        </li>
        <li>
          Shoot and take a hit. Live Events should show <code className="bg-slate-800 px-1 rounded">gun_fire</code>{" "}
          and <code className="bg-slate-800 px-1 rounded">player_hit</code>.
        </li>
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
      onLaunch={launchGame}
      formatEventDetails={formatEventDetails}
      modInfo={modInfo}
      setupGuide={setupGuide}
      configurationPanel={configurationPanel}
    />
  );
}
