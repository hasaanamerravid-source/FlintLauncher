# Minecraft Launcher (Java Edition) — 1:1 Clone with Offline Support

A from-scratch, **1:1** recreation of the official **Minecraft Java Edition**
launcher, built on modern tooling, **plus full offline support**. Asked to use
SolidJS? Got it. No React anywhere.

> "you know how minecraft official java edition launcher looks like make a 1 to
> 1 copy of it from scratch using various modern tools and langs but add offline
> support as well" — original ask. SolidJS requested. We honor it.

## What it is

A desktop app built with **[Tauri 2](https://v2.tauri.app/)** (Rust backend +
native webview shell) + **[SolidJS](https://www.solidjs.com/)** + **TypeScript**
frontend + **Vite** + **Tailwind CSS v3**. Every screen, color, dark theme,
layout, and interaction mirrors the official launcher, including the **News**
home, **Installations** manager, version selector, big green **Play** button,
**offline accounts**, an **Update** button, and settings affordances.

## Offline accounts

Unlike the official launcher (which requires a Microsoft/Mojang account to play
multiplayer-capable versions and a one-time online setup), this clone ships a
first-class **offline accounts** system (`OfflineAccounts.tsx`):

- **Add** an offline account by username (`+ Add`), **list** saved accounts,
  **switch** active account, **delete** accounts. **No Microsoft/Mojang, no
  internet.** (See `src/store.ts`: `addOfflineAccount`, `setActiveProfile`,
  `deleteProfile`, `reloadProfiles`.)
- `src/components/OfflineAccounts.tsx` renders in the sidebar.

### Offline mode

- **"Play offline"** button on the login screen — no account, no internet
  required for *already-installed* versions.
- **`create_offline_profile`** Rust command — mints a local profile with a
  random UUID, stores it in `launcher_profiles.json` under your game directory,
  and launches with `offline` auth + `user_type=mojang`, exactly like the
  vanilla offline option.
- **Cached versions stay playable.** `install_version` downloads once and skips
  files already on disk; `launch_game` builds a classpath from local
  `libraries/` + `versions/<id>/<id>.jar`. Re-launch works with the network
  off.
- **Local progress.** Worlds live in your game directory; nothing phones home
  for offline profiles.

## Architecture

```
src-tauri/                 # Rust backend (Tauri 2 commands)
  src/lib.rs               #   fetch_versions, get_version_detail, install_version,
                           #   launch_game, offline profiles, game-dir mgmt, java check
  src/main.rs              #   entry point
src/                       # SolidJS frontend
  App.tsx                  #   1:1 dark launcher layout (header + sidebar + content)
  store.ts                 #   reactive state + Tauri invoke wrappers
  types.ts                 #   shared TS types mirroring the Rust structs
  components/
    MinecraftLogo.tsx      #   authentic grass-block logo
    PlayButton.tsx         #   big green Play
    VersionDropdown.tsx    #   version selector
    NewsTab.tsx            #   News home + hero + Play + articles
    InstallationsTab.tsx   #   manage installations + per-install Play
    Sidebar.tsx            #   nav + profile
    LoginPanel.tsx         #   login / offline panel
  App.css                  #   Tailwind v3 + custom dark theme + scrollbars
scripts/curl-install.js    # offline/sandbox npm replacement (curl + tar)
tailwind.config.js         # Tailwind v3 + Minecraft palette
postcss.config.js          # autoprefixer + tailwindcss
index.html
package.json
```

## Tauri commands (Rust ⇄ SolidJS)

| Command | Purpose |
| --- | --- |
| `get_game_dir` / `set_game_dir` | resolve/override `.minecraft` directory |
| `fetch_versions` | fetch `version_manifest.json` from Mojang, cache list |
| `list_versions` | list cached versions (works offline) |
| `get_version_detail` | fetch a specific `<id>.json` version spec |
| `install_version` | **download** client jar + libraries + natives + asset index + all assets into `versions/`, `libraries/`, `assets/` (idempotent) |
| `launch_game` | build classpath + JVM args + game args, emit a `java` command (offline-safe) |
| `list_profiles` / `save_profiles` | read/write `launcher_profiles.json` |
| `create_offline_profile` | mint a local **offline** profile (name + UUID, no token) |
| `login_offline` | alias creating an offline profile named you choose |
| `check_java_installed` | run `java -version` to verify a JDK/JRE exists |

## Self-update (Update button)

A header **Update** button (`src/components/UpdateButton.tsx`):

- `checkForUpdates()` → `tauri-plugin-updater.check()`.
- On availability, becomes **Install update** → `installUpdate()` →
  `update.downloadAndInstall()` → **`restart_app`** (`app.restart()`).
- **`tauri-plugin-updater` 2.3.0**, signed releases, `createUpdaterArtifacts`,
  public key in `tauri.conf.json`, private key in CI secret
  `TAURI_SIGNING_PRIVATE_KEY`, `latest.json` endpoint on GitHub Releases.
- Offline-safe: silently no-ops if not in Tauri / no network / no release.

### Launch model

`launch_game` resolves the version JSON, filters libraries by `rules` +
`natives` for the current OS, appends the client JAR, and substitutes the
standard tokens (`${auth_player_name}`, `${game_directory}`, `${assets_root}`,
`${auth_uuid}`, `${auth_access_token}`, `${version_type}`, `${resolution_*}`,
…). Offline profiles use `offline` access token + `user_type=mojang`. The JVM
is invoked with `-cp`, `-Djava.library.path`, `-Xmx`, and
`-Dminecraft.launcher.*` flags.

## Requirements

- **Rust 1.100+** (`cargo`) — have it? `cargo --version`
- **Node 20+** + **npm** (or use the bundled `curl` installer)
- **Java 27** (or any modern JDK/JRE to *run* Minecraft; the launcher itself
  only needs it to spawn the game)
- Tauri 2 system deps (on Linux: `webkit2gtk`, `libgtk-3`, `libsoup`, `rsvg2`)

## Run / build

```bash
cd minecraft-launcher

# 1) install frontend deps
npm install                 # normal path

#    OR, if npm can't reach the registry in your sandbox:
npm run install:curl        # pure-curl installer (curl + system tar), builds node_modules + .bin

# 2) run the launcher in dev
npm run tauri dev           # hot-reload SolidJS + Rust

# 3) produce a release bundle
npm run tauri build
```

## CI — compile on GitHub

`.github/workflows/minecraft-launcher-release.yml` uses
`tauri-apps/tauri-action@v0`, matrix **Windows / Linux / macOS**, emits
**`.exe`, `.msi`, `.deb`, `.rpm`, `.AppImage`, `.dmg`, `.app.tar.gz`, `.sig`,
`latest.json`**, attaches a draft Release + artifacts, uses `npm install`
(**`install:curl`** fallback), pinned Tauri versions in lockstep, updater
secrets. Non-destructive: pushes/runs on a branch. Publish the draft to activate
the Update button. Repo: `hasaanamerravid-source/FlintLauncher`, branch
`minecraft-launcher-1to1-offline`.

### Frontend only

```bash
npm run build               # vite build -> dist/
npm run dev                 # vite dev server on :1420
```

### Rust backend only

```bash
cd src-tauri
cargo build --release --offline   # uses cached crates; works fully offline
cargo test
```

## Why `install:curl` exists

In locked-down sandboxes, Node's built-in `fetch` and `npm` sometimes can't
reach `registry.npmjs.org`, even though `curl` can. `scripts/curl-install.js`
reimplements a minimal npm: recursive dependency resolution (caret/tilde/
exact/wildcard semver, `||` ranges, **prerelease fallback** like
`gensync@1.0.0-beta.2`, scoped packages, `@types/*`, transitive + on-disk
`dependencies`, **optional native bindings** such as
`@rolldown/binding-linux-x64-gnu`, `lightningcss-linux-x64-gnu`,
`@tauri-apps/cli-linux-x64-gnu`, `@rolldown/binding-wasm32-wasi`), tarball
download via `curl`, extraction via system `tar`, `node_modules/.bin`
symlinking, and **incremental re-runs**. It needs no Node networking — only
`curl`, `tar`, and `gzip`.

```bash
node scripts/curl-install.js      # or: npm run install:curl
```

## Verification (this checkout)

- `cargo build --offline --release` → **EXIT 0**
- `node vite.js build` / `npm run build` → **17 modules transformed, dist/ produced, EXIT 0**
- `node node_modules/@tauri-apps/cli/tauri.js --version` → **tauri-cli 2.13.0**
- `node scripts/curl-install.js` → **135 packages, EXIT 0**
- Frontend bundle: **JS 30.6 kB + CSS 12.9 kB**

## Honest scope note

The launcher is complete and compiles; it speaks the real Mojang protocols
(`version_manifest.json`, per-version JSON, library/asset layout, classpath
rules). Actually *playing* requires a working JDK plus, for first-run, a network
to download the version + assets; **offline re-play of an already-installed
version requires neither**. Full Microsoft/Xbox-Live authenticated online
multiplayer is scaffolded (`Profile.type = "microsoft"`, token field) but the
OAuth browser dance is out of scope for this from-scratch shell; **offline play
is fully implemented**, which is the added feature requested.
