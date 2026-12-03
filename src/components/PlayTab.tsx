import { createSignal, For, Show } from "solid-js";
import {
  checkingInstall,
  consoleOpen,
  formatLastPlayed,
  formatPlaytime,
  gameRunning,
  launchProgress,
  launching,
  openExternal,
  openGameDir,
  openGameSubdir,
  playSelected,
  playStatsFor,
  selectedInstalled,
  selectedVersion,
  setConsoleOpen,
  showNews,
  wallpaperSrc,
} from "../store";
import { NEWS_ARTICLES, type NewsArticle } from "../data/news";
import javaEditionLogo from "../assets/images/java-edition.svg";
import NewsCard from "./NewsCard";
import PlayButton from "./PlayButton";
import VersionDropdown from "./VersionDropdown";
import Modal from "./Modal";
import { ExternalLink, Folder, Terminal } from "./Icons";

function PlayTab() {
  const [article, setArticle] = createSignal<NewsArticle | null>(null);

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
              <Show
                when={playStatsFor(selectedVersion())}
                fallback={<span>Not played yet</span>}
              >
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
            <button
              type="button"
              class="gift-button"
              onClick={() =>
                openExternal(
                  "https://www.minecraft.net/en-us/store/minecraft-java-bedrock-edition-pc",
                )
              }
            >
              Buy as Gift
            </button>
            <div class="hero-icon-row">
              <button
                type="button"
                class="hero-icon-button"
                classList={{ "hero-icon-button--active": consoleOpen() }}
                title={consoleOpen() ? "Hide game console" : "Show game console"}
                onClick={() => setConsoleOpen(!consoleOpen())}
              >
                <Terminal size={17} />
              </button>
              <button
                type="button"
                class="hero-icon-button"
                title="Open screenshots"
                onClick={() => void openGameSubdir("screenshots")}
              >
                <Folder size={17} />
              </button>
              <button
                type="button"
                class="hero-icon-button"
                title="Open the game folder"
                onClick={openGameDir}
              >
                <Folder size={17} />
              </button>
            </div>
          </div>
        </div>
      </div>

      <Show when={showNews()}>
        <div class="news-strip">
          <For each={NEWS_ARTICLES}>
            {(newsArticle) => <NewsCard article={newsArticle} onOpen={setArticle} />}
          </For>
        </div>
      </Show>

      <Show when={article()}>
        {(current) => (
          <Modal
            title={current().title}
            subtitle={`Minecraft news · ${selectedVersion()}`}
            width="560px"
            onClose={() => setArticle(null)}
          >
            <img class="news-modal-image" src={current().image} alt="" />
            <div class="news-modal-copy">
              <For each={current().body}>{(paragraph) => <p>{paragraph}</p>}</For>
            </div>
            <div class="modal-actions">
              <button type="button" class="btn btn--ghost" onClick={() => setArticle(null)}>
                Close
              </button>
              <button
                type="button"
                class="btn btn--primary"
                onClick={() => openExternal(current().url)}
              >
                Open minecraft.net
                <ExternalLink size={15} />
              </button>
            </div>
          </Modal>
        )}
      </Show>
    </section>
  );
}

export default PlayTab;
