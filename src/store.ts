import { createSignal } from "solid-js";
import { invoke } from "@tauri-apps/api/core";
import type {
  Profile,
  VersionDetail,
  LaunchRequest,
  LaunchResult,
  VersionManifest,
  McVersion,
  Tab,
} from "./types";

export const [isAuthenticated, setIsAuthenticated] = createSignal(false);
export const [profile, setProfile] = createSignal<Profile | null>(null);
export const [profiles, setProfiles] = createSignal<Profile[]>([]);
export const [versions, setVersions] = createSignal<McVersion[]>([]);
export const [selectedVersion, setSelectedVersion] = createSignal<string>("");
export const [currentTab, setCurrentTab] = createSignal<Tab>("news");
export const [isLoading, setIsLoading] = createSignal(false);
export const [error, setError] = createSignal<string | null>(null);
export const [gameDir, setGameDir] = createSignal<string>("");
export const [javaInstalled, setJavaInstalled] = createSignal(false);
export const [offlineMode, setOfflineMode] = createSignal(false);

export async function fetchGameDir() {
  try {
    const dir = await invoke<string>("get_game_dir");
    setGameDir(dir);
    return dir;
  } catch (e) {
    setError(String(e));
    return "";
  }
}

export async function setGameDirectory(dir: string) {
  try {
    await invoke("set_game_dir", { dir });
    setGameDir(dir);
  } catch (e) {
    setError(String(e));
  }
}

export async function fetchVersions() {
  setIsLoading(true);
  try {
    const manifest = await invoke<VersionManifest>("fetch_versions");
    setVersions(manifest.versions);
    setSelectedVersion(manifest.latest.release);
    return manifest;
  } catch (e) {
    setError(String(e));
    return null;
  } finally {
    setIsLoading(false);
  }
}

export async function listVersions() {
  try {
    const vs = await invoke<McVersion[]>("list_versions");
    setVersions(vs);
    return vs;
  } catch (e) {
    setError(String(e));
    return [];
  }
}

export async function getVersionDetail(versionId: string) {
  try {
    const detail = await invoke<VersionDetail>("get_version_detail", {
      version_id: versionId,
    });
    return detail;
  } catch (e) {
    setError(String(e));
    return null;
  }
}

export async function fetchProfiles() {
  try {
    const ps = await invoke<Profile[]>("list_profiles");
    setProfiles(ps);
    const def = ps.find((p) => p.default);
    if (def) setProfile(def);
    return ps;
  } catch (e) {
    setError(String(e));
    return [];
  }
}

export async function createOfflineProfile(name: string, version: string) {
  try {
    const p = await invoke<Profile>("create_offline_profile", { name, version });
    setProfile(p);
    const ps = await invoke<Profile[]>("list_profiles");
    setProfiles(ps);
    return p;
  } catch (e) {
    setError(String(e));
    return null;
  }
}

export async function checkJava() {
  try {
    const installed = await invoke<boolean>("check_java_installed");
    setJavaInstalled(installed);
    return installed;
  } catch (e) {
    setJavaInstalled(false);
    return false;
  }
}

export async function installVersion(versionId: string): Promise<string | null> {
  try {
    return await invoke<string>("install_version", { version_id: versionId });
  } catch (e) {
    // non-fatal: version may already be cached / offline
    console.warn("install_version failed (continuing):", String(e));
    return null;
  }
}

export async function reloadProfiles() {
  try {
    const ps = await invoke<Profile[]>("list_profiles");
    setProfiles(ps);
    return ps;
  } catch (e) {
    setError(String(e));
    return [];
  }
}

// Create a local offline account (no internet, no Microsoft/Mojang).
// Mints a random UUID, persists to launcher_profiles.json, makes it active.
export async function addOfflineAccount(name: string) {
  const trimmed = name.trim();
  if (!trimmed) return null;
  try {
    const p = await invoke<Profile>("create_offline_profile", {
      name: trimmed,
      version: selectedVersion() || "latest-release",
    });
    const ps = await reloadProfiles();
    setProfile(ps.find((x) => x.id === p.id) || p);
    setOfflineMode(true);
    setIsAuthenticated(true);
    return p;
  } catch (e) {
    setError(String(e));
    return null;
  }
}

// Switch which offline account is active; persists `default` flag.
export async function setActiveProfile(id: string) {
  try {
    const ps = profiles().map((p) => ({ ...p, default: p.id === id }));
    await invoke("save_profiles", { profiles: ps });
    setProfiles(ps);
    setProfile(ps.find((p) => p.id === id) || null);
    setOfflineMode(true);
    setIsAuthenticated(true);
  } catch (e) {
    setError(String(e));
  }
}

// Delete an offline account; persists removal.
export async function deleteProfile(id: string) {
  try {
    const current = profiles();
    const next = current.filter((p) => p.id !== id);
    // if removing the active/default, mark another as default
    const hadDefault = current.some((p) => p.id === id && p.default);
    const normalized = next.map((p, i) => ({
      ...p,
      default: hadDefault ? i === 0 : p.default,
    }));
    await invoke("save_profiles", { profiles: normalized });
    setProfiles(normalized);
    if (profile()?.id === id) {
      setProfile(normalized.find((p) => p.default) || normalized[0] || null);
      if (normalized.length === 0) {
        setOfflineMode(false);
        setIsAuthenticated(false);
      }
    }
  } catch (e) {
    setError(String(e));
  }
}

// Self-update: check the configured updater endpoint (GitHub releases `latest.json`).
export async function checkForUpdates(): Promise<{ available: boolean; version?: string; notes?: string }> {
  try {
    const { check } = await import("@tauri-apps/plugin-updater");
    const update = await check();
    if (!update) return { available: false };
    return { available: true, version: update.version, notes: update.body };
  } catch (e) {
    // not running inside Tauri / no network / no release -> no update
    return { available: false };
  }
}

// Download + install the latest version, then restart.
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

export async function launchGame(req: LaunchRequest): Promise<LaunchResult> {
  setIsLoading(true);
  try {
    // Ensure the version + libraries + assets are present (best-effort).
    await installVersion(req.version_id).catch(() => null);
    const result = await invoke<LaunchResult>("launch_game", { request: req });
    return result;
  } catch (e) {
    setError(String(e));
    return { success: false, message: String(e) };
  } finally {
    setIsLoading(false);
  }
}
