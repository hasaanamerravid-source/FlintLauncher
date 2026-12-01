use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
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
    pub asset_index: AssetIndex,
    pub assets: String,
    pub downloads: Downloads,
    pub arguments: Option<GameArguments>,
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
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LibraryDownloads {
    pub artifact: Option<Download>,
    pub classifiers: Option<HashMap<String, Download>>,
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

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Download {
    pub path: String,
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

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Downloads {
    pub client: Option<Download>,
    pub server: Option<Download>,
}

#[derive(Debug, Serialize, Deserialize, Clone, Default)]
pub struct GameArguments {
    #[serde(default)]
    pub game: Vec<Value>,
    #[serde(default)]
    pub jvm: Vec<Value>,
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
        let game_dir = default_game_dir();
        fs::create_dir_all(&game_dir)?;
        Ok(Self {
            versions: RwLock::new(Vec::new()),
            profiles: RwLock::new(Vec::new()),
            game_dir: RwLock::new(game_dir),
            http: reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(30))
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
    game_dir.join("launcher_profiles.json")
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
    *g = path;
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
            let v: Value = serde_json::from_str(&raw).unwrap_or(Value::Null);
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
    let jar_path = ver_dir.join(format!("{}.jar", version_id));
    if !json_path.exists() || !jar_path.exists() {
        return Ok(false);
    }
    if let Ok(raw) = fs::read_to_string(&json_path) {
        if let Ok(v) = serde_json::from_str::<Value>(&raw) {
            if let Some(index_id) = v
                .get("assetIndex")
                .and_then(|a| a.get("id"))
                .and_then(|i| i.as_str())
            {
                let idx = assets_dir(&game_dir)
                    .join("indexes")
                    .join(format!("{}.json", index_id));
                if !idx.exists() {
                    return Ok(false);
                }
            }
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
    let profiles: Vec<Profile> = serde_json::from_str(&text).unwrap_or_default();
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
    fs::write(&path, json).map_err(|e| e.to_string())?;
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
    let profile = Profile {
        id,
        name: name.clone(),
        type_field: "offline".to_string(),
        access_token: None,
        username: Some(name.clone()),
        uuid: Some(Uuid::new_v4().to_string()),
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
    let client_jar = version_dir.join(format!("{}.jar", request.version_id));

    if !json_path.exists() || !client_jar.exists() {
        return Err(format!(
            "Minecraft {} is not installed yet. Click INSTALL first.",
            request.version_id
        ));
    }

    // Read the version detail from disk. No network request at launch time.
    let raw = fs::read_to_string(&json_path).map_err(|e| e.to_string())?;
    let detail: VersionDetail =
        serde_json::from_str(&raw).map_err(|e| format!("Invalid version metadata: {}", e))?;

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

    // Build the classpath from the client jar + every applicable library.
    let mut classpath_entries: Vec<String> = vec![client_jar.to_string_lossy().to_string()];
    for lib in &detail.libraries {
        if !should_apply_library(lib) {
            continue;
        }
        if let Some(art) = lib.downloads.as_ref().and_then(|d| d.artifact.as_ref()) {
            let p = lib_dir.join(&art.path);
            if p.exists() {
                classpath_entries.push(p.to_string_lossy().to_string());
            }
        }
        if let Some(natives) = &lib.natives {
            let native_key = platform_native_key();
            if let Some(native_name) = natives.get(&native_key) {
                if let Some(native_dl) = lib
                    .downloads
                    .as_ref()
                    .and_then(|d| d.classifiers.as_ref())
                    .and_then(|c| c.get(native_name))
                {
                    let native_path = lib_dir.join(&native_dl.path);
                    if native_path.exists() {
                        classpath_entries.push(native_path.to_string_lossy().to_string());
                    }
                }
            }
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
    vars.insert("assets_index_name", detail.assets.clone());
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
    args.insert(0, format!("-Xmx{}M", max_memory));
    args.push(detail.main_class.clone());
    args.extend(game_args);

    // Actually start the game (previous version only printed the command).
    let mut command = Command::new("java");
    command.args(&args).current_dir(&game_dir_path);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        command.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    let child = command.spawn().map_err(|e| {
        format!(
            "Could not start Java ({}). Install Java 21+ and make sure `java` is on your PATH.",
            e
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

#[tauri::command(rename_all = "snake_case")]
async fn check_java_installed() -> Result<bool, String> {
    // Modern Minecraft (1.20.5+) needs Java 21 or newer, so a successful
    // `java -version` is not enough: parse the major version too.
    let output = match Command::new("java").arg("-version").output() {
        Ok(output) => output,
        Err(_) => return Ok(false),
    };
    let text = format!(
        "{}\n{}",
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
    Ok(java_major_version(&text).is_some_and(|major| major >= 21))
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

fn rule_os_matches(os: &LibraryRuleOs) -> bool {
    let name_ok = os
        .name
        .as_deref()
        .map_or(true, |name| name == current_os_name());
    let arch_ok = os
        .arch
        .as_deref()
        .map_or(true, |arch| arch == current_arch());
    name_ok && arch_ok
}

fn should_apply_library(lib: &Library) -> bool {
    let Some(rules) = &lib.rules else {
        return true;
    };
    // If the list only contains "disallow" rules, the default is allowed.
    let has_allow = rules.iter().any(|r| r.action == "allow");
    let mut allow = !has_allow;
    for rule in rules {
        let os_match = rule.os.as_ref().map_or(true, rule_os_matches);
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

async fn download_file(client: &reqwest::Client, url: &str, dest: &Path) -> Result<(), String> {
    if let Some(p) = dest.parent() {
        fs::create_dir_all(p).map_err(|e| e.to_string())?;
    }
    // Skip if already downloaded
    if dest.exists() {
        return Ok(());
    }
    let bytes = client
        .get(url)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .bytes()
        .await
        .map_err(|e| e.to_string())?;
    fs::write(dest, bytes).map_err(|e| e.to_string())?;
    Ok(())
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

    emit_install(
        &app,
        "preparing",
        "Contacting Mojang services…".to_string(),
        0,
        1,
    );

    // 1. Fetch + store the raw version JSON
    let manifest_text = http
        .get(VERSION_MANIFEST_URL)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    let manifest: VersionManifest =
        serde_json::from_str(&manifest_text).map_err(|e| e.to_string())?;
    let entry = manifest
        .versions
        .iter()
        .find(|v| v.id == version_id)
        .ok_or_else(|| format!("Version {} not found", version_id))?;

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
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    fs::write(ver_dir.join(format!("{}.json", version_id)), &raw_json)
        .map_err(|e| e.to_string())?;

    let detail: VersionDetail = serde_json::from_str(&raw_json).map_err(|e| e.to_string())?;

    // 2. Asset index first (we need it to know how many files to download).
    let assets = assets_dir(&game_dir);
    let idx_dir = assets.join("indexes");
    fs::create_dir_all(&idx_dir).map_err(|e| e.to_string())?;
    let idx_path = idx_dir.join(format!("{}.json", detail.asset_index.id));
    emit_install(&app, "assets", "Downloading asset index…".to_string(), 0, 1);
    download_file(&http, &detail.asset_index.url, &idx_path).await?;

    let mut asset_objects: Vec<(String, String)> = Vec::new(); // (hash, relative path)
    if let Ok(idx_text) = fs::read_to_string(&idx_path) {
        if let Ok(idx_json) = serde_json::from_str::<serde_json::Value>(&idx_text) {
            if let Some(objects) = idx_json.get("objects").and_then(|o| o.as_object()) {
                for (_name, obj) in objects {
                    if let Some(hash) = obj.get("hash").and_then(|h| h.as_str()) {
                        let prefix = &hash[..2.min(hash.len())];
                        asset_objects.push((hash.to_string(), prefix.to_string()));
                    }
                }
            }
        }
    }

    // 3. Compute total work: client + libraries/natives + asset index + assets.
    let libraries: Vec<&Library> = detail
        .libraries
        .iter()
        .filter(|lib| should_apply_library(lib))
        .collect();
    let mut total: u64 = 2; // client jar + asset index
    for lib in &libraries {
        if lib
            .downloads
            .as_ref()
            .and_then(|d| d.artifact.as_ref())
            .is_some()
        {
            total += 1;
        }
        if let Some(natives) = &lib.natives {
            if let Some(native_name) = natives.get(&platform_native_key()) {
                if lib
                    .downloads
                    .as_ref()
                    .and_then(|d| d.classifiers.as_ref())
                    .and_then(|c| c.get(native_name))
                    .is_some()
                {
                    total += 1;
                }
            }
        }
    }
    total += asset_objects.len() as u64;
    let mut done: u64 = 1; // asset index already downloaded

    // 4. Client JAR
    if let Some(client) = &detail.downloads.client {
        emit_install(
            &app,
            "client",
            "Downloading Minecraft client…".to_string(),
            done,
            total,
        );
        let jar = ver_dir.join(format!("{}.jar", version_id));
        download_file(&http, &client.url, &jar).await?;
    }
    done += 1;

    // 5. Libraries (+ natives classifier jars)
    let lib_dir = libraries_dir(&game_dir);
    for (index, lib) in libraries.iter().enumerate() {
        if let Some(downloads) = &lib.downloads {
            if let Some(art) = &downloads.artifact {
                download_file(&http, &art.url, &lib_dir.join(&art.path)).await?;
                done += 1;
            }
            // natives classifier
            if let Some(natives) = &lib.natives {
                let key = platform_native_key();
                if let Some(native_name) = natives.get(&key) {
                    if let Some(classifiers) = &downloads.classifiers {
                        if let Some(nat) = classifiers.get(native_name) {
                            download_file(&http, &nat.url, &lib_dir.join(&nat.path)).await?;
                            done += 1;
                        }
                    }
                }
            }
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

    // 6. Download individual assets
    let obj_root = assets.join("objects");
    for (index, (hash, prefix)) in asset_objects.iter().enumerate() {
        let dest = obj_root.join(prefix).join(hash);
        if !dest.exists() {
            let url = format!(
                "https://resources.download.minecraft.net/{}/{}",
                prefix, hash
            );
            // best-effort; don't fail the whole install on a single asset
            let _ = download_file(&http, &url, &dest).await;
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
        .manage(Arc::new(AppState::new().expect("failed to init state")))
        .invoke_handler(tauri::generate_handler![
            get_game_dir,
            set_game_dir,
            fetch_versions,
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
            restart_app,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::java_major_version;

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
