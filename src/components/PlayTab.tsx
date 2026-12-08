import { createEffect, createSignal, Show } from "solid-js";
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
        <WallpaperFade src={wallpaperSrc()} />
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


/** Scoped crossfade between wallpapers: two stacked layers, only opacity
 * transitions, nothing animates on first mount or on Play. */
function WallpaperFade(props: { src: string | null }) {
  const [under, setUnder] = createSignal<string | null>(props.src);
  const [over, setOver] = createSignal<string | null>(props.src);
  const [fadeIn, setFadeIn] = createSignal(false);
  let first = true;
  let clearTimer: number | undefined;

  createEffect(() => {
    const next = props.src;
    if (first) {
      first = false;
      setUnder(next);
      setOver(next);
      return;
    }
    if (!next || next === over()) return;
    setUnder(over());
    setOver(next);
    setFadeIn(false);
    requestAnimationFrame(() => requestAnimationFrame(() => setFadeIn(true)));
    if (clearTimer) clearTimeout(clearTimer);
    clearTimer = window.setTimeout(() => setUnder(over()), 320);
  });

  const overOpacity = () => (fadeIn() || under() === over() ? "1" : "0");

  return (
    <>
      <Show when={under()}>{(src) => <img class="hero-bg" src={src()} alt="" decoding="async" />}</Show>
      <Show when={over()}>
        {(src) => (
          <img
            class="hero-bg hero-bg-over"
            src={src()}
            alt=""
            decoding="async"
            style={{ opacity: overOpacity() }}
          />
        )}
      </Show>
    </>
  );
}
