import { ErrorBoundary, lazy, Match, onCleanup, onMount, Show, Suspense, Switch, createEffect } from "solid-js";
import {
  accentColor,
  checkJava,
  clearError,
  compactMode,
  consoleOpen,
  currentTab,
  error,
  fetchGameDir,
  fetchSystemMemory,
  initGameEvents,
  preloadWallpaper,
  reduceMotion,
  refreshGameStatus,
  refreshInstalledVersions,
  reloadProfiles,
  setConsoleOpen,
  setCurrentTab,
  updateWallpaper,
  wallpaper,
  wallpaperBlur,
  wallpaperDim,
  wallpaperSlideshow,
  WALLPAPERS,
} from "./store";
import type { Tab } from "./types";
import Sidebar from "./components/Sidebar";
import JavaTabs from "./components/JavaTabs";
import PlayTab from "./components/PlayTab";

// Lazy-load non-Play pages + dialogs; the home screen stays instant and the
// initial JS bundle stays small. Solid renders fallbacks only on first open.
const InstallationsTab = lazy(() => import("./components/InstallationsTab"));
const ModsTab = lazy(() => import("./components/ModsTab"));
const SkinsTab = lazy(() => import("./components/SkinsTab"));
const PatchNotesTab = lazy(() => import("./components/PatchNotesTab"));
const SettingsTab = lazy(() => import("./components/SettingsTab"));
const WhatsNewTab = lazy(() => import("./components/WhatsNewTab"));
const InstallDialog = lazy(() => import("./components/InstallDialog"));
import DownloadBar from "./components/DownloadBar";
import GameConsole from "./components/GameConsole";
import Toast from "./components/Toast";
import { Close, Info } from "./components/Icons";
import { hasOpenModal } from "./components/Modal";
import "./App.css";

const TAB_ORDER: Tab[] = ["play", "installations", "mods", "skins", "patch-notes"];

function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

function App() {
  createEffect(() => {
    document.documentElement.style.setProperty("--accent", accentColor());
    document.documentElement.classList.toggle("reduce-motion", reduceMotion());
  });

  // Optional wallpaper slideshow: rotate through every available background.
  createEffect(() => {
    if (!wallpaperSlideshow() || reduceMotion()) return;
    const list = WALLPAPERS;
    if (list.length === 0) return;
    const advance = () => {
      const index = list.findIndex((item) => item.id === wallpaper());
      const next = list[(index + 1 + list.length) % list.length];
      if (next) updateWallpaper(next.id);
    };
    const timer = globalThis.setInterval(advance, 30_000);
    onCleanup(() => globalThis.clearInterval(timer));
  });

  onMount(() => {
    // Lock the page down: no accidental copy/select/drag, no context menu, no
    // browser chrome shortcuts. Real form fields stay typeable + pasteable.
    const lockPage = () => {
      document.documentElement.classList.add("page-locked");
    };
    lockPage();
    const isTypingTarget = (target: EventTarget | null): boolean =>
      target instanceof HTMLElement &&
      (target.isContentEditable ||
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT");
    // The page is locked against accidental selection, but the terminal is
    // meant to be read and copied: anything inside [data-selectable] keeps
    // native selection, Ctrl+C and the context menu.
    const isAllowedTarget = (target: EventTarget | null): boolean =>
      isTypingTarget(target) ||
      (target instanceof HTMLElement && Boolean(target.closest("[data-selectable]")));

    const onCopy = (event: ClipboardEvent) => {
      if (!isAllowedTarget(event.target)) event.preventDefault();
    };
    const onCut = (event: ClipboardEvent) => {
      if (!isAllowedTarget(event.target)) event.preventDefault();
    };
    const onSelectStart = (event: Event) => {
      if (!isAllowedTarget(event.target)) event.preventDefault();
    };
    // Keep the page locked, but let real form fields reach the OS context
    // menu: Shift+F10 is the only keyboard route to paste and spellcheck.
    const onContextMenu = (event: Event) => {
      if (!isAllowedTarget(event.target)) event.preventDefault();
    };
    const onDragStart = (event: Event) => event.preventDefault();
    const onDrop = (event: Event) => event.preventDefault();
    const lockedKeys = new Set([
      "a",
      "c",
      "x",
      "s",
      "p",
      "f",
      "u",
      "r",
      "o",
      "n",
      "w",
      "t",
      "j",
      "l",
      "i",
      "v",
    ]);
    const onLockKeyDown = (event: KeyboardEvent) => {
      const modifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (event.key === "F12") {
        event.preventDefault();
        return;
      }
      if (event.key === "F5") {
        event.preventDefault();
        return;
      }
      if (!modifier) return;
      if (event.shiftKey && key === "i") {
        event.preventDefault();
        return;
      }
      if (lockedKeys.has(key) && !isAllowedTarget(event.target)) {
        event.preventDefault();
      }
    };

    document.addEventListener("copy", onCopy, true);
    document.addEventListener("cut", onCut, true);
    document.addEventListener("selectstart", onSelectStart, true);
    document.addEventListener("contextmenu", onContextMenu, true);
    document.addEventListener("dragstart", onDragStart, true);
    document.addEventListener("drop", onDrop, true);
    document.addEventListener("keydown", onLockKeyDown, true);
    onCleanup(() => {
      document.removeEventListener("copy", onCopy, true);
      document.removeEventListener("cut", onCut, true);
      document.removeEventListener("selectstart", onSelectStart, true);
      document.removeEventListener("contextmenu", onContextMenu, true);
      document.removeEventListener("dragstart", onDragStart, true);
      document.removeEventListener("drop", onDrop, true);
      document.removeEventListener("keydown", onLockKeyDown, true);
    });

    // Local-only startup: load accounts, the game directory, and whichever
    // versions are already on disk. No network, no downloads.
    void reloadProfiles();
    void fetchGameDir();
    void refreshGameStatus();
    void refreshInstalledVersions();
    // Java detection spawns a JVM and physical-memory lookup can shell out on
    // Windows; both are slow and only needed once you install, launch or open
    // Settings. Run them when the window is idle so first paint stays quick.
    const defer = (job: () => void) => {
      const idle = (globalThis as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number })
        .requestIdleCallback;
      if (idle) idle(job, { timeout: 2500 });
      else globalThis.setTimeout(job, 1200);
    };
    defer(() => {
      void checkJava();
      void fetchSystemMemory();
      preloadWallpaper(wallpaper());
    });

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
    <div
      class="app-shell"
      classList={{ "app-shell--compact": compactMode() }}
      style={{
        "--wallpaper-dim": String(wallpaperDim() / 100),
        "--wallpaper-blur": `${wallpaperBlur()}px`,
      }}
    >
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
              <Suspense fallback={<div class="page" />}>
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
              </Suspense>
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
