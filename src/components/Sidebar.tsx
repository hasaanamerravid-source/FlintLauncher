import { For, Show } from "solid-js";
import {
  APP_VERSION,
  accountMenuOpen,
  currentTab,
  profile,
  setAccountMenuOpen,
  setCurrentTab,
  showToast,
} from "../store";
import AccountMenu from "./AccountMenu";
import { ChevronDown, NewsIcon, Sliders, User } from "./Icons";
import steve from "../assets/images/steve.png";
import grassIcon from "../assets/images/icon-grass.png";
import bedrockIcon from "../assets/images/icon-bedrock.png";
import dungeons2Icon from "../assets/images/icon-dungeons2.png";
import dungeonsIcon from "../assets/images/icon-dungeons.png";
import legendsIcon from "../assets/images/icon-legends.png";

interface GameEntry {
  id: string;
  lines: string[];
  icon: string;
  pixelIcon?: boolean;
}

const GAMES: GameEntry[] = [
  { id: "home", lines: ["HOME"], icon: steve },
  { id: "java", lines: ["MINECRAFT:", "JAVA EDITION"], icon: grassIcon, pixelIcon: true },
  { id: "bedrock", lines: ["MINECRAFT:", "BEDROCK EDITION"], icon: bedrockIcon, pixelIcon: true },
  { id: "dungeons2", lines: ["MINECRAFT:", "DUNGEONS II"], icon: dungeons2Icon },
  { id: "dungeons", lines: ["MINECRAFT", "DUNGEONS"], icon: dungeonsIcon },
  { id: "legends", lines: ["MINECRAFT", "LEGENDS"], icon: legendsIcon },
];

function Sidebar() {
  function chooseGame(game: GameEntry) {
    if (game.id === "home" || game.id === "java") {
      setCurrentTab("play");
      return;
    }
    showToast("This launcher supports Minecraft: Java Edition only.", "info");
  }

  return (
    <aside class="sidebar">
      <button
        type="button"
        class="account-button"
        classList={{ "account-button--open": accountMenuOpen() }}
        onClick={() => setAccountMenuOpen(!accountMenuOpen())}
        aria-haspopup="dialog"
        aria-expanded={accountMenuOpen()}
      >
        <Show
          when={profile()}
          fallback={
            <span class="account-avatar account-avatar--empty">
              <User size={17} />
            </span>
          }
        >
          {(active) => (
            <img
              class="account-avatar"
              src={active().avatar || steve}
              alt=""
              style={active().avatar ? undefined : { "image-rendering": "pixelated" }}
            />
          )}
        </Show>
        <span class="account-copy">
          <span class="account-name">{profile()?.name ?? "Add account"}</span>
          <span class="account-kind">{profile() ? "Offline account" : "Play without signing in"}</span>
        </span>
        <ChevronDown size={16} class="account-chevron" />
      </button>

      <nav class="game-nav" aria-label="Games">
        <For each={GAMES}>
          {(game) => (
            <button
              type="button"
              class="game-item"
              classList={{ "game-item--active": game.id === "java" }}
              onClick={() => chooseGame(game)}
            >
              <img
                class="game-icon"
                classList={{ "game-icon--pixel": game.pixelIcon }}
                src={game.icon}
                alt=""
              />
              <span class="game-label">
                <For each={game.lines}>{(line) => <span>{line}</span>}</For>
              </span>
            </button>
          )}
        </For>
      </nav>

      <div class="sidebar-spacer" />

      <div class="sidebar-tools">
        <button
          type="button"
          class="sidebar-tool"
          classList={{ "sidebar-tool--active": currentTab() === "whats-new" }}
          onClick={() => setCurrentTab("whats-new")}
        >
          <NewsIcon size={19} />
          <span>WHAT'S NEW</span>
        </button>
        <button
          type="button"
          class="sidebar-tool"
          classList={{ "sidebar-tool--active": currentTab() === "settings" }}
          onClick={() => setCurrentTab("settings")}
        >
          <Sliders size={19} />
          <span>SETTINGS</span>
        </button>
      </div>

      <div class="sidebar-version">v{APP_VERSION} · offline</div>

      <AccountMenu open={accountMenuOpen()} onClose={() => setAccountMenuOpen(false)} />
    </aside>
  );
}

export default Sidebar;
