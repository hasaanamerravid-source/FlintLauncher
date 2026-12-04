import { createSignal, Show } from "solid-js";
import { checkForUpdates, installUpdate } from "../store";
import { Download, Refresh } from "./Icons";

type UpdateStatus = "idle" | "checking" | "available" | "latest" | "updating" | "unsupported" | "error";

// One shared update state for every UpdateButton instance (Settings and
// What's New), so the two buttons can never disagree.
const [status, setStatus] = createSignal<UpdateStatus>("idle");
const [version, setVersion] = createSignal<string | null>(null);
const [notes, setNotes] = createSignal<string | null>(null);
const [err, setErr] = createSignal<string | null>(null);

function isDesktop() {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function UpdateButton() {
  async function check() {
    if (!isDesktop()) {
      setStatus("unsupported");
      return;
    }
    setStatus("checking");
    setErr(null);
    const result = await checkForUpdates();
    if (result.available) {
      setVersion(result.version ?? null);
      setNotes(result.notes ?? null);
      setStatus("available");
    } else if (result.error) {
      setVersion(null);
      setNotes(null);
      setErr(result.error);
      setStatus("error");
    } else {
      setVersion(null);
      setNotes(null);
      setStatus("latest");
    }
  }

  async function apply() {
    setStatus("updating");
    await installUpdate();
    setStatus("idle");
  }

  const label = () => {
    switch (status()) {
      case "checking":
        return "Checking for updates…";
      case "available":
        return `Install update ${version() ?? ""}`.trim();
      case "latest":
        return "You’re up to date";
      case "error":
        return "Couldn’t check for updates";
      case "updating":
        return "Installing update…";
      case "unsupported":
        return "Updates are available in the desktop app";
      default:
        return "Check for updates";
    }
  };

  return (
    <div class="update-control">
      <button
        type="button"
        class="btn btn--ghost update-button"
        classList={{ "update-button--available": status() === "available" }}
        disabled={status() === "checking" || status() === "updating" || status() === "unsupported"}
        onClick={() => (status() === "available" ? void apply() : void check())}
      >
        <Show
          when={status() === "available" || status() === "updating"}
          fallback={
            <Refresh
              size={15}
              class={status() === "checking" ? "spin" : undefined}
            />
          }
        >
          <Download size={15} />
        </Show>
        <span>{label()}</span>
      </button>
      <Show when={status() === "available"}>
        <span class="update-note">A newer launcher build is ready to install.</span>
      </Show>
      <Show when={status() === "available" && notes()}>
        <details class="update-notes">
          <summary>Release notes</summary>
          <pre>{notes()}</pre>
        </details>
      </Show>
      <Show when={status() === "error"}>
        <span class="update-note">{err()}</span>
      </Show>
    </div>
  );
}

export default UpdateButton;
