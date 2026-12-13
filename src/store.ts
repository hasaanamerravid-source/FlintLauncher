import { createSignal } from "solid-js";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import type {
  Profile,
  LaunchResult,
  VersionManifest,
  McVersion,
  InstallProgress,
  LaunchProgress,
  GameStatus,
  GameLogLine,
  Tab,
  ModHit,
  ModEntry,
  ModInstallReport,
  ModProjectDetail,
  ModVersionSummary,
} from "./types";
import classicWallpaper from "./assets/images/hero-chase-the-skies.jpg";
import islandWallpaper from "./assets/images/wallpaper-island.jpg";
import caveWallpaper from "./assets/images/wallpaper-cave.jpg";
import oceanWallpaper from "./assets/images/wallpaper-ocean.jpg";
import mineshaftWallpaper from "./assets/images/wallpaper-mineshaft.jpg";
import mangroveWallpaper from "./assets/images/wallpaper-mangrove.jpg";
import sunsetWallpaper from "./assets/images/wallpaper-sunset.jpg";
import spireWallpaper from "./assets/images/wallpaper-spire.jpg";
import geyserWallpaper from "./assets/images/wallpaper-geyser.jpg";
import ghastsWallpaper from "./assets/images/wallpaper-ghasts.jpg";
import jungleWallpaper from "./assets/images/wallpaper-jungle.jpg";
import lavaWallpaper from "./assets/images/wallpaper-lava.jpg";
import savannaWallpaper from "./assets/images/wallpaper-savanna.jpg";
import anniversaryWallpaper from "./assets/images/wallpaper-anniversary.jpg";
import bundleWallpaper from "./assets/images/wallpaper-bundle.jpg";
import dungeonsWallpaper from "./assets/images/wallpaper-dungeons.jpg";
import deepFreezeWallpaper from "./assets/images/wallpaper-deep-freeze.jpg";
import deepFreezeKeyArtWallpaper from "./assets/images/wallpaper-deep-freeze-key-art.jpg";
import frozenSteveWallpaper from "./assets/images/wallpaper-frozen-steve.jpg";
import brittleIceCreviceWallpaper from "./assets/images/wallpaper-brittle-ice-crevice.jpg";
import iceCrystalsWallpaper from "./assets/images/wallpaper-ice-crystals.jpg";
import largeIciclesWallpaper from "./assets/images/wallpaper-large-icicles.jpg";
import grandHallWallpaper from "./assets/images/wallpaper-grand-hall.jpg";
import coldSulfurCubesWallpaper from "./assets/images/wallpaper-cold-sulfur-cubes.jpg";
import deepFreezeNameRevealWallpaper from "./assets/images/wallpaper-deep-freeze-name-reveal.jpg";
import deepFreezePromoWallpaper from "./assets/images/wallpaper-deep-freeze-promo.jpg";
import trailsAndTalesWallpaper from "./assets/images/wallpaper-trails-and-tales.jpg";
import netherUpdateWallpaper from "./assets/images/wallpaper-nether-update.jpg";
import cavesAndCliffsWallpaper from "./assets/images/wallpaper-caves-and-cliffs.jpg";
import wildUpdateWallpaper from "./assets/images/wallpaper-wild-update.jpg";
import mountsOfMayhemWallpaper from "./assets/images/wallpaper-mounts-of-mayhem.jpg";
import bundlesOfBraveryWallpaper from "./assets/images/wallpaper-bundles-of-bravery.jpg";
import chaseTheSkiesSkyWallpaper from "./assets/images/wallpaper-chase-the-skies-sky.jpg";
import trialSpawnerWallpaper from "./assets/images/wallpaper-trial-spawner.jpg";
import miningSunsetWallpaper from "./assets/images/wallpaper-mining-sunset.jpg";
import paleGardenWallpaper from "./assets/images/wallpaper-pale-garden.jpg";
import wildernessBoundWallpaper from "./assets/images/wallpaper-wilderness-bound.jpg";

export const APP_VERSION = "1.1.9";
export const GITHUB_URL = "https://github.com/hasaanamerravid-source/FlintLauncher";
export const WEBSITE_URL = "https://www.minecraft.net/en-us";

export interface KnownVersion {
  id: string;
  label: string;
  type: "release" | "snapshot";
}

// No network request is made for this list. It is the version the launcher
// offers by default; installing it always requires an explicit confirmation.
export const KNOWN_VERSIONS: KnownVersion[] = [
  { id: "26.3", label: "Latest release", type: "release" },
  { id: "26.4-pre-2", label: "Latest snapshot", type: "snapshot" },
];

const DEFAULT_VERSION_ID =
  KNOWN_VERSIONS.find((version) => version.type === "release")?.id ?? "26.3";

export interface VersionOption {
  id: string;
  label: string;
  type: string;
  installed: boolean;
  incomplete?: boolean;
}

export type ToastKind = "info" | "success" | "error";

export interface ToastMessage {
  id: number;
  message: string;
  kind: ToastKind;
}

// ---------------------------------------------------------------------------
// Core state
// ---------------------------------------------------------------------------

export const [isAuthenticated, setIsAuthenticated] = createSignal(false);
export const [profile, setProfile] = createSignal<Profile | null>(null);
export const [profiles, setProfiles] = createSignal<Profile[]>([]);
export const [installedVersions, setInstalledVersions] = createSignal<McVersion[]>([]);
const SELECTED_VERSION_KEY = "flint-selected-version";

function loadSelectedVersion(): string {
  try {
    return localStorage.getItem(SELECTED_VERSION_KEY) || DEFAULT_VERSION_ID;
  } catch {
    return DEFAULT_VERSION_ID;
  }
}

const [selectedVersionSignal, setSelectedVersionSignal] =
  createSignal<string>(loadSelectedVersion());
export const selectedVersion = selectedVersionSignal;

/** Persist the last version so a restart or crash returns to it. */
export function setSelectedVersion(versionId: string) {
  setSelectedVersionSignal(versionId);
  try {
    localStorage.setItem(SELECTED_VERSION_KEY, versionId);
  } catch {
    /* storage can be unavailable; selection still works this session */
  }
}
export const [selectedInstalled, setSelectedInstalled] = createSignal(false);
export const [checkingInstall, setCheckingInstall] = createSignal(false);
export const [currentTab, setCurrentTab] = createSignal<Tab>("play");
export const [accountMenuOpen, setAccountMenuOpen] = createSignal(false);
export const [launching, setLaunching] = createSignal(false);
export const [launchProgress, setLaunchProgress] = createSignal<LaunchProgress>({
  stage: "",
  message: "",
  percent: 0,
});
export const [gameRunning, setGameRunning] = createSignal<GameStatus | null>(null);
export const [gameLogs, setGameLogs] = createSignal<GameLogLine[]>([]);
export const [consoleOpen, setConsoleOpen] = createSignal(false);
export const [error, setError] = createSignal<string | null>(null);
export const [gameDir, setGameDir] = createSignal<string>("");
export const [javaInstalled, setJavaInstalled] = createSignal(false);
export const [installedMods, setInstalledMods] = createSignal<ModEntry[]>([]);
export const [modsBusy, setModsBusy] = createSignal(false);

// ---------------------------------------------------------------------------
// Customization (persisted in localStorage)
// ---------------------------------------------------------------------------
const SETTINGS_KEY = "flintlauncher.settings";

interface FlintSettings {
  accentColor: string;
  reduceMotion: boolean;
  installationIcons: Record<string, string>;
  optimizeJvm: boolean;
  customResolution: boolean;
  resolutionWidth: number;
  resolutionHeight: number;
  wallpaper: string;
  wallpaperSlideshow: boolean;
  wallpaperRandomOnStart: boolean;
  wallpaperDim: number;
  wallpaperBlur: number;
  compactMode: boolean;
  microsoftClientId: string;
}

export interface Wallpaper {
  id: string;
  name: string;
  src: string;
}

export const WALLPAPERS: Wallpaper[] = [
  { id: "classic", name: "Chase the Skies", src: classicWallpaper },
  { id: "island", name: "Island Base", src: islandWallpaper },
  { id: "cave", name: "Glowing Cave", src: caveWallpaper },
  { id: "ocean", name: "Warm Ocean", src: oceanWallpaper },
  { id: "mineshaft", name: "Mineshaft", src: mineshaftWallpaper },
  { id: "mangrove", name: "Mangrove Swamp", src: mangroveWallpaper },
  { id: "sunset", name: "Ari's Ride", src: sunsetWallpaper },
  { id: "spire", name: "Copper Spire", src: spireWallpaper },
  { id: "geyser", name: "Camp by the Geyser", src: geyserWallpaper },
  { id: "ghasts", name: "Happy Ghasts", src: ghastsWallpaper },
  { id: "jungle", name: "Jungle Camp", src: jungleWallpaper },
  { id: "lava", name: "Lava Chicken", src: lavaWallpaper },
  { id: "savanna", name: "Balloon Savanna", src: savannaWallpaper },
  { id: "anniversary", name: "15th Anniversary", src: anniversaryWallpaper },
  { id: "bundle", name: "Java & Bedrock", src: bundleWallpaper },
  { id: "dungeons", name: "Dungeons", src: dungeonsWallpaper },
  { id: "deep-freeze", name: "Deep Freeze", src: deepFreezeWallpaper },
  { id: "deep-freeze-key-art", name: "Deep Freeze Key Art", src: deepFreezeKeyArtWallpaper },
  { id: "frozen-steve", name: "Frozen Steve", src: frozenSteveWallpaper },
  { id: "brittle-ice-crevice", name: "Brittle Ice Crevice", src: brittleIceCreviceWallpaper },
  { id: "ice-crystals", name: "Ice Crystals", src: iceCrystalsWallpaper },
  { id: "large-icicles", name: "Large Icicles", src: largeIciclesWallpaper },
  { id: "grand-hall", name: "Grand Hall", src: grandHallWallpaper },
  { id: "cold-sulfur-cubes", name: "Cold Sulfur Cubes", src: coldSulfurCubesWallpaper },
  { id: "deep-freeze-name-reveal", name: "Deep Freeze Name Reveal", src: deepFreezeNameRevealWallpaper },
  { id: "deep-freeze-promo", name: "Deep Freeze Promo", src: deepFreezePromoWallpaper },
  { id: "trails-and-tales", name: "Trails & Tales", src: trailsAndTalesWallpaper },
  { id: "nether-update", name: "Nether Update", src: netherUpdateWallpaper },
  { id: "caves-and-cliffs", name: "Caves & Cliffs", src: cavesAndCliffsWallpaper },
  { id: "wild-update", name: "The Wild Update", src: wildUpdateWallpaper },
  { id: "mounts-of-mayhem", name: "Mounts of Mayhem", src: mountsOfMayhemWallpaper },
  { id: "bundles-of-bravery", name: "Bundles of Bravery", src: bundlesOfBraveryWallpaper },
  { id: "chase-the-skies-sky", name: "Chase the Skies Sunset", src: chaseTheSkiesSkyWallpaper },
  { id: "trial-spawner", name: "Tricky Trials", src: trialSpawnerWallpaper },
  { id: "mining-sunset", name: "Mining in the Sunset", src: miningSunsetWallpaper },
  { id: "pale-garden", name: "Pale Garden", src: paleGardenWallpaper },
  { id: "wilderness-bound", name: "Wilderness Bound", src: wildernessBoundWallpaper }
];

function loadSettings(): FlintSettings {
  const fallback = defaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return fallback;
    const source = parsed as Record<string, unknown>;
    const merged = { ...fallback };
    for (const key of Object.keys(fallback) as (keyof FlintSettings)[]) {
      const value = source[key];
      if (value === undefined) continue;
      const current = fallback[key];
      if (typeof current === "string" && typeof value === "string") {
        merged[key] = value as never;
      } else if (typeof current === "boolean" && typeof value === "boolean") {
        merged[key] = value as never;
      } else if (typeof current === "number" && typeof value === "number" && Number.isFinite(value)) {
        merged[key] = value as never;
      } else if (key === "installationIcons" && value && typeof value === "object" && !Array.isArray(value)) {
        const icons: Record<string, string> = {};
        for (const [id, icon] of Object.entries(value as Record<string, unknown>)) {
          if (typeof icon === "string") icons[id] = icon;
        }
        merged.installationIcons = icons;
      }
    }
    // Removed v1.1.4 generated backgrounds (and any unknown ids) fall back to
    // an installed official wallpaper instead of leaving stale localStorage.
    if (!WALLPAPERS.some((item) => item.id === merged.wallpaper)) {
      merged.wallpaper = fallback.wallpaper;
    }
    // Drop removed providers + unknown keys from legacy localStorage, and do
    // not leave an old CurseForge API key sitting on disk.
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(merged));
    } catch {
      /* ignore */
    }
    return merged;
  } catch {
    /* malformed localStorage can never break startup */
    return fallback;
  }
}

function defaultSettings(): FlintSettings {
  return {
    accentColor: "#3c8527",
    reduceMotion: false,
    installationIcons: {},
    optimizeJvm: true,
    customResolution: false,
    resolutionWidth: 1280,
    resolutionHeight: 720,
    wallpaper: "classic",
    wallpaperSlideshow: false,
    wallpaperRandomOnStart: false,
    wallpaperDim: 0,
    wallpaperBlur: 0,
    compactMode: false,
    microsoftClientId: "",
  };
}

const initialSettings = loadSettings();
export const [accentColor, setAccentColor] = createSignal(initialSettings.accentColor);
export const [reduceMotion, setReduceMotion] = createSignal(initialSettings.reduceMotion);
export const [installationIcons, setInstallationIcons] = createSignal<Record<string, string>>(
  initialSettings.installationIcons,
);
export const [optimizeJvm, setOptimizeJvmSignal] = createSignal(initialSettings.optimizeJvm);
export const [customResolution, setCustomResolutionSignal] = createSignal(
  initialSettings.customResolution,
);
export const [resolutionWidth, setResolutionWidthSignal] = createSignal(
  initialSettings.resolutionWidth,
);
export const [resolutionHeight, setResolutionHeightSignal] = createSignal(
  initialSettings.resolutionHeight,
);
export const [wallpaper, setWallpaperSignal] = createSignal(
  // A fresh random background on every app start, when enabled.
  initialSettings.wallpaperRandomOnStart
    ? randomWallpaperId(initialSettings.wallpaper)
    : initialSettings.wallpaper,
);
export const [wallpaperSlideshow, setWallpaperSlideshowSignal] = createSignal(
  initialSettings.wallpaperSlideshow ?? false,
);
export const [wallpaperRandomOnStart, setWallpaperRandomOnStartSignal] = createSignal(
  initialSettings.wallpaperRandomOnStart ?? false,
);
export const [wallpaperDim, setWallpaperDimSignal] = createSignal(initialSettings.wallpaperDim ?? 0);
export const [wallpaperBlur, setWallpaperBlurSignal] = createSignal(initialSettings.wallpaperBlur ?? 0);
export const [compactMode, setCompactModeSignal] = createSignal(initialSettings.compactMode ?? false);
export const [microsoftClientId, setMicrosoftClientIdSignal] = createSignal(
  initialSettings.microsoftClientId ?? "",
);

function persistSettings() {
  const payload: FlintSettings = {
    accentColor: accentColor(),
    reduceMotion: reduceMotion(),
    installationIcons: installationIcons(),
    optimizeJvm: optimizeJvm(),
    customResolution: customResolution(),
    resolutionWidth: resolutionWidth(),
    resolutionHeight: resolutionHeight(),
    wallpaper: wallpaper(),
    wallpaperSlideshow: wallpaperSlideshow(),
    wallpaperRandomOnStart: wallpaperRandomOnStart(),
    wallpaperDim: wallpaperDim(),
    wallpaperBlur: wallpaperBlur(),
    compactMode: compactMode(),
    microsoftClientId: microsoftClientId(),
  };
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(payload));
  } catch {
    /* ignore */
  }
}

export function updateAccentColor(color: string) {
  setAccentColor(color);
  persistSettings();
}

export function updateReduceMotion(value: boolean) {
  setReduceMotion(value);
  persistSettings();
}

export function setInstallationIcon(versionId: string, icon: string) {
  setInstallationIcons((prev) => {
    const next = { ...prev, [versionId]: icon };
    return next;
  });
  persistSettings();
}

export function updateOptimizeJvm(value: boolean) {
  setOptimizeJvmSignal(value);
  persistSettings();
}

export function updateCustomResolution(value: boolean) {
  setCustomResolutionSignal(value);
  persistSettings();
}

export function updateResolution(width: number, height: number) {
  // Number("") is 0 and non-numeric text is NaN; persisting either wrote
  // `null`/`"null"` and broke the fields on reload.
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
  setResolutionWidthSignal(Math.max(320, Math.min(7680, Math.round(width))));
  setResolutionHeightSignal(Math.max(240, Math.min(4320, Math.round(height))));
  persistSettings();
}

export function preloadWallpaper(id: string) {
  const item = WALLPAPERS.find((candidate) => candidate.id === id);
  if (!item) return;
  const image = new Image();
  image.decoding = "async";
  image.src = item.src;
}

export function updateWallpaper(id: string) {
  setWallpaperSignal(id);
  persistSettings();
  preloadWallpaper(id);
}

export function updateWallpaperSlideshow(value: boolean) {
  setWallpaperSlideshowSignal(value);
  persistSettings();
}

export function updateWallpaperRandomOnStart(value: boolean) {
  setWallpaperRandomOnStartSignal(value);
  persistSettings();
}

export function updateWallpaperDim(value: number) {
  if (!Number.isFinite(value)) return;
  setWallpaperDimSignal(Math.max(0, Math.min(80, Math.round(value))));
  persistSettings();
}

export function updateWallpaperBlur(value: number) {
  if (!Number.isFinite(value)) return;
  setWallpaperBlurSignal(Math.max(0, Math.min(14, Math.round(value))));
  persistSettings();
}

export function updateCompactMode(value: boolean) {
  setCompactModeSignal(value);
  persistSettings();
}

export function updateMicrosoftClientId(value: string) {
  setMicrosoftClientIdSignal(value.trim());
  persistSettings();
}

export function wallpaperSrc(): string {
  return (WALLPAPERS.find((item) => item.id === wallpaper()) ?? WALLPAPERS[0]).src;
}

/** Pick a random wallpaper, preferring one other than `exclude`. */
function randomWallpaperId(exclude?: string): string {
  const pool = WALLPAPERS.filter((item) => item.id !== exclude);
  const list = pool.length > 0 ? pool : WALLPAPERS;
  return list[Math.floor(Math.random() * list.length)]?.id ?? WALLPAPERS[0].id;
}

/** Pick a wallpaper other than the current one. Used by the Play page and the
 * Settings “Surprise me” action. */
export function shuffleWallpaper() {
  const id = randomWallpaperId(wallpaper());
  updateWallpaper(id);
  return id;
}

export interface JavaStatus {
  installed: boolean;
  detected_major: number | null;
  required_major: number;
  binary?: string;
}

export const [javaStatus, setJavaStatus] = createSignal<JavaStatus | null>(null);
let javaCheckToken = 0;
export const [offlineMode, setOfflineMode] = createSignal(false);
export const [toasts, setToasts] = createSignal<ToastMessage[]>([]);

function loadMemory(): number {
  try {
    const raw = Number(globalThis.localStorage?.getItem("flint.memory"));
    if (Number.isFinite(raw) && raw >= 1024 && raw <= 32768) return raw;
  } catch {
    /* localStorage can be unavailable */
  }
  return 2048;
}

export const [memoryMb, setMemoryMbSignal] = createSignal(loadMemory());
export const [systemMemoryMb, setSystemMemoryMb] = createSignal(0);

// Keep at least 1 GB for the OS, never offer more than 32 GB, and stay on the
// same 512 MB grid as the slider.
export function memoryMaxMb(): number {
  const total = systemMemoryMb();
  if (total <= 0) return 16384;
  return Math.max(2048, Math.min(32768, Math.floor((total - 1024) / 512) * 512));
}

export function setMemoryMb(value: number) {
  const clamped = Math.min(memoryMaxMb(), Math.max(1024, Math.round(value / 512) * 512));
  setMemoryMbSignal(clamped);
  try {
    globalThis.localStorage?.setItem("flint.memory", String(clamped));
  } catch {
    /* ignore */
  }
}

export async function fetchSystemMemory() {
  try {
    const total = await invoke<number>("system_memory");
    if (Number.isFinite(total) && total >= 1024) {
      setSystemMemoryMb(total);
      if (memoryMb() > memoryMaxMb()) setMemoryMb(memoryMaxMb());
    }
  } catch {
    /* keep the conservative default */
  }
}

// ---------------------------------------------------------------------------
// Toast + errors
// ---------------------------------------------------------------------------

let toastSeq = 0;
const recentToasts = new Map<string, number>();

export function showToast(message: string, kind: ToastKind = "info") {
  const now = Date.now();
  const last = recentToasts.get(message);
  // Duplicate toasts (for example the same retry error) are noise.
  if (last !== undefined && now - last < 1800) return;
  recentToasts.set(message, now);

  const id = ++toastSeq;
  setToasts((previous) => [...previous.slice(-2), { id, message, kind }]);
  // Errors stay until dismissed: they are the one toast a user must read and
  // act on, and a 6-second timeout can outlast a screen reader announcement.
  if (kind === "error") return;
  globalThis.setTimeout(
    () => {
      setToasts((previous) => previous.filter((item) => item.id !== id));
      if (recentToasts.get(message) === now) recentToasts.delete(message);
    },
    4200,
  );
}

export function dismissToast(id: number) {
  setToasts((previous) => previous.filter((item) => item.id !== id));
}

export function clearError() {
  setError(null);
}

// ---------------------------------------------------------------------------
// Play history (local only)
// ---------------------------------------------------------------------------

export interface PlayRecord {
  lastPlayed: number;
  seconds: number;
}

const PLAY_STATS_KEY = "flintlauncher.playStats";

function loadPlayStats(): Record<string, PlayRecord> {
  try {
    const raw = globalThis.localStorage?.getItem(PLAY_STATS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, PlayRecord>;
      if (parsed && typeof parsed === "object") return parsed;
    }
  } catch {
    /* ignore malformed or unavailable storage */
  }
  return {};
}

export const [playStats, setPlayStats] = createSignal<Record<string, PlayRecord>>(loadPlayStats());

function persistPlayStats(next: Record<string, PlayRecord>) {
  setPlayStats(next);
  try {
    globalThis.localStorage?.setItem(PLAY_STATS_KEY, JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

let sessionStartedAt: number | null = null;
let sessionVersionId: string | null = null;

export function recordGameStarted(versionId: string) {
  sessionStartedAt = Date.now();
  sessionVersionId = versionId;
  const previous = playStats()[versionId];
  persistPlayStats({
    ...playStats(),
    [versionId]: {
      lastPlayed: sessionStartedAt,
      seconds: previous?.seconds ?? 0,
    },
  });
}

export function recordGameExited(versionId: string, code: number | null): number {
  const started = sessionVersionId === versionId ? sessionStartedAt : null;
  const elapsed = started ? Math.max(0, Math.round((Date.now() - started) / 1000)) : 0;
  sessionStartedAt = null;
  sessionVersionId = null;
  if (elapsed > 0) {
    const previous = playStats()[versionId];
    persistPlayStats({
      ...playStats(),
      [versionId]: {
        lastPlayed: previous?.lastPlayed ?? Date.now(),
        seconds: (previous?.seconds ?? 0) + elapsed,
      },
    });
  }
  if (code !== null && code !== 0) {
    showToast(`Minecraft exited with code ${code}. Check the console for details.`, "error");
  }
  return elapsed;
}

export function playStatsFor(versionId: string): PlayRecord | undefined {
  return playStats()[versionId];
}

export function formatPlaytime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "no playtime";
  if (seconds < 60) return "less than a minute";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours}h ${rest}m` : `${hours}h`;
}

export function formatLastPlayed(timestamp: number): string {
  if (!timestamp) return "never";
  const days = Math.floor((Date.now() - timestamp) / 86_400_000);
  if (days <= 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(timestamp).toLocaleDateString();
}

// ---------------------------------------------------------------------------
// Install dialog state
// ---------------------------------------------------------------------------

const emptyProgress = (): InstallProgress => ({
  stage: "",
  message: "",
  current: 0,
  total: 0,
  percent: 0,
});

export interface InstallFailure {
  summary: string;
  details: string;
}

export const [installDialogOpen, setInstallDialogOpen] = createSignal(false);
export const [installVersionId, setInstallVersionId] = createSignal("");
export const [installRunning, setInstallRunning] = createSignal(false);
export const [installDone, setInstallDone] = createSignal(false);
export const [installError, setInstallError] = createSignal<InstallFailure | null>(null);
export const [installProgress, setInstallProgress] = createSignal<InstallProgress>(emptyProgress());
/** Progress for the mod install/update currently running, if any. */
export const [modProgress, setModProgress] = createSignal<InstallProgress | null>(null);
export const [installSpeed, setInstallSpeed] = createSignal(0);
export const [installEta, setInstallEta] = createSignal<number | null>(null);
export const [installBarDismissed, setInstallBarDismissed] = createSignal(false);
export const [installBarCollapsed, setInstallBarCollapsed] = createSignal(false);
export const [installLabel, setInstallLabel] = createSignal("");
export const [installPaused, setInstallPaused] = createSignal(false);

/** Set when the confirmation dialog is preparing a mod-loader install. Kept
 * after a failure so Retry routes back to install_loader_version. */
export interface PendingLoaderInstall {
  versionId: string;
  baseVersion: string;
  loader: string;
  loaderVersion: string;
}
export const [pendingLoaderInstall, setPendingLoaderInstall] =
  createSignal<PendingLoaderInstall | null>(null);

export function openLoaderInstallDialog(
  versionId: string,
  baseVersion: string,
  loader: string,
  loaderVersion: string,
) {
  if (installRunning()) {
    showToast("An installation is already running.", "info");
    return;
  }
  setPendingLoaderInstall({ versionId, baseVersion, loader, loaderVersion });
  setInstallVersionId(versionId);
  setInstallLabel(`${loader} ${loaderVersion} for ${baseVersion}`);
  setInstallDialogOpen(true);
  setInstallDone(false);
  setInstallError(null);
  setInstallBarDismissed(true);
  setInstallProgress(emptyProgress());
}

function watchProgress() {
  let lastCurrent = 0;
  let lastTime = performance.now();
  return (progress: InstallProgress) => {
    setInstallProgress(progress);
    const now = performance.now();
    const elapsed = (now - lastTime) / 1000;
    const delta = progress.current - lastCurrent;
    if (elapsed > 0.35 && delta >= 0 && progress.total > 0) {
      const speed = delta / elapsed;
      // Smooth out bursty chunk updates.
      setInstallSpeed((previous) => (previous > 0 ? previous * 0.6 + speed * 0.4 : speed));
      const remaining = Math.max(0, progress.total - progress.current);
      setInstallEta(speed > 1024 ? remaining / speed : null);
      lastCurrent = progress.current;
      lastTime = now;
    }
  };
}

export function dismissInstallBar() {
  if (installRunning()) {
    setInstallBarCollapsed(true);
    return;
  }
  setInstallBarDismissed(true);
  setInstallBarCollapsed(false);
  setInstallDone(false);
  setInstallError(null);
}

export function toggleInstallBarCollapsed() {
  setInstallBarCollapsed((value) => !value);
}

export async function pauseInstall() {
  if (!installRunning() || installPaused()) return;
  try {
    await invoke("pause_install");
    setInstallPaused(true);
  } catch (e) {
    setError(String(e));
  }
}

export async function resumeInstall() {
  if (!installRunning() || !installPaused()) return;
  try {
    await invoke("resume_install");
    setInstallPaused(false);
  } catch (e) {
    setError(String(e));
  }
}

export async function stopInstall() {
  if (!installRunning()) return;
  try {
    await invoke("cancel_install");
  } catch (e) {
    setError(String(e));
  }
}

export function isInstallCancelled(error: string): boolean {
  return error.includes("__flint_download_cancelled__");
}

export function retryInstall() {
  if (installRunning()) return;
  // startInstall dispatches to the loader or vanilla command as needed.
  void startInstall();
}

function explainInstallError(details: string): string {
  const text = details.toLowerCase();

  if (
    text.includes("could not be parsed") ||
    text.includes("missing field") ||
    text.includes("invalid type") ||
    text.includes("invalid value")
  ) {
    return "The version metadata from Mojang could not be read. Try another version; if it keeps happening, report it on GitHub.";
  }
  if (
    text.includes("timed out") ||
    text.includes("timeout") ||
    text.includes("connect") ||
    text.includes("dns") ||
    text.includes("network") ||
    text.includes("request") ||
    text.includes("download failed")
  ) {
    return "FlintLauncher could not reach Mojang's download servers. Check your internet connection and try again.";
  }
  if (
    text.includes("no space") ||
    text.includes("disk full") ||
    text.includes("os error 28")
  ) {
    return "There is not enough free disk space to finish the installation. Free up some space and try again.";
  }
  if (
    text.includes("permission denied") ||
    text.includes("access is denied") ||
    text.includes("read-only") ||
    text.includes("os error 13")
  ) {
    return "FlintLauncher could not write to the game folder. Pick a writable folder in Settings, then try again.";
  }
  if (text.includes("404") || text.includes("403") || text.includes("not found")) {
    return "A file was not available from Mojang. The version may be updating; wait a few minutes and try again.";
  }
  if (text.includes("wrong size") || text.includes("integrity check")) {
    return "A downloaded file was incomplete or damaged. Try again; files that already downloaded will be reused.";
  }
  return "The installation did not finish. Check your connection and try again. Files that already downloaded will be reused.";
}

export function openInstallDialog(versionId?: string) {
  if (installRunning()) {
    showToast("An installation is already running.", "info");
    return;
  }
  setPendingLoaderInstall(null);
  setInstallVersionId(versionId || selectedVersion());
  setInstallLabel(`Minecraft ${versionId || selectedVersion()}`);
  setInstallDialogOpen(true);
  setInstallDone(false);
  setInstallError(null);
  setInstallBarDismissed(true);
  setInstallProgress(emptyProgress());
}

export function closeInstallDialog() {
  // The download lives in the bottom bar, so hiding this window never stops it.
  setInstallDialogOpen(false);
}

// Downloads only ever start from this explicit action.
export async function startInstall() {
  const versionId = installVersionId();
  if (!versionId || installRunning()) return;

  const pending = pendingLoaderInstall();
  const label = pending
    ? `${pending.loader} ${pending.loaderVersion} for ${pending.baseVersion}`
    : `Minecraft ${versionId}`;
  setInstallRunning(true);
  setInstallDone(false);
  setInstallError(null);
  setInstallBarDismissed(false);
  setInstallBarCollapsed(false);
  setInstallPaused(false);
  setInstallLabel(label);
  setInstallSpeed(0);
  setInstallEta(null);
  // The confirmation window closes right away; the download continues in the
  // non-blocking bar at the bottom of the launcher.
  setInstallDialogOpen(false);
  setInstallProgress({
    stage: "preparing",
    message: "Preparing download…",
    current: 0,
    total: 0,
    percent: 0,
  });

  let unlisten: UnlistenFn | undefined;
  try {
    const onProgress = watchProgress();
    unlisten = await listen<InstallProgress>("install-progress", (event) => {
      onProgress(event.payload);
    });
    if (pending) {
      await invoke<string>("install_loader_version", {
        version_id: pending.versionId,
        base_version: pending.baseVersion,
        loader_type: pending.loader,
        loader_version: pending.loaderVersion,
      });
    } else {
      await invoke<string>("install_version", { version_id: versionId });
    }
    setSelectedVersion(versionId);
    setInstallDone(true);
    setInstallSpeed(0);
    setInstallEta(null);
    setPendingLoaderInstall(null);
    await refreshInstalledVersions();
    await refreshSelectedInstalled();
    showToast(
      pending ? `${pending.loader} ${pending.loaderVersion} is installed.` : `Minecraft ${versionId} is installed.`,
      "success",
    );
  } catch (e) {
    const details = String(e);
    if (isInstallCancelled(details)) {
      setInstallDone(false);
      setInstallError(null);
      setInstallProgress(emptyProgress());
      setInstallBarDismissed(true);
      showToast("Download stopped. Files already downloaded will be reused next time.", "info");
    } else {
      setInstallError({ summary: explainInstallError(details), details });
    }
    setInstallSpeed(0);
    setInstallEta(null);
  } finally {
    setInstallRunning(false);
    setInstallPaused(false);
    unlisten?.();
  }
}

// ---------------------------------------------------------------------------
// Versions (local only)
// ---------------------------------------------------------------------------

export function isInstalledCached(versionId: string): boolean {
  return installedVersions().some((v) => v.id === versionId && !v.incomplete);
}

export function versionOptions(): VersionOption[] {
  const out: VersionOption[] = [];
  const seen = new Set<string>();
  for (const known of KNOWN_VERSIONS) {
    out.push({ ...known, installed: isInstalledCached(known.id) });
    seen.add(known.id);
  }
  for (const v of installedVersions()) {
    if (seen.has(v.id)) continue;
    out.push({
      id: v.id,
      label: versionLabel(v.id),
      type: v.type,
      installed: !v.incomplete,
      incomplete: Boolean(v.incomplete),
    });
  }
  return out;
}

export function versionLabel(versionId: string): string {
  const known = KNOWN_VERSIONS.find((v) => v.id === versionId);
  if (known) return known.label;
  // Loader ids: `<base>-<loader>-<loader_version>`. Keep loader + version
  // visible instead of labelling everything "Release"/"Snapshot".
  const loaderMatch = versionId.match(/^(.+?)-(fabric|quilt|forge|neoforge)-(.+)$/);
  if (loaderMatch) {
    const names: Record<string, string> = {
      fabric: "Fabric",
      quilt: "Quilt",
      forge: "Forge",
      neoforge: "NeoForge",
    };
    const base = loaderMatch[1];
    const loader = names[loaderMatch[2]] ?? loaderMatch[2];
    const loaderVersion = loaderMatch[3];
    return `${base} ${loader} ${loaderVersion}`;
  }
  const installed = installedVersions().find((v) => v.id === versionId);
  if (installed?.type === "snapshot") return "Snapshot";
  if (installed?.type === "release") return "Release";
  return "Custom version";
}

async function detectInstalled(versionId: string): Promise<boolean> {
  try {
    return await invoke<boolean>("is_version_installed", { version_id: versionId });
  } catch {
    return isInstalledCached(versionId);
  }
}

export async function refreshSelectedInstalled() {
  setCheckingInstall(true);
  try {
    setSelectedInstalled(await detectInstalled(selectedVersion()));
  } finally {
    setCheckingInstall(false);
  }
}

// Scans the local versions folder. It never contacts the network.
export async function refreshInstalledVersions() {
  try {
    const versions = await invoke<McVersion[]>("list_versions");
    setInstalledVersions(versions);
  } catch {
    setInstalledVersions([]);
  }
  await refreshSelectedInstalled();
}

export async function selectVersion(versionId: string) {
  setSelectedVersion(versionId);
  setCheckingInstall(true);
  void checkJava(versionId);
  try {
    setSelectedInstalled(await detectInstalled(versionId));
  } finally {
    setCheckingInstall(false);
  }
}

// ---------------------------------------------------------------------------
// Game directory / Java
// ---------------------------------------------------------------------------

export async function fetchGameDir() {
  try {
    const dir = await invoke<string>("get_game_dir");
    setGameDir(dir);
    return dir;
  } catch {
    return "";
  }
}

export async function setGameDirectory(dir: string) {
  try {
    const updated = await invoke<string>("set_game_dir", { dir });
    setGameDir(updated);
    await refreshInstalledVersions();
    await refreshSelectedInstalled();
    await reloadProfiles();
    void checkJava();
    showToast("Game directory updated.", "success");
  } catch (e) {
    setError(String(e));
  }
}

export async function checkJava(versionId?: string, force = false) {
  const token = ++javaCheckToken;
  try {
    const status = await invoke<JavaStatus>("check_java_installed", {
      version_id: versionId ?? selectedVersion(),
      force,
    });
    // Ignore a stale reply if the user changed versions while it was running.
    if (token === javaCheckToken) {
      setJavaStatus(status);
      setJavaInstalled(status.installed);
    }
    return status.installed;
  } catch {
    if (token === javaCheckToken) {
      setJavaStatus(null);
      setJavaInstalled(false);
    }
    return false;
  }
}

// ---------------------------------------------------------------------------
// Offline accounts
// ---------------------------------------------------------------------------

export async function reloadProfiles() {
  try {
    const ps = await invoke<Profile[]>("list_profiles");
    setProfiles(ps);
    const active = ps.find((p) => p.default) || ps[0] || null;
    setProfile(active);
    setOfflineMode(Boolean(active));
    setIsAuthenticated(Boolean(active));
    return ps;
  } catch (e) {
    // Keep the account list that is already on screen: a transient read error
    // must not make every account disappear.
    setError(String(e));
    return [];
  }
}

export async function addOfflineAccount(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return null;
  try {
    const created = await invoke<Profile>("create_offline_profile", {
      name: trimmed,
      version: selectedVersion() || DEFAULT_VERSION_ID,
    });
    const ps = await reloadProfiles();
    setProfile(ps.find((p) => p.id === created.id) || created);
    showToast(`Added offline account “${trimmed}”.`, "success");
    return created;
  } catch (e) {
    setError(String(e));
    return null;
  }
}

export async function setActiveProfile(id: string) {
  try {
    const ps = profiles().map((p) => ({ ...p, default: p.id === id }));
    await invoke("save_profiles", { profiles: ps });
    setProfiles(ps);
    const active = ps.find((p) => p.id === id) || null;
    setProfile(active);
    setOfflineMode(true);
    setIsAuthenticated(true);
  } catch (e) {
    setError(String(e));
  }
}

export async function deleteProfile(id: string) {
  try {
    const removed = profiles().find((p) => p.id === id);
    const kind = accountKind(removed).toLowerCase();
    let next = profiles().filter((p) => p.id !== id);
    if (next.length > 0 && !next.some((p) => p.default)) {
      next = next.map((p, index) => ({ ...p, default: index === 0 }));
    }
    await invoke("save_profiles", { profiles: next });
    await reloadProfiles();
    showToast(`${kind === "ely.by" ? "Ely.by" : kind === "microsoft" ? "Microsoft" : "Offline"} account removed.`, "success");
  } catch (e) {
    setError(String(e));
  }
}

async function ensureProfile(): Promise<Profile | null> {
  const current = profile();
  if (current) return current;
  if (profiles().length > 0) {
    const fallback = profiles()[0];
    await setActiveProfile(fallback.id);
    return fallback;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Accounts: offline + Ely.by + Microsoft
// ---------------------------------------------------------------------------

export type AccountKind = "Offline" | "Ely.by" | "Microsoft";

export function accountKind(account: Profile | null | undefined): AccountKind {
  if (!account) return "Offline";
  if (account.type === "microsoft") return "Microsoft";
  if (account.type === "ely" || account.type === "mojang") return "Ely.by";
  return "Offline";
}

export function accountKindLabel(account: Profile | null | undefined): string {
  const kind = accountKind(account);
  if (kind === "Microsoft") return "Microsoft account";
  if (kind === "Ely.by") return "Ely.by account";
  return "Offline account";
}

function snapshotProfiles(ps: Profile[]): Profile[] {
  setProfiles(ps);
  const active = ps.find((p) => p.default) || ps[0] || null;
  setProfile(active);
  setOfflineMode(Boolean(active));
  setIsAuthenticated(Boolean(active));
  return ps;
}

export async function addElybyAccount(options: {
  username: string;
  password: string;
  totp?: string;
}): Promise<Profile | null> {
  try {
    const created = await invoke<Profile>("elyby_login", {
      username: options.username.trim(),
      password: options.password,
      totp: options.totp?.trim() || null,
      version: selectedVersion() || DEFAULT_VERSION_ID,
    });
    const ps = await reloadProfiles();
    setProfile(ps.find((p) => p.id === created.id) || created);
    // The password is never stored; drop it from caller scope by returning.
    showToast(`Added Ely.by account “${created.name}”.`, "success");
    return created;
  } catch (e) {
    setError(String(e));
    return null;
  }
}

export interface MicrosoftLoginStart {
  device_code: string;
  user_code: string;
  verification_uri: string;
  message: string;
  expires_in: number;
  interval: number;
  client_id: string;
}

export async function microsoftLoginStart(clientId?: string): Promise<MicrosoftLoginStart> {
  return invoke<MicrosoftLoginStart>("microsoft_login_start", {
    client_id: clientId?.trim() || microsoftClientId() || null,
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

export async function microsoftLoginComplete(options: {
  start: MicrosoftLoginStart;
  onCode?: (start: MicrosoftLoginStart) => void;
  shouldCancel?: () => boolean;
}): Promise<Profile | null> {
  const { start } = options;
  const intervalMs = Math.max(1, start.interval || 5) * 1000;
  const deadline = Date.now() + Math.max(60, start.expires_in || 900) * 1000;
  while (Date.now() < deadline) {
    if (options.shouldCancel?.()) return null;
    await sleep(intervalMs);
    if (options.shouldCancel?.()) return null;
    let created: Profile | null;
    try {
      created = await invoke<Profile | null>("microsoft_login_poll", {
        device_code: start.device_code,
        client_id: start.client_id,
        version: selectedVersion() || DEFAULT_VERSION_ID,
      });
    } catch (e) {
      setError(String(e));
      return null;
    }
    if (created) {
      const ps = await reloadProfiles();
      setProfile(ps.find((p) => p.id === created.id) || created);
      showToast(`Added Microsoft account “${created.name}”.`, "success");
      return created;
    }
  }
  setError("The Microsoft login code expired. Try again.");
  return null;
}

export async function microsoftRefreshSkin(profileId: string): Promise<void> {
  try {
    snapshotProfiles(await invoke<Profile[]>("microsoft_refresh_skin", { profile_id: profileId }));
  } catch (e) {
    setError(String(e));
    showToast(`Could not refresh skin: ${e}`, "error");
  }
}

export async function microsoftRefreshProfile(profileId: string): Promise<void> {
  try {
    snapshotProfiles(await invoke<Profile[]>("microsoft_refresh_profile", { profile_id: profileId }));
  } catch (e) {
    setError(String(e));
  }
}

export async function microsoftUploadSkin(options: {
  profileId: string;
  path: string;
  variant: "classic" | "slim";
}): Promise<void> {
  try {
    snapshotProfiles(
      await invoke<Profile[]>("microsoft_upload_skin", {
        profile_id: options.profileId,
        path: options.path,
        variant: options.variant,
      }),
    );
    showToast("Skin uploaded.", "success");
  } catch (e) {
    setError(String(e));
    showToast(`Skin upload failed: ${e}`, "error");
  }
}

export async function elybyRefreshSkin(profileId: string): Promise<void> {
  try {
    snapshotProfiles(await invoke<Profile[]>("elyby_refresh_skin", { profile_id: profileId }));
  } catch (e) {
    setError(String(e));
    showToast(`Could not refresh skin: ${e}`, "error");
  }
}

// ---------------------------------------------------------------------------
// Launching
// ---------------------------------------------------------------------------

// Game output can arrive hundreds of lines per second during startup. Buffer
// it and flush once per frame-ish tick so Solid only re-renders the console a
// few times per second instead of once per line.
let pendingGameLogs: Omit<GameLogLine, "id">[] = [];
let gameLogTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
let nextGameLogId = 1;

function flushGameLogs() {
  if (gameLogTimer !== null) {
    globalThis.clearTimeout(gameLogTimer);
    gameLogTimer = null;
  }
  if (pendingGameLogs.length === 0) return;
  const batch = pendingGameLogs;
  pendingGameLogs = [];
  const time = new Date().toLocaleTimeString([], { hour12: false });
  setGameLogs((previous) => {
    const next = previous.concat(
      batch.map((line) => ({ ...line, time, id: nextGameLogId++ })),
    );
    return next.length > 600 ? next.slice(next.length - 600) : next;
  });
}

export function appendGameLog(
  line: string,
  stream: GameLogLine["stream"] = "launcher",
  versionId?: string,
) {
  pendingGameLogs.push({
    version_id: versionId || selectedVersion(),
    stream,
    line,
  });
  if (pendingGameLogs.length >= 250) {
    flushGameLogs();
    return;
  }
  if (gameLogTimer === null) {
    gameLogTimer = globalThis.setTimeout(flushGameLogs, 80);
  }
}

export async function playSelected() {
  await launchVersion(selectedVersion());
}

// Synchronous in-flight guard: two fast clicks both pass an `if
// (launching())` check while the first launch is still awaiting, and would
// start two launches.
let launchInFlight = false;
// Bumped for every launch attempt so a stale watchdog from an earlier attempt
// can never reset a newer one.
let launchAttempt = 0;

export async function launchVersion(versionId: string) {
  if (launchInFlight) return;
  launchInFlight = true;
  try {
    await launchVersionInner(versionId);
  } finally {
    launchInFlight = false;
  }
}

async function launchVersionInner(versionId: string) {
  if (launching()) return;
  if (gameRunning()) {
    showToast("Minecraft is already running. Close the game before starting another instance.", "info");
    return;
  }
  setSelectedVersion(versionId);

  const installed = await detectInstalled(versionId);
  setSelectedInstalled(installed);
  if (!installed) {
    appendGameLog(
      `Minecraft ${versionId} is not installed yet. Confirm the download to continue.`,
      "launcher",
      versionId,
    );
    openInstallDialog(versionId);
    return;
  }

  const active = await ensureProfile();
  if (!active) {
    appendGameLog(
      "Add an offline, Ely.by, or Microsoft account first.",
      "stderr",
      versionId,
    );
    setError("Add an offline, Ely.by, or Microsoft account first.");
    return;
  }

  const hasJava = await checkJava(versionId);
  if (!hasJava) {
    const status = javaStatus();
    const required = status?.required_major ?? 8;
    const detected = status?.detected_major;
    const message = detected
      ? `Minecraft ${versionId} needs Java ${required} or newer, but Java ${detected} was found. Install Java ${required} and try again.`
      : `Minecraft ${versionId} needs Java ${required} or newer, but no Java runtime was found. Install Java ${required} (or set JAVA_HOME) and try again.`;
    appendGameLog(message, "stderr", versionId);
    setError(message);
    showToast("A compatible Java runtime is required to launch this version.", "error");
    return;
  }

  clearGameLogs();
  setLaunching(true);
  setConsoleOpen(true);
  appendGameLog(`Preparing to launch Minecraft ${versionId}…`, "launcher", versionId);
  setLaunchProgress({ stage: "preparing", message: "Preparing to launch…", percent: 2 });
  let started = false;
  try {
    const result = await invoke<LaunchResult>("launch_game", {
      request: {
        profile_id: active.id,
        version_id: versionId,
        game_dir: gameDir() || undefined,
        max_memory: memoryMb(),
        custom_resolution: customResolution(),
        width: customResolution() ? resolutionWidth() : undefined,
        height: customResolution() ? resolutionHeight() : undefined,
        optimize_jvm: optimizeJvm(),
      },
    });
    if (result.success) {
      started = true;
      // The `game-started` event normally flips the button to RUNNING. If the
      // event was missed (for example a very fast click during startup, before
      // listeners finished registering), the button used to stay stuck on
      // LAUNCHING forever. Reconcile from the backend right away.
      try {
        const status = await invoke<GameStatus | null>("game_status");
        if (status) {
          setGameRunning(status);
          setLaunching(false);
        }
      } catch {
        /* the event or watchdog will reconcile it */
      }
      // Last-resort watchdog: never leave PLAY disabled in an unknown state.
      const attempt = ++launchAttempt;
      globalThis.setTimeout(async () => {
        if (attempt !== launchAttempt || !launching()) return;
        try {
          const status = await invoke<GameStatus | null>("game_status");
          if (status) {
            setGameRunning(status);
            setLaunching(false);
            return;
          }
        } catch {
          /* fall through to the reset */
        }
        setLaunching(false);
        setLaunchProgress({ stage: "", message: "", percent: 0 });
        setError("Minecraft did not report that it started. Check the console for details.");
      }, 25_000);
      showToast(result.message || "Minecraft is starting…", "success");
      // The bar is picked up by game-started; keep the console available.
      setConsoleOpen(true);
    } else {
      const message = result.message || "Minecraft could not be started.";
      appendGameLog(message, "stderr", versionId);
      setError(message);
      setLaunchProgress({ stage: "", message: "", percent: 0 });
      setConsoleOpen(true);
    }
  } catch (e) {
    const message = String(e);
    appendGameLog(`Launch failed: ${message}`, "stderr", versionId);
    setError(message);
    setLaunchProgress({ stage: "", message: "", percent: 0 });
    setConsoleOpen(true);
  } finally {
    if (!started) setLaunching(false);
  }
}

/// Ask the running game to close. game-exited does the actual state reset, so
/// the button never flips back to PLAY before the process is really gone.
export async function stopGame() {
  if (!gameRunning()) return;
  try {
    const stopped = await invoke<boolean>("stop_game");
    if (stopped) {
      showToast("Stopping Minecraft…", "info");
      return;
    }
  } catch (e) {
    showToast(String(e), "error");
  }
  // Either there was no process to kill, or the kill failed because the game
  // had already gone. Trust the backend over a button that may be showing a
  // stale RUNNING state because the exit event was lost.
  try {
    const status = await invoke<GameStatus | null>("game_status");
    if (!status) {
      launchAttempt += 1;
      setGameRunning(null);
      setLaunching(false);
      setLaunchProgress({ stage: "", message: "", percent: 0 });
      return;
    }
  } catch {
    /* keep the current state and let the reaper event settle it */
  }
  setError("Minecraft is still running. Try closing it again.");
}

export async function refreshGameStatus() {
  try {
    const status = await invoke<GameStatus | null>("game_status");
    setGameRunning(status);
    if (status && sessionStartedAt === null) {
      // The launcher was restarted while the game was already running.
      sessionStartedAt = Date.now();
      sessionVersionId = status.version_id;
    }
  } catch {
    setGameRunning(null);
  }
}

/// Wires the backend events once at startup. Listening here (not inside a
/// component) means progress and the console survive tab changes.
export async function initGameEvents(): Promise<() => void> {
  const unlisteners: UnlistenFn[] = [];
  unlisteners.push(
    await listen<LaunchProgress>("launch-progress", (event) => {
      setLaunchProgress(event.payload);
    }),
  );
  unlisteners.push(
    await listen<GameStatus>("game-started", (event) => {
      launchAttempt += 1;
      setGameRunning(event.payload);
      setLaunching(false);
      recordGameStarted(event.payload.version_id);
      setLaunchProgress({ stage: "started", message: "Minecraft is starting…", percent: 100 });
      globalThis.setTimeout(() => {
        if (gameRunning()) setLaunchProgress({ stage: "", message: "", percent: 0 });
      }, 2600);
    }),
  );
  unlisteners.push(
    await listen<{ version_id: string; code: number | null }>("game-exited", (event) => {
      const { version_id, code } = event.payload;
      launchAttempt += 1;
      setGameRunning(null);
      setLaunching(false);
      setLaunchProgress({ stage: "", message: "", percent: 0 });
      const played = recordGameExited(version_id, code);
      if (code === 0 || code === null) {
        showToast(
          played > 0 ? `Minecraft closed after ${formatPlaytime(played)}.` : "Minecraft closed.",
          "info",
        );
      }
    }),
  );
  unlisteners.push(
    await listen<Omit<GameLogLine, "id">>("game-log", (event) => {
      appendGameLog(event.payload.line, event.payload.stream, event.payload.version_id);
    }),
  );
  await refreshGameStatus();
  return () => unlisteners.forEach((unlisten) => unlisten());
}

export function clearGameLogs() {
  pendingGameLogs = [];
  if (gameLogTimer !== null) {
    globalThis.clearTimeout(gameLogTimer);
    gameLogTimer = null;
  }
  nextGameLogId = 1;
  setGameLogs([]);
}

// ---------------------------------------------------------------------------
// Files + links
// ---------------------------------------------------------------------------

export async function openGameDir() {
  try {
    await invoke("open_game_dir");
  } catch (e) {
    setError(String(e));
  }
}

export async function openVersionDir(versionId: string) {
  try {
    await invoke("open_version_dir", { version_id: versionId });
  } catch (e) {
    setError(String(e));
  }
}

export async function openLogsDir() {
  try {
    await invoke("open_logs_dir");
  } catch (e) {
    setError(String(e));
  }
}

export async function openGameSubdir(subdir: string, versionId?: string) {
  try {
    await invoke("open_game_subdir", { subdir, version_id: versionId ?? null });
  } catch (e) {
    setError(String(e));
  }
}

export async function openInstanceDir(versionId: string) {
  try {
    await invoke("open_instance_dir", { version_id: versionId });
  } catch (e) {
    setError(String(e));
  }
}

export async function saveConsoleLog(content: string): Promise<string | null> {
  try {
    const path = await invoke<string>("save_console_log", { content });
    showToast("Console saved to logs.", "success");
    return path;
  } catch (e) {
    setError(String(e));
    return null;
  }
}

export async function uninstallVersion(versionId: string, deleteInstance = false) {
  try {
    await invoke("uninstall_version", {
      version_id: versionId,
      delete_instance: deleteInstance,
    });
    await refreshInstalledVersions();
    showToast(
      deleteInstance
        ? `Minecraft ${versionId} and its instance data were removed.`
        : `Minecraft ${versionId} was removed. Its worlds and mods were kept.`,
      "success",
    );
  } catch (e) {
    setError(String(e));
    showToast(`Could not remove ${versionId}: ${e}`, "error");
  }
}

export async function repairVersion(versionId: string) {
  try {
    showToast(`Repairing Minecraft ${versionId}…`, "info");
    await invoke("repair_version", { version_id: versionId });
    await refreshInstalledVersions();
    showToast(`Minecraft ${versionId} is verified and reinstalled.`, "success");
  } catch (e) {
    setError(String(e));
    showToast(`Repair failed: ${e}`, "error");
  }
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

export async function openExternal(url: string) {
  // Only hand real web/mail links to the OS. This also keeps `javascript:`
  // and other executable schemes coming from remote content (such as the
  // patch-note feed) from ever reaching the opener.
  let safe: string;
  try {
    const parsed = new URL(url);
    if (!["https:", "http:", "mailto:"].includes(parsed.protocol)) return;
    safe = parsed.toString();
  } catch {
    return;
  }
  try {
    await openUrl(safe);
  } catch {
    showToast("Could not open that link.", "error");
  }
}

// ---------------------------------------------------------------------------
// Self-update
// ---------------------------------------------------------------------------

export async function checkForUpdates(): Promise<{
  available: boolean;
  version?: string;
  notes?: string;
  error?: string;
}> {
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const update = await check();
    if (!update) return { available: false };
    return { available: true, version: update.version, notes: update.body };
  } catch (e) {
    return { available: false, error: String(e) };
  }
}

export async function installUpdate(
  onProgress?: (percent: number, phase: "download" | "install") => void,
): Promise<void> {
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const update = await check();
    if (!update) return;
    let total = 0;
    let received = 0;
    await update.downloadAndInstall((event) => {
      if (event.event === "Started") {
        total = event.data.contentLength ?? 0;
        onProgress?.(0, "download");
      } else if (event.event === "Progress") {
        received += event.data.chunkLength;
        if (total > 0) {
          onProgress?.(Math.min(99, Math.round((received / total) * 100)), "download");
        }
      } else {
        onProgress?.(100, "install");
      }
    });
    await invoke("restart_app");
  } catch (e) {
    setError("Update failed: " + String(e));
    throw e instanceof Error ? e : new Error(String(e));
  }
}

// Kept for callers that only need a manifest; the launcher never calls this
// on startup. Installing uses the explicit install_version command.
export async function fetchLoaderVersions(loader: string, gameVersion: string) {
  try {
    switch (loader) {
      case "fabric":
        return await invoke<string[]>("fetch_fabric_versions", { game_version: gameVersion });
      case "quilt":
        return await invoke<string[]>("fetch_quilt_versions", { game_version: gameVersion });
      case "forge":
        return await invoke<string[]>("fetch_forge_versions", { game_version: gameVersion });
      case "neoforge":
        return await invoke<string[]>("fetch_neoforge_versions", { game_version: gameVersion });
      default:
        return [];
    }
  } catch (e) {
    setError(String(e));
    return [];
  }
}

// ---------------------------------------------------------------------------
// Mods
// ---------------------------------------------------------------------------

export async function refreshInstalledMods(versionId?: string) {
  try {
    setInstalledMods(
      await invoke<ModEntry[]>("list_mods_dir", { version_id: versionId ?? selectedVersion() }),
    );
  } catch (e) {
    showToast(`Could not read the mods folder: ${e}`, "error");
  }
}

export async function searchMods(options: {
  query: string;
  gameVersion: string;
  loader: string;
  offset?: number;
  sort?: "relevance" | "downloads" | "follows" | "newest" | "updated";
  category?: string;
}): Promise<ModHit[]> {
  try {
    return await invoke<ModHit[]>("search_mods", {
      query: options.query,
      game_version: options.gameVersion,
      loader: options.loader,
      offset: options.offset ?? 0,
      sort: options.sort ?? "relevance",
      category: options.category || null,
    });
  } catch (e) {
    // Surface a real error; an empty list would read as "no mods matched".
    throw e instanceof Error ? e : new Error(String(e));
  }
}

export async function fetchModProject(projectId: string): Promise<ModProjectDetail> {
  return invoke<ModProjectDetail>("modrinth_project", { project_id: projectId });
}

export async function fetchModProjectVersions(options: {
  projectId: string;
  gameVersion?: string;
  loader?: string;
}): Promise<ModVersionSummary[]> {
  return invoke<ModVersionSummary[]>("modrinth_project_versions", {
    project_id: options.projectId,
    game_version: options.gameVersion || null,
    loader: options.loader || null,
  });
}

/** Mirror backend mod-download progress into a single visible signal. */
async function watchModProgress<T>(job: () => Promise<T>): Promise<T> {
  let unlisten: UnlistenFn | undefined;
  try {
    unlisten = await listen<InstallProgress>("install-progress", (event) => {
      if (event.payload.stage === "mods") setModProgress(event.payload);
    });
  } catch {
    // Browser preview: there is no Tauri event bridge.
  }
  try {
    return await job();
  } finally {
    unlisten?.();
    setModProgress(null);
  }
}

export async function installMod(options: {
  projectId: string;
  versionId?: string | null;
  gameVersion: string;
  loader: string;
  /** Instance (installed version id) whose `mods/` folder receives the mod. */
  instanceVersion: string;
}): Promise<ModInstallReport> {
  setModsBusy(true);
  try {
    const report = await watchModProgress(() =>
      invoke<ModInstallReport>("install_mod", {
        project_id: options.projectId,
        version_id: options.versionId ?? null,
        game_version: options.gameVersion,
        loader: options.loader,
        instance_version: options.instanceVersion,
      }),
    );
    await refreshInstalledMods(options.instanceVersion);
    const dependencyCount = report.dependencies.length;
    if (report.files.length === 1) {
      showToast(
        dependencyCount > 0
          ? `Installed ${report.files[0]} + ${dependencyCount} dependenc${dependencyCount === 1 ? "y" : "ies"}`
          : `Installed ${report.files[0]}`,
        "success",
      );
    } else {
      showToast(
        `Installed ${report.files.length} mod file${report.files.length === 1 ? "" : "s"}`,
        "success",
      );
    }
    return report;
  } catch (e) {
    showToast(`Mod install failed: ${e}`, "error");
    throw e instanceof Error ? e : new Error(String(e));
  } finally {
    setModsBusy(false);
  }
}

export async function toggleMod(entry: ModEntry, versionId?: string) {
  try {
    await invoke<string>("set_mod_enabled", {
      version_id: versionId ?? selectedVersion(),
      file_name: entry.file_name,
      enabled: !entry.enabled,
    });
    await refreshInstalledMods(versionId ?? selectedVersion());
  } catch (e) {
    showToast(String(e), "error");
  }
}

export async function removeMod(entry: ModEntry, versionId?: string) {
  try {
    await invoke("delete_mod", {
      version_id: versionId ?? selectedVersion(),
      file_name: entry.file_name,
    });
    await refreshInstalledMods(versionId ?? selectedVersion());
    showToast(`Removed ${entry.name}`, "success");
  } catch (e) {
    showToast(String(e), "error");
  }
}

export async function checkModUpdates(options: {
  versionId: string;
  gameVersion: string;
  loader: string;
}): Promise<ModEntry[]> {
  try {
    const entries = await invoke<ModEntry[]>("check_mod_updates", {
      version_id: options.versionId,
      game_version: options.gameVersion,
      loader: options.loader,
    });
    setInstalledMods(entries);
    return entries;
  } catch (e) {
    showToast(`Update check failed: ${e}`, "error");
    return [];
  }
}

export async function updateMod(options: {
  versionId: string;
  projectId: string;
  gameVersion: string;
  loader: string;
}): Promise<ModInstallReport> {
  setModsBusy(true);
  try {
    const report = await watchModProgress(() =>
      invoke<ModInstallReport>("update_mod", {
        version_id: options.versionId,
        project_id: options.projectId,
        game_version: options.gameVersion,
        loader: options.loader,
      }),
    );
    await refreshInstalledMods(options.versionId);
    showToast("Mod updated.", "success");
    return report;
  } catch (e) {
    showToast(`Mod update failed: ${e}`, "error");
    throw e instanceof Error ? e : new Error(String(e));
  } finally {
    setModsBusy(false);
  }
}

export interface ModSafetyReport {
  ok: boolean;
  blocked: string[];
  warnings: string[];
  scanned_entries: number;
  summary: string;
}

export async function scanMods(versionId?: string): Promise<[string, ModSafetyReport][]> {
  try {
    return await invoke<[string, ModSafetyReport][]>("scan_mods", {
      version_id: versionId ?? selectedVersion(),
    });
  } catch (e) {
    showToast(`Safety scan failed: ${e}`, "error");
    return [];
  }
}

/** Loader installs now go through the same confirmation dialog as vanilla
 * installs, so errors are visible and Retry calls the correct backend command. */
export function installLoader(
  versionId: string,
  baseVersion: string,
  loader: string,
  loaderVersion: string,
) {
  openLoaderInstallDialog(versionId, baseVersion, loader, loaderVersion);
}

export async function fetchVersionManifest() {
  try {
    return await invoke<VersionManifest>("fetch_versions");
  } catch {
    // Offline or the manifest is unreachable: callers fall back to the
    // known-version list instead of showing a blocking error banner.
    return null;
  }
}


