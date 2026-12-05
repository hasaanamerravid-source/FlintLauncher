import { For, Show, createMemo, createSignal, onMount } from "solid-js";
import { invoke } from "@tauri-apps/api/core";
import {
  installedMods,
  installedVersions,
  modsBusy,
  refreshInstalledMods,
  removeMod,
  searchMods,
  selectedVersion,
  installMod,
  toggleMod,
} from "../store";
import type { ModHit } from "../types";
import { ExternalLink, Search, Trash } from "./Icons";

interface VersionChoice {
  id: string;
  game: string;
  loader: string;
}

const LOADERS = ["fabric", "quilt", "forge", "neoforge"] as const;

function parseVersionChoice(id: string): VersionChoice {
  const match = id.match(/^(.+?)-(fabric|quilt|forge|neoforge)-(.+)$/);
  if (match) return { id, game: match[1], loader: match[2] };
  return { id, game: id, loader: "vanilla" };
}

function formatDownloads(value: number) {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return String(value);
}

function ModsTab() {
  const [source, setSource] = createSignal<"modrinth" | "curseforge">("modrinth");
  const [query, setQuery] = createSignal("");
  const [results, setResults] = createSignal<ModHit[]>([]);
  const [loading, setLoading] = createSignal(false);
  const [searched, setSearched] = createSignal(false);
  const [installError, setInstallError] = createSignal("");
  const [gameVersion, setGameVersion] = createSignal("");
  const [loader, setLoader] = createSignal("fabric");
  const [busyProject, setBusyProject] = createSignal("");

  const choices = createMemo<VersionChoice[]>(() =>
    installedVersions().map((version) => parseVersionChoice(version.id)),
  );

  const moddableChoices = createMemo(() => choices().filter((choice) => choice.loader !== "vanilla"));

  onMount(() => {
    void refreshInstalledMods();
    const current = parseVersionChoice(selectedVersion());
    const match =
      choices().find((choice) => choice.id === selectedVersion()) ??
      moddableChoices()[0] ??
      choices()[0];
    setGameVersion(match?.game ?? current.game);
    setLoader(match && match.loader !== "vanilla" ? match.loader : "fabric");
  });

  const currentChoice = createMemo(() => {
    const wantedGame = gameVersion();
    const wantedLoader = loader();
    return (
      choices().find(
        (choice) => choice.game === wantedGame && choice.loader === wantedLoader,
      ) ??
      moddableChoices().find((choice) => choice.game === wantedGame) ??
      null
    );
  });

  async function runSearch() {
    if (loading()) return;
    setInstallError("");
    setSearched(false);
    setLoading(true);
    try {
      const hits = await searchMods({
        source: source(),
        query: query().trim(),
        gameVersion: gameVersion(),
        loader: loader(),
      });
      setResults(hits);
      setSearched(true);
    } finally {
      setLoading(false);
    }
  }

  async function install(hit: ModHit) {
    setBusyProject(hit.id);
    setInstallError("");
    try {
      await installMod({
        source: hit.source,
        projectId: hit.id,
        gameVersion: gameVersion(),
        loader: loader(),
      });
    } finally {
      setBusyProject("");
    }
  }

  function openModsFolder() {
    void invoke("open_game_subdir", { subdir: "mods" });
  }

  return (
    <div class="page">
      <div class="page-header">
        <div>
          <div class="page-eyebrow">JAVA EDITION</div>
          <h1 class="page-title">Mods</h1>
          <p class="page-subtitle">
            Install mods from Modrinth (or CurseForge with an API key) into your game's mods folder.
          </p>
        </div>
        <button type="button" class="btn btn--ghost" onClick={openModsFolder}>
          Open mods folder
          <ExternalLink size={14} />
        </button>
      </div>

      <Show
        when={moddableChoices().length > 0}
        fallback={
          <div class="empty-state">
            <div class="empty-state-title">No modded versions installed</div>
            <p class="empty-state-text">
              Install Fabric, Quilt, Forge, or NeoForge from Installations first, then come back to
              add mods. Mods only load on a modded version.
            </p>
          </div>
        }
      >
        <div class="mods-toolbar">
          <div class="mods-source">
            <button
              type="button"
              classList={{ "mods-source-btn": true, active: source() === "modrinth" }}
              onClick={() => setSource("modrinth")}
            >
              Modrinth
            </button>
            <button
              type="button"
              classList={{ "mods-source-btn": true, active: source() === "curseforge" }}
              onClick={() => setSource("curseforge")}
            >
              CurseForge
            </button>
          </div>

          <label class="mods-select">
            <span>Game version</span>
            <select
              class="select-input"
              value={gameVersion()}
              onChange={(event) => setGameVersion(event.currentTarget.value)}
            >
              <For each={[...new Set(moddableChoices().map((choice) => choice.game))]}>
                {(game) => <option value={game}>{game}</option>}
              </For>
            </select>
          </label>

          <label class="mods-select">
            <span>Loader</span>
            <select
              class="select-input"
              value={loader()}
              onChange={(event) => setLoader(event.currentTarget.value)}
            >
              <For each={LOADERS}>
                {(name) => <option value={name}>{name}</option>}
              </For>
            </select>
          </label>

          <form
            class="mods-search"
            onSubmit={(event) => {
              event.preventDefault();
              void runSearch();
            }}
          >
            <input
              class="text-input"
              type="search"
              placeholder="Search mods…"
              value={query()}
              onInput={(event) => setQuery(event.currentTarget.value)}
            />
            <button type="submit" class="btn" disabled={loading()}>
              <Search size={14} />
              {loading() ? "Searching" : "Search"}
            </button>
          </form>
        </div>

        <Show when={currentChoice()}>
          <p class="mods-target-note">
            Installing for <strong>Minecraft {gameVersion()}</strong> with{" "}
            <strong>{loader()}</strong>. Mods are shared in <code>mods/</code>, so keep one loader
            per mod set.
          </p>
        </Show>

        <Show when={installError()}>
          <div class="inline-error">{installError()}</div>
        </Show>

        <div class="mods-columns">
          <section class="mods-section">
            <div class="mods-section-head">
              <h2>Available mods</h2>
              <Show when={searched()}>
                <span>{results().length} result{results().length === 1 ? "" : "s"}</span>
              </Show>
            </div>

            <Show
              when={!loading()}
              fallback={<p class="mods-hint">Searching Modrinth…</p>}
            >
              <Show
                when={searched()}
                fallback={
                  <p class="mods-hint">
                    Search for a mod by name. Results are filtered to Minecraft {gameVersion()} and{" "}
                    {loader()}.
                  </p>
                }
              >
                <Show
                  when={results().length > 0}
                  fallback={<p class="mods-hint">No mods matched that search.</p>}
                >
                  <div class="mods-results">
                    <For each={results()}>
                      {(hit) => (
                        <article class="mod-hit">
                          <Show when={hit.icon_url}>
                            <img class="mod-hit-icon" src={hit.icon_url ?? ""} alt="" />
                          </Show>
                          <div class="mod-hit-body">
                            <div class="mod-hit-title">
                              <h3>{hit.name}</h3>
                              <span>{formatDownloads(hit.downloads)} downloads</span>
                            </div>
                            <p class="mod-hit-author">by {hit.author}</p>
                            <p class="mod-hit-desc">{hit.description}</p>
                            <div class="mod-hit-foot">
                              <div class="mod-hit-tags">
                                <For each={hit.categories.slice(0, 4)}>
                                  {(category) => <span class="tag-chip">{category}</span>}
                                </For>
                              </div>
                              <button
                                type="button"
                                class="btn btn--small"
                                disabled={modsBusy() || busyProject() === hit.id}
                                onClick={() => void install(hit)}
                              >
                                {busyProject() === hit.id || modsBusy()
                                  ? "Installing…"
                                  : "Install"}
                              </button>
                            </div>
                          </div>
                        </article>
                      )}
                    </For>
                  </div>
                </Show>
              </Show>
            </Show>
          </section>

          <section class="mods-section">
            <div class="mods-section-head">
              <h2>Installed</h2>
              <span>{installedMods().length} file{installedMods().length === 1 ? "" : "s"}</span>
            </div>
            <Show
              when={installedMods().length > 0}
              fallback={<p class="mods-hint">No mods installed yet.</p>}
            >
              <div class="installed-mods">
                <For each={installedMods()}>
                  {(entry) => (
                    <div class="installed-mod" classList={{ disabled: !entry.enabled }}>
                      <div class="installed-mod-body">
                        <span class="installed-mod-name">{entry.name}</span>
                        <span class="installed-mod-meta">
                          {(entry.size / 1024 / 1024).toFixed(1)} MB ·{" "}
                          {entry.enabled ? "enabled" : "disabled"}
                        </span>
                      </div>
                      <button
                        type="button"
                        class="btn btn--small btn--ghost"
                        onClick={() => void toggleMod(entry)}
                      >
                        {entry.enabled ? "Disable" : "Enable"}
                      </button>
                      <button
                        type="button"
                        class="icon-btn"
                        aria-label={`Delete ${entry.name}`}
                        onClick={() => void removeMod(entry)}
                      >
                        <Trash size={14} />
                      </button>
                    </div>
                  )}
                </For>
              </div>
            </Show>
            <Show when={source() === "curseforge"}>
              <p class="mods-hint">
                CurseForge search needs a free API key. Add it in Settings → Mods.
              </p>
            </Show>
          </section>
        </div>
      </Show>
    </div>
  );
}

export default ModsTab;
