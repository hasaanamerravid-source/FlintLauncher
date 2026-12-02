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
} from "./types";
import classicWallpaper from "./assets/images/hero-chase-the-skies.jpg";
import islandWallpaper from "./assets/images/wallpaper-island.jpg";
import caveWallpaper from "./assets/images/wallpaper-cave.jpg";
import oceanWallpaper from "./assets/images/wallpaper-ocean.jpg";
import mineshaftWallpaper from "./assets/images/wallpaper-mineshaft.jpg";
import mangroveWallpaper from "./assets/images/wallpaper-mangrove.jpg";

export const APP_VERSION = "1.0.5";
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

export interface VersionOption {
  id: string;
  label: string;
  type: string;
  installed: boolean;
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
export const [selectedVersion, setSelectedVersion] = createSignal<string>("26.3");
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

// ---------------------------------------------------------------------------
// Customization (persisted in localStorage)
// ---------------------------------------------------------------------------
const SETTINGS_KEY = "flintlauncher.settings";

interface FlintSettings {
  accentColor: string;
  reduceMotion: boolean;
  showNews: boolean;
  installationIcons: Record<string, string>;
  optimizeJvm: boolean;
  customResolution: boolean;
  resolutionWidth: number;
  resolutionHeight: number;
  wallpaper: string;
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
];

function loadSettings(): FlintSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...defaultSettings(), ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return defaultSettings();
}

function defaultSettings(): FlintSettings {
  return {
    accentColor: "#3c8527",
    reduceMotion: false,
    showNews: true,
    installationIcons: {},
    optimizeJvm: true,
    customResolution: false,
    resolutionWidth: 1280,
    resolutionHeight: 720,
    wallpaper: "classic",
  };
}

const initialSettings = loadSettings();
export const [accentColor, setAccentColor] = createSignal(initialSettings.accentColor);
export const [reduceMotion, setReduceMotion] = createSignal(initialSettings.reduceMotion);
export const [showNews, setShowNews] = createSignal(initialSettings.showNews);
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
export const [wallpaper, setWallpaperSignal] = createSignal(initialSettings.wallpaper);

function persistSettings() {
  const payload: FlintSettings = {
    accentColor: accentColor(),
    reduceMotion: reduceMotion(),
    showNews: showNews(),
    installationIcons: installationIcons(),
    optimizeJvm: optimizeJvm(),
    customResolution: customResolution(),
    resolutionWidth: resolutionWidth(),
    resolutionHeight: resolutionHeight(),
    wallpaper: wallpaper(),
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

export function updateShowNews(value: boolean) {
  setShowNews(value);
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
  setResolutionWidthSignal(Math.max(320, Math.min(7680, Math.round(width))));
  setResolutionHeightSignal(Math.max(240, Math.min(4320, Math.round(height))));
  persistSettings();
}

export function updateWallpaper(id: string) {
  setWallpaperSignal(id);
  persistSettings();
}

export function wallpaperSrc(): string {
  return (WALLPAPERS.find((item) => item.id === wallpaper()) ?? WALLPAPERS[0]).src;
}

export interface JavaStatus {
  installed: boolean;
  detected_major: number | null;
  required_major: number;
}

export const [javaStatus, setJavaStatus] = createSignal<JavaStatus | null>(null);
export const [offlineMode, setOfflineMode] = createSignal(false);
export const [toast, setToast] = createSignal<ToastMessage | null>(null);

function loadMemory(): number {
  try {
    const raw = Number(globalThis.localStorage?.getItem("flint.memory"));
    if (Number.isFinite(raw) && raw >= 1024 && raw <= 16384) return raw;
  } catch {
    /* localStorage can be unavailable */
  }
  return 2048;
}

export const [memoryMb, setMemoryMbSignal] = createSignal(loadMemory());

export function setMemoryMb(value: number) {
  const clamped = Math.min(16384, Math.max(1024, Math.round(value / 512) * 512));
  setMemoryMbSignal(clamped);
  try {
    globalThis.localStorage?.setItem("flint.memory", String(clamped));
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------------------
// Toast + errors
// ---------------------------------------------------------------------------

let toastSeq = 0;

export function showToast(message: string, kind: ToastKind = "info") {
  const id = ++toastSeq;
  setToast({ id, message, kind });
  globalThis.setTimeout(() => {
    if (toast()?.id === id) setToast(null);
  }, 4200);
}

export function clearError() {
  setError(null);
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
export const [installSpeed, setInstallSpeed] = createSignal(0);
export const [installEta, setInstallEta] = createSignal<number | null>(null);
export const [installBarDismissed, setInstallBarDismissed] = createSignal(false);
export const [installLabel, setInstallLabel] = createSignal("");
export const [installPaused, setInstallPaused] = createSignal(false);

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
    showToast("The download keeps going in the background. Use Stop to cancel it.", "info");
    return;
  }
  setInstallBarDismissed(true);
  setInstallDone(false);
  setInstallError(null);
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
  // Loader installs are retried from the New installation dialog because the
  // exact loader/version pair is only known there.
  if (installLabel().includes(" for ")) {
    showToast("Open New installation and pick the loader again to retry.", "info");
    return;
  }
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

  setInstallRunning(true);
  setInstallDone(false);
  setInstallError(null);
  setInstallBarDismissed(false);
  setInstallPaused(false);
  setInstallLabel(`Minecraft ${versionId}`);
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
    await invoke<string>("install_version", { version_id: versionId });
    setSelectedVersion(versionId);
    setInstallDone(true);
    setInstallSpeed(0);
    setInstallEta(null);
    await refreshInstalledVersions();
    await refreshSelectedInstalled();
    showToast(`Minecraft ${versionId} is installed.`, "success");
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
  return installedVersions().some((v) => v.id === versionId);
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
      label: v.type === "snapshot" ? "Snapshot" : v.type === "release" ? "Release" : "Installed",
      type: v.type,
      installed: true,
    });
  }
  return out;
}

export function versionLabel(versionId: string): string {
  const known = KNOWN_VERSIONS.find((v) => v.id === versionId);
  if (known) return known.label;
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

export async function checkJava(versionId?: string) {
  try {
    const status = await invoke<JavaStatus>("check_java_installed", {
      version_id: versionId ?? selectedVersion(),
    });
    setJavaStatus(status);
    setJavaInstalled(status.installed);
    return status.installed;
  } catch {
    setJavaStatus(null);
    setJavaInstalled(false);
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
  } catch {
    setProfiles([]);
    setProfile(null);
    return [];
  }
}

export async function addOfflineAccount(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return null;
  try {
    const created = await invoke<Profile>("create_offline_profile", {
      name: trimmed,
      version: selectedVersion() || "26.3",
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
    let next = profiles().filter((p) => p.id !== id);
    if (next.length > 0 && !next.some((p) => p.default)) {
      next = next.map((p, index) => ({ ...p, default: index === 0 }));
    }
    await invoke("save_profiles", { profiles: next });
    await reloadProfiles();
    showToast("Offline account removed.", "success");
  } catch (e) {
    setError(String(e));
  }
}

async function ensureProfile(): Promise<Profile | null> {
  if (profile()) return profile();
  if (profiles().length > 0) {
    const fallback = profiles()[0];
    await setActiveProfile(fallback.id);
    return fallback;
  }
  return addOfflineAccount("Player");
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

export async function launchVersion(versionId: string) {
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
      "Could not create an offline profile. Check the game directory permissions.",
      "stderr",
      versionId,
    );
    setError("Could not create an offline profile. Check the game directory permissions.");
    return;
  }

  const hasJava = await checkJava(versionId);
  if (!hasJava) {
    const required = javaStatus()?.required_major ?? 8;
    const message = `Java ${required} or newer is required by Minecraft ${versionId}, but a compatible runtime was not found. Install Java ${required} and make sure \`java\` is on your PATH, then try again.`;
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

export async function refreshGameStatus() {
  try {
    setGameRunning(await invoke<GameStatus | null>("game_status"));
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
      setGameRunning(event.payload);
      setLaunching(false);
      setLaunchProgress({ stage: "started", message: "Minecraft is starting…", percent: 100 });
      globalThis.setTimeout(() => {
        if (gameRunning()) setLaunchProgress({ stage: "", message: "", percent: 0 });
      }, 2600);
    }),
  );
  unlisteners.push(
    await listen<{ version_id: string; code: number | null }>("game-exited", () => {
      setGameRunning(null);
      setLaunching(false);
      setLaunchProgress({ stage: "", message: "", percent: 0 });
      showToast("Minecraft closed.", "info");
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

export async function uninstallVersion(versionId: string) {
  try {
    await invoke("uninstall_version", { version_id: versionId });
    await refreshInstalledVersions();
    showToast(`Minecraft ${versionId} was removed.`, "success");
  } catch (e) {
    setError(String(e));
  }
}

// ---------------------------------------------------------------------------
// Links
// ---------------------------------------------------------------------------

export async function openExternal(url: string) {
  try {
    await openUrl(url);
  } catch {
    globalThis.open?.(url, "_blank");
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

export async function installUpdate(): Promise<void> {
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const update = await check();
    if (!update) return;
    await update.downloadAndInstall();
    await invoke("restart_app");
  } catch (e) {
    setError("Update failed: " + String(e));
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

export async function installLoader(
  versionId: string,
  baseVersion: string,
  loader: string,
  loaderVersion: string,
) {
  if (installRunning()) return;
  setInstallVersionId(versionId);
  setInstallDialogOpen(false);
  setInstallDone(false);
  setInstallError(null);
  setInstallProgress(emptyProgress());
  setInstallRunning(true);
  setInstallBarDismissed(false);
  setInstallLabel(`${loader} ${loaderVersion} for ${baseVersion}`);
  setInstallSpeed(0);
  setInstallEta(null);

  let unlisten: UnlistenFn | undefined;
  try {
    const onProgress = watchProgress();
    unlisten = await listen<InstallProgress>("install-progress", (event) => {
      onProgress(event.payload);
    });
    await invoke<string>("install_loader_version", {
      version_id: versionId,
      base_version: baseVersion,
      loader_type: loader,
      loader_version: loaderVersion,
    });
    setSelectedVersion(versionId);
    setInstallDone(true);
    setInstallSpeed(0);
    setInstallEta(null);
    await refreshInstalledVersions();
    await refreshSelectedInstalled();
    showToast(`${loader} ${loaderVersion} is installed.`, "success");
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

export async function fetchVersionManifest() {
  try {
    return await invoke<VersionManifest>("fetch_versions");
  } catch {
    // Offline or the manifest is unreachable: callers fall back to the
    // known-version list instead of showing a blocking error banner.
    return null;
  }
}
