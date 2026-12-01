import { createSignal, For, Show } from "solid-js";
import {
  checkingInstall,
  launching,
  openExternal,
  openGameDir,
  playSelected,
  selectedInstalled,
  selectedVersion,
  showNews,
  showToast,
} from "../store";
import { NEWS_ARTICLES, type NewsArticle } from "../data/news";
import heroArt from "../assets/images/hero-chase-the-skies.jpg";
import javaEditionLogo from "../assets/images/java-edition.svg";
import NewsCard from "./NewsCard";
import PlayButton from "./PlayButton";
import VersionDropdown from "./VersionDropdown";
import Modal from "./Modal";
import { ExternalLink, Folder, PlayDemo } from "./Icons";

function PlayTab() {
  const [article, setArticle] = createSignal<NewsArticle | null>(null);

  return (
    <section class="play-page">
      <div class="hero-art">
        <img class="hero-bg" src={heroArt} alt="" />
        <div class="hero-shade" />
        <img class="hero-logo" src={javaEditionLogo} alt="Minecraft: Java Edition" />

        <div class="hero-toolbar">
          <div class="hero-left">
            <button
              type="button"
              class="demo-button"
              title="Demo mode is not available in this launcher"
              onClick={() =>
                showToast(
                  "Demo mode isn't included. Install the full game to play offline.",
                  "info",
                )
              }
            >
              <PlayDemo size={18} />
            </button>
            <VersionDropdown />
          </div>

          <div class="hero-center">
            <PlayButton
              installed={selectedInstalled()}
              launching={launching()}
              checking={checkingInstall()}
              onClick={playSelected}
            />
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
