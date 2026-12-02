import { createEffect, createSignal, For, Show } from "solid-js";
import { open } from "@tauri-apps/plugin-dialog";
import {
  APP_VERSION,
  GITHUB_URL,
  WEBSITE_URL,
  WALLPAPERS,
  accentColor,
  checkJava,
  consoleOpen,
  customResolution,
  gameDir,
  javaInstalled,
  javaStatus,
  memoryMb,
  openExternal,
  openGameDir,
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
  showNews,
  updateAccentColor,
  updateCustomResolution,
  updateOptimizeJvm,
  updateReduceMotion,
  updateResolution,
  updateShowNews,
  updateWallpaper,
  wallpaper,
  setGameDirectory,
  setMemoryMb,
} from "../store";
import UpdateButton from "./UpdateButton";
import { ExternalLink, Folder, JavaCup, Terminal, User } from "./Icons";
import steve from "../assets/images/steve.png";

function SettingsTab() {
  const [dirInput, setDirInput] = createSignal("");
  const [widthInput, setWidthInput] = createSignal(String(resolutionWidth()));
  const [heightInput, setHeightInput] = createSignal(String(resolutionHeight()));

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
            <div
              class="ram-slider-fill"
              style={{
                width: `${((memoryMb() - 1024) / (16384 - 1024)) * 100}%`,
              }}
            />
            <input
              id="memory"
              class="range-input"
              type="range"
              min="1024"
              max="16384"
              step="512"
              value={memoryMb()}
              onInput={(event) => setMemoryMb(Number(event.currentTarget.value))}
            />
          </div>
          <div class="ram-scale" aria-hidden="true">
            <span>1 GB</span>
            <span>8 GB</span>
            <span>16 GB</span>
          </div>
          <div class="ram-presets">
            <For each={[2048, 4096, 8192, 16384]}>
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
            2 GB is enough for vanilla Minecraft. Increase it if you use large worlds or many mods.
          </p>
        </div>

        <div class="settings-inline settings-inline--between">
          <div class="status-copy">
            <strong>Custom resolution</strong>
            <span>Start the game at a specific window size instead of 854×480.</span>
          </div>
          <button
            type="button"
            class="btn btn--small btn--ghost"
            onClick={() => updateCustomResolution(!customResolution())}
          >
            {customResolution() ? "On" : "Off"}
          </button>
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
          <button
            type="button"
            class="btn btn--small btn--ghost"
            onClick={() => updateOptimizeJvm(!optimizeJvm())}
          >
            {optimizeJvm() ? "On" : "Off"}
          </button>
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
            onClick={() => void checkJava(selectedVersion())}
          >
            <JavaCup size={15} />
            Check again
          </button>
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
                  aria-label={color}
                />
              )}
            </For>
            <input
              type="color"
              class="color-picker"
              value={accentColor()}
              onInput={(e) => updateAccentColor(e.currentTarget.value)}
            />
          </div>
        </div>
        <div class="settings-inline settings-inline--between">
          <div class="status-copy">
            <strong>Reduce motion</strong>
            <span>Disable animations for power saving.</span>
          </div>
          <button
            type="button"
            class="btn btn--small btn--ghost"
            onClick={() => updateReduceMotion(!reduceMotion())}
          >
            {reduceMotion() ? "On" : "Off"}
          </button>
        </div>
        <div class="settings-inline settings-inline--between">
          <div class="status-copy">
            <strong>Show news cards</strong>
            <span>Toggle the news strip on the Play page.</span>
          </div>
          <button
            type="button"
            class="btn btn--small btn--ghost"
            onClick={() => updateShowNews(!showNews())}
          >
            {showNews() ? "On" : "Off"}
          </button>
        </div>

        <div class="settings-field">
          <label class="field-label">PLAY PAGE BACKGROUND</label>
          <div class="wallpaper-grid">
            <For each={WALLPAPERS}>
              {(item) => (
                <button
                  type="button"
                  class="wallpaper-choice"
                  classList={{ "wallpaper-choice--active": wallpaper() === item.id }}
                  onClick={() => updateWallpaper(item.id)}
                  title={item.name}
                >
                  <img src={item.src} alt="" loading="lazy" />
                  <span>{item.name}</span>
                </button>
              )}
            </For>
          </div>
        </div>
      </section>

      <section class="settings-section">
        <div class="settings-section-head">
          <h2>Accounts</h2>
          <p>This launcher uses local offline profiles only.</p>
        </div>
        <div class="settings-inline settings-inline--between">
          <div class="status-line">
            <Show
              when={profile()}
              fallback={<span class="status-copy"><strong>No account selected</strong><span>Create an offline account to play.</span></span>}
            >
              {(active) => (
                <>
                  <img class="settings-avatar" src={active().avatar || steve} alt="" />
                  <span class="status-copy">
                    <strong>{active().name}</strong>
                    <span>Offline profile · no sign-in required</span>
                  </span>
                </>
              )}
            </Show>
          </div>
          <button type="button" class="btn btn--small btn--ghost" onClick={() => setAccountMenuOpen(true)}>
            <User size={15} />
            Manage accounts
          </button>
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
            <span>Version {APP_VERSION} · Minecraft: Java Edition · offline profiles</span>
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
          Fan-made launcher. Not affiliated with Mojang Studios or Microsoft. Minecraft is a trademark
          of Mojang Synergies AB.
        </p>
      </section>
    </div>
  );
}

export default SettingsTab;
