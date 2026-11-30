import { currentTab, setCurrentTab } from "../store";
import OfflineAccounts from "./OfflineAccounts";

function NavItem({ label, active, onClick, icon }: { label: string; active: boolean; onClick: () => void; icon: string }) {
  return (
    <button
      onClick={onClick}
      class={`flex items-center gap-3 px-4 py-3 text-sm font-medium transition-colors ${
        active
          ? "bg-[#383838] text-white border-r-2 border-[#4caf50]"
          : "text-[#b0b0b0] hover:text-white hover:bg-[#2a2a2a]"
      }`}
    >
      <span class="w-5 text-center">{icon}</span>
      <span>{label}</span>
    </button>
  );
}

function Sidebar() {
  return (
    <aside class="w-80 bg-[#252525] border-r border-[#404040] flex flex-col shrink-0">
      {/* Logo / brand at top */}
      <div class="h-16 flex items-center justify-center border-b border-[#404040]">
        <div class="flex items-center gap-2">
          <svg width="24" height="24" viewBox="0 0 128 128" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="6" y="6" width="46" height="46" rx="6" fill="#3a3a3a" stroke="#2a2a2a" stroke-width="2" />
            <path d="M 6 52 L 52 52 L 52 26 L 26 26 Z" fill="#2d5a27" />
            <path d="M 26 26 L 52 26 L 78 52 L 52 52 Z" fill="#4a8a3a" />
            <path d="M 6 52 L 52 52 L 52 98 L 6 98 Z" fill="#7a5a3a" />
          </svg>
          <span class="text-sm font-bold text-white">Minecraft</span>
        </div>
      </div>

      <nav class="flex-1 px-2 py-4 space-y-1 overflow-y-auto">
        <NavItem
          label="News"
          active={currentTab() === "news"}
          onClick={() => setCurrentTab("news")}
          icon="📰"
        />
        <NavItem
          label="Installations"
          active={currentTab() === "installations"}
          onClick={() => setCurrentTab("installations")}
          icon="🛠️"
        />
      </nav>

      <OfflineAccounts />

      <div class="p-3 border-t border-[#404040] text-xs text-[#7a7a7a] leading-relaxed">
        Play Minecraft Java Edition offline. Accounts, progress and skins are stored locally on your machine.
      </div>
    </aside>
  );
}

export default Sidebar;
