import { For } from "solid-js";
import { currentTab, setCurrentTab } from "../store";
import type { Tab } from "../types";

const TABS: { id: Tab; label: string }[] = [
  { id: "play", label: "Play" },
  { id: "installations", label: "Installations" },
  { id: "realms", label: "Realms" },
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
