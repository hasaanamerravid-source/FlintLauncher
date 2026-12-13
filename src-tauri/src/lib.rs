use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Arc;
use tauri::Emitter;
use tauri_plugin_opener::OpenerExt;
use tokio::sync::RwLock;
use uuid::Uuid;

pub mod auth;
mod security;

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
    /// True when a folder exists but files are missing/corrupt; repair or
    /// remove it. Defaults to false for older callers.
    #[serde(default)]
    pub incomplete: bool,
    /// `vanilla`, `fabric`, `quilt`, `forge`, `neoforge`.
    #[serde(default)]
    pub loader: String,
    /// Base Minecraft version for loader installs.
    #[serde(default)]
    pub base_version: Option<String>,
    /// Loader version for loader installs.
    #[serde(default)]
    pub loader_version: Option<String>,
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
    #[serde(rename = "versionRange")]
    pub version_range: Option<OsVersionRange>,
}

/// Newer Mojang metadata expresses OS versions as min/max ranges instead of a
/// regex string.
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct OsVersionRange {
    pub min: Option<String>,
    pub max: Option<String>,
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
    #[serde(rename = "type", default = "default_profile_type")]
    pub type_field: String, // "microsoft" | "mojang" | "offline"
    #[serde(default)]
    pub access_token: Option<String>,
    #[serde(default)]
    pub username: Option<String>,
    #[serde(default)]
    pub uuid: Option<String>,
    #[serde(default)]
    pub version: String,
    #[serde(default)]
    pub last_played: Option<String>,
    #[serde(default)]
    pub avatar: Option<String>,
    #[serde(default)]
    pub default: bool,
    /// Microsoft refresh token (offline_access) or Ely.by client token.
    /// Stored locally in `flint_accounts.json`; never logged or sent anywhere
    /// except the provider's own auth servers.
    #[serde(default)]
    pub refresh_token: Option<String>,
    /// Xbox user id for Microsoft accounts.
    #[serde(default)]
    pub xuid: Option<String>,
    /// Azure client id (Microsoft) or provider client token.
    #[serde(default)]
    pub client_id: Option<String>,
    /// Current skin texture URL, when the provider reports one.
    #[serde(default)]
    pub skin_url: Option<String>,
    /// `classic` or `slim`.
    #[serde(default)]
    pub skin_variant: Option<String>,
    /// Cape texture URL when the provider reports one.
    #[serde(default)]
    pub cape_url: Option<String>,
}

fn default_profile_type() -> String {
    "offline".to_string()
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
    /// Apply tested GC/JVM flags for smoother frame times.
    pub optimize_jvm: Option<bool>,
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
    /// The running game, if any. A single instance is enforced so pressing
    /// Play twice cannot spawn two Minecraft processes.
    pub game: std::sync::Mutex<Option<GameHandle>>,
    /// True between the Play press and the JVM actually starting.
    pub launching: std::sync::atomic::AtomicBool,
    /// Pause / stop controls for the active installation.
    pub download: DownloadControl,
    /// Nesting depth for installs (loader installs call the vanilla installer).
    pub install_depth: std::sync::atomic::AtomicUsize,
}

struct InstallGuard<'a>(&'a std::sync::atomic::AtomicUsize);

impl Drop for InstallGuard<'_> {
    fn drop(&mut self) {
        self.0.fetch_sub(1, std::sync::atomic::Ordering::SeqCst);
    }
}

/// Shared pause and cancellation flags for the active installation. The
/// installer checks these between chunks so a stop request takes effect
/// quickly without killing the whole app.
#[derive(Clone, Default)]
pub struct DownloadControl {
    paused: Arc<std::sync::atomic::AtomicBool>,
    cancelled: Arc<std::sync::atomic::AtomicBool>,
}

const DOWNLOAD_CANCELLED: &str = "__flint_download_cancelled__";

impl DownloadControl {
    fn reset(&self) {
        self.paused
            .store(false, std::sync::atomic::Ordering::SeqCst);
        self.cancelled
            .store(false, std::sync::atomic::Ordering::SeqCst);
    }

    fn pause(&self) {
        self.paused.store(true, std::sync::atomic::Ordering::SeqCst);
    }

    fn resume(&self) {
        self.paused
            .store(false, std::sync::atomic::Ordering::SeqCst);
    }

    fn cancel(&self) {
        self.cancelled
            .store(true, std::sync::atomic::Ordering::SeqCst);
        self.paused
            .store(false, std::sync::atomic::Ordering::SeqCst);
    }

    fn is_cancelled(&self) -> bool {
        self.cancelled.load(std::sync::atomic::Ordering::SeqCst)
    }

    fn is_paused(&self) -> bool {
        self.paused.load(std::sync::atomic::Ordering::SeqCst)
    }

    /// Blocks while the download is paused. Returns an error as soon as the
    /// user stops the installation.
    async fn gate(&self) -> Result<(), String> {
        loop {
            if self.is_cancelled() {
                return Err(DOWNLOAD_CANCELLED.to_string());
            }
            if !self.is_paused() {
                return Ok(());
            }
            tokio::time::sleep(std::time::Duration::from_millis(120)).await;
        }
    }
}

struct LaunchGuard<'a>(&'a std::sync::atomic::AtomicBool);

impl Drop for LaunchGuard<'_> {
    fn drop(&mut self) {
        self.0.store(false, std::sync::atomic::Ordering::SeqCst);
    }
}

#[derive(Debug, Clone)]
pub struct GameHandle {
    pub version_id: String,
    pub pid: u32,
}

#[derive(Debug, Serialize, Clone)]
pub struct GameStatus {
    pub version_id: String,
    pub pid: u32,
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
            game: std::sync::Mutex::new(None),
            launching: std::sync::atomic::AtomicBool::new(false),
            download: DownloadControl::default(),
            install_depth: std::sync::atomic::AtomicUsize::new(0),
        })
    }

    /// Starts an install scope. The outermost install resets pause/stop state;
    /// nested installs (a loader installing its base version) share it. A
    /// second top-level install while one is active is rejected rather than
    /// sharing `.part` files and corrupting them ("counter protection"). A
    /// nested caller must prove it owns the outer scope.
    fn try_begin_install(&self) -> Result<InstallGuard<'_>, String> {
        let previous = self
            .install_depth
            .fetch_add(1, std::sync::atomic::Ordering::SeqCst);
        if previous == 0 {
            self.download.reset();
            Ok(InstallGuard(&self.install_depth))
        } else {
            self.install_depth
                .fetch_sub(1, std::sync::atomic::Ordering::SeqCst);
            Err(
                "Another installation is already running. Wait for it to finish or stop it first."
                    .to_string(),
            )
        }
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

/// Per-version instance directory. Each installed version keeps its own
/// `mods`, `saves`, `config`, `resourcepacks`, `shaderpacks`, `screenshots`
/// and `logs`. Shared game files (`versions`, `libraries`, `assets`) stay in
/// the main game folder. `version_id` must already be `valid_version_id`.
fn instance_dir_for(game_dir: &Path, version_id: &str) -> PathBuf {
    game_dir.join("instances").join(version_id)
}

/// Create the per-instance folders for a version (idempotent).
fn ensure_instance_dirs(instance_dir: &Path) -> Result<(), String> {
    for sub in [
        "mods",
        "saves",
        "config",
        "resourcepacks",
        "shaderpacks",
        "screenshots",
        "logs",
    ] {
        fs::create_dir_all(instance_dir.join(sub)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn version_folder_names(game_dir: &Path) -> HashSet<String> {
    let mut names = HashSet::new();
    if let Ok(entries) = fs::read_dir(versions_dir(game_dir)) {
        for entry in entries.flatten() {
            if entry.file_type().map(|kind| kind.is_dir()).unwrap_or(false) {
                names.insert(entry.file_name().to_string_lossy().to_string());
            }
        }
    }
    names
}

/// Forge/NeoForge installers expect Mojang's object-format profile file. If an
/// old FlintLauncher array is in the way, keep a backup instead of overwriting
/// it silently, then write a minimal valid file.
fn ensure_installer_profiles(game_dir: &Path) -> Result<(), String> {
    let path = game_dir.join("launcher_profiles.json");
    if path.exists() {
        let text = fs::read_to_string(&path).unwrap_or_default();
        if serde_json::from_str::<Value>(&text)
            .map(|value| value.is_object())
            .unwrap_or(false)
        {
            return Ok(());
        }
        let stamp = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|duration| duration.as_secs())
            .unwrap_or(0);
        let backup = game_dir.join(format!("launcher_profiles.flint-backup-{}.json", stamp));
        fs::rename(&path, &backup)
            .map_err(|e| format!("Could not back up launcher_profiles.json: {}", e))?;
    }
    let minimal = serde_json::json!({
        "profiles": {},
        "settings": {},
        "version": 3
    });
    fs::write(
        &path,
        serde_json::to_string_pretty(&minimal).map_err(|e| e.to_string())?,
    )
    .map_err(|e| {
        format!(
            "Could not create launcher_profiles.json for the installer: {}",
            e
        )
    })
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

/// Version ids become folder names. Reject separators, parent traversal,
/// drive prefixes and empty/oversized values before anything touches disk.
fn valid_version_id(value: &str) -> bool {
    const RESERVED: &[&str] = &[
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
        "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    let trimmed = value.trim();
    if trimmed.is_empty()
        || trimmed != value
        || trimmed.len() > 128
        || trimmed == "."
        || trimmed.ends_with('.')
        || trimmed.ends_with(' ')
        || !trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '+' | '-'))
    {
        return false;
    }
    let stem = trimmed.split('.').next().unwrap_or(trimmed);
    !RESERVED.iter().any(|name| name.eq_ignore_ascii_case(stem))
}

/// Turn a path from remote metadata into a relative path that can be joined
/// under `libraries/` or `assets/` without escaping the game directory.
fn safe_relative_path(value: &str) -> Option<PathBuf> {
    use std::path::Component;
    let path = Path::new(value);
    if path.is_absolute() {
        return None;
    }
    let mut clean = PathBuf::new();
    for component in path.components() {
        match component {
            Component::Normal(part) => clean.push(part),
            Component::CurDir => {}
            _ => return None,
        }
    }
    if clean.as_os_str().is_empty() {
        None
    } else {
        Some(clean)
    }
}

/// Join a path from remote metadata under a trusted root, rejecting absolute
/// paths and `..` so a malicious library URL cannot write outside `libraries/`.
fn safe_library_path(root: &Path, value: &str) -> Option<PathBuf> {
    safe_relative_path(value).map(|relative| root.join(relative))
}

/// Remote metadata sometimes contributes a plain file name (an asset index id
/// or a Log4j config id). Reject anything that could act as a path component.
fn safe_file_component(value: &str) -> Option<&str> {
    if value.is_empty() || value == "." || value == ".." || value.contains(['/', '\\']) {
        None
    } else {
        Some(value)
    }
}

/// Asset object names are SHA-1 hex digests. Anything else must never be
/// joined into the asset store path.
fn is_sha1_hex(value: &str) -> bool {
    value.len() == 40 && value.chars().all(|c| c.is_ascii_hexdigit())
}

/// Replace a completed download atomically where the OS supports it. When the
/// destination exists and the rename is refused (Windows file locks, read-only
/// targets), move the old file aside first and restore it if the replacement
/// fails, so a failed update never destroys the working copy.
fn finish_download(temp: &Path, dest: &Path) -> Result<(), String> {
    match fs::rename(temp, dest) {
        Ok(()) => Ok(()),
        Err(first) => {
            if !dest.exists() {
                return Err(first.to_string());
            }
            let backup = dest.with_file_name(format!(
                "{}.flint-old",
                dest.file_name()
                    .map(|name| name.to_string_lossy().to_string())
                    .unwrap_or_else(|| "file".to_string())
            ));
            let _ = fs::remove_file(&backup);
            fs::rename(dest, &backup)
                .map_err(|e| format!("Could not replace {}: {}", dest.display(), e))?;
            match fs::rename(temp, dest) {
                Ok(()) => {
                    let _ = fs::remove_file(&backup);
                    Ok(())
                }
                Err(error) => {
                    let _ = fs::rename(&backup, dest);
                    Err(error.to_string())
                }
            }
        }
    }
}

/// Offline names follow the vanilla 3-16 character `[A-Za-z0-9_]` rule so the
/// same name produces the same offline UUID everywhere.
fn validate_offline_name(name: &str) -> Result<(), String> {
    let length = name.chars().count();
    if !(3..=16).contains(&length) {
        return Err("Offline usernames must be between 3 and 16 characters.".to_string());
    }
    if !name
        .chars()
        .all(|character| character.is_ascii_alphanumeric() || character == '_')
    {
        return Err("Offline usernames can only use letters, numbers and underscores.".to_string());
    }
    Ok(())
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
async fn set_game_dir(
    state: tauri::State<'_, Arc<AppState>>,
    dir: String,
) -> Result<String, String> {
    let mut raw = dir.trim().to_string();
    if raw.is_empty() {
        return Err("Choose a folder for Minecraft files.".to_string());
    }
    // Accept the `~` shorthand people naturally type in a path field.
    if raw == "~" || raw.starts_with("~/") {
        if let Some(home) = std::env::var_os("HOME").or_else(|| std::env::var_os("USERPROFILE")) {
            let rest = raw.trim_start_matches('~').trim_start_matches(['/', '\\']);
            raw = PathBuf::from(home).join(rest).to_string_lossy().to_string();
        }
    }
    let mut path = PathBuf::from(&raw);
    if !path.is_absolute() {
        path = std::env::current_dir()
            .map_err(|e| format!("Could not resolve that folder: {}", e))?
            .join(path);
    }
    if path.exists() && !path.is_dir() {
        return Err("That path is a file. Choose a folder instead.".to_string());
    }
    fs::create_dir_all(&path).map_err(|e| format!("Could not create that folder: {}", e))?;
    // Fail early with a clear message when the folder is read-only.
    let probe = path.join(".flint-write-test");
    fs::write(&probe, b"ok").map_err(|e| format!("That folder is not writable: {}", e))?;
    let _ = fs::remove_file(&probe);

    {
        let mut g = state.game_dir.write().await;
        *g = path.clone();
    }

    // Persist the choice. Make sure the config's parent exists first.
    let config = config_path();
    if let Some(parent) = config.parent() {
        let _ = fs::create_dir_all(parent);
    }
    let json = serde_json::to_string(&serde_json::json!({
        "game_dir": path.to_string_lossy(),
    }))
    .map_err(|e| e.to_string())?;
    fs::write(&config, json).map_err(|e| format!("Could not save the folder choice: {}", e))?;
    restrict_file_permissions(&config);
    Ok(path.to_string_lossy().to_string())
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
    if !valid_version_id(&game_version) {
        return Err("Invalid game version.".to_string());
    }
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
    if !valid_version_id(&game_version) {
        return Err("Invalid game version.".to_string());
    }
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
    if !valid_version_id(&game_version) {
        return Err("Invalid game version.".to_string());
    }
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
/// NeoForge's Maven versions do not use the Minecraft version verbatim.
/// 1.20.1 uses the legacy `47.1.x` line, while 1.20.2+ and 1.21+ drop the
/// leading `1.` (for example 1.21.1 -> `21.1.x`).
fn neoforge_prefix(game_version: &str) -> String {
    let parts: Vec<&str> = game_version.split('.').collect();
    if game_version == "1.20.1" {
        return "47.1".to_string();
    }
    if parts.first() == Some(&"1") && parts.len() >= 2 {
        let minor = parts[1];
        let patch = parts.get(2).copied().unwrap_or("0");
        return format!("{}.{}", minor, patch);
    }
    parts.iter().take(2).copied().collect::<Vec<_>>().join(".")
}

#[tauri::command(rename_all = "snake_case")]
async fn fetch_neoforge_versions(
    state: tauri::State<'_, Arc<AppState>>,
    game_version: String,
) -> Result<Vec<String>, String> {
    if !valid_version_id(&game_version) {
        return Err("Invalid game version.".to_string());
    }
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
    // Filter by the NeoForge line that belongs to this Minecraft version.
    let prefix = neoforge_prefix(&game_version);
    let filtered: Vec<String> = versions
        .iter()
        .filter(|v| v.starts_with(&format!("{}.", prefix)))
        .cloned()
        .collect();
    // Do not fall back to unrelated game versions: offering a Forge build for
    // the wrong Minecraft version produces a broken install. The UI disables
    // Install when the list is empty.
    let start = filtered.len().saturating_sub(5);
    // Return newest-first so every loader has the same order and the UI can
    // default to the newest version without per-loader special cases.
    Ok(filtered[start..].iter().rev().cloned().collect())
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
    // Validate every id before it becomes part of a path. Unknown loader
    // types must not leave an empty versions/<id>/ folder behind either.
    if !valid_version_id(&version_id) {
        return Err("Invalid version id.".to_string());
    }
    if !valid_version_id(&base_version) || !valid_version_id(&loader_version) {
        return Err("Invalid loader version.".to_string());
    }
    if !matches!(
        loader_type.as_str(),
        "fabric" | "quilt" | "forge" | "neoforge"
    ) {
        return Err(format!("Unknown loader type: {}", loader_type));
    }
    // The loader and its base game form one install scope, so a second install
    // cannot share `.part` files with this one.
    let state_ref = state.inner().clone();
    let _install_guard = state_ref.try_begin_install()?;

    let game_dir = state.game_dir.read().await.clone();
    let http = state.http.clone();
    let download = state.download.clone();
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

            // Ensure base Minecraft is installed.
            install_version_core(state.clone(), app.clone(), base_version.clone(), false).await?;

            // Download loader libraries. `download_file` verifies SHA-1/size
            // for cached files and re-downloads corrupt ones. Existing files
            // are not trusted just because they exist.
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
                        let Some(dest) =
                            safe_library_path(&libraries_dir(&game_dir), &artifact.path)
                        else {
                            return Err(format!("Unsafe library path: {}", artifact.path));
                        };
                        download_file(
                            &http,
                            &artifact.url,
                            &dest,
                            Some(artifact.size),
                            Some(&artifact.sha1),
                            None,
                            Some(&download),
                        )
                        .await?;
                    }
                    if let Some(classifiers) = &downloads.classifiers {
                        for (_key, dl) in classifiers {
                            let Some(dest) = safe_library_path(&libraries_dir(&game_dir), &dl.path)
                            else {
                                return Err(format!("Unsafe library path: {}", dl.path));
                            };
                            download_file(
                                &http,
                                &dl.url,
                                &dest,
                                Some(dl.size),
                                Some(&dl.sha1),
                                None,
                                Some(&download),
                            )
                            .await?;
                        }
                    }
                } else if let Some(path) = maven_path(lib) {
                    // Fabric/Quilt style: Maven coordinates + a `url` base.
                    let base = lib.url.as_deref().unwrap_or("");
                    if !base.is_empty() {
                        let Some(dest) = safe_library_path(&libraries_dir(&game_dir), &path) else {
                            return Err(format!("Unsafe library path: {}", path));
                        };
                        let url = format!("{}/{}", base.trim_end_matches('/'), path);
                        download_file(
                            &http,
                            &url,
                            &dest,
                            lib.size,
                            lib.sha1.as_deref(),
                            None,
                            Some(&download),
                        )
                        .await?;
                    }
                }
            }

            // Write the loader JSON last, atomically. A network drop or Stop
            // leaves no version that looks complete.
            let json_path = ver_dir.join(format!("{}.json", version_id));
            let json_tmp = ver_dir.join(format!("{}.json.tmp", version_id));
            fs::write(&json_tmp, &raw_json).map_err(|e| e.to_string())?;
            if json_path.exists() {
                let _ = fs::remove_file(&json_path);
            }
            fs::rename(&json_tmp, &json_path)
                .map_err(|e| format!("Could not finalize the installed version: {}", e))?;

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

            // The installer needs a complete base game and an official-format
            // launcher_profiles.json. A failed base install must stop here.
            install_version_core(state.clone(), app.clone(), base_version.clone(), false).await?;
            ensure_installer_profiles(&game_dir)?;

            let installer_path = ver_dir.join("installer.jar");
            emit_install(&app, "metadata", "Downloading installer…".to_string(), 0, 1);
            // Verify the installer against the `.sha1` published beside it on
            // Maven. Never execute an unverified downloaded installer.
            let sha1_url = format!("{}.sha1", installer_url);
            let sha1_text = http
                .get(&sha1_url)
                .send()
                .await
                .map_err(|e| format!("Could not download installer checksum: {}", e))?
                .error_for_status()
                .map_err(|e| format!("Installer checksum server returned an error: {}", e))?
                .text()
                .await
                .map_err(|e| format!("Could not read installer checksum: {}", e))?;
            let expected_sha1 = sha1_text
                .split_whitespace()
                .next()
                .ok_or_else(|| "Installer checksum file was empty.".to_string())?
                .to_string();
            if expected_sha1.len() != 40 || !expected_sha1.chars().all(|c| c.is_ascii_hexdigit()) {
                return Err("Installer checksum file did not contain a SHA-1 digest.".to_string());
            }
            download_file(
                &http,
                &installer_url,
                &installer_path,
                None,
                Some(&expected_sha1),
                None,
                Some(&download),
            )
            .await?;

            let before = version_folder_names(&game_dir);
            emit_install(&app, "libraries", "Running installer…".to_string(), 0, 1);

            // The installer is a blocking JVM process; keep it off the async
            // runtime and hide the console window on Windows.
            let installer_for_task = installer_path.clone();
            let dir_for_task = game_dir.clone();
            let output = tokio::task::spawn_blocking(move || {
                let mut command = hidden_command(java_binary());
                command
                    .arg("-jar")
                    .arg(&installer_for_task)
                    .arg("--installClient")
                    .arg(&dir_for_task);
                #[cfg(target_os = "windows")]
                {
                    use std::os::windows::process::CommandExt;
                    command.creation_flags(0x08000000); // CREATE_NO_WINDOW
                }
                command.output()
            })
            .await
            .map_err(|e| format!("Could not run the installer: {}", e))?
            .map_err(|e| format!("Could not run the installer: {}", e))?;
            if !output.status.success() {
                let tail = String::from_utf8_lossy(&output.stderr);
                let tail = tail.lines().rev().take(6).collect::<Vec<_>>().join("\n");
                return Err(format!(
                    "The {} installer exited with status {}. {}",
                    loader_type, output.status, tail
                ));
            }

            // Find the version folder the installer created. Forge normally
            // uses `<mc>-forge-<version>`, NeoForge uses `neoforge-<version>`;
            // the UI asked for `<mc>-<loader>-<version>`.
            let after = version_folder_names(&game_dir);
            let created: Vec<String> = after.difference(&before).cloned().collect();
            let generated = created
                .iter()
                .find(|id| id.contains(&loader_version) && id.contains(&loader_type))
                .or_else(|| created.iter().find(|id| id.contains(&loader_version)))
                .or_else(|| created.first())
                .cloned()
                .or_else(|| {
                    if ver_dir.join(format!("{}.json", version_id)).exists() {
                        Some(version_id.clone())
                    } else {
                        None
                    }
                })
                .ok_or_else(|| {
                    format!(
                        "The {} installer finished but did not create a version folder.",
                        loader_type
                    )
                })?;

            let generated_dir = versions_dir(&game_dir).join(&generated);
            let generated_json = generated_dir.join(format!("{}.json", generated));
            if generated != version_id {
                // Move the generated metadata into the id the frontend
                // remembers, so Retry/Play target the same folder.
                if ver_dir.exists() {
                    fs::remove_dir_all(&ver_dir).map_err(|e| e.to_string())?;
                }
                fs::rename(&generated_dir, &ver_dir)
                    .map_err(|e| format!("Could not move the installed version: {}", e))?;
                fs::rename(
                    ver_dir.join(format!("{}.json", generated)),
                    ver_dir.join(format!("{}.json", version_id)),
                )
                .map_err(|e| format!("Could not finalize the installed version: {}", e))?;
            } else if !generated_json.exists() {
                return Err(format!(
                    "The {} installer did not write version metadata.",
                    loader_type
                ));
            }

            // Rewrite the internal id so launch/list match the folder name.
            let final_json = ver_dir.join(format!("{}.json", version_id));
            let raw = fs::read_to_string(&final_json).map_err(|e| e.to_string())?;
            let mut value: Value = serde_json::from_str(&raw)
                .map_err(|e| format!("Installer metadata could not be parsed: {}", e))?;
            if let Some(object) = value.as_object_mut() {
                object.insert("id".to_string(), Value::String(version_id.clone()));
            }
            let raw = serde_json::to_string_pretty(&value).map_err(|e| e.to_string())?;
            fs::write(&final_json, raw).map_err(|e| e.to_string())?;

            // Remove the installer jar we downloaded into the version folder.
            let _ = fs::remove_file(&installer_path);
            Ok(format!(
                "Installed {} (loader {})",
                version_id, loader_version
            ))
        }
        _ => Err(format!("Unknown loader type: {}", loader_type)),
    }
}

/// A single real Minecraft Java patch note from Mojang's launcher content feed.
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct PatchNote {
    pub id: String,
    pub title: String,
    pub version: String,
    #[serde(rename = "type")]
    pub type_field: String,
    pub date: String,
    #[serde(rename = "shortText")]
    pub short_text: String,
    #[serde(rename = "imageUrl", default)]
    pub image_url: String,
    pub url: String,
}

#[tauri::command(rename_all = "snake_case")]
async fn fetch_patch_notes(
    state: tauri::State<'_, Arc<AppState>>,
) -> Result<Vec<PatchNote>, String> {
    let game_dir = state.game_dir.read().await.clone();
    let cache_dir = game_dir.join("flint_cache");
    let cache_path = cache_dir.join("patch_notes.json");

    let fetched = async {
        let text = state
            .http
            .get("https://launchercontent.mojang.com/v2/javaPatchNotes.json")
            .send()
            .await
            .map_err(|e| e.to_string())?
            .error_for_status()
            .map_err(|e| e.to_string())?
            .text()
            .await
            .map_err(|e| e.to_string())?;
        let parsed: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
        let mut notes = Vec::new();
        if let Some(entries) = parsed.get("entries").and_then(|value| value.as_array()) {
            for entry in entries {
                let id = entry
                    .get("id")
                    .and_then(|value| value.as_str())
                    .unwrap_or_default()
                    .to_string();
                if id.is_empty() {
                    continue;
                }
                // The id becomes part of a link; keep it to a URL-safe slug.
                let id: String = id
                    .chars()
                    .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
                    .collect();
                if id.is_empty() {
                    continue;
                }
                let image = entry
                    .get("image")
                    .and_then(|value| value.get("url"))
                    .and_then(|value| value.as_str())
                    .unwrap_or_default();
                let image_url = if image.starts_with('/') {
                    format!("https://launchercontent.mojang.com{}", image)
                } else {
                    image.to_string()
                };
                notes.push(PatchNote {
                    id: id.clone(),
                    title: entry
                        .get("title")
                        .and_then(|value| value.as_str())
                        .unwrap_or("Minecraft")
                        .to_string(),
                    version: entry
                        .get("version")
                        .and_then(|value| value.as_str())
                        .unwrap_or_default()
                        .to_string(),
                    type_field: entry
                        .get("type")
                        .and_then(|value| value.as_str())
                        .unwrap_or("release")
                        .to_string(),
                    date: entry
                        .get("date")
                        .and_then(|value| value.as_str())
                        .unwrap_or_default()
                        .to_string(),
                    short_text: entry
                        .get("shortText")
                        .and_then(|value| value.as_str())
                        .unwrap_or_default()
                        .replace("\r\n", "\n")
                        .trim()
                        .to_string(),
                    image_url,
                    url: format!("https://www.minecraft.net/en-us/article/{}", id),
                });
            }
        }
        Ok::<Vec<PatchNote>, String>(notes)
    }
    .await;

    match fetched {
        Ok(notes) if !notes.is_empty() => {
            // Keep a real snapshot so the tab still works offline. Never
            // fabricate entries when the network is unavailable.
            if let Ok(json) = serde_json::to_string_pretty(&notes) {
                let _ = fs::create_dir_all(&cache_dir);
                let tmp = cache_path.with_extension("json.tmp");
                if fs::write(&tmp, json).is_ok() {
                    let _ = finish_download(&tmp, &cache_path);
                }
            }
            Ok(notes)
        }
        Ok(_) => Err("Mojang's patch note feed is empty.".to_string()),
        Err(error) => {
            if let Ok(text) = fs::read_to_string(&cache_path) {
                if let Ok(notes) = serde_json::from_str::<Vec<PatchNote>>(&text) {
                    return Ok(notes);
                }
            }
            Err(format!(
                "Could not load patch notes and no offline copy is saved yet: {}",
                error
            ))
        }
    }
}

#[tauri::command(rename_all = "snake_case")]
async fn list_versions(state: tauri::State<'_, Arc<AppState>>) -> Result<Vec<Version>, String> {
    // Local-only: scan the versions folder. Never touches the network, so merely
    // opening the launcher cannot start downloads. Incomplete installs are
    // listed (flagged) instead of hidden, so they can be repaired or removed.
    let game_dir = state.game_dir.read().await.clone();
    // Directory scans and per-version file reads are blocking work; keep them
    // off the async runtime so startup commands never queue behind them.
    tauri::async_runtime::spawn_blocking(move || {
        let dir = versions_dir(&game_dir);
        let mut out: Vec<Version> = Vec::new();
        if let Ok(entries) = fs::read_dir(&dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if !path.is_dir() {
                    continue;
                }
                let id = entry.file_name().to_string_lossy().to_string();
                if !valid_version_id(&id) {
                    continue;
                }
                let fully_installed = is_version_fully_installed(Path::new(&game_dir), &id);
                let json_path = path.join(format!("{}.json", id));
                let raw = fs::read_to_string(&json_path).unwrap_or_default();
                let parsed = serde_json::from_str::<Value>(&raw).ok();
                let type_field = parsed
                    .as_ref()
                    .and_then(|x| x.get("type"))
                    .and_then(|x| x.as_str())
                    .unwrap_or("release")
                    .to_string();
                let release_time = parsed
                    .as_ref()
                    .and_then(|x| x.get("releaseTime"))
                    .and_then(|x| x.as_str())
                    .unwrap_or("")
                    .to_string();
                let time = parsed
                    .as_ref()
                    .and_then(|x| x.get("time"))
                    .and_then(|x| x.as_str())
                    .unwrap_or("")
                    .to_string();
                let loader_info = parse_loader_version_id(&id);
                let loader = loader_info
                    .as_ref()
                    .map(|(_, loader, _)| loader.clone())
                    .unwrap_or_else(|| "vanilla".to_string());
                let base_version = loader_info.as_ref().map(|(base, _, _)| base.clone());
                let loader_version = loader_info.as_ref().map(|(_, _, version)| version.clone());
                out.push(Version {
                    id,
                    type_field,
                    url: String::new(),
                    time,
                    release_time,
                    incomplete: !fully_installed,
                    loader,
                    base_version,
                    loader_version,
                });
            }
        }
        out.sort_by(|a, b| {
            // Total-order key: entries with a timestamp first, then newest first,
            // then numeric version, then the raw id as a deterministic tie-break.
            // Mixing timestamped and timestamp-free entries in one comparator can
            // produce cycles (and a panic in Rust's sort), so this never branches
            // on which fields happen to be present. Incomplete installs stay in the
            // list but sort last unless they are newer.
            a.release_time
                .is_empty()
                .cmp(&b.release_time.is_empty())
                .then_with(|| b.release_time.cmp(&a.release_time))
                .then_with(|| compare_versions(&b.id, &a.id))
                .then_with(|| b.id.cmp(&a.id))
        });
        out
    })
    .await
    .map_err(|e| e.to_string())
}

/// Recognize `<base>-<loader>-<loader_version>` ids created by this launcher.
fn parse_loader_version_id(version_id: &str) -> Option<(String, String, String)> {
    for loader in ["fabric", "quilt", "forge", "neoforge"] {
        let marker = format!("-{loader}-");
        if let Some(idx) = version_id.find(&marker) {
            let base = version_id[..idx].to_string();
            let loader_version = version_id[idx + marker.len()..].to_string();
            if !base.is_empty() && !loader_version.is_empty() {
                return Some((base, loader.to_string(), loader_version));
            }
        }
    }
    None
}

/// Returns true only when the client jar, version json and asset index all exist locally.
/// Handles inheritsFrom for loader versions (Fabric, Forge, etc.).
fn is_version_fully_installed(game_dir: &Path, version_id: &str) -> bool {
    let ver_dir = versions_dir(game_dir).join(version_id);
    let json_path = ver_dir.join(format!("{}.json", version_id));
    if !json_path.exists() {
        return false;
    }

    // Corrupt / unparsable metadata can never count as installed.
    let raw = match fs::read_to_string(&json_path) {
        Ok(raw) => raw,
        Err(_) => return false,
    };
    let v: Value = match serde_json::from_str(&raw) {
        Ok(v) => v,
        Err(_) => return false,
    };

    // Loader versions inherit from a base version and have no jar of their own.
    // Resolve inheritsFrom and verify the base jar instead. Only accept an id
    // that is safe as a path component.
    let inherits = v
        .get("inheritsFrom")
        .and_then(|s| s.as_str())
        .filter(|base| valid_version_id(base));
    let jar_path = if let Some(base) = inherits {
        versions_dir(game_dir)
            .join(base)
            .join(format!("{}.jar", base))
    } else {
        ver_dir.join(format!("{}.jar", version_id))
    };

    if !jar_path.exists() {
        return false;
    }
    if jar_path.metadata().map(|meta| meta.len()).unwrap_or(0) == 0 {
        return false;
    }

    // Asset index id (own, or inherited from base).
    let asset_index_id = v
        .get("assetIndex")
        .and_then(|a| a.get("id"))
        .and_then(|i| i.as_str())
        .map(|s| s.to_string())
        .or_else(|| {
            if let Some(base) = inherits.filter(|base| valid_version_id(base)) {
                fs::read_to_string(
                    versions_dir(game_dir)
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
    if let Some(index_id) = asset_index_id {
        let idx = assets_dir(game_dir)
            .join("indexes")
            .join(format!("{}.json", index_id));
        if !idx.exists() {
            return false;
        }
    }

    // Every applicable library must be on disk. `resolve_version_detail`
    // merges inherited loader libraries. Existence (not re-hashing) keeps this
    // scan cheap; `repair_version` verifies contents.
    let Ok(detail) = resolve_version_detail(game_dir, version_id) else {
        return false;
    };
    let lib_dir = libraries_dir(game_dir);
    for lib in &detail.libraries {
        if !library_applies(lib) {
            continue;
        }
        if let Some(artifact) = lib.downloads.as_ref().and_then(|d| d.artifact.as_ref()) {
            let Some(path) = safe_library_path(&lib_dir, &artifact.path) else {
                return false;
            };
            if !path.exists() {
                return false;
            }
        } else if let Some(relative) = maven_path(lib) {
            let Some(path) = safe_library_path(&lib_dir, &relative) else {
                return false;
            };
            if !path.exists() {
                return false;
            }
        }
        if let Some(native) = old_native_classifier(lib) {
            let Some(path) = safe_library_path(&lib_dir, &native.path) else {
                return false;
            };
            if !path.exists() {
                return false;
            }
        }
    }
    true
}

// True only when the client jar, version json and asset index all exist locally.
#[tauri::command(rename_all = "snake_case")]
async fn is_version_installed(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: String,
) -> Result<bool, String> {
    if !valid_version_id(&version_id) {
        return Ok(false);
    }
    let game_dir = state.game_dir.read().await.clone();
    Ok(is_version_fully_installed(
        Path::new(&game_dir),
        &version_id,
    ))
}

#[tauri::command(rename_all = "snake_case")]
async fn get_version_detail(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: String,
) -> Result<VersionDetail, String> {
    // Local-only: reading a version never contacts Mojang. Installation is the
    // only command that is allowed to download metadata.
    if !valid_version_id(&version_id) {
        return Err("Invalid version id.".to_string());
    }
    let game_dir = state.game_dir.read().await.clone();
    let path = versions_dir(&game_dir)
        .join(&version_id)
        .join(format!("{}.json", version_id));
    let raw = fs::read_to_string(&path)
        .map_err(|_| format!("Minecraft {} is not installed.", version_id))?;
    serde_json::from_str(&raw).map_err(|e| format!("Invalid version metadata: {}", e))
}

/// UUID v3 using Java's `UUID.nameUUIDFromBytes("OfflinePlayer:<name>")`.
/// The `uuid` crate's `new_v3` hashes namespace bytes plus the name, which is
/// not what vanilla servers use and gives the player a different identity.
fn offline_uuid_for(name: &str) -> String {
    let mut hash = md5::compute(format!("OfflinePlayer:{}", name)).0;
    hash[6] = (hash[6] & 0x0f) | 0x30; // version 3
    hash[8] = (hash[8] & 0x3f) | 0x80; // RFC 4122 variant
    Uuid::from_bytes(hash).to_string()
}

#[tauri::command(rename_all = "snake_case")]
async fn list_profiles(state: tauri::State<'_, Arc<AppState>>) -> Result<Vec<Profile>, String> {
    let dir = state.game_dir.read().await;
    let path = profiles_path(&dir);
    drop(dir);
    if !path.exists() {
        return Ok(Vec::new());
    }
    // Older builds wrote this file with the default umask. Tighten it on read
    // so stored refresh tokens are not world-readable.
    restrict_file_permissions(&path);
    let text = fs::read_to_string(&path).map_err(|e| e.to_string())?;
    let mut profiles: Vec<Profile> = match serde_json::from_str(&text) {
        Ok(profiles) => profiles,
        Err(error) => {
            let stamp = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|duration| duration.as_secs())
                .unwrap_or(0);
            let backup = path.with_file_name(format!("flint_accounts.corrupt-{}.json", stamp));
            if fs::copy(&path, &backup).is_ok() {
                restrict_file_permissions(&backup);
            }
            return Err(format!(
                "Could not read the accounts file ({}). A backup was saved to {}. Fix or remove the file, then restart.",
                error,
                backup.display()
            ));
        }
    };

    // Older builds used a non-vanilla UUID scheme. Repair it in place so an
    // offline player keeps the same identity everywhere.
    let mut repaired = false;
    for profile in &mut profiles {
        if profile.type_field == "offline" {
            let correct = offline_uuid_for(profile.username.as_deref().unwrap_or(&profile.name));
            if profile.uuid.as_deref() != Some(correct.as_str()) {
                profile.uuid = Some(correct);
                repaired = true;
            }
        }
    }
    if repaired {
        if let Ok(json) = serde_json::to_string_pretty(&profiles) {
            let tmp = path.with_extension("json.tmp");
            if fs::write(&tmp, json).is_ok() {
                restrict_file_permissions(&tmp);
                if finish_download(&tmp, &path).is_ok() {
                    let mut stored = state.profiles.write().await;
                    *stored = profiles.clone();
                }
            }
        }
    }
    Ok(profiles)
}

#[tauri::command(rename_all = "snake_case")]
async fn save_profiles(
    state: tauri::State<'_, Arc<AppState>>,
    profiles: Vec<Profile>,
) -> Result<(), String> {
    persist_profiles(state.inner().clone(), profiles).await
}

/// Atomically persist profiles, refusing to overwrite an unreadable accounts
/// file. Shared by commands and best-effort token refreshes.
async fn persist_profiles(state: Arc<AppState>, profiles: Vec<Profile>) -> Result<(), String> {
    let dir = state.game_dir.read().await;
    let path = profiles_path(&dir);
    // Never overwrite an accounts file we can't read. A corrupt file is backed
    // up and the write is refused rather than silently dropping every account.
    if path.exists() {
        match fs::read_to_string(&path) {
            Ok(text) if serde_json::from_str::<Vec<Profile>>(&text).is_err() => {
                let stamp = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|duration| duration.as_secs())
                    .unwrap_or(0);
                let backup = path.with_file_name(format!("flint_accounts.corrupt-{}.json", stamp));
                if fs::copy(&path, &backup).is_ok() {
                    restrict_file_permissions(&backup);
                }
                return Err(format!(
                    "The accounts file is unreadable; it was backed up to {}. Not overwriting it.",
                    backup.display()
                ));
            }
            Err(error) => return Err(error.to_string()),
            _ => {}
        }
    }
    let json = serde_json::to_string_pretty(&profiles).map_err(|e| e.to_string())?;
    drop(dir);
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    // Atomic write: temp file then rename.
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, json).map_err(|e| e.to_string())?;
    restrict_file_permissions(&tmp);
    finish_download(&tmp, &path)?;
    let mut p = state.profiles.write().await;
    *p = profiles;
    Ok(())
}

/// Accounts contain Microsoft/Ely.by refresh tokens, so keep the file private
/// to the current user. Windows relies on the per-user profile ACL instead.
#[cfg(unix)]
fn restrict_file_permissions(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
}

#[cfg(not(unix))]
fn restrict_file_permissions(_path: &Path) {}

#[tauri::command(rename_all = "snake_case")]
async fn create_offline_profile(
    state: tauri::State<'_, Arc<AppState>>,
    name: String,
    version: String,
) -> Result<Profile, String> {
    validate_offline_name(&name)?;
    let mut profiles = list_profiles(state.clone()).await.map_err(|error| {
        format!(
            "Could not read the existing accounts file, so a new account was not created: {}",
            error
        )
    })?;
    if profiles
        .iter()
        .any(|profile| profile.name.eq_ignore_ascii_case(&name))
    {
        return Err("An account with that name already exists.".to_string());
    }
    let id = Uuid::new_v4().to_string();
    let offline_uuid = offline_uuid_for(&name);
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
        refresh_token: None,
        xuid: None,
        client_id: None,
        skin_url: None,
        skin_variant: None,
        cape_url: None,
    };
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
    app: tauri::AppHandle,
    request: LaunchRequest,
) -> Result<LaunchResult, String> {
    // One game at a time. This is what a second Play press used to do: it
    // started another JVM even though the first one was still loading.
    {
        let slot = state
            .game
            .lock()
            .map_err(|_| "The launcher is busy. Try again.".to_string())?;
        if let Some(running) = slot.as_ref() {
            return Err(format!(
                "Minecraft {} is already running (pid {}). Close it before starting another instance.",
                running.version_id, running.pid
            ));
        }
    }
    if state
        .launching
        .swap(true, std::sync::atomic::Ordering::SeqCst)
    {
        return Err("Minecraft is already starting. Give it a moment.".to_string());
    }
    let _launch_guard = LaunchGuard(&state.launching);
    emit_launch(&app, "preparing", "Checking installation…", 6);
    emit_game_log(
        &app,
        &request.version_id,
        "launcher",
        &format!(
            "FlintLauncher {} · Minecraft {}",
            env!("CARGO_PKG_VERSION"),
            request.version_id
        ),
    );
    // Resolve game directory (owned String) and drop the read guard promptly.
    if !valid_version_id(&request.version_id) {
        return Err("Invalid version id.".to_string());
    }
    let game_dir: String = {
        let dir = state.game_dir.read().await;
        // The configured folder is the only folder the launcher may write to.
        // The frontend echoes it back, but never trust that blindly.
        if let Some(requested) = request.game_dir.as_deref() {
            if Path::new(requested) != dir.as_path() {
                return Err(
                    "The launch folder does not match the configured game folder.".to_string(),
                );
            }
        }
        dir.to_string_lossy().to_string()
    };
    let game_dir_path = PathBuf::from(&game_dir);
    let version_dir = versions_dir(&game_dir_path).join(&request.version_id);
    let json_path = version_dir.join(format!("{}.json", request.version_id));
    // Per-version instance directory: separate mods, worlds, configs, packs,
    // screenshots and logs per installed version.
    let instance_dir = instance_dir_for(&game_dir_path, &request.version_id);
    ensure_instance_dirs(&instance_dir)?;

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
    // Refresh online session tokens when possible (best effort; stored tokens
    // are used if refresh is unavailable). Tokens are never logged.
    refresh_profile_auth(state.inner().clone(), &request.profile_id).await?;

    // Resolve the selected profile. Unknown profiles are an error rather than
    // silently launching as "Player".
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
        .find(|p| p.id == request.profile_id || p.name == request.profile_id)
        .ok_or_else(|| {
            format!(
                "No account named '{}'. Add an offline, Ely.by, or Microsoft account first.",
                request.profile_id
            )
        })?;
    let profile_kind = selected.type_field.as_str();
    let player_name = selected
        .username
        .clone()
        .unwrap_or_else(|| selected.name.clone());
    let player_uuid = selected
        .uuid
        .clone()
        .unwrap_or_else(|| "00000000-0000-0000-0000-000000000000".to_string())
        .replace('-', "");
    let online = matches!(profile_kind, "microsoft" | "mojang" | "ely");
    let user_type = match profile_kind {
        "microsoft" => "msa",
        "ely" | "mojang" => "mojang",
        _ => "legacy",
    };
    let access_token = if online {
        selected
            .access_token
            .clone()
            .unwrap_or_else(|| "0".to_string())
    } else {
        "0".to_string()
    };
    let auth_session = if online {
        format!("token:{}:{}", access_token, player_uuid)
    } else {
        "0".to_string()
    };
    let client_id = selected
        .client_id
        .clone()
        .unwrap_or_else(|| "0".to_string());
    let auth_xuid = selected.xuid.clone().unwrap_or_else(|| "0".to_string());
    let profile_type = profile_kind.to_string();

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
            let Some(path) = safe_library_path(&lib_dir, &artifact.path) else {
                return Err(format!("Unsafe library path: {}", artifact.path));
            };
            if path.exists() {
                classpath_entries.push(path.to_string_lossy().to_string());
                if maven_classifier(lib).is_some() {
                    native_jars.push((path, native_category(lib)));
                }
            } else {
                missing_files.push(artifact.path.clone());
            }
        } else if let Some(relative) = maven_path(lib) {
            // Fabric/Quilt profiles describe libraries with Maven coordinates
            // and a repository `url` instead of a downloads block. They still
            // have to be on the classpath or the loader main class is missing.
            let Some(path) = safe_library_path(&lib_dir, &relative) else {
                return Err(format!("Unsafe library path: {}", relative));
            };
            if path.exists() {
                classpath_entries.push(path.to_string_lossy().to_string());
            } else {
                missing_files.push(relative);
            }
        }

        if let Some(native_download) = old_native_classifier(lib) {
            let Some(path) = safe_library_path(&lib_dir, &native_download.path) else {
                return Err(format!("Unsafe library path: {}", native_download.path));
            };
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
    // A marker of the exact native jars this version needs. An empty or
    // half-written folder must never be treated as complete: a failed earlier
    // extraction would otherwise be skipped forever and crash the game with a
    // missing native. Re-extract whenever the set of jars changes too.
    let mut native_signature = String::new();
    for (jar, category) in &native_jars {
        native_signature.push_str(&jar.to_string_lossy());
        native_signature.push('\0');
        native_signature.push_str(category);
        native_signature.push('\n');
    }
    let marker_path = natives_dir.join(".flint-natives");
    let natives_current = fs::read_to_string(&marker_path)
        .map(|saved| saved == native_signature)
        .unwrap_or(false);
    if !natives_current {
        if natives_dir.exists() {
            let _ = fs::remove_dir_all(&natives_dir);
        }
        fs::create_dir_all(&natives_dir).map_err(|e| e.to_string())?;
        for (jar, category) in &native_jars {
            let destination = if native_subdirs && !category.is_empty() {
                natives_dir.join(category)
            } else {
                natives_dir.clone()
            };
            extract_natives(jar, &destination)?;
        }
        fs::write(&marker_path, &native_signature).map_err(|e| e.to_string())?;
    }

    let separator = if cfg!(target_os = "windows") {
        ";"
    } else {
        ":"
    };
    let classpath = classpath_entries.join(separator);
    let width = request.width.unwrap_or(854);
    let height = request.height.unwrap_or(480);
    // Keep at least 1 GB for the OS. Asking for more than physical RAM makes
    // the JVM fail late or makes the whole machine thrash.
    let requested_memory = request.max_memory.unwrap_or(2048).max(512);
    let memory_ceiling = ((system_memory_mb() as i64 - 1024).max(512)) as i32;
    let max_memory = requested_memory.min(memory_ceiling);

    let assets_name = detail.assets.clone().unwrap_or_default();
    // Pre-1.6 versions read assets from a flat folder instead of the hashed
    // object store. The installer creates this virtual tree from the index.
    let legacy_assets = matches!(assets_name.as_str(), "legacy" | "pre-1.6");
    let game_assets_root = if legacy_assets {
        assets_root.join("virtual").join(&assets_name)
    } else {
        assets_root.clone()
    };

    // Feature flags used by argument/library rules. Demo mode is never
    // enabled, but custom resolution and quick play are real options.
    let mut features: HashMap<String, bool> = HashMap::new();
    features.insert("is_demo_user".to_string(), false);
    features.insert(
        "has_custom_resolution".to_string(),
        request.custom_resolution.unwrap_or(false),
    );
    features.insert("has_quick_plays_support".to_string(), false);
    features.insert("is_quick_play_singleplayer".to_string(), false);
    features.insert("is_quick_play_multiplayer".to_string(), false);
    features.insert("is_quick_play_realms".to_string(), false);

    // Token map used by modern (1.13+) argument arrays.
    let mut vars: HashMap<&str, String> = HashMap::new();
    vars.insert("auth_player_name", player_name.clone());
    vars.insert("version_name", request.version_id.clone());
    let instance_game_dir = instance_dir.to_string_lossy().to_string();
    vars.insert("game_directory", instance_game_dir.clone());
    vars.insert("assets_root", assets_root.to_string_lossy().to_string());
    vars.insert("assets_index_name", assets_name.clone());
    vars.insert("auth_uuid", player_uuid.clone());
    vars.insert("auth_access_token", access_token.clone());
    vars.insert("auth_session", auth_session);
    vars.insert("clientid", client_id.clone());
    vars.insert("auth_xuid", auth_xuid);
    vars.insert("user_type", user_type.to_string());
    vars.insert("version_type", detail.type_field.clone());
    vars.insert("user_properties", "{}".to_string());
    vars.insert(
        "game_assets",
        game_assets_root.to_string_lossy().to_string(),
    );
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
        collect_arg_values(&arguments.jvm, &features, &mut jvm_values);
        collect_arg_values(&arguments.default_user_jvm, &features, &mut jvm_values);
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
        collect_arg_values(&arguments.game, &features, &mut game_values);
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
                if let Some(log_id) = client
                    .file
                    .as_ref()
                    .and_then(|file| safe_file_component(&file.id))
                {
                    let log_path = assets_dir(&game_dir_path).join("log_configs").join(log_id);
                    args.push(arg.replace("${path}", &log_path.to_string_lossy()));
                }
            }
        }
    }

    // Log4Shell hardening (CVE-2021-44228). Minecraft versions from 1.7 to
    // 1.18.1 ship a vulnerable Log4j 2; these system properties disable JNDI
    // lookups and remote codebase loading. Modern versions ignore them, so it
    // is safe to apply to every launch.
    for flag in [
        "-Dlog4j2.formatMsgNoLookups=true",
        "-Dlog4j2.disable.jndi=true",
        "-Djava.rmi.server.useCodebaseOnly=true",
    ] {
        if !args.iter().any(|existing| existing == flag) {
            args.push(flag.to_string());
        }
    }
    // Keep the security flags above, but do not print a Log4j notice on every
    // launch: the console is for the player's game, not launcher internals.

    // Strip inherited collector selectors and deprecated flags from the
    // version metadata before anything else adds JVM options. Modern JVMs treat
    // two selectors as fatal ("Multiple garbage collectors selected"), and the
    // deprecated flags only warn or misbehave.
    args.retain(|arg| !is_inherited_gc_arg(arg));

    // Optional, well-tested GC flags (Aikar's tuning) for steadier frame
    // pacing. They only control the JVM, never gameplay or world data.
    if request.optimize_jvm.unwrap_or(false) {
        for flag in GAME_JVM_TUNING {
            args.push((*flag).to_string());
        }
    }

    args.insert(0, format!("-Xmx{}M", max_memory));
    // Ely.by: route Mojang authlib + skin requests to Ely.by with
    // authlib-injector. No shell; the jar path is passed as a single argument.
    if profile_type == "ely" {
        let injector = auth::ensure_authlib_injector(&state.http, &game_dir_path).await?;
        let injector_arg = format!("-javaagent:{}={}", injector.display(), auth::ELYBY_API_ROOT);
        args.insert(0, injector_arg);
        emit_game_log(
            &app,
            &request.version_id,
            "launcher",
            "Ely.by: authlib-injector enabled for skins + accounts.",
        );
    }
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
                "Minecraft {} needs Java {} or newer, but Java {} was found. Install Java {} and try again.",
                request.version_id, required_java, detected, required_java
            ));
        }
        None => {
            return Err(format!(
                "Minecraft {} needs Java {} or newer, but no Java runtime was found. Install Java {} (or set JAVA_HOME) and try again.",
                request.version_id, required_java, required_java
            ));
        }
        _ => {}
    }
    if let Some(detected) = detect_java_major() {
        // Never block a newer runtime (newer Minecraft loves them), but tell the
        // player-facing console so old versions that need Java 8 are not
        // silently started on a runtime known to crash.
        if detected > required_java {
            emit_game_log(
                &app,
                &request.version_id,
                "launcher",
                &format!(
                    "Java {} is newer than the runtime this version targets ({}); older versions may misbehave on very new runtimes.",
                    detected, required_java
                ),
            );
        }
    }

    emit_launch(&app, "starting", "Starting the JVM…", 55);

    // Write the game output to a log file and stream it to the in-app
    // terminal, the way other launchers show a console while starting.
    let log_dir = instance_dir.join("logs");
    let _ = fs::create_dir_all(&log_dir);
    let log_file = log_dir.join(format!("flint-{}.log", request.version_id));
    let log_shared = Arc::new(std::sync::Mutex::new(fs::File::create(&log_file).ok()));

    // Windows caps a process command line at 32,767 characters. Long
    // classpaths overflow it, so spill the arguments into a Java @argfile.
    #[cfg(target_os = "windows")]
    let use_argfile = args.iter().map(|arg| arg.len() + 3).sum::<usize>() > 30000;
    #[cfg(not(target_os = "windows"))]
    let use_argfile = false;

    // Set when an @argfile containing the access token was written; removed
    // after the game exits (or immediately if Java cannot start).
    let mut argfile_to_clean: Option<PathBuf> = None;

    let mut command = hidden_command(java_binary());
    emit_game_log(
        &app,
        &request.version_id,
        "launcher",
        &format!("Java runtime: {}", java_binary().display()),
    );
    emit_game_log(
        &app,
        &request.version_id,
        "launcher",
        &format!("Game directory: {}", instance_dir.display()),
    );
    if use_argfile {
        let argfile = version_dir.join("launch-args.txt");
        let mut content = String::new();
        for arg in &args {
            content.push_str(&escape_argfile_arg(arg));
            content.push('\n');
        }
        fs::write(&argfile, content).map_err(|e| {
            format!(
                "Could not write the launch argument file {}: {}",
                argfile.display(),
                e
            )
        })?;
        // The argfile contains the session access token: keep it private and
        // delete it as soon as the game process exits.
        restrict_file_permissions(&argfile);
        argfile_to_clean = Some(argfile.clone());
        command.arg(format!("@{}", argfile.display()));
    } else {
        command.args(&args);
    }
    command
        .current_dir(&instance_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    let mut child = match command.spawn() {
        Ok(child) => child,
        Err(e) => {
            if let Some(argfile) = &argfile_to_clean {
                let _ = fs::remove_file(argfile);
            }
            return Err(format!(
                "Could not start Java ({}). Install Java {} or newer and make sure `java` is on your PATH.",
                e, required_java
            ));
        }
    };

    let pid = child.id();
    if let Some(stdout) = child.stdout.take() {
        spawn_output_reader(
            stdout,
            app.clone(),
            "stdout",
            request.version_id.clone(),
            log_shared.clone(),
        );
    }
    if let Some(stderr) = child.stderr.take() {
        spawn_output_reader(
            stderr,
            app.clone(),
            "stderr",
            request.version_id.clone(),
            log_shared.clone(),
        );
    }
    {
        let mut slot = state
            .game
            .lock()
            .map_err(|_| "The launcher is busy. Try again.".to_string())?;
        *slot = Some(GameHandle {
            version_id: request.version_id.clone(),
            pid,
        });
    }
    let _ = app.emit(
        "game-started",
        serde_json::json!({ "version_id": request.version_id, "pid": pid }),
    );
    emit_game_log(
        &app,
        &request.version_id,
        "launcher",
        &format!(
            "Minecraft process started (pid {}). Waiting for output…",
            pid
        ),
    );
    emit_launch(&app, "started", "Minecraft is starting…", 100);

    // Reap the process so the launcher knows when the game closes.
    let state_for_thread = state.inner().clone();
    let app_for_thread = app.clone();
    let version_for_thread = request.version_id.clone();
    let argfile_for_thread = argfile_to_clean.take();
    std::thread::spawn(move || {
        let status = child.wait();
        if let Some(argfile) = &argfile_for_thread {
            let _ = fs::remove_file(argfile);
        }
        if let Ok(mut slot) = state_for_thread.game.lock() {
            if slot.as_ref().is_some_and(|handle| handle.pid == pid) {
                *slot = None;
            }
        }
        let code = status.ok().and_then(|status| status.code());
        emit_game_log(
            &app_for_thread,
            &version_for_thread,
            "launcher",
            &match code {
                Some(code) => format!("Minecraft exited with code {}.", code),
                None => "Minecraft exited.".to_string(),
            },
        );
        let _ = app_for_thread.emit(
            "game-exited",
            serde_json::json!({
                "version_id": version_for_thread,
                "code": code,
            }),
        );
    });

    Ok(LaunchResult {
        success: true,
        message: format!(
            "Minecraft {} is launching (pid {})",
            request.version_id, pid
        ),
        command: None,
    })
}

/// Strip inherited collector selectors and deprecated GC flags. Real JVM
/// boolean flags use `-XX:+Flag` / `-XX:-Flag`, which the old `-XX:Use…`
/// prefix match never saw. Only known GC flags are removed; unrelated
/// `-XX:+Use…` options such as `UseCompressedOops` are preserved.
fn is_inherited_gc_arg(arg: &str) -> bool {
    const GC_FLAGS: &[&str] = &[
        "UseG1GC",
        "UseZGC",
        "UseZGenerational",
        "UseShenandoahGC",
        "UseParallelGC",
        "UseParallelOldGC",
        "UseConcMarkSweepGC",
        "UseSerialGC",
        "UseEpsilonGC",
        "UseG1FullGC",
        "ParallelRefProcEnabled",
        "InitiatingHeapOccupancyPercent",
    ];
    let normalized = arg
        .strip_prefix("-XX:+")
        .or_else(|| arg.strip_prefix("-XX:-"))
        .or_else(|| arg.strip_prefix("-XX:"))
        .unwrap_or(arg);
    let name = normalized.split('=').next().unwrap_or(normalized);
    GC_FLAGS.contains(&name)
}

/// Aikar's client-friendly G1GC tuning. These are standard JVM flags that
/// reduce GC pauses; none of them touch game files or world data.
const GAME_JVM_TUNING: &[&str] = &[
    "-XX:+UseG1GC",
    "-XX:+ParallelRefProcEnabled",
    "-XX:MaxGCPauseMillis=200",
    "-XX:+UnlockExperimentalVMOptions",
    "-XX:G1NewSizePercent=20",
    "-XX:G1MaxNewSizePercent=40",
    "-XX:G1HeapRegionSize=8M",
    "-XX:G1ReservePercent=15",
    "-XX:G1HeapWastePercent=5",
    "-XX:G1MixedGCCountTarget=4",
    "-XX:InitiatingHeapOccupancyPercent=15",
    "-XX:G1MixedGCLiveThresholdPercent=90",
    "-XX:G1RSetUpdatingPauseTimePercent=5",
    "-XX:SurvivorRatio=32",
    "-XX:+PerfDisableSharedMem",
    "-XX:MaxTenuringThreshold=1",
];

fn escape_argfile_arg(arg: &str) -> String {
    if arg.is_empty() || arg.contains([' ', '\t', '"']) {
        format!("\"{}\"", arg.replace('\\', "\\\\").replace('"', "\\\""))
    } else {
        arg.to_string()
    }
}

/// Reads a child stream line by line, appends it to the log file and emits it
/// to the frontend terminal.
fn spawn_output_reader<R: std::io::Read + Send + 'static>(
    reader: R,
    app: tauri::AppHandle,
    stream: &'static str,
    version_id: String,
    log: Arc<std::sync::Mutex<Option<fs::File>>>,
) {
    std::thread::spawn(move || {
        let mut buffered = BufReader::new(reader);
        let mut raw = Vec::new();
        // Read raw bytes and decode lossily. `lines()` stops for good at the
        // first invalid UTF-8 sequence (common on Windows with legacy code
        // pages), which silently killed the console and the log file.
        loop {
            raw.clear();
            match buffered.read_until(b'\n', &mut raw) {
                Ok(0) => break,
                Ok(_) => {
                    while matches!(raw.last(), Some(b'\n') | Some(b'\r')) {
                        raw.pop();
                    }
                    let line = String::from_utf8_lossy(&raw).to_string();
                    if let Ok(mut guard) = log.lock() {
                        if let Some(file) = guard.as_mut() {
                            let _ = writeln!(file, "{}", line);
                            let _ = file.flush();
                        }
                    }
                    let _ = app.emit(
                        "game-log",
                        serde_json::json!({
                            "version_id": version_id,
                            "stream": stream,
                            "line": line,
                        }),
                    );
                }
                Err(_) => break,
            }
        }
    });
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

fn hidden_command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    #[cfg_attr(not(target_os = "windows"), allow(unused_mut))]
    let mut command = Command::new(program);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    command
}

fn java_binary() -> PathBuf {
    let file = if cfg!(target_os = "windows") {
        "java.exe"
    } else {
        "java"
    };

    if let Ok(home) = std::env::var("JAVA_HOME") {
        if !home.trim().is_empty() {
            let candidate = Path::new(&home).join("bin").join(file);
            if candidate.exists() {
                return candidate;
            }
        }
    }

    // A GUI app on macOS/Linux often does not inherit the shell PATH, so try
    // the platform's registry of installed JDKs before giving up. Keep PATH
    // first when it works, because the user may have selected a version there.
    let path_candidate = PathBuf::from(file);
    if hidden_command(&path_candidate)
        .arg("-version")
        .output()
        .is_ok()
    {
        // Resolve to a concrete path so Settings can show/copy the real
        // binary instead of a bare "java".
        let which_cmd = if cfg!(target_os = "windows") {
            "where"
        } else {
            "which"
        };
        if let Ok(output) = hidden_command(which_cmd).arg(file).output() {
            if let Some(first) = String::from_utf8_lossy(&output.stdout).lines().next() {
                let resolved = first.trim();
                if !resolved.is_empty() {
                    return PathBuf::from(resolved);
                }
            }
        }
        return path_candidate;
    }

    #[cfg(target_os = "macos")]
    {
        if let Ok(output) = hidden_command("/usr/libexec/java_home").output() {
            let home = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !home.is_empty() {
                let candidate = Path::new(&home).join("bin").join(file);
                if candidate.exists() {
                    return candidate;
                }
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        for base in ["/usr/lib/jvm", "/usr/java", "/opt/java", "/opt/jdk"] {
            if let Ok(entries) = fs::read_dir(base) {
                for entry in entries.flatten() {
                    let candidate = entry.path().join("bin").join(file);
                    if candidate.exists() {
                        return candidate;
                    }
                }
            }
        }
    }

    #[cfg(target_os = "windows")]
    {
        for base in [
            r"C:\Program Files\Eclipse Adoptium",
            r"C:\Program Files\Java",
            r"C:\Program Files\Microsoft",
            r"C:\Program Files\Amazon Corretto",
        ] {
            if let Ok(entries) = fs::read_dir(base) {
                for entry in entries.flatten() {
                    let candidate = entry.path().join("bin").join(file);
                    if candidate.exists() {
                        return candidate;
                    }
                }
            }
        }
    }

    path_candidate
}

fn detect_java_major() -> Option<u32> {
    // Java detection spawns a JVM, which is slow on Windows (antivirus scans
    // each new process). Cache the answer briefly so startup's several checks
    // share one process instead of paying for each.
    static CACHE: std::sync::Mutex<Option<(std::time::Instant, Option<u32>)>> =
        std::sync::Mutex::new(None);
    const TTL: std::time::Duration = std::time::Duration::from_secs(30);
    if let Ok(guard) = CACHE.lock() {
        if let Some((at, value)) = *guard {
            if at.elapsed() < TTL {
                return value;
            }
        }
    }
    let detected = detect_java_major_uncached();
    if let Ok(mut guard) = CACHE.lock() {
        *guard = Some((std::time::Instant::now(), detected));
    }
    detected
}

fn detect_java_major_uncached() -> Option<u32> {
    let mut command = hidden_command(java_binary());
    command.arg("-version");
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    let output = command.output().ok()?;
    let text = format!(
        "{}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    java_major_version(&text)
}

fn emit_launch(app: &tauri::AppHandle, stage: &str, message: &str, percent: u8) {
    let _ = app.emit(
        "launch-progress",
        serde_json::json!({
            "stage": stage,
            "message": message,
            "percent": percent,
        }),
    );
}

/// Writes a launcher message to the in-app console. Keeping these lines in the
/// same event stream as the game output means the console is useful even when
/// the game fails before it can print anything.
fn emit_game_log(app: &tauri::AppHandle, version_id: &str, stream: &str, line: &str) {
    let _ = app.emit(
        "game-log",
        serde_json::json!({
            "version_id": version_id,
            "stream": stream,
            "line": line,
        }),
    );
}

#[tauri::command(rename_all = "snake_case")]
async fn game_status(state: tauri::State<'_, Arc<AppState>>) -> Result<Option<GameStatus>, String> {
    let slot = state
        .game
        .lock()
        .map_err(|_| "The launcher is busy. Try again.".to_string())?;
    Ok(slot.as_ref().map(|handle| GameStatus {
        version_id: handle.version_id.clone(),
        pid: handle.pid,
    }))
}

/// Ask the running game to close. The reaper thread still owns the child and
/// emits `game-exited`, so the UI clears the RUNNING state through the normal
/// path. There is deliberately no shell here.
#[tauri::command(rename_all = "snake_case")]
async fn stop_game(state: tauri::State<'_, Arc<AppState>>) -> Result<bool, String> {
    let pid = {
        let slot = state
            .game
            .lock()
            .map_err(|_| "The launcher is busy. Try again.".to_string())?;
        match slot.as_ref() {
            Some(handle) => handle.pid,
            None => return Ok(false),
        }
    };
    #[cfg(target_os = "windows")]
    let status = Command::new("taskkill")
        .args(["/PID", &pid.to_string(), "/T", "/F"])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();
    #[cfg(not(target_os = "windows"))]
    let status = Command::new("kill")
        .args(["-TERM", &pid.to_string()])
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status();
    match status {
        Ok(status) if status.success() => Ok(true),
        Ok(_) => Err("Minecraft had already closed.".to_string()),
        Err(error) => Err(format!("Could not stop Minecraft: {}", error)),
    }
}

/// Creates (if needed) and opens the logs folder. Opening from Rust bypasses
/// the frontend opener scope, which otherwise rejects arbitrary game paths.
#[tauri::command(rename_all = "snake_case")]
async fn open_logs_dir(
    state: tauri::State<'_, Arc<AppState>>,
    app: tauri::AppHandle,
) -> Result<String, String> {
    let game_dir = state.game_dir.read().await.clone();
    let logs = game_dir.join("logs");
    fs::create_dir_all(&logs).map_err(|e| format!("Could not create the logs folder: {}", e))?;
    app.opener()
        .open_path(logs.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("Could not open the logs folder: {}", e))?;
    Ok(logs.to_string_lossy().to_string())
}

/// Opens the game directory from the backend so the opener scope cannot block
/// a user-chosen folder.
#[tauri::command(rename_all = "snake_case")]
async fn open_game_dir(
    state: tauri::State<'_, Arc<AppState>>,
    app: tauri::AppHandle,
) -> Result<String, String> {
    let game_dir = state.game_dir.read().await.clone();
    fs::create_dir_all(&game_dir).map_err(|e| format!("Could not open the game folder: {}", e))?;
    app.opener()
        .open_path(game_dir.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("Could not open the game folder: {}", e))?;
    Ok(game_dir.to_string_lossy().to_string())
}

/// Opens one installed version's folder.
#[tauri::command(rename_all = "snake_case")]
async fn open_version_dir(
    state: tauri::State<'_, Arc<AppState>>,
    app: tauri::AppHandle,
    version_id: String,
) -> Result<String, String> {
    if !valid_version_id(&version_id) {
        return Err("Invalid version id.".to_string());
    }
    let game_dir = state.game_dir.read().await.clone();
    let dir = versions_dir(&game_dir).join(&version_id);
    fs::create_dir_all(&dir).map_err(|e| format!("Could not open the version folder: {}", e))?;
    app.opener()
        .open_path(dir.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("Could not open the version folder: {}", e))?;
    Ok(dir.to_string_lossy().to_string())
}

/// Folders the launcher is allowed to reveal. Keeping this a fixed list means
/// the frontend can offer shortcuts without being able to open arbitrary paths.
const OPENABLE_SUBDIRS: &[&str] = &[
    "saves",
    "screenshots",
    "resourcepacks",
    "shaderpacks",
    "logs",
    "mods",
    "config",
];

/// Creates and opens a well-known folder inside the game directory.
#[tauri::command(rename_all = "snake_case")]
async fn open_game_subdir(
    state: tauri::State<'_, Arc<AppState>>,
    app: tauri::AppHandle,
    subdir: String,
    version_id: Option<String>,
) -> Result<String, String> {
    let name = subdir.trim().to_ascii_lowercase();
    if !OPENABLE_SUBDIRS.contains(&name.as_str()) {
        return Err("That folder is not available.".to_string());
    }
    let game_dir = state.game_dir.read().await.clone();
    let base = match version_id {
        Some(version_id) if !version_id.trim().is_empty() => {
            if !valid_version_id(&version_id) {
                return Err("Invalid version id.".to_string());
            }
            let instance = instance_dir_for(&game_dir, &version_id);
            ensure_instance_dirs(&instance)?;
            instance
        }
        _ => game_dir.clone(),
    };
    let dir = base.join(&name);
    fs::create_dir_all(&dir).map_err(|e| format!("Could not create the folder: {}", e))?;
    app.opener()
        .open_path(dir.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("Could not open the folder: {}", e))?;
    Ok(dir.to_string_lossy().to_string())
}

/// Opens (creating it if needed) a version's per-instance directory.
#[tauri::command(rename_all = "snake_case")]
async fn open_instance_dir(
    state: tauri::State<'_, Arc<AppState>>,
    app: tauri::AppHandle,
    version_id: String,
) -> Result<String, String> {
    if !valid_version_id(&version_id) {
        return Err("Invalid version id.".to_string());
    }
    let game_dir = state.game_dir.read().await.clone();
    let dir = instance_dir_for(&game_dir, &version_id);
    ensure_instance_dirs(&dir)?;
    app.opener()
        .open_path(dir.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| format!("Could not open the instance folder: {}", e))?;
    Ok(dir.to_string_lossy().to_string())
}

/// Saves the in-app console to a timestamped file so users can share a crash
/// without hunting through the logs folder.
#[tauri::command(rename_all = "snake_case")]
async fn save_console_log(
    state: tauri::State<'_, Arc<AppState>>,
    content: String,
) -> Result<String, String> {
    if content.len() > 4_000_000 {
        return Err("The console log is too large to save.".to_string());
    }
    let game_dir = state.game_dir.read().await.clone();
    let logs = game_dir.join("logs");
    fs::create_dir_all(&logs).map_err(|e| format!("Could not create the logs folder: {}", e))?;
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0);
    let path = logs.join(format!("flint-console-{}.log", stamp));
    fs::write(&path, content).map_err(|e| format!("Could not save the console log: {}", e))?;
    Ok(path.to_string_lossy().to_string())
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
    // `inheritsFrom` is remote metadata and becomes a path component.
    if !valid_version_id(&base_id) {
        return Err(format!(
            "Version {} declares an invalid parent version.",
            version_id
        ));
    }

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
    if detail.logging.is_none() {
        // Loader profiles usually omit Mojang's logging block; inherit it so
        // Log4Shell protection and the expected Log4j config still apply.
        detail.logging = base.logging.clone();
    }
    // Libraries: start with the base, then let the loader override matching
    // Maven coordinates (group:artifact[:classifier]) as Mojang's launcher does.
    let mut libs: Vec<Library> = Vec::new();
    let mut positions: HashMap<String, usize> = HashMap::new();
    for lib in base
        .libraries
        .into_iter()
        .chain(detail.libraries.iter().cloned())
    {
        let key = library_identity(&lib);
        if let Some(index) = positions.get(&key).copied() {
            libs[index] = lib;
        } else {
            positions.insert(key, libs.len());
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
    /// The binary the launcher will actually run, so Settings can show it.
    pub binary: String,
}

/// Reads the machine's physical memory. Used to bound the RAM slider instead of
/// offering an impossible allocation. Falls back to a conservative 8 GB.
fn system_memory_mb() -> u64 {
    static CACHE: std::sync::OnceLock<u64> = std::sync::OnceLock::new();
    *CACHE.get_or_init(system_memory_mb_uncached)
}

fn system_memory_mb_uncached() -> u64 {
    #[cfg(target_os = "linux")]
    {
        if let Ok(text) = fs::read_to_string("/proc/meminfo") {
            for line in text.lines() {
                if let Some(rest) = line.strip_prefix("MemTotal:") {
                    if let Some(kb) = rest
                        .split_whitespace()
                        .next()
                        .and_then(|value| value.parse::<u64>().ok())
                    {
                        return (kb / 1024).max(1024);
                    }
                }
            }
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Ok(output) = hidden_command("sysctl").args(["-n", "hw.memsize"]).output() {
            if let Ok(text) = String::from_utf8(output.stdout) {
                if let Ok(bytes) = text.trim().parse::<u64>() {
                    return (bytes / (1024 * 1024)).max(1024);
                }
            }
        }
    }
    #[cfg(target_os = "windows")]
    {
        let mut command = hidden_command("powershell");
        command.args([
            "-NoProfile",
            "-Command",
            "(Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory",
        ]);
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
        if let Ok(output) = command.output() {
            if let Ok(text) = String::from_utf8(output.stdout) {
                if let Ok(bytes) = text.trim().parse::<u64>() {
                    return (bytes / (1024 * 1024)).max(1024);
                }
            }
        }
    }
    8192
}

#[tauri::command(rename_all = "snake_case")]
async fn system_memory() -> Result<u64, String> {
    Ok(system_memory_mb())
}

#[tauri::command(rename_all = "snake_case")]
async fn check_java_installed(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: Option<String>,
    force: Option<bool>,
) -> Result<JavaStatus, String> {
    if version_id
        .as_deref()
        .is_some_and(|id| !valid_version_id(id))
    {
        return Err("Invalid version id.".to_string());
    }
    let game_dir = state.game_dir.read().await.clone();
    let force = force.unwrap_or(false);
    let (required, detected) = tauri::async_runtime::spawn_blocking(move || {
        let required = match version_id {
            Some(id) => required_java_major(&game_dir, &id),
            None => DEFAULT_JAVA_MAJOR,
        };
        // “Check again” is an explicit user action: skip the 30s cache so a
        // just-installed Java runtime is detected immediately.
        let detected = if force {
            detect_java_major_uncached()
        } else {
            detect_java_major()
        };
        (required, detected)
    })
    .await
    .map_err(|e| e.to_string())?;
    Ok(JavaStatus {
        installed: detected.is_some_and(|major| major >= required),
        detected_major: detected,
        required_major: required,
        binary: java_binary().to_string_lossy().to_string(),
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

fn version_components(value: &str) -> Vec<u64> {
    value
        .split(|c: char| !c.is_ascii_digit())
        .filter(|part| !part.is_empty())
        .map(|part| part.parse::<u64>().unwrap_or(0))
        .collect()
}

fn compare_versions(a: &str, b: &str) -> std::cmp::Ordering {
    let left = version_components(a);
    let right = version_components(b);
    let length = left.len().max(right.len());
    for index in 0..length {
        let l = left.get(index).copied().unwrap_or(0);
        let r = right.get(index).copied().unwrap_or(0);
        match l.cmp(&r) {
            std::cmp::Ordering::Equal => {}
            other => return other,
        }
    }
    std::cmp::Ordering::Equal
}

fn rule_os_matches_for(os: &LibraryRuleOs, os_name: &str, arch: &str) -> bool {
    let name_ok = os.name.as_deref().map_or(true, |name| name == os_name);
    let arch_ok = os.arch.as_deref().map_or(true, |value| value == arch);
    let host = current_os_version();
    let version_ok = os.version.as_deref().map_or(true, |pattern| {
        if pattern.is_empty() {
            return true;
        }
        regex::Regex::new(pattern)
            .map(|regex| regex.is_match(&host))
            .unwrap_or(true)
    });
    let range_ok = os.version_range.as_ref().map_or(true, |range| {
        let min_ok = range.min.as_deref().map_or(true, |min| {
            compare_versions(&host, min) != std::cmp::Ordering::Less
        });
        let max_ok = range.max.as_deref().map_or(true, |max| {
            compare_versions(&host, max) != std::cmp::Ordering::Greater
        });
        min_ok && max_ok
    });
    name_ok && arch_ok && version_ok && range_ok
}

fn should_apply_library_for(lib: &Library, os_name: &str, arch: &str) -> bool {
    should_apply_library_with_features(lib, os_name, arch, &default_features())
}

fn should_apply_library_with_features(
    lib: &Library,
    os_name: &str,
    arch: &str,
    features: &HashMap<String, bool>,
) -> bool {
    let Some(rules) = &lib.rules else {
        return true;
    };
    // Mojang's rule algorithm starts disallowed: the first matching rule
    // decides, and a library with only `disallow` entries stays hidden unless
    // an `allow` rule also matches. This matters for loader metadata.
    let mut allow = false;
    for rule in rules {
        let os_match = rule
            .os
            .as_ref()
            .map_or(true, |os| rule_os_matches_for(os, os_name, arch));
        let features_match = rule.features.as_ref().map_or(true, |value| {
            value.as_object().is_none_or(|object| {
                object.iter().all(|(key, expected)| {
                    let expected = expected.as_bool().unwrap_or(false);
                    features.get(key).copied().unwrap_or(false) == expected
                })
            })
        });
        if os_match && features_match {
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

/// Group and artifact identify a dependency regardless of version, so a
/// loader's newer copy can replace the base game's copy instead of both being
/// put on the classpath.
fn library_identity(lib: &Library) -> String {
    let mut parts = lib.name.split(':');
    let group = parts.next().unwrap_or_default();
    let artifact = parts.next().unwrap_or_default();
    let _version = parts.next();
    let classifier = parts.next().unwrap_or_default();
    format!("{}:{}:{}", group, artifact, classifier)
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
    for part in [group, artifact, version] {
        if part.is_empty() || part.contains('/') || part.contains('\\') || part.contains("..") {
            return None;
        }
    }
    if classifier.is_some_and(|value| {
        value.is_empty() || value.contains('/') || value.contains('\\') || value.contains("..")
    }) {
        return None;
    }
    let mut file = format!("{}-{}", artifact, version);
    if let Some(c) = classifier {
        file.push_str(&format!("-{}", c));
    }
    file.push_str(".jar");
    safe_relative_path(&format!(
        "{}/{}/{}/{}",
        group.replace('.', "/"),
        artifact,
        version,
        file
    ))
    .map(|path| path.to_string_lossy().replace('\\', "/"))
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
    let raw = lib.natives.as_ref()?.get(&key)?;
    let classifiers = lib.downloads.as_ref()?.classifiers.as_ref()?;
    // Old metadata writes names like `natives-windows-${arch}`. Mojang
    // substitutes 64 for x86_64/arm64 and 32 for 32-bit x86.
    let resolved = raw.replace("${arch}", if current_arch() == "x86" { "32" } else { "64" });
    classifiers.get(&resolved).or_else(|| classifiers.get(raw))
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

fn default_features() -> HashMap<String, bool> {
    HashMap::new()
}

fn current_os_version() -> String {
    #[cfg(target_os = "windows")]
    {
        // Windows version rules only distinguish modern Windows from very old
        // releases. Every supported build is Windows 10 or newer, and a high
        // patch component satisfies `min` ranges while failing legacy `max`
        // ranges (which target pre-Windows-10 builds).
        "10.0.99999".to_string()
    }
    #[cfg(not(target_os = "windows"))]
    {
        String::new()
    }
}

fn json_rule_matches(rule: &Value, features: &HashMap<String, bool>) -> bool {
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
        if let Some(version) = os.get("version").and_then(|v| v.as_str()) {
            if !version.is_empty() {
                let host = current_os_version();
                let matches = regex::Regex::new(version)
                    .map(|pattern| pattern.is_match(&host))
                    .unwrap_or(false);
                if !matches {
                    return false;
                }
            }
        }
    }
    // Every feature the rule mentions must have the requested value. Rules
    // like `has_custom_resolution: true` should match only when the player
    // actually enabled a custom window size.
    if let Some(rule_features) = rule.get("features").and_then(|v| v.as_object()) {
        for (key, value) in rule_features {
            let expected = value.as_bool().unwrap_or(false);
            let actual = features.get(key).copied().unwrap_or(false);
            if actual != expected {
                return false;
            }
        }
    }
    true
}

fn collect_arg_values(args: &[Value], features: &HashMap<String, bool>, out: &mut Vec<String>) {
    for arg in args {
        match arg {
            Value::String(s) => out.push(s.clone()),
            Value::Object(obj) => {
                let allowed = match obj.get("rules").and_then(|r| r.as_array()) {
                    None => true,
                    Some(rules) => {
                        let mut allow = false;
                        for rule in rules {
                            if !json_rule_matches(rule, features) {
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
    collect_arg_values(&arguments.jvm, &default_features(), &mut values);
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

struct DlProgress {
    app: tauri::AppHandle,
    stage: String,
    label: String,
    /// Bytes already completed before this file.
    base: u64,
    /// Total bytes for the whole operation (0 = indeterminate).
    total: u64,
    /// When set, progress is aggregated across several parallel downloads.
    shared: Option<Arc<std::sync::atomic::AtomicU64>>,
}

async fn download_file(
    client: &reqwest::Client,
    url: &str,
    dest: &Path,
    expected_size: Option<u64>,
    expected_sha1: Option<&str>,
    progress: Option<&DlProgress>,
    control: Option<&DownloadControl>,
) -> Result<u64, String> {
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    if let Some(control) = control {
        control.gate().await?;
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
                        if let Some(progress) = progress {
                            if let Some(shared) = &progress.shared {
                                shared
                                    .fetch_add(metadata.len(), std::sync::atomic::Ordering::SeqCst);
                            }
                        }
                        return Ok(metadata.len());
                    }
                }
            } else {
                if let Some(progress) = progress {
                    if let Some(shared) = &progress.shared {
                        shared.fetch_add(metadata.len(), std::sync::atomic::Ordering::SeqCst);
                    }
                }
                return Ok(metadata.len());
            }
        }
    }

    // Write to a sibling temporary file and rename it into place, so an
    // interrupted download can never be mistaken for a finished file.
    let file_name = dest
        .file_name()
        .ok_or_else(|| format!("Invalid destination path: {}", dest.display()))?;
    let mut temp_name = file_name.to_os_string();
    temp_name.push(".part");
    let temp_path = dest.with_file_name(temp_name);

    let mut last_error = String::from("Download failed.");
    for attempt in 0..3u32 {
        if attempt > 0 {
            // Small, growing back-off for transient server/network errors.
            tokio::time::sleep(std::time::Duration::from_millis(700 * u64::from(attempt))).await;
        }
        match download_file_once(
            client,
            url,
            dest,
            &temp_path,
            expected_size,
            expected_sha1,
            progress,
            control,
        )
        .await
        {
            Ok(bytes) => return Ok(bytes),
            Err(error) => {
                // Keep a valid partial file so Stop/Resume and transient
                // network failures can continue with an HTTP Range request.
                // Only discard it when it is provably wrong.
                let corrupt = error.contains("integrity check")
                    || error.contains("wrong size")
                    || error.contains("larger than expected")
                    // A full disk leaves a truncated part file that can never
                    // resume to a valid download; drop it.
                    || error.to_ascii_lowercase().contains("no space left");
                if corrupt {
                    let _ = fs::remove_file(&temp_path);
                }
                if error == DOWNLOAD_CANCELLED {
                    return Err(error);
                }
                last_error = error;
            }
        }
    }
    Err(last_error)
}

async fn download_file_once(
    client: &reqwest::Client,
    url: &str,
    dest: &Path,
    temp_path: &Path,
    expected_size: Option<u64>,
    expected_sha1: Option<&str>,
    progress: Option<&DlProgress>,
    control: Option<&DownloadControl>,
) -> Result<u64, String> {
    if let Some(control) = control {
        control.gate().await?;
    }
    use sha1::{Digest, Sha1};

    // Resume a previous `.part` when the server supports Range. The hash is
    // rebuilt from the bytes already on disk so integrity checks still cover
    // the whole file.
    let mut resume_from = fs::metadata(temp_path)
        .ok()
        .filter(|metadata| metadata.is_file())
        .map(|metadata| metadata.len())
        .unwrap_or(0);
    if expected_size.is_some_and(|size| resume_from > size) {
        let _ = fs::remove_file(temp_path);
        resume_from = 0;
    }

    let mut hasher = Sha1::new();
    let mut downloaded: u64 = 0;
    if resume_from > 0 {
        let mut existing = fs::File::open(temp_path).map_err(|e| e.to_string())?;
        let mut buffer = [0u8; 64 * 1024];
        loop {
            let read = existing.read(&mut buffer).map_err(|e| e.to_string())?;
            if read == 0 {
                break;
            }
            hasher.update(&buffer[..read]);
            downloaded += read as u64;
        }
        if downloaded != resume_from {
            let _ = fs::remove_file(temp_path);
            hasher = Sha1::new();
            downloaded = 0;
            resume_from = 0;
        }
    }

    let mut complete_partial =
        resume_from > 0 && expected_size.is_some_and(|size| resume_from == size);
    let mut response = if complete_partial {
        None
    } else {
        let mut request = client.get(url);
        if resume_from > 0 {
            request = request.header(reqwest::header::RANGE, format!("bytes={}-", resume_from));
        }
        let response = request
            .send()
            .await
            .map_err(|e| format!("Download failed for {}: {}", url, e))?;
        // A 416 means the server has nothing past our offset, so the existing
        // .part already holds the whole file. Without this the retry loop keeps
        // sending the same unsatisfiable Range request and never finishes.
        if response.status() == reqwest::StatusCode::RANGE_NOT_SATISFIABLE && resume_from > 0 {
            complete_partial = true;
            None
        } else {
            Some(
                response
                    .error_for_status()
                    .map_err(|e| format!("Download failed for {}: {}", url, e))?,
            )
        }
    };

    let mut output = if complete_partial {
        None
    } else {
        let resumed = response
            .as_ref()
            .is_some_and(|response| response.status() == reqwest::StatusCode::PARTIAL_CONTENT);
        if resume_from > 0 && resumed {
            if let Some(progress) = progress {
                if let Some(shared) = &progress.shared {
                    shared.fetch_add(resume_from, std::sync::atomic::Ordering::SeqCst);
                }
            }
            Some(
                fs::OpenOptions::new()
                    .append(true)
                    .open(temp_path)
                    .map_err(|e| e.to_string())?,
            )
        } else {
            // A fresh download, or the server ignored the Range header.
            hasher = Sha1::new();
            downloaded = 0;
            Some(fs::File::create(temp_path).map_err(|e| e.to_string())?)
        }
    };

    let mut last_emit = std::time::Instant::now();

    loop {
        if let Some(control) = control {
            control.gate().await?;
        }
        // A connection that stops sending data must not hang the installer
        // forever. Abort after a minute without a chunk and let the retry
        // wrapper try again.
        let chunk = match response.as_mut() {
            Some(response) => {
                tokio::time::timeout(std::time::Duration::from_secs(60), response.chunk())
                    .await
                    .map_err(|_| format!("Download stalled for {}: no data for 60 seconds.", url))?
                    .map_err(|e| format!("Download failed for {}: {}", url, e))?
            }
            None => None,
        };
        let Some(chunk) = chunk else {
            break;
        };
        if let Some(output) = output.as_mut() {
            output
                .write_all(&chunk)
                .map_err(|e| format!("Could not write {}: {}", temp_path.display(), e))?;
        }
        hasher.update(&chunk);
        downloaded += chunk.len() as u64;
        if expected_size.is_some_and(|size| downloaded > size) {
            return Err(format!(
                "Downloaded file is larger than expected (limit {} bytes).",
                expected_size.unwrap_or_default()
            ));
        }
        if let Some(progress) = progress {
            // Always count the bytes so the bar stays proportional; only the
            // UI event is throttled. Counting inside the throttle made the
            // asset phase (many tiny files) crawl and then jump to 100%.
            let reported = if let Some(shared) = &progress.shared {
                shared.fetch_add(chunk.len() as u64, std::sync::atomic::Ordering::SeqCst)
                    + chunk.len() as u64
            } else {
                downloaded
            };
            if last_emit.elapsed().as_millis() >= 90 {
                last_emit = std::time::Instant::now();
                emit_install(
                    &progress.app,
                    &progress.stage,
                    progress.label.clone(),
                    progress.base + reported,
                    progress.total,
                );
            }
        }
    }
    if let Some(output) = output.as_mut() {
        output.flush().map_err(|e| e.to_string())?;
    }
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

    finish_download(temp_path, dest)?;
    Ok(downloaded)
}

fn emit_install(app: &tauri::AppHandle, stage: &str, message: String, current: u64, total: u64) {
    let percent = security::clamp_percent(current, total);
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
    install_version_inner(state, app, version_id, false).await
}

async fn install_version_inner(
    state: tauri::State<'_, Arc<AppState>>,
    app: tauri::AppHandle,
    version_id: String,
    force_repair: bool,
) -> Result<String, String> {
    // A new install starts with a clean pause/stop state. Nested installs
    // (a loader installing its base game) share the outer scope through
    // install_version_core instead of taking a second guard.
    let state_ref = state.inner().clone();
    let _install_guard = state_ref.try_begin_install()?;
    install_version_core(state, app, version_id, force_repair).await
}

async fn install_version_core(
    state: tauri::State<'_, Arc<AppState>>,
    app: tauri::AppHandle,
    version_id: String,
    force_repair: bool,
) -> Result<String, String> {
    let game_dir = state.game_dir.read().await.clone();
    let http = state.http.clone();
    let download = state.download.clone();

    if !valid_version_id(&version_id) {
        return Err("Invalid version id.".to_string());
    }

    // An install that already succeeded is not a redownload: reuse what is
    // already on disk (version JSON, client jar, asset index). Repair forces
    // re-verification in place.
    if !force_repair && is_version_installed(state.clone(), version_id.clone()).await? {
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
    let asset_index_id = safe_file_component(&asset_index.id)
        .ok_or_else(|| "Invalid asset index id.".to_string())?;
    let idx_path = idx_dir.join(format!("{}.json", asset_index_id));
    emit_install(&app, "assets", "Downloading asset index…".to_string(), 0, 1);
    download_file(
        &http,
        &asset_index.url,
        &idx_path,
        Some(asset_index.size),
        Some(&asset_index.sha1),
        None,
        Some(&download),
    )
    .await?;

    // Download Log4j config if present (security + correct log format).
    if let Some(logging) = &detail.logging {
        if let Some(client) = &logging.client {
            if let Some(file) = &client.file {
                if let Some(log_id) = safe_file_component(&file.id) {
                    let log_dir = assets_dir(&game_dir).join("log_configs");
                    fs::create_dir_all(&log_dir).map_err(|e| e.to_string())?;
                    let log_path = log_dir.join(log_id);
                    // We pass -Dlog4j.configurationFile at launch, so a failed
                    // download must not be ignored. `download_file` verifies an
                    // existing copy by SHA-1/size and re-downloads when corrupt.
                    download_file(
                        &http,
                        &file.url,
                        &log_path,
                        Some(file.size),
                        Some(&file.sha1),
                        None,
                        Some(&download),
                    )
                    .await?;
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
        // The hash becomes a folder and file name: only accept real digests.
        if !is_sha1_hex(hash) {
            continue;
        }
        if !seen_assets.insert(hash.to_string()) {
            continue;
        }
        let prefix = hash[..2].to_string();
        let size = object
            .get("size")
            .and_then(|value| value.as_u64())
            .unwrap_or(0);
        asset_objects.push((hash.to_string(), prefix, size));
    }

    // 3. Compute total work in bytes so the bar reflects the whole download
    // instead of jumping around with the file count.
    let libraries: Vec<&Library> = detail
        .libraries
        .iter()
        .filter(|lib| library_applies(lib))
        .collect();
    let mut total: u64 = asset_index.size.saturating_add(client.size);
    for lib in &libraries {
        if let Some(artifact) = lib
            .downloads
            .as_ref()
            .and_then(|downloads| downloads.artifact.as_ref())
        {
            total = total.saturating_add(artifact.size);
        }
        if let Some(native) = old_native_classifier(lib) {
            total = total.saturating_add(native.size);
        }
    }
    for (_hash, _prefix, size) in &asset_objects {
        total = total.saturating_add(*size);
    }
    let mut done: u64 = asset_index.size;

    // 4. Client JAR
    emit_install(
        &app,
        "client",
        "Downloading Minecraft client…".to_string(),
        done,
        total,
    );
    let jar = ver_dir.join(format!("{}.jar", version_id));
    done += download_file(
        &http,
        &client.url,
        &jar,
        Some(client.size),
        Some(&client.sha1),
        Some(&DlProgress {
            app: app.clone(),
            stage: "client".to_string(),
            label: "Downloading Minecraft client…".to_string(),
            base: done,
            total,
            shared: None,
        }),
        Some(&download),
    )
    .await?;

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
            let Some(destination) = safe_library_path(&lib_dir, &artifact.path) else {
                return Err(format!("Unsafe library path: {}", artifact.path));
            };
            done += download_file(
                &http,
                &artifact.url,
                &destination,
                Some(artifact.size),
                Some(&artifact.sha1),
                Some(&DlProgress {
                    app: app.clone(),
                    stage: "libraries".to_string(),
                    label: "Downloading libraries…".to_string(),
                    base: done,
                    total,
                    shared: None,
                }),
                Some(&download),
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
        }

        // Older metadata stores natives in a separate classifier map. Those
        // versions expect the files at the root of the natives folder.
        if let Some(native_download) = old_native_classifier(lib) {
            let Some(destination) = safe_library_path(&lib_dir, &native_download.path) else {
                return Err(format!("Unsafe library path: {}", native_download.path));
            };
            done += download_file(
                &http,
                &native_download.url,
                &destination,
                Some(native_download.size),
                Some(&native_download.sha1),
                Some(&DlProgress {
                    app: app.clone(),
                    stage: "libraries".to_string(),
                    label: "Downloading libraries…".to_string(),
                    base: done,
                    total,
                    shared: None,
                }),
                Some(&download),
            )
            .await?;
            extract_natives(&destination, &natives_dir)?;
        }

        if index % 8 == 0 || index + 1 == libraries.len() {
            emit_install(
                &app,
                "libraries",
                format!("Downloading libraries ({}/{})", index + 1, libraries.len()),
                done,
                total,
            );
        }
    }

    // 6. Download individual assets, eight at a time. A single missing sound
    // or language file shouldn't kill the install, but a large number of
    // failures means the install is broken.
    //
    // Accounting: `total` already includes every asset's real size. We advance
    // `asset_bytes_done` only for files that finished successfully, weighted by
    // their advertised size. Failed attempts never inflate the counter, retry
    // bytes are not double counted, stale per-file "(x/y)" snapshots are not
    // emitted, and `current` is monotonic; it reaches `total` only at `done`.
    let obj_root = assets.join("objects");
    let mut asset_failures = 0u64;
    let mut tasks: tokio::task::JoinSet<(u64, Result<u64, String>)> = tokio::task::JoinSet::new();
    let mut next_asset = 0usize;
    let mut completed_assets = 0usize;
    let mut asset_bytes_done = 0u64;
    let total_assets = asset_objects.len();
    let concurrency = 8usize;
    emit_install(
        &app,
        "assets",
        format!("Downloading assets (0/{})", total_assets),
        done,
        total,
    );
    loop {
        if download.is_cancelled() {
            tasks.abort_all();
            break;
        }
        while tasks.len() < concurrency && next_asset < asset_objects.len() {
            let (hash, prefix, size) = asset_objects[next_asset].clone();
            next_asset += 1;
            let destination = obj_root.join(&prefix).join(&hash);
            let url = format!(
                "https://resources.download.minecraft.net/{}/{}",
                prefix, hash
            );
            let client = http.clone();
            let control = download.clone();
            tasks.spawn(async move {
                let result = download_file(
                    &client,
                    &url,
                    &destination,
                    Some(size),
                    Some(&hash),
                    None,
                    Some(&control),
                )
                .await;
                (size, result)
            });
        }
        if tasks.is_empty() {
            break;
        }
        if let Some(joined) = tasks.join_next().await {
            match joined {
                Ok((size, Ok(_))) => {
                    asset_bytes_done = security::checked_add(asset_bytes_done, size);
                }
                Ok((_size, Err(_))) => {
                    asset_failures += 1;
                }
                Err(_) => {
                    asset_failures += 1;
                }
            }
            completed_assets += 1;
            let current = security::checked_add(done, asset_bytes_done).min(total);
            emit_install(
                &app,
                "assets",
                format!("Downloading assets ({}/{})", completed_assets, total_assets),
                current,
                total,
            );
        }
    }

    if download.is_cancelled() {
        return Err(DOWNLOAD_CANCELLED.to_string());
    }
    // Every asset in Mojang's index must be present. A partial install would
    // leave missing sounds or languages while reporting success.
    if asset_failures > 0 {
        return Err(format!(
            "Installation stopped: {} asset file(s) could not be downloaded. Nothing was written as installed; try again.",
            asset_failures
        ));
    }

    // 7. Pre-1.6 versions read a flat `assets/<name>/...` tree instead of the
    // hashed object store. Build a virtual copy from the index.
    if matches!(detail.assets.as_deref(), Some("legacy") | Some("pre-1.6")) {
        let name = detail.assets.clone().unwrap_or_default();
        let virtual_dir = assets.join("virtual").join(&name);
        for (object_name, object) in objects {
            let Some(hash) = object.get("hash").and_then(|value| value.as_str()) else {
                continue;
            };
            if !is_sha1_hex(hash) {
                continue;
            }
            let prefix = &hash[..2];
            let source = obj_root.join(prefix).join(hash);
            if !source.exists() {
                continue;
            }
            let Some(relative) = safe_relative_path(object_name) else {
                continue;
            };
            let destination = virtual_dir.join(relative);
            if destination.exists() {
                continue;
            }
            if let Some(parent) = destination.parent() {
                let _ = fs::create_dir_all(parent);
            }
            if fs::hard_link(&source, &destination).is_err() {
                let _ = fs::copy(&source, &destination);
            }
        }
    }

    // Write the version JSON last, so a partial download never looks installed.
    if download.is_cancelled() {
        return Err(DOWNLOAD_CANCELLED.to_string());
    }
    // Write version metadata atomically so a crash can't leave a truncated
    // JSON that still counts as installed.
    let json_tmp = ver_dir.join(format!("{}.json.tmp", version_id));
    fs::write(&json_tmp, &raw_json).map_err(|e| e.to_string())?;
    finish_download(&json_tmp, &ver_dir.join(format!("{}.json", version_id)))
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

/// Re-runs installation without trusting the current on-disk state, to recover
/// from partial or corrupt downloads. The download layer still skips files
/// whose size + hash already match, and shared libraries/assets are reused.
#[tauri::command(rename_all = "snake_case")]
async fn repair_version(
    state: tauri::State<'_, Arc<AppState>>,
    app: tauri::AppHandle,
    version_id: String,
) -> Result<String, String> {
    if !valid_version_id(&version_id) {
        return Err("Invalid version id.".to_string());
    }

    // Loader installations are reinstalled in place through their loader
    // pipeline. Never delete a working version first; missing or corrupt files
    // are re-downloaded, verified cached files are reused.
    if let Some((base_version, loader_type, loader_version)) = parse_loader_version_id(&version_id)
    {
        // Confirm this folder really is that loader profile when possible.
        return install_loader_version(
            state,
            app,
            version_id,
            base_version,
            loader_type,
            loader_version,
        )
        .await;
    }

    install_version_inner(state, app, version_id, true).await
}

/// Pauses the active installation between chunks. Files already downloaded
/// are kept, so resuming picks up where it left off.
#[tauri::command(rename_all = "snake_case")]
async fn pause_install(state: tauri::State<'_, Arc<AppState>>) -> Result<(), String> {
    state.download.pause();
    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
async fn resume_install(state: tauri::State<'_, Arc<AppState>>) -> Result<(), String> {
    state.download.resume();
    Ok(())
}

/// Stops the active installation. The installer removes its temporary files
/// and returns without writing the version JSON, so the version stays marked
/// as not installed.
#[tauri::command(rename_all = "snake_case")]
async fn cancel_install(state: tauri::State<'_, Arc<AppState>>) -> Result<(), String> {
    state.download.cancel();
    Ok(())
}

/// Removes an installed version folder. Shared libraries and assets are kept
/// because other versions rely on them.
#[tauri::command(rename_all = "snake_case")]
async fn uninstall_version(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: String,
    delete_instance: Option<bool>,
) -> Result<(), String> {
    if !valid_version_id(&version_id) {
        return Err("Invalid version id.".to_string());
    }
    {
        let slot = state
            .game
            .lock()
            .map_err(|_| "The launcher is busy. Try again.".to_string())?;
        if slot
            .as_ref()
            .is_some_and(|handle| handle.version_id == version_id)
        {
            return Err("Close Minecraft before uninstalling this version.".to_string());
        }
    }
    let game_dir = state.game_dir.read().await.clone();
    let dir = versions_dir(&game_dir).join(&version_id);
    if dir.exists() {
        fs::remove_dir_all(&dir)
            .map_err(|e| format!("Could not remove {}: {}", dir.display(), e))?;
    }
    // Worlds, mods and configs live in the per-version instance folder. They
    // are only deleted when the player explicitly asked for it in the
    // confirmation dialog; otherwise they survive a reinstall.
    if delete_instance.unwrap_or(false) {
        let instance = instance_dir_for(&game_dir, &version_id);
        if instance.exists() {
            fs::remove_dir_all(&instance).map_err(|e| {
                format!(
                    "The version was removed, but {} could not be deleted: {}",
                    instance.display(),
                    e
                )
            })?;
        }
    }
    Ok(())
}

// -----------------------------------------------------------------------------
// Mods (Modrinth)
// -----------------------------------------------------------------------------

#[derive(Debug, Serialize, Clone)]
pub struct ModHit {
    pub source: String,
    pub id: String,
    pub name: String,
    pub description: String,
    pub icon_url: Option<String>,
    pub downloads: u64,
    pub author: String,
    pub categories: Vec<String>,
}

#[derive(Debug, Serialize, Clone)]
pub struct ModFile {
    pub url: String,
    pub filename: String,
    pub size: u64,
    pub sha1: Option<String>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ModDependency {
    /// Modrinth project id. May be empty when the API only returned a
    /// version id; it is resolved before the dependency is installed.
    pub project_id: String,
    /// Exact version the author asked for, when provided.
    pub version_id: Option<String>,
    /// `required`, `optional`, `incompatible`, or `embedded`.
    pub dependency_type: String,
}

#[derive(Debug, Serialize, Clone)]
pub struct ModVersion {
    pub id: String,
    pub project_id: String,
    pub name: String,
    pub version_number: String,
    /// `release`, `beta`, or `alpha`.
    pub version_type: String,
    pub game_versions: Vec<String>,
    pub loaders: Vec<String>,
    pub file: ModFile,
    /// Required dependency projects.
    pub required: Vec<ModDependency>,
    pub date_published: String,
    pub downloads: u64,
}

#[derive(Debug, Serialize, Clone, Default)]
pub struct ModInstallReport {
    /// Files installed for the selected project (newest first).
    pub files: Vec<String>,
    /// Files installed for required dependencies.
    pub dependencies: Vec<String>,
    /// Required dependencies that were already present and were reused.
    pub skipped: Vec<String>,
}

#[derive(Debug, Serialize, Clone)]
pub struct ModVersionSummary {
    pub id: String,
    pub name: String,
    pub version_number: String,
    pub version_type: String,
    pub game_versions: Vec<String>,
    pub loaders: Vec<String>,
    pub downloads: u64,
    pub date_published: String,
    pub file_name: String,
    pub file_size: u64,
    pub required: Vec<ModDependency>,
}

#[derive(Debug, Serialize, Clone)]
pub struct ModProjectDetail {
    pub id: String,
    pub slug: String,
    pub title: String,
    pub description: String,
    pub body: String,
    pub icon_url: Option<String>,
    pub downloads: u64,
    pub followers: u64,
    pub author: String,
    pub categories: Vec<String>,
    pub loaders: Vec<String>,
    pub game_versions: Vec<String>,
    pub project_type: String,
    pub client_side: String,
    pub server_side: String,
    pub source_url: String,
    pub license: String,
    /// Gallery image URLs (first one is usually the banner).
    pub gallery: Vec<String>,
    /// Direct Modrinth page for the project.
    pub page_url: String,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct ModEntry {
    pub file_name: String,
    pub name: String,
    pub size: u64,
    pub enabled: bool,
    /// Modrinth project id, when known.
    #[serde(default)]
    pub project_id: Option<String>,
    /// Provider version id, when known.
    #[serde(default)]
    pub version_id: Option<String>,
    #[serde(default)]
    pub version_number: Option<String>,
    /// `modrinth` or `local`.
    #[serde(default)]
    pub source: String,
    #[serde(default)]
    pub title: Option<String>,
    #[serde(default)]
    pub icon_url: Option<String>,
    #[serde(default)]
    pub update_available: bool,
    #[serde(default)]
    pub description: Option<String>,
    /// True when this file was pulled in automatically as a required
    /// dependency of another mod.
    #[serde(default)]
    pub installed_as_dependency: bool,
}

fn mods_dir(game_dir: &Path, version_id: &str) -> PathBuf {
    instance_dir_for(game_dir, version_id).join("mods")
}

fn safe_file_name(name: &str) -> String {
    Path::new(name)
        .file_name()
        .map(|value| value.to_string_lossy().to_string())
        .unwrap_or_else(|| "mod.jar".to_string())
}

#[tauri::command(rename_all = "snake_case")]
async fn search_mods(
    state: tauri::State<'_, Arc<AppState>>,
    query: String,
    game_version: String,
    loader: String,
    offset: Option<u32>,
    sort: Option<String>,
    category: Option<String>,
) -> Result<Vec<ModHit>, String> {
    let offset = offset.unwrap_or(0);
    let sort = sort.unwrap_or_else(|| "relevance".to_string());
    let sort = match sort.as_str() {
        "downloads" | "follows" | "newest" | "updated" | "relevance" => sort,
        _ => "relevance".to_string(),
    };
    // Modrinth search. Facets match this Minecraft version + loader.
    let mut facets: Vec<Vec<String>> = vec![vec!["project_type:mod".to_string()]];
    if !game_version.is_empty() {
        facets.push(vec![format!("versions:{}", game_version)]);
    }
    if !loader.is_empty() && loader != "vanilla" {
        facets.push(vec![format!("categories:{}", loader)]);
    }
    if let Some(category) = category.as_deref().map(str::trim).filter(|c| !c.is_empty()) {
        let category = if category == "optimization" {
            // Modrinth renamed the optimization category to "performance";
            // accept both so older filter chips still work.
            "performance"
        } else {
            category
        };
        facets.push(vec![format!("categories:{}", category)]);
    }
    let facets_json = serde_json::to_string(&facets).map_err(|e| e.to_string())?;
    let mut url =
        reqwest::Url::parse("https://api.modrinth.com/v2/search").map_err(|e| e.to_string())?;
    {
        let mut params = url.query_pairs_mut();
        params.append_pair("query", &query);
        params.append_pair("facets", &facets_json);
        params.append_pair("limit", "20");
        params.append_pair("offset", &offset.to_string());
        params.append_pair("index", &sort);
    }
    let text = state
        .http
        .get(url)
        .header(
            "User-Agent",
            format!(
                "FlintLauncher/{} (github.com/hasaanamerravid-source/FlintLauncher)",
                env!("CARGO_PKG_VERSION")
            ),
        )
        .send()
        .await
        .map_err(|e| format!("Could not reach Modrinth: {}", e))?
        .error_for_status()
        .map_err(|e| format!("Modrinth returned an error: {}", e))?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    let parsed: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for hit in parsed
        .get("hits")
        .and_then(|hits| hits.as_array())
        .into_iter()
        .flatten()
    {
        out.push(ModHit {
            source: "modrinth".to_string(),
            id: hit
                .get("project_id")
                .and_then(|value| value.as_str())
                .unwrap_or_default()
                .to_string(),
            name: hit
                .get("title")
                .and_then(|value| value.as_str())
                .unwrap_or("Unnamed mod")
                .to_string(),
            description: hit
                .get("description")
                .and_then(|value| value.as_str())
                .unwrap_or_default()
                .to_string(),
            icon_url: hit
                .get("icon_url")
                .and_then(|value| value.as_str())
                .filter(|value| !value.is_empty())
                .map(|value| value.to_string()),
            downloads: hit
                .get("downloads")
                .and_then(|value| value.as_u64())
                .unwrap_or(0),
            author: hit
                .get("author")
                .and_then(|value| value.as_str())
                .unwrap_or("Unknown")
                .to_string(),
            categories: hit
                .get("categories")
                .and_then(|value| value.as_array())
                .into_iter()
                .flatten()
                .filter_map(|value| value.as_str())
                .map(|value| value.to_string())
                .collect(),
        });
    }
    Ok(out)
}

async fn modrinth_versions_for(
    client: &reqwest::Client,
    project_id: &str,
    game_version: &str,
    loader: &str,
) -> Result<Vec<Value>, String> {
    let mut url = reqwest::Url::parse(&format!(
        "https://api.modrinth.com/v2/project/{}/version",
        project_id
    ))
    .map_err(|e| e.to_string())?;
    {
        let mut params = url.query_pairs_mut();
        if !game_version.is_empty() {
            params.append_pair("game_versions", &format!("[\"{}\"]", game_version));
        }
        if !loader.is_empty() && loader != "vanilla" {
            params.append_pair("loaders", &format!("[\"{}\"]", loader));
        }
    }
    let text = client
        .get(url)
        .header(
            "User-Agent",
            format!("FlintLauncher/{}", env!("CARGO_PKG_VERSION")),
        )
        .send()
        .await
        .map_err(|e| format!("Could not reach Modrinth: {}", e))?
        .error_for_status()
        .map_err(|e| format!("Modrinth returned an error: {}", e))?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    let parsed: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    Ok(parsed.as_array().cloned().unwrap_or_default())
}

fn mod_version_from_json(version: &Value) -> Option<ModVersion> {
    let file = version
        .get("files")
        .and_then(|files| files.as_array())
        .and_then(|files| {
            files
                .iter()
                .find(|file| file.get("primary").and_then(|p| p.as_bool()) == Some(true))
                .or_else(|| files.first())
        })?;
    let mut required: Vec<ModDependency> = Vec::new();
    for dependency in version
        .get("dependencies")
        .and_then(|dependencies| dependencies.as_array())
        .into_iter()
        .flatten()
    {
        let dependency_type = dependency
            .get("dependency_type")
            .and_then(|value| value.as_str())
            .unwrap_or("required");
        // Only required dependencies are pulled in automatically. Optional,
        // embedded, and incompatible entries are surfaced in the UI instead.
        if dependency_type != "required" {
            continue;
        }
        let project_id = dependency
            .get("project_id")
            .and_then(|value| value.as_str())
            .unwrap_or_default()
            .to_string();
        let version_id = dependency
            .get("version_id")
            .and_then(|value| value.as_str())
            .filter(|value| !value.is_empty())
            .map(|value| value.to_string());
        // A dependency must name at least one of project/version; Modrinth
        // occasionally returns entries that only carry a version id.
        if project_id.is_empty() && version_id.is_none() {
            continue;
        }
        if !project_id.is_empty()
            && required
                .iter()
                .any(|existing| existing.project_id == project_id)
        {
            continue;
        }
        required.push(ModDependency {
            project_id,
            version_id,
            dependency_type: dependency_type.to_string(),
        });
    }
    Some(ModVersion {
        id: version
            .get("id")
            .and_then(|value| value.as_str())
            .unwrap_or_default()
            .to_string(),
        project_id: version
            .get("project_id")
            .and_then(|value| value.as_str())
            .unwrap_or_default()
            .to_string(),
        name: version
            .get("name")
            .and_then(|value| value.as_str())
            .unwrap_or("Mod")
            .to_string(),
        version_number: version
            .get("version_number")
            .and_then(|value| value.as_str())
            .unwrap_or_default()
            .to_string(),
        version_type: version
            .get("version_type")
            .and_then(|value| value.as_str())
            .unwrap_or("release")
            .to_string(),
        game_versions: version
            .get("game_versions")
            .and_then(|value| value.as_array())
            .into_iter()
            .flatten()
            .filter_map(|value| value.as_str())
            .map(|value| value.to_string())
            .collect(),
        loaders: version
            .get("loaders")
            .and_then(|value| value.as_array())
            .into_iter()
            .flatten()
            .filter_map(|value| value.as_str())
            .map(|value| value.to_string())
            .collect(),
        file: ModFile {
            url: file
                .get("url")
                .and_then(|value| value.as_str())
                .unwrap_or_default()
                .to_string(),
            filename: mod_file_name(
                file.get("filename")
                    .and_then(|value| value.as_str())
                    .unwrap_or("mod.jar"),
            ),
            size: file
                .get("size")
                .and_then(|value| value.as_u64())
                .unwrap_or(0),
            sha1: file
                .get("hashes")
                .and_then(|hashes| hashes.get("sha1"))
                .and_then(|value| value.as_str())
                .map(|value| value.to_string()),
        },
        required,
        date_published: version
            .get("date_published")
            .and_then(|value| value.as_str())
            .unwrap_or_default()
            .to_string(),
        downloads: version
            .get("downloads")
            .and_then(|value| value.as_u64())
            .unwrap_or(0),
    })
}

/// Fetch one Modrinth version by id.
async fn modrinth_version_by_id(
    client: &reqwest::Client,
    version_id: &str,
) -> Result<Option<ModVersion>, String> {
    let url = format!("https://api.modrinth.com/v2/version/{}", version_id);
    let text = client
        .get(url)
        .header(
            "User-Agent",
            format!("FlintLauncher/{}", env!("CARGO_PKG_VERSION")),
        )
        .send()
        .await
        .map_err(|e| format!("Could not reach Modrinth: {}", e))?
        .error_for_status()
        .map_err(|e| format!("Modrinth returned an error: {}", e))?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    let value: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    Ok(mod_version_from_json(&value))
}

/// Latest matching version for a project (used for required dependencies).
async fn latest_modrinth_version(
    client: &reqwest::Client,
    project_id: &str,
    game_version: &str,
    loader: &str,
) -> Result<Option<ModVersion>, String> {
    let versions = modrinth_versions_for(client, project_id, game_version, loader).await?;
    // Prefer a stable release; fall back to the newest version only when the
    // project has no release builds for this game version/loader.
    let chosen = versions
        .iter()
        .find(|version| {
            version.get("version_type").and_then(|value| value.as_str()) == Some("release")
        })
        .or_else(|| versions.first());
    Ok(chosen.and_then(mod_version_from_json))
}

// ---- per-instance mod library with local metadata, updates, safety scan ----

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct ModMeta {
    /// Actual current file name in `mods/` (`.jar` or `.jar.disabled`).
    file_name: String,
    /// Base `.jar` name used when enabled (without `.disabled`).
    base_name: String,
    project_id: Option<String>,
    version_id: Option<String>,
    version_number: Option<String>,
    /// `modrinth` or `local`.
    source: String,
    title: Option<String>,
    icon_url: Option<String>,
    description: Option<String>,
    game_version: Option<String>,
    loader: Option<String>,
    #[serde(default)]
    required: Vec<String>,
    #[serde(default)]
    installed_as_dependency: bool,
    sha1: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
struct ModRegistry {
    #[serde(default)]
    mods: Vec<ModMeta>,
}

fn registry_path(dir: &Path) -> PathBuf {
    dir.join("flint-mods.json")
}

fn read_registry(dir: &Path) -> ModRegistry {
    fs::read_to_string(registry_path(dir))
        .ok()
        .and_then(|text| serde_json::from_str::<ModRegistry>(&text).ok())
        .unwrap_or_default()
}

fn write_registry(dir: &Path, registry: &ModRegistry) {
    let _ = fs::create_dir_all(dir);
    if let Ok(json) = serde_json::to_string_pretty(registry) {
        let tmp = registry_path(dir).with_extension("json.tmp");
        if fs::write(&tmp, json).is_ok() {
            let _ = finish_download(&tmp, &registry_path(dir));
        }
    }
}

fn mod_file_name(name: &str) -> String {
    let safe = safe_file_name(name);
    if safe.to_lowercase().ends_with(".jar") {
        safe
    } else {
        format!("{}.jar", safe)
    }
}

fn valid_mod_file_name(file_name: &str) -> bool {
    let safe = safe_file_name(file_name);
    safe == file_name
        && (file_name.ends_with(".jar") || file_name.ends_with(".jar.disabled"))
        && !file_name.contains("..")
        && !file_name.starts_with('.')
}

fn base_jar_name(file_name: &str) -> String {
    file_name.trim_end_matches(".disabled").to_string()
}

fn sha1_file_hex(path: &Path) -> Option<String> {
    let bytes = fs::read(path).ok()?;
    Some(sha1_hex(&bytes))
}

#[tauri::command(rename_all = "snake_case")]
async fn list_mods_dir(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: String,
) -> Result<Vec<ModEntry>, String> {
    if !valid_version_id(&version_id) {
        return Err("Invalid version id.".to_string());
    }
    let game_dir = state.game_dir.read().await.clone();
    let dir = mods_dir(&game_dir, &version_id);
    let registry = read_registry(&dir);
    let mut out = Vec::new();
    if let Ok(entries) = fs::read_dir(&dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if !path.is_file() {
                continue;
            }
            let file_name = entry.file_name().to_string_lossy().to_string();
            if !valid_mod_file_name(&file_name) {
                continue;
            }
            let enabled = !file_name.ends_with(".disabled");
            let size = entry.metadata().map(|meta| meta.len()).unwrap_or(0);
            let base = base_jar_name(&file_name);
            let short_name = base.trim_end_matches(".jar").to_string();
            let meta = registry
                .mods
                .iter()
                .find(|meta| meta.file_name == file_name || meta.base_name == base);
            out.push(ModEntry {
                file_name: file_name.clone(),
                name: meta
                    .and_then(|meta| meta.title.clone())
                    .unwrap_or(short_name.clone()),
                size,
                enabled,
                project_id: meta.and_then(|meta| meta.project_id.clone()),
                version_id: meta.and_then(|meta| meta.version_id.clone()),
                version_number: meta.and_then(|meta| meta.version_number.clone()),
                source: meta
                    .map(|meta| meta.source.clone())
                    .filter(|value| !value.is_empty())
                    .unwrap_or_else(|| "local".to_string()),
                title: meta.and_then(|meta| meta.title.clone()),
                icon_url: meta.and_then(|meta| meta.icon_url.clone()),
                update_available: false,
                description: meta.and_then(|meta| meta.description.clone()),
                installed_as_dependency: meta
                    .map(|meta| meta.installed_as_dependency)
                    .unwrap_or(false),
            });
        }
    }
    out.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(out)
}

#[tauri::command(rename_all = "snake_case")]
async fn delete_mod(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: String,
    file_name: String,
) -> Result<(), String> {
    if !valid_version_id(&version_id) {
        return Err("Invalid version id.".to_string());
    }
    if !valid_mod_file_name(&file_name) {
        return Err("Invalid mod file name.".to_string());
    }
    let game_dir = state.game_dir.read().await.clone();
    let dir = mods_dir(&game_dir, &version_id);
    let path = dir.join(&file_name);
    if path.exists() {
        fs::remove_file(&path).map_err(|e| format!("Could not remove the mod: {}", e))?;
    }
    let mut registry = read_registry(&dir);
    let base = base_jar_name(&file_name);
    registry
        .mods
        .retain(|meta| meta.file_name != file_name && meta.base_name != base);
    write_registry(&dir, &registry);
    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
async fn set_mod_enabled(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: String,
    file_name: String,
    enabled: bool,
) -> Result<String, String> {
    if !valid_version_id(&version_id) {
        return Err("Invalid version id.".to_string());
    }
    if !valid_mod_file_name(&file_name) {
        return Err("Invalid mod file name.".to_string());
    }
    let game_dir = state.game_dir.read().await.clone();
    let dir = mods_dir(&game_dir, &version_id);
    let current = dir.join(&file_name);
    if !current.exists() {
        return Err("That mod is no longer in the mods folder.".to_string());
    }
    let base = base_jar_name(&file_name);
    let next_name = if enabled {
        base.clone()
    } else {
        format!("{}.disabled", base)
    };
    let next = dir.join(&next_name);
    if next.exists() && next != current {
        return Err(format!("{} already exists.", next_name));
    }
    fs::rename(&current, &next).map_err(|e| format!("Could not rename the mod: {}", e))?;
    let mut registry = read_registry(&dir);
    for meta in registry.mods.iter_mut() {
        if meta.base_name == base || meta.file_name == file_name {
            meta.file_name = next_name.clone();
            meta.base_name = base.clone();
        }
    }
    write_registry(&dir, &registry);
    Ok(next_name)
}

/// Remove any existing files for this project (enabled or disabled, any
/// version, any filename) so an update can never leave a duplicate behind.
fn remove_existing_project_files(dir: &Path, project_id: &str) {
    let registry = read_registry(dir);
    let mut bases_to_remove: HashSet<String> = HashSet::new();
    for meta in registry.mods.iter() {
        if meta.project_id.as_deref() == Some(project_id) {
            bases_to_remove.insert(meta.base_name.clone());
        }
    }
    if let Ok(entries) = fs::read_dir(dir) {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            let base = base_jar_name(&name);
            if !bases_to_remove.contains(&base) {
                continue;
            }
            let _ = fs::remove_file(entry.path());
        }
    }
    // Registry entries are reconciled under MOD_REGISTRY_LOCK by
    // `record_installed_mod`; concurrent installs for other projects are safe.
}

static MOD_REGISTRY_LOCK: tokio::sync::Mutex<()> = tokio::sync::Mutex::const_new(());

async fn record_installed_mod(dir: &Path, base_name: &str, meta: ModMeta) {
    let _guard = MOD_REGISTRY_LOCK.lock().await;
    let mut registry = read_registry(dir);
    registry
        .mods
        .retain(|existing| existing.base_name != base_name);
    // No duplicate project entries.
    if let Some(project_id) = &meta.project_id {
        registry
            .mods
            .retain(|existing| existing.project_id.as_deref() != Some(project_id.as_str()));
    }
    registry.mods.push(meta);
    write_registry(dir, &registry);
}

#[derive(Debug, Clone, Default)]
struct ModProjectBrief {
    title: Option<String>,
    description: Option<String>,
    icon_url: Option<String>,
}

/// Small project metadata lookup used to label installed mods (title, icon,
/// description) without pulling the full description body.
async fn modrinth_project_brief(client: &reqwest::Client, project_id: &str) -> ModProjectBrief {
    if project_id.is_empty() {
        return ModProjectBrief::default();
    }
    let url = format!("https://api.modrinth.com/v2/project/{}", project_id);
    let Ok(response) = client
        .get(url)
        .header(
            "User-Agent",
            format!("FlintLauncher/{}", env!("CARGO_PKG_VERSION")),
        )
        .send()
        .await
    else {
        return ModProjectBrief::default();
    };
    let Ok(text) = response.text().await else {
        return ModProjectBrief::default();
    };
    let Ok(value) = serde_json::from_str::<Value>(&text) else {
        return ModProjectBrief::default();
    };
    let str_at = |key: &str| {
        value
            .get(key)
            .and_then(|inner| inner.as_str())
            .filter(|inner| !inner.is_empty())
            .map(|inner| inner.to_string())
    };
    ModProjectBrief {
        title: str_at("title"),
        description: str_at("description"),
        icon_url: str_at("icon_url"),
    }
}

/// Download one mod version into a hidden staging file, verify it, run the
/// safety scan, then move it into place. The previous file for the project is
/// only removed after the new file passed every check, so a failed update can
/// never leave the player without a working mod.
#[allow(clippy::too_many_arguments)]
async fn install_mod_file(
    http: &reqwest::Client,
    app: &tauri::AppHandle,
    dir: &Path,
    project: &str,
    version: &ModVersion,
    game_version: &str,
    loader: &str,
    as_dependency: bool,
    label: &str,
) -> Result<String, String> {
    let filename = mod_file_name(&version.file.filename);
    if version.file.url.is_empty() {
        return Err(format!("{} has no downloadable file.", filename));
    }
    let brief = modrinth_project_brief(http, project).await;
    let project_title = brief.title.clone().unwrap_or_else(|| version.name.clone());

    let disabled_twin = dir.join(format!("{}.disabled", filename));
    let enabled_twin = dir.join(&filename);
    let had_disabled = disabled_twin.exists() && !enabled_twin.exists();

    // Hidden staging name: list_mods_dir ignores files that are not `.jar`
    // or `.jar.disabled`, so a half-finished download never shows up as a mod.
    // The version id comes from the Modrinth API, but it still must not be able
    // to inject path separators into the staging name.
    let staging_id: String = version
        .id
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_'))
        .take(24)
        .collect();
    let staging = dir.join(format!(".flint-{}-{}", staging_id, filename));

    download_file(
        http,
        &version.file.url,
        &staging,
        Some(version.file.size).filter(|size| *size > 0),
        version.file.sha1.as_deref(),
        Some(&DlProgress {
            app: app.clone(),
            stage: "mods".to_string(),
            label: label.to_string(),
            base: 0,
            total: version.file.size.max(1),
            shared: None,
        }),
        None,
    )
    .await
    .map_err(|error| format!("Could not download {}: {}", filename, error))?;

    // Verify + scan before touching the existing install.
    if let Some(expected) = version.file.sha1.as_deref() {
        if let Some(actual) = sha1_file_hex(&staging) {
            if !actual.eq_ignore_ascii_case(expected) {
                let _ = fs::remove_file(&staging);
                return Err(format!("Downloaded {} failed its SHA-1 check.", filename));
            }
        }
    }
    let safety = security::scan_mod_jar(&staging);
    if !safety.ok {
        let _ = fs::remove_file(&staging);
        return Err(format!(
            "Safety scan blocked {}: {}. Nothing was installed.",
            filename,
            safety.blocked.join("; ")
        ));
    }

    // The new file is valid: now replace the old one.
    remove_existing_project_files(dir, project);
    if enabled_twin.exists() {
        let _ = fs::remove_file(&enabled_twin);
    }
    if disabled_twin.exists() {
        let _ = fs::remove_file(&disabled_twin);
    }

    let final_name = if had_disabled {
        let disabled_name = format!("{}.disabled", filename);
        let target = dir.join(&disabled_name);
        finish_download(&staging, &target)?;
        disabled_name
    } else {
        finish_download(&staging, &enabled_twin)?;
        filename.clone()
    };

    record_installed_mod(
        dir,
        &filename,
        ModMeta {
            file_name: final_name.clone(),
            base_name: filename.clone(),
            project_id: Some(project.to_string()),
            version_id: Some(version.id.clone()),
            version_number: Some(version.version_number.clone()),
            source: "modrinth".to_string(),
            title: Some(project_title),
            icon_url: brief.icon_url,
            description: brief.description,
            game_version: Some(game_version.to_string()),
            loader: Some(loader.to_string()),
            required: version
                .required
                .iter()
                .map(|dependency| dependency.project_id.clone())
                .filter(|project_id| !project_id.is_empty())
                .collect(),
            installed_as_dependency: as_dependency,
            sha1: version.file.sha1.clone(),
        },
    )
    .await;

    Ok(final_name)
}

#[tauri::command(rename_all = "snake_case")]
async fn install_mod(
    state: tauri::State<'_, Arc<AppState>>,
    app: tauri::AppHandle,
    project_id: String,
    version_id: Option<String>,
    game_version: String,
    loader: String,
    instance_version: String,
) -> Result<ModInstallReport, String> {
    let instance_version = instance_version.trim().to_string();
    if !valid_version_id(&instance_version) {
        return Err("Invalid instance (version) id.".to_string());
    }
    let game_version = game_version.trim().to_string();
    let loader = loader.trim().to_lowercase();
    let game_dir = state.game_dir.read().await.clone();
    let http = state.http.clone();
    let dir = mods_dir(&game_dir, &instance_version);
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut report = ModInstallReport::default();
    let mut progress_index = 0u64;

    // Modrinth. Follow required dependencies (Fabric API, etc.) breadth-first
    // and skip dependencies that are already installed for this instance.
    let mut queue: std::collections::VecDeque<(String, Option<String>, bool)> =
        std::collections::VecDeque::new();
    queue.push_back((project_id.trim().to_string(), version_id, false));
    let mut visited: HashSet<String> = HashSet::new();
    while let Some((mut project, requested_version, as_dependency)) = queue.pop_front() {
        // Resolve the exact version first. When a dependency entry only names a
        // version id, the version payload gives us its project id.
        let mut version = match &requested_version {
            Some(id) => modrinth_version_by_id(&http, id).await?,
            None => None,
        };
        if version.is_none() {
            if project.is_empty() {
                if as_dependency {
                    // Nothing else we can do with a bare, unknown dependency.
                    continue;
                }
                return Err("This project could not be resolved on Modrinth.".to_string());
            }
            version = latest_modrinth_version(&http, &project, &game_version, &loader).await?;
        }
        let Some(version) = version else {
            if !as_dependency {
                return Err("No compatible version of this mod was found for this Minecraft version + loader.".to_string());
            }
            return Err(format!(
                "Required dependency {}{} has no compatible version for Minecraft {} with {}. Nothing was installed.",
                if project.is_empty() { "?" } else { &project },
                requested_version
                    .as_deref()
                    .map(|id| format!(" ({})", id))
                    .unwrap_or_default(),
                if game_version.is_empty() {
                    "?"
                } else {
                    &game_version
                },
                if loader.is_empty() {
                    "vanilla"
                } else {
                    &loader
                },
            ));
        };

        // The version payload's own project id is authoritative; it also
        // resolves dependencies that only named a version id.
        if !version.project_id.is_empty() {
            project = version.project_id.clone();
        }
        if project.is_empty() {
            if as_dependency {
                continue;
            }
            return Err("Modrinth did not return a project id for that version.".to_string());
        }
        if !visited.insert(project.clone()) {
            continue;
        }
        if visited.len() > 48 {
            return Err(
                "Too many required dependencies; nothing further was installed.".to_string(),
            );
        }

        // A required dependency that is already present is reused instead of
        // downloaded again. The selected project is always (re)installed.
        if as_dependency {
            let registry = read_registry(&dir);
            let existing = registry
                .mods
                .iter()
                .find(|meta| {
                    meta.project_id.as_deref() == Some(project.as_str())
                        && !meta.file_name.is_empty()
                        && dir.join(&meta.file_name).exists()
                })
                .cloned();
            if let Some(meta) = existing {
                let title = meta.title.clone().unwrap_or_else(|| project.clone());
                // A dependency that the player disabled would silently break
                // the mod that needs it, so re-enable it. Only the file is
                // renamed; the jar itself is untouched.
                if meta.file_name.ends_with(".disabled") && !meta.base_name.is_empty() {
                    let source = dir.join(&meta.file_name);
                    let target = dir.join(&meta.base_name);
                    if fs::rename(&source, &target).is_ok() {
                        let mut enabled = meta.clone();
                        enabled.file_name = meta.base_name.clone();
                        record_installed_mod(&dir, &meta.base_name, enabled).await;
                    }
                }
                report.skipped.push(title);
                for dependency in version.required.clone() {
                    if !dependency.project_id.is_empty() {
                        queue.push_back((dependency.project_id, dependency.version_id, true));
                    } else if let Some(id) = dependency.version_id {
                        queue.push_back((String::new(), Some(id), true));
                    }
                }
                continue;
            }
        }

        let filename = mod_file_name(&version.file.filename);
        let label = format!(
            "Installing {}{}",
            if as_dependency { "dependency " } else { "" },
            filename
        );
        let final_name = install_mod_file(
            &http,
            &app,
            &dir,
            &project,
            &version,
            &game_version,
            &loader,
            as_dependency,
            &label,
        )
        .await?;

        progress_index += 1;
        emit_install(
            &app,
            "mods",
            format!("Installed {}", final_name),
            progress_index,
            progress_index,
        );
        if as_dependency {
            report.dependencies.push(final_name);
        } else {
            report.files.push(final_name);
        }

        for dependency in version.required.clone() {
            if !dependency.project_id.is_empty() {
                queue.push_back((dependency.project_id, dependency.version_id, true));
            } else if let Some(id) = dependency.version_id {
                queue.push_back((String::new(), Some(id), true));
            }
        }
    }
    Ok(report)
}

#[tauri::command(rename_all = "snake_case")]
async fn modrinth_project(
    state: tauri::State<'_, Arc<AppState>>,
    project_id: String,
) -> Result<ModProjectDetail, String> {
    let project_id = project_id.trim();
    if project_id.is_empty()
        || !project_id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
    {
        return Err("Invalid Modrinth project id.".to_string());
    }
    let client = &state.http;
    let url = format!("https://api.modrinth.com/v2/project/{}", project_id);
    let text = client
        .get(url)
        .header(
            "User-Agent",
            format!("FlintLauncher/{}", env!("CARGO_PKG_VERSION")),
        )
        .send()
        .await
        .map_err(|e| format!("Could not reach Modrinth: {}", e))?
        .error_for_status()
        .map_err(|e| format!("Modrinth returned an error: {}", e))?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    let value: Value = serde_json::from_str(&text).map_err(|e| e.to_string())?;
    let strings = |key: &str| {
        value
            .get(key)
            .and_then(|inner| inner.as_array())
            .into_iter()
            .flatten()
            .filter_map(|inner| inner.as_str())
            .map(|inner| inner.to_string())
            .collect::<Vec<String>>()
    };
    let str_at = |key: &str| {
        value
            .get(key)
            .and_then(|inner| inner.as_str())
            .unwrap_or_default()
            .to_string()
    };
    // Team -> owner username is a second request; keep it best-effort so a
    // rate-limited or offline team endpoint never breaks the detail view.
    let mut author = String::new();
    if let Some(team_id) = value.get("team").and_then(|team| team.as_str()) {
        if !team_id.is_empty() {
            let team_url = format!("https://api.modrinth.com/v2/team/{}/members", team_id);
            if let Ok(response) = client
                .get(team_url)
                .header(
                    "User-Agent",
                    format!("FlintLauncher/{}", env!("CARGO_PKG_VERSION")),
                )
                .send()
                .await
            {
                if let Ok(team_text) = response.text().await {
                    if let Ok(members) = serde_json::from_str::<Value>(&team_text) {
                        author = members
                            .as_array()
                            .into_iter()
                            .flatten()
                            .find(|member| {
                                member
                                    .get("role")
                                    .and_then(|role| role.as_str())
                                    .is_some_and(|role| role.eq_ignore_ascii_case("owner"))
                            })
                            .or_else(|| members.as_array().and_then(|list| list.first()))
                            .and_then(|member| member.get("user"))
                            .and_then(|user| user.get("username"))
                            .and_then(|name| name.as_str())
                            .unwrap_or_default()
                            .to_string();
                    }
                }
            }
        }
    }
    let license = value
        .get("license")
        .and_then(|license| license.get("id"))
        .and_then(|id| id.as_str())
        .unwrap_or_default()
        .to_string();
    let slug = str_at("slug");
    Ok(ModProjectDetail {
        id: str_at("id"),
        slug: slug.clone(),
        title: str_at("title"),
        description: str_at("description"),
        body: str_at("body"),
        icon_url: value
            .get("icon_url")
            .and_then(|icon| icon.as_str())
            .filter(|icon| !icon.is_empty())
            .map(|icon| icon.to_string()),
        downloads: value
            .get("downloads")
            .and_then(|downloads| downloads.as_u64())
            .unwrap_or(0),
        followers: value
            .get("followers")
            .and_then(|followers| followers.as_u64())
            .unwrap_or(0),
        author,
        categories: strings("categories"),
        loaders: strings("loaders"),
        game_versions: strings("game_versions"),
        project_type: str_at("project_type"),
        client_side: str_at("client_side"),
        server_side: str_at("server_side"),
        source_url: str_at("source_url"),
        license,
        gallery: value
            .get("gallery")
            .and_then(|gallery| gallery.as_array())
            .into_iter()
            .flatten()
            .filter_map(|image| image.get("url").and_then(|url| url.as_str()))
            .filter(|url| !url.is_empty())
            .map(|url| url.to_string())
            .collect(),
        page_url: if slug.is_empty() {
            format!("https://modrinth.com/mod/{}", project_id)
        } else {
            format!("https://modrinth.com/mod/{}", slug)
        },
    })
}

#[tauri::command(rename_all = "snake_case")]
async fn modrinth_project_versions(
    state: tauri::State<'_, Arc<AppState>>,
    project_id: String,
    game_version: Option<String>,
    loader: Option<String>,
) -> Result<Vec<ModVersionSummary>, String> {
    let project_id = project_id.trim();
    if project_id.is_empty() {
        return Err("Invalid Modrinth project id.".to_string());
    }
    let game_version = game_version.unwrap_or_default();
    let loader = loader.unwrap_or_default();
    let versions = modrinth_versions_for(&state.http, project_id, &game_version, &loader).await?;
    let mut out = Vec::new();
    for version in versions.into_iter().take(60) {
        let Some(parsed) = mod_version_from_json(&version) else {
            continue;
        };
        out.push(ModVersionSummary {
            id: parsed.id,
            name: parsed.name,
            version_number: parsed.version_number,
            version_type: parsed.version_type,
            game_versions: parsed.game_versions,
            loaders: parsed.loaders,
            downloads: parsed.downloads,
            date_published: parsed.date_published,
            file_name: parsed.file.filename,
            file_size: parsed.file.size,
            required: parsed.required,
        });
    }
    Ok(out)
}

#[tauri::command(rename_all = "snake_case")]
async fn check_mod_updates(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: String,
    game_version: String,
    loader: String,
) -> Result<Vec<ModEntry>, String> {
    if !valid_version_id(&version_id) {
        return Err("Invalid version id.".to_string());
    }
    let game_dir = state.game_dir.read().await.clone();
    let http = state.http.clone();
    let dir = mods_dir(&game_dir, &version_id);
    let registry = read_registry(&dir);
    // Check Modrinth projects only; local jars have no update channel.
    let projects: Vec<String> = registry
        .mods
        .iter()
        .filter(|meta| meta.source == "modrinth")
        .filter_map(|meta| meta.project_id.clone())
        .collect();
    let mut update_map: HashSet<String> = HashSet::new();
    for project in projects {
        let installed_version = registry
            .mods
            .iter()
            .find(|meta| meta.project_id.as_deref() == Some(project.as_str()))
            .and_then(|meta| meta.version_id.clone());
        match latest_modrinth_version(&http, &project, &game_version, &loader).await {
            Ok(Some(latest)) => {
                if installed_version.as_deref() != Some(latest.id.as_str()) {
                    update_map.insert(project.clone());
                }
            }
            _ => {}
        }
    }
    // Return refreshed list, marking projects whose newest version differs.
    let mut entries = list_mods_dir(state, version_id).await?;
    for entry in entries.iter_mut() {
        if let Some(project) = &entry.project_id {
            if update_map.contains(project) {
                entry.update_available = true;
            }
        }
    }
    Ok(entries)
}

#[tauri::command(rename_all = "snake_case")]
async fn update_mod(
    state: tauri::State<'_, Arc<AppState>>,
    app: tauri::AppHandle,
    version_id: String,
    project_id: String,
    game_version: String,
    loader: String,
) -> Result<ModInstallReport, String> {
    install_mod(
        state,
        app,
        project_id,
        None,
        game_version,
        loader,
        version_id,
    )
    .await
}

#[tauri::command(rename_all = "snake_case")]
async fn scan_mods(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: String,
) -> Result<Vec<(String, security::ModSafetyReport)>, String> {
    if !valid_version_id(&version_id) {
        return Err("Invalid version id.".to_string());
    }
    let game_dir = state.game_dir.read().await.clone();
    let dir = mods_dir(&game_dir, &version_id);
    Ok(security::scan_mods_dir(&dir))
}

/// Required Modrinth dependency project ids for a project's newest version.

// -----------------------------------------------------------------------------
// Accounts: Microsoft + Ely.by + shared profile helpers
// -----------------------------------------------------------------------------

fn blank_profile(type_field: &str, name: String) -> Profile {
    Profile {
        id: Uuid::new_v4().to_string(),
        name: name.clone(),
        type_field: type_field.to_string(),
        access_token: None,
        username: Some(name),
        uuid: None,
        version: "latest-release".to_string(),
        last_played: None,
        avatar: None,
        default: false,
        refresh_token: None,
        xuid: None,
        client_id: None,
        skin_url: None,
        skin_variant: None,
        cape_url: None,
    }
}

async fn upsert_account(
    state: tauri::State<'_, Arc<AppState>>,
    mut profile: Profile,
) -> Result<Profile, String> {
    let mut profiles = list_profiles(state.clone()).await.map_err(|error| {
        format!(
            "Could not read the existing accounts file, so a new account was not created: {}",
            error
        )
    })?;
    if profiles.iter().any(|existing| {
        existing.name.eq_ignore_ascii_case(&profile.name) && existing.id != profile.id
    }) {
        return Err("An account with that name already exists.".to_string());
    }
    for existing in profiles.iter_mut() {
        existing.default = false;
    }
    profile.default = true;
    profiles.push(profile.clone());
    save_profiles(state.clone(), profiles).await?;
    Ok(profile)
}

/// Best-effort session refresh for online profiles. Never logs token contents;
/// failures leave the stored (possibly still valid) tokens untouched.
async fn refresh_profile_auth(state: Arc<AppState>, profile_id: &str) -> Result<(), String> {
    // Read current profiles; skip silently when unreadable.
    let path = {
        let dir = state.game_dir.read().await;
        profiles_path(&dir)
    };
    let Ok(text) = fs::read_to_string(&path) else {
        return Ok(());
    };
    let Ok(mut profiles) = serde_json::from_str::<Vec<Profile>>(&text) else {
        return Ok(());
    };
    let Some(index) = profiles
        .iter()
        .position(|p| p.id == profile_id || p.name == profile_id)
    else {
        return Ok(());
    };
    let snapshot = profiles[index].clone();

    match snapshot.type_field.as_str() {
        "microsoft" => {
            let Some(refresh_token) = snapshot.refresh_token.clone().filter(|t| !t.is_empty())
            else {
                return Ok(());
            };
            let Ok(client_id) = auth::microsoft_client_id(snapshot.client_id.clone()) else {
                return Ok(());
            };
            let Ok(account) =
                auth::microsoft_refresh(&state.http, &client_id, &refresh_token).await
            else {
                return Ok(());
            };
            let profile = &mut profiles[index];
            profile.access_token = Some(account.access_token);
            if account.refresh_token.is_some() {
                profile.refresh_token = account.refresh_token;
            }
            if account.xuid.is_some() {
                profile.xuid = account.xuid;
            }
            if account.skin_url.is_some() {
                profile.skin_url = account.skin_url.clone();
                profile.avatar = account.skin_url;
            }
            if account.skin_variant.is_some() {
                profile.skin_variant = account.skin_variant;
            }
            let _ = persist_profiles(state.clone(), profiles).await;
        }
        "ely" => {
            let Some(access_token) = snapshot.access_token.clone().filter(|t| !t.is_empty()) else {
                return Err(
                    "This Ely.by account has no saved session. Open Accounts and sign in again."
                        .to_string(),
                );
            };
            let client_token = snapshot.client_id.clone().unwrap_or_default();
            match auth::elyby_refresh(&state.http, &access_token, &client_token).await {
                Ok(refreshed) => {
                    let profile = &mut profiles[index];
                    profile.access_token = Some(refreshed);
                    let _ = persist_profiles(state.clone(), profiles).await;
                }
                Err(_) => {
                    // Distinguish an expired session (must sign in again) from
                    // a network outage (keep the stored token and try anyway).
                    if !auth::elyby_validate(&state.http, &access_token).await {
                        return Err(
                            "Your Ely.by session expired. Open Accounts, sign in with Ely.by again, then press PLAY."
                                .to_string(),
                        );
                    }
                }
            }
        }
        _ => {}
    }
    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
async fn microsoft_login_start(
    state: tauri::State<'_, Arc<AppState>>,
    client_id: Option<String>,
) -> Result<auth::MicrosoftDeviceStart, String> {
    let client_id = auth::microsoft_client_id(client_id)?;
    auth::microsoft_device_start(&state.http, &client_id).await
}

#[tauri::command(rename_all = "snake_case")]
async fn microsoft_login_poll(
    state: tauri::State<'_, Arc<AppState>>,
    device_code: String,
    client_id: Option<String>,
    version: Option<String>,
) -> Result<Option<Profile>, String> {
    let client_id = auth::microsoft_client_id(client_id)?;
    let account = match auth::microsoft_device_poll(&state.http, &client_id, &device_code).await? {
        Some(account) => account,
        None => return Ok(None),
    };
    let mut profile = blank_profile("microsoft", account.name.clone());
    profile.username = Some(account.name.clone());
    profile.uuid = Some(account.uuid.clone());
    profile.access_token = Some(account.access_token.clone());
    profile.refresh_token = account.refresh_token.clone();
    profile.xuid = account.xuid.clone();
    profile.client_id = Some(account.client_id.clone());
    profile.skin_url = account.skin_url.clone();
    profile.skin_variant = account.skin_variant.clone();
    profile.avatar = account.skin_url.clone();
    profile.version = version.unwrap_or_else(|| "latest-release".to_string());
    let profile = upsert_account(state, profile).await?;
    Ok(Some(profile))
}

#[tauri::command(rename_all = "snake_case")]
async fn microsoft_refresh_profile(
    state: tauri::State<'_, Arc<AppState>>,
    profile_id: String,
) -> Result<Vec<Profile>, String> {
    let _ = refresh_profile_auth(state.inner().clone(), &profile_id).await;
    list_profiles(state).await
}

#[tauri::command(rename_all = "snake_case")]
async fn microsoft_refresh_skin(
    state: tauri::State<'_, Arc<AppState>>,
    profile_id: String,
) -> Result<Vec<Profile>, String> {
    let profiles = list_profiles(state.clone()).await?;
    let Some(index) = profiles
        .iter()
        .position(|p| p.id == profile_id || p.name == profile_id)
    else {
        return Err("Account not found.".to_string());
    };
    if profiles[index].type_field != "microsoft" {
        return Err("That account is not a Microsoft account.".to_string());
    }
    let access_token = profiles[index]
        .access_token
        .clone()
        .ok_or("Microsoft session is missing; sign in again.")?;
    let (skin_url, skin_variant) = auth::microsoft_refresh_skin(&state.http, &access_token).await?;
    let mut updated = profiles.clone();
    if skin_url.is_some() {
        updated[index].skin_url = skin_url.clone();
        updated[index].avatar = skin_url;
    }
    if skin_variant.is_some() {
        updated[index].skin_variant = skin_variant;
    }
    save_profiles(state.clone(), updated).await?;
    list_profiles(state).await
}

#[tauri::command(rename_all = "snake_case")]
async fn microsoft_upload_skin(
    state: tauri::State<'_, Arc<AppState>>,
    profile_id: String,
    path: String,
    variant: String,
) -> Result<Vec<Profile>, String> {
    let profiles = list_profiles(state.clone()).await?;
    let Some(index) = profiles
        .iter()
        .position(|p| p.id == profile_id || p.name == profile_id)
    else {
        return Err("Account not found.".to_string());
    };
    if profiles[index].type_field != "microsoft" {
        return Err("Skin upload needs a Microsoft account.".to_string());
    }
    let access_token = profiles[index]
        .access_token
        .clone()
        .ok_or("Microsoft session is missing; sign in again.")?;
    let png_path = std::path::PathBuf::from(&path);
    let extension = png_path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
    if extension != "png" {
        return Err("Skins must be PNG files.".to_string());
    }
    let png_bytes = fs::read(&png_path).map_err(|e| format!("Could not read the PNG: {}", e))?;
    if png_bytes.len() < 8 || png_bytes[..8] != [137, 80, 78, 71, 13, 10, 26, 10] {
        return Err("That file is not a valid PNG skin.".to_string());
    }
    if png_bytes.len() > 4_000_000 {
        return Err("Skin PNG is too large (max 4 MB).".to_string());
    }
    let file_name = png_path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "skin.png".to_string());
    let (skin_url, skin_variant) =
        auth::microsoft_upload_skin(&state.http, &access_token, &variant, png_bytes, &file_name)
            .await?;
    let mut updated = profiles.clone();
    if skin_url.is_some() {
        updated[index].skin_url = skin_url.clone();
        updated[index].avatar = skin_url;
    }
    updated[index].skin_variant = skin_variant.or(Some(if variant == "slim" {
        "slim".to_string()
    } else {
        "classic".to_string()
    }));
    save_profiles(state.clone(), updated).await?;
    list_profiles(state).await
}

#[tauri::command(rename_all = "snake_case")]
async fn elyby_login(
    state: tauri::State<'_, Arc<AppState>>,
    username: String,
    password: String,
    totp: Option<String>,
    version: Option<String>,
) -> Result<Profile, String> {
    let account =
        auth::elyby_authenticate(&state.http, &username, &password, totp.as_deref()).await?;
    let mut profile = blank_profile("ely", account.name.clone());
    profile.username = Some(account.name.clone());
    profile.uuid = Some(account.uuid.clone());
    profile.access_token = Some(account.access_token.clone());
    profile.client_id = Some(account.client_token.clone()); // Ely.by clientToken
    profile.version = version.unwrap_or_else(|| "latest-release".to_string());
    // Skin + cape + model from Ely.by's skin server.
    if let Ok(skin) = auth::elyby_skin_info(&state.http, &account.name).await {
        profile.skin_url = skin.url.clone();
        profile.avatar = skin.url.clone();
        profile.skin_variant = Some(skin.model.clone());
        profile.cape_url = skin.cape_url.clone();
    }
    upsert_account(state, profile).await
}

#[tauri::command(rename_all = "snake_case")]
async fn elyby_refresh_skin(
    state: tauri::State<'_, Arc<AppState>>,
    profile_id: String,
) -> Result<Vec<Profile>, String> {
    let profiles = list_profiles(state.clone()).await?;
    let Some(index) = profiles
        .iter()
        .position(|p| p.id == profile_id || p.name == profile_id)
    else {
        return Err("Account not found.".to_string());
    };
    if profiles[index].type_field != "ely" {
        return Err("That account is not an Ely.by account.".to_string());
    }
    let name = profiles[index].name.clone();
    let skin = auth::elyby_skin_info(&state.http, &name).await?;
    let mut updated = profiles.clone();
    if skin.url.is_some() {
        updated[index].skin_url = skin.url.clone();
        updated[index].avatar = skin.url.clone();
    }
    updated[index].skin_variant = Some(skin.model.clone());
    updated[index].cape_url = skin.cape_url.clone();
    save_profiles(state.clone(), updated).await?;
    list_profiles(state).await
}

#[tauri::command(rename_all = "snake_case")]
async fn elyby_skin(
    state: tauri::State<'_, Arc<AppState>>,
    name: String,
) -> Result<auth::SkinInfo, String> {
    auth::elyby_skin_info(&state.http, &name).await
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
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(Arc::new(AppState::new().unwrap_or_else(|_| {
            // Fall back to a temp directory so the app still launches.
            AppState {
                versions: RwLock::new(Vec::new()),
                profiles: RwLock::new(Vec::new()),
                game_dir: RwLock::new(std::env::temp_dir().join("flintlauncher")),
                http: reqwest::Client::new(),
                game: std::sync::Mutex::new(None),
                launching: std::sync::atomic::AtomicBool::new(false),
                download: DownloadControl::default(),
                install_depth: std::sync::atomic::AtomicUsize::new(0),
            }
        })))
        .invoke_handler(tauri::generate_handler![
            get_game_dir,
            set_game_dir,
            fetch_versions,
            fetch_patch_notes,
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
            microsoft_login_start,
            microsoft_login_poll,
            microsoft_refresh_profile,
            microsoft_refresh_skin,
            microsoft_upload_skin,
            elyby_login,
            elyby_refresh_skin,
            elyby_skin,
            launch_game,
            game_status,
            stop_game,
            check_java_installed,
            install_version,
            repair_version,
            install_loader_version,
            pause_install,
            resume_install,
            cancel_install,
            uninstall_version,
            open_logs_dir,
            open_game_dir,
            open_version_dir,
            open_instance_dir,
            open_game_subdir,
            save_console_log,
            system_memory,
            search_mods,
            install_mod,
            modrinth_project,
            modrinth_project_versions,
            list_mods_dir,
            delete_mod,
            set_mod_enabled,
            check_mod_updates,
            update_mod,
            scan_mods,
            restart_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::{
        Library, VersionDetail, classifier_arch_allowed_for, compare_versions, is_sha1_hex,
        is_version_fully_installed, java_major_version, json_rule_matches, library_applies_for,
        library_identity, maven_path, mod_version_from_json, native_category,
        native_classifier_allowed_for, neoforge_prefix, offline_uuid_for, resolve_version_detail,
        safe_file_component, safe_relative_path, valid_version_id,
    };
    use serde_json::json;
    use std::fs;
    use std::path::{Path, PathBuf};

    fn temp_game_dir(tag: &str) -> PathBuf {
        std::env::temp_dir().join(format!("flint-test-{}-{}", tag, uuid::Uuid::new_v4()))
    }

    fn write_version(
        game_dir: &Path,
        id: &str,
        inherits: Option<&str>,
        asset_index: Option<&str>,
        jar: bool,
    ) {
        let dir = game_dir.join("versions").join(id);
        fs::create_dir_all(&dir).unwrap();
        let mut value = serde_json::json!({
            "id": id,
            "type": "release",
            "mainClass": "net.minecraft.client.main.Main",
            "libraries": []
        });
        if let Some(base) = inherits {
            value["inheritsFrom"] = serde_json::Value::String(base.to_string());
        }
        if let Some(index) = asset_index {
            value["assetIndex"] = serde_json::json!({
                "id": index,
                "sha1": "0123456789abcdef0123456789abcdef01234567",
                "size": 1,
                "totalSize": 1,
                "url": "https://example.invalid/index.json"
            });
        }
        fs::write(
            dir.join(format!("{}.json", id)),
            serde_json::to_string(&value).unwrap(),
        )
        .unwrap();
        if jar {
            fs::write(dir.join(format!("{}.jar", id)), b"jar").unwrap();
        }
        if let Some(index) = asset_index {
            let indexes = game_dir.join("assets").join("indexes");
            fs::create_dir_all(&indexes).unwrap();
            fs::write(indexes.join(format!("{}.json", index)), b"{}").unwrap();
        }
    }

    fn library(name: &str) -> Library {
        serde_json::from_value(serde_json::json!({
            "name": name,
            "downloads": null,
            "rules": null,
            "natives": null
        }))
        .unwrap()
    }

    #[test]
    fn rejects_path_traversal_in_version_ids() {
        assert!(valid_version_id("26.3-fabric-0.17.2"));
        assert!(valid_version_id("1.20.1-forge-47.2.0"));
        assert!(!valid_version_id("../escape"));
        assert!(!valid_version_id("a/b"));
        assert!(!valid_version_id("a\\b"));
        assert!(!valid_version_id("C:evil"));
        assert!(!valid_version_id(""));
        assert!(!valid_version_id("."));
        assert!(!valid_version_id("trailing."));
        assert!(!valid_version_id("trailing "));
        assert!(!valid_version_id("CON"));
        assert!(!valid_version_id("nul.json"));
        assert!(!valid_version_id("has space"));
        assert!(!valid_version_id("star*"));
    }

    #[test]
    fn offline_uuid_matches_vanilla_java_scheme() {
        // UUID.nameUUIDFromBytes("OfflinePlayer:Notch") on a vanilla server.
        assert_eq!(
            offline_uuid_for("Notch"),
            "b50ad385-829d-3141-a216-7e7d7539ba7f"
        );
        // Same name always maps to the same identity.
        assert_eq!(offline_uuid_for("Notch"), offline_uuid_for("Notch"));
        assert_ne!(offline_uuid_for("Notch"), offline_uuid_for("notch"));
    }

    #[test]
    fn version_sort_key_is_a_total_order() {
        use super::Version;
        let mut versions = vec![
            Version {
                id: "custom-no-time".to_string(),
                type_field: "release".to_string(),
                url: String::new(),
                time: String::new(),
                release_time: String::new(),
                incomplete: false,
                loader: "vanilla".to_string(),
                base_version: None,
                loader_version: None,
            },
            Version {
                id: "26.4".to_string(),
                type_field: "release".to_string(),
                url: String::new(),
                time: String::new(),
                release_time: "2026-12-01T00:00:00Z".to_string(),
                incomplete: false,
                loader: "vanilla".to_string(),
                base_version: None,
                loader_version: None,
            },
            Version {
                id: "26.3".to_string(),
                type_field: "release".to_string(),
                url: String::new(),
                time: String::new(),
                release_time: "2026-10-01T00:00:00Z".to_string(),
                incomplete: false,
                loader: "vanilla".to_string(),
                base_version: None,
                loader_version: None,
            },
        ];
        // Mirrors the comparator in list_versions. Must not panic and must put
        // timestamped entries first, newest first.
        versions.sort_by(|a, b| {
            a.release_time
                .is_empty()
                .cmp(&b.release_time.is_empty())
                .then_with(|| b.release_time.cmp(&a.release_time))
                .then_with(|| compare_versions(&b.id, &a.id))
                .then_with(|| b.id.cmp(&a.id))
        });
        assert_eq!(
            versions.iter().map(|v| v.id.as_str()).collect::<Vec<_>>(),
            vec!["26.4", "26.3", "custom-no-time"]
        );
    }

    #[test]
    fn maven_paths_stay_inside_libraries() {
        assert_eq!(
            maven_path(&library("net.fabricmc:fabric-loader:0.17.2")).as_deref(),
            Some("net/fabricmc/fabric-loader/0.17.2/fabric-loader-0.17.2.jar")
        );
        assert!(maven_path(&library("net.fabricmc:fabric-loader:../../evil")).is_none());
        assert!(safe_relative_path("../outside").is_none());
        assert!(safe_relative_path("/absolute").is_none());
    }

    #[test]
    fn remote_file_names_and_asset_hashes_are_validated() {
        assert_eq!(safe_file_component("26"), Some("26"));
        assert_eq!(
            safe_file_component("log4j2-xml.xml"),
            Some("log4j2-xml.xml")
        );
        assert!(safe_file_component("../26").is_none());
        assert!(safe_file_component("a/b").is_none());
        assert!(safe_file_component("a\\b").is_none());
        assert!(safe_file_component("..").is_none());
        assert!(is_sha1_hex("0123456789abcdef0123456789abcdef01234567"));
        assert!(!is_sha1_hex("../../0123456789abcdef0123456789abcdef01"));
        assert!(!is_sha1_hex("not-a-hash"));
    }

    #[test]
    fn rejects_parent_traversal_in_inherited_metadata() {
        let game_dir = temp_game_dir("inherit-traversal");
        write_version(&game_dir, "26.3", Some("../outside"), Some("26"), true);
        assert!(resolve_version_detail(&game_dir, "26.3").is_err());
        fs::remove_dir_all(&game_dir).ok();
    }

    #[test]
    fn maps_minecraft_versions_to_neoforge_lines() {
        assert_eq!(neoforge_prefix("1.20.1"), "47.1");
        assert_eq!(neoforge_prefix("1.21.1"), "21.1");
        assert_eq!(neoforge_prefix("1.21"), "21.0");
        assert_eq!(neoforge_prefix("26.3"), "26.3");
    }

    #[test]
    fn library_identity_ignores_version_but_keeps_classifier() {
        assert_eq!(
            library_identity(&library("org.ow2.asm:asm:9.5")),
            library_identity(&library("org.ow2.asm:asm:9.7"))
        );
        assert_ne!(
            library_identity(&library("org.lwjgl:lwjgl:3.4.3")),
            library_identity(&library("org.lwjgl:lwjgl:3.4.3:natives-linux"))
        );
    }

    #[test]
    fn fully_installed_requires_jar_and_asset_index() {
        let game_dir = temp_game_dir("installed");
        write_version(&game_dir, "26.3", None, Some("26"), true);
        assert!(is_version_fully_installed(&game_dir, "26.3"));

        fs::remove_file(game_dir.join("versions/26.3/26.3.jar")).unwrap();
        assert!(!is_version_fully_installed(&game_dir, "26.3"));

        fs::remove_dir_all(&game_dir).ok();
    }

    #[test]
    fn fully_installed_uses_base_jar_for_loaders() {
        let game_dir = temp_game_dir("loader");
        write_version(&game_dir, "1.20.1", None, Some("5"), true);
        write_version(
            &game_dir,
            "1.20.1-fabric-0.17.2",
            Some("1.20.1"),
            None,
            false,
        );
        assert!(is_version_fully_installed(
            &game_dir,
            "1.20.1-fabric-0.17.2"
        ));

        fs::remove_file(game_dir.join("assets/indexes/5.json")).unwrap();
        assert!(!is_version_fully_installed(
            &game_dir,
            "1.20.1-fabric-0.17.2"
        ));

        fs::remove_dir_all(&game_dir).ok();
    }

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

    #[test]
    fn compares_dotted_versions_numerically() {
        assert_eq!(
            compare_versions("10.0.99999", "10.0.17134"),
            std::cmp::Ordering::Greater
        );
        assert_eq!(
            compare_versions("10.0.1", "10.0.1"),
            std::cmp::Ordering::Equal
        );
        assert_eq!(compare_versions("9.9", "10.0"), std::cmp::Ordering::Less);
    }

    #[test]
    fn strips_real_inherited_gc_flags_only() {
        assert!(super::is_inherited_gc_arg("-XX:+UseG1GC"));
        assert!(super::is_inherited_gc_arg("-XX:-UseG1GC"));
        assert!(super::is_inherited_gc_arg("-XX:+UseZGC"));
        assert!(super::is_inherited_gc_arg("-XX:+ParallelRefProcEnabled"));
        assert!(super::is_inherited_gc_arg(
            "-XX:InitiatingHeapOccupancyPercent=15"
        ));
        assert!(!super::is_inherited_gc_arg("-XX:+UseCompressedOops"));
        assert!(!super::is_inherited_gc_arg(
            "-XX:+UnlockExperimentalVMOptions"
        ));
    }

    #[test]
    fn mod_version_keeps_version_only_dependencies() {
        // Modrinth sometimes returns a required dependency that only carries a
        // version id. Dropping those was why some mods installed without the
        // library they need.
        let parsed = mod_version_from_json(&json!({
            "id": "version-1",
            "project_id": "project-1",
            "name": "Example Mod 1.0",
            "version_number": "1.0",
            "version_type": "release",
            "game_versions": ["1.21.1"],
            "loaders": ["fabric"],
            "date_published": "2026-01-01T00:00:00Z",
            "downloads": 42,
            "files": [{
                "url": "https://example.invalid/example.jar",
                "filename": "example-1.0.jar",
                "size": 1234,
                "primary": true,
                "hashes": { "sha1": "abc" }
            }],
            "dependencies": [
                { "version_id": "dep-version", "project_id": null, "dependency_type": "required" },
                { "version_id": null, "project_id": "dep-project", "dependency_type": "required" },
                { "version_id": null, "project_id": "optional-project", "dependency_type": "optional" },
                { "version_id": "dup", "project_id": "dep-project", "dependency_type": "required" },
                { "version_id": null, "project_id": null, "dependency_type": "required" }
            ]
        }))
        .expect("version payload should parse");

        assert_eq!(parsed.id, "version-1");
        assert_eq!(parsed.project_id, "project-1");
        assert_eq!(parsed.file.filename, "example-1.0.jar");
        assert_eq!(
            parsed.required.len(),
            2,
            "optional + empty deps are dropped"
        );
        assert_eq!(
            parsed.required[0].version_id.as_deref(),
            Some("dep-version")
        );
        assert!(parsed.required[0].project_id.is_empty());
        assert_eq!(parsed.required[1].project_id, "dep-project");
        // The duplicate project entry must not be queued twice.
        assert_eq!(
            parsed
                .required
                .iter()
                .filter(|dependency| dependency.project_id == "dep-project")
                .count(),
            1
        );
    }

    #[test]
    fn mod_version_prefers_the_primary_file() {
        let parsed = mod_version_from_json(&json!({
            "id": "v",
            "files": [
                { "url": "https://example.invalid/sources.jar", "filename": "sources.jar", "primary": false },
                { "url": "https://example.invalid/mod.jar", "filename": "mod.jar", "primary": true }
            ]
        }))
        .expect("version payload should parse");
        assert_eq!(parsed.file.filename, "mod.jar");
        assert_eq!(parsed.version_type, "release");
        assert_eq!(parsed.name, "Mod");
    }

    #[test]
    fn matches_feature_rules_only_when_requested() {
        let rule = serde_json::json!({
            "action": "allow",
            "features": { "has_custom_resolution": true }
        });
        let mut features = super::default_features();
        assert!(!json_rule_matches(&rule, &features));
        features.insert("has_custom_resolution".to_string(), true);
        assert!(json_rule_matches(&rule, &features));
    }
}
