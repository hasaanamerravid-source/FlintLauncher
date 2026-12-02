import { Match, onCleanup, onMount, Show, Switch, createEffect } from "solid-js";
import {
  accentColor,
  checkJava,
  clearError,
  currentTab,
  error,
  fetchGameDir,
  initGameEvents,
  reduceMotion,
  refreshGameStatus,
  refreshInstalledVersions,
  reloadProfiles,
} from "./store";
import Sidebar from "./components/Sidebar";
import JavaTabs from "./components/JavaTabs";
import PlayTab from "./components/PlayTab";
import InstallationsTab from "./components/InstallationsTab";
import ModsTab from "./components/ModsTab";
import RealmsTab from "./components/RealmsTab";
import SkinsTab from "./components/SkinsTab";
import PatchNotesTab from "./components/PatchNotesTab";
import SettingsTab from "./components/SettingsTab";
import WhatsNewTab from "./components/WhatsNewTab";
import InstallDialog from "./components/InstallDialog";
import DownloadBar from "./components/DownloadBar";
import GameConsole from "./components/GameConsole";
import Toast from "./components/Toast";
import { Close, Info } from "./components/Icons";
import "./App.css";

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
    void refreshGameStatus();
    void refreshInstalledVersions();
    let dispose: (() => void) | undefined;
    void initGameEvents().then((unlisten) => {
      dispose = unlisten;
    });
    onCleanup(() => dispose?.());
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
              <Match when={currentTab() === "realms"}>
                <RealmsTab />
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
