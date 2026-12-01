import { createSignal, For, onCleanup, onMount, Show } from "solid-js";
import {
  checkingInstall,
  selectedVersion,
  selectVersion,
  setCurrentTab,
  versionLabel,
  versionOptions,
} from "../store";
import grassIcon from "../assets/images/icon-grass.png";
import { ArrowRight, Check, ChevronDown, ChevronUp } from "./Icons";

function VersionDropdown() {
  const [open, setOpen] = createSignal(false);
  let root: HTMLDivElement | undefined;

  onMount(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (root && !root.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    onCleanup(() => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    });
  });

  async function choose(id: string) {
    setOpen(false);
    await selectVersion(id);
  }

  return (
    <div class="version-dropdown" ref={root}>
      <button
        type="button"
        class="version-select"
        classList={{ "version-select--open": open(), "version-select--checking": checkingInstall() }}
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="listbox"
        aria-expanded={open()}
      >
        <img class="version-icon" src={grassIcon} alt="" />
        <span class="version-text">
          <span class="version-label">{versionLabel(selectedVersion())}</span>
          <span class="version-id">{selectedVersion()}</span>
        </span>
        <span class="version-chevron">
          <Show when={open()} fallback={<ChevronDown size={18} />}>
            <ChevronUp size={18} />
          </Show>
        </span>
      </button>

      <Show when={open()}>
        <div class="version-menu" role="listbox" aria-label="Minecraft versions">
          <div class="version-menu-head">SELECT A VERSION</div>
          <div class="version-menu-list">
            <For each={versionOptions()}>
              {(option) => (
                <button
                  type="button"
                  class="version-option"
                  classList={{ "version-option--active": option.id === selectedVersion() }}
                  role="option"
                  aria-selected={option.id === selectedVersion()}
                  onClick={() => choose(option.id)}
                >
                  <img class="version-option-icon" src={grassIcon} alt="" />
                  <span class="version-option-text">
                    <span class="version-option-label">{option.label}</span>
                    <span class="version-option-id">{option.id}</span>
                  </span>
                  <Show
                    when={option.installed}
                    fallback={<span class="version-option-status">Not installed</span>}
                  >
                    <span class="version-option-status version-option-status--ready">
                      <Check size={13} /> Installed
                    </span>
                  </Show>
                </button>
              )}
            </For>
          </div>
          <button
            type="button"
            class="version-manage"
            onClick={() => {
              setOpen(false);
              setCurrentTab("installations");
            }}
          >
            Manage installations
            <ArrowRight size={15} />
          </button>
        </div>
      </Show>
    </div>
  );
}

export default VersionDropdown;
