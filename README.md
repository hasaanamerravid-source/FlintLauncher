# FlintLauncher

An unofficial, from-scratch **Minecraft: Java Edition** launcher with an
official-style interface, local offline accounts, and downloads that only start
when you ask for them.

Built with **Tauri 2** (Rust), **SolidJS**, **TypeScript**, and **Vite**. No
React, no Microsoft sign-in, no background installs.

> **Fan project.** Not affiliated with Mojang Studios or Microsoft. Minecraft is
> a trademark of Mojang Synergies AB. Game art, icons, and fonts belong to their
> respective owners; see [Assets and licenses](#assets-and-licenses).

## What it does

- **Official-style Java Edition page** — game sidebar, Java Edition hero art,
  version selector, large green PLAY button, and five news cards.
- **Offline accounts** — create, switch, and delete local profiles without a
  Microsoft or Mojang account. The name is validated as 3–16 letters, numbers,
  or underscores.
- **Honest downloads** — startup only scans local files. The selected version
  shows **INSTALL** when it is missing, and clicking it opens a confirmation
  dialog. Nothing downloads until you press **Download & install**.
- **Real launching** — builds the classpath and JVM/game arguments from the
  installed version JSON and starts Java. PLAY is shown once the client jar,
  version JSON, and asset index are present locally.
- **Self-update** — checks the project's GitHub Releases when you press the
  update button, verifies the signed bundle, installs it, and restarts.
- **Cross-platform** — Windows, macOS, and Linux bundles are built in CI.

Only **Minecraft: Java Edition** is supported. The Bedrock, Dungeons, and
Legends sidebar entries are visual only and show a notice when clicked.

## Downloads and network use

The launcher deliberately separates local work from network work:

| Action | Network access |
| --- | --- |
| Opening the launcher | None. Reads profiles, the game directory, Java version, and installed versions. |
| Browsing tabs, accounts, settings | None. |
| Pressing **Download & install** | Downloads the version manifest, client jar, libraries, natives, asset index, and assets from Mojang. |
| Pressing **PLAY** | None. Launches from local files. |
| Pressing **Check for updates** | Reads `latest.json` from GitHub Releases. |
| News, Realms, and external links | Opens the page in your browser. |

Downloads are resumable in the sense that files already on disk are skipped, so
retrying after a failed install does not start over. An install can be several
hundred megabytes.

## Offline accounts and limits

Profiles are stored in `launcher_profiles.json` inside the game directory
(`.minecraft` by default). Each profile gets a local UUID and the offline
identity used by the game.

Because there is no Microsoft authentication:

- Single-player works.
- Servers running in **offline mode** can be joined.
- Online-mode servers, Realms, player skins tied to a Microsoft account, and
  other online services are unavailable. Use the official launcher for those.

## Requirements

To run a prebuilt launcher:

- Windows 10/11, macOS 11+, or a Linux desktop with WebKitGTK 4.1.
- **Java 21 or newer** on your `PATH`. Modern Minecraft (1.20.5+) requires it,
  and the launcher parses `java -version` and rejects older runtimes.

To build from source:

- **Rust** stable (the crate uses edition 2024) with Cargo.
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
cargo check --offline
cargo build --release --offline
cargo test
```

## Configuration

- **Game directory** — change it in Settings. The default is the standard
  `.minecraft` folder for your platform. Set `MC_LAUNCHER_DIR` to override it
  before launch.
- **Memory** — choose 1–8 GB in Settings; 2 GB is enough for vanilla.
- **Versions** — the selector offers the current release (`26.3`) and snapshot
  (`26.4-pre-2`), plus versions already installed locally. Other version IDs can
  be entered under **Installations → New installation**; the ID is resolved
  against Mojang's manifest only when you confirm the install.

## Project layout

```
src-tauri/
  src/lib.rs              Rust commands: local scans, profiles, install, launch
  src/main.rs             Tauri entry point
  tauri.conf.json         Window, bundle, and updater configuration
src/
  App.tsx                 Shell, routing, and local-only startup checks
  App.css                 Official-style design system and layout
  store.ts                Reactive state and Tauri command wrappers
  types.ts                Shared TypeScript types
  data/news.ts            Local news card content
  components/
    Sidebar.tsx           Game list, account bar, What's New, Settings
    AccountMenu.tsx       Offline account CRUD + delete confirmation
    JavaTabs.tsx          Java Edition section tabs
    PlayTab.tsx           Hero, version selector, PLAY/INSTALL, news cards
    VersionDropdown.tsx   Version picker with install status
    PlayButton.tsx        PLAY / INSTALL / LAUNCHING button
    InstallDialog.tsx     Explicit confirmation and progress UI
    InstallationsTab.tsx  Installed versions and new-installation picker
    Modal.tsx             Shared dialog
    UpdateButton.tsx      Signed self-update flow
    SettingsTab.tsx       Game directory, memory, Java, accounts, updates
    RealmsTab.tsx         Realms information (official launcher only)
    SkinsTab.tsx          Local profile and skin information
    PatchNotesTab.tsx     Local release notes
    WhatsNewTab.tsx       Launcher release notes
  assets/images/          Hero, news art, game icons, Java Edition logo
  assets/fonts/           Noto Sans and Press Start 2P
scripts/curl-install.js   Minimal npm replacement for sandboxed builds
.github/workflows/        Cross-platform release workflow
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
| `launch_game` | Build arguments and spawn Java. | No |
| `check_java_installed` | Require a Java 21+ runtime. | No |
| `fetch_versions` | Fetch Mojang's version manifest. | Yes, explicit |
| `install_version` | Download and install a version. | Yes, explicit |
| `restart_app` | Restart after applying an update. | No |

`install_version` is the only command that downloads game files. The frontend
calls it exclusively from the confirmation dialog.

## CI and releases

`.github/workflows/minecraft-launcher-release.yml` builds on Windows, Linux, and
macOS and uploads:

- Windows: `.exe` (NSIS) and `.msi`
- Linux: `.deb`, `.rpm`, and `.AppImage`
- macOS: `.app` and `.dmg`
- Updater artifacts (`.sig`) and `latest.json`

The workflow runs on pushes to `main` and
`minecraft-launcher-1to1-offline`, on `minecraft-launcher-v*` tags, and on
manual dispatch. It creates a **draft** GitHub Release. A draft release does not
serve `releases/latest/download/latest.json`, so publish the draft before
expecting the in-app updater to find it.

Updater signing uses the `TAURI_SIGNING_PRIVATE_KEY` and
`TAURI_SIGNING_PRIVATE_KEY_PASSWORD` repository secrets. The matching public key
is in `src-tauri/tauri.conf.json`.

Repository: <https://github.com/hasaanamerravid-source/FlintLauncher>

## Verification

The current tree passes:

```bash
node node_modules/typescript/bin/tsc --noEmit
node node_modules/vite/bin/vite.js build
cd src-tauri && cargo check --offline
```

Game install and launch paths are implemented but cannot be exercised in CI
without downloading a full Minecraft version and running a desktop session.

## Assets and licenses

- Source code: MIT (see `package.json`).
- Minecraft art, the Java Edition logo, game icons, and Steve skin: property of
  Mojang Studios/Microsoft. Included here for a non-commercial fan project;
  remove or replace them if you redistribute this for other purposes.
- Noto Sans and Press Start 2P: SIL Open Font License.
- This project is not approved by or associated with Mojang Studios or
  Microsoft.
