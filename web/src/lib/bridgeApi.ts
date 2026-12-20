import { VestDevice, VestEffect, VestStatus } from "../types";

// Daemon event types
export type DaemonEvent = {
  event: string;
  ts: number;
  // Device events
  device?: {
    bus?: number;
    address?: number;
    serial_number?: string;
    vendor_id?: string;
    product_id?: string;
  };
  devices?: Array<{
    bus: number;
    address: number;
    serial_number?: string;
    vendor_id: string;
    product_id: string;
  }>;
  // Command events
  cell?: number;
  speed?: number;
  // Client events
  client_id?: string;
  client_name?: string;
  // Error events
  message?: string;
  // CS2 GSI events
  gsi_port?: number;
  event_type?: string; // For cs2_game_event: "damage", "death", "flash", etc.
  amount?: number; // For damage events
  intensity?: number; // For flash events
  // Half-Life: Alyx events
  log_path?: string;
  params?: Record<string, unknown>; // For alyx_game_event params
  // Generic Screen Health Watcher events
  direction?: string | null;
  score?: number;
  profile_name?: string | null;
  health_percent?: number;
  detector?: string | null;
  health_value?: number;
  duration_ms?: number;
  hand?: string;
  angle?: number;
  // Screen health debug events (extra payload is in params)
};

export type DaemonStatus = {
  connected: boolean;
};

// CS2 GSI types
export type CS2Status = {
  running: boolean;
  gsi_port?: number | null;
  events_received?: number;
  last_event_ts?: number | null;
  error?: string;
};

export type CS2StartResult = {
  success: boolean;
  gsi_port?: number;
  error?: string;
};

export type CS2StopResult = {
  success: boolean;
  error?: string;
};

export type CS2ConfigResult = {
  success: boolean;
  config_content?: string;
  filename?: string;
  error?: string;
};

// CS2 Config Path types
export type CS2ConfigPathResult = {
  path: string | null;
  configExists: boolean;
};

export type CS2AutoDetectResult = {
  success: boolean;
  path: string | null;
};

export type CS2BrowseResult = {
  success: boolean;
  path?: string;
  canceled?: boolean;
  error?: string;
};

export type CS2SaveToCS2Result = {
  success: boolean;
  path?: string;
  error?: string;
};

// Half-Life: Alyx types
export type AlyxStatus = {
  running: boolean;
  log_path?: string | null;
  events_received?: number;
  last_event_ts?: number | null;
  error?: string;
};

export type AlyxStartResult = {
  success: boolean;
  log_path?: string;
  error?: string;
};

export type AlyxStopResult = {
  success: boolean;
  error?: string;
};

export type AlyxModInfo = {
  name: string;
  description: string;
  download_url: string;
  github_url: string;
  install_instructions: string[];
  skill_manifest_addition: string;
};

export type AlyxModInfoResult = {
  success: boolean;
  mod_info?: AlyxModInfo;
  error?: string;
};

export type AlyxBrowseResult = {
  success: boolean;
  path?: string;
  canceled?: boolean;
  error?: string;
  modStatus?: AlyxModStatus;
};

export type SolenoidRecoilSettings = {
  enabled: boolean;
  durationMs: number;
  /** Gunman Contracts: hold relay on cock_back, release on cock_forward */
  holdOnReload?: boolean;
};

export type AlyxModStatus = {
  installed?: boolean;
  luaInstalled?: boolean;
  skillManifestPatched?: boolean;
  sourceAvailable?: boolean;
  missingFiles?: string[];
  reason?: string;
  logPath?: string | null;
  hlvrDir?: string;
  luaDest?: string;
  manifestPath?: string;
};

export type AlyxSettingsResult = {
  success: boolean;
  logPath?: string | null;
  enabledEvents?: Record<string, boolean>;
  solenoidRecoil?: SolenoidRecoilSettings;
  modStatus?: AlyxModStatus;
  error?: string;
};

// Predefined Effects Library types
export type EffectStep = {
  cells: number[];
  speed: number;
  duration_ms: number;
  delay_ms: number;
};

export type PredefinedEffect = {
  name: string;
  display_name: string;
  category: string;
  description: string;
  duration_ms: number;
  steps: EffectStep[];
};

export type EffectsListResult = {
  success: boolean;
  effects: PredefinedEffect[];
  categories: string[];
  error?: string;
};

export type PlayEffectResult = {
  success: boolean;
  error?: string;
};

export type RelayPortInfo = {
  device: string;
  description: string;
  hwid: string;
  manufacturer?: string | null;
  product?: string | null;
  serial_number?: string | null;
  vid?: number | null;
  pid?: number | null;
  likely_relay?: boolean;
  likely_recoil?: boolean;
  /** Friendly label from daemon (e.g. "TSC Recoil Link") */
  display_name?: string | null;
};

export type RelayStatusInfo = {
  connected: boolean;
  port?: string | null;
  baud?: number;
  address?: number;
  is_on?: boolean;
  last_error?: string | null;
};

export type RecoilLinkStatus = {
  connected: boolean;
  port?: string | null;
  holding?: boolean;
  last_error?: string | null;
  last_seq?: number;
  output_on?: boolean;
  flags?: number;
};

export type RecoilFirmwareRole = "dongle" | "receiver" | "receiver_nosd" | "unknown";

export type RecoilFirmwareImage = {
  role: RecoilFirmwareRole;
  path: string;
  source: string;
  bytes: number;
};

export type RecoilFirmwareTarget = {
  path: string;
  driveLetter?: string | null;
  volumeLabel: string;
  suggestedRole: RecoilFirmwareRole;
  confidence: "high" | "medium" | "low";
  reason: string;
  softDevice?: string | null;
  model?: string | null;
  boardId?: string | null;
};

export type RecoilFirmwareImagesResult = {
  success: boolean;
  images: RecoilFirmwareImage[];
  searchRoots?: string[];
  error?: string;
};

export type RecoilSerialHint = {
  port: string;
  description: string;
  vidPid: string;
  /** open_dfu = PCA10059 red-pulse bootloader; recoil_tx = flashed TSC Recoil Link */
  mode?: "open_dfu" | "recoil_tx" | "other";
};

export type RecoilFirmwareTargetsResult = {
  success: boolean;
  targets: RecoilFirmwareTarget[];
  serialHints?: RecoilSerialHint[];
  error?: string;
};

export type RecoilFirmwareFlashResult = {
  success: boolean;
  ejected?: boolean;
  role?: RecoilFirmwareRole;
  imagePath?: string;
  destPath?: string;
  message?: string;
  error?: string;
};

export type RelayListPortsResult = {
  success: boolean;
  ports: RelayPortInfo[];
  error?: string;
};

export type RelayConnectResult = {
  success: boolean;
  relay?: RelayStatusInfo;
  error?: string;
};

export type RelayStatusResult = {
  success: boolean;
  connected: boolean;
  relay?: RelayStatusInfo | null;
  error?: string;
};

export type RelaySetResult = {
  success: boolean;
  on?: boolean;
  relay?: RelayStatusInfo;
  error?: string;
};

export type RelayPulseResult = {
  success: boolean;
  duration_ms?: number;
  relay?: RelayStatusInfo;
  error?: string;
};

export type RelayMouseFireMode = "single" | "burst" | "fullauto";

export type RelayMouseStartOptions = {
  durationMs?: number;
  fireMode?: RelayMouseFireMode;
  fireRateRpm?: number;
  burstCount?: number;
};

export type RelayMouseStatusResult = {
  success: boolean;
  running: boolean;
  duration_ms?: number | null;
  fire_mode?: RelayMouseFireMode | string;
  fire_rate_rpm?: number;
  burst_count?: number;
  interval_ms?: number | null;
  pulses?: number;
  error?: string;
};

// -------------------------------------------------------------------------
// Generic Screen Health Watcher types
// -------------------------------------------------------------------------

export type ScreenHealthStatus = {
  running: boolean;
  profile_name?: string | null;
  events_received?: number;
  last_event_ts?: number | null;
  last_hit_ts?: number | null;
  error?: string;
};

export type ScreenHealthStartResult = {
  success: boolean;
  profile_name?: string | null;
  error?: string;
};

export type ScreenHealthStopResult = {
  success: boolean;
  error?: string;
};

export type ScreenHealthTestResult = {
  success: boolean;
  test_result?: Record<string, any> | null;
  error?: string;
};

export type ScreenHealthSettings = {
  screenshotsDir: string | null;
  retentionMaxCount: number;
  retentionMaxAgeDays: number;
};

export type ScreenHealthScreenshotFile = {
  filename: string;
  path: string;
  size: number;
  mtimeMs: number;
};

export type ScreenHealthCalibrationScreenshot = {
  mime: string;
  data: string;
  width: number;
  height: number;
  sha256: string;
};

export type ScreenHealthCapturedImage = {
  filename: string;
  path: string;
  width: number;
  height: number;
  dataUrl: string;
};

export type ScreenHealthMaterializeScreenshotResult = {
  success: boolean;
  screenshot?: ScreenHealthCalibrationScreenshot;
  filename?: string;
  path?: string;
  width?: number;
  height?: number;
  dataUrl?: string;
  error?: string;
};

export type ScreenHealthLocalProfile = {
  id: string;
  name: string;
  profile: Record<string, any>;
  createdAt: string;
  updatedAt: string;
};

export type ScreenHealthListProfilesResult = {
  success: boolean;
  profiles?: ScreenHealthLocalProfile[];
  error?: string;
};

export type ScreenHealthSaveProfileResult = {
  success: boolean;
  profile?: ScreenHealthLocalProfile;
  error?: string;
};

export type ScreenHealthDeleteProfileResult = {
  success: boolean;
  error?: string;
};

export type ScreenHealthGetProfileResult = {
  success: boolean;
  profile?: ScreenHealthLocalProfile;
  error?: string;
};

export type OcrEngineInfo = {
  id: string;
  label: string;
  beta?: boolean;
  group?: string;
  description?: string;
  install?: string;
  offered_in_ui?: boolean;
  ui_summary?: string;
  available?: boolean;
  unavailable_reason?: string | null;
  active?: boolean;
};

export type OcrSettingsResult = {
  success: boolean;
  ocr_engine?: string;
  ocr_engines?: OcrEngineInfo[];
  error?: string;
};

// Type definition for the Electron bridge API
declare global {
  interface Window {
    vestBridge?: {
      // Existing API
      ping: () => Promise<{
        success: boolean;
        message?: string;
        error?: string;
        alive?: boolean;
        connected?: boolean;
        has_device_selected?: boolean;
        client_count?: number;
      }>;
      getStatus: () => Promise<VestStatus>;
      getEffects: () => Promise<VestEffect[]>;
      triggerEffect: (
        effect: VestEffect
      ) => Promise<{ success: boolean; error?: string } | void>;
      stopAll: (deviceId?: string) => Promise<{ success: boolean; error?: string } | void>;
      listDevices: () => Promise<VestDevice[]>;
      connectToDevice: (deviceInfo: Partial<VestDevice>) => Promise<VestStatus>;
      getDevicePreference: () => Promise<Partial<VestDevice> | null>;
      saveDevicePreference: (
        deviceInfo: Partial<VestDevice>
      ) => Promise<{ success: boolean; error?: string }>;
      clearDevicePreference: () => Promise<{
        success: boolean;
        error?: string;
      }>;
      // New daemon API
      getDaemonStatus: () => Promise<DaemonStatus>;
      reconnectDaemon: () => Promise<{ success: boolean; error?: string }>;
      onDaemonEvent: (callback: (event: DaemonEvent) => void) => () => void;
      onDaemonStatus: (callback: (status: DaemonStatus) => void) => () => void;
      // CS2 GSI API
      cs2Start: (gsiPort?: number) => Promise<CS2StartResult>;
      cs2Stop: () => Promise<CS2StopResult>;
      cs2Status: () => Promise<CS2Status>;
      cs2GenerateConfig: (gsiPort?: number) => Promise<CS2ConfigResult>;
      // CS2 Config Path Management
      cs2GetConfigPath: () => Promise<CS2ConfigPathResult>;
      cs2SetConfigPath: (configPath: string) => Promise<{ success: boolean; error?: string }>;
      cs2AutoDetectPath: () => Promise<CS2AutoDetectResult>;
      cs2BrowseConfigPath: () => Promise<CS2BrowseResult>;
      cs2SaveConfigToCS2: (gsiPort?: number) => Promise<CS2SaveToCS2Result>;
      // Half-Life: Alyx API
      alyxStart: (logPath?: string) => Promise<AlyxStartResult>;
      alyxStop: () => Promise<AlyxStopResult>;
      alyxStatus: () => Promise<AlyxStatus>;
      alyxGetModInfo: () => Promise<AlyxModInfoResult>;
      alyxBrowseLogPath: () => Promise<AlyxBrowseResult & { modStatus?: AlyxModStatus }>;
      alyxGetSettings: () => Promise<AlyxSettingsResult>;
      alyxSetSettings: (settings: {
        logPath?: string | null;
        enabledEvents?: Record<string, boolean>;
        solenoidRecoil?: Partial<SolenoidRecoilSettings>;
      }) => Promise<{ success: boolean; error?: string }>;
      alyxSetLogPath: (
        logPath: string | null
      ) => Promise<{ success: boolean; modStatus?: AlyxModStatus; error?: string }>;
      alyxCheckModInstalled: () => Promise<{ success: boolean } & AlyxModStatus & { error?: string }>;
      alyxInstallMod: () => Promise<
        {
          success: boolean;
          copiedFiles?: string[];
          destination?: string;
          skillManifest?: {
            patched?: boolean;
            created?: boolean;
            alreadyPresent?: boolean;
          };
          error?: string;
        } & AlyxModStatus
      >;
      // Left 4 Dead 2 Integration API
      l4d2Start: (logPath?: string, playerName?: string) => Promise<{
        success: boolean;
        log_path?: string;
        error?: string;
      }>;
      l4d2Stop: () => Promise<{ success: boolean; error?: string }>;
      l4d2Status: () => Promise<{
        success: boolean;
        running: boolean;
        events_received?: number;
        last_event_ts?: number | null;
        last_event_type?: string | null;
        log_path?: string | null;
        error?: string;
      }>;
      l4d2BrowseLogPath: () => Promise<{
        success: boolean;
        logPath?: string;
        canceled?: boolean;
        error?: string;
      }>;
      l4d2GetSettings: () => Promise<{
        success: boolean;
        logPath?: string | null;
        playerName?: string | null;
        solenoidRecoil?: SolenoidRecoilSettings;
        error?: string;
      }>;
      l4d2SetLogPath: (logPath: string | null) => Promise<{ success: boolean; error?: string }>;
      l4d2SetPlayerName: (playerName: string | null) => Promise<{ success: boolean; error?: string }>;
      l4d2SetSolenoidRecoil: (
        solenoidRecoil: Partial<SolenoidRecoilSettings>
      ) => Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }>;
      // Pistol Whip Integration API
      pistolwhipStart: () => Promise<{ success: boolean; error?: string }>;
      pistolwhipStop: () => Promise<{ success: boolean; error?: string }>;
      pistolwhipStatus: () => Promise<{
        success: boolean;
        running: boolean;
        events_received?: number;
        last_event_ts?: number | null;
        last_event_type?: string | null;
        error?: string;
      }>;
      pistolwhipGetSettings: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        solenoidRecoil?: SolenoidRecoilSettings;
        error?: string;
      }>;
      pistolwhipSetSolenoidRecoil: (
        solenoidRecoil: Partial<SolenoidRecoilSettings>
      ) => Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }>;
      pistolwhipBrowseGameDir: () => Promise<{
        success: boolean;
        gameDir?: string;
        canceled?: boolean;
        error?: string;
      }>;
      pistolwhipGetGameDir: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        error?: string;
      }>;
      pistolwhipSetGameDir: (gameDir: string | null) => Promise<{ success: boolean; error?: string }>;
      pistolwhipCheckModInstalled: () => Promise<{
        success: boolean;
        installed?: boolean;
        dllInstalled?: boolean;
        melonLoaderInstalled?: boolean;
        sourceAvailable?: boolean;
        missingFiles?: string[];
        gameDir?: string;
        error?: string;
      }>;
      pistolwhipInstallMod: () => Promise<{
        success: boolean;
        copiedFiles?: string[];
        destination?: string;
        warning?: string;
        error?: string;
      }>;
      coj2Start: () => Promise<{ success: boolean; error?: string }>;
      coj2Stop: () => Promise<{ success: boolean; error?: string }>;
      coj2Status: () => Promise<{
        success: boolean;
        running: boolean;
        events_received?: number;
        last_event_ts?: number | null;
        last_event_type?: string | null;
        error?: string;
      }>;
      coj2GetSettings: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        solenoidRecoil?: SolenoidRecoilSettings;
        vestGunFire?: boolean;
        error?: string;
      }>;
      coj2SetSolenoidRecoil: (
        solenoidRecoil: Partial<SolenoidRecoilSettings>
      ) => Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }>;
      coj2SetVestGunFire: (
        enabled: boolean
      ) => Promise<{ success: boolean; vestGunFire?: boolean; error?: string }>;
      coj2BrowseGameDir: () => Promise<{
        success: boolean;
        gameDir?: string;
        canceled?: boolean;
        error?: string;
      }>;
      coj2GetGameDir: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        error?: string;
      }>;
      coj2SetGameDir: (gameDir: string | null) => Promise<{ success: boolean; error?: string }>;
      coj2CheckModInstalled: () => Promise<{
        success: boolean;
        installed?: boolean;
        gameFound?: boolean;
        engineDll?: boolean;
        dllInstalled?: boolean;
        logExists?: boolean;
        sourceAvailable?: boolean;
        missingFiles?: string[];
        gameDir?: string | null;
        logPath?: string | null;
        error?: string;
      }>;
      coj2InstallMod: (options?: { pickFolder?: boolean }) => Promise<{
        success: boolean;
        canceled?: boolean;
        copiedFiles?: string[];
        destination?: string;
        warning?: string;
        installed?: boolean;
        gameFound?: boolean;
        engineDll?: boolean;
        dllInstalled?: boolean;
        logExists?: boolean;
        built?: boolean;
        error?: string;
      }>;
      coj2DetectGameDir: () => Promise<{
        success: boolean;
        gameDir?: string;
        error?: string;
      }>;
      coj2OpenGameDir: () => Promise<{ success: boolean; gameDir?: string; error?: string }>;
      coj2OpenLog: () => Promise<{ success: boolean; logPath?: string; error?: string }>;
      coj2LaunchGame: () => Promise<{ success: boolean; method?: string; error?: string }>;
      ut2004Start: () => Promise<{ success: boolean; error?: string }>;
      ut2004Stop: () => Promise<{ success: boolean; error?: string }>;
      ut2004Status: () => Promise<{
        success: boolean;
        running: boolean;
        events_received?: number;
        last_event_ts?: number | null;
        last_event_type?: string | null;
        error?: string;
      }>;
      ut2004GetSettings: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        solenoidRecoil?: SolenoidRecoilSettings;
        enabledEvents?: Record<string, boolean>;
        error?: string;
      }>;
      ut2004SetSolenoidRecoil: (
        solenoidRecoil: Partial<SolenoidRecoilSettings>
      ) => Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }>;
      ut2004SetEnabledEvents: (
        enabledEvents: Record<string, boolean>
      ) => Promise<{ success: boolean; enabledEvents?: Record<string, boolean>; error?: string }>;
      ut2004BrowseGameDir: () => Promise<{
        success: boolean;
        gameDir?: string;
        canceled?: boolean;
        error?: string;
      }>;
      ut2004GetGameDir: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        error?: string;
      }>;
      ut2004SetGameDir: (gameDir: string | null) => Promise<{ success: boolean; error?: string }>;
      ut2004CheckModInstalled: () => Promise<{
        success: boolean;
        installed?: boolean;
        gameFound?: boolean;
        gameFolderValid?: boolean;
        packageInstalled?: boolean;
        inputClassPatched?: boolean;
        inputClassConflict?: boolean;
        conflictClass?: string | null;
        uccPresent?: boolean;
        compileRequired?: boolean;
        uccMissing?: boolean;
        sourceAvailable?: boolean;
        missingFiles?: string[];
        gameDir?: string | null;
        error?: string;
      }>;
      ut2004InstallMod: (options?: { pickFolder?: boolean }) => Promise<{
        success: boolean;
        canceled?: boolean;
        copiedFiles?: string[];
        destination?: string;
        warning?: string;
        installed?: boolean;
        gameFolderValid?: boolean;
        packageInstalled?: boolean;
        inputClassPatched?: boolean;
        inputClassConflict?: boolean;
        conflictClass?: string | null;
        error?: string;
      }>;
      ut2004DetectGameDir: () => Promise<{
        success: boolean;
        gameDir?: string;
        error?: string;
      }>;
      ut2004OpenGameDir: () => Promise<{ success: boolean; gameDir?: string; error?: string }>;
      ut2004LaunchGame: () => Promise<{
        success: boolean;
        method?: string;
        warning?: string;
        error?: string;
      }>;
      battlesisterStart: () => Promise<{ success: boolean; error?: string }>;
      battlesisterStop: () => Promise<{ success: boolean; error?: string }>;
      battlesisterStatus: () => Promise<{
        success: boolean;
        running: boolean;
        events_received?: number;
        last_event_ts?: number | null;
        last_event_type?: string | null;
        error?: string;
      }>;
      battlesisterGetSettings: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        solenoidRecoil?: SolenoidRecoilSettings;
        error?: string;
      }>;
      battlesisterSetSolenoidRecoil: (
        solenoidRecoil: Partial<SolenoidRecoilSettings>
      ) => Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }>;
      battlesisterBrowseGameDir: () => Promise<{
        success: boolean;
        gameDir?: string;
        canceled?: boolean;
        error?: string;
      }>;
      battlesisterGetGameDir: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        error?: string;
      }>;
      battlesisterSetGameDir: (gameDir: string | null) => Promise<{ success: boolean; error?: string }>;
      battlesisterCheckModInstalled: () => Promise<{
        success: boolean;
        installed?: boolean;
        dllInstalled?: boolean;
        melonLoaderInstalled?: boolean;
        sourceAvailable?: boolean;
        missingFiles?: string[];
        gameDir?: string;
        error?: string;
      }>;
      battlesisterInstallMod: () => Promise<{
        success: boolean;
        copiedFiles?: string[];
        destination?: string;
        warning?: string;
        error?: string;
      }>;
      gunmancontractsStart: () => Promise<{ success: boolean; error?: string }>;
      gunmancontractsStop: () => Promise<{ success: boolean; error?: string }>;
      gunmancontractsStatus: () => Promise<{
        success: boolean;
        running: boolean;
        events_received?: number;
        last_event_ts?: number | null;
        last_event_type?: string | null;
        error?: string;
      }>;
      gunmancontractsGetSettings: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        solenoidRecoil?: SolenoidRecoilSettings;
        enabledEvents?: Record<string, boolean>;
        error?: string;
      }>;
      gunmancontractsSetSolenoidRecoil: (
        solenoidRecoil: Partial<SolenoidRecoilSettings>
      ) => Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }>;
      gunmancontractsSetEnabledEvents: (
        enabledEvents: Record<string, boolean>
      ) => Promise<{ success: boolean; enabledEvents?: Record<string, boolean>; error?: string }>;
      gunmancontractsBrowseGameDir: () => Promise<{
        success: boolean;
        gameDir?: string;
        canceled?: boolean;
        error?: string;
      }>;
      gunmancontractsGetGameDir: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        error?: string;
      }>;
      gunmancontractsSetGameDir: (gameDir: string | null) => Promise<{ success: boolean; error?: string }>;
      gunmancontractsCheckModInstalled: () => Promise<{
        success: boolean;
        installed?: boolean;
        dllInstalled?: boolean;
        melonLoaderInstalled?: boolean;
        sourceAvailable?: boolean;
        missingFiles?: string[];
        gameDir?: string;
        error?: string;
      }>;
      gunmancontractsInstallMod: () => Promise<{
        success: boolean;
        copiedFiles?: string[];
        destination?: string;
        warning?: string;
        error?: string;
      }>;
      darktideStart: () => Promise<{ success: boolean; error?: string }>;
      darktideStop: () => Promise<{ success: boolean; error?: string }>;
      darktideStatus: () => Promise<{
        success: boolean;
        running: boolean;
        events_received?: number;
        last_event_ts?: number | null;
        last_event_type?: string | null;
        error?: string;
      }>;
      darktideGetSettings: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        solenoidRecoil?: SolenoidRecoilSettings;
        enabledEvents?: Record<string, boolean>;
        error?: string;
      }>;
      darktideSetSolenoidRecoil: (
        solenoidRecoil: Partial<SolenoidRecoilSettings>
      ) => Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }>;
      darktideSetEnabledEvents: (
        enabledEvents: Record<string, boolean>
      ) => Promise<{ success: boolean; enabledEvents?: Record<string, boolean>; error?: string }>;
      darktideBrowseGameDir: () => Promise<{
        success: boolean;
        gameDir?: string;
        canceled?: boolean;
        error?: string;
      }>;
      darktideGetGameDir: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        error?: string;
      }>;
      darktideSetGameDir: (gameDir: string | null) => Promise<{ success: boolean; error?: string }>;
      darktideCheckModInstalled: () => Promise<{
        success: boolean;
        installed?: boolean;
        loaderInstalled?: boolean;
        dmfInstalled?: boolean;
        modInstalled?: boolean;
        loadOrderInstalled?: boolean;
        sourceAvailable?: boolean;
        missingFiles?: string[];
        gameDir?: string;
        error?: string;
      }>;
      darktideInstallMod: () => Promise<{
        success: boolean;
        copiedFiles?: string[];
        destination?: string;
        warning?: string;
        error?: string;
      }>;
      vermintide2Start: () => Promise<{ success: boolean; error?: string }>;
      vermintide2Stop: () => Promise<{ success: boolean; error?: string }>;
      vermintide2Status: () => Promise<{
        success: boolean;
        running: boolean;
        events_received?: number;
        last_event_ts?: number | null;
        last_event_type?: string | null;
        error?: string;
      }>;
      vermintide2GetSettings: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        solenoidRecoil?: SolenoidRecoilSettings;
        enabledEvents?: Record<string, boolean>;
        error?: string;
      }>;
      vermintide2SetSolenoidRecoil: (
        solenoidRecoil: Partial<SolenoidRecoilSettings>
      ) => Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }>;
      vermintide2SetEnabledEvents: (
        enabledEvents: Record<string, boolean>
      ) => Promise<{ success: boolean; enabledEvents?: Record<string, boolean>; error?: string }>;
      vermintide2BrowseGameDir: () => Promise<{
        success: boolean;
        gameDir?: string;
        canceled?: boolean;
        error?: string;
      }>;
      vermintide2GetGameDir: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        error?: string;
      }>;
      vermintide2SetGameDir: (gameDir: string | null) => Promise<{ success: boolean; error?: string }>;
      vermintide2CheckModInstalled: () => Promise<{
        success: boolean;
        installed?: boolean;
        gameInstalled?: boolean;
        vmfInstalled?: boolean;
        modInstalled?: boolean;
        sourceAvailable?: boolean;
        missingFiles?: string[];
        gameDir?: string;
        error?: string;
      }>;
      vermintide2InstallMod: () => Promise<{
        success: boolean;
        copiedFiles?: string[];
        destination?: string;
        warning?: string;
        error?: string;
      }>;
      cyberpunkStart: () => Promise<{ success: boolean; error?: string }>;
      cyberpunkStop: () => Promise<{ success: boolean; error?: string }>;
      cyberpunkStatus: () => Promise<{
        success: boolean;
        running: boolean;
        events_received?: number;
        last_event_ts?: number | null;
        last_event_type?: string | null;
        error?: string;
      }>;
      cyberpunkGetSettings: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        solenoidRecoil?: SolenoidRecoilSettings;
        enabledEvents?: Record<string, boolean>;
        skipLauncher?: boolean;
        error?: string;
      }>;
      cyberpunkSetSolenoidRecoil: (
        solenoidRecoil: Partial<SolenoidRecoilSettings>
      ) => Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }>;
      cyberpunkSetEnabledEvents: (
        enabledEvents: Record<string, boolean>
      ) => Promise<{ success: boolean; enabledEvents?: Record<string, boolean>; error?: string }>;
      cyberpunkSetSkipLauncher: (
        skipLauncher: boolean
      ) => Promise<{ success: boolean; skipLauncher?: boolean; error?: string }>;
      cyberpunkBrowseGameDir: () => Promise<{
        success: boolean;
        gameDir?: string;
        canceled?: boolean;
        error?: string;
      }>;
      cyberpunkGetGameDir: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        error?: string;
      }>;
      cyberpunkSetGameDir: (gameDir: string | null) => Promise<{ success: boolean; error?: string }>;
      cyberpunkCheckModInstalled: () => Promise<{
        success: boolean;
        installed?: boolean;
        dllInstalled?: boolean;
        scriptsInstalled?: boolean;
        red4extInstalled?: boolean;
        redscriptInstalled?: boolean;
        sourceAvailable?: boolean;
        missingFiles?: string[];
        gameDir?: string;
        error?: string;
      }>;
      cyberpunkInstallMod: () => Promise<{
        success: boolean;
        copiedFiles?: string[];
        destination?: string;
        warning?: string;
        error?: string;
      }>;
      cyberpunkLaunchGame: () => Promise<{
        success: boolean;
        method?: string;
        skipLauncher?: boolean;
        args?: string[];
        warning?: string;
        error?: string;
      }>;
      titanfall2Start: () => Promise<{ success: boolean; error?: string }>;
      titanfall2Stop: () => Promise<{ success: boolean; error?: string }>;
      titanfall2Status: () => Promise<{
        success: boolean;
        running: boolean;
        events_received?: number;
        last_event_ts?: number | null;
        last_event_type?: string | null;
        error?: string;
      }>;
      titanfall2GetSettings: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        solenoidRecoil?: SolenoidRecoilSettings;
        error?: string;
      }>;
      titanfall2SetSolenoidRecoil: (
        solenoidRecoil: Partial<SolenoidRecoilSettings>
      ) => Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }>;
      titanfall2BrowseGameDir: () => Promise<{
        success: boolean;
        gameDir?: string;
        canceled?: boolean;
        error?: string;
      }>;
      titanfall2GetGameDir: () => Promise<{
        success: boolean;
        gameDir?: string | null;
        error?: string;
      }>;
      titanfall2SetGameDir: (gameDir: string | null) => Promise<{ success: boolean; error?: string }>;
      titanfall2CheckModInstalled: () => Promise<{
        success: boolean;
        installed?: boolean;
        allProfilesInstalled?: boolean;
        dllInstalled?: boolean;
        modInstalled?: boolean;
        sourceAvailable?: boolean;
        missingFiles?: string[];
        gameDir?: string;
        gameRoot?: string;
        tf2vrDir?: string;
        profiles?: Array<{
          name: string;
          dir: string;
          kind: "vr" | "flat" | "other";
          installed: boolean;
          dllInstalled?: boolean;
          modInstalled?: boolean;
          missingFiles?: string[];
        }>;
        error?: string;
      }>;
      titanfall2InstallMod: () => Promise<{
        success: boolean;
        copiedFiles?: string[];
        destination?: string;
        destinations?: Array<{ name: string; kind: string; dir: string }>;
        profilesInstalled?: string[];
        warning?: string;
        error?: string;
      }>;
      starcitizenStart: () => Promise<{ success: boolean; error?: string }>;
      starcitizenStop: () => Promise<{ success: boolean; error?: string }>;
      starcitizenStatus: () => Promise<{
        success: boolean;
        running: boolean;
        connected?: boolean;
        events_received?: number;
        last_event_ts?: number | null;
        last_event_type?: string | null;
        telemetry_port?: number | null;
        error?: string;
      }>;
      starcitizenGetSettings: () => Promise<{
        success: boolean;
        telemetryHost?: string;
        telemetryPort?: number;
        telemetryPassphrase?: string;
        solenoidRecoil?: SolenoidRecoilSettings;
        enabledEvents?: Record<string, boolean>;
        error?: string;
      }>;
      starcitizenSetSolenoidRecoil: (
        solenoidRecoil: Partial<SolenoidRecoilSettings>
      ) => Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }>;
      starcitizenSetEnabledEvents: (
        enabledEvents: Record<string, boolean>
      ) => Promise<{ success: boolean; enabledEvents?: Record<string, boolean>; error?: string }>;
      starcitizenSetTelemetryEndpoint: (payload: {
        host?: string;
        port?: number;
      }) => Promise<{
        success: boolean;
        telemetryHost?: string;
        telemetryPort?: number;
        error?: string;
      }>;
      starcitizenSetTelemetryPassphrase: (passphrase: string) => Promise<{
        success: boolean;
        telemetryPassphrase?: string;
        hasPassphrase?: boolean;
        error?: string;
      }>;
      // Generic Screen Health Watcher API
      screenHealthExportProfile: (profile: Record<string, any>) => Promise<{
        success: boolean;
        path?: string;
        canceled?: boolean;
        error?: string;
      }>;
      screenHealthLoadProfile: () => Promise<{
        success: boolean;
        profile?: Record<string, any>;
        path?: string;
        canceled?: boolean;
        error?: string;
      }>;
      screenHealthGetSettings: () => Promise<{ success: boolean; settings?: ScreenHealthSettings; error?: string }>;
      screenHealthSetSettings: (settings: Partial<ScreenHealthSettings>) => Promise<{
        success: boolean;
        settings?: ScreenHealthSettings;
        error?: string;
      }>;
      screenHealthChooseScreenshotsDir: () => Promise<{
        success: boolean;
        settings?: ScreenHealthSettings;
        canceled?: boolean;
        error?: string;
      }>;
      screenHealthOpenScreenshotsDir: () => Promise<{ success: boolean; error?: string }>;
      screenHealthListScreenshots: () => Promise<{
        success: boolean;
        files?: ScreenHealthScreenshotFile[];
        error?: string;
      }>;
      screenHealthGetScreenshotDataUrl: (filename: string) => Promise<{
        success: boolean;
        dataUrl?: string;
        error?: string;
      }>;
      screenHealthDeleteScreenshot: (filename: string) => Promise<{ success: boolean; error?: string }>;
      screenHealthClearScreenshots: () => Promise<{ success: boolean; error?: string }>;
      screenHealthSelectExistingScreenshot: () => Promise<{
        success: boolean;
        canceled?: boolean;
        error?: string;
        filename?: string;
        path?: string;
        width?: number;
        height?: number;
        dataUrl?: string;
      }>;
      screenHealthEncodeCalibrationScreenshot: (payload: {
        path?: string;
        dataUrl?: string;
        url?: string;
        shot?: ScreenHealthCalibrationScreenshot;
      }) => Promise<{ success: boolean; screenshot?: ScreenHealthCalibrationScreenshot; error?: string }>;
      screenHealthMaterializeCalibrationScreenshot: (payload: {
        path?: string;
        dataUrl?: string;
        url?: string;
        shot?: ScreenHealthCalibrationScreenshot;
      }) => Promise<ScreenHealthMaterializeScreenshotResult>;
      screenHealthCaptureCalibrationScreenshot: (monitorIndex?: number) => Promise<{
        success: boolean;
        filename?: string;
        path?: string;
        width?: number;
        height?: number;
        dataUrl?: string;
        error?: string;
      }>;
      screenHealthCaptureRoiDebugImages: (
        monitorIndex: number,
        rois: Array<{ name: string; rect: { x: number; y: number; w: number; h: number } }>
      ) => Promise<{
        success: boolean;
        outputs?: ScreenHealthCapturedImage[];
        error?: string;
      }>;
      screenHealthStart: (profile: Record<string, any>) => Promise<ScreenHealthStartResult>;
      screenHealthStop: () => Promise<ScreenHealthStopResult>;
      screenHealthStatus: () => Promise<ScreenHealthStatus>;
      screenHealthTestProfileOnScreenshot: (
        profile: Record<string, any>,
        imagePath: string,
        outputDir?: string | null
      ) => Promise<ScreenHealthTestResult>;
      // Profile management
      screenHealthListProfiles: () => Promise<ScreenHealthListProfilesResult>;
      screenHealthSaveProfile: (profileData: {
        name: string;
        profile: Record<string, any>;
        id?: string;
      }) => Promise<ScreenHealthSaveProfileResult>;
      screenHealthDeleteProfile: (profileId: string) => Promise<ScreenHealthDeleteProfileResult>;
      screenHealthGetProfile: (profileId: string) => Promise<ScreenHealthGetProfileResult>;
      // Multi-Vest Management API
      listConnectedDevices: () => Promise<{
        success: boolean;
        devices?: Array<{
          device_id: string;
          is_main: boolean;
          bus?: number;
          address?: number;
          serial_number?: string;
          is_mock?: boolean;
        }>;
        error?: string;
      }>;
      setMainDevice: (deviceId: string) => Promise<{
        success: boolean;
        error?: string;
      }>;
      disconnectDevice: (deviceId: string) => Promise<{
        success: boolean;
        error?: string;
      }>;
      createMockDevice: () => Promise<{
        success: boolean;
        device_id?: string;
        device?: any;
        error?: string;
      }>;
      removeMockDevice: (deviceId: string) => Promise<{
        success: boolean;
        error?: string;
      }>;
      // Player Management API (backend still supports, but UI removed)
      createPlayer: (playerId: string, name?: string) => Promise<{
        success: boolean;
        error?: string;
      }>;
      assignPlayer: (playerId: string, deviceId: string) => Promise<{
        success: boolean;
        error?: string;
      }>;
      unassignPlayer: (playerId: string) => Promise<{
        success: boolean;
        error?: string;
      }>;
      listPlayers: () => Promise<{
        success: boolean;
        devices?: Array<{
          player_id: string;
          device_id: string | null;
          name: string | null;
        }>;
        error?: string;
      }>;
      getPlayerDevice: (playerId: string) => Promise<{
        success: boolean;
        device_id?: string;
        error?: string;
      }>;
      // Game-Specific Player Mapping API
      setGamePlayerMapping: (
        gameId: string,
        playerNum: number,
        deviceId: string
      ) => Promise<{ success: boolean; error?: string }>;
      clearGamePlayerMapping: (
        gameId: string,
        playerNum?: number
      ) => Promise<{ success: boolean; error?: string }>;
      listGamePlayerMappings: (gameId?: string) => Promise<{
        success: boolean;
        devices?: Array<{
          game_id: string;
          player_num: number;
          device_id: string;
        }>;
        error?: string;
      }>;
      // Predefined Effects Library API
      playEffect: (effectName: string) => Promise<PlayEffectResult>;
      listEffectsLibrary: () => Promise<EffectsListResult>;
      stopEffect: () => Promise<{ success: boolean; error?: string }>;
      ocrListEngines: () => Promise<OcrSettingsResult>;
      ocrGetSettings: () => Promise<OcrSettingsResult>;
      ocrSetEngine: (ocrEngine: string) => Promise<OcrSettingsResult>;
      ocrOpenWindowsLanguageSettings: () => Promise<{ success: boolean; error?: string }>;
      // USB LC relay / solenoid recoil
      relayListPorts: () => Promise<RelayListPortsResult>;
      relayConnect: (
        port: string,
        baud?: number,
        switchAddress?: number
      ) => Promise<RelayConnectResult>;
      relayDisconnect: () => Promise<{ success: boolean; error?: string }>;
      relayStatus: () => Promise<RelayStatusResult>;
      relaySet: (on: boolean) => Promise<RelaySetResult>;
      relayPulse: (durationMs?: number) => Promise<RelayPulseResult>;
      relayMouseStart: (options?: RelayMouseStartOptions) => Promise<RelayMouseStatusResult>;
      relayMouseStop: () => Promise<RelayMouseStatusResult>;
      relayMouseStatus: () => Promise<RelayMouseStatusResult>;
      recoilListPorts: () => Promise<RelayListPortsResult>;
      recoilConnect: (port: string) => Promise<{ success: boolean; recoil?: RecoilLinkStatus; error?: string }>;
      recoilDisconnect: () => Promise<{ success: boolean; error?: string }>;
      recoilStatus: () => Promise<{ success: boolean; connected: boolean; recoil?: RecoilLinkStatus | null; error?: string }>;
      recoilPulse: (durationMs?: number) => Promise<{ success: boolean; duration_ms?: number; recoil?: RecoilLinkStatus; error?: string }>;
      recoilSet: (on: boolean) => Promise<{ success: boolean; on?: boolean; recoil?: RecoilLinkStatus; error?: string }>;
      recoilFirmwareListImages: () => Promise<RecoilFirmwareImagesResult>;
      recoilFirmwareListTargets: () => Promise<RecoilFirmwareTargetsResult>;
      recoilFirmwareFlash: (payload: {
        targetPath?: string;
        role: RecoilFirmwareRole;
        imagePath?: string;
      }) => Promise<RecoilFirmwareFlashResult>;
      recoilFirmwareFlashEmitter: (payload?: {
        imagePath?: string;
      }) => Promise<RecoilFirmwareFlashResult>;
    };
  }
}

function ensureBridge(): NonNullable<Window["vestBridge"]> {
  if (typeof window === "undefined" || !window.vestBridge) {
    throw new Error(
      "Vest bridge is not available. This app must run in Electron."
    );
  }
  return window.vestBridge;
}

export async function fetchStatus(): Promise<VestStatus> {
  return await ensureBridge().getStatus();
}

export async function fetchEffects(): Promise<VestEffect[]> {
  return await ensureBridge().getEffects();
}

export async function triggerEffect(effect: VestEffect): Promise<void> {
  const result = await ensureBridge().triggerEffect(effect);
  // Check if the result indicates an error
  if (
    result &&
    typeof result === "object" &&
    "success" in result &&
    !result.success
  ) {
    throw new Error(result.error || "Failed to trigger effect");
  }
}

export async function stopAll(deviceId?: string): Promise<void> {
  const result = await ensureBridge().stopAll(deviceId);
  // Check if the result indicates an error
  if (
    result &&
    typeof result === "object" &&
    "success" in result &&
    !result.success
  ) {
    throw new Error(result.error || "Failed to stop all");
  }
}

export async function ping(): Promise<{ success: boolean; message?: string }> {
  return await ensureBridge().ping();
}

export async function listDevices(): Promise<VestDevice[]> {
  return await ensureBridge().listDevices();
}

export async function connectToDevice(
  deviceInfo: Partial<VestDevice>
): Promise<VestStatus> {
  return await ensureBridge().connectToDevice(deviceInfo);
}

export async function getDevicePreference(): Promise<Partial<VestDevice> | null> {
  return await ensureBridge().getDevicePreference();
}

export async function saveDevicePreference(
  deviceInfo: Partial<VestDevice>
): Promise<void> {
  const result = await ensureBridge().saveDevicePreference(deviceInfo);
  if (!result.success) {
    throw new Error(result.error || "Failed to save device preference");
  }
}

export async function clearDevicePreference(): Promise<void> {
  const result = await ensureBridge().clearDevicePreference();
  if (!result.success) {
    throw new Error(result.error || "Failed to clear device preference");
  }
}

// New daemon-related functions
export async function getDaemonStatus(): Promise<DaemonStatus> {
  return await ensureBridge().getDaemonStatus();
}

export async function reconnectDaemon(): Promise<void> {
  const result = await ensureBridge().reconnectDaemon();
  if (!result.success) {
    throw new Error(result.error || "Failed to reconnect to daemon");
  }
}

export function subscribeToDaemonEvents(
  callback: (event: DaemonEvent) => void
): () => void {
  return ensureBridge().onDaemonEvent(callback);
}

export function subscribeToDaemonStatus(
  callback: (status: DaemonStatus) => void
): () => void {
  return ensureBridge().onDaemonStatus(callback);
}

// -------------------------------------------------------------------------
// CS2 GSI Integration
// -------------------------------------------------------------------------

/**
 * Start the CS2 GSI server.
 * @param gsiPort Port for the GSI HTTP server (default 3000)
 */
export async function cs2Start(gsiPort = 3000): Promise<CS2StartResult> {
  return await ensureBridge().cs2Start(gsiPort);
}

/**
 * Stop the CS2 GSI server.
 */
export async function cs2Stop(): Promise<CS2StopResult> {
  return await ensureBridge().cs2Stop();
}

/**
 * Get CS2 GSI server status.
 */
export async function cs2Status(): Promise<CS2Status> {
  return await ensureBridge().cs2Status();
}

/**
 * Generate CS2 GSI config file content.
 * @param gsiPort Port for the GSI HTTP server
 */
export async function cs2GenerateConfig(
  gsiPort = 3000
): Promise<CS2ConfigResult> {
  return await ensureBridge().cs2GenerateConfig(gsiPort);
}

// -------------------------------------------------------------------------
// CS2 Config Path Management
// -------------------------------------------------------------------------

/**
 * Get the saved CS2 config path.
 */
export async function cs2GetConfigPath(): Promise<CS2ConfigPathResult> {
  return await ensureBridge().cs2GetConfigPath();
}

/**
 * Set the CS2 config path.
 */
export async function cs2SetConfigPath(configPath: string): Promise<void> {
  const result = await ensureBridge().cs2SetConfigPath(configPath);
  if (!result.success) {
    throw new Error(result.error || "Failed to save config path");
  }
}

/**
 * Auto-detect the CS2 config folder path.
 */
export async function cs2AutoDetectPath(): Promise<CS2AutoDetectResult> {
  return await ensureBridge().cs2AutoDetectPath();
}

/**
 * Open folder browser to select CS2 config path.
 */
export async function cs2BrowseConfigPath(): Promise<CS2BrowseResult> {
  return await ensureBridge().cs2BrowseConfigPath();
}

/**
 * Save the GSI config file directly to the CS2 folder.
 * @param gsiPort Port for the GSI HTTP server
 */
export async function cs2SaveConfigToCS2(
  gsiPort = 3000
): Promise<CS2SaveToCS2Result> {
  return await ensureBridge().cs2SaveConfigToCS2(gsiPort);
}

// -------------------------------------------------------------------------
// Half-Life: Alyx Integration
// -------------------------------------------------------------------------

/**
 * Start the Alyx console log watcher.
 * @param logPath Optional path to console.log (auto-detect if not provided)
 */
export async function alyxStart(logPath?: string): Promise<AlyxStartResult> {
  return await ensureBridge().alyxStart(logPath);
}

/**
 * Stop the Alyx console log watcher.
 */
export async function alyxStop(): Promise<AlyxStopResult> {
  return await ensureBridge().alyxStop();
}

/**
 * Get Alyx integration status.
 */
export async function alyxStatus(): Promise<AlyxStatus> {
  return await ensureBridge().alyxStatus();
}

/**
 * Get Alyx mod info (download URLs, install instructions).
 */
export async function alyxGetModInfo(): Promise<AlyxModInfoResult> {
  return await ensureBridge().alyxGetModInfo();
}

/**
 * Browse for Alyx console.log file.
 */
export async function alyxBrowseLogPath(): Promise<AlyxBrowseResult> {
  return await ensureBridge().alyxBrowseLogPath();
}

/**
 * Get saved Alyx settings.
 */
export async function alyxGetSettings(): Promise<AlyxSettingsResult> {
  return await ensureBridge().alyxGetSettings();
}

/**
 * Set Alyx settings (partial update).
 */
export async function alyxSetSettings(settings: {
  logPath?: string | null;
  enabledEvents?: Record<string, boolean>;
  solenoidRecoil?: Partial<SolenoidRecoilSettings>;
}): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().alyxSetSettings(settings);
}

/**
 * Set Alyx log path.
 */
export async function alyxSetLogPath(
  logPath: string | null
): Promise<{ success: boolean; modStatus?: AlyxModStatus; error?: string }> {
  return await ensureBridge().alyxSetLogPath(logPath);
}

export async function alyxCheckModInstalled(): Promise<
  { success: boolean } & AlyxModStatus & { error?: string }
> {
  return await ensureBridge().alyxCheckModInstalled();
}

export async function alyxInstallMod(): Promise<
  {
    success: boolean;
    copiedFiles?: string[];
    destination?: string;
    skillManifest?: {
      patched?: boolean;
      created?: boolean;
      alreadyPresent?: boolean;
    };
    error?: string;
  } & AlyxModStatus
> {
  return await ensureBridge().alyxInstallMod();
}

export type PistolWhipStatus = {
  running: boolean;
  events_received?: number;
  last_event_ts?: number | null;
  last_event_type?: string | null;
  error?: string;
};

export async function pistolwhipStart(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().pistolwhipStart();
}

export async function pistolwhipStop(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().pistolwhipStop();
}

export async function pistolwhipStatus(): Promise<PistolWhipStatus> {
  return await ensureBridge().pistolwhipStatus();
}

export async function pistolwhipGetSettings(): Promise<{
  success: boolean;
  gameDir?: string | null;
  solenoidRecoil?: SolenoidRecoilSettings;
  error?: string;
}> {
  return await ensureBridge().pistolwhipGetSettings();
}

export async function pistolwhipBrowseGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  canceled?: boolean;
  error?: string;
}> {
  return await ensureBridge().pistolwhipBrowseGameDir();
}

export async function pistolwhipGetGameDir(): Promise<{
  success: boolean;
  gameDir?: string | null;
  error?: string;
}> {
  return await ensureBridge().pistolwhipGetGameDir();
}

export async function pistolwhipCheckModInstalled(): Promise<{
  success: boolean;
  installed?: boolean;
  dllInstalled?: boolean;
  melonLoaderInstalled?: boolean;
  sourceAvailable?: boolean;
  missingFiles?: string[];
  gameDir?: string;
  error?: string;
}> {
  return await ensureBridge().pistolwhipCheckModInstalled();
}

export async function pistolwhipInstallMod(): Promise<{
  success: boolean;
  copiedFiles?: string[];
  destination?: string;
  warning?: string;
  error?: string;
}> {
  return await ensureBridge().pistolwhipInstallMod();
}

export async function pistolwhipSetSolenoidRecoil(
  solenoidRecoil: Partial<SolenoidRecoilSettings>
): Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }> {
  return await ensureBridge().pistolwhipSetSolenoidRecoil(solenoidRecoil);
}

export type Coj2Status = {
  running: boolean;
  events_received?: number;
  last_event_ts?: number | null;
  last_event_type?: string | null;
  error?: string;
};

export async function coj2Start(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().coj2Start();
}

export async function coj2Stop(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().coj2Stop();
}

export async function coj2Status(): Promise<Coj2Status> {
  return await ensureBridge().coj2Status();
}

export async function coj2GetSettings(): Promise<{
  success: boolean;
  gameDir?: string | null;
  solenoidRecoil?: SolenoidRecoilSettings;
  vestGunFire?: boolean;
  error?: string;
}> {
  return await ensureBridge().coj2GetSettings();
}

export async function coj2SetVestGunFire(
  enabled: boolean
): Promise<{ success: boolean; vestGunFire?: boolean; error?: string }> {
  return await ensureBridge().coj2SetVestGunFire(enabled);
}

export async function coj2BrowseGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  canceled?: boolean;
  error?: string;
}> {
  return await ensureBridge().coj2BrowseGameDir();
}

export async function coj2CheckModInstalled(): Promise<{
  success: boolean;
  installed?: boolean;
  gameFound?: boolean;
  engineDll?: boolean;
  dllInstalled?: boolean;
  logExists?: boolean;
  sourceAvailable?: boolean;
  missingFiles?: string[];
  gameDir?: string | null;
  logPath?: string | null;
  error?: string;
}> {
  return await ensureBridge().coj2CheckModInstalled();
}

export async function coj2InstallMod(options?: { pickFolder?: boolean }): Promise<{
  success: boolean;
  canceled?: boolean;
  copiedFiles?: string[];
  destination?: string;
  warning?: string;
  installed?: boolean;
  gameFound?: boolean;
  engineDll?: boolean;
  dllInstalled?: boolean;
  logExists?: boolean;
  built?: boolean;
  error?: string;
}> {
  return await ensureBridge().coj2InstallMod(options);
}

export async function coj2SetSolenoidRecoil(
  solenoidRecoil: Partial<SolenoidRecoilSettings>
): Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }> {
  return await ensureBridge().coj2SetSolenoidRecoil(solenoidRecoil);
}

export async function coj2DetectGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  error?: string;
}> {
  return await ensureBridge().coj2DetectGameDir();
}

export async function coj2OpenGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  error?: string;
}> {
  return await ensureBridge().coj2OpenGameDir();
}

export async function coj2OpenLog(): Promise<{
  success: boolean;
  logPath?: string;
  error?: string;
}> {
  return await ensureBridge().coj2OpenLog();
}

export async function coj2LaunchGame(): Promise<{
  success: boolean;
  method?: string;
  args?: string[];
  warning?: string;
  error?: string;
}> {
  return await ensureBridge().coj2LaunchGame();
}

export type Ut2004Status = {
  running: boolean;
  events_received?: number;
  last_event_ts?: number | null;
  last_event_type?: string | null;
  error?: string;
};

export async function ut2004Start(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().ut2004Start();
}

export async function ut2004Stop(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().ut2004Stop();
}

export async function ut2004Status(): Promise<Ut2004Status> {
  return await ensureBridge().ut2004Status();
}

export async function ut2004GetSettings(): Promise<{
  success: boolean;
  gameDir?: string | null;
  solenoidRecoil?: SolenoidRecoilSettings;
  enabledEvents?: Record<string, boolean>;
  error?: string;
}> {
  return await ensureBridge().ut2004GetSettings();
}

export async function ut2004SetSolenoidRecoil(
  solenoidRecoil: Partial<SolenoidRecoilSettings>
): Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }> {
  return await ensureBridge().ut2004SetSolenoidRecoil(solenoidRecoil);
}

export async function ut2004SetEnabledEvents(
  enabledEvents: Record<string, boolean>
): Promise<{ success: boolean; enabledEvents?: Record<string, boolean>; error?: string }> {
  return await ensureBridge().ut2004SetEnabledEvents(enabledEvents);
}

export async function ut2004BrowseGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  canceled?: boolean;
  error?: string;
}> {
  return await ensureBridge().ut2004BrowseGameDir();
}

export async function ut2004CheckModInstalled(): Promise<{
  success: boolean;
  installed?: boolean;
  gameFound?: boolean;
  gameFolderValid?: boolean;
  packageInstalled?: boolean;
  inputClassPatched?: boolean;
  inputClassConflict?: boolean;
  conflictClass?: string | null;
  uccPresent?: boolean;
  compileRequired?: boolean;
  uccMissing?: boolean;
  sourceAvailable?: boolean;
  missingFiles?: string[];
  gameDir?: string | null;
  error?: string;
}> {
  return await ensureBridge().ut2004CheckModInstalled();
}

export async function ut2004InstallMod(options?: { pickFolder?: boolean }): Promise<{
  success: boolean;
  canceled?: boolean;
  copiedFiles?: string[];
  destination?: string;
  warning?: string;
  installed?: boolean;
  gameFolderValid?: boolean;
  packageInstalled?: boolean;
  inputClassPatched?: boolean;
  inputClassConflict?: boolean;
  conflictClass?: string | null;
  error?: string;
}> {
  return await ensureBridge().ut2004InstallMod(options);
}

export async function ut2004DetectGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  error?: string;
}> {
  return await ensureBridge().ut2004DetectGameDir();
}

export async function ut2004OpenGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  error?: string;
}> {
  return await ensureBridge().ut2004OpenGameDir();
}

export async function ut2004LaunchGame(): Promise<{
  success: boolean;
  method?: string;
  warning?: string;
  error?: string;
}> {
  return await ensureBridge().ut2004LaunchGame();
}

export type BattleSisterStatus = {
  running: boolean;
  events_received?: number;
  last_event_ts?: number | null;
  last_event_type?: string | null;
  error?: string;
};

export async function battlesisterStart(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().battlesisterStart();
}

export async function battlesisterStop(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().battlesisterStop();
}

export async function battlesisterStatus(): Promise<BattleSisterStatus> {
  return await ensureBridge().battlesisterStatus();
}

export async function battlesisterGetSettings(): Promise<{
  success: boolean;
  gameDir?: string | null;
  solenoidRecoil?: SolenoidRecoilSettings;
  error?: string;
}> {
  return await ensureBridge().battlesisterGetSettings();
}

export async function battlesisterSetSolenoidRecoil(
  solenoidRecoil: Partial<SolenoidRecoilSettings>
): Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }> {
  return await ensureBridge().battlesisterSetSolenoidRecoil(solenoidRecoil);
}

export async function battlesisterBrowseGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  canceled?: boolean;
  error?: string;
}> {
  return await ensureBridge().battlesisterBrowseGameDir();
}

export async function battlesisterCheckModInstalled(): Promise<{
  success: boolean;
  installed?: boolean;
  dllInstalled?: boolean;
  melonLoaderInstalled?: boolean;
  sourceAvailable?: boolean;
  missingFiles?: string[];
  gameDir?: string;
  error?: string;
}> {
  return await ensureBridge().battlesisterCheckModInstalled();
}

export async function battlesisterInstallMod(): Promise<{
  success: boolean;
  copiedFiles?: string[];
  destination?: string;
  warning?: string;
  error?: string;
}> {
  return await ensureBridge().battlesisterInstallMod();
}

export type GunmanContractsStatus = {
  success?: boolean;
  running: boolean;
  events_received?: number;
  last_event_ts?: number | null;
  last_event_type?: string | null;
  error?: string;
};

export async function gunmancontractsStart(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().gunmancontractsStart();
}

export async function gunmancontractsStop(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().gunmancontractsStop();
}

export async function gunmancontractsStatus(): Promise<GunmanContractsStatus> {
  return await ensureBridge().gunmancontractsStatus();
}

export async function gunmancontractsGetSettings(): Promise<{
  success: boolean;
  gameDir?: string | null;
  solenoidRecoil?: SolenoidRecoilSettings;
  enabledEvents?: Record<string, boolean>;
  error?: string;
}> {
  return await ensureBridge().gunmancontractsGetSettings();
}

export async function gunmancontractsSetSolenoidRecoil(
  solenoidRecoil: Partial<SolenoidRecoilSettings>
): Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }> {
  return await ensureBridge().gunmancontractsSetSolenoidRecoil(solenoidRecoil);
}

export async function gunmancontractsSetEnabledEvents(
  enabledEvents: Record<string, boolean>
): Promise<{ success: boolean; enabledEvents?: Record<string, boolean>; error?: string }> {
  return await ensureBridge().gunmancontractsSetEnabledEvents(enabledEvents);
}

export async function gunmancontractsBrowseGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  canceled?: boolean;
  error?: string;
}> {
  return await ensureBridge().gunmancontractsBrowseGameDir();
}

export async function gunmancontractsCheckModInstalled(): Promise<{
  success: boolean;
  installed?: boolean;
  dllInstalled?: boolean;
  melonLoaderInstalled?: boolean;
  sourceAvailable?: boolean;
  missingFiles?: string[];
  gameDir?: string;
  error?: string;
}> {
  return await ensureBridge().gunmancontractsCheckModInstalled();
}

export async function gunmancontractsInstallMod(): Promise<{
  success: boolean;
  copiedFiles?: string[];
  destination?: string;
  warning?: string;
  error?: string;
}> {
  return await ensureBridge().gunmancontractsInstallMod();
}

export type DarktideStatus = {
  success?: boolean;
  running: boolean;
  events_received?: number;
  last_event_ts?: number | null;
  last_event_type?: string | null;
  error?: string;
};

export async function darktideStart(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().darktideStart();
}

export async function darktideStop(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().darktideStop();
}

export async function darktideStatus(): Promise<DarktideStatus> {
  return await ensureBridge().darktideStatus();
}

export async function darktideGetSettings(): Promise<{
  success: boolean;
  gameDir?: string | null;
  solenoidRecoil?: SolenoidRecoilSettings;
  enabledEvents?: Record<string, boolean>;
  error?: string;
}> {
  return await ensureBridge().darktideGetSettings();
}

export async function darktideSetSolenoidRecoil(
  solenoidRecoil: Partial<SolenoidRecoilSettings>
): Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }> {
  return await ensureBridge().darktideSetSolenoidRecoil(solenoidRecoil);
}

export async function darktideSetEnabledEvents(
  enabledEvents: Record<string, boolean>
): Promise<{ success: boolean; enabledEvents?: Record<string, boolean>; error?: string }> {
  return await ensureBridge().darktideSetEnabledEvents(enabledEvents);
}

export async function darktideBrowseGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  canceled?: boolean;
  error?: string;
}> {
  return await ensureBridge().darktideBrowseGameDir();
}

export async function darktideCheckModInstalled(): Promise<{
  success: boolean;
  installed?: boolean;
  loaderInstalled?: boolean;
  dmfInstalled?: boolean;
  modInstalled?: boolean;
  loadOrderInstalled?: boolean;
  sourceAvailable?: boolean;
  missingFiles?: string[];
  gameDir?: string;
  error?: string;
}> {
  return await ensureBridge().darktideCheckModInstalled();
}

export async function darktideInstallMod(): Promise<{
  success: boolean;
  copiedFiles?: string[];
  destination?: string;
  warning?: string;
  error?: string;
}> {
  return await ensureBridge().darktideInstallMod();
}

export type Vermintide2Status = {
  success?: boolean;
  running: boolean;
  events_received?: number;
  last_event_ts?: number | null;
  last_event_type?: string | null;
  error?: string;
};

export async function vermintide2Start(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().vermintide2Start();
}

export async function vermintide2Stop(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().vermintide2Stop();
}

export async function vermintide2Status(): Promise<Vermintide2Status> {
  return await ensureBridge().vermintide2Status();
}

export async function vermintide2GetSettings(): Promise<{
  success: boolean;
  gameDir?: string | null;
  solenoidRecoil?: SolenoidRecoilSettings;
  enabledEvents?: Record<string, boolean>;
  error?: string;
}> {
  return await ensureBridge().vermintide2GetSettings();
}

export async function vermintide2SetSolenoidRecoil(
  solenoidRecoil: Partial<SolenoidRecoilSettings>
): Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }> {
  return await ensureBridge().vermintide2SetSolenoidRecoil(solenoidRecoil);
}

export async function vermintide2SetEnabledEvents(
  enabledEvents: Record<string, boolean>
): Promise<{ success: boolean; enabledEvents?: Record<string, boolean>; error?: string }> {
  return await ensureBridge().vermintide2SetEnabledEvents(enabledEvents);
}

export async function vermintide2BrowseGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  canceled?: boolean;
  error?: string;
}> {
  return await ensureBridge().vermintide2BrowseGameDir();
}

export async function vermintide2CheckModInstalled(): Promise<{
  success: boolean;
  installed?: boolean;
  gameInstalled?: boolean;
  vmfInstalled?: boolean;
  modInstalled?: boolean;
  sourceAvailable?: boolean;
  missingFiles?: string[];
  gameDir?: string;
  error?: string;
}> {
  return await ensureBridge().vermintide2CheckModInstalled();
}

export async function vermintide2InstallMod(): Promise<{
  success: boolean;
  copiedFiles?: string[];
  destination?: string;
  warning?: string;
  error?: string;
}> {
  return await ensureBridge().vermintide2InstallMod();
}

export type CyberpunkStatus = {
  success?: boolean;
  running: boolean;
  events_received?: number;
  last_event_ts?: number | null;
  last_event_type?: string | null;
  error?: string;
};

export async function cyberpunkStart(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().cyberpunkStart();
}

export async function cyberpunkStop(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().cyberpunkStop();
}

export async function cyberpunkStatus(): Promise<CyberpunkStatus> {
  return await ensureBridge().cyberpunkStatus();
}

export async function cyberpunkGetSettings(): Promise<{
  success: boolean;
  gameDir?: string | null;
  solenoidRecoil?: SolenoidRecoilSettings;
  enabledEvents?: Record<string, boolean>;
  skipLauncher?: boolean;
  error?: string;
}> {
  return await ensureBridge().cyberpunkGetSettings();
}

export async function cyberpunkSetSolenoidRecoil(
  solenoidRecoil: Partial<SolenoidRecoilSettings>
): Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }> {
  return await ensureBridge().cyberpunkSetSolenoidRecoil(solenoidRecoil);
}

export async function cyberpunkSetEnabledEvents(
  enabledEvents: Record<string, boolean>
): Promise<{ success: boolean; enabledEvents?: Record<string, boolean>; error?: string }> {
  return await ensureBridge().cyberpunkSetEnabledEvents(enabledEvents);
}

export async function cyberpunkSetSkipLauncher(
  skipLauncher: boolean
): Promise<{ success: boolean; skipLauncher?: boolean; error?: string }> {
  return await ensureBridge().cyberpunkSetSkipLauncher(skipLauncher);
}

export async function cyberpunkBrowseGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  canceled?: boolean;
  error?: string;
}> {
  return await ensureBridge().cyberpunkBrowseGameDir();
}

export async function cyberpunkCheckModInstalled(): Promise<{
  success: boolean;
  installed?: boolean;
  dllInstalled?: boolean;
  scriptsInstalled?: boolean;
  red4extInstalled?: boolean;
  redscriptInstalled?: boolean;
  sourceAvailable?: boolean;
  missingFiles?: string[];
  gameDir?: string;
  error?: string;
}> {
  return await ensureBridge().cyberpunkCheckModInstalled();
}

export async function cyberpunkInstallMod(): Promise<{
  success: boolean;
  copiedFiles?: string[];
  destination?: string;
  warning?: string;
  error?: string;
}> {
  return await ensureBridge().cyberpunkInstallMod();
}

export async function cyberpunkLaunchGame(): Promise<{
  success: boolean;
  method?: string;
  skipLauncher?: boolean;
  args?: string[];
  warning?: string;
  error?: string;
}> {
  return await ensureBridge().cyberpunkLaunchGame();
}

export type Titanfall2Status = {
  success?: boolean;
  running: boolean;
  events_received?: number;
  last_event_ts?: number | null;
  last_event_type?: string | null;
  error?: string;
};

export async function titanfall2Start(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().titanfall2Start();
}

export async function titanfall2Stop(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().titanfall2Stop();
}

export async function titanfall2Status(): Promise<Titanfall2Status> {
  return await ensureBridge().titanfall2Status();
}

export async function titanfall2GetSettings(): Promise<{
  success: boolean;
  gameDir?: string | null;
  solenoidRecoil?: SolenoidRecoilSettings;
  error?: string;
}> {
  return await ensureBridge().titanfall2GetSettings();
}

export async function titanfall2SetSolenoidRecoil(
  solenoidRecoil: Partial<SolenoidRecoilSettings>
): Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }> {
  return await ensureBridge().titanfall2SetSolenoidRecoil(solenoidRecoil);
}

export async function titanfall2BrowseGameDir(): Promise<{
  success: boolean;
  gameDir?: string;
  canceled?: boolean;
  error?: string;
}> {
  return await ensureBridge().titanfall2BrowseGameDir();
}

export type Titanfall2ProfileStatus = {
  name: string;
  dir: string;
  kind: "vr" | "flat" | "other";
  installed: boolean;
  dllInstalled?: boolean;
  modInstalled?: boolean;
  missingFiles?: string[];
};

export async function titanfall2CheckModInstalled(): Promise<{
  success: boolean;
  installed?: boolean;
  allProfilesInstalled?: boolean;
  dllInstalled?: boolean;
  modInstalled?: boolean;
  sourceAvailable?: boolean;
  missingFiles?: string[];
  gameDir?: string;
  gameRoot?: string;
  tf2vrDir?: string;
  profiles?: Titanfall2ProfileStatus[];
  error?: string;
}> {
  return await ensureBridge().titanfall2CheckModInstalled();
}

export async function titanfall2InstallMod(): Promise<{
  success: boolean;
  copiedFiles?: string[];
  destination?: string;
  destinations?: Array<{ name: string; kind: string; dir: string }>;
  profilesInstalled?: string[];
  warning?: string;
  error?: string;
}> {
  return await ensureBridge().titanfall2InstallMod();
}

export type StarCitizenStatus = {
  success?: boolean;
  running: boolean;
  connected?: boolean;
  events_received?: number;
  last_event_ts?: number | null;
  last_event_type?: string | null;
  telemetry_port?: number | null;
  error?: string;
};

export async function starcitizenStart(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().starcitizenStart();
}

export async function starcitizenStop(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().starcitizenStop();
}

export async function starcitizenStatus(): Promise<StarCitizenStatus> {
  return await ensureBridge().starcitizenStatus();
}

export async function starcitizenGetSettings(): Promise<{
  success: boolean;
  telemetryHost?: string;
  telemetryPort?: number;
  telemetryPassphrase?: string;
  solenoidRecoil?: SolenoidRecoilSettings;
  enabledEvents?: Record<string, boolean>;
  error?: string;
}> {
  return await ensureBridge().starcitizenGetSettings();
}

export async function starcitizenSetSolenoidRecoil(
  solenoidRecoil: Partial<SolenoidRecoilSettings>
): Promise<{ success: boolean; solenoidRecoil?: SolenoidRecoilSettings; error?: string }> {
  return await ensureBridge().starcitizenSetSolenoidRecoil(solenoidRecoil);
}

export async function starcitizenSetEnabledEvents(
  enabledEvents: Record<string, boolean>
): Promise<{ success: boolean; enabledEvents?: Record<string, boolean>; error?: string }> {
  return await ensureBridge().starcitizenSetEnabledEvents(enabledEvents);
}

export async function starcitizenSetTelemetryEndpoint(payload: {
  host?: string;
  port?: number;
}): Promise<{
  success: boolean;
  telemetryHost?: string;
  telemetryPort?: number;
  error?: string;
}> {
  return await ensureBridge().starcitizenSetTelemetryEndpoint(payload);
}

export async function starcitizenSetTelemetryPassphrase(
  passphrase: string
): Promise<{
  success: boolean;
  telemetryPassphrase?: string;
  hasPassphrase?: boolean;
  error?: string;
}> {
  return await ensureBridge().starcitizenSetTelemetryPassphrase(passphrase);
}

// -------------------------------------------------------------------------
// Predefined Effects Library
// -------------------------------------------------------------------------

/**
 * Play a predefined effect by name.
 * @param effectName Name of the effect to play (e.g., "machinegun_front")
 */
export async function playEffect(effectName: string): Promise<PlayEffectResult> {
  return await ensureBridge().playEffect(effectName);
}

/**
 * List all available predefined effects.
 * Returns effects organized by category.
 */
export async function listEffectsLibrary(): Promise<EffectsListResult> {
  return await ensureBridge().listEffectsLibrary();
}

/**
 * Stop any currently playing effect (emergency stop).
 */
export async function stopEffect(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().stopEffect();
}

// -------------------------------------------------------------------------
// Generic Screen Health Watcher
// -------------------------------------------------------------------------

export async function screenHealthExportProfile(profile: Record<string, any>) {
  return await ensureBridge().screenHealthExportProfile(profile);
}

export async function screenHealthLoadProfile() {
  return await ensureBridge().screenHealthLoadProfile();
}

export async function screenHealthGetSettings() {
  return await ensureBridge().screenHealthGetSettings();
}

export async function screenHealthSetSettings(settings: Partial<ScreenHealthSettings>) {
  return await ensureBridge().screenHealthSetSettings(settings);
}

export async function screenHealthChooseScreenshotsDir() {
  return await ensureBridge().screenHealthChooseScreenshotsDir();
}

export async function screenHealthOpenScreenshotsDir() {
  return await ensureBridge().screenHealthOpenScreenshotsDir();
}

export async function screenHealthListScreenshots() {
  return await ensureBridge().screenHealthListScreenshots();
}

export async function screenHealthGetScreenshotDataUrl(filename: string) {
  return await ensureBridge().screenHealthGetScreenshotDataUrl(filename);
}

export async function screenHealthDeleteScreenshot(filename: string) {
  return await ensureBridge().screenHealthDeleteScreenshot(filename);
}

export async function screenHealthClearScreenshots() {
  return await ensureBridge().screenHealthClearScreenshots();
}

export async function screenHealthSelectExistingScreenshot() {
  return await ensureBridge().screenHealthSelectExistingScreenshot();
}

export async function screenHealthEncodeCalibrationScreenshot(payload: {
  path?: string;
  dataUrl?: string;
  url?: string;
  shot?: ScreenHealthCalibrationScreenshot;
}) {
  return await ensureBridge().screenHealthEncodeCalibrationScreenshot(payload);
}

export async function screenHealthMaterializeCalibrationScreenshot(payload: {
  path?: string;
  dataUrl?: string;
  url?: string;
  shot?: ScreenHealthCalibrationScreenshot;
}) {
  return await ensureBridge().screenHealthMaterializeCalibrationScreenshot(payload);
}

export async function screenHealthCaptureCalibrationScreenshot(monitorIndex = 1) {
  return await ensureBridge().screenHealthCaptureCalibrationScreenshot(monitorIndex);
}

export async function screenHealthCaptureRoiDebugImages(
  monitorIndex: number,
  rois: Array<{ name: string; rect: { x: number; y: number; w: number; h: number } }>
) {
  return await ensureBridge().screenHealthCaptureRoiDebugImages(monitorIndex, rois);
}

export async function screenHealthStart(profile: Record<string, any>): Promise<ScreenHealthStartResult> {
  return await ensureBridge().screenHealthStart(profile);
}

export async function screenHealthStop(): Promise<ScreenHealthStopResult> {
  return await ensureBridge().screenHealthStop();
}

export async function screenHealthStatus(): Promise<ScreenHealthStatus> {
  return await ensureBridge().screenHealthStatus();
}

export async function screenHealthTestProfileOnScreenshot(
  profile: Record<string, any>,
  imagePath: string,
  outputDir?: string | null
): Promise<ScreenHealthTestResult> {
  return await ensureBridge().screenHealthTestProfileOnScreenshot(profile, imagePath, outputDir ?? null);
}

/**
 * List all local profiles stored in storage.
 */
export async function screenHealthListProfiles(): Promise<ScreenHealthListProfilesResult> {
  return await ensureBridge().screenHealthListProfiles();
}

/**
 * Save a profile to local storage. Pass `id` to update an existing profile; omit `id` to create a new one.
 */
export async function screenHealthSaveProfile(profileData: {
  name: string;
  profile: Record<string, any>;
  id?: string;
}): Promise<ScreenHealthSaveProfileResult> {
  return await ensureBridge().screenHealthSaveProfile(profileData);
}

/**
 * Delete a profile from local storage.
 * @param profileId Profile ID to delete
 */
export async function screenHealthDeleteProfile(profileId: string): Promise<ScreenHealthDeleteProfileResult> {
  return await ensureBridge().screenHealthDeleteProfile(profileId);
}

/**
 * Get a specific profile by ID from local storage.
 * @param profileId Profile ID to retrieve
 */
export async function screenHealthGetProfile(profileId: string): Promise<ScreenHealthGetProfileResult> {
  return await ensureBridge().screenHealthGetProfile(profileId);
}

export async function ocrListEngines(): Promise<OcrSettingsResult> {
  return await ensureBridge().ocrListEngines();
}

export async function ocrGetSettings(): Promise<OcrSettingsResult> {
  return await ensureBridge().ocrGetSettings();
}

export async function ocrSetEngine(ocrEngine: string): Promise<OcrSettingsResult> {
  return await ensureBridge().ocrSetEngine(ocrEngine);
}

export async function ocrOpenWindowsLanguageSettings(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().ocrOpenWindowsLanguageSettings();
}

// -------------------------------------------------------------------------
// USB LC relay / solenoid recoil
// -------------------------------------------------------------------------

export async function relayListPorts(): Promise<RelayListPortsResult> {
  return await ensureBridge().relayListPorts();
}

export async function relayConnect(
  port: string,
  baud = 9600,
  switchAddress = 1
): Promise<RelayConnectResult> {
  return await ensureBridge().relayConnect(port, baud, switchAddress);
}

export async function relayDisconnect(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().relayDisconnect();
}

export async function relayStatus(): Promise<RelayStatusResult> {
  return await ensureBridge().relayStatus();
}

export async function relaySet(on: boolean): Promise<RelaySetResult> {
  return await ensureBridge().relaySet(on);
}

export async function relayPulse(durationMs = 40): Promise<RelayPulseResult> {
  return await ensureBridge().relayPulse(durationMs);
}

export async function recoilListPorts(): Promise<RelayListPortsResult> {
  return await ensureBridge().recoilListPorts();
}

export async function recoilConnect(
  port: string
): Promise<{ success: boolean; recoil?: RecoilLinkStatus; error?: string }> {
  return await ensureBridge().recoilConnect(port);
}

export async function recoilDisconnect(): Promise<{ success: boolean; error?: string }> {
  return await ensureBridge().recoilDisconnect();
}

export async function recoilStatus(): Promise<{
  success: boolean;
  connected: boolean;
  recoil?: RecoilLinkStatus | null;
  error?: string;
}> {
  return await ensureBridge().recoilStatus();
}

export async function recoilPulse(
  durationMs = 25
): Promise<{ success: boolean; duration_ms?: number; recoil?: RecoilLinkStatus; error?: string }> {
  return await ensureBridge().recoilPulse(durationMs);
}

export async function recoilSet(
  on: boolean
): Promise<{ success: boolean; on?: boolean; recoil?: RecoilLinkStatus; error?: string }> {
  return await ensureBridge().recoilSet(on);
}

export async function recoilFirmwareListImages(): Promise<RecoilFirmwareImagesResult> {
  return await ensureBridge().recoilFirmwareListImages();
}

export async function recoilFirmwareListTargets(): Promise<RecoilFirmwareTargetsResult> {
  return await ensureBridge().recoilFirmwareListTargets();
}

export async function recoilFirmwareFlash(payload: {
  targetPath?: string;
  role: RecoilFirmwareRole;
  imagePath?: string;
}): Promise<RecoilFirmwareFlashResult> {
  return await ensureBridge().recoilFirmwareFlash(payload);
}

export async function recoilFirmwareFlashEmitter(payload: {
  imagePath?: string;
} = {}): Promise<RecoilFirmwareFlashResult> {
  return await ensureBridge().recoilFirmwareFlashEmitter(payload);
}

export async function relayMouseStart(
  options: RelayMouseStartOptions = {}
): Promise<RelayMouseStatusResult> {
  return await ensureBridge().relayMouseStart(options);
}

export async function relayMouseStop(): Promise<RelayMouseStatusResult> {
  return await ensureBridge().relayMouseStop();
}

export async function relayMouseStatus(): Promise<RelayMouseStatusResult> {
  return await ensureBridge().relayMouseStatus();
}
