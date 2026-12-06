import { ErrorBoundary, Match, onCleanup, onMount, Show, Switch, createEffect } from "solid-js";
import {
  accentColor,
  checkJava,
  clearError,
  consoleOpen,
  currentTab,
  error,
  fetchGameDir,
  fetchSystemMemory,
  initGameEvents,
  launching,
  playSelected,
  preloadWallpaper,
  reduceMotion,
  refreshGameStatus,
  refreshInstalledVersions,
  reloadProfiles,
  setConsoleOpen,
  setCurrentTab,
  wallpaper,
} from "./store";
import type { Tab } from "./types";
import Sidebar from "./components/Sidebar";
import JavaTabs from "./components/JavaTabs";
import PlayTab from "./components/PlayTab";
import InstallationsTab from "./components/InstallationsTab";
import ModsTab from "./components/ModsTab";
import SkinsTab from "./components/SkinsTab";
import PatchNotesTab from "./components/PatchNotesTab";
import SettingsTab from "./components/SettingsTab";
import WhatsNewTab from "./components/WhatsNewTab";
import InstallDialog from "./components/InstallDialog";
import DownloadBar from "./components/DownloadBar";
import GameConsole from "./components/GameConsole";
import Toast from "./components/Toast";
import { Close, Info } from "./components/Icons";
import { hasOpenModal } from "./components/Modal";
import "./App.css";

const TAB_ORDER: Tab[] = ["play", "installations", "mods", "skins", "patch-notes"];

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.tagName === "TEXTAREA" || target.tagName === "SELECT") return true;
  if (target.tagName !== "INPUT") return false;
  // Range/checkbox/radio inputs are controlled with the keyboard and must not
  // swallow global shortcuts such as Ctrl+1 or Ctrl+Enter.
  const type = (target as HTMLInputElement).type;
  return !["range", "checkbox", "radio", "button", "submit", "reset", "color"].includes(type);
}

function App() {
  createEffect(() => {
    document.documentElement.style.setProperty("--accent", accentColor());
    document.documentElement.classList.toggle("reduce-motion", reduceMotion());
  });

  onMount(() => {
    // Local-only startup: load accounts, the game directory, Java detection,
    // and whichever versions are already on disk. No network, no downloads.
    void reloadProfiles();
    void fetchGameDir();
    void checkJava();
    void fetchSystemMemory();
    void refreshGameStatus();
    void refreshInstalledVersions();
    preloadWallpaper(wallpaper());

    const onKeyDown = (event: KeyboardEvent) => {
      // A dialog owns the keyboard while it is open (Enter, Escape, Tab).
      if (hasOpenModal()) return;
      const modifier = event.ctrlKey || event.metaKey;
      if (event.key === "Escape") {
        if (consoleOpen()) {
          setConsoleOpen(false);
          event.preventDefault();
        }
        return;
      }
      if (!modifier) return;
      if (event.key === "Enter") {
        if (isTyping(event.target)) return;
        event.preventDefault();
        if (!launching()) void playSelected();
        return;
      }
      if (event.key === "`") {
        event.preventDefault();
        setConsoleOpen(!consoleOpen());
        return;
      }
      if (event.key === ",") {
        event.preventDefault();
        setCurrentTab("settings");
        return;
      }
      const index = Number(event.key);
      if (index >= 1 && index <= TAB_ORDER.length) {
        if (isTyping(event.target)) return;
        event.preventDefault();
        setCurrentTab(TAB_ORDER[index - 1]);
      }
    };
    globalThis.addEventListener("keydown", onKeyDown);

    let dispose: (() => void) | undefined;
    void initGameEvents().then((unlisten) => {
      dispose = unlisten;
    });
    onCleanup(() => {
      globalThis.removeEventListener("keydown", onKeyDown);
      dispose?.();
    });
  });

  return (
    <div class="app-shell">
      <div class="app-body">
        <Sidebar />

        <main class="app-main">
          <JavaTabs />
          <div
            class="app-content"
            classList={{ "app-content--play": currentTab() === "play" }}
            data-tab={currentTab()}
          >
            <ErrorBoundary
              fallback={(cause, reset) => (
                <div class="crash-screen" role="alert">
                  <div class="crash-card">
                    <div class="page-eyebrow">SOMETHING WENT WRONG</div>
                    <h1 class="page-title">The launcher hit an unexpected error</h1>
                    <p class="page-subtitle">
                      Your worlds and downloads are safe. Try again, or reload the launcher.
                    </p>
                    <pre class="crash-details">{String(cause)}</pre>
                    <div class="settings-inline">
                      <button type="button" class="btn btn--primary" onClick={reset}>
                        Try again
                      </button>
                      <button
                        type="button"
                        class="btn btn--ghost"
                        onClick={() => globalThis.location.reload()}
                      >
                        Reload launcher
                      </button>
                    </div>
                  </div>
                </div>
              )}
            >
              <Switch>
                <Match when={currentTab() === "play"}>
                  <PlayTab />
                </Match>
                <Match when={currentTab() === "installations"}>
                  <InstallationsTab />
                </Match>
                <Match when={currentTab() === "mods"}>
                  <ModsTab />
                </Match>
                <Match when={currentTab() === "skins"}>
                  <SkinsTab />
                </Match>
                <Match when={currentTab() === "patch-notes"}>
                  <PatchNotesTab />
                </Match>
                <Match when={currentTab() === "settings"}>
                  <SettingsTab />
                </Match>
                <Match when={currentTab() === "whats-new"}>
                  <WhatsNewTab />
                </Match>
              </Switch>
            </ErrorBoundary>
          </div>
        </main>
      </div>

      <div class="bottom-dock">
        <GameConsole />
        <DownloadBar />
      </div>

      <InstallDialog />
      <Toast />

      <Show when={error()}>
        {(message) => (
          <div class="error-banner" role="alert">
            <Info size={17} />
            <span>{message()}</span>
            <button type="button" class="error-dismiss" onClick={clearError} aria-label="Dismiss">
              <Close size={15} />
            </button>
          </div>
        )}
      </Show>
    </div>
  );
}

export default App;
