import { Show } from "solid-js";
import {
  checkingInstall,
  consoleOpen,
  formatLastPlayed,
  formatPlaytime,
  gameRunning,
  launchProgress,
  launching,
  openGameDir,
  openGameSubdir,
  playSelected,
  playStatsFor,
  selectedInstalled,
  selectedVersion,
  setConsoleOpen,
  wallpaperSrc,
} from "../store";
import javaEditionLogo from "../assets/images/java-edition.svg";
import PlayButton from "./PlayButton";
import VersionDropdown from "./VersionDropdown";
import { Folder, Terminal } from "./Icons";

function PlayTab() {
  return (
    <section class="play-page">
      <div class="hero-art">
        <Show when={wallpaperSrc()} keyed>
          {(src) => <img class="hero-bg hero-bg--fade" src={src} alt="" decoding="async" />}
        </Show>
        <div class="hero-shade" />
        <img class="hero-logo" src={javaEditionLogo} alt="Minecraft: Java Edition" />

        <div class="hero-toolbar">
          <div class="hero-left">
            <VersionDropdown />
            <div class="hero-history">
              <Show when={playStatsFor(selectedVersion())} fallback={<span>Not played yet</span>}>
                {(record) => (
                  <span>
                    Last played {formatLastPlayed(record().lastPlayed)} ·{" "}
                    {formatPlaytime(record().seconds)} played
                  </span>
                )}
              </Show>
            </div>
          </div>

          <div class="hero-center">
            <PlayButton
              installed={selectedInstalled()}
              launching={launching()}
              running={Boolean(gameRunning())}
              checking={checkingInstall()}
              progress={launchProgress().percent}
              onClick={playSelected}
            />
            <span class="hero-hint">Ctrl + Enter to launch</span>
          </div>

          <div class="hero-right">
            <div class="hero-icon-row">
              <button
                type="button"
                class="hero-icon-button"
                classList={{ "hero-icon-button--active": consoleOpen() }}
                title={consoleOpen() ? "Hide game console" : "Show game console"}
                aria-label={consoleOpen() ? "Hide game console" : "Show game console"}
                onClick={() => setConsoleOpen(!consoleOpen())}
              >
                <Terminal size={17} />
              </button>
              <button
                type="button"
                class="hero-icon-button"
                title="Open screenshots"
                aria-label="Open screenshots"
                onClick={() => void openGameSubdir("screenshots", selectedVersion())}
              >
                <Folder size={17} />
              </button>
              <button
                type="button"
                class="hero-icon-button"
                title="Open the game folder"
                aria-label="Open the game folder"
                onClick={openGameDir}
              >
                <Folder size={17} />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default PlayTab;
