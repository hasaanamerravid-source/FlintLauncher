import { createSignal } from "solid-js";
import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { openPath, openUrl } from "@tauri-apps/plugin-opener";
import type {
  Profile,
  LaunchResult,
  VersionManifest,
  McVersion,
  InstallProgress,
  Tab,
} from "./types";

export const APP_VERSION = "1.0.3";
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
}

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
    accentColor: "#3b82f6",
    reduceMotion: false,
    showNews: true,
    installationIcons: {},
  };
}

const initialSettings = loadSettings();
export const [accentColor, setAccentColor] = createSignal(initialSettings.accentColor);
export const [reduceMotion, setReduceMotion] = createSignal(initialSettings.reduceMotion);
export const [showNews, setShowNews] = createSignal(initialSettings.showNews);
export const [installationIcons, setInstallationIcons] = createSignal<Record<string, string>>(
  initialSettings.installationIcons,
);

function persistSettings() {
  const payload: FlintSettings = {
    accentColor: accentColor(),
    reduceMotion: reduceMotion(),
    showNews: showNews(),
    installationIcons: installationIcons(),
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
  setInstallDialogOpen(true);
  setInstallDone(false);
  setInstallError(null);
  setInstallProgress(emptyProgress());
}

export function closeInstallDialog() {
  if (installRunning()) {
    showToast("Keep the launcher open until the download finishes.", "info");
    return;
  }
  setInstallDialogOpen(false);
}

// Downloads only ever start from this explicit action.
export async function startInstall() {
  const versionId = installVersionId();
  if (!versionId || installRunning()) return;

  setInstallRunning(true);
  setInstallDone(false);
  setInstallError(null);
  setInstallProgress({
    stage: "preparing",
    message: "Preparing download…",
    current: 0,
    total: 0,
    percent: 0,
  });

  let unlisten: UnlistenFn | undefined;
  try {
    unlisten = await listen<InstallProgress>("install-progress", (event) => {
      setInstallProgress(event.payload);
    });
    await invoke<string>("install_version", { version_id: versionId });
    setSelectedVersion(versionId);
    setInstallDone(true);
    await refreshInstalledVersions();
    await refreshSelectedInstalled();
    showToast(`Minecraft ${versionId} is installed.`, "success");
  } catch (e) {
    const details = String(e);
    setInstallError({ summary: explainInstallError(details), details });
  } finally {
    setInstallRunning(false);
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
    await invoke("set_game_dir", { dir });
    setGameDir(dir);
    await refreshInstalledVersions();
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

export async function playSelected() {
  await launchVersion(selectedVersion());
}

export async function launchVersion(versionId: string) {
  if (launching()) return;
  setSelectedVersion(versionId);

  const installed = await detectInstalled(versionId);
  setSelectedInstalled(installed);
  if (!installed) {
    openInstallDialog(versionId);
    return;
  }

  const active = await ensureProfile();
  if (!active) {
    setError("Could not create an offline profile. Check the game directory permissions.");
    return;
  }

  const hasJava = await checkJava(versionId);
  if (!hasJava) {
    const required = javaStatus()?.required_major ?? 8;
    setError(
      `Java ${required} or newer is required by Minecraft ${versionId}, but a compatible runtime was not found. Install Java ${required} and make sure \`java\` is on your PATH, then try again.`,
    );
    showToast("A compatible Java runtime is required to launch this version.", "error");
    return;
  }

  setLaunching(true);
  try {
    const result = await invoke<LaunchResult>("launch_game", {
      request: {
        profile_id: active.id,
        version_id: versionId,
        game_dir: gameDir() || undefined,
        max_memory: memoryMb(),
      },
    });
    if (result.success) {
      showToast(result.message || "Minecraft is starting…", "success");
    } else {
      setError(result.message || "Minecraft could not be started.");
    }
  } catch (e) {
    setError(String(e));
  } finally {
    setLaunching(false);
  }
}

// ---------------------------------------------------------------------------
// Files + links
// ---------------------------------------------------------------------------

export async function openGameDir() {
  const dir = gameDir();
  if (!dir) {
    showToast("Game directory is not available.", "error");
    return;
  }
  try {
    await openPath(dir);
  } catch (e) {
    setError(String(e));
  }
}

export async function openVersionDir(versionId: string) {
  const dir = gameDir();
  if (!dir) {
    showToast("Game directory is not available.", "error");
    return;
  }
  const joined = `${dir.replace(/[\\/]+$/, "")}/versions/${versionId}`;
  try {
    await openPath(joined);
  } catch (e) {
    setError(String(e));
  }
}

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
  setInstallDialogOpen(true);
  setInstallDone(false);
  setInstallError(null);
  setInstallProgress(emptyProgress());
  setInstallRunning(true);

  let unlisten: UnlistenFn | undefined;
  try {
    unlisten = await listen<InstallProgress>("install-progress", (event) => {
      setInstallProgress(event.payload);
    });
    await invoke<string>("install_loader_version", {
      version_id: versionId,
      base_version: baseVersion,
      loader_type: loader,
      loader_version: loaderVersion,
    });
    setSelectedVersion(versionId);
    setInstallDone(true);
    await refreshInstalledVersions();
    await refreshSelectedInstalled();
    showToast(`${loader} ${loaderVersion} is installed.`, "success");
  } catch (e) {
    const details = String(e);
    setInstallError({ summary: explainInstallError(details), details });
  } finally {
    setInstallRunning(false);
    unlisten?.();
  }
}

export async function fetchVersionManifest() {
  try {
    return await invoke<VersionManifest>("fetch_versions");
  } catch (e) {
    setError(String(e));
    return null;
  }
}
