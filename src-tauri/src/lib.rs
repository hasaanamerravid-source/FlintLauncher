use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;
use tauri::Emitter;
use tokio::sync::RwLock;
use uuid::Uuid;

// -----------------------------------------------------------------------------
// Constants
// -----------------------------------------------------------------------------

const VERSION_MANIFEST_URL: &str = "https://launchermeta.mojang.com/mc/game/version_manifest.json";
const MC_DIR_ENV_VAR: &str = "MC_LAUNCHER_DIR";
/// Fallback for versions that do not publish a `javaVersion` block (and for
/// `check_java_installed` with no version). Older versions use Java 8.
const DEFAULT_JAVA_MAJOR: u32 = 8;

// -----------------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------------

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Version {
    pub id: String,
    #[serde(rename = "type")]
    pub type_field: String,
    pub url: String,
    pub time: String,
    #[serde(rename(deserialize = "releaseTime"))]
    pub release_time: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct VersionManifest {
    pub latest: VersionLatest,
    pub versions: Vec<Version>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct VersionLatest {
    pub release: String,
    pub snapshot: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct VersionDetail {
    pub id: String,
    #[serde(rename = "type")]
    pub type_field: String,
    #[serde(rename(deserialize = "mainClass"))]
    pub main_class: String,
    #[serde(rename(deserialize = "minecraftArguments"))]
    pub minecraft_arguments: Option<String>,
    #[serde(rename(deserialize = "gameArguments"))]
    pub game_arguments: Option<Vec<Value>>,
    pub libraries: Vec<Library>,
    #[serde(rename(deserialize = "assetIndex"))]
    pub asset_index: Option<AssetIndex>,
    pub assets: Option<String>,
    #[serde(default)]
    pub downloads: Option<Downloads>,
    pub arguments: Option<GameArguments>,
    #[serde(rename = "javaVersion")]
    pub java_version: Option<JavaVersion>,
    #[serde(rename = "inheritsFrom")]
    pub inherits_from: Option<String>,
    pub logging: Option<Logging>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct JavaVersion {
    pub component: Option<String>,
    #[serde(rename = "majorVersion")]
    pub major_version: Option<u32>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Logging {
    pub client: Option<LoggingClient>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LoggingClient {
    pub argument: Option<String>,
    pub file: Option<LoggingFile>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LoggingFile {
    pub id: String,
    pub url: String,
    pub sha1: String,
    pub size: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct VersionLatestRaw {
    pub release: String,
    pub snapshot: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Library {
    pub name: String,
    pub downloads: Option<LibraryDownloads>,
    pub rules: Option<Vec<LibraryRule>>,
    pub natives: Option<HashMap<String, String>>,
    // Fabric/Quilt/Forge profiles often omit `downloads` and instead publish a
    // `url` root plus Maven coordinates. Keep these so we can resolve them.
    pub url: Option<String>,
    #[serde(rename = "sha1")]
    pub sha1: Option<String>,
    #[serde(rename = "size")]
    pub size: Option<u64>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LibraryDownloads {
    pub artifact: Option<LibraryDownload>,
    pub classifiers: Option<HashMap<String, LibraryDownload>>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LibraryRule {
    pub action: String,
    pub os: Option<LibraryRuleOs>,
    #[serde(default)]
    pub features: Option<Value>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LibraryRuleOs {
    pub name: Option<String>,
    pub arch: Option<String>,
    pub version: Option<String>,
}

/// A library file. Unlike the top-level client/server downloads, library
/// artifacts include the path where the file belongs inside `libraries/`.
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LibraryDownload {
    pub path: String,
    pub url: String,
    pub size: u64,
    pub sha1: String,
}

/// The top-level `downloads.client` / `downloads.server` objects published by
/// Mojang do not contain a `path` field. Keeping this type separate prevents a
/// missing `path` from rejecting otherwise valid version metadata.
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct VersionDownload {
    pub url: String,
    pub size: u64,
    pub sha1: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AssetIndex {
    pub id: String,
    pub sha1: String,
    pub size: u64,
    #[serde(rename(deserialize = "totalSize"))]
    pub total_size: u64,
    pub url: String,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct Downloads {
    pub client: Option<VersionDownload>,
    pub server: Option<VersionDownload>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct GameArguments {
    #[serde(default)]
    pub game: Vec<Value>,
    #[serde(default)]
    pub jvm: Vec<Value>,
    #[serde(default, rename = "default-user-jvm")]
    pub default_user_jvm: Vec<Value>,
}

#[derive(Debug, Serialize, Clone)]
pub struct InstallProgress {
    pub stage: String,
    pub message: String,
    pub current: u64,
    pub total: u64,
    pub percent: u8,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Profile {
    pub id: String,
    pub name: String,
    #[serde(rename = "type")]
    pub type_field: String, // "microsoft" | "mojang" | "offline"
    pub access_token: Option<String>,
    pub username: Option<String>,
    pub uuid: Option<String>,
    pub version: String,
    pub last_played: Option<String>,
    pub avatar: Option<String>,
    pub default: bool,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LaunchRequest {
    pub profile_id: String,
    pub version_id: String,
    pub game_dir: Option<String>,
    pub max_memory: Option<i32>,
    pub quick_play: Option<bool>,
    pub custom_resolution: Option<bool>,
    pub width: Option<i32>,
    pub height: Option<i32>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct LaunchResult {
    pub success: bool,
    pub message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub command: Option<String>,
}

// -----------------------------------------------------------------------------
// App State
// -----------------------------------------------------------------------------

pub struct AppState {
    pub versions: RwLock<Vec<Version>>,
    pub profiles: RwLock<Vec<Profile>>,
    pub game_dir: RwLock<PathBuf>,
    pub http: reqwest::Client,
}

impl AppState {
    fn new() -> Result<Self, Box<dyn std::error::Error + Send + Sync>> {
        let game_dir = if let Ok(text) = fs::read_to_string(config_path()) {
            serde_json::from_str::<Value>(&text)
                .ok()
                .and_then(|v| {
                    v.get("game_dir")
                        .and_then(|s| s.as_str())
                        .map(PathBuf::from)
                })
                .unwrap_or_else(default_game_dir)
        } else {
            default_game_dir()
        };
        fs::create_dir_all(&game_dir)?;
        Ok(Self {
            versions: RwLock::new(Vec::new()),
            profiles: RwLock::new(Vec::new()),
            game_dir: RwLock::new(game_dir),
            http: reqwest::Client::builder()
                // A whole-request timeout of 30s is too short for a client jar
                // on a slow connection. Keep the connect timeout short so dead
                // endpoints fail quickly, and allow large files to finish.
                .connect_timeout(std::time::Duration::from_secs(15))
                // A client jar can take a long time on a slow connection. A
                // one-hour cap still prevents truly stuck requests.
                .timeout(std::time::Duration::from_secs(3600))
                .user_agent(concat!("FlintLauncher/", env!("CARGO_PKG_VERSION")))
                .build()?,
        })
    }
}

// -----------------------------------------------------------------------------
// Directory helpers
// -----------------------------------------------------------------------------

fn default_game_dir() -> PathBuf {
    if let Ok(d) = std::env::var(MC_DIR_ENV_VAR) {
        return PathBuf::from(d);
    }
    #[cfg(target_os = "windows")]
    {
        if let Ok(d) = std::env::var("APPDATA") {
            return Path::new(&d).join(".minecraft");
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Ok(d) = std::env::var("HOME") {
            return Path::new(&d).join("Library/Application Support/minecraft");
        }
    }
    #[cfg(any(target_os = "linux", target_os = "freebsd", target_os = "openbsd"))]
    {
        if let Ok(d) = std::env::var("HOME") {
            return Path::new(&d).join(".minecraft");
        }
    }
    PathBuf::from(".minecraft")
}

fn config_path() -> PathBuf {
    let base = default_game_dir();
    base.parent()
        .unwrap_or(Path::new("."))
        .join("flintlauncher_config.json")
}

fn versions_dir(game_dir: &Path) -> PathBuf {
    game_dir.join("versions")
}

fn libraries_dir(game_dir: &Path) -> PathBuf {
    game_dir.join("libraries")
}

fn assets_dir(game_dir: &Path) -> PathBuf {
    game_dir.join("assets")
}

fn profiles_path(game_dir: &Path) -> PathBuf {
    // Use a FlintLauncher-specific file so we never clobber or read the
    // official launcher's `launcher_profiles.json` (object format).
    game_dir.join("flint_accounts.json")
}

// -----------------------------------------------------------------------------
// Tauri commands
// -----------------------------------------------------------------------------

#[tauri::command(rename_all = "snake_case")]
async fn get_game_dir(state: tauri::State<'_, Arc<AppState>>) -> Result<String, String> {
    let dir = state.game_dir.read().await;
    Ok(dir.to_string_lossy().to_string())
}

#[tauri::command(rename_all = "snake_case")]
async fn set_game_dir(state: tauri::State<'_, Arc<AppState>>, dir: String) -> Result<(), String> {
    let path = PathBuf::from(&dir);
    fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    let mut g = state.game_dir.write().await;
    *g = path.clone();
    drop(g);
    // Persist the choice.
    let json = serde_json::to_string(&serde_json::json!({ "game_dir": dir }))
        .map_err(|e| e.to_string())?;
    let _ = fs::write(config_path(), json);
    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
async fn fetch_versions(state: tauri::State<'_, Arc<AppState>>) -> Result<VersionManifest, String> {
    let text = state
        .http
        .get(VERSION_MANIFEST_URL)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .error_for_status()
        .map_err(|e| e.to_string())?
        .error_for_status()
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    let manifest: VersionManifest = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    {
        let mut v = state.versions.write().await;
        *v = manifest.versions.clone();
    }
    Ok(manifest)
}

/// Fetch available Fabric loader versions for a given Minecraft version.
#[tauri::command(rename_all = "snake_case")]
async fn fetch_fabric_versions(
    state: tauri::State<'_, Arc<AppState>>,
    game_version: String,
) -> Result<Vec<String>, String> {
    let url = format!(
        "https://meta.fabricmc.net/v2/versions/loader/{}",
        game_version
    );
    let text = state
        .http
        .get(&url)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .error_for_status()
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    let parsed: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    if let Some(arr) = parsed.as_array() {
        for entry in arr {
            if let Some(v) = entry
                .get("loader")
                .and_then(|l| l.get("version"))
                .and_then(|v| v.as_str())
            {
                out.push(v.to_string());
            }
        }
    }
    Ok(out)
}

/// Fetch available Quilt loader versions for a given Minecraft version.
#[tauri::command(rename_all = "snake_case")]
async fn fetch_quilt_versions(
    state: tauri::State<'_, Arc<AppState>>,
    game_version: String,
) -> Result<Vec<String>, String> {
    let url = format!(
        "https://meta.quiltmc.org/v3/versions/loader/{}",
        game_version
    );
    let text = state
        .http
        .get(&url)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .error_for_status()
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    let parsed: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    if let Some(arr) = parsed.as_array() {
        for entry in arr {
            if let Some(v) = entry
                .get("loader")
                .and_then(|l| l.get("version"))
                .and_then(|v| v.as_str())
            {
                out.push(v.to_string());
            }
        }
    }
    Ok(out)
}

/// Fetch available Forge loader versions for a given Minecraft version.
#[tauri::command(rename_all = "snake_case")]
async fn fetch_forge_versions(
    state: tauri::State<'_, Arc<AppState>>,
    game_version: String,
) -> Result<Vec<String>, String> {
    let text = state
        .http
        .get("https://files.minecraftforge.net/net/minecraftforge/forge/promotions_slim.json")
        .send()
        .await
        .map_err(|e| e.to_string())?
        .error_for_status()
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    let parsed: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    if let Some(promos) = parsed.get("promos").and_then(|p| p.as_object()) {
        let key_latest = format!("{}-latest", game_version);
        let key_recommended = format!("{}-recommended", game_version);
        for key in [key_latest, key_recommended] {
            if let Some(v) = promos.get(&key).and_then(|v| v.as_str()) {
                if !out.contains(&v.to_string()) {
                    out.push(v.to_string());
                }
            }
        }
    }
    // Also try maven metadata for full list? Keep simple: latest/recommended only.
    Ok(out)
}

/// Fetch available NeoForge loader versions (recent). Filters to the matching
/// Minecraft minor line when possible.
#[tauri::command(rename_all = "snake_case")]
async fn fetch_neoforge_versions(
    state: tauri::State<'_, Arc<AppState>>,
    game_version: String,
) -> Result<Vec<String>, String> {
    let text = state
        .http
        .get("https://maven.neoforged.net/releases/net/neoforged/neoforge/maven-metadata.xml")
        .send()
        .await
        .map_err(|e| e.to_string())?
        .error_for_status()
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    // Extract <version>...</version> entries.
    let mut versions = Vec::new();
    for part in text.split("<version>").skip(1) {
        if let Some(end) = part.find("</version>") {
            versions.push(part[..end].to_string());
        }
    }
    // Filter by game version major.minor (e.g. 26.1 -> 26.1.x)
    let prefix = game_version
        .rsplitn(2, '.')
        .last()
        .unwrap_or(&game_version)
        .to_string();
    // NeoForge versions start with mc version like 26.1.x
    let prefix = game_version
        .split('.')
        .take(2)
        .collect::<Vec<_>>()
        .join(".");
    let filtered: Vec<String> = versions
        .iter()
        .filter(|v| v.starts_with(&format!("{}.", prefix)))
        .cloned()
        .collect();
    if filtered.is_empty() {
        // Fall back to the last 5 versions overall.
        let start = versions.len().saturating_sub(5);
        Ok(versions[start..].to_vec())
    } else {
        let start = filtered.len().saturating_sub(5);
        Ok(filtered[start..].to_vec())
    }
}

#[tauri::command(rename_all = "snake_case")]
async fn install_loader_version(
    state: tauri::State<'_, Arc<AppState>>,
    app: tauri::AppHandle,
    version_id: String,
    base_version: String,
    loader_type: String,
    loader_version: String,
) -> Result<String, String> {
    let game_dir = state.game_dir.read().await.clone();
    let http = state.http.clone();
    let ver_dir = versions_dir(&game_dir).join(&version_id);
    fs::create_dir_all(&ver_dir).map_err(|e| e.to_string())?;

    match loader_type.as_str() {
        "fabric" | "quilt" => {
            let url = match loader_type.as_str() {
                "fabric" => format!(
                    "https://meta.fabricmc.net/v2/versions/loader/{}/{}/profile/json",
                    base_version, loader_version
                ),
                "quilt" => format!(
                    "https://meta.quiltmc.org/v3/versions/loader/{}/{}/profile/json",
                    base_version, loader_version
                ),
                _ => unreachable!(),
            };
            emit_install(
                &app,
                "metadata",
                "Downloading loader metadata…".to_string(),
                0,
                1,
            );
            let raw_json = http
                .get(&url)
                .send()
                .await
                .map_err(|e| format!("Could not download loader metadata: {}", e))?
                .error_for_status()
                .map_err(|e| format!("Loader metadata server returned an error: {}", e))?
                .text()
                .await
                .map_err(|e| format!("Could not read loader metadata: {}", e))?;
            let _: VersionDetail = serde_json::from_str(&raw_json)
                .map_err(|e| format!("Loader metadata could not be parsed: {}", e))?;
            // Rewrite id to requested version_id.
            let mut value: Value = serde_json::from_str(&raw_json).map_err(|e| e.to_string())?;
            if let Some(obj) = value.as_object_mut() {
                obj.insert("id".to_string(), Value::String(version_id.clone()));
            }
            let raw_json = serde_json::to_string_pretty(&value).map_err(|e| e.to_string())?;
            fs::write(ver_dir.join(format!("{}.json", version_id)), &raw_json)
                .map_err(|e| e.to_string())?;

            // Ensure base Minecraft is installed.
            install_version(state, app.clone(), base_version.clone()).await?;

            // Download loader libraries.
            let detail: VersionDetail = serde_json::from_str(&raw_json)
                .map_err(|e| format!("Loader metadata could not be parsed: {}", e))?;
            let libs = detail.libraries.clone();
            let total = libs.len() as u64;
            for (index, lib) in libs.iter().enumerate() {
                emit_install(
                    &app,
                    "libraries",
                    format!("Downloading {}…", lib.name),
                    index as u64,
                    total.max(1),
                );
                if let Some(downloads) = &lib.downloads {
                    if let Some(artifact) = &downloads.artifact {
                        let dest = libraries_dir(&game_dir).join(&artifact.path);
                        if !dest.exists() {
                            download_file(
                                &http,
                                &artifact.url,
                                &dest,
                                Some(artifact.size),
                                Some(&artifact.sha1),
                                &app,
                            )
                            .await?;
                        }
                    }
                    if let Some(classifiers) = &downloads.classifiers {
                        for (_key, dl) in classifiers {
                            let dest = libraries_dir(&game_dir).join(&dl.path);
                            if !dest.exists() {
                                download_file(
                                    &http,
                                    &dl.url,
                                    &dest,
                                    Some(dl.size),
                                    Some(&dl.sha1),
                                    &app,
                                )
                                .await?;
                            }
                        }
                    }
                } else if let Some(path) = maven_path(lib) {
                    // Fabric/Quilt style: Maven coordinates + a `url` base.
                    let base = lib.url.as_deref().unwrap_or("");
                    if !base.is_empty() {
                        let dest = libraries_dir(&game_dir).join(&path);
                        if !dest.exists() {
                            let url = format!("{}/{}", base.trim_end_matches('/'), path);
                            download_file(&http, &url, &dest, lib.size, lib.sha1.as_deref(), &app)
                                .await?;
                        }
                    }
                }
            }

            // Extract natives for this loader's native jars.
            // (Reuse the same extraction logic as install_version? install_version
            // already extracted base natives; loader native jars handled below.)
            Ok(format!(
                "Installed {} (loader {})",
                version_id, loader_version
            ))
        }
        "forge" | "neoforge" => {
            let installer_url = match loader_type.as_str() {
                "forge" => format!(
                    "https://maven.minecraftforge.net/net/minecraftforge/forge/{}-{}/forge-{}-{}-installer.jar",
                    base_version, loader_version, base_version, loader_version
                ),
                "neoforge" => format!(
                    "https://maven.neoforged.net/releases/net/neoforged/neoforge/{}/neoforge-{}-installer.jar",
                    loader_version, loader_version
                ),
                _ => unreachable!(),
            };
            let installer_path = ver_dir.join("installer.jar");
            emit_install(&app, "metadata", "Downloading installer…".to_string(), 0, 1);
            download_file(&http, &installer_url, &installer_path, None, None, &app).await?;

            // Ensure base Minecraft is installed first.
            let _ = install_version(state, app.clone(), base_version.clone()).await;

            emit_install(&app, "libraries", "Running installer…".to_string(), 0, 1);
            let status = Command::new("java")
                .arg("-jar")
                .arg(&installer_path)
                .arg("--installClient")
                .arg(&game_dir)
                .status()
                .map_err(|e| format!("Could not run installer: {}", e))?;
            if !status.success() {
                return Err(format!("Installer exited with status {}", status));
            }
            Ok(format!(
                "Installed {} (loader {})",
                version_id, loader_version
            ))
        }
        _ => Err(format!("Unknown loader type: {}", loader_type)),
    }
}

#[tauri::command(rename_all = "snake_case")]
async fn list_versions(state: tauri::State<'_, Arc<AppState>>) -> Result<Vec<Version>, String> {
    // Local-only: scan the versions folder. Never touches the network, so merely
    // opening the launcher cannot start downloads.
    let game_dir = state.game_dir.read().await.clone();
    let dir = versions_dir(&game_dir);
    let mut out: Vec<Version> = Vec::new();
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_dir() {
                continue;
            }
            let id = entry.file_name().to_string_lossy().to_string();
            let json_path = path.join(format!("{}.json", id));
            if !json_path.exists() {
                continue;
            }
            let raw = fs::read_to_string(&json_path).unwrap_or_default();
            let Ok(v) = serde_json::from_str::<Value>(&raw) else {
                continue;
            };
            let type_field = v
                .get("type")
                .and_then(|x| x.as_str())
                .unwrap_or("release")
                .to_string();
            let release_time = v
                .get("releaseTime")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string();
            let time = v
                .get("time")
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string();
            out.push(Version {
                id,
                type_field,
                url: String::new(),
                time,
                release_time,
            });
        }
    }
    out.sort_by(|a, b| b.release_time.cmp(&a.release_time));
    Ok(out)
}

// True only when the client jar, version json and asset index all exist locally.
#[tauri::command(rename_all = "snake_case")]
async fn is_version_installed(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: String,
) -> Result<bool, String> {
    let game_dir = state.game_dir.read().await.clone();
    let ver_dir = versions_dir(&game_dir).join(&version_id);
    let json_path = ver_dir.join(format!("{}.json", version_id));
    if !json_path.exists() {
        return Ok(false);
    }

    // Loader versions inherit from a base version and have no jar of their own.
    // Resolve inheritsFrom and verify the base jar instead.
    let (jar_path, asset_index_id) = if let Ok(raw) = fs::read_to_string(&json_path) {
        if let Ok(v) = serde_json::from_str::<Value>(&raw) {
            let inherits = v.get("inheritsFrom").and_then(|s| s.as_str());
            let jar = if inherits.is_some() {
                // base jar
                let base = inherits.unwrap();
                versions_dir(&game_dir)
                    .join(base)
                    .join(format!("{}.jar", base))
            } else {
                ver_dir.join(format!("{}.jar", version_id))
            };
            let idx = v
                .get("assetIndex")
                .and_then(|a| a.get("id"))
                .and_then(|i| i.as_str())
                .map(|s| s.to_string())
                .or_else(|| {
                    if let Some(base) = inherits {
                        fs::read_to_string(
                            versions_dir(&game_dir)
                                .join(base)
                                .join(format!("{}.json", base)),
                        )
                        .ok()
                        .and_then(|r| serde_json::from_str::<Value>(&r).ok())
                        .and_then(|v| {
                            v.get("assetIndex")
                                .and_then(|a| a.get("id"))
                                .and_then(|i| i.as_str())
                                .map(|s| s.to_string())
                        })
                    } else {
                        None
                    }
                });
            (jar, idx)
        } else {
            (ver_dir.join(format!("{}.jar", version_id)), None)
        }
    } else {
        (ver_dir.join(format!("{}.jar", version_id)), None)
    };

    if !jar_path.exists() {
        return Ok(false);
    }
    if let Some(index_id) = asset_index_id {
        let idx = assets_dir(&game_dir)
            .join("indexes")
            .join(format!("{}.json", index_id));
        if !idx.exists() {
            return Ok(false);
        }
    }
    Ok(true)
}

#[tauri::command(rename_all = "snake_case")]
async fn get_version_detail(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: String,
) -> Result<VersionDetail, String> {
    // Local-only: reading a version never contacts Mojang. Installation is the
    // only command that is allowed to download metadata.
    let game_dir = state.game_dir.read().await.clone();
    let path = versions_dir(&game_dir)
        .join(&version_id)
        .join(format!("{}.json", version_id));
    let raw = fs::read_to_string(&path)
        .map_err(|_| format!("Minecraft {} is not installed.", version_id))?;
    serde_json::from_str(&raw).map_err(|e| format!("Invalid version metadata: {}", e))
}

#[tauri::command(rename_all = "snake_case")]
async fn list_profiles(state: tauri::State<'_, Arc<AppState>>) -> Result<Vec<Profile>, String> {
    let dir = state.game_dir.read().await;
    let path = profiles_path(&dir);
    drop(dir);
    if !path.exists() {
        return Ok(Vec::new());
    }
    let text = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let profiles: Vec<Profile> =
        serde_json::from_str(&text).map_err(|e| format!("Could not parse accounts file: {}", e))?;
    Ok(profiles)
}

#[tauri::command(rename_all = "snake_case")]
async fn save_profiles(
    state: tauri::State<'_, Arc<AppState>>,
    profiles: Vec<Profile>,
) -> Result<(), String> {
    let dir = state.game_dir.read().await;
    let path = profiles_path(&dir);
    let json = serde_json::to_string_pretty(&profiles).map_err(|e| e.to_string())?;
    drop(dir);
    // Atomic write: temp file then rename.
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json).map_err(|e| e.to_string())?;
    fs::rename(&tmp, &path).map_err(|e| e.to_string())?;
    let mut p = state.profiles.write().await;
    *p = profiles;
    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
async fn create_offline_profile(
    state: tauri::State<'_, Arc<AppState>>,
    name: String,
    version: String,
) -> Result<Profile, String> {
    let id = Uuid::new_v4().to_string();
    // Offline UUID per Minecraft's scheme: UUID.nameUUIDFromBytes("OfflinePlayer:<name>")
    let offline_uuid =
        Uuid::new_v3(&Uuid::nil(), format!("OfflinePlayer:{}", name).as_bytes()).to_string();
    let profile = Profile {
        id,
        name: name.clone(),
        type_field: "offline".to_string(),
        access_token: None,
        username: Some(name.clone()),
        uuid: Some(offline_uuid),
        version,
        last_played: None,
        avatar: None,
        default: true,
    };
    let mut profiles = list_profiles(state.clone()).await.unwrap_or_default();
    // mark all non-default
    for p in profiles.iter_mut() {
        p.default = false;
    }
    profiles.push(profile.clone());
    save_profiles(state.clone(), profiles.clone()).await?;
    let mut p = state.profiles.write().await;
    *p = profiles;
    Ok(profile)
}

#[tauri::command(rename_all = "snake_case")]
async fn login_offline(
    state: tauri::State<'_, Arc<AppState>>,
    name: String,
) -> Result<Profile, String> {
    create_offline_profile(state, name, "latest-release".to_string()).await
}

#[tauri::command(rename_all = "snake_case")]
async fn launch_game(
    state: tauri::State<'_, Arc<AppState>>,
    request: LaunchRequest,
) -> Result<LaunchResult, String> {
    // Resolve game directory (owned String) and drop the read guard promptly.
    let game_dir: String = {
        let dir = state.game_dir.read().await;
        request
            .game_dir
            .clone()
            .unwrap_or_else(|| dir.to_string_lossy().to_string())
    };
    let game_dir_path = PathBuf::from(&game_dir);
    let version_dir = versions_dir(&game_dir_path).join(&request.version_id);
    let json_path = version_dir.join(format!("{}.json", request.version_id));

    if !json_path.exists() {
        return Err(format!(
            "Minecraft {} is not installed yet. Click INSTALL first.",
            request.version_id
        ));
    }

    // Read the version detail from disk, following inheritsFrom chains (mod loaders).
    let detail = resolve_version_detail(&game_dir_path, &request.version_id)
        .map_err(|e| format!("Invalid version metadata: {}", e))?;

    let client_jar = {
        let direct = version_dir.join(format!("{}.jar", request.version_id));
        if direct.exists() {
            direct
        } else if let Some(base) = &detail.inherits_from {
            let base_jar = versions_dir(&game_dir_path)
                .join(base)
                .join(format!("{}.jar", base));
            if base_jar.exists() { base_jar } else { direct }
        } else {
            direct
        }
    };
    if !client_jar.exists() {
        return Err(format!(
            "Minecraft {} is not installed yet. Click INSTALL first.",
            request.version_id
        ));
    }
    // Resolve the selected offline profile (falls back to "Player").
    let stored_profiles: Vec<Profile> = {
        let dir = state.game_dir.read().await;
        let path = profiles_path(&dir);
        drop(dir);
        fs::read_to_string(&path)
            .ok()
            .and_then(|t| serde_json::from_str(&t).ok())
            .unwrap_or_default()
    };
    let selected = stored_profiles
        .iter()
        .find(|p| p.id == request.profile_id || p.name == request.profile_id);
    let player_name = selected
        .map(|p| p.username.clone().unwrap_or_else(|| p.name.clone()))
        .unwrap_or_else(|| "Player".to_string());
    let player_uuid = selected
        .and_then(|p| p.uuid.clone())
        .unwrap_or_else(|| "00000000-0000-0000-0000-000000000000".to_string())
        .replace('-', "");

    let lib_dir = libraries_dir(&game_dir_path);
    let assets_root = assets_dir(&game_dir_path);
    let natives_dir = version_dir.join("natives");
    fs::create_dir_all(&natives_dir).map_err(|e| e.to_string())?;

    // Build the classpath from the client jar and every applicable library.
    // Native jars stay on the classpath so LWJGL and Netty can extract their
    // own shared libraries, and they are also pre-extracted into the folders
    // named by the version's JVM arguments.
    let mut classpath_entries: Vec<String> = Vec::new();
    let mut native_jars: Vec<(PathBuf, &'static str)> = Vec::new();
    let mut missing_files: Vec<String> = Vec::new();
    for lib in &detail.libraries {
        if !library_applies(lib) {
            continue;
        }

        if let Some(artifact) = lib.downloads.as_ref().and_then(|d| d.artifact.as_ref()) {
            let path = lib_dir.join(&artifact.path);
            if path.exists() {
                classpath_entries.push(path.to_string_lossy().to_string());
                if maven_classifier(lib).is_some() {
                    native_jars.push((path, native_category(lib)));
                }
            } else {
                missing_files.push(artifact.path.clone());
            }
        }

        if let Some(native_download) = old_native_classifier(lib) {
            let path = lib_dir.join(&native_download.path);
            if path.exists() {
                classpath_entries.push(path.to_string_lossy().to_string());
                // Older metadata expects every native at the root of
                // `${natives_directory}`.
                native_jars.push((path, ""));
            } else {
                missing_files.push(native_download.path.clone());
            }
        }
    }

    // Mojang puts the client jar last on the classpath.
    classpath_entries.push(client_jar.to_string_lossy().to_string());

    if !missing_files.is_empty() {
        return Err(format!(
            "Minecraft {} is missing {} required file(s): {}. The installation is incomplete; open Installations and reinstall it.",
            request.version_id,
            missing_files.len(),
            missing_files.join(", ")
        ));
    }

    let native_subdirs = jvm_uses_native_subdirs(&detail);
    // Skip extraction if the natives folder is already populated, so a
    // second launch can't fail by overwriting a loaded DLL on Windows.
    let natives_present = natives_dir
        .read_dir()
        .map(|mut entries| entries.next().is_some())
        .unwrap_or(false);
    if !natives_present {
        for (jar, category) in &native_jars {
            let destination = if native_subdirs && !category.is_empty() {
                natives_dir.join(category)
            } else {
                natives_dir.clone()
            };
            extract_natives(jar, &destination)?;
        }
    }

    let separator = if cfg!(target_os = "windows") {
        ";"
    } else {
        ":"
    };
    let classpath = classpath_entries.join(separator);
    let width = request.width.unwrap_or(854);
    let height = request.height.unwrap_or(480);
    let max_memory = request.max_memory.unwrap_or(2048).max(512);

    // Token map used by modern (1.13+) argument arrays.
    let mut vars: HashMap<&str, String> = HashMap::new();
    vars.insert("auth_player_name", player_name);
    vars.insert("version_name", request.version_id.clone());
    vars.insert("game_directory", game_dir.clone());
    vars.insert("assets_root", assets_root.to_string_lossy().to_string());
    vars.insert(
        "assets_index_name",
        detail.assets.clone().unwrap_or_default(),
    );
    vars.insert("auth_uuid", player_uuid);
    vars.insert("auth_access_token", "0".to_string());
    vars.insert("clientid", "0".to_string());
    vars.insert("auth_xuid", "0".to_string());
    vars.insert("user_type", "legacy".to_string());
    vars.insert("version_type", detail.type_field.clone());
    vars.insert("user_properties", "{}".to_string());
    vars.insert("game_assets", assets_root.to_string_lossy().to_string());
    vars.insert("resolution_width", width.to_string());
    vars.insert("resolution_height", height.to_string());
    vars.insert(
        "natives_directory",
        natives_dir.to_string_lossy().to_string(),
    );
    vars.insert("launcher_name", "flint-launcher".to_string());
    vars.insert("launcher_version", env!("CARGO_PKG_VERSION").to_string());
    vars.insert("classpath", classpath.clone());
    vars.insert("classpath_separator", separator.to_string());
    vars.insert("library_directory", lib_dir.to_string_lossy().to_string());

    let mut args: Vec<String> = Vec::new();
    let mut game_args: Vec<String> = Vec::new();
    let mut has_classpath = false;

    if let Some(arguments) = &detail.arguments {
        let mut jvm_values: Vec<String> = Vec::new();
        collect_arg_values(&arguments.jvm, &mut jvm_values);
        collect_arg_values(&arguments.default_user_jvm, &mut jvm_values);
        for raw_arg in jvm_values {
            let value = substitute_tokens(&raw_arg, &vars);
            if value == "-cp" || value == "-classpath" {
                has_classpath = true;
            }
            if value.starts_with("-Xmx") || value.starts_with("-Xms") {
                continue;
            }
            args.push(value);
        }

        let mut game_values: Vec<String> = Vec::new();
        collect_arg_values(&arguments.game, &mut game_values);
        for raw_arg in game_values {
            game_args.push(substitute_tokens(&raw_arg, &vars));
        }
    } else if let Some(legacy_args) = &detail.minecraft_arguments {
        for token in legacy_args.split_whitespace() {
            game_args.push(substitute_tokens(token, &vars));
        }
    }

    // Ensure a classpath and native path are present even for old manifests.
    if !has_classpath {
        args.push("-cp".to_string());
        args.push(classpath);
    }
    if !args.iter().any(|a| a.starts_with("-Djava.library.path")) {
        args.push(format!(
            "-Djava.library.path={}",
            natives_dir.to_string_lossy()
        ));
    }
    // Log4j configuration (security + correct log format/location).
    if let Some(logging) = &detail.logging {
        if let Some(client) = &logging.client {
            if let Some(arg) = &client.argument {
                if let Some(file) = &client.file {
                    let log_path = assets_dir(&game_dir_path)
                        .join("log_configs")
                        .join(&file.id);
                    args.push(arg.replace("${path}", &log_path.to_string_lossy()));
                }
            }
        }
    }

    args.insert(0, format!("-Xmx{}M", max_memory));
    args.push(detail.main_class.clone());
    args.extend(game_args);

    // Enforce the runtime the game was built for even if the frontend check
    // was skipped. Old manifests have no `javaVersion` block and use Java 8.
    let required_java = detail
        .java_version
        .as_ref()
        .and_then(|version| version.major_version)
        .unwrap_or(8);
    match detect_java_major() {
        Some(detected) if detected < required_java => {
            return Err(format!(
                "Minecraft {} needs Java {} or newer, but Java {} was found on your PATH. Install Java {} and try again.",
                request.version_id, required_java, detected, required_java
            ));
        }
        None => {
            return Err(format!(
                "Minecraft {} needs Java {} or newer, but `java` was not found on your PATH. Install Java {} and try again.",
                request.version_id, required_java, required_java
            ));
        }
        _ => {}
    }

    // Actually start the game (previous version only printed the command).
    let log_dir = game_dir_path.join("logs");
    let _ = fs::create_dir_all(&log_dir);
    let log_file = log_dir.join(format!("flint-{}.log", request.version_id));
    let stdout_file = fs::File::create(&log_file).ok();
    let stderr_file = stdout_file.as_ref().map(|f| f.try_clone().ok()).flatten();

    let mut command = Command::new("java");
    command.args(&args).current_dir(&game_dir_path);
    if let Some(f) = stdout_file {
        command.stdout(f);
    }
    if let Some(f) = stderr_file {
        command.stderr(f);
    }
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    let child = command.spawn().map_err(|e| {
        format!(
            "Could not start Java ({}). Install Java {} or newer and make sure `java` is on your PATH.",
            e, required_java
        )
    })?;

    Ok(LaunchResult {
        success: true,
        message: format!(
            "Minecraft {} is launching (pid {})",
            request.version_id,
            child.id()
        ),
        command: Some(format!("java {}", args.join(" "))),
    })
}

fn java_major_version(output: &str) -> Option<u32> {
    for line in output.lines() {
        let Some(version_start) = line.find('"') else {
            continue;
        };
        let rest = &line[version_start + 1..];
        let Some(version_end) = rest.find('"') else {
            continue;
        };
        let version = &rest[..version_end];
        let mut parts = version.split(|c: char| !c.is_ascii_digit());
        let Some(first) = parts.next().and_then(|p| p.parse::<u32>().ok()) else {
            continue;
        };
        let major = if first == 1 {
            parts.next().and_then(|p| p.parse::<u32>().ok())
        } else {
            Some(first)
        };
        if let Some(major) = major {
            return Some(major);
        }
    }
    None
}

fn detect_java_major() -> Option<u32> {
    let output = Command::new("java").arg("-version").output().ok()?;
    let text = format!(
        "{}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    java_major_version(&text)
}

/// Each version declares the Java runtime it needs. 26.3, for example, uses
/// class file version 69 and requires Java 25; a successful `java -version`
/// for Java 21 is not enough. Older manifests without a `javaVersion` block
/// are assumed to use Java 8.
fn required_java_major(game_dir: &Path, version_id: &str) -> u32 {
    let detail = resolve_version_detail(game_dir, version_id).ok();
    detail
        .and_then(|d| d.java_version.and_then(|v| v.major_version))
        .unwrap_or_else(|| {
            // Fall back to reading the raw file for a missing base.
            let json_path = versions_dir(game_dir)
                .join(version_id)
                .join(format!("{}.json", version_id));
            fs::read_to_string(json_path)
                .ok()
                .and_then(|raw| serde_json::from_str::<VersionDetail>(&raw).ok())
                .and_then(|d| d.java_version.and_then(|v| v.major_version))
                .unwrap_or(8)
        })
}

/// Load a version's metadata, following and merging `inheritsFrom` chains.
fn load_version_detail(game_dir: &Path, version_id: &str) -> Result<VersionDetail, String> {
    let json_path = versions_dir(game_dir)
        .join(version_id)
        .join(format!("{}.json", version_id));
    let raw = fs::read_to_string(&json_path)
        .map_err(|e| format!("Could not read version metadata for {}: {}", version_id, e))?;
    serde_json::from_str::<VersionDetail>(&raw)
        .map_err(|e| format!("Invalid version metadata for {}: {}", version_id, e))
}

fn resolve_version_detail(game_dir: &Path, version_id: &str) -> Result<VersionDetail, String> {
    resolve_version_detail_inner(game_dir, version_id, &mut HashSet::new())
}

fn resolve_version_detail_inner(
    game_dir: &Path,
    version_id: &str,
    visited: &mut HashSet<String>,
) -> Result<VersionDetail, String> {
    if !visited.insert(version_id.to_string()) {
        return Err(format!(
            "Version inheritance cycle detected at {}",
            version_id
        ));
    }
    let mut detail = load_version_detail(game_dir, version_id)?;
    let Some(base_id) = detail.inherits_from.clone() else {
        visited.remove(version_id);
        // Fill defaults for optional fields.
        if detail.asset_index.is_none() {
            // No base to inherit from; leave as-is (may fail later).
        }
        if detail.assets.is_none() {
            detail.assets = Some(
                detail
                    .asset_index
                    .as_ref()
                    .map(|a| a.id.clone())
                    .unwrap_or_default(),
            );
        }
        return Ok(detail);
    };

    let base = resolve_version_detail_inner(game_dir, &base_id, visited)?;
    visited.remove(version_id);

    // Merge: base provides defaults, the child overrides.
    if detail.main_class.is_empty() {
        detail.main_class = base.main_class.clone();
    }
    if detail.asset_index.is_none() {
        detail.asset_index = base.asset_index.clone();
    }
    if detail.assets.is_none() {
        detail.assets = base.assets.clone();
    }
    if detail.downloads.is_none() {
        detail.downloads = base.downloads.clone();
    }
    // Merge arguments instead of replacing: base provides the game's launch
    // arguments and the loader appends its own JVM/game arguments.
    let mut merged = base.arguments.clone().unwrap_or_default();
    if let Some(child) = &detail.arguments {
        merged.jvm.extend(child.jvm.clone());
        merged.game.extend(child.game.clone());
    }
    if detail.arguments.is_some() || base.arguments.is_some() {
        detail.arguments = Some(merged);
    }
    if detail.minecraft_arguments.is_none() {
        detail.minecraft_arguments = base.minecraft_arguments.clone();
    }
    if detail.game_arguments.is_none() {
        detail.game_arguments = base.game_arguments.clone();
    }
    if detail.java_version.is_none() {
        detail.java_version = base.java_version.clone();
    }
    // Libraries: base first, then child's. Deduplicate by Maven name so a
    // shared dependency (e.g. ASM) isn't loaded twice.
    let mut libs = base.libraries.clone();
    for lib in detail.libraries.clone() {
        if !libs.iter().any(|existing| existing.name == lib.name) {
            libs.push(lib);
        }
    }
    detail.libraries = libs;

    Ok(detail)
}

#[derive(Debug, Serialize)]
pub struct JavaStatus {
    pub installed: bool,
    pub detected_major: Option<u32>,
    pub required_major: u32,
}

#[tauri::command(rename_all = "snake_case")]
async fn check_java_installed(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: Option<String>,
) -> Result<JavaStatus, String> {
    let required = match version_id {
        Some(id) => {
            let game_dir = state.game_dir.read().await.clone();
            required_java_major(&game_dir, &id)
        }
        None => DEFAULT_JAVA_MAJOR,
    };
    let detected = detect_java_major();
    Ok(JavaStatus {
        installed: detected.is_some_and(|major| major >= required),
        detected_major: detected,
        required_major: required,
    })
}

// -----------------------------------------------------------------------------
// Library resolution helpers
// -----------------------------------------------------------------------------

fn current_os_name() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        "windows"
    }
    #[cfg(target_os = "macos")]
    {
        "osx"
    }
    #[cfg(any(target_os = "linux", target_os = "freebsd", target_os = "openbsd"))]
    {
        "linux"
    }
}

fn current_arch() -> &'static str {
    match std::env::consts::ARCH {
        "x86_64" => "x86_64",
        "x86" => "x86",
        "aarch64" => "arm64",
        "arm" => "arm32",
        _ => "x86_64",
    }
}

fn rule_os_matches_for(os: &LibraryRuleOs, os_name: &str, arch: &str) -> bool {
    let name_ok = os.name.as_deref().map_or(true, |name| name == os_name);
    let arch_ok = os.arch.as_deref().map_or(true, |value| value == arch);
    name_ok && arch_ok
}

fn should_apply_library_for(lib: &Library, os_name: &str, arch: &str) -> bool {
    let Some(rules) = &lib.rules else {
        return true;
    };
    // If the list only contains "disallow" rules, the default is allowed.
    let has_allow = rules.iter().any(|r| r.action == "allow");
    let mut allow = !has_allow;
    for rule in rules {
        let os_match = rule
            .os
            .as_ref()
            .map_or(true, |os| rule_os_matches_for(os, os_name, arch));
        if os_match {
            match rule.action.as_str() {
                "allow" => allow = true,
                "disallow" => allow = false,
                _ => {}
            }
        }
    }
    allow
}

/// Returns true when a library should be installed and launched on this
/// machine. OS rules decide the platform; classifier suffixes decide the CPU.
/// Netty, for example, publishes both `linux-x86_64` and `linux-aarch_64`
/// artifacts with only an OS rule, so the Maven classifier has to be checked
/// separately.
fn library_applies(lib: &Library) -> bool {
    library_applies_for(lib, current_os_name(), current_arch())
}

fn library_applies_for(lib: &Library, os_name: &str, arch: &str) -> bool {
    if !should_apply_library_for(lib, os_name, arch) {
        return false;
    }
    match maven_classifier(lib) {
        Some(classifier) if classifier.starts_with("natives-") => {
            native_classifier_allowed_for(classifier, os_name, arch)
        }
        Some(classifier) => classifier_arch_allowed_for(classifier, os_name, arch),
        None => true,
    }
}

/// The fourth Maven coordinate part is the classifier, if one is present.
/// The names look like `group:artifact:version[:classifier]`.
fn maven_classifier(lib: &Library) -> Option<&str> {
    let mut parts = lib.name.split(':');
    let _group = parts.next()?;
    let _artifact = parts.next()?;
    let _version = parts.next()?;
    parts.next().filter(|classifier| !classifier.is_empty())
}

/// Relative path of a library jar inside `libraries/`, derived from its
/// Maven coordinates. Used when the metadata omits a `downloads` block.
fn maven_path(lib: &Library) -> Option<String> {
    let mut parts = lib.name.split(':');
    let group = parts.next()?;
    let artifact = parts.next()?;
    let version = parts.next()?;
    let classifier = parts.next().filter(|c| !c.is_empty());
    let mut file = format!("{}-{}", artifact, version);
    if let Some(c) = classifier {
        file.push_str(&format!("-{}", c));
    }
    file.push_str(".jar");
    Some(format!(
        "{}/{}/{}/{}",
        group.replace('.', "/"),
        artifact,
        version,
        file
    ))
}

/// Modern version metadata (1.19+) lists native libraries as ordinary
/// artifacts whose Maven classifier is `natives-*`, for example
/// `org.lwjgl:lwjgl:3.4.3:natives-linux`.
fn native_classifier_allowed_for(classifier: &str, os_name: &str, arch: &str) -> bool {
    match os_name {
        "linux" => {
            if arch == "arm64" {
                classifier == "natives-linux-arm64"
            } else {
                classifier == "natives-linux"
            }
        }
        "windows" => {
            if arch == "arm64" {
                classifier == "natives-windows-arm64"
            } else {
                classifier == "natives-windows"
            }
        }
        "osx" => {
            if arch == "arm64" {
                classifier == "natives-macos-arm64"
            } else {
                classifier == "natives-macos"
            }
        }
        _ => false,
    }
}

/// Netty publishes native transports with classifiers such as
/// `linux-x86_64`, `linux-aarch_64`, `osx-x86_64` and `osx-aarch_64`.
/// Mojang metadata does not attach architecture rules to them, so pick the
/// one that matches the running process.
fn classifier_arch_allowed_for(classifier: &str, os_name: &str, arch: &str) -> bool {
    let classifier = classifier.to_ascii_lowercase();
    let os_in_classifier = if classifier.starts_with("linux") {
        "linux"
    } else if classifier.starts_with("osx") || classifier.starts_with("macos") {
        "osx"
    } else if classifier.starts_with("windows") || classifier.starts_with("win") {
        "windows"
    } else {
        return true;
    };

    let arch_in_classifier = if classifier.contains("x86_64") || classifier.contains("amd64") {
        "x86_64"
    } else if classifier.contains("aarch_64")
        || classifier.contains("aarch64")
        || classifier.contains("arm64")
    {
        "arm64"
    } else if classifier.ends_with("-x86") || classifier.ends_with("_x86") {
        "x86"
    } else {
        return true;
    };

    os_in_classifier == os_name && arch_in_classifier == arch
}

/// Native libraries are unpacked into separate folders because the JVM
/// arguments in modern versions point at `${natives_directory}/java`,
/// `/jna`, `/lwjgl` and `/netty` rather than the natives root.
fn native_category(lib: &Library) -> &'static str {
    let group = lib.name.split(':').next().unwrap_or_default();
    if group.starts_with("org.lwjgl") {
        "lwjgl"
    } else if group.starts_with("io.netty") {
        "netty"
    } else if group.starts_with("net.java.dev.jna") {
        "jna"
    } else {
        "java"
    }
}

/// Older metadata stores native classifiers in a `natives` map instead of
/// naming them as Maven classifiers.
fn old_native_classifier(lib: &Library) -> Option<&LibraryDownload> {
    let key = platform_native_key();
    let native_name = lib.natives.as_ref()?.get(&key)?;
    lib.downloads
        .as_ref()?
        .classifiers
        .as_ref()?
        .get(native_name)
}

fn extract_natives(jar: &Path, dest: &Path) -> Result<(), String> {
    let file = fs::File::open(jar)
        .map_err(|e| format!("Could not open native library {}: {}", jar.display(), e))?;
    let mut archive = zip::ZipArchive::new(file)
        .map_err(|e| format!("Could not read native library {}: {}", jar.display(), e))?;

    for index in 0..archive.len() {
        let mut entry = archive
            .by_index(index)
            .map_err(|e| format!("Could not read native library {}: {}", jar.display(), e))?;
        if entry.is_dir() {
            continue;
        }
        let Some(relative) = entry.enclosed_name() else {
            continue;
        };
        let relative = relative.to_path_buf();
        if relative
            .components()
            .next()
            .is_some_and(|part| part.as_os_str() == "META-INF")
        {
            continue;
        }

        let output = dest.join(relative);
        if let Some(parent) = output.parent() {
            fs::create_dir_all(parent).map_err(|e| e.to_string())?;
        }
        let mut output_file = fs::File::create(&output)
            .map_err(|e| format!("Could not extract {}: {}", output.display(), e))?;
        std::io::copy(&mut entry, &mut output_file)
            .map_err(|e| format!("Could not extract {}: {}", output.display(), e))?;
    }
    Ok(())
}

fn sha1_hex(bytes: &[u8]) -> String {
    use sha1::{Digest, Sha1};
    let digest = Sha1::digest(bytes);
    let mut out = String::with_capacity(40);
    for byte in digest {
        out.push_str(&format!("{:02x}", byte));
    }
    out
}

fn json_rule_matches(rule: &Value) -> bool {
    if let Some(os) = rule.get("os") {
        if let Some(name) = os.get("name").and_then(|v| v.as_str()) {
            if name != current_os_name() {
                return false;
            }
        }
        if let Some(arch) = os.get("arch").and_then(|v| v.as_str()) {
            if arch != current_arch() {
                return false;
            }
        }
    }
    // We never enable experimental features (demo mode, quick play, ...).
    if let Some(features) = rule.get("features").and_then(|v| v.as_object()) {
        for (_key, value) in features {
            if value.as_bool().unwrap_or(false) {
                return false;
            }
        }
    }
    true
}

fn collect_arg_values(args: &[Value], out: &mut Vec<String>) {
    for arg in args {
        match arg {
            Value::String(s) => out.push(s.clone()),
            Value::Object(obj) => {
                let allowed = match obj.get("rules").and_then(|r| r.as_array()) {
                    None => true,
                    Some(rules) => {
                        let mut allow = false;
                        for rule in rules {
                            if !json_rule_matches(rule) {
                                continue;
                            }
                            match rule.get("action").and_then(|v| v.as_str()) {
                                Some("disallow") => allow = false,
                                _ => allow = true,
                            }
                        }
                        allow
                    }
                };
                if !allowed {
                    continue;
                }
                match obj.get("value") {
                    Some(Value::String(s)) => out.push(s.clone()),
                    Some(Value::Array(values)) => {
                        for v in values {
                            if let Some(s) = v.as_str() {
                                out.push(s.to_string());
                            }
                        }
                    }
                    _ => {}
                }
            }
            _ => {}
        }
    }
}

fn jvm_uses_native_subdirs(detail: &VersionDetail) -> bool {
    let Some(arguments) = &detail.arguments else {
        return false;
    };
    let mut values = Vec::new();
    collect_arg_values(&arguments.jvm, &mut values);
    values
        .iter()
        .any(|arg| arg.contains("${natives_directory}/"))
}

fn substitute_tokens(input: &str, vars: &HashMap<&str, String>) -> String {
    let mut out = input.to_string();
    for (key, value) in vars {
        out = out.replace(&format!("${{{}}}", key), value);
    }
    out
}

fn platform_native_key() -> String {
    #[cfg(target_os = "windows")]
    {
        "windows".to_string()
    }
    #[cfg(target_os = "macos")]
    {
        "osx".to_string()
    }
    #[cfg(any(target_os = "linux", target_os = "freebsd", target_os = "openbsd"))]
    {
        "linux".to_string()
    }
}

// -----------------------------------------------------------------------------
// Download + install a version (libraries, assets, client jar)
// -----------------------------------------------------------------------------

async fn download_file(
    client: &reqwest::Client,
    url: &str,
    dest: &Path,
    expected_size: Option<u64>,
    expected_sha1: Option<&str>,
    app: &tauri::AppHandle,
) -> Result<(), String> {
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    // Reuse a complete file from an earlier attempt. A zero-byte or
    // wrong-sized file is treated as a failed download and replaced.
    if let Ok(metadata) = fs::metadata(dest) {
        if metadata.is_file()
            && metadata.len() > 0
            && expected_size.is_none_or(|size| metadata.len() == size)
        {
            // Verify the hash of the cached file when we have one, so a
            // corrupted same-size file is not silently reused.
            if let Some(expected) = expected_sha1 {
                if let Ok(bytes) = fs::read(dest) {
                    let actual = sha1_hex(&bytes);
                    if actual.eq_ignore_ascii_case(expected) {
                        return Ok(());
                    }
                }
            } else {
                return Ok(());
            }
        }
    }

    // Write to a sibling temporary file and rename it into place, so an
    // interrupted download can never be mistaken for a finished file. Stream
    // the response instead of buffering it: a client jar should not have to
    // fit in memory, and a slow connection must not hit a short body timeout.
    let file_name = dest
        .file_name()
        .ok_or_else(|| format!("Invalid destination path: {}", dest.display()))?;
    let mut temp_name = file_name.to_os_string();
    temp_name.push(".part");
    let temp_path = dest.with_file_name(temp_name);

    let mut response = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Download failed for {}: {}", url, e))?
        .error_for_status()
        .map_err(|e| format!("Download failed for {}: {}", url, e))?;

    let mut output = fs::File::create(&temp_path).map_err(|e| e.to_string())?;
    let result = async {
        use sha1::{Digest, Sha1};

        let mut hasher = Sha1::new();
        let mut downloaded: u64 = 0;
        while let Some(chunk) = response
            .chunk()
            .await
            .map_err(|e| format!("Download failed for {}: {}", url, e))?
        {
            output
                .write_all(&chunk)
                .map_err(|e| format!("Could not write {}: {}", temp_path.display(), e))?;
            hasher.update(&chunk);
            downloaded += chunk.len() as u64;
            let total = expected_size.unwrap_or(downloaded).max(1);
            emit_install(
                &app,
                "download",
                format!("Downloading {}", url),
                downloaded,
                total,
            );
            if expected_size.is_some_and(|size| downloaded > size) {
                return Err(format!(
                    "Downloaded file is larger than expected (limit {} bytes).",
                    expected_size.unwrap_or_default()
                ));
            }
        }
        output.flush().map_err(|e| e.to_string())?;
        drop(output);

        if let Some(size) = expected_size {
            if downloaded != size {
                return Err(format!(
                    "Downloaded file has the wrong size (expected {} bytes, got {}).",
                    size, downloaded
                ));
            }
        }
        if let Some(expected) = expected_sha1 {
            let actual: String = hasher
                .finalize()
                .iter()
                .map(|byte| format!("{:02x}", byte))
                .collect();
            if !actual.eq_ignore_ascii_case(expected) {
                return Err(format!(
                    "Downloaded file failed its integrity check (expected SHA-1 {}, got {}).",
                    expected, actual
                ));
            }
        }

        if dest.exists() {
            fs::remove_file(dest).map_err(|e| e.to_string())?;
        }
        fs::rename(&temp_path, dest).map_err(|e| e.to_string())?;
        Ok(())
    }
    .await;

    if result.is_err() {
        let _ = fs::remove_file(&temp_path);
    }
    result
}

fn emit_install(app: &tauri::AppHandle, stage: &str, message: String, current: u64, total: u64) {
    let percent = if total == 0 {
        0
    } else {
        ((current.saturating_mul(100)) / total).min(100) as u8
    };
    let _ = app.emit(
        "install-progress",
        InstallProgress {
            stage: stage.to_string(),
            message,
            current,
            total,
            percent,
        },
    );
}

#[tauri::command(rename_all = "snake_case")]
async fn install_version(
    state: tauri::State<'_, Arc<AppState>>,
    app: tauri::AppHandle,
    version_id: String,
) -> Result<String, String> {
    let game_dir = state.game_dir.read().await.clone();
    let http = state.http.clone();

    if version_id.contains("..") || version_id.contains('/') || version_id.contains('\\') {
        return Err("Invalid version id.".to_string());
    }

    // An install that already succeeded is not a redownload: reuse what is
    // already on disk (version JSON, client jar, asset index).
    if is_version_installed(state, version_id.clone()).await? {
        emit_install(
            &app,
            "done",
            "Version already installed.".to_string(),
            100,
            100,
        );
        return Ok(format!("Minecraft {} is already installed.", version_id));
    }

    emit_install(
        &app,
        "preparing",
        "Contacting Mojang services…".to_string(),
        0,
        1,
    );

    // 1. Fetch and validate the raw version JSON before writing anything.
    let manifest_text = http
        .get(VERSION_MANIFEST_URL)
        .send()
        .await
        .map_err(|e| format!("Could not reach Mojang's version service: {}", e))?
        .error_for_status()
        .map_err(|e| format!("Mojang's version service returned an error: {}", e))?
        .text()
        .await
        .map_err(|e| format!("Could not read Mojang's version list: {}", e))?;
    let manifest: VersionManifest = serde_json::from_str(&manifest_text)
        .map_err(|e| format!("Mojang's version list could not be parsed: {}", e))?;
    let entry = manifest
        .versions
        .iter()
        .find(|v| v.id == version_id)
        .ok_or_else(|| {
            format!(
                "Minecraft {} was not found in Mojang's version list.",
                version_id
            )
        })?;

    let ver_dir = versions_dir(&game_dir).join(&version_id);
    fs::create_dir_all(&ver_dir).map_err(|e| e.to_string())?;

    emit_install(
        &app,
        "metadata",
        "Downloading version metadata…".to_string(),
        0,
        1,
    );
    let raw_json = http
        .get(&entry.url)
        .send()
        .await
        .map_err(|e| format!("Could not download version metadata: {}", e))?
        .error_for_status()
        .map_err(|e| format!("Mojang's metadata server returned an error: {}", e))?
        .text()
        .await
        .map_err(|e| format!("Could not read version metadata: {}", e))?;

    let detail: VersionDetail = serde_json::from_str(&raw_json)
        .map_err(|e| format!("Mojang's version metadata could not be parsed: {}", e))?;

    let downloads = detail.downloads.clone().unwrap_or_default();
    let client = downloads
        .client
        .as_ref()
        .ok_or_else(|| "This version does not include a game client download.".to_string())?;

    // 2. Asset index first, so we know how many files the install needs.
    let assets = assets_dir(&game_dir);
    let idx_dir = assets.join("indexes");
    fs::create_dir_all(&idx_dir).map_err(|e| e.to_string())?;
    let asset_index = detail
        .asset_index
        .as_ref()
        .ok_or_else(|| "This version does not include an asset index.".to_string())?;
    let idx_path = idx_dir.join(format!("{}.json", asset_index.id));
    emit_install(&app, "assets", "Downloading asset index…".to_string(), 0, 1);
    download_file(
        &http,
        &asset_index.url,
        &idx_path,
        Some(asset_index.size),
        Some(&asset_index.sha1),
        &app,
    )
    .await?;

    // Download Log4j config if present (security + correct log format).
    if let Some(logging) = &detail.logging {
        if let Some(client) = &logging.client {
            if let Some(file) = &client.file {
                let log_dir = assets_dir(&game_dir).join("log_configs");
                fs::create_dir_all(&log_dir).map_err(|e| e.to_string())?;
                let log_path = log_dir.join(&file.id);
                if !log_path.exists() {
                    let _ = download_file(
                        &http,
                        &file.url,
                        &log_path,
                        Some(file.size),
                        Some(&file.sha1),
                        &app,
                    )
                    .await;
                }
            }
        }
    }

    let idx_text = fs::read_to_string(&idx_path)
        .map_err(|e| format!("Could not read the asset index: {}", e))?;
    let idx_json: Value = serde_json::from_str(&idx_text)
        .map_err(|e| format!("The asset index could not be parsed: {}", e))?;
    let objects = idx_json
        .get("objects")
        .and_then(|value| value.as_object())
        .ok_or_else(|| "The asset index does not contain an object list.".to_string())?;

    // Asset hashes repeat when two names point at the same file, so download
    // each object only once.
    let mut asset_objects: Vec<(String, String, u64)> = Vec::new(); // (hash, prefix, size)
    let mut seen_assets = HashSet::new();
    for (_name, object) in objects {
        let Some(hash) = object.get("hash").and_then(|value| value.as_str()) else {
            continue;
        };
        if !seen_assets.insert(hash.to_string()) {
            continue;
        }
        let prefix = hash.get(..2).unwrap_or(hash).to_string();
        let size = object
            .get("size")
            .and_then(|value| value.as_u64())
            .unwrap_or(0);
        asset_objects.push((hash.to_string(), prefix, size));
    }

    // 3. Compute total work: client + libraries/natives + asset index + assets.
    let libraries: Vec<&Library> = detail
        .libraries
        .iter()
        .filter(|lib| library_applies(lib))
        .collect();
    let mut total: u64 = 2; // client jar + asset index
    for lib in &libraries {
        if lib
            .downloads
            .as_ref()
            .and_then(|downloads| downloads.artifact.as_ref())
            .is_some()
        {
            total += 1;
        }
        if old_native_classifier(lib).is_some() {
            total += 1;
        }
    }
    total += asset_objects.len() as u64;
    let mut done: u64 = 1; // the asset index is already downloaded

    // 4. Client JAR
    emit_install(
        &app,
        "client",
        "Downloading Minecraft client…".to_string(),
        done,
        total,
    );
    let jar = ver_dir.join(format!("{}.jar", version_id));
    download_file(
        &http,
        &client.url,
        &jar,
        Some(client.size),
        Some(&client.sha1),
        &app,
    )
    .await?;
    done += 1;

    // 5. Libraries, including native libraries for this OS and CPU.
    let lib_dir = libraries_dir(&game_dir);
    let natives_dir = ver_dir.join("natives");
    fs::create_dir_all(&natives_dir).map_err(|e| e.to_string())?;
    let native_subdirs = jvm_uses_native_subdirs(&detail);

    for (index, lib) in libraries.iter().enumerate() {
        if let Some(artifact) = lib
            .downloads
            .as_ref()
            .and_then(|downloads| downloads.artifact.as_ref())
        {
            let destination = lib_dir.join(&artifact.path);
            download_file(
                &http,
                &artifact.url,
                &destination,
                Some(artifact.size),
                Some(&artifact.sha1),
                &app,
            )
            .await?;
            if maven_classifier(lib).is_some() {
                let extract_to = if native_subdirs {
                    natives_dir.join(native_category(lib))
                } else {
                    natives_dir.clone()
                };
                extract_natives(&destination, &extract_to)?;
            }
            done += 1;
        }

        // Older metadata stores natives in a separate classifier map. Those
        // versions expect the files at the root of the natives folder.
        if let Some(native_download) = old_native_classifier(lib) {
            let destination = lib_dir.join(&native_download.path);
            download_file(
                &http,
                &native_download.url,
                &destination,
                Some(native_download.size),
                Some(&native_download.sha1),
                &app,
            )
            .await?;
            extract_natives(&destination, &natives_dir)?;
            done += 1;
        }

        if index % 4 == 0 || index + 1 == libraries.len() {
            emit_install(
                &app,
                "libraries",
                format!("Downloading libraries ({}/{})", index + 1, libraries.len()),
                done,
                total,
            );
        }
    }

    // 6. Download individual assets. A single missing sound or language file
    // Asset files are best-effort: one missing sound file shouldn't kill the
    // install, but a large number of failures means the install is broken.
    let obj_root = assets.join("objects");
    let mut asset_failures = 0u64;
    for (index, (hash, prefix, size)) in asset_objects.iter().enumerate() {
        let destination = obj_root.join(prefix).join(hash);
        if !destination.exists() {
            let url = format!(
                "https://resources.download.minecraft.net/{}/{}",
                prefix, hash
            );
            if download_file(&http, &url, &destination, Some(*size), Some(hash), &app)
                .await
                .is_err()
            {
                asset_failures += 1;
            }
        }
        done += 1;
        if index % 25 == 0 || index + 1 == asset_objects.len() {
            emit_install(
                &app,
                "assets",
                format!("Downloading assets ({}/{})", index + 1, asset_objects.len()),
                done,
                total,
            );
        }
    }

    if asset_failures > 25 {
        return Err(format!(
            "Installation stopped: {} asset files could not be downloaded.",
            asset_failures
        ));
    }

    // Write the version JSON last, so a partial download never looks installed.
    fs::write(ver_dir.join(format!("{}.json", version_id)), &raw_json)
        .map_err(|e| e.to_string())?;

    emit_install(
        &app,
        "done",
        format!("Minecraft {} is ready", version_id),
        total,
        total,
    );
    Ok(format!("Installed Minecraft {}", version_id))
}

// Restart the whole app (used after applying an update).
#[tauri::command(rename_all = "snake_case")]
fn restart_app(app: tauri::AppHandle) {
    app.restart();
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Arc::new(AppState::new().unwrap_or_else(|_| {
            // Fall back to a temp directory so the app still launches.
            AppState {
                versions: RwLock::new(Vec::new()),
                profiles: RwLock::new(Vec::new()),
                game_dir: RwLock::new(std::env::temp_dir().join("flintlauncher")),
                http: reqwest::Client::new(),
            }
        })))
        .invoke_handler(tauri::generate_handler![
            get_game_dir,
            set_game_dir,
            fetch_versions,
            fetch_fabric_versions,
            fetch_quilt_versions,
            fetch_forge_versions,
            fetch_neoforge_versions,
            list_versions,
            is_version_installed,
            get_version_detail,
            list_profiles,
            save_profiles,
            create_offline_profile,
            login_offline,
            launch_game,
            check_java_installed,
            install_version,
            install_loader_version,
            restart_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::{
        VersionDetail, classifier_arch_allowed_for, java_major_version, library_applies_for,
        native_category, native_classifier_allowed_for,
    };

    #[test]
    fn parses_version_metadata_without_client_download_paths() {
        // Mojang's top-level client/server downloads only have url, size and
        // sha1. A required `path` here used to reject every modern version.
        let raw = r#"{
            "id": "26.3",
            "type": "release",
            "mainClass": "net.minecraft.client.main.Main",
            "libraries": [],
            "assetIndex": {
                "id": "26",
                "sha1": "0123456789abcdef0123456789abcdef01234567",
                "size": 123,
                "totalSize": 456,
                "url": "https://example.invalid/assets.json"
            },
            "assets": "26",
            "downloads": {
                "client": {
                    "sha1": "abcdef0123456789abcdef0123456789abcdef01",
                    "size": 123456,
                    "url": "https://example.invalid/client.jar"
                },
                "server": {
                    "sha1": "fedcba9876543210fedcba9876543210fedcba98",
                    "size": 654321,
                    "url": "https://example.invalid/server.jar"
                }
            }
        }"#;

        let detail: VersionDetail =
            serde_json::from_str(raw).expect("modern version metadata should parse");
        let downloads = detail.downloads.clone().unwrap_or_default();
        let client = downloads.client.expect("client download");
        assert_eq!(client.size, 123456);
        assert!(client.url.ends_with("client.jar"));
        assert!(downloads.server.is_some());
    }

    #[test]
    fn parses_real_26_3_metadata() {
        let raw = include_str!("../tests/fixtures/26.3.json");
        let detail: VersionDetail =
            serde_json::from_str(raw).expect("real Mojang metadata should parse");
        assert_eq!(detail.id, "26.3");
        assert!(
            detail
                .downloads
                .clone()
                .unwrap_or_default()
                .client
                .is_some()
        );
        assert!(detail.libraries.len() > 100);
    }

    #[test]
    fn selects_native_classifiers_for_the_host_platform() {
        assert!(native_classifier_allowed_for(
            "natives-linux",
            "linux",
            "x86_64"
        ));
        assert!(native_classifier_allowed_for(
            "natives-linux-arm64",
            "linux",
            "arm64"
        ));
        assert!(!native_classifier_allowed_for(
            "natives-linux-arm64",
            "linux",
            "x86_64"
        ));
        assert!(!native_classifier_allowed_for(
            "natives-windows",
            "linux",
            "x86_64"
        ));

        assert!(native_classifier_allowed_for(
            "natives-macos",
            "osx",
            "x86_64"
        ));
        assert!(!native_classifier_allowed_for(
            "natives-macos",
            "osx",
            "arm64"
        ));
        assert!(native_classifier_allowed_for(
            "natives-macos-arm64",
            "osx",
            "arm64"
        ));

        assert!(native_classifier_allowed_for(
            "natives-windows-arm64",
            "windows",
            "arm64"
        ));
        assert!(!native_classifier_allowed_for(
            "natives-windows-arm64",
            "windows",
            "x86_64"
        ));
    }

    #[test]
    fn selects_architecture_specific_netty_transports() {
        assert!(classifier_arch_allowed_for(
            "linux-x86_64",
            "linux",
            "x86_64"
        ));
        assert!(!classifier_arch_allowed_for(
            "linux-aarch_64",
            "linux",
            "x86_64"
        ));
        assert!(classifier_arch_allowed_for(
            "linux-aarch_64",
            "linux",
            "arm64"
        ));
        assert!(classifier_arch_allowed_for("osx-aarch_64", "osx", "arm64"));
        assert!(!classifier_arch_allowed_for("osx-x86_64", "osx", "arm64"));
        assert!(!classifier_arch_allowed_for(
            "win-x86_64",
            "linux",
            "x86_64"
        ));
        // Unknown classifiers are not architecture filters.
        assert!(classifier_arch_allowed_for(
            "something-else",
            "linux",
            "x86_64"
        ));
    }

    #[test]
    fn real_26_3_metadata_selects_one_netty_transport() {
        let raw = include_str!("../tests/fixtures/26.3.json");
        let detail: VersionDetail =
            serde_json::from_str(raw).expect("real Mojang metadata should parse");
        let selected: Vec<&str> = detail
            .libraries
            .iter()
            .filter(|lib| {
                lib.name
                    .starts_with("io.netty:netty-transport-native-epoll")
            })
            .filter(|lib| library_applies_for(lib, "linux", "x86_64"))
            .map(|lib| lib.name.as_str())
            .collect();
        assert_eq!(
            selected,
            vec!["io.netty:netty-transport-native-epoll:4.2.16.Final:linux-x86_64"]
        );
    }

    #[test]
    fn real_26_3_metadata_selects_only_linux_natives() {
        let raw = include_str!("../tests/fixtures/26.3.json");
        let detail: VersionDetail =
            serde_json::from_str(raw).expect("real Mojang metadata should parse");
        let selected: Vec<&str> = detail
            .libraries
            .iter()
            .filter(|lib| lib.name.contains(":natives-"))
            .filter(|lib| library_applies_for(lib, "linux", "x86_64"))
            .map(|lib| lib.name.as_str())
            .collect();
        assert!(!selected.is_empty());
        assert!(selected.iter().all(|name| name.ends_with(":natives-linux")));
    }

    #[test]
    fn native_categories_match_modern_jvm_argument_folders() {
        let raw = include_str!("../tests/fixtures/26.3.json");
        let detail: VersionDetail =
            serde_json::from_str(raw).expect("real Mojang metadata should parse");
        let find = |prefix: &str| {
            detail
                .libraries
                .iter()
                .find(|lib| lib.name.starts_with(prefix))
                .expect("fixture library")
        };

        assert_eq!(native_category(find("org.lwjgl:lwjgl:3.4.3")), "lwjgl");
        assert_eq!(
            native_category(find("io.netty:netty-transport-native-epoll")),
            "netty"
        );
        assert_eq!(native_category(find("net.java.dev.jna:jna")), "jna");
        assert_eq!(native_category(find("com.mojang:jtracy")), "java");
    }

    #[test]
    fn parses_modern_java_versions() {
        assert_eq!(
            java_major_version("openjdk version \"21.0.2\" 2024-01-16"),
            Some(21)
        );
        assert_eq!(
            java_major_version("openjdk version \"25-ea\" 2025-03-01"),
            Some(25)
        );
        assert_eq!(
            java_major_version("java version \"17.0.11\" 2024-04-16"),
            Some(17)
        );
    }

    #[test]
    fn parses_legacy_java_versions() {
        assert_eq!(java_major_version("java version \"1.8.0_401\""), Some(8));
    }

    #[test]
    fn rejects_unknown_output() {
        assert_eq!(java_major_version("no version here"), None);
        assert_eq!(java_major_version("java version \"\""), None);
    }
}
