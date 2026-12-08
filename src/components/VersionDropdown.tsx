import { createMemo, createSignal, For, onCleanup, onMount, Show } from "solid-js";
import {
  checkingInstall,
  formatLastPlayed,
  playStatsFor,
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
  const [search, setSearch] = createSignal("");
  let root: HTMLDivElement | undefined;
  let trigger: HTMLButtonElement | undefined;
  let filter: HTMLInputElement | undefined;

  const filteredOptions = createMemo(() => {
    const query = search().toLowerCase().trim();
    const options = versionOptions();
    if (!query) return options;
    return options.filter(
      (option) =>
        option.id.toLowerCase().includes(query) ||
        option.label.toLowerCase().includes(query),
    );
  });

  onMount(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (root && !root.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !open()) return;
      setOpen(false);
      trigger?.focus();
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
        ref={trigger}
        class="version-select"
        title={selectedVersion()}
        classList={{ "version-select--open": open(), "version-select--checking": checkingInstall() }}
        onClick={() => {
          const next = !open();
          setOpen(next);
          if (next) {
            setSearch("");
            queueMicrotask(() => filter?.focus());
          }
        }}
        aria-haspopup="dialog"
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
        <div class="version-menu" aria-label="Minecraft versions">
          <div class="version-menu-head">SELECT A VERSION</div>
          <input
            ref={filter}
            class="text-input version-search"
            type="search"
            placeholder="Filter versions…"
            value={search()}
            onInput={(event) => setSearch(event.currentTarget.value)}
            aria-label="Filter versions"
          />
          <div class="version-menu-list">
            <For each={filteredOptions()}>
              {(option) => (
                <button
                  type="button"
                  class="version-option"
                  classList={{ "version-option--active": option.id === selectedVersion() }}
                  aria-current={option.id === selectedVersion() ? "true" : undefined}
                  onClick={() => choose(option.id)}
                >
                  <img class="version-option-icon" src={grassIcon} alt="" />
                  <span class="version-option-text">
                    <span class="version-option-label">{option.label}</span>
                    <span class="version-option-id">
                      {option.id}
                      <Show when={playStatsFor(option.id)}>
                        {(record) => (
                          <span class="version-option-history">
                            {" "}
                            · played {formatLastPlayed(record().lastPlayed)}
                          </span>
                        )}
                      </Show>
                    </span>
                  </span>
                  <Show
                    when={option.installed}
                    fallback={
                      <span class="version-option-status">
                        {option.incomplete ? "Incomplete" : "Not installed"}
                      </span>
                    }
                  >
                    <span class="version-option-status version-option-status--ready">
                      <Check size={13} /> Installed
                    </span>
                  </Show>
                </button>
              )}
            </For>
            <Show when={filteredOptions().length === 0}>
              <div class="version-empty">No versions match “{search()}”.</div>
            </Show>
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
