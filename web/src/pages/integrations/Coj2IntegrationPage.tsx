import { useCoj2Integration, Coj2GameEvent } from "../../hooks/useCoj2Integration";
import { GameIntegrationPage } from "../../components/GameIntegrationPage";
import { getIntegratedGame } from "../../data/integratedGames";
import type { GameEvent, EventDisplayInfo, ModInfo } from "../../types/integratedGames";

const game = getIntegratedGame("coj2")!;
const SOURCE_URL = "https://github.com/RomainFleury/game-haptics/tree/master/coj2-mod";

const EVENT_DISPLAY_MAP: Record<string, EventDisplayInfo> = {
  gun_fire: { label: "Gun / Bow Fire", icon: "🔫", color: "text-amber-400" },
  player_hit: { label: "Hit Taken", icon: "💥", color: "text-red-400" },
  death: { label: "Death", icon: "💀", color: "text-red-500" },
};

function Light({ on, label, hint }: { on: boolean; label: string; hint?: string }) {
  return (
    <div className="min-w-0">
      <div className="flex items-center gap-2 text-sm">
        <span className={`h-2.5 w-2.5 rounded-full ${on ? "bg-emerald-400" : "bg-slate-600"}`} />
        <span className={on ? "text-slate-200" : "text-slate-400"}>{label}</span>
      </div>
      {hint && !on && <p className="ml-4 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Coj2IntegrationPage() {
  const {
    status,
    loading,
    error,
    installMessage,
    gameEvents,
    solenoidRecoil,
    setSolenoidRecoilSettings,
    vestGunFire,
    setVestGunFire,
    gameDir,
    modStatus,
    browseGameDir,
    detectGameDir,
    installMod,
    checkModInstalled,
    openGameDir,
    openLog,
    launchGame,
    start,
    stop,
    clearEvents,
  } = useCoj2Integration();

  const events: GameEvent[] = gameEvents.map((e: Coj2GameEvent) => ({
    id: e.id,
    type: e.type,
    ts: e.ts,
    params: e.params,
  }));

  const probeReady = Boolean(modStatus.dllInstalled && modStatus.engineDll);

  const modInfo: ModInfo = {
    name: "TSC CoJ2 probe (bundled dinput8.dll)",
    githubUrl: SOURCE_URL,
    installInstructions: [
      "Click Install probe — pick the Bound in Blood folder if asked (must contain CoJ2_x86.dll).",
      "The app copies the bundled dinput8.dll into that folder. No MelonLoader or extra downloads.",
      "Click Start on this page, then Launch via Steam.",
      "Shoot or take a hit. Use Open log if Live Events stay empty.",
    ],
  };

  const configurationPanel = (
    <div className="space-y-4">
      <div className="rounded-lg bg-slate-800/60 p-4 ring-1 ring-white/10 space-y-3">
        <h4 className="text-sm font-medium text-slate-200">One-click probe install</h4>
        <p className="text-sm text-slate-400">
          Everything ships with the app. Select the game folder once — we copy{" "}
          <code className="bg-slate-700 px-1 rounded">dinput8.dll</code> into it. No compilers,
          MelonLoader, or Nexus downloads.
        </p>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void installMod(gameDir ? undefined : { pickFolder: true })}
            disabled={loading}
            className="rounded-lg bg-blue-600/90 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:opacity-50"
          >
            {loading
              ? "Installing…"
              : gameDir
                ? probeReady
                  ? "Reinstall probe"
                  : "Install probe"
                : "Select folder & install"}
          </button>
          <button
            type="button"
            onClick={() => void detectGameDir()}
            disabled={loading}
            className="rounded-lg bg-slate-600/80 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-600 disabled:opacity-50"
            title="Find Steam install, then install the probe"
          >
            Detect & install
          </button>
          <button
            type="button"
            onClick={() => void browseGameDir()}
            disabled={loading}
            className="rounded-lg bg-slate-600/80 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-600 disabled:opacity-50"
            title="Pick a different game folder and install"
          >
            Change folder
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
          <button
            type="button"
            onClick={() => void openLog()}
            disabled={!gameDir}
            className="rounded-lg bg-slate-600/80 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-600 disabled:opacity-50"
          >
            Open log
          </button>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          <Light
            on={Boolean(modStatus.gameFound)}
            label="Game folder recognized"
            hint="Use Install / Detect / Change folder"
          />
          <Light
            on={Boolean(modStatus.engineDll)}
            label="CoJ2_x86.dll found"
            hint="Wrong folder if this stays off"
          />
          <Light
            on={Boolean(modStatus.dllInstalled)}
            label="dinput8.dll installed"
            hint="Click Install probe"
          />
          <Light
            on={Boolean(modStatus.sourceAvailable)}
            label="Bundled probe available"
            hint="App package should include mods/coj2/dinput8.dll"
          />
          <Light
            on={Boolean(modStatus.logExists)}
            label="tsc_coj2_hooks.log present"
            hint="Appears after the first launch with the probe"
          />
        </div>

        {installMessage && <p className="text-sm text-slate-300">{installMessage}</p>}

        {probeReady ? (
          <p className="text-sm text-emerald-300/90">
            Probe ready. Click <strong className="font-medium">Start</strong> above, then launch the
            game.
          </p>
        ) : (
          <p className="text-sm text-amber-300">
            Nothing else to download — Install probe only needs the Bound in Blood folder path.
          </p>
        )}
      </div>

      <div className="rounded-lg border border-sky-500/30 bg-sky-500/10 p-4 space-y-2 text-sm text-sky-100/90">
        <p className="font-medium text-sky-100">After install</p>
        <ol className="list-decimal list-inside space-y-1 text-sky-100/80">
          <li>Start this integration (daemon must be running).</li>
          <li>Launch via Steam → enter a level or MP match.</li>
          <li>Shoot / release a drawn bow / take a hit → Live Events should update.</li>
          <li>Empty log? Open log and check for SKIP lines (remote weapons are ignored).</li>
        </ol>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-medium text-slate-200">Gun / bow fire feedback</h3>
          <span className="text-xs text-slate-500">Vest and solenoid are independent</span>
        </div>
        <label className="flex items-center justify-between gap-3 rounded-lg bg-slate-900/40 border border-slate-700/40 px-3 py-2">
          <div className="min-w-0">
            <div className="text-sm text-slate-200">Vest cells on fire</div>
            <div className="text-xs text-slate-500">
              Upper-chest buzz on gun / bow. Hits and death still use the vest either way.
            </div>
          </div>
          <input
            type="checkbox"
            checked={vestGunFire}
            onChange={(e) => void setVestGunFire(e.target.checked)}
            className="h-4 w-4"
          />
        </label>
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
        <p className="text-xs text-amber-300/80">
          Stop and Start the integration after changing these settings.
        </p>
      </div>
    </div>
  );

  const setupGuide = (
    <div className="space-y-3 text-sm">
      <p className="text-slate-300">
        The haptic probe is a bundled DirectInput proxy (
        <code className="bg-slate-800 px-1 rounded">dinput8.dll</code>). One install click copies it
        into the game root; it hooks local fire and hits and talks to the daemon on TCP 5050.
      </p>
      <ol className="list-decimal list-inside space-y-2 text-slate-400">
        <li>
          <strong className="text-slate-300">Install probe</strong> (pick folder if needed).
        </li>
        <li>
          <strong className="text-slate-300">Start</strong> this page, then launch the game.
        </li>
        <li>
          Play — shoot / bow release / take hits. Use{" "}
          <code className="bg-slate-800 px-1 rounded">Open log</code> to debug.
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
      steamLaunchOptionsOverride="-nologos"
      modInfo={modInfo}
      setupGuide={setupGuide}
      configurationPanel={configurationPanel}
    />
  );
}
