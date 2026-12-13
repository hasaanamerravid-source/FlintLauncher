

<p align="center">
  <img src="src/assets/logo.png" width="128" alt="FlintLauncher logo" />
</p>

<h1 align="center">FlintLauncher</h1>

<p align="center">
  A launcher for <strong>Minecraft: Java Edition</strong> with offline, Ely.by, and Microsoft accounts, built with Tauri 2, Rust, SolidJS, and Vite.
</p>

> **Fan project.** FlintLauncher is not affiliated with Mojang Studios or Microsoft. Minecraft is a trademark of Mojang Synergies AB. Game assets belong to their respective owners; see [Assets and licenses](#assets-and-licenses).

## What it does

- **Minecraft: Java Edition plus mod loaders.** The installer supports Vanilla, Fabric, Quilt, Forge, and NeoForge, each in its own version folder.
- **Customizable.** Accent color, 37 sharp Play-page backgrounds (all official Mojang artwork) with wallpaper search, optional slideshow or a random background on startup, reduced motion, custom resolution, JVM performance flags, and per-installation icons are configurable from Settings.
- **Offline, Ely.by, and Microsoft accounts.** Create, switch, and delete local profiles; sign in with Ely.by skins or Microsoft; custom skin support where the provider allows it. Offline names are validated as 3 to 16 letters, numbers, or underscores.
- **Explicit, non-blocking downloads.** Opening the launcher only scans local files. Installing a version requires confirmation, then downloads in a bottom bar with overall byte progress, speed, ETA, pause, resume, and stop while you keep using the launcher.
- **Real installs.** The launcher reads Mojang's version metadata, downloads the client, libraries, native files, asset index, and assets, verifies downloads against Mojang's SHA-1/size data, and writes the version JSON last so a partial install never looks complete.
- **Real launching.** It builds the classpath and JVM/game arguments, extracts the native libraries for the host OS and CPU, and starts Java. A launch progress bar, a live in-app console with launcher messages and game output, and single-instance protection keep starts predictable.
- **Separate per-version instances.** Every version keeps its own `mods`, `saves`, `config`, `resourcepacks`, `shaderpacks`, `screenshots`, and `logs`; versions, libraries, and assets are shared.
- **Housekeeping.** Change the game folder with a native folder picker, open the game or version folder, uninstall versions, and open the logs folder directly from the launcher.
- **Signed self-updates.** The update button reads `latest.json` from GitHub Releases, verifies the signed bundle, installs it, and restarts.
- **Windows, macOS, and Linux builds** produced in CI, including a universal macOS application.

## What changed in 1.1.9

- **Eleven more official wallpapers.** Trails & Tales, Nether Update, Caves & Cliffs, The Wild Update, Mounts of Mayhem, Bundles of Bravery, Chase the Skies Sunset, Tricky Trials, Mining in the Sunset, Pale Garden, and Wilderness Bound join the gallery: 37 sharp Play-page backgrounds, all official Mojang artwork. The six hand-drawn Flint scenes were removed.
- **Wallpaper search.** The Appearance picker filters by name, shows how many match, and explains an empty result.
- **Random wallpaper on startup.** Optional: picks a different background each time the launcher opens.
- **Squared sliders restored.** The memory and wallpaper sliders are back to the beveled square Minecraft-style track and thumb, and the RAM fill is no longer hidden under the native track.
- **Cleaner uninstalls.** The remove-version dialog can optionally delete that version's instance data (worlds, mods, configs, screenshots, logs); it is kept by default.
- **Hardening.** Account and config files are private to the current user on Unix; remote metadata file names, asset hashes, and `inheritsFrom` ids are validated before touching disk; mod safety scans cap per-entry reads to resist zip bombs; mod staging names are sanitized; external links are limited to http(s)/mailto; and the unused opener path permission was removed.
- **Small fixes.** A transient accounts-file read error no longer clears the account list, the delete-account toast names the right account type, and a sign-in error containing non-ASCII text can no longer panic the launcher.
- Version bumped to **1.1.9**.

## What changed in 1.1.8

- **Complete 2D skins.** The Skins page renders a full front-view player built from the skin texture (head, body, arms, legs, hat/jacket overlays) instead of a floating raw texture. Classic and slim models are laid out correctly, and legacy 64×32 skins fall back to mirrored limbs.
- **Head-only avatars.** The sidebar, account menu, and Settings now crop the player's head out of the skin (face + hat layer) so a full texture is never shown as an avatar.
- **Redesigned account setup.** The account menu shows one clean method picker (Offline / Ely.by / Microsoft), then a single form for the choice, instead of three stacked forms.
- **Visible progress.** Mod installs and updates show a small bar with the current file and percentage; launcher self-updates show a download bar before restarting. Game installs keep their byte-accurate bottom bar.
- **Terminal overhaul.** Search, source and log-level filters, line tags, warning/error colouring, match highlighting, and a **No noise** switch that hides Log4j/XML config chatter. The per-launch Log4j banner was removed.
- **More appearance options.** Wallpaper dimming, wallpaper blur, and a compact density mode join the accent colour, reduced motion, slideshow, and wallpaper picker.
- **Design fixes.** Consistent account avatars, corrected skin geometry, and a shared visual language for install/update indicators.
- Version bumped to **1.1.8**.

## What changed in 1.1.7

- **Play button fix.** The hero button can no longer get stuck on LAUNCHING if a `game-started` event is missed: the launcher reconciles with `game_status` immediately after launch and runs a watchdog fallback. While Minecraft is running the button is a working **STOP** action instead of a disabled RUNNING label, backed by a new shell-free `stop_game` command.
- **Mods rebuilt in the style of the official Modrinth app.** Browse / Installed / Updates views, a prominent search bar, category chips, sorting, a responsive card grid, and a project detail dialog with description, stats, gallery data and an installable version list.
- **Dependency downloads fixed.** Required dependencies resolve correctly, including entries that only expose a version id. Dependencies that are already installed are reused, and every download is staged + SHA-1 verified + safety scanned before the existing jar is replaced, so a failed update can never remove a working mod. Installed mods keep their Modrinth icon, title and description.
- **Update all.** The new Updates view updates every outdated mod for the selected instance in one action.
- **Six original wallpapers.** Flint Aurora, Cherry Dusk, Nether Ember, End Void, Copper Valley and Midnight Forest, plus a **Surprise me** random-wallpaper action in Settings. The official wallpaper set is unchanged. (These six were replaced with official Mojang artwork in 1.1.9.)
- **Mod metadata + safety.** Per-instance mods, SHA-1 verification, the conservative jar safety scan, update checks and the per-project dependency badges remain.
- Version bumped to **1.1.7**.

## What changed in 1.1.6

- **Redesigned interface.** A new hand-written design system: a calm high-contrast dark shell, stronger type hierarchy, consistent buttons, inputs, cards, tabs, dialogs, toggles and download/console surfaces. The accent color now drives primary actions, active tabs, focus rings and progress, and every page was restyled against one set of tokens. No utility framework.
- **Ely.by fixes.** Skin and cape texture URLs are upgraded to HTTPS (the webview was blocking Ely.by's plain `http://` URLs as insecure content), players without a skin no longer get a broken 404 image, 2FA and bad-password errors say exactly what to do, and an expired Ely.by session is reported before launch instead of starting a game that can't authenticate.
- **Faster startup.** Java detection and physical-memory lookup are deferred until the window is idle and cached in the backend; blocking process spawns and version-folder scans no longer occupy the async runtime. Non-Play pages and the install dialog are already code-split.
- **Safer launches.** A synchronous in-flight guard stops double launches from fast clicks, requested memory is clamped to physical RAM, and a failed download caused by a full disk no longer leaves an unusable `.part` file.
- **Microsoft setup guidance.** Settings now walks through registering the Azure app (account type, platform, permissions, where the client ID lives), and an obviously malformed client ID is rejected with a useful message.
- **Account + UI persistence.** The last selected version is remembered across restarts, and the console already caps its buffer at 600 lines with a Clear action.
- **Play cleanup.** The `Ctrl + Enter to launch` hint and left-side last-played clutter are gone, and the `Ctrl+Enter` shortcut was removed in 1.1.5.
- Version bumped to **1.1.6**.

## What changed in 1.1.5

- **Official Deep Freeze wallpapers.** The ten backgrounds added in v1.1.4 are replaced with official **Mojang Studios** artwork for the Minecraft **Deep Freeze** update (Minecraft 26.4 / Bedrock 26.70): Deep Freeze key art + promo, Frozen Steve, Brittle Ice Crevice, Ice Crystals, Large Icicles, Grand Hall, Cold Sulfur Cubes, name reveal, and release art. Still 26 sharp Play-page backgrounds; optional slideshow included.
- **Play cleanup.** The `Ctrl + Enter to launch` hint is removed; the left-side last-played / "Not played yet" clutter beside it is removed. The `Ctrl+Enter` launch shortcut is removed; other shortcuts, launching itself, version selection, and playtime elsewhere remain intact.
- **Current-stack optimization.** Keep Tauri + SolidJS + Rust; code-split non-Play pages + install dialog (initial app JS reduced locally from ~139 kB to ~88 kB before gzip); animate progress with `transform: scaleX()` instead of `width`; recompress 1920×1080 wallpapers (source set ~6.5 MiB → ~5.5 MiB); verify existing release profile (`opt-level=3`, `lto`, `codegen-units=1`, `panic=abort`, `strip`); reduce duplicate work checked; no feature tradeoffs.
- Version bumped to **1.1.5**.

## What changed in 1.1.4

FlintLauncher 1.1.4 adds online accounts, skins, separate per-version instances, a cleaner safer mod library, more wallpapers, and reliable version + download management. Styling is preserved; clutter, dead buttons, placeholder copy, news cards, **Buy as Gift**, and CurseForge are removed.

- **Ely.by.** Sign in with Ely.by username/email + password, optional 2FA; pick up skin + cape + classic/slim model; launch with authlib-injector; refresh skin. Passwords are never saved.
- **Microsoft.** Device-code Microsoft login with Xbox Live + XSTS + Minecraft services, session refresh, profile skin, PNG upload, classic/slim. Requires an Azure application (client) ID. Offline + Ely.by remain.
- **Per-version instances.** Every installed version gets its own `instances/<version>/mods`, `saves`, `config`, `resourcepacks`, `shaderpacks`, `screenshots`, and `logs`. Shared `versions`, `libraries`, and `assets`.
- **Better mods.** Modrinth-only. SHA-1 verification, required dependencies, duplicate removal, update checks + updates, filters, sorting, per-project progress, concurrent installs, conservative safety scan. No CurseForge API key.
- **Cheat + malware protections.** Shell-free commands, strict path checks, archive checks, known cheat-client blocking (including Weedhack-style names), malware-style markers, concurrent-install counter protection, no shell injection. Not an antivirus; install mods you trust.
- **Version management.** Incomplete installs listed + repairable, loader repair in place (never delete-first), verified cached files reused, correct loader labels, per-instance + version folders.
- **Cleaner UI.** News cards removed, Buy as Gift removed, fake/dead buttons removed, random/misleading text removed, page copy/select/drag + browser shortcuts locked, style intact.
- **Wallpapers.** Ten new original wallpapers; optional slideshow through all wallpapers.
- **Downloads.** Accurate asset/file + byte counters, no failed-attempt or retry inflation, verified Log4j + loader caches, saturating progress.
- **Security.** No CurseForge storage; account secrets are never logged; no shell; safe paths; provider-only session refresh.

## What changed in 1.0.6

- **Sixteen official wallpapers.** Added Ari's Ride, Copper Spire, Camp by the Geyser, Happy Ghasts, Jungle Camp, Lava Chicken, Balloon Savanna, 15th Anniversary, Java & Bedrock, and Dungeons. The Play page shows last-played time and total playtime for the selected version.
- **Faster, resumable downloads.** Interrupted downloads now keep their `.part` file and continue with an HTTP Range request instead of restarting the file from zero. Stop still leaves completed files reusable.
- **Security fix for Log4Shell (CVE-2021-44228).** Every launch adds `-Dlog4j2.formatMsgNoLookups=true`, `-Dlog4j2.disable.jndi=true`, and `-Djava.rmi.server.useCodebaseOnly=true`. This protects Minecraft 1.7–1.18.1 and is harmless on modern versions.
- **Smarter console.** Filter by All / Game / Launcher / Errors, follow the tail automatically, jump back to the latest line, toggle wrapping, see the line count, and save the console to `logs/` with one click.
- **Better installations.** Search installed versions, sort by recently played or name, rescan the folder, and see last-played and total playtime per installation. The version picker also has search and play history.
- **Quality-of-life.** Collapsible download bar, quick folder shortcuts (worlds, screenshots, resource packs, shader packs, mods, logs), Java path display with copy, real toggle switches, and keyboard shortcuts (Ctrl+`, Ctrl+, and Ctrl+1–5).
- **RAM slider tied to the machine.** The maximum is installed memory minus 1 GB (capped at 32 GB), with dynamic presets and the total shown in Settings.
- **Performance and polish.** Long lists use `content-visibility`, wallpapers load lazily and the selected one is preloaded, page/card/button animations and a toast stack were added (all disabled by Reduce motion), and an error boundary replaces raw stack traces with a recovery screen.
- **Release engineering.** macOS now builds on `macos-latest`, and a verification job checks every installer type and the `latest.json` platform keys before the draft can be published.

## What changed in 1.0.5

- The in-app console now always shows launcher messages (Java runtime, game folder, process start, exit code) as well as Minecraft stdout/stderr, so a failed launch is never an empty terminal. Log lines are batched to keep the UI responsive.
- Fixed opening the game folder, version folder, and logs folder. These now use backend commands instead of the frontend opener scope, which was rejecting arbitrary paths.
- The game directory can be changed with a native **Browse…** picker or a typed path. The folder is created and checked for write access, the choice is persisted, and installed versions, the selected version, profiles, and Java are refreshed immediately.
- Downloads can be paused, resumed, or stopped from the bottom bar. Stopping keeps the partial `.part` files so a retry resumes instead of starting over; completed files are always reused.
- Redesigned the download bar around the Minecraft launcher look: grass-block icon, Java Edition label, chunky progress track, and clear Pause/Stop/Play actions.
- Replaced the custom SVG backgrounds with six official Minecraft wallpapers: Chase the Skies, Island Base, Glowing Cave, Warm Ocean, Mineshaft, and Mangrove Swamp.
- Restyled the memory slider with a Minecraft-style track, block thumb, live value, and quick 2/4/8/16 GB presets. The default accent is now Minecraft green.
- Removed the unfinished Mods library so it can be rebuilt properly later instead of shipping a half-working feature. Existing mods in the game's `mods` folder are untouched.
- General polish: wrapped settings rows, clearer install dialog actions, and reduced console/download re-render churn.

## Downloads and network use

| Action | Network access |
| --- | --- |
| Opening the launcher | None. Reads profiles, the game directory, Java version, and installed versions. |
| Browsing tabs, accounts, settings | None. |
| Pressing **Download & install** | Downloads the version manifest, client jar, libraries, natives, asset index, and assets from Mojang. |
| Pressing **PLAY** | None. Launches from local files. |
| Pressing **Check for updates** | Reads `latest.json` from GitHub Releases. |
| Account, skin, patch-note, and project links | Opens the page in your browser. |

Installs can be several hundred megabytes. Files that are already complete are reused, so retrying after a failure does not start over.

## Accounts

**Offline.** Profiles are stored in `flint_accounts.json` inside the game directory (`.minecraft` by default). The launcher never overwrites Mojang's `launcher_profiles.json`. Each profile gets a local UUID matching vanilla offline identity. Offline accounts launch with the default skin; single-player + offline-mode servers work; online-mode servers + Realms need an online account.

**Ely.by.** Sign in with Ely.by. Skins/capes + classic/slim come from Ely.by; `authlib-injector` is downloaded on first Ely.by launch into the game directory. Manage + upload skins at [ely.by/skins](https://ely.by/skins). Passwords + 2FA codes are used only for sign-in, never saved. Account/session data is stored locally.

**Microsoft.** Requires an Azure app registration for personal Microsoft accounts with `XboxLive.signin` + `offline_access`, and Xbox/Minecraft profile. Paste the application (client) ID in Settings → Accounts or set `FLINT_MS_CLIENT_ID`. Sign-in uses Microsoft device-code. A Minecraft: Java Edition purchase on the signed-in Microsoft account is required. Tokens are stored locally and only sent to Microsoft, Xbox, or Minecraft services.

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
    AccountMenu.tsx       Offline + Ely.by + Microsoft accounts + delete confirmation
    JavaTabs.tsx          Java Edition section tabs
    PlayTab.tsx           Hero, version selector, PLAY/INSTALL, playtime
    VersionDropdown.tsx   Version picker with install status
    PlayButton.tsx        PLAY / INSTALL / LAUNCHING button
    InstallDialog.tsx     Install confirmation and failure details
    InstallationsTab.tsx  Installed versions, instance folders, repair
    ModsTab.tsx           Modrinth search, install, updates, enable/disable
    SkinsTab.tsx          Skin rendering, Ely.by + Microsoft + offline
    SkinPreview.tsx       Classic/slim skin figure renderer
    DownloadBar.tsx       Overall download progress and controls
    GameConsole.tsx       Live launcher and game output
    Modal.tsx             Shared dialog
    UpdateButton.tsx      Signed self-update flow
    SettingsTab.tsx       Game directory, memory, Java, accounts, updates
    PatchNotesTab.tsx     Mojang patch notes
    WhatsNewTab.tsx       Launcher release notes
  assets/images/          Wallpapers, hero art, game icons, Java Edition logo
  assets/fonts/           Noto Sans and Press Start 2P
src-tauri/src/auth.rs     Microsoft device code, Ely.by, authlib-injector
src-tauri/src/security.rs Mod safety scan and counter helpers
.github/workflows/        Cross-platform release workflow
```

## Tauri commands

| Command | Purpose | Network |
| --- | --- | --- |
| `get_game_dir` / `set_game_dir` | Read or change the game directory. | No |
| `list_versions` | Scan local `versions/` folders. | No |
| `is_version_installed` | Check for the client jar, version JSON, and asset index. | No |
| `get_version_detail` | Read an installed version JSON. | No |
| `list_profiles` / `save_profiles` | Read/write profiles. | No |
| `create_offline_profile` / `login_offline` | Create a local profile with a UUID. | No |
| `elyby_login` / `elyby_refresh_skin` / `elyby_skin` | Ely.by sign-in, token refresh, skin and cape lookup. | Yes, explicit |
| `microsoft_login_start` / `microsoft_login_poll` | Microsoft device-code sign-in. | Yes, explicit |
| `microsoft_refresh_profile` / `microsoft_refresh_skin` / `microsoft_upload_skin` | Refresh session and read or upload a skin. | Yes, explicit |
| `launch_game` | Build arguments, extract natives, and spawn Java. | No |
| `check_java_installed` | Report the detected and required Java major versions and the binary path. | No |
| `system_memory` | Report installed physical memory for the RAM slider. | No |
| `open_game_subdir` / `open_instance_dir` | Create and open instance subfolders (mods, saves, logs, …). | No |
| `save_console_log` | Write the in-app console to a timestamped file in `logs/`. | No |
| `fetch_versions` | Fetch Mojang's version manifest. | Yes, explicit |
| `install_version` / `repair_version` / `install_loader_version` | Download, verify, install, or repair a version. | Yes, explicit |
| `pause_install` / `resume_install` / `cancel_install` | Control the active install. | No |
| `search_mods` / `install_mod` / `update_mod` / `check_mod_updates` | Modrinth search, install, and update checks. | Yes, explicit |
| `list_mods_dir` / `set_mod_enabled` / `delete_mod` / `scan_mods` | Manage installed mods and run the safety scan. | No |
| `restart_app` | Restart after applying an update. | No |

Downloads only start from an explicit user action: the install confirmation, a mod install or update, an account sign-in, or a refresh/repair the user requested. Opening the launcher only reads local files.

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
- Minecraft art, the Java Edition logo, game icons, Steve skin, and the official wallpapers already in `src/assets/images`: property of Mojang Studios/Microsoft. Those artworks are included for a non-commercial fan project and were sourced from the Minecraft Wiki's copies of official Mojang artwork. Remove or replace them if you redistribute this for other purposes.
- The ten added `wallpaper-deep-freeze.jpg`, `wallpaper-deep-freeze-key-art.jpg`, `wallpaper-frozen-steve.jpg`, `wallpaper-brittle-ice-crevice.jpg`, `wallpaper-ice-crystals.jpg`, `wallpaper-large-icicles.jpg`, `wallpaper-grand-hall.jpg`, `wallpaper-cold-sulfur-cubes.jpg`, `wallpaper-deep-freeze-name-reveal.jpg`, `wallpaper-deep-freeze-promo.jpg`: official Mojang Studios **Deep Freeze** update artwork and screenshots, as republished by the Minecraft Wiki. Copyrighted Mojang artwork is included for this non-commercial fan project under the [Minecraft Usage Guidelines](https://www.minecraft.net/usage-guidelines); remove or replace it if you redistribute this for other purposes.
- The eleven added `wallpaper-trails-and-tales.jpg`, `wallpaper-nether-update.jpg`, `wallpaper-caves-and-cliffs.jpg`, `wallpaper-wild-update.jpg`, `wallpaper-mounts-of-mayhem.jpg`, `wallpaper-bundles-of-bravery.jpg`, `wallpaper-chase-the-skies-sky.jpg`, `wallpaper-trial-spawner.jpg`, `wallpaper-mining-sunset.jpg`, `wallpaper-pale-garden.jpg`, `wallpaper-wilderness-bound.jpg`: official Mojang Studios artwork for their respective Minecraft updates, as republished by the Minecraft Wiki. Covered by the same [Minecraft Usage Guidelines](https://www.minecraft.net/usage-guidelines) note above.
- Noto Sans and Press Start 2P: SIL Open Font License.
- The FlintLauncher name and grass-block icon are original artwork for this project.
- This project is not approved by or associated with Mojang Studios or Microsoft.
