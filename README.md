

<p align="center">
  <img src="src/assets/logo.png" width="128" alt="FlintLauncher logo" />
</p>

<h1 align="center">FlintLauncher</h1>

<p align="center">
  An offline-first launcher for <strong>Minecraft: Java Edition</strong>, built with Tauri 2, Rust, SolidJS, and Vite.
</p>

> **Fan project.** FlintLauncher is not affiliated with Mojang Studios or Microsoft. Minecraft is a trademark of Mojang Synergies AB. Game assets belong to their respective owners; see [Assets and licenses](#assets-and-licenses).

## What it does

- **Minecraft: Java Edition plus mod loaders.** The installer supports Vanilla, Fabric, Quilt, Forge, and NeoForge, each in its own version folder.
- **Customizable.** Accent color, sixteen official Minecraft Play-page backgrounds, reduced motion, news cards, custom resolution, JVM performance flags, and per-installation icons are configurable from Settings.
- **Offline accounts.** Create, switch, and delete local profiles without Microsoft or Mojang sign-in. Names are validated as 3 to 16 letters, numbers, or underscores.
- **Explicit, non-blocking downloads.** Opening the launcher only scans local files. Installing a version requires confirmation, then downloads in a bottom bar with overall byte progress, speed, ETA, pause, resume, and stop while you keep using the launcher.
- **Real installs.** The launcher reads Mojang's version metadata, downloads the client, libraries, native files, asset index, and assets, verifies downloads against Mojang's SHA-1/size data, and writes the version JSON last so a partial install never looks complete.
- **Housekeeping.** Change the game folder with a native folder picker, open the game or version folder, uninstall versions, and open the logs folder directly from the launcher.
- **Signed self-updates.** The update button reads `latest.json` from GitHub Releases, verifies the signed bundle, installs it, and restarts.
- **Windows, macOS, and Linux builds** produced in CI, including a universal macOS application.

## What changed in 1.1.3

This is the maintenance release after the 1.1.2 bug-audit build.

- **Fixed the fatal JVM crash.** Minecraft version metadata can select more than one garbage collector (`-XX:+UseZGC` together with `-XX:+UseG1GC`); modern JVMs treat that as fatal during VM init. FlintLauncher now strips inherited collector selectors before applying its own launch options, so the game starts again.
- **Readable console.** The in-app console and saved logs now strip Mojang's log4j XML scaffolding and keep the real log messages and throwables which makes it alot cleaner and easier to focus and read
- **Correct version labels.** Installed versions in the installations list and version picker now show the real version id instead of a shared "Release" label.
- **Honest memory scale.** The memory slider scale and the installed-memory label now show real values instead of rounded ones.
- **Steadier shortcuts.** Range inputs no longer swallow global tab/launch shortcuts.
- **Cleaned up.** Unused demo button styles and icon removed, live content stays real, and the release version is now consistently 1.1.3.

## Downloads and network use

| Action | Network access |
| --- | --- |
| Opening the launcher | None. Reads profiles, the game directory, Java version, and installed versions. |
| Browsing tabs, accounts, settings | None. |
| Pressing **Download & install** | Downloads the version manifest, client jar, libraries, natives, asset index, and assets from Mojang. |
| Pressing **PLAY** | None. Launches from local files. |
| Pressing **Check for updates** | Reads `latest.json` from GitHub Releases. |
| News, Realms, and external links | Opens the page in your browser. |

Installs can be several hundred megabytes. Files that are already complete are reused, so retrying after a failure does not start over.

## Offline accounts and limits

Profiles are stored in `flint_accounts.json` inside the game directory (`.minecraft` by default). The launcher never overwrites Mojang's `launcher_profiles.json`. Each profile gets a local UUID and the offline identity used by the game.

Because there is no Microsoft authentication:

- Single-player works.
- Servers running in **offline mode** can be joined.
- Online-mode servers, Realms, Microsoft-account skins, and other online services are unavailable. Use the official launcher for those.

## Requirements

To run a release build:

- Windows 10/11, macOS 11+, or a Linux desktop with WebKitGTK 4.1.
- **Java on your `PATH`.** Each version declares its minimum: 26.3 needs Java 25, and older versions fall back to Java 8 when metadata has no `javaVersion` block. The launcher parses `java -version` and rejects runtimes that are too old.

To build from source:

- **Rust** stable with Cargo. The crate uses edition 2024.
- **Node.js 20+** and npm.
- Tauri 2 system dependencies. On Debian/Ubuntu:

  ```bash
  sudo apt install libgtk-3-dev libwebkit2gtk-4.1-dev libsoup-3.0-dev \
    libjavascriptcoregtk-4.1-dev librsvg2-dev libssl-dev \
    libayatana-appindicator3-dev patchelf
  ```

## Run from source

```bash
# Install frontend dependencies
npm install

# If npm cannot reach the registry in a sandbox, use the bundled
# curl-based installer instead (requires curl, tar, and gzip):
npm run install:curl

# Start the desktop app with hot reload
npm run tauri dev
```

Build release bundles:

```bash
npm run tauri build
```

Frontend-only development:

```bash
npm run dev      # Vite dev server on http://127.0.0.1:1420
npm run build    # production frontend in dist/
```

Backend checks:

```bash
cd src-tauri
cargo fmt --check
cargo check --offline
cargo test
```

## Configuration

- **Game directory.** Change it in Settings. The default is the standard `.minecraft` folder for your platform. Set `MC_LAUNCHER_DIR` to override it before launch.
- **Memory.** Choose 1 GB up to installed memory minus 1 GB (maximum 32 GB) in Settings. 2 GB is enough for vanilla.
- **Versions.** The selector offers the latest release and snapshot advertised by Mojang's version manifest, plus versions already installed locally. A bundled fallback keeps the picker usable offline. Other version IDs can be entered under **Installations → New installation**; the ID is resolved against Mojang's manifest only when you confirm the install.

## Project layout

```text
src-tauri/
  src/lib.rs              Rust commands: local scans, profiles, install, launch
  src/main.rs             Tauri entry point
  tests/fixtures/         Real Mojang metadata used by parser tests
  tauri.conf.json         Window, bundle, and updater configuration
src/
  App.tsx                 Shell, routing, and local-only startup checks
  App.css                 Design system and layout
  store.ts                Reactive state and Tauri command wrappers
  types.ts                Shared TypeScript types
  components/
    Sidebar.tsx           Brand, account bar, Java Edition entry, tools
    AccountMenu.tsx       Offline account CRUD + delete confirmation
    JavaTabs.tsx          Java Edition section tabs
    PlayTab.tsx           Hero, version selector, PLAY/INSTALL, news cards
    VersionDropdown.tsx   Version picker with install status
    PlayButton.tsx        PLAY / INSTALL / LAUNCHING button
    InstallDialog.tsx     Confirmation, progress, and failure details
    InstallationsTab.tsx  Installed versions and new-installation picker
    ModsTab.tsx           Modrinth + CurseForge library
    Modal.tsx             Shared dialog
    UpdateButton.tsx      Signed self-update flow
    SettingsTab.tsx       Game directory, memory, Java, accounts, updates, mods
    SkinsTab.tsx          Local profile and skin information
    PatchNotesTab.tsx     Live patch notes from Mojang
    WhatsNewTab.tsx       Launcher release notes
  assets/images/          Hero, news art, game icons, Java Edition logo
  assets/fonts/           Noto Sans and Press Start 2P
scripts/curl-install.js   Minimal npm replacement for sandboxed builds
.github/workflows/        Cross-platform release workflow, GitHub Pages deploy
```

## Tauri commands

| Command | Purpose | Network |
| --- | --- | --- |
| `get_game_dir` / `set_game_dir` | Read or change the game directory. | No |
| `list_versions` | Scan local `versions/` folders. | No |
| `is_version_installed` | Check for the client jar, version JSON, and asset index. | No |
| `get_version_detail` | Read an installed version JSON. | No |
| `list_profiles` / `save_profiles` | Read/write offline profiles. | No |
| `create_offline_profile` / `login_offline` | Create a local profile with a UUID. | No |
| `launch_game` | Build arguments, extract natives, and spawn Java. | No |
| `check_java_installed` | Report the detected and required Java major versions and the binary path. | No |
| `system_memory` | Report installed physical memory for the RAM slider. | No |
| `open_game_subdir` | Create and open worlds, screenshots, resource packs, shader packs, mods, or logs. | No |
| `save_console_log` | Write the in-app console to a timestamped file in `logs/`. | No |
| `fetch_versions` | Fetch Mojang's version manifest. | Yes, explicit |
| `install_version` | Download, verify, and install a version. | Yes, explicit |
| `repair_version` | Clear a version folder and reinstall it to recover from partial downloads. | Yes, explicit |
| `fetch_patch_notes` | Fetch Mojang's live Java patch notes feed. | Yes, explicit |
| `fetch_news` | Fetch Mojang's live Java news feed. | Yes, explicit |
| `install_mod` / `list_mods_dir` / `delete_mod` / `set_mod_enabled` | Manage mods in the shared mods folder. | Only the chosen Modrinth/CurseForge source |
| `restart_app` | Restart after applying an update. | No |

`install_version` is the only command that downloads game files. The frontend calls it exclusively from the confirmation dialog.

## CI and releases

`.github/workflows/release.yml` runs on pushes to `main` and on manual dispatch. It builds:

- Windows: `.exe` (NSIS) and `.msi`
- Linux: `.deb`, `.rpm`, and `.AppImage`
- macOS: universal `.app` and `.dmg` (Apple Silicon and Intel)
- Updater artifacts (`.sig`) and `latest.json`

The workflow creates a **draft** GitHub Release with tag `flintlauncher-v<version>`. A verification job then checks that every installer type (`.msi`, `.exe`, `.deb`, `.AppImage`, `.dmg`, `.app.tar.gz`, `.sig`) and a matching `latest.json` with Windows, macOS, and Linux entries were uploaded. A draft does not serve `releases/latest/download/latest.json`, so publish the draft before expecting the in-app updater to find it.

Updater signing uses the `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` repository secrets. The matching public key is in `src-tauri/tauri.conf.json`.

The Windows and macOS installers are not code-signed with an Apple Developer ID or a Windows Authenticode certificate. The updater signatures are separate and are always verified.

Repository: <https://github.com/hasaanamerravid-source/FlintLauncher>

## Verification

The current tree passes:

```bash
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build
cd src-tauri && cargo fmt --check && cargo test
```

The parser tests include Mojang's real `26.3` metadata and a minimal modern manifest without top-level download paths. A full game launch cannot be exercised in CI without downloading a Minecraft version and running a desktop session.

## Assets and licenses

- Source code: MIT. See [LICENSE](LICENSE).
- Minecraft art, the Java Edition logo, game icons, Steve skin, and the official wallpapers: property of Mojang Studios/Microsoft. Wallpapers are included for a non-commercial fan project and were sourced from the Minecraft Wiki's copies of official Mojang artwork. Remove or replace them if you redistribute this for other purposes.
- Noto Sans and Press Start 2P: SIL Open Font License.
- The FlintLauncher name and grass-block icon are original artwork for this project.
- This project is not approved by or associated with Mojang Studios or Microsoft.
