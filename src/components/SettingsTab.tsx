import { createEffect, createMemo, createSignal, For, Show } from "solid-js";
import { open } from "@tauri-apps/plugin-dialog";
import {
  APP_VERSION,
  GITHUB_URL,
  WEBSITE_URL,
  WALLPAPERS,
  accentColor,
  checkJava,
  accountKindLabel,
  compactMode,
  consoleOpen,
  customResolution,
  gameDir,
  javaInstalled,
  javaStatus,
  memoryMb,
  memoryMaxMb,
  microsoftClientId,
  openExternal,
  openGameDir,
  openGameSubdir,
  openLogsDir,
  optimizeJvm,
  profile,
  reduceMotion,
  resolutionHeight,
  resolutionWidth,
  selectedVersion,
  setAccountMenuOpen,
  setConsoleOpen,
  setError,
  setGameDirectory,
  setMemoryMb,
  showToast,
  systemMemoryMb,
  updateAccentColor,
  updateCompactMode,
  updateCustomResolution,
  updateMicrosoftClientId,
  updateOptimizeJvm,
  updateReduceMotion,
  updateResolution,
  updateWallpaper,
  updateWallpaperBlur,
  updateWallpaperDim,
  updateWallpaperRandomOnStart,
  updateWallpaperSlideshow,
  shuffleWallpaper,
  wallpaper,
  wallpaperBlur,
  wallpaperDim,
  wallpaperRandomOnStart,
  wallpaperSlideshow,
} from "../store";
import UpdateButton from "./UpdateButton";
import ToggleSwitch from "./ToggleSwitch";
import { ExternalLink, Folder, JavaCup, Terminal, User } from "./Icons";
import { SkinHead } from "./SkinPreview";

const FOLDERS: { id: string; label: string }[] = [
  { id: "saves", label: "Worlds" },
  { id: "screenshots", label: "Screenshots" },
  { id: "resourcepacks", label: "Resource packs" },
  { id: "shaderpacks", label: "Shader packs" },
  { id: "mods", label: "Mods" },
  { id: "logs", label: "Logs" },
];

function SettingsTab() {
  const [dirInput, setDirInput] = createSignal("");
  const [widthInput, setWidthInput] = createSignal(String(resolutionWidth()));
  const [heightInput, setHeightInput] = createSignal(String(resolutionHeight()));
  const [wallpaperQuery, setWallpaperQuery] = createSignal("");

  const visibleWallpapers = createMemo(() => {
    const query = wallpaperQuery().trim().toLowerCase();
    if (!query) return WALLPAPERS;
    return WALLPAPERS.filter((item) => item.name.toLowerCase().includes(query));
  });

  createEffect(() => {
    setDirInput(gameDir());
  });

  createEffect(() => {
    setWidthInput(String(resolutionWidth()));
    setHeightInput(String(resolutionHeight()));
  });

  const memoryLabel = () => {
    const value = memoryMb();
    const gb = value / 1024;
    return Number.isInteger(gb) ? `${gb} GB` : `${gb.toFixed(1)} GB`;
  };

  const maxMemory = () => memoryMaxMb();
  const systemLabel = () => {
    const total = systemMemoryMb();
    if (total <= 0) return "";
    const gb = Math.round(total / 1024);
    return `${gb} GB installed`;
  };

  const memoryPercent = () =>
    Math.max(0, Math.min(100, ((memoryMb() - 1024) / Math.max(1, maxMemory() - 1024)) * 100));

  const memoryPresets = createMemo(() => {
    const max = maxMemory();
    return [2048, 4096, 8192, 16384, 32768].filter((value) => value <= max);
  });

  function saveDirectory(event: Event) {
    event.preventDefault();
    const trimmed = dirInput().trim();
    if (trimmed) void setGameDirectory(trimmed);
  }

  async function browseDirectory() {
    try {
      const selected = await open({
        directory: true,
        multiple: false,
        title: "Choose a folder for Minecraft files",
      });
      if (typeof selected === "string" && selected) {
        setDirInput(selected);
        void setGameDirectory(selected);
      }
    } catch (e) {
      // The dialog plugin reports a string error; surface it in the banner.
      setError(String(e));
    }
  }

  async function copyJavaPath() {
    const binary = javaStatus()?.binary;
    if (!binary) return;
    try {
      await navigator.clipboard.writeText(binary);
      showToast("Java path copied.", "success");
    } catch {
      showToast("Could not copy the Java path.", "error");
    }
  }

  function resetAppearance() {
    updateAccentColor("#3c8527");
    updateWallpaper("classic");
    updateWallpaperSlideshow(false);
    updateWallpaperRandomOnStart(false);
    updateWallpaperDim(0);
    updateWallpaperBlur(0);
    updateCompactMode(false);
    updateReduceMotion(false);
    showToast("Appearance reset to the Minecraft defaults.", "success");
  }

  return (
    <div class="page">
      <div class="page-header">
        <div>
          <div class="page-eyebrow">LAUNCHER</div>
          <h1 class="page-title">Settings</h1>
          <p class="page-subtitle">Game files, Java, accounts, and launcher updates.</p>
        </div>
      </div>

      <section class="settings-section">
        <div class="settings-section-head">
          <h2>General</h2>
          <p>Where Minecraft stores its versions, libraries, and assets.</p>
        </div>

        <form class="settings-field" onSubmit={saveDirectory}>
          <label class="field-label" for="game-directory">
            GAME DIRECTORY
          </label>
          <div class="settings-inline">
            <input
              id="game-directory"
              class="text-input settings-path-input"
              value={dirInput()}
              spellcheck={false}
              onInput={(event) => setDirInput(event.currentTarget.value)}
            />
            <button
              type="submit"
              class="btn btn--ghost"
              disabled={!dirInput().trim() || dirInput().trim() === gameDir()}
            >
              Save
            </button>
            <button type="button" class="btn btn--ghost" onClick={() => void browseDirectory()}>
              Browse…
            </button>
            <button type="button" class="btn btn--ghost" onClick={openGameDir}>
              <Folder size={15} />
              Open
            </button>
          </div>
          <p class="field-hint">
            Changing the directory does not move existing files. Installed versions are detected in
            the new location.
          </p>
        </form>

        <div class="settings-field">
          <div class="settings-label-row">
            <label class="field-label" for="memory">
              ALLOCATED MEMORY
            </label>
            <span class="settings-value">{memoryLabel()}</span>
          </div>
          <div class="ram-slider">
            <div class="ram-slider-fill" style={{ width: `${memoryPercent()}%` }} />
            <input
              id="memory"
              class="range-input"
              type="range"
              min="1024"
              max={maxMemory()}
              step="512"
              value={memoryMb()}
              onInput={(event) => setMemoryMb(Number(event.currentTarget.value))}
            />
          </div>
          <div class="ram-scale" aria-hidden="true">
            <span>1 GB</span>
            <span>{Math.round(maxMemory() / 2048)} GB</span>
            <span>{Math.round(maxMemory() / 1024)} GB</span>
          </div>
          <div class="ram-presets">
            <For each={memoryPresets()}>
              {(value) => (
                <button
                  type="button"
                  class="ram-preset"
                  classList={{ "ram-preset--active": memoryMb() === value }}
                  onClick={() => setMemoryMb(value)}
                >
                  {value / 1024} GB
                </button>
              )}
            </For>
          </div>
          <p class="field-hint">
            2 GB is enough for vanilla Minecraft. The slider stops 1 GB below your installed
            memory{systemLabel() ? ` (${systemLabel()})` : ""}, so the game never starves the system.
          </p>
        </div>

        <div class="settings-inline settings-inline--between">
          <div class="status-copy">
            <strong>Custom resolution</strong>
            <span>Start the game at a specific window size instead of 854×480.</span>
          </div>
          <ToggleSwitch
            checked={customResolution()}
            onChange={updateCustomResolution}
            label="Custom resolution"
          />
        </div>
        <Show when={customResolution()}>
          <div class="settings-field settings-field--nested">
            <label class="field-label" for="resolution-width">
              WINDOW SIZE
            </label>
            <div class="settings-inline">
              <input
                id="resolution-width"
                class="text-input text-input--number"
                inputmode="numeric"
                value={widthInput()}
                onInput={(event) => setWidthInput(event.currentTarget.value)}
              />
              <span class="settings-times">×</span>
              <input
                class="text-input text-input--number"
                inputmode="numeric"
                aria-label="Height"
                value={heightInput()}
                onInput={(event) => setHeightInput(event.currentTarget.value)}
              />
              <button
                type="button"
                class="btn btn--ghost"
                onClick={() => {
                  updateResolution(Number(widthInput()), Number(heightInput()));
                  setWidthInput(String(resolutionWidth()));
                  setHeightInput(String(resolutionHeight()));
                }}
              >
                Apply
              </button>
            </div>
            <p class="field-hint">Tip: 1280 × 720 is a good default for most displays.</p>
          </div>
        </Show>

        <div class="settings-inline settings-inline--between">
          <div class="status-copy">
            <strong>Performance JVM flags</strong>
            <span>Apply tested G1GC flags to reduce stutter. Safe for vanilla and modded.</span>
          </div>
          <div class="settings-inline settings-inline--tight">
            <button
              type="button"
              class="btn btn--small btn--ghost"
              onClick={() => {
                updateOptimizeJvm(true);
                setMemoryMb(2048);
                showToast("Performance settings restored to defaults.", "success");
              }}
            >
              Reset
            </button>
            <ToggleSwitch
              checked={optimizeJvm()}
              onChange={updateOptimizeJvm}
              label="Performance JVM flags"
            />
          </div>
        </div>

        <div class="settings-inline settings-inline--between">
          <div class="status-copy">
            <strong>Game console</strong>
            <span>Show the live terminal while Minecraft starts and runs.</span>
          </div>
          <div class="settings-inline settings-inline--tight">
            <button
              type="button"
              class="btn btn--small btn--ghost"
              onClick={() => setConsoleOpen(!consoleOpen())}
            >
              <Terminal size={14} />
              {consoleOpen() ? "Hide" : "Show"}
            </button>
            <button type="button" class="btn btn--small btn--ghost" onClick={openLogsDir}>
              <Folder size={14} />
              Open logs
            </button>
          </div>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section-head">
          <h2>Java</h2>
          <p>Minecraft uses a Java runtime to start the game.</p>
        </div>
        <div class="settings-inline settings-inline--between">
          <div class="status-line">
            <span class="status-dot" classList={{ "status-dot--good": javaInstalled() }} />
            <span class="status-copy">
              <strong>
                {javaInstalled()
                  ? `Java ${javaStatus()?.detected_major ?? javaStatus()?.required_major ?? 8} detected`
                  : `Java ${javaStatus()?.required_major ?? 8}+ not found`}
              </strong>
              <span>
                {javaInstalled()
                  ? `Minecraft ${selectedVersion()} needs Java ${javaStatus()?.required_major ?? 8} or newer.`
                  : javaStatus()?.detected_major
                    ? `Found Java ${javaStatus()?.detected_major}, but Minecraft ${selectedVersion()} needs Java ${javaStatus()?.required_major ?? 8} or newer.`
                    : `Minecraft ${selectedVersion()} needs Java ${javaStatus()?.required_major ?? 8} or newer. Install it and add it to your PATH.`}
              </span>
            </span>
          </div>
          <button
            type="button"
            class="btn btn--small btn--ghost"
            onClick={() => void checkJava(selectedVersion(), true)}
          >
            <JavaCup size={15} />
            Check again
          </button>
        </div>
        <Show when={javaStatus()?.binary}>
          {(binary) => (
            <div class="java-path">
              <code title={binary()}>{binary()}</code>
              <button type="button" class="link-button" onClick={() => void copyJavaPath()}>
                Copy path
              </button>
            </div>
          )}
        </Show>
        <div class="settings-inline settings-inline--between security-row">
          <div class="status-copy">
            <strong>Log4Shell protection</strong>
            <span>
              We add <code>-Dlog4j2.formatMsgNoLookups=true</code>, disable JNDI lookups, and apply
              Mojang's hardened Log4j config where a version provides one. On very old versions
              (Log4j 2.0-beta9, e.g. 1.7–1.12) that flag isn't available; protection there relies on
              the bundled logging config.
            </span>
          </div>
          <span class="security-badge">ENABLED</span>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section-head">
          <h2>Appearance</h2>
          <p>Customize the launcher look and feel.</p>
        </div>
        <div class="settings-inline settings-inline--between">
          <div class="status-copy">
            <strong>Accent color</strong>
            <span>Used for buttons and highlights.</span>
          </div>
          <div class="color-swatches">
            <For each={["#3c8527", "#3b82f6", "#f59e0b", "#ef4444", "#a855f7", "#ec4899"]}>
              {(color) => (
                <button
                  type="button"
                  class="color-swatch"
                  classList={{ "color-swatch--active": accentColor() === color }}
                  style={{ background: color }}
                  onClick={() => updateAccentColor(color)}
                  aria-label={`Accent ${color}`}
                  aria-pressed={accentColor() === color}
                />
              )}
            </For>
            <input
              type="color"
              class="color-picker"
              aria-label="Custom accent color"
              value={accentColor()}
              onInput={(e) => updateAccentColor(e.currentTarget.value)}
            />
          </div>
        </div>
        <div class="settings-inline settings-inline--between">
          <div class="status-copy">
            <strong>Reduce motion</strong>
            <span>Turn off animations and transitions across the launcher.</span>
          </div>
          <ToggleSwitch checked={reduceMotion()} onChange={updateReduceMotion} label="Reduce motion" />
        </div>
        <div class="settings-inline settings-inline--between">
          <div class="status-copy">
            <strong>Compact density</strong>
            <span>Tighter spacing so more fits on screen.</span>
          </div>
          <ToggleSwitch
            checked={compactMode()}
            onChange={updateCompactMode}
            label="Compact density"
          />
        </div>
        <div class="settings-field">
          <div class="settings-label-row">
            <label class="field-label" for="wallpaper-dim">
              WALLPAPER DIMMING
            </label>
            <span class="settings-value">{wallpaperDim()}%</span>
          </div>
          <input
            id="wallpaper-dim"
            class="range-input"
            type="range"
            min="0"
            max="80"
            step="5"
            value={wallpaperDim()}
            onInput={(event) => updateWallpaperDim(Number(event.currentTarget.value))}
          />
          <p class="field-hint">Darkens the play page art so the Play button and text stand out.</p>
        </div>
        <div class="settings-field">
          <div class="settings-label-row">
            <label class="field-label" for="wallpaper-blur">
              WALLPAPER BLUR
            </label>
            <span class="settings-value">{wallpaperBlur()} px</span>
          </div>
          <input
            id="wallpaper-blur"
            class="range-input"
            type="range"
            min="0"
            max="14"
            step="1"
            value={wallpaperBlur()}
            onInput={(event) => updateWallpaperBlur(Number(event.currentTarget.value))}
          />
          <p class="field-hint">Adds a soft focus effect behind the launcher chrome.</p>
        </div>
        <div class="settings-inline settings-inline--between">
          <div class="status-copy">
            <strong>Wallpaper slideshow</strong>
            <span>Rotate through every available background.</span>
          </div>
          <ToggleSwitch
            checked={wallpaperSlideshow()}
            onChange={updateWallpaperSlideshow}
            label="Wallpaper slideshow"
          />
        </div>
        <div class="settings-inline settings-inline--between">
          <div class="status-copy">
            <strong>Random wallpaper on startup</strong>
            <span>Pick a different background each time the launcher opens.</span>
          </div>
          <ToggleSwitch
            checked={wallpaperRandomOnStart()}
            onChange={updateWallpaperRandomOnStart}
            label="Random wallpaper on startup"
          />
        </div>

        <div class="settings-field">
          <div class="settings-label-row">
            <label class="field-label">PLAY PAGE BACKGROUND</label>
            <button type="button" class="link-button" onClick={resetAppearance}>
              Reset appearance
            </button>
            <button type="button" class="link-button" onClick={shuffleWallpaper}>
              Surprise me
            </button>
          </div>
          <div class="wallpaper-toolbar">
            <input
              class="text-input wallpaper-search"
              type="search"
              placeholder="Search wallpapers"
              aria-label="Search wallpapers"
              value={wallpaperQuery()}
              onInput={(event) => setWallpaperQuery(event.currentTarget.value)}
            />
            <span class="wallpaper-count">
              {visibleWallpapers().length} of {WALLPAPERS.length}
            </span>
          </div>
          <div class="wallpaper-grid">
            <For each={visibleWallpapers()}>
              {(item) => (
                <button
                  type="button"
                  class="wallpaper-choice"
                  classList={{ "wallpaper-choice--active": wallpaper() === item.id }}
                  onClick={() => updateWallpaper(item.id)}
                  title={item.name}
                  aria-pressed={wallpaper() === item.id}
                >
                  <img src={item.src} alt="" loading="lazy" decoding="async" />
                  <span>{item.name}</span>
                </button>
              )}
            </For>
          </div>
          <Show when={visibleWallpapers().length === 0}>
            <p class="field-hint">No wallpapers match “{wallpaperQuery()}”.</p>
          </Show>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section-head">
          <h2>Folders</h2>
          <p>Open the folders Minecraft uses. Missing folders are created for you.</p>
        </div>
        <div class="folder-grid">
          <For each={FOLDERS}>
            {(folder) => (
              <button
                type="button"
                class="folder-tile"
                onClick={() => void openGameSubdir(folder.id, selectedVersion())}
              >
                <Folder size={17} />
                <span>{folder.label}</span>
              </button>
            )}
          </For>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section-head">
          <h2>Mods</h2>
          <p>Modrinth only. Every installed version has its own isolated mods folder.</p>
        </div>
        <p class="field-hint">
          Installing a mod targets <code>instances/&lt;version&gt;/mods</code>. Required dependencies
          are added; known cheat clients, unsafe archive entries, and malware-style markers are
          blocked. Safety scanning is not an antivirus — install mods you trust.
        </p>
      </section>

      <section class="settings-section">
        <div class="settings-section-head">
          <h2>Accounts</h2>
          <p>Offline profiles, Ely.by skins + accounts, and Microsoft sign-in.</p>
        </div>
        <div class="settings-inline settings-inline--between">
          <div class="status-line">
            <Show
              when={profile()}
              fallback={
                <span class="status-copy">
                  <strong>No account selected</strong>
                  <span>Create an offline account or sign in.</span>
                </span>
              }
            >
              {(active) => (
                <>
                  <SkinHead src={active().avatar} size={32} class="settings-avatar" />
                  <span class="status-copy">
                    <strong>{active().name}</strong>
                    <span>{accountKindLabel(active())}</span>
                  </span>
                </>
              )}
            </Show>
          </div>
          <button
            type="button"
            class="btn btn--small btn--ghost"
            onClick={() => setAccountMenuOpen(true)}
          >
            <User size={15} />
            Manage accounts
          </button>
        </div>
        <div class="settings-field settings-field--nested">
          <label class="field-label" for="microsoft-client-id">
            MICROSOFT CLIENT ID
          </label>
          <div class="settings-inline">
            <input
              id="microsoft-client-id"
              class="text-input"
              value={microsoftClientId()}
              placeholder="Azure application (client) ID"
              spellcheck={false}
              onInput={(event) => updateMicrosoftClientId(event.currentTarget.value)}
            />
            <button
              type="button"
              class="btn btn--small btn--ghost"
              onClick={() => openExternal("https://portal.azure.com/")}
            >
              Azure portal
              <ExternalLink size={13} />
            </button>
          </div>
          <details class="setup-steps">
            <summary>How to get a client ID</summary>
            <ol>
              <li>
                Open the{" "}
                <button
                  type="button"
                  class="link-button"
                  onClick={() => openExternal("https://portal.azure.com/#view/Microsoft_AAD_RegisteredApps/ApplicationsListBlade")}
                >
                  Azure app registrations
                  <ExternalLink size={12} />
                </button>{" "}
                and choose <strong>New registration</strong>.
              </li>
              <li>
                Supported account types: <strong>Personal Microsoft accounts</strong> (or
                “Accounts in any org directory and personal Microsoft accounts”).
              </li>
              <li>
                Platform: <strong>Mobile and desktop applications</strong>. Enable the public
                client flow for device-code sign-in.
              </li>
              <li>
                API permissions: <strong>XboxLive.signin</strong> (Xbox Live) and{" "}
                <strong>offline_access</strong>.
              </li>
              <li>
                Copy the <strong>Application (client) ID</strong> from the app overview into the
                field above. You can also set <code>FLINT_MS_CLIENT_ID</code> before starting the
                launcher.
              </li>
            </ol>
            <p class="field-hint">
              Microsoft sign-in also requires a Minecraft: Java Edition purchase on the same
              account.
            </p>
          </details>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section-head">
          <h2>Keyboard shortcuts</h2>
          <p>Move around the launcher without the mouse.</p>
        </div>
        <div class="shortcut-list">
          <div class="shortcut-row">
            <span>Show or hide the game console</span>
            <kbd>Ctrl</kbd>
            <kbd>`</kbd>
          </div>
          <div class="shortcut-row">
            <span>Open Settings</span>
            <kbd>Ctrl</kbd>
            <kbd>,</kbd>
          </div>
          <div class="shortcut-row">
            <span>Switch tabs</span>
            <kbd>Ctrl</kbd>
            <kbd>1–5</kbd>
          </div>
          <div class="shortcut-row">
            <span>Close the console, dialog, or menu</span>
            <kbd>Esc</kbd>
          </div>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section-head">
          <h2>About</h2>
          <p>Launcher version and updates.</p>
        </div>
        <div class="about-row">
          <div class="about-copy">
            <strong>FlintLauncher</strong>
            <span>Version {APP_VERSION} · Minecraft: Java Edition · Ely.by + Microsoft</span>
          </div>
          <UpdateButton />
        </div>
        <div class="about-links">
          <button type="button" class="link-button" onClick={() => openExternal(GITHUB_URL)}>
            Source code
            <ExternalLink size={13} />
          </button>
          <button type="button" class="link-button" onClick={() => openExternal(WEBSITE_URL)}>
            Minecraft.net
            <ExternalLink size={13} />
          </button>
        </div>
        <p class="disclaimer">
          Fan-made launcher. Not affiliated with Mojang Studios or Microsoft. Minecraft is a
          trademark of Mojang Synergies AB.
        </p>
      </section>
    </div>
  );
}

export default SettingsTab;
