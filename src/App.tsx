import { Show, Switch, Match } from "solid-js";
import { createMemo } from "solid-js";
import {
  isAuthenticated,
  error,
  setError,
  currentTab,
  offlineMode,
  setOfflineMode,
  reloadProfiles,
  fetchGameDir,
  checkJava,
} from "./store";
import { onMount } from "solid-js";
import MinecraftLogo from "./components/MinecraftLogo";
import VersionDropdown from "./components/VersionDropdown";
import NewsTab from "./components/NewsTab";
import InstallationsTab from "./components/InstallationsTab";
import Sidebar from "./components/Sidebar";
import UpdateButton from "./components/UpdateButton";
import "./App.css";

function App() {
  const isOffline = createMemo(() => offlineMode());

  onMount(() => {
    // restore saved offline accounts + game dir + java detection
    reloadProfiles();
    fetchGameDir();
    checkJava();
  });

  return (
    <div class="minecraft-app h-screen w-screen bg-[#1a1a1a] text-white overflow-hidden flex flex-col">
      {/* Top header bar */}
      <header class="h-16 bg-[#2d2d2d] border-b border-[#404040] flex items-center justify-between px-6 shrink-0 z-10">
        <div class="flex items-center gap-4">
          <MinecraftLogo width={36} height={36} />
          <div class="hidden sm:flex flex-col">
            <span class="text-xs font-bold tracking-wider text-[#b0b0b0] uppercase">Minecraft</span>
            <span class="text-[11px] text-[#7a7a7a]">Java Edition</span>
          </div>
        </div>

        <div class="flex items-center gap-3">
          <div class="hidden sm:flex items-center gap-2">
            <VersionDropdown />
          </div>

          <Show when={!isAuthenticated() && !isOffline()}>
            <button
              onClick={() => setOfflineMode(true)}
              class="px-4 py-2 text-sm font-semibold text-[#b0b0b0] hover:text-white transition-colors border border-transparent hover:border-[#7a7a7a]/50 rounded"
            >
              Play offline
            </button>
            <button
              onClick={() => setError("Microsoft login requires a browser. Click 'Play offline' to continue without an account.")}
              class="px-4 py-2 text-sm font-semibold text-[#b0b0b0] hover:text-white transition-colors border border-[#404040] rounded"
            >
              Log in
            </button>
          </Show>

          <Show when={isAuthenticated() || isOffline()}>
            <button class="px-4 py-2 text-xs font-semibold text-[#7a7a7a] uppercase tracking-wider border border-[#505050] rounded">
              Offline
            </button>
          </Show>

          <UpdateButton />

          <button
            onClick={() => setOfflineMode(false)}
            class="w-8 h-8 flex items-center justify-center rounded hover:bg-[#404040] text-[#7a7a7a] hover:text-white transition-colors"
            title="Settings"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82-.33l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33h.09a1.65 1.65 0 0 0 1.51-1 2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82-.33h.09A1.65 1.65 0 0 0 19.4 15z" />
            </svg>
          </button>
        </div>
      </header>

      <div class="flex-1 flex overflow-hidden">
        <Sidebar />

        <main class="flex-1 overflow-y-auto bg-[#1a1a1a] p-6 relative">
          {/* Error toast */}
          <Show when={error()}>
            <div class="fixed top-20 right-6 bg-[#8a1f1f] border border-[#a33] text-white px-4 py-3 rounded shadow-lg z-50 max-w-sm" role="alert">
              <div class="flex items-start gap-2">
                <svg class="w-5 h-5 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span class="text-sm">{error()}</span>
                <button onClick={() => setError(null)} class="ml-auto text-[#b0b0b0] hover:text-white shrink-0">
                  <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          </Show>

          <Switch>
            <Match when={currentTab() === "news"}>
              <NewsTab />
            </Match>
            <Match when={currentTab() === "installations"}>
              <InstallationsTab />
            </Match>
          </Switch>
        </main>
      </div>
    </div>
  );
}

export default App;
