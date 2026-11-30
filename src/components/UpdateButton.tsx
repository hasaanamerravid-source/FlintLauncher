import { createSignal, Show } from "solid-js";
import { checkForUpdates, installUpdate } from "../store";

function UpdateButton() {
  const [status, setStatus] = createSignal<"idle" | "checking" | "available" | "up-to-date" | "updating">("idle");
  const [version, setVersion] = createSignal<string | null>(null);

  async function check() {
    setStatus("checking");
    const res = await checkForUpdates();
    if (res.available) {
      setVersion(res.version || null);
      setStatus("available");
    } else {
      setStatus("up-to-date");
    }
  }

  async function install() {
    setStatus("updating");
    await installUpdate();
    // if it returns, we're still here (e.g., no-op); reset
    setStatus("idle");
  }

  return (
    <div class="relative">
      <button
        onClick={() => {
          if (status() === "available") install();
          else check();
        }}
        class={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold transition-colors ${
          status() === "available"
            ? "bg-[#4caf50] text-white hover:bg-[#45a045]"
            : "text-[#b0b0b0] hover:text-white border border-[#505050] hover:border-[#7a7a7a]"
        }`}
        disabled={status() === "checking" || status() === "updating"}
        title="Check for app updates"
      >
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" />
        </svg>

        <Show when={status() === "idle"}>Update</Show>
        <Show when={status() === "checking"}>Checking…</Show>
        <Show when={status() === "up-to-date"}>Up to date</Show>
        <Show when={status() === "available"}>Install {version() || "update"}</Show>
        <Show when={status() === "updating"}>Updating…</Show>
      </button>

      <Show when={status() === "up-to-date"}>
        <button
          onClick={() => setStatus("idle")}
          class="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#404040] text-[#7a7a7a] text-[8px] leading-none"
          title="Dismiss"
        >
          ×
        </button>
      </Show>
    </div>
  );
}

export default UpdateButton;
