import { For } from "solid-js";
import { currentTab, setCurrentTab } from "../store";
import type { Tab } from "../types";

const TABS: { id: Tab; label: string }[] = [
  { id: "play", label: "Play" },
  { id: "installations", label: "Installations" },
  { id: "mods", label: "Mods" },
  { id: "skins", label: "Skins" },
  { id: "patch-notes", label: "Patch Notes" },
];

function JavaTabs() {
  return (
    <header class="java-tabs">
      <div class="java-tabs-eyebrow">MINECRAFT: JAVA EDITION</div>
      <nav class="java-tabs-row" aria-label="Java Edition sections">
        <For each={TABS}>
          {(tab) => (
            <button
              type="button"
              class="java-tab"
              classList={{ "java-tab--active": currentTab() === tab.id }}
              aria-current={currentTab() === tab.id ? "page" : undefined}
              onClick={() => setCurrentTab(tab.id)}
            >
              {tab.label}
            </button>
          )}
        </For>
      </nav>
    </header>
  );
}

export default JavaTabs;
