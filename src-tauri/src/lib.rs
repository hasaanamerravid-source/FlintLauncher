use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::Arc;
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
    pub main_class: String,
    pub minecraft_arguments: Option<String>,
    pub game_arguments: Option<Vec<Value>>,
    pub libraries: Vec<Library>,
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
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LibraryRuleOs {
    pub name: String,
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
    pub total_size: u64,
    pub url: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct Downloads {
    pub client: Option<Download>,
    pub server: Option<Download>,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct GameArguments {
    pub game: Vec<Value>,
    pub jvm: Vec<Value>,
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
                .user_agent("MinecraftLauncher/1.0 (https://minecraft.net/)")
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
            return Path::new(&d)
                .join("Library/Application Support/minecraft");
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
async fn set_game_dir(
    state: tauri::State<'_, Arc<AppState>>,
    dir: String,
) -> Result<(), String> {
    let path = PathBuf::from(&dir);
    fs::create_dir_all(&path).map_err(|e| e.to_string())?;
    let mut g = state.game_dir.write().await;
    *g = path;
    Ok(())
}

#[tauri::command(rename_all = "snake_case")]
async fn fetch_versions(
    state: tauri::State<'_, Arc<AppState>>,
) -> Result<VersionManifest, String> {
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
    let v = state.versions.read().await;
    if v.is_empty() {
        // try fetching
        drop(v);
        return fetch_versions(state).await.map(|m| m.versions);
    }
    Ok(v.clone())
}

#[tauri::command(rename_all = "snake_case")]
async fn get_version_detail(version_id: String) -> Result<VersionDetail, String> {
    // First fetch manifest to get the version URL
    let manifest_text = reqwest::Client::new()
        .get(VERSION_MANIFEST_URL)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    let manifest: VersionManifest = serde_json::from_str(&manifest_text).map_err(|e| e.to_string())?;
    let version_entry = manifest
        .versions
        .iter()
        .find(|v| v.id == version_id)
        .ok_or_else(|| format!("Version {} not found in manifest", version_id))?;
    let detail_text = reqwest::Client::new()
        .get(&version_entry.url)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    let detail: VersionDetail = serde_json::from_str(&detail_text).map_err(|e| e.to_string())?;
    Ok(detail)
}

#[tauri::command(rename_all = "snake_case")]
async fn list_profiles(
    state: tauri::State<'_, Arc<AppState>>,
) -> Result<Vec<Profile>, String> {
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

    // Fetch version detail
    let detail = get_version_detail(request.version_id.clone()).await?;

    // Build classpath from libraries
    let mut classpath_entries: Vec<String> = Vec::new();
    let lib_dir = libraries_dir(&game_dir_path);
    let client_jar = versions_dir(&game_dir_path)
        .join(&request.version_id)
        .join(format!("{}.jar", request.version_id));

    // Add client jar
    if client_jar.exists() {
        classpath_entries.push(client_jar.to_string_lossy().to_string());
    }

    // Add libraries
    for lib in &detail.libraries {
        if !should_apply_library(lib) {
            continue;
        }
        let lib_path = resolve_library_path(&lib_dir, lib);
        if let Some(p) = lib_path {
            if p.exists() {
                classpath_entries.push(p.to_string_lossy().to_string());
            }
            // natives
            if let Some(ref natives) = lib.natives {
                let native_key = platform_native_key();
                if let Some(native_name) = natives.get(&native_key) {
                    if let Some(ref downloads) = lib.downloads {
                        if let Some(classifiers) = &downloads.classifiers {
                            if let Some(native_dl) = classifiers.get(native_name) {
                                let native_path = lib_dir.join(&native_dl.path);
                                if native_path.exists() {
                                    classpath_entries.push(native_path.to_string_lossy().to_string());
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    let classpath = classpath_entries.join(if cfg!(target_os = "windows") { ";" } else { ":" });

    // Build JVM arguments
    let mut jvm_args: Vec<String> = Vec::new();
    jvm_args.push("-Xmx1G".to_string());
    if let Some(mem) = request.max_memory {
        jvm_args = jvm_args
            .into_iter()
            .filter(|a| !a.starts_with("-Xmx"))
            .collect();
        jvm_args.push(format!("-Xmx{}M", mem));
    }
    jvm_args.push("-Djava.library.path=".to_string()
        + &lib_dir.to_string_lossy());
    jvm_args.push("-Dminecraft.launcher.brand=tauri-launcher".to_string());
    jvm_args.push("-Dminecraft.launcher.version=1.0.0".to_string());

    // Find main class
    let main_class = detail.main_class;

    // Build game arguments (simplified - use minecraft_arguments if present)
    let mut game_args: Vec<String> = Vec::new();
    if let Some(args) = &detail.minecraft_arguments {
        // Very basic token replacement
        let arg_str = args
            .replace("${auth_player_name}", request.profile_id.as_str())
            .replace("${version_name}", &request.version_id)
            .replace("${game_directory}", &game_dir)
            .replace("${assets_root}", &assets_dir(&game_dir_path).to_string_lossy())
            .replace("${assets_index_name}", &detail.assets)
            .replace("${auth_uuid}", "00000000-0000-0000-0000-000000000000")
            .replace("${auth_access_token}", "offline")
            .replace("${user_type}", "mojang")
            .replace("${version_type}", detail.type_field.as_str())
            .replace("${resolution_width}", &request.width.unwrap_or(857).to_string())
            .replace("${resolution_height}", &request.height.unwrap_or(460).to_string());
        for token in arg_str.split(' ') {
            if !token.is_empty() {
                game_args.push(token.to_string());
            }
        }
    }

    let java_cmd = "java";
    let mut full_cmd: Vec<String> = Vec::new();
    full_cmd.push(java_cmd.to_string());
    full_cmd.extend(jvm_args);
    full_cmd.push("-cp".to_string());
    full_cmd.push(classpath.clone());
    full_cmd.push(main_class);
    full_cmd.extend(game_args);

    Ok(LaunchResult {
        success: true,
        message: format!("Launching Minecraft {}", request.version_id),
        command: Some(full_cmd.join(" ")),
    })
}

#[tauri::command(rename_all = "snake_case")]
async fn check_java_installed() -> Result<bool, String> {
    use std::process::Command;
    let output = Command::new("java").arg("-version").output();
    match output {
        Ok(o) => Ok(o.status.success()),
        Err(_) => Ok(false),
    }
}

// -----------------------------------------------------------------------------
// Library resolution helpers
// -----------------------------------------------------------------------------

fn should_apply_library(lib: &Library) -> bool {
    if let Some(rules) = &lib.rules {
        let mut allow = false;
        for rule in rules {
            let os_match = rule.os.as_ref().map_or(true, |os| {
                os.name == "windows" || os.name == "osx" || os.name == "linux"
            });
            if os_match {
                match rule.action.as_str() {
                    "allow" => allow = true,
                    "disallow" => allow = false,
                    _ => {}
                }
            }
        }
        allow
    } else {
        true
    }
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

fn resolve_library_path(lib_dir: &Path, lib: &Library) -> Option<PathBuf> {
    let downloads = lib.downloads.as_ref()?;
    let artifact = downloads.artifact.as_ref()?;
    Some(lib_dir.join(&artifact.path))
}

// -----------------------------------------------------------------------------
// Download + install a version (libraries, assets, client jar)
// -----------------------------------------------------------------------------

async fn download_file(
    client: &reqwest::Client,
    url: &str,
    dest: &Path,
) -> Result<(), String> {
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

#[tauri::command(rename_all = "snake_case")]
async fn install_version(
    state: tauri::State<'_, Arc<AppState>>,
    version_id: String,
) -> Result<String, String> {
    let game_dir = state.game_dir.read().await.clone();
    let http = state.http.clone();

    // 1. Fetch + store the raw version JSON
    let manifest_text = http
        .get(VERSION_MANIFEST_URL)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    let manifest: VersionManifest = serde_json::from_str(&manifest_text).map_err(|e| e.to_string())?;
    let entry = manifest
        .versions
        .iter()
        .find(|v| v.id == version_id)
        .ok_or_else(|| format!("Version {} not found", version_id))?;

    let ver_dir = versions_dir(&game_dir).join(&version_id);
    fs::create_dir_all(&ver_dir).map_err(|e| e.to_string())?;

    let raw_json = http
        .get(&entry.url)
        .send()
        .await
        .map_err(|e| e.to_string())?
        .text()
        .await
        .map_err(|e| e.to_string())?;
    fs::write(ver_dir.join(format!("{}.json", version_id)), &raw_json).map_err(|e| e.to_string())?;

    let detail: VersionDetail = serde_json::from_str(&raw_json).map_err(|e| e.to_string())?;

    // 2. Client JAR
    if let Some(client) = &detail.downloads.client {
        let jar = ver_dir.join(format!("{}.jar", version_id));
        download_file(&http, &client.url, &jar).await?;
    }

    // 3. Libraries (+ natives classifier jars)
    let lib_dir = libraries_dir(&game_dir);
    for lib in &detail.libraries {
        if !should_apply_library(lib) {
            continue;
        }
        if let Some(downloads) = &lib.downloads {
            if let Some(art) = &downloads.artifact {
                download_file(&http, &art.url, &lib_dir.join(&art.path)).await?;
            }
            // natives classifier
            if let Some(natives) = &lib.natives {
                let key = platform_native_key();
                if let Some(native_name) = natives.get(&key) {
                    if let Some(classifiers) = &downloads.classifiers {
                        if let Some(nat) = classifiers.get(native_name) {
                            download_file(&http, &nat.url, &lib_dir.join(&nat.path)).await?;
                        }
                    }
                }
            }
        }
    }

    // 4. Asset index + assets
    let assets = assets_dir(&game_dir);
    let idx_dir = assets.join("indexes");
    fs::create_dir_all(&idx_dir).map_err(|e| e.to_string())?;
    let idx_path = idx_dir.join(format!("{}.json", detail.asset_index.id));
    download_file(&http, &detail.asset_index.url, &idx_path).await?;

    // download individual assets
    if let Ok(idx_text) = fs::read_to_string(&idx_path) {
        if let Ok(idx_json) = serde_json::from_str::<serde_json::Value>(&idx_text) {
            if let Some(objects) = idx_json.get("objects").and_then(|o| o.as_object()) {
                let obj_root = assets.join("objects");
                for (_name, obj) in objects {
                    if let Some(hash) = obj.get("hash").and_then(|h| h.as_str()) {
                        let prefix = &hash[..2.min(hash.len())];
                        let dest = obj_root.join(prefix).join(hash);
                        if dest.exists() {
                            continue;
                        }
                        let url = format!(
                            "https://resources.download.minecraft.net/{}/{}",
                            prefix, hash
                        );
                        // best-effort; don't fail whole install on a single asset
                        let _ = download_file(&http, &url, &dest).await;
                    }
                }
            }
        }
    }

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
