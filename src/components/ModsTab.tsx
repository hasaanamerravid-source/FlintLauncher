import { createEffect, createSignal, For, onMount, Show } from "solid-js";
import {
  curseforgeKey,
  installedMods,
  installModToDisk,
  modInstalling,
  modResults,
  modSearching,
  modSource,
  refreshInstalledMods,
  removeMod,
  searchMods,
  selectedVersion,
  setModSource,
  showToast,
  updateCurseforgeKey,
} from "../store";
import type { ModHit } from "../types";
import { Download, Info, Refresh, Trash } from "./Icons";

const LOADERS = ["vanilla", "fabric", "quilt", "forge", "neoforge"];

function baseGameVersion(version: string): string {
  const match = version.match(/^\d+(?:\.\d+)+(?:-(?:pre|rc)\d*)?/i);
  return match ? match[0] : version;
}

function formatDownloads(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return String(count);
}

function ModsTab() {
  const [query, setQuery] = createSignal("");
  const [gameVersion, setGameVersion] = createSignal(baseGameVersion(selectedVersion()));
  const [loader, setLoader] = createSignal("fabric");
  const [keyDraft, setKeyDraft] = createSignal(curseforgeKey());

  createEffect(() => {
    setGameVersion(baseGameVersion(selectedVersion()));
  });

  onMount(() => {
    void refreshInstalledMods();
    void searchMods("", gameVersion(), loader());
  });

  function runSearch(event?: Event) {
    event?.preventDefault();
    void searchMods(query().trim(), gameVersion().trim(), loader());
  }

  function install(hit: ModHit) {
    if (modInstalling()) return;
    if (hit.source === "curseforge" && !curseforgeKey().trim()) {
      showToast("Add a CurseForge API key below before installing.", "error");
      return;
    }
    void installModToDisk(hit, gameVersion().trim(), loader());
  }

  function saveKey() {
    updateCurseforgeKey(keyDraft().trim());
    showToast("CurseForge API key saved.", "success");
    void searchMods(query().trim(), gameVersion().trim(), loader());
  }

  return (
    <div class="page">
      <div class="page-header">
        <div>
          <div class="page-eyebrow">JAVA EDITION</div>
          <h1 class="page-title">Mods</h1>
          <p class="page-subtitle">
            Find mods on Modrinth or CurseForge and add them to your mods folder.
          </p>
        </div>
        <button type="button" class="btn btn--ghost" onClick={() => void refreshInstalledMods()}>
          <Refresh size={15} />
          Refresh installed
        </button>
      </div>

      <div class="mods-layout">
        <section class="mods-browser">
          <div class="mods-source-tabs">
            <button
              type="button"
              class="loader-tab"
              classList={{ "loader-tab--active": modSource() === "modrinth" }}
              onClick={() => {
                setModSource("modrinth");
                void searchMods(query().trim(), gameVersion().trim(), loader());
              }}
            >
              Modrinth
            </button>
            <button
              type="button"
              class="loader-tab"
              classList={{ "loader-tab--active": modSource() === "curseforge" }}
              onClick={() => {
                setModSource("curseforge");
                void searchMods(query().trim(), gameVersion().trim(), loader());
              }}
            >
              CurseForge
            </button>
          </div>

          <form class="mods-search" onSubmit={runSearch}>
            <input
              class="text-input"
              placeholder="Search mods…"
              value={query()}
              onInput={(event) => setQuery(event.currentTarget.value)}
            />
            <input
              class="text-input mods-version-input"
              value={gameVersion()}
              spellcheck={false}
              aria-label="Minecraft version"
              onInput={(event) => setGameVersion(event.currentTarget.value)}
            />
            <select
              class="text-input mods-loader-input"
              value={loader()}
              aria-label="Mod loader"
              onChange={(event) => setLoader(event.currentTarget.value)}
            >
              <For each={LOADERS}>{(item) => <option value={item}>{item}</option>}</For>
            </select>
            <button type="submit" class="btn btn--primary" disabled={modSearching()}>
              {modSearching() ? "Searching…" : "Search"}
            </button>
          </form>

          <Show when={modSource() === "curseforge"}>
            <div class="mods-key-row">
              <div class="status-copy">
                <strong>CurseForge API key</strong>
                <span>
                  CurseForge requires a free key. Create one at console.curseforge.com and paste it
                  here. It is stored only on this device.
                </span>
              </div>
              <div class="mods-key-input">
                <input
                  class="text-input"
                  type="password"
                  placeholder="CurseForge API key"
                  value={keyDraft()}
                  spellcheck={false}
                  onInput={(event) => setKeyDraft(event.currentTarget.value)}
                />
                <button type="button" class="btn btn--small btn--ghost" onClick={saveKey}>
                  Save
                </button>
              </div>
            </div>
          </Show>

          <Show
            when={!modSearching()}
            fallback={<p class="field-hint mods-loading">Loading mods…</p>}
          >
            <Show
              when={modResults().length > 0}
              fallback={
                <div class="empty-state empty-state--compact">
                  <Info size={23} />
                  <h2 class="empty-state-title">No mods found</h2>
                  <p class="empty-state-text">
                    Try a different search term, game version, or loader.
                  </p>
                </div>
              }
            >
              <div class="mod-grid">
                <For each={modResults()}>
                  {(hit) => (
                    <article class="mod-card">
                      <div class="mod-card-icon">
                        <Show
                          when={hit.icon_url}
                          fallback={<span class="mod-card-icon-fallback">{hit.name.slice(0, 1)}</span>}
                        >
                          <img src={hit.icon_url} alt="" loading="lazy" />
                        </Show>
                      </div>
                      <div class="mod-card-body">
                        <div class="mod-card-head">
                          <span class="mod-card-name">{hit.name}</span>
                          <span class="mod-card-source">{hit.source === "curseforge" ? "CF" : "MR"}</span>
                        </div>
                        <p class="mod-card-description">{hit.description}</p>
                        <div class="mod-card-meta">
                          <span>{hit.author}</span>
                          <span>{formatDownloads(hit.downloads)} downloads</span>
                        </div>
                        <Show when={hit.categories.length > 0}>
                          <div class="mod-card-tags">
                            <For each={hit.categories.slice(0, 4)}>
                              {(category) => <span class="mod-tag">{category}</span>}
                            </For>
                          </div>
                        </Show>
                      </div>
                      <button
                        type="button"
                        class="btn btn--small btn--primary mod-card-install"
                        disabled={Boolean(modInstalling())}
                        onClick={() => install(hit)}
                      >
                        <Download size={14} />
                        {modInstalling() === hit.id ? "Installing…" : "Install"}
                      </button>
                    </article>
                  )}
                </For>
              </div>
            </Show>
          </Show>
        </section>

        <aside class="mods-installed">
          <div class="mods-installed-head">
            <h2>Installed mods</h2>
            <span>{installedMods().length}</span>
          </div>
          <Show
            when={installedMods().length > 0}
            fallback={
              <p class="field-hint">
                No mods yet. Installed files go to <code>mods/</code> in your game directory.
              </p>
            }
          >
            <div class="mods-installed-list">
              <For each={installedMods()}>
                {(mod) => (
                  <div class="mods-installed-row">
                    <div class="mods-installed-copy">
                      <span class="mods-installed-name">{mod.name}</span>
                      <span class="mods-installed-size">
                        {(mod.size / (1024 * 1024)).toFixed(1)} MB
                        {mod.enabled ? "" : " · disabled"}
                      </span>
                    </div>
                    <button
                      type="button"
                      class="icon-button icon-button--danger"
                      title="Remove mod"
                      onClick={() => void removeMod(mod.file_name)}
                    >
                      <Trash size={15} />
                    </button>
                  </div>
                )}
              </For>
            </div>
          </Show>
        </aside>
      </div>
    </div>
  );
}

export default ModsTab;
