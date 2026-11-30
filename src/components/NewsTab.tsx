import { Show, For } from "solid-js";
import {
  fetchVersions,
  versions,
  selectedVersion,
  profile,
  offlineMode,
  launchGame,
  checkJava,
  javaInstalled,
  gameDir,
  fetchProfiles,
  createOfflineProfile,
} from "../store";
import MinecraftLogo from "./MinecraftLogo";
import PlayButton from "./PlayButton";
import VersionDropdown from "./VersionDropdown";

function NewsTab() {
  const handleLaunch = async () => {
    const prof = profile();
    if (!prof) {
      if (offlineMode()) {
        const p = await createOfflineProfile("Player", selectedVersion() || "latest-release");
        if (!p) return;
        launchSelected(p.id);
      }
      return;
    }
    launchSelected(prof.id);
  };

  const launchSelected = async (profileId: string) => {
    await launchGame({
      profile_id: profileId,
      version_id: selectedVersion() || "latest-release",
      game_dir: gameDir() || undefined,
      max_memory: 2048,
    });
  };

  // Initial load
  if (versions().length === 0) {
    fetchVersions();
    checkJava();
    if (offlineMode()) fetchProfiles();
  }

  return (
    <div class="space-y-6">
      {/* Header hero */}
      <div class="flex flex-col lg:flex-row lg:items-center gap-6">
        <div class="flex-shrink-0">
          <MinecraftLogo width={64} height={64} />
        </div>
        <div class="flex-1">
          <div class="flex items-center gap-3 mb-2">
            <span class="text-3xl font-black text-[#b0b0b0] tracking-tighter">Minecraft</span>
            <span class="text-xs font-bold text-[#7a7a7a] uppercase tracking-wider px-2 py-0.5 bg-[#383838] rounded border border-[#505050]">
              Java Edition
            </span>
          </div>
          <div class="flex items-center gap-4">
            <VersionDropdown />
            <div class="w-px h-6 bg-[#505050] mx-2" />
            <PlayButton onLaunch={handleLaunch} disabled={!javaInstalled()} />
          </div>
        </div>
      </div>

      <div class="flex items-center justify-between mb-4">
        <h2 class="text-lg font-semibold text-white">News</h2>
        <span class="text-xs text-[#7a7a7a]">minecraft.net</span>
      </div>

      {/* News grid */}
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        <For each={newsArticles()}>
          {(article) => <NewsCard {...article} />}
        </For>
      </div>

      <Show when={!javaInstalled()}>
        <div class="bg-[#2d2d2d] border border-[#505050] rounded p-4 text-sm text-[#b0b0b0]">
          Java is not installed or could not be detected. Install Java to launch Minecraft.
        </div>
      </Show>
    </div>
  );
}

function newsArticles() {
  return [
    {
      title: "Minecraft Java Edition 1.21 Released",
      date: "Today",
      excerpt: "Explore new trial chambers, craft with copper, and encounter the breeze in the latest update.",
      image: null,
    },
    {
      title: "Snapshot 24w14a Available",
      date: "Apr 4, 2024",
      excerpt: "Test upcoming features and improvements in the latest snapshot release.",
      image: null,
    },
    {
      title: "Marketplace: New Worlds",
      date: "Mar 28, 2024",
      excerpt: "Discover new community creations available in the Minecraft Marketplace.",
      image: null,
    },
  ];
}

function NewsCard({ title, date, excerpt, image }: { title: string; date: string; excerpt: string; image: string | null }) {
  return (
    <div class="bg-[#2d2d2d] border border-[#404040] rounded-xl overflow-hidden hover:border-[#7a7a7a] transition-colors group">
      {image ? (
        <img src={image} alt={title} class="w-full h-36 object-cover" />
      ) : (
        <div class="w-full h-36 bg-[#383838] flex items-center justify-center text-[#7a7a7a] text-sm">
          No image
        </div>
      )}
      <div class="p-3">
        <div class="text-xs text-[#7a7a7a] mb-1">{date}</div>
        <h3 class="text-sm font-semibold text-white mb-1 line-clamp-2 group-hover:text-[#4caf50] transition-colors">{title}</h3>
        <p class="text-xs text-[#b0b0b0] line-clamp-2">{excerpt}</p>
      </div>
    </div>
  );
}

export default NewsTab;
