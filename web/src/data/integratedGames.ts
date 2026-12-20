import type { IntegratedGameConfig } from "../types/integratedGames";
import screenHealthCover from "../assets/screen-health-cover.jpg";
import starCitizenCover from "../assets/starcitizen-cover.jpg";

/**
 * Registry of all integrated games
 * Games are displayed in alphabetical order on the main page
 */
export const integratedGames: IntegratedGameConfig[] = [
  {
    id: "screen_health",
    name: "Generic Screen Health",
    description: "Screen-based hit detection via configurable ROIs",
    vest: true,
    recoil: true,
    coverImage: screenHealthCover,
    hasConfiguration: true,
    hasSetupGuide: true,
    tags: ["universal", "screen-capture", "beta"],
  },
  {
    id: "cs2",
    name: "Counter-Strike 2",
    description: "GSI-based haptic feedback for damage, kills, and events",
    vest: true,
    steamAppId: 730,
    hasConfiguration: true,
    hasSetupGuide: true,
    tags: ["fps", "competitive", "valve"],
  },
  {
    id: "alyx",
    name: "Half-Life: Alyx",
    description: "VR haptic integration via console log monitoring",
    vest: true,
    recoil: true,
    steamAppId: 546560,
    steamLaunchOptions: "-condebug",
    hasSetupGuide: true,
    requiresMod: true,
    tags: ["vr", "fps", "valve"],
  },
  {
    id: "mafia3",
    name: "Mafia III: Definitive Edition",
    description: "ScriptHook log tail for gunfire, reloads, armor, and crashes",
    vest: true,
    recoil: true,
    steamAppId: 360430,
    hasConfiguration: true,
    hasSetupGuide: true,
    requiresMod: true,
    tags: ["fps", "action", "beta"],
  },
  {
    id: "l4d2",
    name: "Left 4 Dead 2",
    description: "Console log-based haptic feedback for zombie survival",
    vest: true,
    recoil: true,
    steamAppId: 550,
    steamLaunchOptions: "-condebug",
    hasConfiguration: true,
    hasSetupGuide: true,
    tags: ["fps", "coop", "valve", "zombie"],
  },
  {
    id: "pistolwhip",
    name: "Pistol Whip",
    description: "VR rhythm shooter haptics via MelonLoader TCP events",
    vest: true,
    recoil: true,
    steamAppId: 1079800,
    hasConfiguration: true,
    hasSetupGuide: true,
    requiresMod: true,
    tags: ["vr", "rhythm", "fps", "beta"],
  },
  {
    id: "coj2",
    name: "Call of Juarez: Bound in Blood",
    description: "Native dinput8 probe for gun/bow fire and hits (SP + MP)",
    vest: true,
    recoil: true,
    steamAppId: 21980,
    steamLaunchOptions: "-nologos",
    hasConfiguration: true,
    hasSetupGuide: true,
    requiresMod: true,
    tags: ["fps", "western", "beta"],
  },
  {
    id: "ut2004",
    name: "Unreal Tournament 2004",
    description: "Client-only UnrealScript TCP events for LAN / Instant Action",
    vest: true,
    recoil: true,
    steamAppId: 13250,
    hasConfiguration: true,
    hasSetupGuide: true,
    requiresMod: true,
    tags: ["fps", "arena", "beta"],
  },
  {
    id: "battlesister",
    name: "Warhammer 40,000: Battle Sister",
    description: "VR shooter haptics via MelonLoader TCP events",
    vest: true,
    recoil: true,
    steamAppId: 1733890,
    hasConfiguration: true,
    hasSetupGuide: true,
    requiresMod: true,
    tags: ["vr", "fps", "warhammer", "beta"],
  },
  {
    id: "darktide",
    name: "Warhammer 40,000: Darktide",
    description: "Co-op shooter haptics via DMF TCP events, with optional block feedback",
    vest: true,
    recoil: true,
    steamAppId: 1361210,
    hasConfiguration: true,
    hasSetupGuide: true,
    requiresMod: true,
    tags: ["fps", "coop", "warhammer", "beta"],
  },
  {
    id: "vermintide2",
    name: "Warhammer: Vermintide 2",
    description: "Co-op melee haptics via VMF TCP events, with optional block feedback",
    vest: true,
    recoil: true,
    steamAppId: 552500,
    hasConfiguration: true,
    hasSetupGuide: true,
    requiresMod: true,
    tags: ["fps", "coop", "warhammer", "beta"],
  },
  {
    id: "gunmancontracts",
    name: "Gunman Contracts Standalone",
    description: "VR shooter haptics via MelonLoader TCP events",
    vest: true,
    recoil: true,
    steamAppId: 2421750,
    hasConfiguration: true,
    hasSetupGuide: true,
    requiresMod: true,
    tags: ["vr", "fps", "western", "beta"],
  },
  {
    id: "cyberpunk",
    name: "Cyberpunk 2077",
    description: "Hit + gunfire recoil via RED4ext/redscript TCP events",
    vest: true,
    recoil: true,
    steamAppId: 1091500,
    hasConfiguration: true,
    hasSetupGuide: true,
    requiresMod: true,
    tags: ["fps", "rpg", "beta"],
  },
  {
    id: "titanfall2",
    name: "Titanfall 2",
    description: "Campaign vest + gun recoil via Northstar (flat + VR profiles)",
    vest: true,
    recoil: true,
    steamAppId: 1237970,
    hasConfiguration: true,
    hasSetupGuide: true,
    requiresMod: true,
    tags: ["vr", "fps", "titanfall", "beta"],
  },
  {
    id: "starcitizen",
    name: "Star Citizen",
    description: "Local telemetry haptics + Recoil Link for FPS and ship guns",
    vest: true,
    recoil: true,
    coverImage: starCitizenCover,
    hasConfiguration: true,
    hasSetupGuide: true,
    tags: ["space", "sim", "fps", "telemetry", "beta"],
  },
];

/**
 * Get a game by its ID
 */
export function getIntegratedGame(id: string): IntegratedGameConfig | undefined {
  return integratedGames.find(g => g.id === id);
}

/**
 * Get games sorted alphabetically
 */
export function getIntegratedGamesSorted(): IntegratedGameConfig[] {
  return [...integratedGames].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Filter games by search query
 */
export function filterIntegratedGames(games: IntegratedGameConfig[], query: string): IntegratedGameConfig[] {
  const q = query.toLowerCase().trim();
  if (!q) return games;

  return games.filter(game =>
    game.name.toLowerCase().includes(q) ||
    game.description.toLowerCase().includes(q) ||
    (q === "vest" && game.vest) ||
    (q === "recoil" && game.recoil) ||
    (q === "mod" && game.requiresMod) ||
    game.tags?.some(tag => tag.toLowerCase().includes(q))
  );
}
