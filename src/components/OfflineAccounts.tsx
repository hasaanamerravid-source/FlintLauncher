import { createSignal, For, Show } from "solid-js";
import {
  profiles,
  profile,
  addOfflineAccount,
  setActiveProfile,
  deleteProfile,
  reloadProfiles,
  offlineMode,
} from "../store";
import type { Profile } from "../types";

function OfflineAccounts() {
  const [name, setName] = createSignal("");
  const [busy, setBusy] = createSignal(false);

  const offline = () => profiles().filter((p) => p.type === "offline");
  const active = () => profile();

  async function add() {
    const n = name().trim();
    if (!n) return;
    setBusy(true);
    await addOfflineAccount(n);
    setName("");
    setBusy(false);
  }

  return (
    <div class="p-4 border-t border-[#404040]">
      <div class="flex items-center justify-between mb-2">
        <h3 class="text-xs font-bold text-[#7a7a7a] uppercase tracking-wider">Offline accounts</h3>
        <span class="text-[10px] text-[#7a7a7a] px-1.5 py-0.5 bg-[#383838] rounded border border-[#505050]">
          {offline().length}
        </span>
      </div>

      {/* add account */}
      <div class="flex items-center gap-2 mb-3">
        <input
          value={name()}
          onInput={(e) => setName(e.currentTarget.value)}
          onKeyDown={(e) => { if (e.key === "Enter") add(); }}
          placeholder="Add offline username…"
          class="flex-1 min-w-0 bg-[#1a1a1a] border border-[#505050] rounded px-2 py-1.5 text-xs text-white placeholder-[#7a7a7a] focus:outline-none focus:border-[#4caf50] transition-colors"
        />
        <button
          onClick={add}
          class="px-2.5 py-1.5 text-xs font-semibold rounded bg-[#4caf50] text-white hover:bg-[#45a045] transition-colors disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
          disabled={busy() || !name().trim()}
          title="Add offline account"
        >
          Add
        </button>
      </div>

      {/* account list */}
      <div class="space-y-1 max-h-44 overflow-y-auto">
        <Show when={offline().length === 0}>
          <div class="text-[11px] text-[#7a7a7a] leading-relaxed">
            No offline accounts yet. Add a username above — no internet or Microsoft account needed.
          </div>
        </Show>

        <For each={offline()}>
          {(acct: Profile) => {
            const isActive = () => active()?.id === acct.id;
            return (
              <div
                class={`flex items-center gap-2 px-2 py-1.5 rounded transition-colors ${
                  isActive() ? "bg-[#383838]" : "hover:bg-[#2a2a2a]"
                }`}
              >
                <button
                  onClick={() => setActiveProfile(acct.id)}
                  class="flex items-center gap-2 flex-1 min-w-0 text-left"
                  title={`Switch to ${acct.name}`}
                >
                  <div class="w-7 h-7 rounded-full bg-[#4caf50]/20 text-[#4caf50] flex items-center justify-center text-[11px] font-bold shrink-0">
                    {acct.name.charAt(0).toUpperCase() || "?"}
                  </div>
                  <div class="min-w-0">
                    <div class={`text-xs font-medium truncate ${isActive() ? "text-white" : "text-[#b0b0b0]"}`}>
                      {acct.name}
                    </div>
                    <div class="text-[9px] text-[#7a7a7a] truncate">
                      offline · {acct.uuid ? acct.uuid.slice(0, 8) : "no-uuid"}
                    </div>
                  </div>
                </button>

                <Show when={isActive()}>
                  <span class="text-[9px] text-[#4caf50] font-bold uppercase shrink-0">Active</span>
                </Show>

                <button
                  onClick={() => deleteProfile(acct.id)}
                  class="w-5 h-5 flex items-center justify-center rounded text-[#7a7a7a] hover:text-[#a33] hover:bg-[#8a1f1f]/20 transition-colors shrink-0"
                  title={`Delete ${acct.name}`}
                >
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6h14z" />
                  </svg>
                </button>
              </div>
            );
          }}
        </For>
      </div>

      <Show when={!offlineMode() && offline().length > 0}>
        <div class="text-[10px] text-[#7a7a7a] mt-2">
          {offline().length} offline account(s) saved locally.
        </div>
      </Show>

      <button
        onClick={() => reloadProfiles()}
        class="mt-2 w-full text-[10px] text-[#7a7a7a] hover:text-white underline"
      >
        Reload accounts
      </button>
    </div>
  );
}

export default OfflineAccounts;
