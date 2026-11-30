import { createSignal } from "solid-js";
import { setOfflineMode, createOfflineProfile, selectedVersion, setIsAuthenticated } from "../store";

function LoginPanel() {
  const [name, setName] = createSignal("Player");
  const [busy, setBusy] = createSignal(false);

  const playOffline = async () => {
    setBusy(true);
    const profile = await createOfflineProfile(name() || "Player", selectedVersion() || "latest-release");
    if (profile) {
      setOfflineMode(true);
      setIsAuthenticated(true);
    }
    setBusy(false);
  };

  return (
    <div class="w-full max-w-md mx-auto bg-[#2d2d2d] border border-[#404040] rounded-xl p-6 space-y-4">
      <h2 class="text-lg font-semibold text-white">Log in to Minecraft</h2>

      <div class="space-y-2">
        <label class="block text-xs text-[#b0b0b0] uppercase tracking-wider">Offline profile name</label>
        <input
          value={name()}
          onInput={(e) => setName(e.currentTarget.value)}
          class="w-full bg-[#1a1a1a] border border-[#505050] rounded px-3 py-2 text-sm text-white focus:outline-none focus:border-[#4caf50] transition-colors"
          placeholder="Player"
        />
      </div>

      <button
        onClick={playOffline}
        class="w-full py-3 rounded-lg font-semibold text-white bg-[#4caf50] hover:bg-[#45a045] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        disabled={busy()}
      >
        {busy() ? "Creating profile…" : "Play offline"}
      </button>

      <p class="text-xs text-[#7a7a7a] leading-relaxed">
        No account needed. Play already-installed versions without an internet connection. Progress is stored locally.
      </p>
    </div>
  );
}

export default LoginPanel;
