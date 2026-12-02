import { Show } from "solid-js";
import {
  accountMenuOpen,
  currentTab,
  profile,
  setAccountMenuOpen,
  setCurrentTab,
} from "../store";
import AccountMenu from "./AccountMenu";
import { ChevronDown, NewsIcon, Puzzle, Sliders, User } from "./Icons";
import steve from "../assets/images/steve.png";
import grassIcon from "../assets/images/icon-grass.png";
import logo from "../assets/logo.png";

function Sidebar() {
  return (
    <aside class="sidebar">
      <div class="sidebar-brand">
        <img src={logo} alt="" />
        <div class="sidebar-brand-copy">
          <span class="sidebar-brand-name">FLINTLAUNCHER</span>
          <span class="sidebar-brand-tag">Minecraft: Java Edition</span>
        </div>
      </div>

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
        <button
          type="button"
          class="game-item game-item--active"
          aria-current={currentTab() === "play" ? "page" : undefined}
          onClick={() => setCurrentTab("play")}
        >
          <img class="game-icon game-icon--pixel" src={grassIcon} alt="" />
          <span class="game-label">
            <span>MINECRAFT:</span>
            <span>JAVA EDITION</span>
          </span>
        </button>
      </nav>

      <div class="sidebar-spacer" />

      <div class="sidebar-tools">
        <button
          type="button"
          class="sidebar-tool"
          classList={{ "sidebar-tool--active": currentTab() === "mods" }}
          onClick={() => setCurrentTab("mods")}
        >
          <Puzzle size={19} />
          <span>MODS</span>
        </button>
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

      <AccountMenu open={accountMenuOpen()} onClose={() => setAccountMenuOpen(false)} />
    </aside>
  );
}

export default Sidebar;
