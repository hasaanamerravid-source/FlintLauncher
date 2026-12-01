import { createEffect, createSignal, Show } from "solid-js";
import {
  APP_VERSION,
  GITHUB_URL,
  WEBSITE_URL,
  checkJava,
  gameDir,
  javaInstalled,
  javaStatus,
  memoryMb,
  openExternal,
  openGameDir,
  profile,
  selectedVersion,
  setAccountMenuOpen,
  setGameDirectory,
  setMemoryMb,
} from "../store";
import UpdateButton from "./UpdateButton";
import { ExternalLink, Folder, JavaCup, User } from "./Icons";
import steve from "../assets/images/steve.png";

function SettingsTab() {
  const [dirInput, setDirInput] = createSignal("");

  createEffect(() => {
    setDirInput(gameDir());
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
              class="text-input"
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
          <input
            id="memory"
            class="range-input"
            type="range"
            min="1024"
            max="8192"
            step="512"
            value={memoryMb()}
            onInput={(event) => setMemoryMb(Number(event.currentTarget.value))}
          />
          <p class="field-hint">
            2 GB is enough for vanilla Minecraft. Increase it if you use large worlds or many mods.
          </p>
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
                  ? `Java ${javaStatus()?.required_major ?? 25}+ detected`
                  : `Java ${javaStatus()?.required_major ?? 25}+ not found`}
              </strong>
              <span>
                {javaInstalled()
                  ? `Java ${javaStatus()?.detected_major ?? javaStatus()?.required_major ?? 25} is available on your PATH. Minecraft ${selectedVersion()} needs Java ${javaStatus()?.required_major ?? 25} or newer.`
                  : `Minecraft ${selectedVersion()} needs Java ${javaStatus()?.required_major ?? 25} or newer. Install it and add it to your PATH.`}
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
