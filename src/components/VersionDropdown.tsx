import { createSignal, Show, For } from "solid-js";
import { invoke } from "@tauri-apps/api/core";
import { selectedVersion, setSelectedVersion } from "../store";
import type { McVersion } from "../types";

function VersionDropdown() {
  const [open, setOpen] = createSignal(false);
  const [list, setList] = createSignal<McVersion[]>([]);

  async function load() {
    try {
      const vs = await invoke<McVersion[]>("list_versions");
      setList(vs);
      if (vs.length > 0 && !selectedVersion()) {
        setSelectedVersion(vs[0].id);
      }
    } catch (e) {
      console.error(e);
    }
  }

  // load on mount
  if (list().length === 0) {
    load();
  }

  return (
    <div
      class="relative inline-block"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        onClick={() => setOpen(!open())}
        class="flex items-center gap-2 px-3 py-2 bg-[#383838] border border-[#505050] rounded text-sm text-[#b0b0b0] hover:text-white hover:border-[#7a7a7a] transition-colors focus:outline-none"
      >
        <span>{selectedVersion() || "—"}</span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      <Show when={open()}>
        <div class="absolute top-full left-0 mt-1 w-40 bg-[#2d2d2d] border border-[#505050] rounded shadow-xl z-50 max-h-64 overflow-y-auto">
          <div class="px-2 py-1 text-xs font-bold text-[#7a7a7a] uppercase tracking-wider">Versions</div>
          <For each={list()}>
            {(v) => (
              <button
                onClick={() => {
                  setSelectedVersion(v.id);
                  setOpen(false);
                }}
                class={`w-full flex items-center justify-between px-3 py-2 text-sm transition-colors ${
                  v.id === selectedVersion()
                    ? "bg-[#4caf50] text-white"
                    : "text-[#b0b0b0] hover:bg-[#383838] hover:text-white"
                }`}
              >
                <span>{v.id}</span>
                <span class="text-[10px] uppercase tracking-wider">{v.type}</span>
              </button>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
}

export default VersionDropdown;
