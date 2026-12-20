import { ReactNode } from "react";

/**
 * Configuration for an integrated game
 */
export interface IntegratedGameConfig {
  /** Unique identifier for the game */
  id: string;
  /** Display name */
  name: string;
  /**
   * Longer blurb for the game detail page only (not shown in the Games list).
   */
  description: string;
  /** Games list: drives vest haptics */
  vest?: boolean;
  /** Games list: drives solenoid / Recoil Link */
  recoil?: boolean;
  /**
   * Optional local cover image (bundled asset URL). Preferred over Steam art /
   * initials when set — used for non-Steam tools like Screen Health.
   */
  coverImage?: string;
  /** Steam App ID if available (for launch button) */
  steamAppId?: number;
  /** Steam launch options */
  steamLaunchOptions?: string;
  /** Whether this game has a setup guide */
  hasSetupGuide?: boolean;
  /** Whether this game has configuration options */
  hasConfiguration?: boolean;
  /** Whether this game requires a mod */
  requiresMod?: boolean;
  /** Tags for filtering. A `beta` tag also shows a Beta chip on the Games list. */
  tags?: string[];
}

/**
 * Status of a game integration
 */
export interface GameIntegrationStatus {
  running: boolean;
  events_received?: number;
  last_event_ts?: number | null;
  last_event_type?: string | null;
  [key: string]: unknown;
}

/**
 * A game event in the live log
 */
export interface GameEvent {
  id: string;
  type: string;
  ts: number;
  params?: Record<string, unknown>;
}

/**
 * Event display configuration
 */
export interface EventDisplayInfo {
  label: string;
  icon: string;
  color: string;
}

/**
 * Setup guide step
 */
export interface SetupStep {
  title: string;
  description: string | ReactNode;
  downloadUrl?: string;
  downloadLabel?: string;
}

/**
 * Link to an upstream mod or author we built on.
 */
export interface ModCreditLink {
  label: string;
  url: string;
}

/**
 * Mod information
 */
export interface ModInfo {
  name: string;
  /** Primary download URL (used when downloadLinks is omitted). Optional for first-party bundled mods. */
  downloadUrl?: string;
  /**
   * Optional labeled download URLs (e.g. RED4ext + redscript).
   * Prefer these over a single Download button when set.
   * UI copies the URL on click / right-click (Electron can't browse Nexus well).
   */
  downloadLinks?: ModCreditLink[];
  /** Upstream / original mod repo (also used as the Setup Guide "Original mod" button). */
  githubUrl?: string;
  installInstructions: string[];
  /**
   * Always-visible attribution when our integration is based on someone else's
   * hooks, effects map, or public mod (e.g. floh-bhaptics).
   */
  credits?: {
    summary: string;
    links: ModCreditLink[];
  };
}

/**
 * Props for the game integration page template
 */
export interface GameIntegrationPageProps {
  /** Game configuration */
  game: IntegratedGameConfig;
  
  /** Current status */
  status: GameIntegrationStatus;
  
  /** Is loading */
  loading?: boolean;
  
  /** Error message */
  error?: string | null;
  
  /** Game events for the log */
  events: GameEvent[];
  
  /** Event type to display info mapping */
  eventDisplayMap?: Record<string, EventDisplayInfo>;
  
  /** Start the integration */
  onStart: () => void;
  
  /** Stop the integration */
  onStop: () => void;
  
  /** Clear events */
  onClearEvents: () => void;
  
  /** Format event details for display */
  formatEventDetails?: (event: GameEvent) => string;
  
  /** Setup guide content */
  setupGuide?: ReactNode;
  
  /** Configuration panel content */
  configurationPanel?: ReactNode;
  
  /** Mod information */
  modInfo?: ModInfo;
  
  /** Additional stats to show */
  additionalStats?: ReactNode;

  /**
   * Override Steam launch options for the Launch button.
   * Pass `undefined` to use `game.steamLaunchOptions`; pass `null` or `""` for none.
   */
  steamLaunchOptionsOverride?: string | null;

  /**
   * Custom launch handler (e.g. Cyberpunk needs steam -applaunch for --launcher-skip).
   * When set, replaces the default steam:// `<a href>` button.
   */
  onLaunch?: () => void | Promise<void>;

  /** Extra controls rendered under the Start / Launch button row */
  controlsExtra?: ReactNode;

  /** Use full content width (no max-width cap). Useful for screenshot-heavy UIs. */
  wide?: boolean;

  /** Children content */
  children?: ReactNode;
}
