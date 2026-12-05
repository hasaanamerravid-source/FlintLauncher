import { createSignal, For, onMount, Show } from "solid-js";
import {
  checkingInstall,
  consoleOpen,
  fetchNews,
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
import type { NewsArticle, NewsEntry } from "../types";
import javaEditionLogo from "../assets/images/java-edition.svg";
import NewsCard from "./NewsCard";
import PlayButton from "./PlayButton";
import VersionDropdown from "./VersionDropdown";
import Modal from "./Modal";
import { ExternalLink, Folder, Terminal } from "./Icons";

function PlayTab() {
  const [article, setArticle] = createSignal<NewsArticle | null>(null);
  const [news, setNews] = createSignal<NewsArticle[]>([]);

  function toArticle(entry: NewsEntry): NewsArticle {
    const paragraphs = entry.text
      .split(/\n+/)
      .map((line) => line.trim())
      .filter(Boolean);
    return {
      id: entry.id,
      title: entry.title,
      teaser: entry.text,
      image: entry.imageUrl,
      url: entry.url,
      body: paragraphs.length > 0 ? paragraphs : ["Read the full story on minecraft.net."],
    };
  }

  onMount(() => {
    // Real Java Edition news from Mojang, cached on disk for offline use.
    void fetchNews().then((entries) => {
      setNews(entries.slice(0, 6).map(toArticle));
    });
  });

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

      <Show when={showNews() && news().length > 0}>
        <div class="news-strip">
          <For each={news()}>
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
