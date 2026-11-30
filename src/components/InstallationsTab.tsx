import { For, Show } from "solid-js";
import {
  selectedVersion,
  setSelectedVersion,
  setCurrentTab,
  profiles,
  launchGame,
  profile,
  offlineMode,
  createOfflineProfile,
  javaInstalled,
} from "../store";
import type { Profile } from "../types";
import PlayButton from "./PlayButton";

function InstallationsTab() {
  const handleNewInstallation = () => {
    setCurrentTab("news");
    // In a full app this opens the installation creator
    setSelectedVersion(selectedVersion() || "latest-release");
  };

  const handlePlay = async (prof: Profile) => {
    await launchGame({
      profile_id: prof.id,
      version_id: prof.version,
      game_dir: undefined,
      max_memory: 2048,
    });
  };

  const handleCreateOffline = async () => {
    const p = await createOfflineProfile("Player", selectedVersion() || "latest-release");
    if (!p) return;
  };

  return (
    <div class="space-y-6">
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-2xl font-bold text-white">Installations</h1>
          <p class="text-xs text-[#7a7a7a] mt-1">
            Manage your Minecraft installations and versions.
          </p>
        </div>
        <button
          onClick={handleNewInstallation}
          class="flex items-center gap-2 px-4 py-2 bg-[#383838] border border-[#505050] rounded text-sm text-[#b0b0b0] hover:text-white hover:border-[#7a7a7a] transition-colors"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          New installation
        </button>
      </div>

      <div class="bg-[#252525] border border-[#404040] rounded-xl overflow-hidden">
        <div class="p-4 border-b border-[#404040] flex items-center justify-between">
          <div class="flex items-center gap-2">
            <div class="w-8 h-8 rounded bg-[#4caf50] flex items-center justify-center text-xs font-bold text-white">
              V
            </div>
            <div>
              <div class="text-sm font-semibold text-white">Latest Release</div>
              <div class="text-xs text-[#7a7a7a]">{selectedVersion() || "1.21"}</div>
            </div>
          </div>
          <PlayButton
            onLaunch={async () => {
              const prof = profile();
              if (!prof && offlineMode()) {
                const p = await createOfflineProfile("Player", selectedVersion() || "latest-release");
                if (p) await handlePlay(p);
              } else if (prof) {
                await handlePlay(prof);
              }
            }}
            disabled={!javaInstalled()}
          />
        </div>

        <div class="p-4">
          <Show when={profiles().length === 0}>
            <div class="text-center py-8 text-[#7a7a7a] text-sm">
              No installations yet. Create your first installation above.
            </div>
          </Show>
          <For each={profiles()}>
            {(prof) => (
              <div class="flex items-center justify-between p-3 border-b border-[#383838] last:border-0 hover:bg-[#2a2a2a] cursor-default group">
                <div class="flex items-center gap-3">
                  <div class="w-10 h-10 rounded bg-[#404040] flex items-center justify-center text-lg">
                    {prof.type === "offline" ? "👤" : "🎮"}
                  </div>
                  <div>
                    <div class="text-sm font-medium text-white">{prof.name}</div>
                    <div class="text-xs text-[#7a7a7a]">{prof.type} • {prof.version}</div>
                  </div>
                </div>
                <div class="flex items-center gap-2">
                  <div class="text-xs text-[#7a7a7a] whitespace-nowrap">
                    {prof.last_played || "Never played"}
                  </div>
                  <button
                    onClick={() => handlePlay(prof)}
                    class="px-3 py-1.5 text-xs font-semibold bg-[#4caf50] text-white rounded hover:bg-[#45a045] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    disabled={!javaInstalled()}
                  >
                    Play
                  </button>
                </div>
              </div>
            )}
          </For>
        </div>
      </div>

      <Show when={offlineMode() && profiles().length === 0}>
        <div class="bg-[#2d2d2d] border border-[#505050] rounded p-4 text-sm text-[#b0b0b0]">
          You're in offline mode. Click <span class="text-[#4caf50] font-semibold underline cursor-pointer" onClick={handleCreateOffline}>Create offline profile</span> to play without an account.
        </div>
      </Show>
    </div>
  );
}

export default InstallationsTab;
